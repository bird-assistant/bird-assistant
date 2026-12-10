const {test}=require('node:test'),assert=require('node:assert/strict');
const {startRecognition}=require('../.test-build/services/recognition.js');
const audio=require('../.test-build/services/audio-network.js'),network=require('../.test-build/services/vision-network.js');
const input={kind:'audio',filePath:'recording.mp3',reference:'review-audio'},origin='https://test.invalid';
const flush=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
function environment(t){
 const fs={getFileInfo:o=>o.success({size:100}),readFile:o=>o.success({data:Uint8Array.from([73,68,51,4]).buffer})};let uploads=0;
 global.wx={getExtConfigSync:()=>({visionOrigin:origin}),getStorageSync:()=>'',getFileSystemManager:()=>fs,request:o=>{o.success({statusCode:200,data:{status:'ready',models:[{ready:true}]}});return {abort(){}};},uploadFile:()=>{uploads++;return {abort(){}};}};
 t.mock.method(network,'connectBusiness',async()=>({origin,header:{Authorization:'Bearer test-session'}}));return {fs,uploads:()=>uploads};
}
test('a silent recognition upload settles, aborts once and ignores a late success',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let callbacks,aborted=0,finished=false,error;
 const job=startRecognition({upload:(_input,success,fail)=>{callbacks={success,fail};return {abort(){aborted++;}};}},input);job.result.catch(e=>{finished=true;error=e;});t.mock.timers.tick(70000);await flush();assert.equal(finished,true);assert.equal(error.code,'TIMEOUT');assert.equal(aborted,1);callbacks.success({statusCode:200,data:'{}'});job.cancel();assert.equal(aborted,1);
});
for(const stage of ['file-info','file-read','readiness'])test('silent audio '+stage+' settles without sending a recording',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const e=environment(t);if(stage==='file-info')e.fs.getFileInfo=()=>{};else if(stage==='file-read')e.fs.readFile=()=>{};else wx.request=()=>({abort(){}});
 let finished=false;const job=audio.startAudioRecognition(input);job.result.catch(()=>finished=true);await flush();t.mock.timers.tick(70000);await flush();assert.equal(finished,true);assert.equal(e.uploads(),0);job.cancel();
});
test('cancelling audio readiness clears its deadline and cannot start a late upload',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const e=environment(t);let ready,aborted=0;wx.request=o=>{ready=o;return {abort(){aborted++;}};};const job=audio.startAudioRecognition(input),rejected=assert.rejects(job.result,e=>e.code==='CANCELLED');await flush();job.cancel();await rejected;ready.success({statusCode:200,data:{status:'ready',models:[{ready:true}]}});t.mock.timers.tick(70000);await flush();assert.equal(e.uploads(),0);assert.equal(aborted,1);
});
test('a cancelled upload returning an old 401 cannot clear a newer connection',async t=>{
 environment(t);let upload,invalidated=0;t.mock.method(network,'forgetConnection',()=>invalidated++);wx.uploadFile=o=>{upload=o;return {abort(){}};};const job=audio.startAudioRecognition(input),rejected=assert.rejects(job.result,e=>e.code==='CANCELLED');await flush();job.cancel();await rejected;upload.success({statusCode:401,data:'{}'});assert.equal(invalidated,0);
});
for(const stage of ['image-info','compression','file-read'])test('silent photo '+stage+' settles and preserves the original',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const removed=[];
 const reply=(o,value,stall)=>{if(stall)return new Promise(()=>{});o.success?.(value);return Promise.resolve(value);};
 global.wx={getStorageSync:()=>'',getImageInfo:o=>reply(o,{width:1600,height:1200},stage==='image-info'),compressImage:o=>reply(o,{tempFilePath:'compressed.jpg'},stage==='compression'),getFileSystemManager:()=>({readFile(){},unlinkSync:p=>removed.push(p)})};
 let finished=false,error;const work=network.photoBytes('original.jpg').catch(e=>{finished=true;error=e;});await flush();t.mock.timers.tick(15000);await flush();assert.equal(finished,true);await work;assert.match(error.message,/超时/);assert.ok(!removed.includes('original.jpg'));if(stage==='file-read')assert.deepEqual(removed,['compressed.jpg']);
});
test('photo preparation accepts promise and callback bridges and cleans only its bounded copy',async()=>{
 for(const kind of ['promise','callback']){
  const removed=[],data=Uint8Array.from([255,216,255,217]).buffer,requests=[];
  const reply=(o,value)=>kind==='promise'?Promise.resolve(value):o.success(value);
  global.wx={getStorageSync:()=>'',getImageInfo:o=>reply(o,{width:8000,height:6000}),compressImage:o=>{requests.push(o);return reply(o,{tempFilePath:'copy.jpg'});},getFileSystemManager:()=>({readFile:o=>o.success({data}),unlinkSync:p=>removed.push(p)})};
  assert.deepEqual(await network.photoBytes('original.jpg'),data);assert.deepEqual(removed,['copy.jpg']);assert.ok(requests[0].compressedWidth*requests[0].compressedHeight<=3840*2160);
 }
});
test('a compression copy arriving after timeout is reclaimed without deleting the original',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let compression;const removed=[];
 global.wx={getStorageSync:()=>'',getImageInfo:o=>o.success({width:800,height:600}),compressImage:o=>{compression=o;},getFileSystemManager:()=>({unlinkSync:p=>removed.push(p)})};
 const work=network.photoBytes('original.jpg'),rejected=assert.rejects(work,/超时/);await flush();t.mock.timers.tick(15000);await rejected;compression.success({tempFilePath:'late-copy.jpg'});assert.deepEqual(removed,['late-copy.jpg']);
});
