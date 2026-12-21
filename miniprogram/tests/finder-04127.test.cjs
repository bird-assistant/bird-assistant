const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,build,host}=require('./helpers/received-books.cjs');
const birds=[{id:'duck',name:'鸳鸯'},{id:'swan',name:'大天鹅'}],origin={latitude:40,longitude:116.3};
function finder(){
 const f=host('travel/components/bird-finder',true);
 Object.assign(f.data,{_active:true,birds,origin,originLabel:'地图中心',date:build('travel/services/finder-evidence').finderDates().today,
  time:'08:30',radius:30,only:'swan',mode:'ai'});f.project=()=>{};return f;
}
test('missing web service offers an explicit trip draft, without making a paid call or inventing a place',async t=>{
 environment();const community=build('services/community'),calls=[],opened=[];
 t.mock.method(community,'api',async(path,method)=>{calls.push([path,method]);throw {statusCode:404}});
 t.mock.method(build('services/navigation'),'navigate',o=>opened.push(o.url));
 const f=finder();await f.askAi();assert.equal(f.data.tripAlternative,true);
 assert.equal(opened.length,0);
 f.data.compareOpen=true;await f.openTripDraft();assert.equal(opened.length,0);
 f.data.compareOpen=false;await f.openTripDraft();
 assert.match(opened[0],/^\/travel\/trip\/index\?finder=[a-z0-9]+$/);
 const trip=host('travel/trip');trip.onLoad({finder:opened[0].split('=')[1]});
 assert.equal(trip.data.requestedPlace,null);assert.equal(trip.data.radius,30);
 assert.deepEqual(trip.data.point,origin);assert.match(trip.data.question,/08:30.*公园.*大天鹅/);
 assert.doesNotMatch(trip.data.question,/鸳鸯|undefined/);
 assert.deepEqual(calls,[['/api/v1/map/find-birds-capabilities',undefined]]);
 f.invalidateAdvice();assert.equal(f.data.tripAlternative,false);
});
test('no advisor shortcut for protected species, cancelled or expired searches',async t=>{
 environment();const community=build('services/community');
 t.mock.method(community,'api',async()=>{throw {statusCode:403,code:'FINDER_PROTECTED'}});
 const f=finder();await f.askAi();assert.equal(f.data.tripAlternative,false);
 const go=t.mock.method(build('services/navigation'),'navigate',()=>{});
 f.data._active=false;f.data.tripAlternative=true;
 await f.adviceAction({detail:{action:'plan-only'}});assert.equal(go.mock.callCount(),0);
});
test('provider authentication and quota remain distinct from login and absence of evidence',()=>{
 const {finderFailure:fail}=build('travel/services/finder-status');
 assert.match(fail({code:"FINDER_PROTECTED",statusCode:403}),/保护鸟种/);
 assert.match(fail({code:'PROVIDER_AUTH',statusCode:503}),/暂未就绪/);
 assert.match(fail({code:'TIMEOUT'}),/超时/);assert.match(fail({statusCode:429}),/额度/);
 assert.match(fail({code:'PROVIDER_INPUT'}),/参数异常/);
});
function advisor(){
 const e=build('travel/services/finder-evidence'),p=host('travel/trip');
 p.onLoad({finder:e.putFinderIntent({origin,originLabel:'湖边',birds,date:e.finderDates().today,hour:8,time:'08:30',radius:30},build('services/community').sessionRevision())});return p;
}
test('changing imported conditions refreshes generated text but leaves handwritten questions alone',()=>{
 environment();const p=advisor();assert.equal(p.data.finderTime,'08:30');
 p.removeWatch({currentTarget:{dataset:{id:'swan'}}});assert.doesNotMatch(p.data.question,/天鹅/);
 p.filters({currentTarget:{dataset:{field:'hour'}},detail:{value:'9'}});assert.match(p.data.question,/09:00/);assert.doesNotMatch(p.data.question,/08:30/);
 p.input({detail:{value:'我的问题'}});p.allBirds();assert.equal(p.data.question,'我的问题');
});
test('minute transfer checks capability without spending a query on old servers and retains a precise replay',async t=>{
 environment();const p=advisor(),sent=[];let supported=false;
 t.mock.method(build('services/community'),'api',async(path,method,body)=>{
  if(path.endsWith('/me'))return {id:'account'};
  if(path.endsWith('trip-capabilities'))return {version:1,minutePrecision:supported};
  sent.push(body);return {engine:'public-records',model:'test',answer:'样本',turn:'f'.repeat(32),start:p.data.date+'T08:30:00+08:00',end:p.data.date+'T10:30:00+08:00'};
 });
 p.showResults=()=>{};await p.ask();
 assert.equal(sent.length,0);assert.match(p.data.error,/整点/);assert.equal(p.data.busy,false);
 supported=true;await p.ask();assert.equal(sent.length,1);assert.equal(sent[0].startMinute,30);
 assert.equal(sent[0].startHour,8);assert.equal(p.data.answer?.start.slice(11,16),'08:30',p.data.error);
 assert.equal(build('travel/services/trip-history').readTripHistory(p._owner)[0].conditions.startMinute,30);
});
