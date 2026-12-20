const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
function page(path){let definition;global.Page=v=>definition=v;const entry=require.resolve('../.test-build/'+path+'/index.js');delete require.cache[entry];require(entry);const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const [key,value]of Object.entries(definition))if(key!=='data')p[key]=typeof value==='function'?value.bind(p):structuredClone(value);return p;}
test('observation photos refit after a fold window resize without changing the record or its original dimensions',()=>{
 let width=1080;global.wx={getWindowInfo:()=>({windowWidth:width})};const p=page('field/hub');p.data.mapDetail=true;p.data.record={id:'keep'};p.photoLoaded({detail:{width:375,height:500}});const before=p.data.photoWidth;width=320;p.onResize();assert.ok(p.data.photoWidth<=280);assert.ok(p.data.photoWidth<before);assert.equal(p.data.record.id,'keep');assert.equal(p.data.displayResolution,'375 × 500 px');assert.ok(p.data.photoHeight<=420);width=1080;p.onResize();assert.equal(p.data.photoWidth,before);
});
test('a returned trip answer scrolls into view after rendering, while a hidden or changed consultation cancels the scroll',()=>{
 const pending=[],calls=[];global.wx={nextTick:fn=>pending.push(fn),pageScrollTo:v=>calls.push(v)};const p=page('travel/trip');p.data.answer={brief:{headline:'Plan'}};p.showResults();assert.equal(calls.length,0);pending.shift()();assert.equal(calls[0].selector,'.trip-results');assert.equal(calls[0].duration,0);p.showResults();p.onHide();pending.shift()();assert.equal(calls.length,1);p.data.answer=null;p.showResults();pending.shift()();assert.equal(calls.length,1);
});
test('package, startup and diagnostic report share the current version',()=>{
 const {APP_VERSION}=require('../.test-build/services/build.js');assert.match(APP_VERSION,/^0\.4\.\d+$/);assert.equal(require('../package.json').version,APP_VERSION);assert.equal(require('../package-lock.json').version,APP_VERSION);assert.match(fs.readFileSync('miniprogram/app.ts','utf8'),/APP_VERSION/);assert.match(fs.readFileSync('miniprogram/services/diagnostics.ts','utf8'),/version:APP_VERSION/);
});

test('unfolded map windows keep the whole native map with proportional overlays',()=>{
 const {mapPanes}=require('../.test-build/travel/services/map-presentation.js');for(const w of [680,690,717,720,900,1080,1200]){const p=mapPanes(w,650);assert.equal(p.wide,true);assert.equal(p.nativeLeft,0);assert.equal(p.nativeLeft+p.nativeWidth,w);assert.ok(p.nativeWidth>=p.drawerWidth);assert.equal(p.drawerWidth,Math.round(w/(w>=1000?3:2)));assert.ok(p.nativeWidth>=300);}const tiny=mapPanes(327,173);assert.equal(tiny.sheetHeight,119);assert.ok(tiny.listHeight>=55);
});

test('the origin action sheet routes to location/map picking without interpreting its index as a condition value',()=>{
 global.wx={};const p=page('travel/trip'),calls=[];p.data.date='2026-11-29';p.data.hour=7;p.data.hours=2;p.data.radius=30;p.locate=()=>calls.push('locate');p.pick=()=>calls.push('pick');
 p.openCondition({currentTarget:{dataset:{field:'origin'}}});assert.equal(p.data.filterField,'origin');assert.equal(p.data.filterSelected,-1);assert.deepEqual(p.data.filterOptions,['使用我的位置','在地图选点']);p.chooseCondition({detail:{value:1}});assert.deepEqual(calls,['pick']);assert.equal(p.data.filterOpen,false);assert.deepEqual([p.data.date,p.data.hour,p.data.hours,p.data.radius],['2026-11-29',7,2,30]);p.openCondition({currentTarget:{dataset:{field:'origin'}}});p.chooseCondition({detail:{value:0}});assert.deepEqual(calls,['pick','locate']);
});

test('planner date and time controls are independent and never leave two sheets open',()=>{
 global.wx={};const p=page('travel/trip');p.data.date='2026-11-29';p.data.hour=7;p.openCondition({currentTarget:{dataset:{field:'hour'}}});assert.equal(p.data.filterOpen,true);p.openCondition({currentTarget:{dataset:{field:'date'}}});assert.equal(p.data.calendarOpen,true);assert.equal(p.data.filterOpen,false);p.chooseDate({detail:{from:'2026-11-30'}});assert.equal(p.data.date,'2026-11-30');assert.equal(p.data.hour,7);p.openCondition({currentTarget:{dataset:{field:'hour'}}});p.chooseCondition({detail:{value:9}});assert.equal(p.data.hour,9);assert.equal(p.data.date,'2026-11-30');assert.equal(p.data.calendarOpen,false);assert.equal(p.data.filterOpen,false);
});
