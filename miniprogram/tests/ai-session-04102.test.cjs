const {test}=require('node:test'),assert=require('node:assert/strict');
const flush=async()=>{for(let i=0;i<32;i++)await Promise.resolve();};
const fresh=name=>{const file=require.resolve('../.test-build/'+name+'.js');delete require.cache[file];return require(file);};
const watch=p=>{p.catch(()=>{});return p;};
function environment(t,holdAuth=false){
 let origin='https://one.invalid',serial=0;const requests=[],auth=[];
 global.wx={getDeviceInfo:()=>({platform:'ios'}),getStorageSync:()=>'',getExtConfigSync:()=>({visionOrigin:origin}),login:o=>o.success({code:'test-code'}),request:o=>{
  requests.push(o);
  if(o.url.endsWith('/auth/wechat')){auth.push(o);o.testToken='test-'+(++serial);if(!holdAuth)o.success({statusCode:200,data:{access_token:o.testToken,expires_in:3600}});}
  else if(o.url.endsWith('/capabilities')&&!holdAuth)o.success({statusCode:200,data:{version:1,configured:true,textModel:'controlled',imageModel:'controlled',editorAssistanceVersion:1,notesAssistanceVersion:1}});
  return {abort(){}};
 }};
 const net=fresh('services/vision-network'),writing=fresh('services/writing-network'),gateway=fresh('services/journal-gateway');
 t.after(()=>{net.forgetConnection();for(const q of requests)q.fail?.({errMsg:'test cleanup'});});
 return {net,writing,gateway,requests,auth,setOrigin:v=>origin=v,replyAuth:o=>o.success({statusCode:200,data:{access_token:o.testToken,expires_in:3600}}),reply:(o,status)=>o.success({statusCode:status,data:{error:{code:'AUTH_REQUIRED'}}}),assertCached:async expected=>{const count=auth.length;assert.equal(await net.connectBusiness(),expected);assert.equal(auth.length,count);}};
}
test('concurrent vision and writing login share one request for the same service',async t=>{
 const e=environment(t),a=watch(e.net.connectVision()),b=watch(e.net.connectBusiness());const [first,second]=await Promise.all([a,b]);assert.equal(e.auth.length,1);assert.equal(first,second);
});
test('a pending login for another service cannot block or impersonate the selected service',async t=>{
 const e=environment(t,true),a=watch(e.net.connectBusiness());await flush();e.setOrigin('https://two.invalid');const b=watch(e.net.connectBusiness());await flush();
 const second=e.auth.find(q=>q.url.startsWith('https://two.invalid'));if(!second){e.replyAuth(e.auth[0]);await Promise.allSettled([a,b]);assert.fail('The newly selected service never received its own login');}
 e.replyAuth(second);const two=await b;assert.equal(two.origin,'https://two.invalid');e.replyAuth(e.auth[0]);assert.equal((await a).origin,'https://one.invalid');await e.assertCached(two);
});
test('forgetting identity while login is pending prevents a late token restoring the old session',async t=>{
 const e=environment(t,true),pending=watch(e.net.connectBusiness());await flush();e.net.forgetConnection();e.replyAuth(e.auth[0]);await assert.rejects(pending,/登录状态已变化/);
});
test('an old connection cannot invalidate a refreshed login',async t=>{
 const e=environment(t),old=await e.net.connectBusiness(),current=await e.net.connectBusiness(true);e.net.forgetConnection(old);await e.assertCached(current);
});
test('a late session-request 401 preserves the refreshed token',async t=>{
 const e=environment(t),old=await e.net.connectBusiness(),pending=watch(e.net.sessionRequest(old,'/api/v1/vision/sessions/old','DELETE'));await flush();const current=await e.net.connectBusiness(true);e.reply(e.requests.find(q=>q.method==='DELETE'),401);await assert.rejects(pending);await e.assertCached(current);
});
test('a current session-request 401 still requires a fresh login',async t=>{
 const e=environment(t),old=await e.net.connectBusiness(),pending=watch(e.net.sessionRequest(old,'/api/v1/vision/sessions/current','DELETE'));await flush();e.reply(e.requests.find(q=>q.method==='DELETE'),401);await assert.rejects(pending);assert.notEqual(await e.net.connectBusiness(),old);assert.equal(e.auth.length,2);
});
test('late writing capability refusal cannot invalidate a newer user session',async t=>{
 const e=environment(t),old=await e.net.connectBusiness();let probe;wx.request=o=>{if(o.url.endsWith('/capabilities')){probe=o;return {abort(){}};}e.auth.push(o);o.success({statusCode:200,data:{access_token:'refreshed',expires_in:3600}});return {abort(){}};};
 const pending=watch(e.writing.writingReadiness(old.origin,'test-1')),current=await e.net.connectBusiness(true);probe.success({statusCode:401,data:{}});await assert.rejects(pending);await e.assertCached(current);
});
const input={requestId:'writing-review',purpose:'观察',prompt:'整理已给出的事实',maxChars:120,images:[]};
test('changing service after opening a writing transport sends no token or draft to the previous service',async t=>{
 const e=environment(t);t.mock.method(e.gateway,'prepareJournalPhotos',async()=>[]);const transport=e.writing.teamWritingTransport({});e.setOrigin('https://two.invalid');const job=transport.generate(input);watch(job.result);await flush();const posts=e.requests.filter(q=>q.url.endsWith('/suggestions'));for(const q of posts)e.reply(q,503);await assert.rejects(job.result);assert.equal(posts.length,0);
});
test('a delayed writing-generation 401 owns its original token only',async t=>{
 const e=environment(t);t.mock.method(e.gateway,'prepareJournalPhotos',async()=>[]);const job=e.writing.teamWritingTransport({}).generate(input);watch(job.result);await flush();const post=e.requests.find(q=>q.url.endsWith('/suggestions'));assert.ok(post);const current=await e.net.connectBusiness(true);e.reply(post,401);await assert.rejects(job.result);await e.assertCached(current);
});
for(const cancel of [false,true])test((cancel?'cancelled':'older')+' page-assistance replies cannot clear a refreshed session',async t=>{
 const e=environment(t),assist=fresh('journal/services/assistant-network'),job=assist.requestAssist({version:1});watch(job.result);await flush();const post=e.requests.find(q=>q.url.endsWith('/edit-suggestions'));assert.ok(post);const current=await e.net.connectBusiness(true);if(cancel)job.cancel();e.reply(post,401);await assert.rejects(job.result);await e.assertCached(current);
});
function note(t){
 const H=require('./helpers/originals.cjs');H.setup();const writing=fresh('services/writing-network');t.mock.method(writing,'openWritingSession',async()=>({origin:'https://notes.invalid',token:'notes-test',capabilities:{notesAssistanceVersion:1}}));const service=fresh('field/services/note-questions'),notes=H.build('services/field-notes');notes.saveFieldNote('qa-review',{title:'湖边',body:'保留的观察原文。',tags:[],pinned:false,observationId:''},0);return {service,context:service.prepareNoteQuestion('整理原文',['qa-review'])};
}
test('a silent notes question settles and aborts without changing the selected notes',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const e=note(t);let aborted=0,error;wx.request=()=>({abort(){aborted++;}});const job=e.service.startNoteQuestion(e.context);job.result.catch(e=>error=e);await flush();t.mock.timers.tick(30000);await flush();assert.ok(error,'A silent native request left the question pending');assert.match(error.message,/超时/);assert.equal(aborted,1);assert.equal(e.service.noteQuestionCurrent(e.context),true);
});
test('cancelling a notes question settles before any native acknowledgement',async t=>{
 const e=note(t);let post,error;wx.request=o=>{post=o;return {abort(){}};};const job=e.service.startNoteQuestion(e.context);job.result.catch(e=>error=e);await flush();job.cancel();await flush();assert.ok(error,'Cancellation still waited for a native callback');assert.match(error.message,/取消/);post.success({statusCode:200,data:{late:true}});assert.equal(e.service.noteQuestionCurrent(e.context),true);
});
for(const mode of ['throw','reject'])test('notes question recovers from a '+mode+' bridge without an unhandled wait',async t=>{
 const e=note(t);wx.request=()=>{if(mode==='throw')throw Error('native bridge');const returned=Promise.reject(Error('native bridge'));returned.catch(()=>{});return returned;};let error;const job=e.service.startNoteQuestion(e.context);job.result.catch(e=>error=e);await flush();assert.ok(error,'The failed bridge left the question pending');assert.match(error.message,/native bridge/);assert.equal(e.service.noteQuestionCurrent(e.context),true);
});
