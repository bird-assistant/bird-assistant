const {test}=require('node:test'),assert=require('node:assert/strict');
const {LiveVision}=require('../.test-build/services/vision-live.js');
const {CameraBuffer}=require('../.test-build/services/camera-buffer.js');
const network=require('../.test-build/services/vision-network.js');
function liveFixture(t){
 let now=10000;const writes=[],sent=[],failures=[];t.mock.method(Date,'now',()=>now);
 global.wx={base64ToArrayBuffer:()=>Uint8Array.from([255,216,255,217]).buffer,setStorageSync:(key,value)=>writes.push({key,value:structuredClone(value)}),getStorageSync:()=>''};
 t.mock.method(network,'sendImage',(_connection,_path,_field,_image,fields)=>{sent.push(fields);return{abort(){}};});
 const canvas={width:2,height:2,getContext:()=>({createImageData:()=>({data:new Uint8Array(16)}),putImageData(){now+=30;}}),toDataURL(){now+=150;return'data:image/jpeg;base64,/9j/2Q==';}};
 const live=new LiveVision({},canvas,()=>'quick',()=>{},()=>{},e=>failures.push(e),true);live.ready=true;live.connection={origin:'https://secret.invalid',header:{Authorization:'Bearer PRIVATE'}};t.after(()=>live.stop());
 return {live,writes,sent,failures,frame:()=>live.acceptFrame({width:2,height:2,data:new ArrayBuffer(16)})};
}
test('a live frame is timestamped at camera admission rather than after a slow pixel copy and JPEG',t=>{
 const f=liveFixture(t);f.frame();assert.equal(Date.parse(f.sent[0].captured_at),10000);assert.equal(f.live.diagnostics().lastEncodeMs,180);assert.equal(f.live.diagnostics().maxEncodeMs,180);assert.equal(f.live.diagnostics().totalEncodeMs,180);assert.equal(f.live.diagnostics().sent,1);assert.deepEqual(f.failures,[]);
});
test('camera timing is written once on stop, never per frame, without pixels, paths or credentials',t=>{
 const f=liveFixture(t);f.frame();assert.equal(f.writes.length,0);f.live.stop();f.live.stop();assert.equal(f.writes.length,1);assert.equal(f.writes[0].key,'bird-assistant.live-diagnostic.v1');assert.equal(f.writes[0].value.lastEncodeMs,180);assert.equal(f.writes[0].value.width,2);assert.doesNotMatch(JSON.stringify(f.writes),/PRIVATE|secret|Authorization|captured_at|base64|image/);
});
test('a run without encoded frames does not erase the last useful camera diagnostic',t=>{
 const f=liveFixture(t);f.live.stop();assert.equal(f.writes.length,0);
});
test('a shared online/local replay sample retains its admission time across expensive online encoding',t=>{
 t.mock.timers.enable({apis:['setInterval','Date'],now:10000});let deliver;const input=new Uint8Array(16*16*4);for(let i=0;i<input.length;i++)input[i]=(i*7)%251;
 const camera={onCameraFrame:f=>(deliver=f,{start(){},stop(){}})},shared={width:16,height:16,image:new ArrayBuffer(8)};
 const buffer=new CameraBuffer(camera,{},'wait',()=>{},()=>{t.mock.timers.tick(180);return shared;},assert.fail);t.after(()=>buffer.stop());buffer.start();deliver({width:16,height:16,data:input.buffer});assert.equal(buffer.trigger(),true);buffer.policy.tick(Date.now()+5000);const selected=buffer.policy.selected();assert.equal(selected.length,1);assert.equal(selected[0].at,10000);assert.equal(selected[0].image,shared.image);
});
