const {test}=require('node:test'),assert=require('node:assert/strict');
const {CameraBuffer}=require('../.test-build/services/camera-buffer.js');
const {encodeCameraFrame,releaseCameraEncoder}=require('../.test-build/services/canvas-readback.js');
const {resetJpegWorkerForTests}=require('../.test-build/services/jpeg-worker.js');
const {jpegDimensions}=require('../.test-build/services/jpeg-dimensions.js');
const {LiveVision,frozenResult}=require('../.test-build/services/vision-live.js');
const {LiveSampling}=require('../.test-build/services/live-sampling.js');
const {LiveReview}=require('../.test-build/services/live-review.js');
const {VkLiveCamera,canUseVkLiveCamera}=require('../.test-build/services/vk-live-camera.js');
const network=require('../.test-build/services/vision-network.js');
const {encodeRgbaToJpeg}=require('../miniprogram/workers/jpeg-encoder.js');

function patternedPixels(w,h){
  const px=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;
    px[i]=(x*17+y*3)%256;px[i+1]=(y*29+x*5)%256;px[i+2]=(x*11+y*13+40)%256;px[i+3]=255;
  }
  return px;
}

test('worker JPEG encoder produces valid Baseline JFIF JPEGs for standard and odd sizes',()=>{
  for(const [w,h,q] of [[16,16,.9],[19,13,.85],[384,288,.72]]){
    const buf=encodeRgbaToJpeg(patternedPixels(w,h).buffer,w,h,q);
    const bytes=new Uint8Array(buf);
    assert.equal(bytes[0],0xff);assert.equal(bytes[1],0xd8);
    assert.equal(bytes[bytes.length-2],0xff);assert.equal(bytes[bytes.length-1],0xd9);
    assert.deepEqual(jpegDimensions(bytes,false),{width:w,height:h});
  }
});

test('encodeCameraFrame prefers background Worker with zero-copy transferList, iOS-only experimental option, and zero DOM canvas touches',async t=>{
  resetJpegWorkerForTests();
  t.after(()=>resetJpegWorkerForTests());
  let canvasTouched=0,tempExports=0,terminated=0,createdPath='',createdOpts=undefined,transfers=0;
  let onMsg=null;
  global.wx={
    getDeviceInfo:()=>({platform:'android'}),
    createWorker(path,opts){
      createdPath=path;createdOpts=opts;
      return {
        onMessage(cb){onMsg=cb;},
        postMessage(msg,transfer){
          if(Array.isArray(transfer)&&transfer.includes(msg.rgba))transfers++;
          const jpeg=encodeRgbaToJpeg(msg.rgba,msg.width,msg.height,msg.quality);
          queueMicrotask(()=>onMsg?.({id:msg.id,ok:true,jpeg,width:msg.width,height:msg.height}));
        },
        terminate(){terminated++;}
      };
    },
    canvasToTempFilePath(){tempExports++;},
    getFileSystemManager:()=>({readFile(){assert.fail('must not touch fs');},unlinkSync(){}})
  };
  const canvas={
    get width(){canvasTouched++;return 0;},set width(_v){canvasTouched++;},
    get height(){canvasTouched++;return 0;},set height(_v){canvasTouched++;},
    getContext(){canvasTouched++;throw Error('DOM canvas must not be used when worker is available');}
  };
  const res=await encodeCameraFrame(canvas,{width:64,height:48,data:patternedPixels(64,48).buffer},.85,32);
  assert.equal(createdPath,'workers/jpeg-encoder.js');
  assert.equal(createdOpts,undefined);
  assert.equal(transfers,1);
  assert.equal(res.encoder,'worker-jpeg');assert.equal(res.native,true);
  assert.equal(res.width,32);assert.equal(res.height,24);
  assert.deepEqual(jpegDimensions(new Uint8Array(res.image),false),{width:32,height:24});
  assert.equal(canvasTouched,0);assert.equal(tempExports,0);
  releaseCameraEncoder();
  assert.equal(terminated,1);
});

