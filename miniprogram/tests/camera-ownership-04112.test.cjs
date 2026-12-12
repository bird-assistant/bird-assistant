const {test}=require('node:test'),assert=require('node:assert/strict');
const {encodeCameraFrame,releaseCameraEncoder,cameraEncoding}=require('../.test-build/services/canvas-readback.js');
const {resetJpegWorkerForTests}=require('../.test-build/services/jpeg-worker.js');
const {CameraBuffer}=require('../.test-build/services/camera-buffer.js');
const {encodeRgbaToJpeg}=require('../miniprogram/workers/jpeg-encoder.js');
const {jpegDimensions}=require('../.test-build/services/jpeg-dimensions.js');
const ticks=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
function pixels(w,h){const b=new Uint8Array(w*h*4);for(let i=0;i<b.length;i+=4){b[i]=(i*7)%256;b[i+1]=(i*13+71)%256;b[i+2]=(i*3+47)%256;b[i+3]=255;}return b;}
function transferringWorker(onPost){let receive;return {onMessage(cb){receive=cb;},postMessage(msg,tr){const copied=structuredClone(msg,{transfer:tr||[]});onPost?.(copied);queueMicrotask(()=>receive({id:copied.id,ok:true,jpeg:encodeRgbaToJpeg(copied.rgba,copied.width,copied.height,copied.quality)}));},terminate(){}};}

test('real transfer semantics cannot detach the native RGBA owned by replay or native fallback',async t=>{
 resetJpegWorkerForTests();t.after(resetJpegWorkerForTests);const input=pixels(48,32),original=input.slice();
 global.wx={createWorker:()=>transferringWorker()};
 const canvas={getContext(){assert.fail('worker path must not touch canvas');}};
 const result=await encodeCameraFrame(canvas,{width:48,height:32,data:input.buffer},.90);
 assert.equal(input.byteLength,48*32*4);assert.deepEqual(input,original);assert.deepEqual(jpegDimensions(new Uint8Array(result.image),false),{width:48,height:32});
});

test('shared live JPEG and replay survive an actual transferred worker request',async t=>{
 resetJpegWorkerForTests();t.after(resetJpegWorkerForTests);let send;
 global.wx={createWorker:()=>transferringWorker()};
 const canvas={getContext(){assert.fail('worker path must not touch canvas');}};
 let shared;
 const engine=new CameraBuffer({onCameraFrame(cb){send=cb;return {start(){},stop(){}};}},canvas,'wait',()=>{},frame=>shared=encodeCameraFrame(canvas,frame,.90),assert.fail);
 t.after(()=>engine.stop());engine.start();const b=pixels(48,32);send({width:48,height:32,data:b.buffer});await ticks();
 const output=await shared;await ticks();assert.ok(engine.policy.bytes>0);assert.equal(b.byteLength,48*32*4);assert.equal(engine.policy.bytes,output.image.byteLength);
});

test('worker kill after transfer falls back using intact original pixels and quality',async t=>{
 resetJpegWorkerForTests();t.after(resetJpegWorkerForTests);let killed,seen,exported;
 const original=pixels(40,24);
 global.wx={createWorker:()=>({onMessage(){},onProcessKilled(fn){killed=fn;},postMessage(msg,tr){structuredClone(msg,{transfer:tr});queueMicrotask(()=>killed());},terminate(){}}),base64ToArrayBuffer:()=>encodeRgbaToJpeg(original,40,24,.90)};
 const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(img){seen=img.data.slice();}}),toDataURL(_mime,q){exported=q;return 'data:image/jpeg;base64,AA==';}};
 const output=await encodeCameraFrame(canvas,{width:40,height:24,data:original.buffer},.90);
 assert.deepEqual(new Uint8Array(seen.buffer),original);assert.equal(original.byteLength,40*24*4);assert.equal(exported,.90);assert.equal(output.encoder,'sync-fallback');
});

test('one encoding owner rejects overlapping work and releases cleanly on cancellation',async t=>{
 resetJpegWorkerForTests();t.after(resetJpegWorkerForTests);let posts=0,current=true;
 global.wx={createWorker:()=>({onMessage(){},postMessage(){posts++;},terminate(){}})};
 const canvas={},frame={width:16,height:16,data:pixels(16,16).buffer};
 const pending=encodeCameraFrame(canvas,frame,.90,0,()=>current);assert.ok(cameraEncoding(canvas));
 assert.equal(encodeCameraFrame(canvas,frame,.90),undefined);assert.equal(posts,1);
 current=false;releaseCameraEncoder();await assert.rejects(pending,/停止/);assert.equal(cameraEncoding(canvas),false);
});

test('worker encoder requests experimental mode only on iOS and can fall back to regular worker creation',async t=>{
 resetJpegWorkerForTests();t.after(resetJpegWorkerForTests);const opts=[];
 global.wx={getDeviceInfo:()=>({platform:'ios'}),createWorker(_path,options){opts.push(options);if(options)throw Error('not supported');return transferringWorker();}};
 await encodeCameraFrame({}, {width:16,height:16,data:pixels(16,16).buffer},.90);
 assert.deepEqual(opts,[{useExperimentalWorker:true},undefined]);
});

test('invalid worker handle is terminated before native canvas fallback',async t=>{
 resetJpegWorkerForTests();t.after(resetJpegWorkerForTests);let disposed=0;
 global.wx={createWorker:()=>({terminate(){disposed++;}}),base64ToArrayBuffer:()=>new ArrayBuffer(4)};
 const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}),toDataURL:()=>'data:image/jpeg;base64,AA=='};
 assert.equal(encodeCameraFrame(canvas,{width:16,height:16,data:pixels(16,16).buffer},.90).encoder,'sync-fallback');assert.equal(disposed,1);
});

test('two consecutive worker process kills stop recreation and keep native fallback available',async t=>{
 resetJpegWorkerForTests();t.after(resetJpegWorkerForTests);let created=0,killed;
 global.wx={createWorker(){created++;return {onMessage(){},onProcessKilled(fn){killed=fn;},postMessage(){queueMicrotask(()=>killed());},terminate(){}};},base64ToArrayBuffer:()=>new ArrayBuffer(4)};
 const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}),toDataURL:()=>'data:image/jpeg;base64,AA=='};
 for(let i=0;i<4;i++){const encoded=await encodeCameraFrame(canvas,{width:16,height:16,data:pixels(16,16).buffer},.90);assert.equal(encoded.encoder,'sync-fallback');}
 assert.equal(created,2);
});
