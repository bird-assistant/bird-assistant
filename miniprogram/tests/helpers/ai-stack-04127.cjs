// Exercise the deployed HTTPS client's serializers unchanged. Only the wx network boundary
// maps the expected business host to this test's own ephemeral loopback port.
const assert=require('node:assert/strict');
const {environment,build,host,tap}=require('./received-books.cjs');
const port=process.env.BIRD_LOCAL_PORT;
assert.match(port,/^[1-9][0-9]{1,4}$/);
environment();
const sent=[],pcm=new ArrayBuffer(38400);
let imageSource;
const canvas={
 getContext(){return {drawImage(){},fillRect(){}}},
 createImage(){return {width:96,height:64,set src(path){assert.ok(['wxfile://synthetic','wxfile://cover'].includes(path));imageSource=path;this.onload()}}}
};
const query={in(){return this},select(){return this},fields(){return this},exec(done){done([{node:canvas}])}};
Object.assign(wx,{
 getDeviceInfo:()=>({platform:'devtools'}),getStorageSync:()=>false,getExtConfigSync:()=>({}),
 login:o=>o.success({code:'synthetic-login'}),createSelectorQuery:()=>query,
 canvasToTempFilePath:o=>o.success({tempFilePath:'wxfile://redrawn'}),
 getFileSystemManager:()=>({
  getFileInfo:o=>o.success({size:pcm.byteLength}),unlink:()=>{},
  readFile:o=>o.success({data:o.filePath==='wxfile://redrawn'?(imageSource==='wxfile://cover'?process.env.BIRD_COVER_JPEG:process.env.BIRD_SYNTHETIC_JPEG):pcm})
 }),
 arrayBufferToBase64:b=>Buffer.from(b).toString('base64'),
 request(o){
  const u=new URL(o.url);
  assert.equal(u.origin,'https://api.auroraliu.cn:8080');
  const ctrl=new AbortController();sent.push(u.pathname);
  fetch('http://127.0.0.1:'+port+u.pathname+u.search,{method:o.method,body:o.data?JSON.stringify(o.data):undefined,
   signal:ctrl.signal,redirect:'error',headers:{'content-type':'application/json',...o.header}})
   .then(async r=>o.success({statusCode:r.status,data:await r.json(),header:Object.fromEntries(r.headers)}))
   .catch(()=>o.fail({errMsg:'loopback failure'}));
  return {abort:()=>ctrl.abort()};
 }
});
async function run(){
 const writing=build('services/writing-network'),ai=build('services/journal-ai');
 const ready=await writing.inspectWritingConnection();
 assert.equal('notesAssistanceVersion' in ready,false);assert.equal(ready.editorAssistanceVersion,1);
 let id=0;
 const send=(prompt,images=[])=>ai.startJournalAi({requestId:'synthetic-'+(++id),version:1,maxChars:80,
  purpose:images.length?'照片手帐':'手帐',prompt,images},writing.teamWritingTransport({})).result;
 assert.match((await send('一只鸟')).body,/待定/);
 const picture=await send('一张图',[{path:'wxfile://synthetic',id:'photo-1',label:'测试图'}]);
 assert.equal(picture.captions[0].id,'photo-1');
 assert.deepEqual(picture.design,{style:'nature',variant:1,prints:[{id:'photo-1',size:88,rotation:-2,anchor:'end'}],lead:'photo-1',layout:'side',tilt:2,ink:'#19473e',paper:'mist',font:'serif'});
 const compose=host('pages/community');
 compose.draftChanged=()=>{};
 compose.setData({view:'compose',draftId:'local-draft',writingOpen:true,attachments:[
  {id:'photo-1',kind:'photo',path:'wxfile://synthetic',label:'private filename'},
  {id:'hidden',kind:'photo',path:'wxfile://unselected',label:'hidden'},
  {id:'cover-3',kind:'journal',path:'wxfile://cover',label:'private library name',journalId:'hidden-book'}
 ]});
 compose.writingImage(tap('id','cover-3'));compose.writingImage(tap('id','photo-1'));
 await compose.prepareWriting();
 assert.equal(compose.data.writingSuggestion?.body,'照片是绿色，手帐首页是蓝色。',compose.data.writingError);
 assert.match(compose.data.writingSummary,/1 张照片、1 份手帐首页/);
 assert.equal(compose.data.body,'');
 const speech=build('services/transcription-network');
 assert.equal(await speech.startTranscription('wxfile://synthetic.pcm','synthetic-asr',true).result,'受控语音样本');
 for(const [prompt,code] of [['AUTH_REJECT','PROVIDER_AUTH'],['THROTTLE','RATE_LIMITED'],['WRONG_PHOTO','INVALID_OUTPUT']]){
  await assert.rejects(send(prompt),e=>e.code===code&&!e.message.includes('secret-provider-error'));
 }
 assert.equal(sent.filter(p=>p.endsWith('/auth/wechat')).length,1,'one business session');
 const probe=require('node:fs').readFileSync('scripts/ai-devtools.js','utf8');
 const logs=[];
 const runner=require('node:vm').runInNewContext(probe,{wx,console:{log:(...a)=>logs.push(a)},setTimeout,clearTimeout});
 const result=await runner('full');
 assert.equal(result.writing,'ready');assert.equal(result.writingPolicy,5);assert.equal(result.canary,'validated');assert.equal(result.finder,'ready');
 assert.equal('noteCheck' in result,false);
 assert.ok(!sent.includes('/api/v1/journal/note-answers'));
 assert.equal(result.editCheck,'scoped',JSON.stringify(result));
 assert.equal(result.finderCheck,'linked',JSON.stringify(result));
 assert.equal(result.tripCheck,'model-with-sources',JSON.stringify(result));
 assert.equal(result.uncertainty,'present');assert.equal(result.perch,'review');
 assert.doesNotMatch(JSON.stringify(logs),/bv1\.|synthetic-login|待定|受控样本/);
 console.log(JSON.stringify({httpRequests:sent.length,compiled:true,synthetic:true,checks:result}));
}
run().catch(e=>{console.error(e);process.exitCode=1});