test('encodeCameraFrame falls back to Canvas if Worker is killed mid-frame',async t=>{
  resetJpegWorkerForTests();
  t.after(()=>resetJpegWorkerForTests());
  let onKilled=null,fallbackDraws=0;
  global.wx={
    createWorker(){
      return {
        onMessage(){},
        onProcessKilled(cb){onKilled=cb;},
        postMessage(){queueMicrotask(()=>onKilled?.());},
        terminate(){}
      };
    },
    base64ToArrayBuffer:()=>new ArrayBuffer(12)
  };
  const canvas={
    width:0,height:0,
    getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){fallbackDraws++;}}),
    toDataURL:()=>'data:image/jpeg;base64,AA=='
  };
  const res=await encodeCameraFrame(canvas,{width:20,height:16,data:patternedPixels(20,16).buffer},.9,20);
  assert.equal(fallbackDraws,1);assert.equal(res.encoder,'sync-fallback');
});

test('encodeCameraFrame handles cross-realm view reply and retries native ArrayBuffer copy on postMessage error',async t=>{
  resetJpegWorkerForTests();
  t.after(()=>resetJpegWorkerForTests());
  let onMsg=null,attempts=0;
  const raw=patternedPixels(16,16).buffer;
  global.wx={
    createWorker(){
      return {
        onMessage(cb){onMsg=cb;},
        postMessage(msg){
          attempts++;
          if(msg.rgba===raw)throw Error('native external buffer cannot be transferred directly');
          const jpeg=new Uint8Array(encodeRgbaToJpeg(msg.rgba,msg.width,msg.height,msg.quality));
          queueMicrotask(()=>onMsg?.({id:msg.id,ok:true,jpeg,width:msg.width,height:msg.height}));
        },
        terminate(){}
      };
    }
  };
  const canvas={getContext(){assert.fail('must not touch DOM canvas');}};
  const res=await encodeCameraFrame(canvas,{width:16,height:16,data:raw},.9,960);
  assert.ok(attempts>=2);assert.equal(res.encoder,'worker-jpeg');
  assert.deepEqual(jpegDimensions(new Uint8Array(res.image),false),{width:16,height:16});
});

test('canvas readback reuses ImageData and fast Uint32Array downscaling matches exact RGBA mapping',()=>{
  resetJpegWorkerForTests();
  let allocs=0,lastPixels=null;
  global.wx={base64ToArrayBuffer:()=>new ArrayBuffer(8)};
  const canvas={width:0,height:0,getContext:()=>({
    createImageData:(w,h)=>{allocs++;return {data:new Uint8ClampedArray(w*h*4)};},
    putImageData:(img)=>{lastPixels=new Uint8Array(img.data);}
  }),toDataURL:()=>'data:image/jpeg;base64,AA=='};

  const src=patternedPixels(24,18);
  const first=encodeCameraFrame(canvas,{width:24,height:18,data:src.buffer},.9,12);
  assert.equal(first.width,12);assert.equal(first.height,9);assert.equal(allocs,1);
  for(let y=0;y<9;y++)for(let x=0;x<12;x++){
    const f=(Math.floor(y*18/9)*24+Math.floor(x*24/12))*4,t=(y*12+x)*4;
    assert.equal(lastPixels[t],src[f]);assert.equal(lastPixels[t+1],src[f+1]);assert.equal(lastPixels[t+2],src[f+2]);assert.equal(lastPixels[t+3],255);
  }
  encodeCameraFrame(canvas,{width:24,height:18,data:src.buffer},.9,12);
  assert.equal(allocs,1);
});

test('CameraBuffer duty-cycles listener, stays asleep while online inference is in-flight (Infinity), and wakes on demand',t=>{
  resetJpegWorkerForTests();
  t.mock.timers.enable({apis:['setInterval','setTimeout'],now:10000});
  let now=10000;t.mock.method(Date,'now',()=>now);
  let deliver,starts=0,stops=0,encodes=0,delay=Infinity;
  global.wx={base64ToArrayBuffer:()=>new ArrayBuffer(64)};
  const camera={onCameraFrame:cb=>(deliver=cb,{start(){starts++;},stop(){stops++;}})};
  const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}),toDataURL(){encodes++;return 'data:image/jpeg;base64,AA==';}};
  const buf=new CameraBuffer(camera,canvas,'quick',()=>{},()=>undefined,assert.fail,()=>false,()=>delay);
  t.after(()=>buf.stop());
  buf.start();assert.equal(starts,1);
  const px=patternedPixels(16,16).buffer;
  deliver({width:16,height:16,data:px});
  // Online request is in-flight (delay=Infinity): listener stops immediately and does NOT wake on timers!
  assert.equal(encodes,0);assert.equal(stops,1);
  t.mock.timers.tick(5000);
  assert.equal(starts,1);
  // Explicit wake resumes once online result finishes.
  buf.wake();assert.equal(starts,2);
  // Finite delay wakes AFTER delay (+15ms), never early!
  delay=600;
  deliver({width:16,height:16,data:px});
  assert.equal(stops,2);
  t.mock.timers.tick(600);
  assert.equal(starts,2);
  t.mock.timers.tick(20);
  assert.equal(starts,3);
});

