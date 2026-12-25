require('./helpers/app-dialog-host.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=n=>require('../.test-build/'+n+'.js');
const space=load('services/local-space'),session=load('services/community');
const area=load('services/approximate-area'),net=load('services/vision-network');
const {LiveVision}=load('services/vision-live');
const origin='https://test.invalid',id='bird_'+'a'.repeat(32);
function device(){
 const kv=new Map([['bird-assistant.space.v1',{id,origin,legacy:false}],[space.sessionKey,'active']]);
 global.wx={canIUse:()=>false,env:{},getStorageSync:k=>kv.get(k)??'',setStorageSync:(k,v)=>kv.set(k,v),removeStorageSync:k=>kv.delete(k),
   authorize:q=>{assert.equal(q.scope,'scope.userFuzzyLocation');q.success({});},getSetting:q=>q.success({authSetting:{'scope.userFuzzyLocation':true}}),
   getLocation(){throw Error('precise permission is unavailable');},getFuzzyLocation:q=>q.success({latitude:39.98456,longitude:116.3157})};
 space.openLocalSpace(origin);return kv;
}
function page(path){
 let def;global.Page=p=>{def=p;};
 const file=require.resolve('../.test-build/'+path+'/index.js');delete require.cache[file];require(file);
 return {...def,_visible:true,data:structuredClone(def.data),setData(x){Object.assign(this.data,x);}};
}
test('picker has no opening request, returns GCJ-02 near view only on explicit action, asks for a real pin',async()=>{
 device();let calls=0;wx.getFuzzyLocation=q=>{calls++;assert.equal(q.type,'gcj02');q.success({latitude:0,longitude:0});};
 const p=page('field/picker'),sent=[];p.getOpenerEventChannel=()=>({emit:(...x)=>sent.push(x)});wx.navigateBack=()=>{};
 assert.equal(calls,0);await p.locate();assert.equal(calls,1);assert.equal(p.data.nearby,true);assert.equal(p.data.point,null);p.done();assert.deepEqual(sent,[]);
 p.select(39.8,116.3);p.done();assert.deepEqual(sent,[['point',{latitude:39.8,longitude:116.3,system:'GCJ-02'}]]);
});
test('public map and planner can use an area while the notes channel rejects an area result',async()=>{
 device();let nav;wx.navigateTo=q=>{nav=q;};
 const {pickMapPoint}=load('services/manual-place'),pending=pickMapPoint({},true,true);
 const p=page('field/picker');p.data.areaOnly=true;p.getOpenerEventChannel=()=>({emit:(n,v)=>nav.events[n](v)});wx.navigateBack=()=>{};
 await p.locate();p.done();assert.equal((await pending).approximate,true);
 const notes=pickMapPoint({});nav.events.point({latitude:33,longitude:123,approximate:true});await assert.rejects(notes,/取消/);
});
test('same gesture coalesces, manual selection wins over a late callback and hidden pages stay unchanged',async()=>{
 device();let req,count=0;wx.getFuzzyLocation=q=>{req=q;count++;};
 const p=page('field/picker');const a=p.locate();await p.locate();assert.equal(count,1);
 p.select(4,5);req.success({latitude:1,longitude:2});await a;assert.equal(p.data.point.latitude,4);assert.equal(p.data.locating,false);
 const b=p.locate();p.onHide();req.success({latitude:7,longitude:8});await b;assert.equal(p.data.point.latitude,4);
});
test('unsupported, denied, malformed or timed-out locations preserve a usable manual picker',async()=>{
 device();const p=page('field/picker');p.select(40,116);
 for(const provider of [undefined,q=>q.fail({errMsg:'denied'}),()=>Promise.resolve({latitude:91,longitude:0}),()=>Promise.resolve({latitude:2,longitude:NaN})]){
  wx.getFuzzyLocation=provider;await p.locate();assert.equal(p.data.point.latitude,40);assert.ok(p.data.error);assert.equal(p.data.locating,false);
 }
 wx.getFuzzyLocation=()=>{};await assert.rejects(area.fuzzyLocation('gcj02',5),/超时/);
});
test('the live camera needs separate opt-in, fresh scope, WGS84 and valid coordinates',async()=>{
 device();let count=0;const active=()=>true;
 wx.getFuzzyLocation=q=>{count++;assert.equal(q.type,'wgs84');return Promise.resolve({latitude:-20.65375,longitude:116.2794});};
 assert.deepEqual(await area.liveArea(active),{});assert.equal(count,0);
 await area.setLiveArea(true,active);assert.deepEqual(await area.liveArea(active),{latitude:-20.7,longitude:116.3});
 wx.getSetting=()=>Promise.resolve({authSetting:{'scope.userFuzzyLocation':false}});
 assert.deepEqual(await area.liveArea(active),{});assert.equal(count,1);
 await area.setLiveArea(false,active);assert.equal(area.liveAreaEnabled(),false);
});
test('changing accounts during authorization cannot enable a different account',async()=>{
 const kv=device();let reply;wx.authorize=q=>{reply=q;};
 const task=area.setLiveArea(true,()=>true);kv.set('bird-assistant.space.v1',{id:'bird_'+'b'.repeat(32),origin,legacy:false});
 space.openLocalSpace(origin);reply.success({});await task;assert.equal(area.liveAreaEnabled(),false);
});
test('switching off while waiting for a location never returns the pending hint',async()=>{
 device();const active=()=>true;await area.setLiveArea(true,active);
 let reply;wx.getFuzzyLocation=q=>{reply=q;};
 const pending=area.liveArea(active);await new Promise(r=>setImmediate(r));await area.setLiveArea(false,active);
 reply.success({latitude:42.232,longitude:90});assert.deepEqual(await pending,{});
});
test('live upload has only the rounded area, and denial still starts a session',async t=>{
 device();await area.setLiveArea(true,()=>true);const bodies=[];
 t.mock.method(net,'connectVision',async()=>({origin,header:{}}));
 t.mock.method(net,'sessionRequest',async(c,url,method,body)=>{if(method==='POST')bodies.push(body);throw Error('fixture');});
 const start=()=>new LiveVision({},null,()=>'fast',()=>{},()=>{},()=>{}).start();
 await start();wx.getFuzzyLocation=q=>q.fail({errMsg:'permission denied'});await start();
 assert.deepEqual(bodies,[{observation_mode:'live',latitude:40,longitude:116.3},{observation_mode:'live'}]);
});
test('cancelled privacy prompt cannot acquire permission and enabled setting can be revoked',async()=>{
 device();const p=page('personal/settings');let requested=0;wx.authorize=q=>{requested++;q.success({});};
 wx.showModal=q=>q.success({confirm:false});await p.toggleArea();assert.equal(requested,0);
 wx.showModal=q=>q.success({confirm:true});await p.toggleArea();assert.equal(p.data.areaEnabled,true);
 await p.toggleArea();assert.equal(area.liveAreaEnabled(),false);assert.equal(requested,1);
});
test('profile shortcuts replace one slot, cancel safely, reset and avoid delayed edits after leaving',async()=>{
 device();const p=page('pages/profile');const original=p.data.quickActions.map(e=>e.id);
 let picks=[0,4];wx.showActionSheet=q=>q.success({tapIndex:picks.shift()});
 await p.manageShortcuts();assert.equal(p.data.quickActions[0].id,'notes');assert.equal(new Set(p.data.quickActions.map(it=>it.id)).size,3);
 wx.showActionSheet=q=>q.fail();await p.manageShortcuts();assert.equal(p.data.quickActions[0].id,'notes');
 wx.showActionSheet=q=>q.success({tapIndex:3});await p.manageShortcuts();assert.deepEqual(p.data.quickActions.map(e=>e.id),original);
 let dialog;wx.showActionSheet=q=>{dialog=q;};const pending=p.replaceShortcut(1);p._visible=false;dialog.success({tapIndex:0});await pending;assert.deepEqual(p.data.quickActions.map(e=>e.id),original);
});
test('old trip link suppresses duplicate retries and offers the home map after failure',()=>{
 device();let calls=0,reply,url;wx.redirectTo=q=>{calls++;reply=q;};wx.switchTab=q=>{url=q.url;};
 const p=page('field/trip');p.open();p.open();assert.equal(calls,1);reply.fail();assert.ok(p.data.error);p.open();assert.equal(calls,2);
 p.home();reply.fail();assert.equal(url,'/pages/home/index');assert.equal(p.data.error,'');
});

test('two birds fit the narrowest portrait and the third keeps its horizontal lane',()=>{
 const {comparisonWidth}=load('services/field-guide');
 for(const w of [280,300,308,320,390])assert.equal(2*comparisonWidth(w,2)+12,w-32);
 assert.equal(comparisonWidth(280,3),156);
});
