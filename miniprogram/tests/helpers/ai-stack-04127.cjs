// Exercise the deployed HTTPS client's serializers unchanged. Only the wx network boundary
// maps the expected business host to this test's own ephemeral loopback port.
const assert=require('node:assert/strict');
const {environment,build,host,tap}=require('./received-books.cjs');
const port=process.env.BIRD_LOCAL_PORT;
assert.match(port,/^[1-9][0-9]{1,4}$/);
environment();
const sent=[],pcm=new ArrayBuffer(38400);
const four=JSON.parse(process.env.BIRD_FOUR);
const sources=four.map((_,i)=>'/user/test-'+i+'.jpg');
const copies=new Map();
let imageSource;
const canvas={
 getContext(){return {drawImage(){},fillRect(){}}},
 createImage(){return {width:96,height:64,set src(path){assert.ok(['wxfile://synthetic','wxfile://cover',...sources].includes(path));imageSource=path;this.onload()}}}
};
const query={in(){return this},select(){return this},fields(){return this},exec(done){done([{node:canvas}])}};
Object.assign(wx,{
 getDeviceInfo:()=>({platform:'devtools'}),getStorageSync:()=>false,getExtConfigSync:()=>({}),
 login:o=>o.success({code:'synthetic-login'}),createSelectorQuery:()=>query,
 canvasToTempFilePath:o=>{
  const path='wxfile://redrawn-'+imageSource.split('/').at(-1);
  copies.set(path,imageSource==='wxfile://cover'?process.env.BIRD_COVER_JPEG:
   four[sources.indexOf(imageSource)]||process.env.BIRD_SYNTHETIC_JPEG);
  o.success({tempFilePath:path});
 },
 getFileSystemManager:()=>({
  getFileInfo:o=>o.success({size:pcm.byteLength}),unlink:o=>copies.delete(o.filePath),
  readFile:o=>o.success({data:copies.get(o.filePath)||pcm})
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
async function retryJournal(){
 wx.getWindowInfo=()=>({windowWidth:400,windowHeight:882,screenHeight:882,statusBarHeight:32,safeArea:{bottom:858}});
 const p=host('journal/editor');p._active=true;p.scheduleSave=()=>{};p.persistDraft=async()=>true;
 p._catalog=sources.map((src,i)=>({id:'p'+i,src,source:'album',label:'素材',width:96,height:64,selected:true,persisted:true,sample:false}));
 p.setData({assets:p._catalog,view:'setup',ratio:'4:3',style:'minimal',title:'原来的手帐',detailPages:true,flowHeight:710,journalWindowWidth:400,editorHeight:806,scale:.36,stageWidth:368});
 p.projectSetup();await p.generateFromPhotos();
 assert.ok(p.data.aiCreation,p.data.error);
 const initial=structuredClone(p.data.doc);
 await p.prepareAi();
 assert.equal(p.data.aiRetry,true,p.data.error);assert.match(p.data.error,/原稿.*照片.*反馈编号 journal-/);
 assert.equal(p.data.aiPhotoCount,4);assert.equal(p.data.aiSuggestion,null);
 assert.deepEqual(p.data.doc,initial);assert.equal(copies.size,0);
 await p.prepareAi();
 assert.ok(p.data.aiPagePreview,p.data.error);assert.equal(p.data.aiRetry,false);assert.deepEqual(p.data.doc,initial);
 p.applyAi(tap('design','yes'));assert.equal(p.data.ai,false,p.data.error);
 const pages=build('services/journal-book').journalPages(p.data.doc);
 assert.equal(pages.length,5);assert.equal(pages[0].id,p.data.doc.coverPageId);
 assert.deepEqual(pages[0].elements.filter(e=>e.type==='photo').map(e=>e.src),sources);
 for(const [i,src] of sources.entries()){
  const inner=pages[i+1].elements;
  assert.deepEqual(inner.filter(e=>e.type==='photo').map(e=>e.src),[src]);
  assert.ok(inner.some(e=>e.type==='text'&&e.text==='笔记'+i+'。'));
 }
 assert.equal(copies.size,0);
 console.log(JSON.stringify({explicitRetry:true,photos:4,pages:5,temporaryCopies:copies.size}));
}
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
 await retryJournal();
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
 assert.equal(result.writing,'ready');assert.equal(result.writingPolicy,7);assert.equal(result.canary,'validated');assert.equal(result.finder,'ready');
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