test('LiveVision caps oversized frames at 960px, reports Infinity while in-flight, preserves lost-track species name and enables small-bird review',t=>{
  resetJpegWorkerForTests();
  let now=10000,socket;
  t.mock.method(Date,'now',()=>now);
  const exports=[],displayed=[],uploads=[];
  global.wx={
    getStorageSync:()=>'',setStorageSync(){},
    getFileSystemManager:()=>({readFile:o=>queueMicrotask(()=>o.success({data:new ArrayBuffer(4)})),unlinkSync(){}}),
    canvasToTempFilePath:o=>{exports.push(o);},
    connectSocket:()=>socket={onMessage(fn){this.msg=fn;},onError(){},onClose(){},close(){}},
    base64ToArrayBuffer:()=>new ArrayBuffer(8)
  };
  t.mock.method(network,'sendImage',(_c,_p,_f,_i,fields)=>{uploads.push(fields);return {abort(){}};});
  const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}),toDataURL:()=>'data:image/jpeg;base64,AA=='};
  const live=new LiveVision({},canvas,()=>'quick',()=>{},f=>displayed.push(f),assert.fail,true);
  t.after(()=>live.stop());
  live.connection={origin:'http://local.test',header:{}};live.path='/api/v1/vision/sessions/s1';live.listen();
  const send=data=>socket.msg({data:JSON.stringify({session_id:'s1',...data})});
  assert.equal(live.nextSampleDelay(now),Infinity);
  send({type:'vision.session.started'});
  assert.equal(live.nextSampleDelay(now),0);

  live.acceptFrame({width:1920,height:1080,data:new ArrayBuffer(1920*1080*4)});
  assert.equal(exports.length,1);
  assert.equal(exports[0].destWidth,960);assert.equal(exports[0].destHeight,540);assert.equal(exports[0].quality,.85);
  assert.equal(live.nextSampleDelay(now),Infinity);

  live.pending={id:'f1',capturedAt:new Date(now).toISOString(),image:new ArrayBuffer(8)};
  send({type:'vision.frame.result',frame_id:'f1',image_width:1280,image_height:720,tracks:[
    {track_id:3,state:'confirmed',visibility:'temporarily_lost',bbox:{x1:.2,y1:.2,x2:.4,y2:.5},recognizable:true,hits:5,short_side_px:80,detection_score:.7,
      species:{state:'candidate',stability:'stable',candidates:[{species_id:'tit',scientific_name:'Periparus venustulus',common_name_zh:'黄腹山雀',score_type:'relative_similarity',score:.82}]}},
    {track_id:4,state:'confirmed',visibility:'detected',bbox:{x1:.6,y1:.3,x2:.65,y2:.36},recognizable:false,hits:4,short_side_px:22,detection_score:.42,
      species:{state:'waiting_for_quality',candidates:[]}}
  ]});
  const frame=displayed.at(-1);
  assert.equal(frame.tracks[0].label,'候选 · 黄腹山雀（预测）');
  assert.equal(frame.tracks[1].reviewReason,'below_similarity_threshold');
  assert.equal(frozenResult(frame).subjects.length,1);
  assert.equal(frozenResult(frame).subjects[0].rank,4);
});

test('LiveSampling speeds up during tentative confirmation and relaxes once confirmed',()=>{
  const s=new LiveSampling();
  s.feedback([{id:1,appearance:'tentative'}]);
  assert.equal(s.interval('wait',200),450);assert.equal(s.interval('quick',200),450);
  s.feedback([{id:1,appearance:'confirmed',state:'waiting_for_quality'}]);
  assert.equal(s.interval('wait',200),450);
  for(let i=0;i<4;i++)s.feedback([{id:1,appearance:'confirmed',state:'candidate'}]);
  assert.equal(s.interval('wait',200),4000);
});

