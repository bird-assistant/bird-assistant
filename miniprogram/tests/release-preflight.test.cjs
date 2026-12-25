const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const moduleUnderTest=import('../scripts/release-preflight.mjs');

function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'bird-release-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const put=(path,value)=>{mkdirSync(join(root,path,'..'),{recursive:true});writeFileSync(join(root,path),typeof value==='string'?value:JSON.stringify(value));};
  put('package.json',{version:'0.4.35'});put('package-lock.json',{version:'0.4.35',packages:{'':{version:'0.4.35'}}});
  put('miniprogram/services/build.ts',"export const APP_VERSION='0.4.35';");
  put('miniprogram/field/services/cloud-vault-config.ts',"export const cloudVaultConfig={enabled:false,environment:''};");
  put('miniprogram/app.json',{pages:['pages/home/index'],subpackages:[{root:'field',pages:['social/index']}]});
  put('miniprogram/field/photo.jpg','abc');
  put('project.config.json',{appid:'wx0123456789abcdef',miniprogramRoot:'miniprogram/',compileType:'miniprogram',setting:{urlCheck:true,minified:true},privateToken:'never-print-this'});
  return {root,put};
}

test('release preflight reads without changing private AppID/settings and separates raw bytes from upload acceptance',async t=>{
  const {inspectProject,formatReport}=await moduleUnderTest,{root}=fixture(t);
  const before=readFileSync(join(root,'project.config.json'),'utf8'),report=inspectProject(root),output=JSON.stringify(report)+formatReport(report);
  assert.equal(report.sourceStatus,'passed');assert.equal(report.local.identity,'configured');assert.equal(report.routes,2);
  assert.equal(report.inventory.packages.find(p=>p.name==='field').sourceBytes,3+readFileSync(join(root,'miniprogram/field/services/cloud-vault-config.ts')).length);
  assert.match(report.inventory.measurement,/not upload size/);assert.equal(report.nativeAcceptance,'pending');
  assert.ok(report.nativeGates.some(item=>item.includes('half/half')));
  assert.doesNotMatch(output,/wx0123456789abcdef|never-print-this|privateToken/);
  assert.equal(readFileSync(join(root,'project.config.json'),'utf8'),before);
});
test('size warnings count the main package and each subpackage separately',async t=>{
  const {inspectProject}=await moduleUnderTest,{root,put}=fixture(t);
  const largeAsset='x'.repeat(2*1024*1024);
  const configBytes=readFileSync(join(root,'miniprogram/field/services/cloud-vault-config.ts')).length;
  put('miniprogram/field/photo.jpg',largeAsset.slice(configBytes));
  assert.ok(!inspectProject(root).warnings.some(item=>item.includes('2048 KiB')));
  put('miniprogram/assets/photo.jpg',largeAsset);
  assert.ok(inspectProject(root).warnings.some(item=>item.startsWith('Main package')));
  put('miniprogram/field/extra.jpg','x');
  assert.ok(inspectProject(root).warnings.some(item=>item.startsWith('/field/ subpackage')&&item.includes('2048 KiB')));
});
test('release preflight detects source/startup version drift and a wrong DevTools root',async t=>{
  const {inspectProject}=await moduleUnderTest,{root,put}=fixture(t);
  put('miniprogram/services/build.ts',"export const APP_VERSION='0.4.34';");
  put('project.config.json',{appid:'wx0123456789abcdef',miniprogramRoot:'../',compileType:'plugin'});
  const report=inspectProject(root);assert.equal(report.sourceStatus,'blocked');
  assert.ok(report.errors.some(item=>item.includes('versions must agree')));assert.ok(report.errors.some(item=>item.includes('miniprogramRoot')));
  assert.ok(report.errors.some(item=>item.includes('compileType')));
});
test('release preflight handles missing/tourist local configuration without creating it',async t=>{
  const {inspectProject}=await moduleUnderTest,{root,put}=fixture(t);
  rmSync(join(root,'project.config.json'));let report=inspectProject(root);
  assert.equal(report.local.identity,'missing');assert.equal(report.sourceStatus,'passed');
  put('project.config.json',{appid:'touristappid',miniprogramRoot:'miniprogram/',compileType:'miniprogram',setting:{urlCheck:true,minified:true}});
  report=inspectProject(root);assert.equal(report.local.identity,'tourist');assert.equal(report.nativeAcceptance,'pending');
  assert.ok(report.warnings.some(item=>item.includes('real local AppID')));
});
test('private domain-check override is reported without exposing the private configuration',async t=>{
  const {inspectProject}=await moduleUnderTest,{root,put}=fixture(t);
  put('project.private.config.json',{setting:{urlCheck:false},secret:'keep-private'});
  const report=inspectProject(root);assert.equal(report.local.urlChecksEnabled,false);
  assert.ok(report.warnings.some(item=>item.includes('simulator bypass')));assert.doesNotMatch(JSON.stringify(report),/keep-private/);
});
test('malformed configuration fails the preflight without printing file contents or parse exceptions',async t=>{
  const {inspectProject}=await moduleUnderTest,{root,put}=fixture(t);put('project.config.json','{"secret":"secret-sentinel",broken');
  const report=inspectProject(root);assert.equal(report.sourceStatus,'blocked');assert.doesNotMatch(JSON.stringify(report),/secret-sentinel/);
});

