const test=require('node:test'), assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const script=fs.readFileSync('scripts/ai-devtools.js','utf8');
function fixture({platform='devtools',disabled=false,login=200,canary=200,domain=false,wrongId=false}={}){
 const calls=[],logs=[];
 const wx={getDeviceInfo:()=>({platform}),login:o=>o.success({code:'private-wechat-code'}),
 request:o=>{
  assert.equal(new URL(o.url).origin,'https://api.auroraliu.cn:8080');
  const path=new URL(o.url).pathname.slice(8);
  calls.push([path,o.method]);
  if(domain)return o.fail({errMsg:'domain list secret'});
  if(path==='vision/auth/wechat')return o.success({statusCode:login,data:{access_token:'mock-private',expires_in:3600}});
  assert.equal(o.header.Authorization,'Bearer mock-private');
  if(path==='journal/suggestions'){
   assert.equal(o.data.images.length,0);
   return o.success({statusCode:canary,data:{version:1,requestId:wrongId?'foreign':o.data.requestId,title:'private-title',
    body:'private-body',design:{style:'nature',variant:1},error:{code:'PROVIDER_AUTH',message:'private-reason'}}});
  }
  if(path.startsWith('map/find-birds'))return o.success({statusCode:404,data:'private-error'});
  return o.success({statusCode:200,data:{version:1,configured:!disabled,notesAssistanceVersion:1,enabled:false,owner:'private-user'}});
 }};
 const run=vm.runInNewContext(script,{console:{log:(...l)=>logs.push(l)},wx,setTimeout,clearTimeout});
 return {run,calls,logs};
}
test('DevTools diagnostic defaults to no paid call and redacts identities and responses',async()=>{
 const f=fixture(),r=await f.run();
 assert.equal(r.writing,'ready');assert.equal(r.finder,'missing-404');assert.equal('notes' in r,false);
 assert.deepEqual(f.calls.filter(x=>x[1]==='POST'),[['vision/auth/wechat','POST']]);
 assert.doesNotMatch(JSON.stringify(f.logs),/private|secret/);
});
test('DevTools diagnostic separates domain, login, disabled provider and invalid reply',async()=>{
 const p=fixture({platform:'ios'});assert.equal((await p.run(true)).login,'devtools-only');assert.equal(p.calls.length,0);
 assert.equal((await fixture({domain:true}).run(true)).login,'domain');
 assert.equal((await fixture({login:401}).run(true)).login,'HTTP-401');
 assert.equal((await fixture({disabled:true}).run(true)).canary,'not-requested');
 assert.equal((await fixture({wrongId:true}).run(true)).canary,'invalid-reply');
 const er=fixture({canary:503});assert.equal((await er.run(true)).canary,'HTTP-503-PROVIDER_AUTH');
 assert.doesNotMatch(JSON.stringify(er.logs),/private|secret/);
});
test('explicit DevTools canary sends exactly one synthetic text request and checks its reply',async()=>{
 const f=fixture();assert.equal((await f.run(true)).canary,'validated');
 assert.equal(f.calls.filter(x=>x[0]==='journal/suggestions').length,1);
 assert.doesNotMatch(JSON.stringify(f.logs),/private|secret/);
});
test('full mode skips unsupported services and flags missing facts even on a valid writing schema',async()=>{
 const f=fixture();const r=await f.run('full');
 assert.equal(r.canary,'validated');assert.equal(r.uncertainty,'review');assert.equal(r.perch,'review');
 for(const k of ['editCheck','finderCheck'])assert.equal(r[k],'not-requested');
 assert.equal('noteCheck' in r,false);assert.ok(!f.calls.some(([path])=>path==='journal/note-answers'));
 assert.equal(r.tripCheck,'invalid-reply');assert.equal(f.calls.filter(([p])=>p==='map/trip-plan').length,1);
 assert.doesNotMatch(JSON.stringify(f.logs),/private|secret/);
});