test('LiveReview retains Dongniao species across brief lost frames without duplicate API calls',async()=>{
  let calls=0,finish,current;
  const review=new LiveReview(()=>{calls++;return {result:new Promise(r=>finish=r),cancel(){}};},frame=>current=frame);
  const box={x1:.2,y1:.2,x2:.5,y2:.6};
  const reviewed={rank:1,name:'灰蓝山雀',score:.89,scoreType:'dongniao_confidence',scoreText:'懂鸟 89.0%'};
  const confirmed={id:7,box,appearance:'confirmed',state:'unknown',candidates:[],reviewReason:'below_similarity_threshold',label:'发现鸟形'};
  review.receive({tracks:[confirmed],image:new ArrayBuffer(8),capturedAt:new Date().toISOString()});
  finish({subjects:[{box,state:'candidate',candidates:[reviewed]}]});
  await new Promise(r=>setImmediate(r));
  assert.equal(calls,1);assert.equal(current.tracks[0].label,'灰蓝山雀 · 懂鸟 89.0%');

  review.receive({tracks:[{...confirmed,appearance:'lost',label:'暂时丢失 · 预测位置'}],image:new ArrayBuffer(8),capturedAt:new Date().toISOString()});
  assert.equal(current.tracks[0].label,'灰蓝山雀（预测）');
  review.receive({tracks:[confirmed],image:new ArrayBuffer(8),capturedAt:new Date().toISOString()});
  assert.equal(current.tracks[0].label,'灰蓝山雀 · 懂鸟 89.0%');
  assert.equal(calls,1);
  review.clear();
});

test('identify page avoids invisible liveFrameStatus setData and redundant viewport liveTracks repaints',()=>{
  let def;global.Page=v=>def=v;
  const mod=require.resolve('../.test-build/pages/identify/index.js');delete require.cache[mod];require(mod);
  const sets=[];
  const p={data:structuredClone(def.data),setData(v,done){sets.push(v);Object.assign(this.data,v);done?.();}};
  for(const [k,v] of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
  p._visible=true;p.data.liveActive=true;p.data.expanded=false;p.data.clueCollapsed=false;
  const ticks=[];
  global.wx={
    nextTick:fn=>ticks.push(fn),
    createSelectorQuery:()=>({
      in(){return this;},select(){return this;},boundingClientRect(){return this;},
      exec(done){done([{width:390,height:650,top:0,bottom:650},{bottom:60},{bottom:80},{top:500}]);}
    })
  };
  p._frame={id:'f1',width:390,height:650,tracks:[{id:1,box:{x1:.2,y1:.2,x2:.5,y2:.5},label:'候选 · 麻雀',appearance:'confirmed',candidates:[],scope:''}]};
  p.measureCameraViewport();ticks.shift()();
  const afterFirst=sets.filter(s=>'liveTracks' in s).length;
  assert.equal(afterFirst,1);
  p.measureCameraViewport();ticks.shift()();
  assert.equal(sets.filter(s=>'liveTracks' in s).length,1);

  p._liveFrameStatus='云端已收 4 帧 · 已返回 4 帧 · 1 个目标';
  p.expand();
  assert.equal(p.data.liveFrameStatus,'云端已收 4 帧 · 已返回 4 帧 · 1 个目标');
});

test('identify page skips 1Hz invisible captureRemaining setData and terminates worker on hide',t=>{
  resetJpegWorkerForTests();
  t.after(()=>resetJpegWorkerForTests());
  t.mock.timers.enable({apis:['setInterval','setTimeout'],now:10000});
  let def,terminated=0;global.Page=v=>def=v;
  const mod=require.resolve('../.test-build/pages/identify/index.js');delete require.cache[mod];require(mod);
  const sets=[];
  const p={data:structuredClone(def.data),setData(v,done){sets.push(v);Object.assign(this.data,v);done?.();}};
  for(const [k,v] of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
  p._visible=true;p.data.cameraReady=true;p.data.paused=false;p.data.mode='quick';
  const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}),toDataURL:()=>'data:image/jpeg;base64,AA=='};
  global.wx={
    createWorker:()=>({onMessage(){},postMessage(){},terminate(){terminated++;}}),
    createSelectorQuery:()=>({in(){return this;},select(){return this;},node(){return this;},exec(done){done([{node:canvas}]);}})
  };
  p._camera={onCameraFrame:()=>({start(){},stop(){}})};
  p.startCaptureBuffer();
  const before=sets.filter(s=>'captureRemaining' in s).length;
  t.mock.timers.tick(5000);
  assert.equal(sets.filter(s=>'captureRemaining' in s).length,before);
  p.onHide();
  assert.equal(terminated,1);
});

