const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {nativeDeadline,nativeEffect}=require('../.test-build/services/native-deadline.js');
const {bookmarkMarkers}=require('../.test-build/services/map-bookmarks.js');
const {paperSharePose}=require('../.test-build/services/paper-gesture.js');
const workspace=require('../.test-build/services/journal-workspace.js');
const shelf=require('../.test-build/services/journal-shelf.js');
const pause=()=>new Promise(done=>setImmediate(done));
function wxState(){const storage=new Map();global.wx={getStorageSync:k=>storage.get(k)||'',setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),canIUse:()=>false};return storage;}
const group=(longitude=116,latitude=40,count=12)=>({longitude,latitude,count,minLatitude:latitude,maxLatitude:latitude,minLongitude:longitude,maxLongitude:longitude});
const place=(id,longitude=116,latitude=40)=>({id,name:id,address:'',longitude,latitude,createdAt:'2026-11-30',updatedAt:'2026-11-30'});
test('callback adapters own a null returned rejection and still accept callback-only bridges',async()=>{
 wxState();await assert.rejects(nativeDeadline(()=>Promise.reject(null),100,'地图读取失败'),/原生接口返回空异常/);
 assert.equal(await nativeDeadline(resolve=>resolve(42),100,'unused'),42);
 assert.equal(await nativeDeadline(resolve=>{resolve(19);return Promise.reject(null);},100,'unused'),19);await pause();
});
test('late rejection after a native timeout is observed and an abort task is cancelled exactly once',async t=>{
 wxState();t.mock.timers.enable({apis:['setTimeout']});let rejectTask,aborted=0;
 const task=new Promise((_resolve,reject)=>rejectTask=reject);task.abort=()=>aborted++;
 const result=nativeDeadline(()=>task,20,'超时');const checked=assert.rejects(result,/超时/);t.mock.timers.tick(21);await checked;assert.equal(aborted,1);rejectTask(null);await pause();
});
test('optional native effects own sync, callback and returned rejection channels once',async()=>{
 const storage=wxState();let failures=0;nativeEffect(fail=>{fail(null);return Promise.reject(null);},'map-move',()=>failures++);nativeEffect(()=>{throw new Error('detached');},'map-center',()=>failures++);await pause();assert.equal(failures,2);assert.equal(storage.get('bird-assistant.fault-summary.v1').length,2);
});
test('actual map viewport controller recovers from a returned null rejection without waiting for missing callbacks',async()=>{
 wxState();let definition;global.Component=v=>definition=v;delete require.cache[require.resolve('../.test-build/components/field-map/index.js')];require('../.test-build/components/field-map/index.js');
 const p={data:structuredClone(definition.data),...definition.methods,setData(values){Object.assign(this.data,values);}};p.data._visible=true;
 global.wx.createMapContext=()=>({getRegion:()=>Promise.reject(null),getScale:o=>o.success({scale:14}),getCenterLocation:o=>o.success({latitude:40,longitude:116})});
 await p.updateViewport(false);assert.equal(p.data.loading,false);assert.match(p.data.error,/加载失败|读取未完成/);assert.equal(p.data._visible,true);await pause();
});
test('canvas export and capture persistence observe native null promises and leave originals intact',async()=>{
 wxState();global.wx.canvasToTempFilePath=()=>Promise.reject(null);await assert.rejects(require('../.test-build/services/canvas.js').exportCanvas({width:1440,height:1920}),/原生接口返回空异常/);
 global.wx.env={USER_DATA_PATH:'wxfile://user'};global.wx.getFileSystemManager=()=>({accessSync(){},copyFile:()=>Promise.reject(null)});await assert.rejects(shelf.persistJournalThumbnail('temp','keep','revision'),/预览保存超时|空异常/);
});
test('high density saved covers use a 1440 by 1920 capture, bounded at 2.77 megapixels',()=>{
 assert.deepEqual(workspace.journalThumbnailSize(900,1200,3),{width:1440,height:1920});assert.notEqual(shelf.JOURNAL_PREVIEW_RENDERER,'cover-0436');
 for(const ratio of [.1,.75,1,4/3,10])for(const dpr of [1,2,3,10]){const size=workspace.journalThumbnailSize(1200*ratio,1200,dpr);assert.ok(size.width<=1920&&size.height<=1920);assert.ok(size.width*size.height<=2766720);}
});
test('stale captures enter the idle queue while still visible; current captures remain warm',t=>{
 t.mock.timers.enable({apis:['setTimeout']});wxState();let definition;global.Page=v=>definition=v;delete require.cache[require.resolve('../.test-build/pages/journal/index.js')];require('../.test-build/pages/journal/index.js');
 const p={data:structuredClone(definition.data),setData(values){Object.assign(this.data,values);}};for(const[k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):v;
 p._active=true;p._documents=[{id:'j',thumbnailRenderer:'cover-0436'}];Object.assign(p.data,{view:'home',libraryRows:[{id:'j'}],deckThumbnails:{j:'keep-visible.png'}});let renders=0;p.prepareDeckThumbnail=()=>renders++;
 p.scheduleDeckThumbnail();assert.equal(p.data.deckThumbnails.j,'keep-visible.png');t.mock.timers.tick(240);assert.equal(renders,1);
 p._documents[0].thumbnailRenderer=shelf.JOURNAL_PREVIEW_RENDERER;p.scheduleDeckThumbnail();t.mock.timers.tick(2000);assert.equal(renders,1);
});
test('finite dot roles interpolate in either direction, including both endpoint transitions and tiny libraries',()=>{
 for(const count of [1,2,3,4,100])for(let index=0;index<count;index++){
  const dots=workspace.journalDeckDots(index,count),active=dots.find(dot=>dot.index===index);assert.equal(dots.filter(dot=>dot.visible).length,3);assert.match(active.dotStyle,/scale\(1.5\)/);assert.match(active.style,new RegExp('translateX\\('+(count===1?0:index===0?-22:index===count-1?22:0)+'px\\)'));
  for(const step of [-1,1]){if(index+step<0||index+step>=count)continue;const end=workspace.journalDeckDots(index,count,-step*100,100),next=workspace.journalDeckDots(index+step,count);for(const dot of end.filter(dot=>dot.visible)){const target=next.find(item=>item.index===dot.index);assert.equal(dot.style,target.style);assert.equal(dot.dotStyle,target.dotStyle);}}
 }
});
test('the stopped sharing cover fits below the eight-pixel fade and becomes wholly hidden before release',()=>{
 for(const width of [90,280,600])for(const height of [120,400,800])for(const fog of [24,60,150]){
  const end=paperSharePose(1,500,width,height,100,100+fog);assert.ok(end.top>=108);assert.ok(end.bottom<=100+fog-8);assert.match(end.style,/opacity:0$/);assert.equal(end.fog,1);assert.deepEqual(paperSharePose(200,500,width,height,100,100+fog),end);
 }
 const css=readFileSync('miniprogram/pages/journal/index.wxss','utf8');assert.match(css,/mask-image:linear-gradient\(to bottom,transparent 0,#000 8px,#000 100%\)/);
});
test('nearby bookmarks badge the top-right of native circles without changing counts or saved targets',()=>{
 const cells=[group()],places=[place('lake'),place('park',116.0001,40.0001),place('far',117,40)];const before=structuredClone({cells,places});
 const marks=bookmarkMarkers(places,cells,14);assert.equal(marks.length,2);const badge=marks.find(m=>m.cluster===0);assert.equal(badge.places.length,2);assert.deepEqual(badge.marker.anchor,{x:0,y:1});assert.equal(badge.marker.latitude,40);assert.equal(badge.marker.longitude,116);assert.ok(badge.marker.width<40);assert.equal(badge.marker.label.content,'2');assert.deepEqual({cells,places},before);
 const alone=marks.find(m=>m.cluster===-1);assert.equal(alone.marker.longitude,117);assert.deepEqual(alone.marker.anchor,{x:.5,y:.5});
});
test('bookmark badge collision is recalculated at zoom, with bearing/tilt and antimeridian wrapping',()=>{
 const p=place('close',116.0003,40),g=group();assert.equal(bookmarkMarkers([p],[g],14)[0].cluster,0);assert.equal(bookmarkMarkers([p],[g],20)[0].cluster,-1);
 for(const rotation of [0,45,180,270])assert.equal(bookmarkMarkers([place('same')],[g],15,rotation,45)[0].cluster,0);
 assert.equal(bookmarkMarkers([place('wrapped',-179.99999,0)],[group(179.99999,0)],10)[0].cluster,0);
});
test('record locate uses the original crosshair asset rather than the substituted ring signal',()=>{
 const markup=readFileSync('miniprogram/components/field-map/index.wxml','utf8');assert.match(markup,/<image class="component-image record-locate-icon" src="\/assets\/icons\/locate.png"\/>/);assert.doesNotMatch(markup,/class="location-signal"/);
});

test('tab switching owns native null failures and leaves the current tab available for a retry',async()=>{
 wxState();let definition,attempts=0,toasts=0;global.Component=v=>definition=v;delete require.cache[require.resolve('../.test-build/custom-tab-bar/index.js')];require('../.test-build/custom-tab-bar/index.js');
 const p={data:structuredClone(definition.data),...definition.methods,setData(values){Object.assign(this.data,values);}};global.wx.switchTab=()=>{attempts++;return Promise.reject(null);};global.wx.showToast=()=>{toasts++;return Promise.reject(null);};
 p.switchTab({currentTarget:{dataset:{index:1}}});await pause();assert.equal(p.data.selected,0);p.switchTab({currentTarget:{dataset:{index:1}}});await pause();assert.equal(attempts,2);assert.equal(toasts,2);
});
test('saved marker targets survive merging, splitting, hiding, reordering and late native taps',()=>{
 const {BookmarkTargets}=require('../.test-build/services/map-bookmarks.js'),registry=new BookmarkTargets(),places=[place('a'),place('b',116.0003)];
 const merged=registry.assign(bookmarkMarkers(places,[group()],14)),id=merged[0].id;assert.equal(merged.length,1);
 const split=registry.assign(bookmarkMarkers(places,[group()],20));assert.equal(split.length,2);assert.deepEqual(registry.get(id).map(p=>p.id),['a','b']);
 assert.equal(registry.assign(bookmarkMarkers(places.slice().reverse(),[group()],14))[0].id,id);registry.assign([]);assert.equal(registry.get(id).length,2);
});

test('a very short but positive gallery frame keeps a visible cached or pending cover',()=>{
 for(const height of [8,15,24,31]){const frame=workspace.journalDeckLayout(216,height);assert.ok(frame.deckPreviewHeight>0);assert.ok(frame.deckPreviewHeight<=height);assert.ok(frame.deckPaperWidth>0);}
});
