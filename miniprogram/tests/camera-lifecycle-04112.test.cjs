const {test}=require('node:test');
const assert=require('node:assert/strict');
const {encodeCameraFrame,warmCameraEncoder,releaseCameraEncoder,cameraEncoding}=require('../.test-build/services/canvas-readback.js');
const {resetJpegWorkerForTests}=require('../.test-build/services/jpeg-worker.js');
const {encodeRgbaToJpeg}=require('../miniprogram/workers/jpeg-encoder.js');
const {LiveReview}=require('../.test-build/services/live-review.js');
const {LiveVision}=require('../.test-build/services/vision-live.js');
const track={id:1,box:{x1:.2,y1:.2,x2:.5,y2:.5},label:'候选 · 麻雀',appearance:'confirmed',candidates:[],scope:''};
const frame=tracks=>({id:'f1',width:390,height:650,image:new ArrayBuffer(4),capturedAt:new Date().toISOString(),tracks});

function page(t){
  t.mock.timers.enable({apis:['setTimeout','Date'],now:10000});
  t.mock.method(LiveVision.prototype,'start',async()=>{});
  t.mock.method(LiveVision.prototype,'stop',()=>{});
  let def;
  global.Page=v=>def=v;
  const mod=require.resolve('../.test-build/pages/identify/index.js');
  delete require.cache[mod];require(mod);
  const p={data:structuredClone(def.data),setData(v,done){Object.assign(this.data,v);done?.();}};
  for(const [k,v] of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
  const view={width:390,height:650,top:0,bottom:650};
  global.wx={
    nextTick:fn=>fn(),
    createSelectorQuery:()=>({
      in(){return this;},select(){return this;},node(){this.nodeQuery=true;return this;},boundingClientRect(){return this;},
      exec(done){done(this.nodeQuery?[{node:{}},view]:[view,{bottom:60},{bottom:80},{top:500}]);}
    })
  };
  Object.assign(p.data,{cameraReady:true,bufferReady:true,liveActive:false,expanded:true,clueCollapsed:false});
  Object.assign(p,{_visible:true,_camera:{},_buffer:{wake(){}},measureClues(){}});
  p.toggleVision();
  return {p,view};
}

test('a no-bird response clears reprojected boxes immediately, before the stale timer',t=>{
  const {p,view}=page(t);
  p._live.result(frame([track]));
  view.width=430;p.measureCameraViewport();
  assert.equal(p.data.liveTracks.length,1);
  p._live.result(frame([]));
  assert.deepEqual(p.data.liveTracks,[]);
});

for(const gesture of ['tap','swipe','split'])test('progress catches up on '+gesture+' and clears on stop',t=>{
  const {p}=page(t);
  if(gesture==='split')p.setData(p.autoClueLayout(false));else p.toggleClues();
  p._live.progressChanged({phase:'encoding'});
  assert.notEqual(p.data.liveFrameStatus,'正在准备画面');
  if(gesture==='split')p.setData(p.autoClueLayout(true));
  if(gesture==='tap')p.toggleClues();
  if(gesture==='swipe'){
    p.clueStart({touches:[{clientX:10,clientY:60}]});
    p.clueMove({touches:[{clientX:10,clientY:10}]});
    p.clueEnd();
  }
  assert.equal(p.data.liveFrameStatus,'正在准备画面');
  const old=p._live;p.stopVision();old.progressChanged({phase:'encoding'});
  assert.equal(p.data.liveFrameStatus,'');assert.equal(p._liveFrameStatus,'');
});

test('wait mode uses the real five-second countdown in the first shutter paint',t=>{
  const {p}=page(t);p.stopVision();
  p.data.mode='wait';p.discardBuffer=()=>{};
  p._buffer={trigger(){this.policy.bursting=true;},policy:{discardSelected(){},remaining:()=>5}};
  let quality;p._camera.takePhoto=options=>quality=options.quality;
  p.shutterPhoto();
  assert.equal(quality,'original');assert.equal(p.data.captureBurst,true);assert.equal(p.data.captureRemaining,5);
});

test('lost-only predictions cannot start a new review or hold a shutter waiter',()=>{
  let submitted=0;
  const review=new LiveReview(()=>{submitted++;return {result:new Promise(()=>{}),cancel(){}};},()=>{});
  review.receive(frame([track]));
  review.receive(frame([{...track,appearance:'lost',reviewReason:'ambiguous_candidates'}]));
  const pending=review.pendingPhotoReview();review.clear();
  assert.equal(submitted,0);assert.equal(pending,undefined);
});

function encoder(t,createWorker){
  resetJpegWorkerForTests();t.after(resetJpegWorkerForTests);
  global.wx={createWorker,base64ToArrayBuffer:()=>new ArrayBuffer(4)};
  const input={width:16,height:16,data:new ArrayBuffer(1024)};
  const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}),toDataURL:()=>'data:image/jpeg;base64,AA=='};
  return {draw:()=>encodeCameraFrame(canvas,input,.90),canvas};
}

for(const handler of ['onMessage','onProcessKilled','onError'])test('worker refuses '+handler+' during warm-up, camera still starts',async t=>{
  let closed=0;
  const {draw}=encoder(t,()=>({onMessage(){},postMessage(){},terminate(){closed++;},[handler](){throw Error('unsupported');}}));
  warmCameraEncoder();
  assert.equal(closed,1);assert.equal((await draw()).encoder,'sync-fallback');
});

test('truncated and wrong-size worker JPEGs trip fallback after two bad replies',async t=>{
  let posts=0,closed=0,receive;
  const {draw}=encoder(t,()=>({onMessage(fn){receive=fn;},postMessage(m){
    posts++;
    const jpeg=encodeRgbaToJpeg(m.rgba,posts===1?16:8,16,.90);
    queueMicrotask(()=>receive({id:m.id,ok:true,jpeg:posts===1?jpeg.slice(0,-2):jpeg}));
  },terminate(){closed++;}}));
  for(let i=0;i<4;i++)assert.equal((await draw()).encoder,'sync-fallback');
  assert.equal(posts,2);assert.equal(closed,1);
});

test('release cannot restart encoding through the fallback canvas',async t=>{
  const {draw,canvas}=encoder(t,()=>({onMessage(){},postMessage(){},terminate(){}}));
  const pending=draw();releaseCameraEncoder();
  await assert.rejects(pending,/停止/);assert.equal(cameraEncoding(canvas),false);
});

test('late replies and process events from a timed-out worker cannot touch its replacement',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:10000});
  const workers=[];
  const {draw}=encoder(t,()=>{
    const w={onMessage(fn){this.reply=fn;},onProcessKilled(fn){this.kill=fn;},postMessage(m){this.request=m;},terminate(){}};
    workers.push(w);return w;
  });
  const first=draw();t.mock.timers.tick(10001);
  assert.equal((await first).encoder,'sync-fallback');
  const second=draw(),m=workers[1].request;
  workers[0].kill();workers[0].reply({id:m.id,ok:false});
  workers[1].reply({id:m.id,ok:true,jpeg:encodeRgbaToJpeg(m.rgba,16,16,.90)});
  assert.equal((await second).encoder,'worker-jpeg');
});
