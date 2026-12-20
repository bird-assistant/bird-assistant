const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,build,host}=require('./helpers/received-books.cjs');
const settle=()=>new Promise(r=>setImmediate(r));
function setup(){environment();wx.nextTick=f=>f();wx.createMapContext=()=>({getRegion:o=>o.success({southwest:{latitude:30,longitude:110},northeast:{latitude:31,longitude:111}}),getScale:o=>o.success({scale:13})});const p=host('travel/components/field-map',true);p.data._visible=p.data._ready=true;p.renderClusters=()=>{};p.startPreview();return p;}
test('the preview read starts before a slow cluster response and is not requested again when the count arrives',async t=>{
 const p=setup(),requests=[];let finishCluster;t.mock.timers.enable({apis:['setTimeout']});
 t.mock.method(build('services/community'),'api',(_path,_method,query)=>{requests.push(query);if(query.zoom)return new Promise(r=>finishCluster=r);return Promise.resolve({items:[{id:'new-view',speciesName:'示意鸟',visibility:'public',date:'2026-12-16'}]});});
 const reading=p.readViewport(true);await settle();assert.equal(requests.length,1);assert.equal(p.data.loading,true);
 t.mock.timers.tick(360);await settle();assert.equal(requests.length,2);assert.equal(p.data.mapPreview.id,'new-view');assert.equal(p.data.total,0);
 finishCluster({total:1,clusters:[]});await reading;assert.equal(p.data.total,1);assert.equal(p.data.previewState,'ready');t.mock.timers.tick(1000);await settle();assert.equal(requests.length,2);p.suspend();
});
test('a failed count invalidates the parallel preview so a late row cannot make the failed viewport look current',async t=>{
 const p=setup();let rejectCluster,finishPreview;t.mock.timers.enable({apis:['setTimeout']});
 t.mock.method(build('services/community'),'api',(_path,_method,query)=>query.zoom?new Promise((_r,reject)=>rejectCluster=reject):new Promise(resolve=>finishPreview=resolve));
 const reading=p.readViewport(true);await settle();t.mock.timers.tick(360);await settle();rejectCluster(Error('offline'));await reading;
 finishPreview({items:[{id:'late',visibility:'public'}]});await settle();assert.equal(p.data.mapPreview,null);assert.equal(p.data.previewState,'error');assert.equal(p.data.dirty,true);p.suspend();
});
test('density uses quiet locators without count-badge duplication, and public rings mark only the selected area',()=>{
 environment();wx.canIUse=key=>key==='map.polygons';const p=host('travel/components/bird-finder',true);let change;p.triggerEvent=(_name,value)=>change=value;
 p.data.rows=[{id:'bird',name:'示意鸟',error:'',limited:false,places:[{id:'a',placeName:'公开区域甲',km:1,records:7,latest:'2026-12-16',displayLocation:{latitude:39.9,longitude:116.3}},{id:'b',placeName:'公开区域乙',km:1.1,records:2,latest:'2026-12-15',displayLocation:{latitude:39.901,longitude:116.301}}]}];
 Object.assign(p.data,{mode:'records',radius:10,origin:{latitude:39.9,longitude:116.3}});p.project();assert.deepEqual(change.counts,[7,2]);assert.equal(change.circles.length,0);
 p.data.selected=p.data.areas[0].id;p.project();assert.equal(change.circles.length,1);
 p.data.mode='density';p.project();assert.equal(change.circles.length,0);assert.ok(change.polygons.length);assert.equal(change.markers.length,1);assert.deepEqual(change.counts,[]);
 assert.equal(change.markers[0].id,5000);assert.equal(change.markers[0].width,26);assert.equal(change.markers[0].callout.display,'ALWAYS');
 assert.equal(p.data.densityDetail,'本格 9 条 · 2 个区域 · 示意鸟');assert.deepEqual(p.data.areas.map(a=>a.records),[7,2]);
});
test('Finder refreshes an untouched import-time clock but retains a deliberate time and the conditions of an existing answer',t=>{
 environment();t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-16T12:00:00Z')});
 const p=host('travel/components/bird-finder',true),{refreshFinderDates}=build('travel/services/finder-controller');p.invalidateAdvice=()=>{};p.setData({date:'2026-12-01',time:'01:00',advice:[],adviceBusy:false});
 refreshFinderDates(p,true);assert.equal(p.data.date,'2026-12-16');assert.equal(p.data.time,'20:00');t.mock.timers.tick(3600000);refreshFinderDates(p,true);assert.equal(p.data.time,'21:00');
 p.changeTime({detail:{value:'08:15'}});t.mock.timers.tick(3600000);refreshFinderDates(p,true);assert.equal(p.data.time,'08:15');assert.equal(p.data.scheduleManual,true);
 p.setData({scheduleManual:false,advice:[{id:'existing-answer'}],time:'16:42'});refreshFinderDates(p,true);assert.equal(p.data.time,'16:42');
});
test('same-label Trip areas get a relative public-center direction without changing names, precision or per-bird evidence',()=>{
 const {presentTrip,publicAreaDirection}=build('travel/services/trip-plan');const origin={latitude:0,longitude:0};
 assert.equal(publicAreaDirection(origin,{latitude:1,longitude:0}),'区域中心在北侧');assert.equal(publicAreaDirection(origin,{latitude:0,longitude:1}),'区域中心在东侧');assert.equal(publicAreaDirection({latitude:20,longitude:179.9},{latitude:20,longitude:-179.9}),'区域中心在东侧');assert.equal(publicAreaDirection(null,{latitude:0,longitude:0}),'');
 const raw={answer:'公开区域',stops:[{name:'北京',point:{latitude:1,longitude:0},birds:[{id:'a',latest:'2026-12-01'}]},{name:'北京',point:{latitude:0,longitude:1},birds:[{id:'b',latest:'2026-11-10'}]}]};const copy=structuredClone(raw),view=presentTrip(raw,origin);
 assert.notEqual(view.stops[0].relation,view.stops[1].relation);assert.deepEqual(raw,copy);assert.equal(view.stops[1].name,'北京');assert.equal(view.stops[1].birds[0].latest,'2026-11-10');assert.deepEqual(view.stops[1].point,raw.stops[1].point);
});
