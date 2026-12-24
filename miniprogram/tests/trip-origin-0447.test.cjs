const {test}=require('node:test');
const assert=require('node:assert/strict');

function environment(){
 const saved=new Map();
 global.wx={canIUse:()=>false,getStorageSync:key=>saved.get(key)||'',setStorageSync:(key,value)=>saved.set(key,value),getWindowInfo:()=>({windowWidth:390,windowHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62}),nextTick:fn=>fn(),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};
}
function host(path,component=false){
 let definition;global[component?'Component':'Page']=value=>definition=value;
 const file=require.resolve('../.test-build/'+path+'/index.js');delete require.cache[file];require(file);
 const page={data:structuredClone(definition.data),setData(value,done){Object.assign(this.data,value);done?.();}};
 for(const[key,value]of Object.entries(component?definition.methods:definition))if(key!=='data')page[key]=typeof value==='function'?value.bind(page):structuredClone(value);
 return page;
}
const tap=id=>({currentTarget:{dataset:{id}}});

test('map-to-adviser handoff retains the selected centre instead of shifting it kilometres',async t=>{
 environment();
 const origin={latitude:39.95001,longitude:116.35001};
 wx.createMapContext=()=>({getCenterLocation:({success})=>success(origin)});
 let destination;
 t.mock.method(require('../.test-build/services/navigation.js'),'navigate',options=>{destination=options.url;});
 const map=host('travel/components/field-map',true);await map.planTrip();
 const query=Object.fromEntries(new URL(destination,'https://bird.invalid').searchParams);
 assert.equal(Number(query.lat),origin.latitude);assert.equal(Number(query.lon),origin.longitude);
 const watches=require('../.test-build/travel/services/nearby-watch.js');watches.replaceNearbyWatch([]);t.after(()=>watches.replaceNearbyWatch([]));
 const page=host('travel/trip');page.onLoad(query);
 assert.deepEqual(page.data.point,origin);assert.equal(page.data.locationAccuracy,null);
});

test('GPS precision and accuracy survive request/history; manual changes clear stale accuracy and answers',async t=>{
 environment();
 const origin={latitude:39.95001,longitude:116.35001};
 wx.getFuzzyLocation=async()=>({...origin,accuracy:18.2});
 const watches=require('../.test-build/travel/services/nearby-watch.js');watches.replaceNearbyWatch([]);t.after(()=>watches.replaceNearbyWatch([]));
 const sent=[];
 t.mock.method(require('../.test-build/services/community.js'),'api',async(url,_method,body)=>{
  if(url.endsWith('/me'))return {id:'precision-owner'};
  if(url.endsWith('/places'))return {items:[]};
  sent.push(body);
  return {turn:'precision-turn',answer:'回答',start:'2026-12-02T07:00:00+08:00',end:'2026-12-02T09:00:00+08:00'};
 });
 const page=host('travel/trip');page.onLoad({});await page.locate();
 assert.deepEqual(page.data.point,origin);assert.equal(page.data.locationAccuracy,19);
 await page.ask();
 assert.equal(sent[0].latitude,origin.latitude);assert.equal(sent[0].longitude,origin.longitude);
 assert.equal('accuracy' in sent[0],false);assert.equal('locationAccuracy' in sent[0],false);
 const history=require('../.test-build/travel/services/trip-history.js').readTripHistory(page._owner);
 assert.deepEqual(history[0].conditions.point,origin);assert.equal(history[0].conditions.locationAccuracy,19);
 await page.openHistory(tap(history[0].id));
 assert.deepEqual(page.data.point,origin);assert.equal(page.data.locationAccuracy,19);
 const manual={latitude:-33.951234,longitude:151.128765};
 page.setPoint(manual,'手动选择的位置');
 assert.deepEqual(page.data.point,manual);assert.equal(page.data.locationAccuracy,null);
 assert.equal(page.data.answer,null);assert.equal(page._conversation,null);
 page.setPoint({latitude:91,longitude:10},'invalid');assert.deepEqual(page.data.point,manual);
});

test('legacy saved origins remain readable without inventing GPS accuracy',async t=>{
 environment();
 t.mock.method(require('../.test-build/services/community.js'),'api',async()=>({id:'legacy-owner'}));
 const history=require('../.test-build/travel/services/trip-history.js');
 const owner=await history.tripHistoryOwner();
 const legacy={id:'legacy',updated:'2026-12-02T01:00:00Z',conditions:{point:{latitude:39.9,longitude:116.4},place:'旧起点',date:'2026-12-02',hour:7,hours:2,radius:30,species:'',speciesLabel:'所有鸟种'},turns:[{question:'旧问题',saved:'2026-12-02T01:00:00Z',plan:{turn:'old-turn',answer:'旧回答',start:'2026-12-02T07:00:00+08:00',end:'2026-12-02T09:00:00+08:00'}}]};
 history.saveTripHistory(owner,legacy);
 const page=host('travel/trip');page.onLoad({});page.setPoint({latitude:40.00123,longitude:116.41234,accuracy:15},'我的位置附近');
 await page.openHistory(tap('legacy'));
 assert.equal(page.data.locationAccuracy,null);assert.deepEqual(page.data.point,legacy.conditions.point);
 assert.equal(history.readTripHistory(owner)[0].turns[0].plan.answer,'旧回答');
});