function mockWebGl(){
  const draws=[],readSizes=[],uniforms={};
  let createdFbos=0,deletedPrograms=0,deletedFbos=0;
  const gl={
    VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,
    ARRAY_BUFFER:5,STATIC_DRAW:6,FLOAT:7,TEXTURE0:10,TEXTURE_2D:11,
    TEXTURE_MIN_FILTER:12,TEXTURE_MAG_FILTER:13,TEXTURE_WRAP_S:14,TEXTURE_WRAP_T:15,
    LINEAR:16,CLAMP_TO_EDGE:17,RGBA:18,UNSIGNED_BYTE:19,FRAMEBUFFER:20,
    COLOR_ATTACHMENT0:21,FRAMEBUFFER_COMPLETE:22,DEPTH_TEST:23,CULL_FACE:24,
    BLEND:25,COLOR_BUFFER_BIT:26,UNPACK_ALIGNMENT:27,PACK_ALIGNMENT:28,TRIANGLE_STRIP:29,
    createShader:t=>({t}),shaderSource(){},compileShader(){},getShaderParameter:()=>true,deleteShader(){},
    createProgram:()=>({p:1}),attachShader(){},linkProgram(){},getProgramParameter:()=>true,
    deleteProgram(){deletedPrograms++;},useProgram(){},
    getUniformLocation:(_p,name)=>name,getAttribLocation:(_p,name)=>name==='a_position'?0:1,
    uniform1i(loc,v){uniforms[loc]=v;},uniform1f(loc,v){uniforms[loc]=v;},uniformMatrix3fv(loc,_,v){uniforms[loc]=v;},
    getExtension:()=>null,createBuffer:()=>({b:1}),bindBuffer(){},bufferData(){},
    vertexAttribPointer(){},enableVertexAttribArray(){},deleteBuffer(){},
    createFramebuffer:()=>{createdFbos++;return {f:1};},bindFramebuffer(){},framebufferTexture2D(){},
    checkFramebufferStatus:()=>22,deleteFramebuffer(){deletedFbos++;},
    createTexture:()=>({t:1}),activeTexture(){},bindTexture(){},texParameteri(){},texImage2D(){},deleteTexture(){},
    disable(){},viewport(){},clearColor(){},clear(){},flush(){},pixelStorei(){},
    drawArrays(){draws.push({flip:uniforms.u_flipY,zoom:uniforms.u_zoom});},
    readPixels(_x,_y,w,h,_fmt,_type,out){
      readSizes.push([w,h]);
      const src=patternedPixels(w,h);
      out.set(src);
    }
  };
  return {gl,draws,readSizes,uniforms,counts:()=>({createdFbos,deletedPrograms,deletedFbos})};
}

test('iOS idle CameraBuffer (idleNoFrame=true) attaches ZERO onCameraFrame listeners until online fallback needs it',()=>{
  resetJpegWorkerForTests();
  let attached=0,started=0,delay=null;
  const camera={onCameraFrame(){attached++;return {start(){started++;},stop(){}};}};
  global.wx={getDeviceInfo:()=>({platform:'ios'})};
  const buf=new CameraBuffer(camera,{},'quick',()=>{},()=>undefined,assert.fail,()=>false,()=>delay,true);
  buf.start();
  assert.equal(attached,0);
  assert.equal(started,0);
  delay=0;
  buf.wake();
  assert.equal(attached,1);
  assert.equal(started,1);
  buf.stop();
});

