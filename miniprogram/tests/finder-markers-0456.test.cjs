const {test}=require('node:test');
const assert=require('node:assert/strict');
const model=require('../.test-build/travel/services/occurrence-map.js');
const {MapIconCache}=require('../.test-build/travel/services/map-icons.js');
const tick=()=>new Promise(setImmediate);
const area=(id='lake',records=9)=>({id,name:'北京 · 海淀区 · 颐和园',latitude:40.01,longitude:116.28,records,birds:[],birdLabel:'鸳鸯',km:3.8,distance:'3.8 公里',latest:'2026-12-01',band:'5–19条'});
function map(t){
 global.wx={canIUse:()=>false,getStorageSync:()=>'',getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62,left:290})};
 let definition;global.Component=d=>definition=d;const file=require.resolve('../.test-build/travel/components/field-map/index.js');delete require.cache[file];require(file);
 const p={data:{...structuredClone(definition.data),finderOpen:true,_visible:true},setData(v){Object.assign(this.data,v);},triggerEvent(){}};for(const[k,fn]of Object.entries(definition.methods))p[k]=fn.bind(p);p.queueLoad=()=>{};t.after(()=>definition.lifetimes.detached.call(p));return p;
}
const change=(records=9)=>{const areas=[area('lake',records)];return {detail:{markers:model.occurrenceMarkers(areas),counts:[records],circles:model.occurrenceCircles(areas)}};};
test('finder badges and region halos share the exact public center, keep full counts and have no drifting label',()=>{
 for(const count of [1,9,99,12345]){const [marker]=model.occurrenceMarkers([area('lake',count)]),[circle]=model.occurrenceCircles([area('lake',count)]);
 assert.deepEqual(marker.anchor,{x:.5,y:.5});assert.equal(marker.latitude,circle.latitude);assert.equal(marker.longitude,circle.longitude);assert.equal(marker.width,40);assert.equal(marker.height,40);assert.equal(marker.label,undefined);assert.equal(marker.callout.content,count+' 条');assert.equal(marker.callout.display,'ALWAYS');assert.equal(marker.callout.color,'#ffffff');assert.equal(marker.callout.bgColor,'#285b49');assert.equal(marker.id,5000);}
});
test('region halos stay a quiet illustration; selection changes emphasis without moving the public point or inventing a probability',()=>{
 const areas=[area()],plain=model.occurrenceCircles(areas)[0],selected=model.occurrenceCircles(areas,'lake')[0];assert.equal(plain.radius,600);assert.equal(plain.latitude,selected.latitude);assert.equal(plain.longitude,selected.longitude);assert.ok(parseInt(plain.fillColor.slice(-2),16)<24);assert.equal(selected.strokeWidth,2);assert.equal(model.occurrenceMarkers(areas,'lake')[0].zIndex,4);assert.equal('probability' in selected,false);
});
test('finder reuses count PNGs from the home-map cache; late image preparation cannot replace a newer projection',async t=>{
 const images=new Map(),pending=[];t.mock.method(MapIconCache.prototype,'get',count=>images.get(count));t.mock.method(MapIconCache.prototype,'prepare',counts=>new Promise(resolve=>pending.push({counts,resolve})));
 const p=map(t);p.finderChange(change(9));assert.equal(p.data.finderMarkers[0].callout.display,'ALWAYS');p.finderChange(change(1));images.set(9,'count-9.png');pending[0].resolve();await tick();assert.equal(p.data.finderMarkers[0].callout.content,'1 条');assert.notEqual(p.data.finderMarkers[0].iconPath,'count-9.png');
 images.set(1,'count-1.png');pending[1].resolve();await tick();assert.equal(p.data.finderMarkers[0].iconPath,'count-1.png');assert.equal(p.data.finderMarkers[0].callout,undefined);assert.equal(p.data.finderMarkers[0].label,undefined);const prepared=pending.length;p.finderChange(change(1));assert.equal(pending.length,prepared);
});
test('PNG failure keeps a readable count; closing finder or hiding the map blocks an in-flight badge refresh',async t=>{
 let resolve,fail=true;const images=new Map();t.mock.method(MapIconCache.prototype,'get',count=>images.get(count));t.mock.method(MapIconCache.prototype,'prepare',()=>fail?Promise.reject(Error('canvas unavailable')):new Promise(done=>resolve=done));
 const p=map(t);p.finderChange(change(9));await tick();assert.equal(p.data.finderMarkers[0].callout.content,'9 条');assert.equal(p.data.finderMarkers[0].callout.display,'ALWAYS');fail=false;p.finderChange(change(9));p.finderClose();images.set(9,'late.png');resolve();await tick();assert.deepEqual(p.data.finderMarkers,[]);
 p.data.finderOpen=true;images.clear();p.finderChange(change(9));const before=structuredClone(p.data.finderMarkers);p.suspend();images.set(9,'hidden.png');resolve();await tick();assert.deepEqual(p.data.finderMarkers,before);
});
