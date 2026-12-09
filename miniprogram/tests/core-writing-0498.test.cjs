const {test}=require('node:test'),assert=require('node:assert/strict');
const {writingReadiness}=require('../.test-build/services/writing-network.js');
const {journalGatewayTransport}=require('../.test-build/services/journal-gateway.js');
const {startJournalAi}=require('../.test-build/services/journal-ai.js');
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const input={version:1,requestId:'core-0498',prompt:'只整理我的记录',purpose:'照片手帐',maxChars:120,images:[]};
function gateway(extra={}){return journalGatewayTransport({endpoint:'https://team.invalid/api/v1/journal/suggestions',session:async()=>'test-user-session',prepare:async()=>[],...extra});}
test('a stalled writing capability bridge times out and aborts instead of leaving the UI busy',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let aborted=0;global.wx={request:()=>({abort(){aborted++;}})};
 const result=writingReadiness('https://team.invalid','test-user-session');const check=assert.rejects(result,/写作服务检查超时/);t.mock.timers.tick(10000);await check;assert.equal(aborted,1);
});
test('a stalled generation bridge settles and retains source input',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let aborted=0;global.wx={request:()=>({abort(){aborted++;}})};const before=structuredClone(input),job=startJournalAi(input,gateway());const check=assert.rejects(job.result,/原文|原稿|照片/);await flush();t.mock.timers.tick(28000);await check;assert.equal(aborted,1);assert.deepEqual(input,before);
});
test('a cancelled late authentication response cannot invalidate the newer connection',async()=>{
 let request,invalidations=0;global.wx={request:o=>{request=o;return {abort(){}};}};const job=startJournalAi(input,gateway({invalidate(){invalidations++;}}));const check=assert.rejects(job.result,/已取消/);await flush();job.cancel();await check;request.success({statusCode:401,data:{error:{code:'AUTH_REQUIRED'}}});assert.equal(invalidations,0);
});
test('generation keeps user/session separation and validates the response before any document apply',async()=>{
 let request;global.wx={request:o=>{request=o;return {abort(){}};}};const job=startJournalAi(input,gateway());await flush();assert.equal(request.header.Authorization,'Bearer test-user-session');assert.deepEqual(request.data.images,[]);assert.ok(!JSON.stringify(request.data).includes('session'));request.success({statusCode:200,data:{version:1,requestId:input.requestId,title:'林间',body:'记录眼前的一刻。',design:{style:'nature',variant:1},path:'/private/remote'}});const result=await job.result;assert.equal(result.path,undefined);assert.equal(result.body,'记录眼前的一刻。');
});