test('VkLiveCamera uses 1-frame delayed FBO + 8-strip pipelined readPixels (empty command buffer) + chunked Worker assembly with zero single-frame stall',async t=>{
  resetJpegWorkerForTests();
  t.after(()=>resetJpegWorkerForTests());
  const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
  const workerSource=fs.readFileSync(path.resolve(__dirname,'../miniprogram/workers/jpeg-encoder.js'),'utf8');
  const mock=mockWebGl();
  const canvas={width:0,height:0,getContext:()=>mock.gl};
  let rafCb=null,destroyed=0,mainOnMsg=null,workerOnMsg=null,maxChunkBytes=0;
  const accepted=[];
  let readyCount=0,wantSample=false;
  const dt=new Float32Array([1,0,0,0,1,0,0,0,1]);
  vm.runInNewContext(workerSource,{
    worker:{
      onMessage(cb){workerOnMsg=cb;},
      postMessage(msg){queueMicrotask(()=>mainOnMsg?.(msg));}
    },
    Uint8Array,Uint16Array,Int32Array,Float64Array,ArrayBuffer,Math,Error,Object,Number
  });
  global.wx={
    getDeviceInfo:()=>({platform:'ios'}),
    getWindowInfo:()=>({pixelRatio:2}),
    setStorageSync(){},
    createWorker(){
      return {
        onMessage(cb){mainOnMsg=cb;},
        postMessage(msg){
          if(msg&&msg.chunk)maxChunkBytes=Math.max(maxChunkBytes,msg.chunk.byteLength);
          queueMicrotask(()=>workerOnMsg?.(msg));
        },
        terminate(){}
      };
    },
    createVKSession(opts){
      assert.equal(opts.version,'v1');
      assert.equal(opts.track.plane.mode,1);
      assert.equal(opts.gl,mock.gl);
      return {
        start(cb){cb(null);},
        on(){},
        requestAnimationFrame(cb){rafCb=cb;return 1;},
        cancelAnimationFrame(){},
        getVKFrame:()=>({
          getCameraTexture:()=>({yTexture:{y:1},uvTexture:{uv:1}}),
          getDisplayTransform:()=>dt
        }),
        destroy(){destroyed++;}
      };
    }
  };
  assert.equal(canUseVkLiveCamera(),true);
  const vk=new VkLiveCamera(
    canvas,390,650,null,
    ()=>wantSample?{maxSide:640,accept:(enc,sig)=>{accepted.push({enc,sig});wantSample=false;return true;}}:null,
    ()=>{readyCount++;},
    reason=>assert.fail('unexpected fallback: '+reason)
  );
  vk.setZoom(2.5);
  vk.start();
  // Tick 3 preview frames while LiveVision is NOT due -> 3 GPU draws (u_flipY=1.0, u_zoom=2.5), ZERO readPixels!
  for(let i=0;i<3;i++)rafCb();
  assert.equal(readyCount,1);
  assert.equal(mock.draws.length,3);
  assert.deepEqual(mock.draws[0],{flip:1,zoom:2.5});
  assert.equal(mock.readSizes.length,0);

  // Frame T: LiveVision requests 1 sample -> renders FBO (flip=-1) with ZERO readPixels (no GPU stall!).
  wantSample=true;
  rafCb();
  assert.equal(mock.readSizes.length,0,'Frame T must NOT call synchronous readPixels');
  assert.equal(mock.draws[mock.draws.length-1].flip,-1);
  assert.equal(mock.draws[mock.draws.length-1].zoom,2.5);

  // Frame T+1: 1-frame GPU fence -> STILL ZERO readPixels so Metal finishes offscreen FBO asynchronously!
  rafCb();
  assert.equal(mock.readSizes.length,0,'Frame T+1 waits 1 full frame for GPU fence before first strip');

  // Frames T+2 .. T+9: reads ONLY 1 small strip (1/8 height = 384x80 = ~120 KB) per frame BEFORE screen draw!
  for(let s=1;s<=8;s++){
    rafCb();
    assert.equal(mock.readSizes.length,s);
    assert.equal(mock.readSizes[s-1][1],80);
  }
  await new Promise(r=>setTimeout(r,30));
  assert.ok(maxChunkBytes<=140*1024,'each strip postMessage stays tiny (~120 KB) to avoid iOS copy stall');
  assert.equal(accepted.length,1);
  assert.equal(accepted[0].enc.encoder,'vk-webgl-pipelined');
  assert.equal(accepted[0].sig.length,64);
  const dims=jpegDimensions(new Uint8Array(accepted[0].enc.image),false);
  assert.deepEqual(dims,{width:384,height:640});

  // Shutter photo also uses the non-blocking 1-frame delayed + 8-strip pipeline at <=1280px!
  const photoPromise=vk.capturePhoto();
  for(let i=0;i<10;i++)rafCb();
  const photo=await photoPromise;
  assert.ok(Math.max(photo.width,photo.height)>=720);
  assert.deepEqual(jpegDimensions(new Uint8Array(photo.image),false),{width:photo.width,height:photo.height});
  vk.stop();
  assert.equal(destroyed,1);
  assert.equal(mock.counts().deletedPrograms,1);
  assert.equal(mock.counts().deletedFbos,mock.counts().createdFbos);
  assert.equal(mock.counts().deletedFbos,2);
});

