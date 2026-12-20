// Actual compiled controller/API/parser, authenticated real HTTP; provider output is controlled.
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),{resolve}=require('node:path');
const {environment,build}=require('./editable-sync.cjs'),{host,tap}=require('./received-books.cjs');
const cfg=JSON.parse(require('node:fs').readFileSync(process.env.BIRD_FINDER_FIXTURE_FILE,'utf8')),[A,B]=cfg.users;
let requests=0,reads=0;
const e=environment(async c=>{requests++;const response=await fetch(cfg.origin+c.path,{method:c.method,headers:{...c.header,'Content-Type':'application/json'},body:c.method==='GET'?undefined:JSON.stringify(c.data)});return {status:response.status,body:await response.json()};});
e.origin=cfg.origin;e.account=A.id;e.activate();build('services/vision-network').connectBusiness=async()=>({origin:cfg.origin,header:{Authorization:'Bearer '+(e.account===A.id?A.token:B.token)}});
function finder(){const p=host('travel/components/bird-finder',true);Object.assign(p.data,{_active:true,origin:{latitude:40.012345,longitude:116.312345},birds:[{id:'duck',name:'鸳鸯'}],date:build('services/observation-context').beijingDate(),time:'08:30'});p.triggerEvent=()=>{};return p;}
async function main(){
 const p=finder();await p.askAi();assert.equal(p.data.adviceNotice,'');assert.equal(p.data.advice[0].evidence[0].kind,'habitat');assert.equal(p.data.advice[0].coverage[0].localRecord,'未提供');assert.match(p.data.adviceSources[0].retrievedLabel,/检索于/);assert.equal(p.data.adviceSources[0].dateLabel,'发布日期未提供');
 p.changeSourceWindow(tap('window','recent30'));assert.deepEqual(p.data.advice,[]);await p.askAi();assert.equal(p.data.adviceNotice,'');assert.match(p.data.sourceWindowLabel,/近30天网页/);const receipt=p.data.generatedLabel;
 const cached=finder();cached.data.sourceWindow='recent30';await cached.askAi();assert.equal(cached.data.adviceNotice,'');assert.match(cached.data.generatedLabel,/复用最近结果/);assert.equal(cached.data.generatedLabel.replace(' · 复用最近结果',''),receipt);
 e.account=B.id;const other=finder();other.data.sourceWindow='recent30';await other.askAi();assert.equal(other.data.adviceNotice,'');assert.doesNotMatch(other.data.generatedLabel,/复用/);
 const {probeServiceReadiness}=await import(pathToFileURL(resolve('scripts/service-readiness.mjs')).href);
 const report=await probeServiceReadiness((url,options)=>{reads++;return fetch(cfg.origin+new URL(url).pathname,options);},{token:A.token});
 for(const key of ['finder','books-h5','editable-sync','media-studio','journal-movies','encounter'])assert.equal(report.checks.find(c=>c.service===key).status,'compatible',key+' contract');
 assert.equal(report.status,'acceptance-blocked');assert.equal(report.endToEnd,'unverified');assert.equal(reads,8);assert.doesNotMatch(JSON.stringify(report),new RegExp(A.token+'|'+A.id));
 const unauth=await probeServiceReadiness((url,options)=>fetch(cfg.origin+new URL(url).pathname,options));assert.equal(unauth.checks.find(c=>c.service==='finder').status,'authentication-required');assert.equal(unauth.status,'acceptance-blocked');
 console.log(JSON.stringify({version:'0.4.91',realClientHTTPRequests:requests,readOnlyCapabilityGETs:reads+8,failed:0,accounts:2,windowSeparation:true,cacheRetainsRetrievalTime:true,missingLocalRecordsVisible:true,compatibleModernBusinessContracts:6,unavailableVisionAndWritingRemainBlocked:true,model:'controlled fixture only',externalProviders:false}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
