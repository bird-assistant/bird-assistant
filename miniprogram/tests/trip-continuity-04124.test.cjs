const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,build,host,tap}=require('./helpers/received-books.cjs');
function setup(){environment();wx.showToast=()=>{};wx.setNavigationBarTitle=()=>{};wx.nextTick=f=>f();wx.pageScrollTo=()=>{};const api=build('services/community');api.setSession(true);build('travel/services/trip-session').clearTripSession();const watch=build('travel/services/nearby-watch');watch.replaceNearbyWatch([{id:'a',name:'麻雀'},{id:'b',name:'喜鹊'}]);const p=host('travel/trip');p.onLoad({lat:'39.9',lon:'116.4'});return {p,api,watch};}
const plan=id=>({engine:'public-records',turn:id,answer:'公开资料',start:'2026-12-17T07:00:00+08:00',end:'2026-12-17T09:00:00+08:00',stops:[],parks:[]});
test('Trip edits, history restoration and foregrounding keep Finder targets independent',async t=>{
 const {p,api,watch}=setup();t.mock.method(api,'api',async path=>path.endsWith('/me')?{id:'owner'}:{items:[]});
 p.removeWatch(tap('id','a'));p.addWatch({detail:{id:'c',name:'黑天鹅'}});
 assert.deepEqual(watch.nearbyWatch().map(b=>b.id),['a','b']);assert.deepEqual(p.data.watchBirds.map(b=>b.id),['b','c']);
 p.onShow();assert.deepEqual(p.data.watchBirds.map(b=>b.id),['b','c']);
 const history=build('travel/services/trip-history'),owner=await history.tripHistoryOwner();
 history.saveTripHistory(owner,{id:'old',updated:'2026-12-16T12:00:00Z',conditions:{point:{latitude:39,longitude:116},place:'旧地点',date:'2026-12-17',hour:7,hours:2,radius:30,species:'d',speciesLabel:'白鹭',watchBirds:[{id:'d',name:'白鹭'}]},turns:[{question:'历史问题',plan:plan('old'),saved:'2026-12-16T12:00:00Z'}]});
 await p.openHistory(tap('id','old'));assert.equal(p.data.watchBirds[0].id,'d');assert.deepEqual(watch.nearbyWatch().map(b=>b.id),['a','b']);
 p.allBirds();assert.equal(p.data.watchBirds.length,0);assert.equal(watch.nearbyWatch().length,2);p.onUnload();
});
test('switching to the map and reopening the normal map entry restores the complete consultation once',()=>{
 const {p}=setup();p.data.answer=plan('answered');p.data.question='还想问的草稿';p.data.radius=50;p.data.tripExpanded={'stop-0':true};
 const point={...p.data.point};p._pendingBody='pending';p._pendingId='same-request';p._conversation={id:'session'};
 wx.switchTab=()=>{p.onHide();p.onUnload();};p.openTripMap({latitude:40,longitude:117},'a','麻雀');
 const restored=host('travel/trip');restored.onLoad({lat:'40',lon:'117',species:'a',label:'麻雀'});
 assert.deepEqual(restored.data.point,point);assert.equal(restored.data.radius,50);assert.equal(restored.data.answer.turn,'answered');assert.equal(restored.data.question,'还想问的草稿');assert.deepEqual(restored.data.tripExpanded,{'stop-0':true});assert.equal(restored._pendingId,'same-request');
 restored.newConsultation();assert.equal(restored.data.answer,null);assert.equal(restored.data.question,'');restored.onUnload();
 assert.equal(build('travel/services/trip-session').takeTripSession(),null);
});
test('a parked consultation cannot cross a community session change',()=>{
 const {p,api}=setup();p.data.question='private';wx.switchTab=()=>{p.onHide();p.onUnload();};p.openTripMap({latitude:40,longitude:117},'','');api.setSession(false);
 const next=host('travel/trip');next.onLoad({});assert.equal(next.data.question,'');assert.equal(next.data.answer,null);assert.equal(next.data.point,null);
});
test('cancelling a slow reply keeps the draft and prior answer, ignores the late result, and reuses the id',async t=>{
 const {p,api}=setup();let reply;const requests=[];
 t.mock.method(api,'api',async(path,method,body)=>{if(path.endsWith('/me'))return {id:'owner'};requests.push(body);return new Promise(resolve=>{reply=resolve;});});
 p.data.answer=plan('previous');p.data.question='后续问题';const pending=p.ask();await new Promise(setImmediate);
 assert.equal(p.data.busy,true);assert.match(p.data.progress,/云端/);const id=p._pendingId;p.cancelAsk();assert.equal(p._requestTimer,0);assert.equal(p.data.question,'后续问题');
 reply(plan('late'));await pending;assert.equal(p.data.answer.turn,'previous');assert.equal(p._conversation,null);
 const retry=p.ask();await new Promise(setImmediate);assert.equal(p._pendingId,id);assert.equal(requests[1].requestId,requests[0].requestId);reply(plan('accepted'));await retry;
 assert.equal(p.data.answer.turn,'accepted');assert.equal(p.data.question,'');assert.equal(p._requestTimer,0);
 assert.equal(build('travel/services/trip-history').readTripHistory(p._owner).length,1);
});
test('hiding during a request stops its clock and late writes; returning preserves local target edits',async t=>{
 const {p,api}=setup();let reply;t.mock.method(api,'api',async path=>path.endsWith('/me')?{id:'owner'}:new Promise(resolve=>{reply=resolve;}));
 p.data.question='保留';const pending=p.ask();await new Promise(setImmediate);p.onHide();reply(plan('hidden'));await pending;
 assert.equal(p.data.answer,null);assert.equal(p.data.question,'保留');assert.equal(p._requestTimer,0);assert.equal(build('travel/services/trip-history').readTripHistory(p._owner).length,0);
});