const community={mapSelectedLocation:1,postGallery:1,dailyCheckIn:1,groupMessagePreview:1,groupAvatars:1,maxImages:9,maxJournals:3};
const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
function successful(url){
  return url.endsWith('/readyz')?reply({status:'ready'}):url.endsWith('/community/capabilities')?reply(community):reply({version:1,configured:true,asrEnabled:true,unexpectedSecret:'never-emit-model-response'});
}
test('optional remote preflight makes only three credential-free GETs and never claims completed delivery or inference',async()=>{
  const {probePublicCapabilities}=await moduleUnderTest,calls=[];
  const report=await probePublicCapabilities(async(url,options)=>{calls.push({url,options});return successful(url);});
  assert.equal(calls.length,3);assert.ok(calls.every(({url,options})=>url.startsWith('https://api.auroraliu.cn:8080/')&&options.method==='GET'&&options.redirect==='error'&&!options.body&&!options.headers.Authorization));
  assert.deepEqual(report.checks.map(item=>item.status),['ready','compatible','configured']);
  assert.equal(report.status,'needs-authenticated-acceptance');assert.doesNotMatch(JSON.stringify(report),/never-emit-model-response/);
});
test('older community contract and absent writing route are distinct from working vision readiness',async()=>{
  const {probePublicCapabilities}=await moduleUnderTest;
  const report=await probePublicCapabilities(async url=>url.endsWith('/readyz')?successful(url):url.includes('/community/')?reply({mapSelectedLocation:1,postGallery:1,maxImages:9,maxJournals:3}):new Response('',{status:404}));
  assert.equal(report.status,'blocked');assert.equal(report.checks[0].status,'ready');
  assert.deepEqual(report.checks[1].missing,['dailyCheckIn','groupMessagePreview','groupAvatars']);assert.equal(report.checks[2].status,'route-unavailable');
});
test('authentication-required responses are reported as pending authentication rather than a missing service',async()=>{
  const {probePublicCapabilities}=await moduleUnderTest;
  const report=await probePublicCapabilities(async url=>url.includes('/journal/')?new Response('',{status:401}):successful(url));
  assert.equal(report.status,'needs-authenticated-acceptance');assert.equal(report.checks[2].status,'authentication-required');
});
test('configured writing without ASR is not treated as a working chat transcription service',async()=>{
  const {probePublicCapabilities}=await moduleUnderTest;
  const report=await probePublicCapabilities(async url=>url.includes('/journal/')?reply({version:1,configured:true,asrEnabled:false}):successful(url));
  assert.equal(report.status,'blocked');assert.deepEqual(report.checks[2].missing,['voiceTranscription']);
});
test('remote HTML, oversized bodies and network exceptions are bounded and sanitized',async()=>{
  const {probePublicCapabilities}=await moduleUnderTest;
  const report=await probePublicCapabilities(async url=>{
    if(url.endsWith('/readyz'))throw Error('sensitive-request-url-or-token');
    if(url.includes('/community/'))return new Response('<html>secret-sentinel</html>');
    return new Response('x'.repeat(32769));
  });
  assert.equal(report.status,'blocked');assert.deepEqual(report.checks.map(item=>item.status),['unreachable-or-redirected','invalid-response','invalid-response']);
  assert.doesNotMatch(JSON.stringify(report),/sensitive-request|secret-sentinel/);
});
test('the raw size reserve catches the Windows 0.4.130 Preview regression below 2 MiB',async t=>{
  const {inspectProject}=await moduleUnderTest,{root,put}=fixture(t);
  put('miniprogram/app.json',{pages:['pages/home/index'],subpackages:[{root:'field',pages:['social/index']},{root:'journal',pages:['editor/index']}]});
  put('miniprogram/journal/icons.png','x'.repeat(1984*1024));
  assert.equal(inspectProject(root).sourceStatus,'passed');
  put('miniprogram/journal/icons.png','x'.repeat(2096431));
  const result=inspectProject(root);
  assert.equal(result.sourceStatus,'blocked');
  assert.ok(result.errors.some(message=>message.includes('journal')&&message.includes('64 KiB')));
});

test('release preflight refuses reintroduced GPS permissions and runtime shortcuts',async t=>{
  const {inspectProject}=await moduleUnderTest,{root,put}=fixture(t);
  put('miniprogram/app.json',{pages:['pages/home/index'],requiredPrivateInfos:['getLocation']});
  assert.ok(inspectProject(root).errors.some(line=>line.includes('location permission')));
  put('miniprogram/app.json',{pages:['pages/home/index']});
  put('miniprogram/pages/home/index.ts','wx.getLocation({})');
  assert.ok(inspectProject(root).errors.some(line=>line.includes('pages/home/index.ts')));
});
