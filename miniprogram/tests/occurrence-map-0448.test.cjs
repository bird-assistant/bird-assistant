const {test}=require('node:test');
const assert=require('node:assert/strict');
const model=require('../.test-build/travel/services/occurrence-map.js');
const watches=require('../.test-build/travel/services/nearby-watch.js');
const community=require('../.test-build/services/community.js');
const place=(id,lat,lon,n=2,km=4)=>({id,placeName:id,displayLocation:{latitude:lat,longitude:lon},records:n,km,latest:'2026-12-01'});
const row=(id,places,error='')=>({id,name:id,places,error,limited:false});
function page(){
 global.wx={canIUse:()=>false,getStorageSync:()=>'',setStorageSync(){},getWindowInfo:()=>({windowWidth:390,windowHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62}),showToast(){},nextTick:f=>f()};
 let definition;global.Component=d=>definition=d;const file=require.resolve('../.test-build/travel/components/bird-finder/index.js');delete require.cache[file];require(file);
 const p={data:{...structuredClone(definition.data),_active:true},events:[],setData(v){Object.assign(this.data,v);},triggerEvent(name,value){this.events.push({name,value});}};
 for(const[k,v]of Object.entries(definition.methods))p[k]=v.bind(p);p.onHide=()=>{p.data._active=false;p.data._sequence++;};return p;
}
test('occurrence dates count inclusive calendar days and always cap the public query at today',()=>{
 assert.deepEqual(model.occurrenceDates(7,'2026-12-02'),{startDate:'2026-11-26',endDate:'2026-12-02'});
 assert.equal(model.occurrenceDates(30,'2024-03-01').startDate,'2024-02-01');
 assert.deepEqual(model.occurrenceDates(0,'2026-12-02'),{endDate:'2026-12-02'});
 assert.throws(()=>model.occurrenceDates(-1,'2026-12-02'));
});
test('public areas aggregate distinct species, deduplicate repeated places and exclude invalid or out-of-radius evidence',()=>{
 const a=place('lake',40,116,3),b=place('lake2',40,116,7);
 const areas=model.occurrenceAreas([row('duck',[a,a,place('far',42,116,2,31),place('bad',NaN,116)]),row('swan',[b]),row('failed',[place('untrusted',41,116)],'offline')],30);
 assert.equal(areas.length,1);assert.equal(areas[0].records,10);assert.deepEqual(areas[0].birds.map(b=>b.id),['duck','swan']);assert.equal(areas[0].band,'5–19条');
 assert.equal(model.occurrenceAreas([row('duck',[a]),row('swan',[b])],30,'swan')[0].records,7);
 const circles=model.occurrenceCircles(areas);assert.equal(circles[0].latitude,40);assert.equal(circles[0].radius,600);assert.equal('probability' in circles[0],false);
});
test('the renderer bounds each bird to 50 areas and the comparison to five birds',()=>{
 const rows=Array.from({length:6},(_,bird)=>row('b'+bird,Array.from({length:55},(_,i)=>place(String(i),30+i*.01,110+bird*.01))));
 assert.equal(model.occurrenceAreas(rows,80).length,250);
});
test('map requests use real date filters; stale completions cannot overwrite a changed origin or removed target',async t=>{
 const p=page(),pending=[];p.setData({birds:[{id:'duck',name:'Duck'}],origin:{latitude:40,longitude:116}});
 t.mock.method(community,'api',(url,method,body)=>new Promise((resolve,reject)=>pending.push({url,method,body,resolve,reject})));
 const first=p.load();assert.equal(pending[0].body.limit,50);assert.equal(pending[0].body.sort,'distance');assert.ok(pending[0].body.startDate);assert.ok(pending[0].body.endDate);
 p.setData({origin:{latitude:41,longitude:117},radius:10});const second=p.load();pending[1].resolve({items:[place('new',41,117)]});await second;
 pending[0].reject(new Error('late failure'));await first;assert.equal(p.data.areas[0].name,'new');assert.equal(p.data.notice,'');assert.equal(p.data.busy,false);
 const third=p.load();p.onHide();pending[2].resolve({items:[place('hidden',42,118)]});await third;assert.equal(p.data.areas.length,0);
});
test('partial provider failure remains distinct from an empty result and preserves other birds',async t=>{
 const p=page();p.setData({birds:[{id:'duck',name:'Duck'},{id:'swan',name:'Swan'}]});
 t.mock.method(community,'api',async url=>{if(url.includes('/duck/'))throw Error('Provider unavailable');return {items:[place('water',40,116)],placeCount:70};});
 await p.load();assert.equal(p.data.rows[0].error,'Provider unavailable');assert.equal(p.data.areas.length,1);assert.equal(p.data.rows[1].limited,true);
 p.selectArea({currentTarget:{dataset:{id:p.data.areas[0].id}}});const origin=structuredClone(p.data.origin);assert.equal(p.events.find(e=>e.name==='focus').value.latitude,40);await p.load();assert.deepEqual(p.data.origin,origin);
});
test('search targets remain temporary and shared with the advisor; a sixth target never evicts an earlier one',t=>{
 t.mock.method(community,'api',async()=>({items:[]}));
 const p=page();watches.replaceNearbyWatch([]);
 for(let i=0;i<6;i++)p.addBird({detail:{id:String(i),name:'bird'+i}});
 assert.equal(watches.nearbyWatch().length,5);assert.deepEqual(watches.nearbyWatch().map(b=>b.id),['0','1','2','3','4']);
 p.removeBird({currentTarget:{dataset:{id:'1'}}});assert.equal(watches.nearbyWatch().length,4);for(const bird of watches.nearbyWatch())p.removeBird({currentTarget:{dataset:{id:bird.id}}});assert.deepEqual(watches.nearbyWatch(),[]);
});
