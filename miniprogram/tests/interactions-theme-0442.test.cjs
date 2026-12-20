const {test}=require('node:test');
const assert=require('node:assert/strict');
const touch=(x,y)=>({touches:[{clientX:x,clientY:y}],changedTouches:[{clientX:x,clientY:y}]});
function environment(mode='system',system='light'){
 const storage=new Map([['bird-assistant.theme.v1',mode]]),listeners=[];
 global.wx={canIUse:()=>false,getStorageSync:k=>storage.get(k)||'',setStorageSync:(k,v)=>storage.set(k,v),getAppBaseInfo:()=>({theme:system}),onThemeChange:fn=>listeners.push(fn),getWindowInfo:()=>({windowWidth:390,windowHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62}),nextTick:fn=>fn()};
 return {storage,listeners,system(value){system=value;listeners.forEach(fn=>fn({theme:value}));}};
}
function freshTheme(){const f=require.resolve('../.test-build/services/theme.js');delete require.cache[f];return require(f);}
function component(path){let definition;global.Component=d=>definition=d;const f=require.resolve('../.test-build/'+(path==='field-map'?'travel/':'')+'components/'+path+'/index.js');delete require.cache[f];require(f);const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();}};Object.assign(p,Object.fromEntries(Object.entries(definition.methods).map(([k,v])=>[k,v.bind(p)])));return {p,definition};}
function profile(){let definition;global.Page=d=>definition=d;const f=require.resolve('../.test-build/personal/settings/index.js');delete require.cache[f];require(f);const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const[k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);return p;}
test('sheet snaps use raw travel rather than resisted rendering and tolerate missing/zeroed end points',()=>{
 const {SheetSnap}=require('../.test-build/travel/services/sheet-snap.js'),g=new SheetSnap();
 g.begin(touch(40,200));assert.equal(g.move(touch(45,150)),-22.5);assert.equal(g.end({changedTouches:[]}), 'up');
 g.begin(touch(40,200));g.move(touch(42,150));assert.equal(g.end(touch(40,200)),'up');
 g.begin(touch(40,200));g.move(touch(42,250));assert.equal(g.end({}), 'down');
});
test('horizontal, multitouch, cancelled and returned-to-origin gestures never snap a sheet',()=>{
 const {SheetSnap}=require('../.test-build/travel/services/sheet-snap.js'),g=new SheetSnap();
 g.begin(touch(40,200));g.move(touch(120,185));assert.equal(g.end(touch(120,185)),null);
 g.begin(touch(40,200));g.move({touches:[{clientX:40,clientY:120},{clientX:90,clientY:130}]});assert.equal(g.end(touch(40,120)),null);
 g.begin(touch(40,200));g.move(touch(40,120));g.cancel();assert.equal(g.end(touch(40,120)),null);
 g.begin(touch(40,200));g.move(touch(40,120));g.move(touch(40,200));assert.equal(g.end(touch(40,200)),null);
});
test('map preview collapse restores one row before a second upward gesture opens all sightings',()=>{
 environment();const {p}=component('field-map');p.centerMap=()=>{};let opened=0;p.list=()=>{opened++;p.data.listOpen=true;};
 p.previewDragStart(touch(50,200));p.previewDragMove(touch(50,260));p.previewDragEnd({});assert.equal(p.data.previewCollapsed,true);
 p.previewDragStart(touch(50,200));p.previewDragMove(touch(52,150));p.previewDragEnd({});assert.equal(p.data.previewCollapsed,false);assert.equal(opened,0);
 p.togglePreview();assert.equal(opened,0,'trailing native tap is consumed');
 p.previewDragStart(touch(50,200));p.previewDragMove(touch(52,150));p.previewDragEnd({});assert.equal(opened,1);assert.equal(p.data.previewDragStyle,'');
});
test('a full sightings sheet restores itself and a trailing tap cannot collapse it again',()=>{
 environment();const {p}=component('field-map');p.centerMap=()=>{};Object.assign(p.data,{listOpen:true,sheetCollapsed:true});
 p.recordDragStart(touch(50,200));p.recordDragMove(touch(50,155));p.recordDragEnd({});assert.equal(p.data.sheetCollapsed,false);assert.equal(p.data.listOpen,true);
 p.expandList();assert.equal(p.data.sheetCollapsed,false);
 p.recordDragStart(touch(50,200));p.recordDragMove(touch(50,245));p.recordDragEnd({});assert.equal(p.data.sheetCollapsed,true);
});
test('native region begin cannot collapse a sheet while its header owns the drag',()=>{
 environment();const {p}=component('field-map');p.data._ready=true;p.previewDragStart(touch(50,200));p.moved({type:'regionchange',detail:{type:'begin',causedBy:'gesture'}});assert.equal(p.data.previewCollapsed,false);assert.equal(p.data._moving,false);
});
test('theme selection persists and system events affect only the System preference',()=>{
 const env=environment('dark','light'),theme=freshTheme(),p={data:{},setData(v){Object.assign(this.data,v);}};theme.bindTheme(p,true);assert.equal(p.data.uiTheme,'dark');assert.equal(env.listeners.length,1);
 env.system('dark');theme.setThemeChoice('light');assert.equal(p.data.uiTheme,'light');env.system('dark');assert.equal(p.data.uiTheme,'light');
 theme.setThemeChoice('system');assert.equal(p.data.uiTheme,'dark');env.system('light');assert.equal(p.data.uiTheme,'light');assert.match(p.data.uiThemeStyle,/--ui-muted:#5c7163;/);assert.equal(env.storage.get('bird-assistant.theme.v1'),'system');theme.unbindTheme(p);
});
test('a failed preference save preserves both theme and preference; detached hosts stop receiving changes',()=>{
 environment('light','light');const theme=freshTheme(),p={patches:0,data:{},setData(v){this.patches++;Object.assign(this.data,v);}};theme.bindTheme(p);wx.setStorageSync=()=>{throw Error('full');};assert.throws(()=>theme.setThemeChoice('dark'),/full/);assert.equal(p.data.uiTheme,'light');assert.equal(theme.themeData().themeChoice,'light');
 theme.unbindTheme(p);const patches=p.patches;wx.setStorageSync=()=>{};theme.setThemeChoice('dark');assert.equal(p.patches,patches);
});
test('new isolated components immediately inherit a manual theme and a new process restores the saved choice',()=>{
 environment('dark','light');const theme=freshTheme();const {p,definition}=component('app-header');definition.lifetimes.attached.call(p);assert.equal(p.data.uiTheme,'dark');assert.match(p.data.uiThemeStyle,/--ui-surface:#182923/);definition.lifetimes.detached.call(p);
 assert.equal(freshTheme().themeData().uiTheme,'dark');assert.equal(theme.themeData().themeChoice,'dark');
});
test('photo swipe and thumbnail selection share the active photo and reject stale image dimensions',()=>{
 environment();const {p}=component('guide-card');Object.assign(p.data,{birdId:'bird',gallery:[{id:'a',url:'a'},{id:'b',url:'b'},{id:'c',url:'c'}],photoMaxHeight:320});const chosen=[];p.loadPhoto=()=>chosen.push(p.data.photo.id);
 p.photoSwiped({detail:{current:1}});assert.equal(p.data.photoIndex,1);assert.equal(p.data.photo.id,'b');p.loaded({currentTarget:{dataset:{index:0,src:'a'}},detail:{width:999,height:200}});assert.equal(p.data._iw,0);
 p.selectPhoto({currentTarget:{dataset:{index:2}}});assert.equal(p.data.photoIndex,2);p.photoSwiped({detail:{current:99}});assert.equal(p.data.photoIndex,2);assert.deepEqual(chosen,['b','c']);
});
test('species underline settles on each tab without leaving a stretched raster width',()=>{
 const {speciesUnderlineStyle:style}=require('../.test-build/field/services/species-motion.js');assert.equal(style(0,2,false),'transform:translateX(0%) scaleX(3);');assert.equal(style(2,2,true),'transform:translateX(200%) scaleX(1);');assert.equal(style(2,0,false),'transform:translateX(0%) scaleX(3);');
});
test('the local helper preference is changeable only in DevTools and never sends a phone to localhost',()=>{
 const e=environment(),p=profile(),writing=require('../.test-build/services/writing-network.js');let platform='devtools';wx.getDeviceInfo=()=>({platform});
 p.toggleLocalWriting({detail:{value:true}});assert.equal(writing.usesLocalWriting(),true);assert.equal(p.data.writingRoute,'本机联调写作');
 platform='ios';p.toggleLocalWriting({detail:{value:false}});assert.equal(e.storage.get(writing.LOCAL_WRITING_SETTING),true);assert.equal(writing.usesLocalWriting(),false);p.onUnload();
});
test('trip configuration checks require login and discard completions after hiding the page',async t=>{
 environment();const c=require('../.test-build/services/community.js'),p=profile();c.setSession(false);p._visible=true;
 t.mock.method(c,'api',()=>assert.fail('implicit login'));await p.checkTrip();assert.match(p.data.tripStatus,/先登录/);assert.equal(p.data.tripChecking,false);
 c.setSession(true);let complete;t.mock.method(c,'api',()=>new Promise(done=>complete=done));const job=p.checkTrip();assert.equal(p.data.tripChecking,true);p.onHide();complete({version:1,configured:true,budgetedLookups:1});await job;assert.equal(p.data.tripChecking,false);assert.doesNotMatch(p.data.tripStatus,/已配置/);p.onUnload();c.setSession(false);
});