test('VkLiveCamera retries v1 once, then upgrades to v2 before falling back cleanly when VKSession stays unavailable',async()=>{
  resetJpegWorkerForTests();
  const mock=mockWebGl();
  const canvas={width:0,height:0,getContext:()=>mock.gl};
  const versions=[];
  let startCalls=0,fallbackReason='';
  global.wx={
    getDeviceInfo:()=>({platform:'ios'}),
    getWindowInfo:()=>({pixelRatio:2}),
    setStorageSync(){},
    createVKSession(opts){
      versions.push(opts.version);
      return {
        start(cb){startCalls++;cb(new Error('camera busy'));},
        on(){},requestAnimationFrame:()=>1,cancelAnimationFrame(){},destroy(){}
      };
    }
  };
  const vk=new VkLiveCamera(canvas,390,650,null,()=>null,()=>{},r=>{fallbackReason=r;});
  vk.start();
  await new Promise(r=>setTimeout(r,260));
  assert.deepEqual(versions,['v1','v2']);
  assert.equal(startCalls,3); // v1 attempt 1 + v1 retry + v2 attempt
  assert.equal(fallbackReason,'vk-start-error');
});

test('identify page on iOS keeps idle <camera> 100% listener-free, uses VKSession when live enabled, ignores cameraStopped during vkActive, and exits cleanly',async t=>{
  resetJpegWorkerForTests();
  t.after(()=>resetJpegWorkerForTests());
  let def,onFrameCalls=0,vkCreated=0,vkDestroyed=0;
  global.Page=v=>def=v;
  const mod=require.resolve('../.test-build/pages/identify/index.js');delete require.cache[mod];require(mod);
  const p={data:structuredClone(def.data),setData(v,done){Object.assign(this.data,v);done?.();}};
  for(const [k,v] of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
  p._visible=true;p.data.view='live';p.data.paused=false;p.data.mode='quick';
  const mock=mockWebGl();
  const vkCanvas={width:0,height:0,getContext:()=>mock.gl};
  const encCanvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}),toDataURL:()=>'data:image/jpeg;base64,AA=='};
  global.wx={
    getDeviceInfo:()=>({platform:'ios'}),
    getWindowInfo:()=>({windowWidth:390,windowHeight:700,pixelRatio:2}),
    getStorageSync:()=>'',setStorageSync(){},
    nextTick:fn=>fn(),
    connectSocket:()=>({onMessage(){},onError(){},onClose(){},close(){}}),
    createWorker:()=>({onMessage(){},postMessage(){},terminate(){}}),
    createVKSession:()=>{vkCreated++;return {start(cb){cb(null);},on(){},requestAnimationFrame:()=>1,cancelAnimationFrame(){},destroy(){vkDestroyed++;}};},
    createSelectorQuery(){
      const selected=[];
      return {
        in(){return this;},
        select(sel){selected.push(sel);return this;},
        node(){return this;},
        boundingClientRect(){return this;},
        exec(done){
          done(selected.map(s=>s==='#vk-viewfinder'?{node:vkCanvas}:s==='#vision-encoder'?{node:encCanvas}:{width:390,height:650,top:0,bottom:650}));
        }
      };
    }
  };
  p._camera={onCameraFrame(){onFrameCalls++;return {start(){},stop(){}};},setZoom(){}};
  // 1. Camera becomes ready (live recognition OFF) -> ZERO onCameraFrame listeners attached on iOS!
  p.cameraReady({detail:{maxZoom:5}});
  assert.equal(p.data.cameraReady,true);
  assert.equal(p.data.bufferReady,true);
  assert.equal(onFrameCalls,0);
  // 2. Toggle live recognition ON -> switches to VKSession WebGL viewfinder (vkActive=true), still ZERO onCameraFrame!
  p.toggleVision();
  assert.equal(p.data.liveActive,true);
  assert.equal(p.data.vkActive,true);
  // Unmounting <camera> may fire bindstop -> must be ignored while vkActive=true!
  p.cameraStopped();
  assert.equal(p.data.vkActive,true);
  assert.equal(p.data.paused,false);
  await new Promise(r=>setTimeout(r,160));
  assert.equal(vkCreated,1);
  assert.equal(onFrameCalls,0);
  // 3. Stop live recognition -> destroys VKSession and restores <camera> cleanly!
  p.stopVision();
  assert.equal(p.data.liveActive,false);
  assert.equal(p.data.vkActive,false);
  assert.equal(vkDestroyed,1);
});
