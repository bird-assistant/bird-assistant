const {test}=require('node:test'),assert=require('node:assert/strict');
const network=require('../.test-build/services/vision-network.js');
const {startTranscription}=require('../.test-build/services/transcription-network.js');
const flush=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
function environment(t){
 const connection={origin:'https://test.invalid',header:{Authorization:'Bearer test-session'}},fs={getFileInfo:o=>o.success({size:4}),readFile:o=>o.success({data:new Uint8Array([1,2,3,4]).buffer})};let sent=0;
 global.wx={getExtConfigSync:()=>({visionOrigin:connection.origin}),getStorageSync:()=>'',getFileSystemManager:()=>fs,arrayBufferToBase64:()=> 'AQIDBA==',request:o=>{sent++;return {abort(){}};}};
 t.mock.method(network,'connectBusiness',async()=>connection);return {fs,connection,sent:()=>sent};
}
for(const stage of ['file-info','file-read','request'])test('silent speech transcription '+stage+' settles and retains the original',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const e=environment(t);let done=false,error,aborted=0;
 if(stage==='file-info')e.fs.getFileInfo=()=>{};else if(stage==='file-read')e.fs.readFile=()=>{};else wx.request=()=>({abort(){aborted++;}});
 const job=startTranscription('original.wav','speech-review');job.result.catch(e=>{done=true;error=e;});await flush();t.mock.timers.tick(40000);await flush();assert.equal(done,true);assert.match(error.message,/超时/);assert.equal(e.sent(),0);if(stage==='request')assert.equal(aborted,1);job.cancel();
});
test('cancelling a silent speech file read cannot send a late recording',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const e=environment(t);let read;e.fs.readFile=o=>{read=o;};const job=startTranscription('original.wav','speech-review'),rejected=assert.rejects(job.result,e=>e.code==='CANCELLED');await flush();job.cancel();await rejected;read.success({data:new Uint8Array([1,2,3,4]).buffer});t.mock.timers.tick(40000);await flush();assert.equal(e.sent(),0);
});
test('cancelled speech requests ignore late 401 replies and retain a newer session',async t=>{
 environment(t);let response,invalidated=0;t.mock.method(network,'forgetConnection',()=>invalidated++);wx.request=o=>{response=o;return {abort(){}};};const job=startTranscription('original.wav','speech-review'),rejected=assert.rejects(job.result,e=>e.code==='CANCELLED');await flush();job.cancel();await rejected;response.success({statusCode:401,data:{}});assert.equal(invalidated,0);
});
test('a current speech 401 invalidates only the connection used for that request',async t=>{
 const e=environment(t);let invalidated;t.mock.method(network,'forgetConnection',value=>invalidated=value);wx.request=o=>{o.success({statusCode:401,data:{}});return {abort(){}};};await assert.rejects(startTranscription('original.wav','speech-review').result,e=>e.code==='HTTP_ERROR');assert.equal(invalidated,e.connection);
});
