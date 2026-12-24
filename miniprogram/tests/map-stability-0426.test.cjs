const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const api=require('../.test-build/services/community.js');
const {mapPanes,mapCenterOffset}=require('../.test-build/travel/services/map-presentation.js');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function map(t,width=390,height=844){
 let definition;global.Component=v=>definition=v;const file=require.resolve('../.test-build/travel/components/field-map/index.js');delete require.cache[file];require(file);
 const stored=new Map(),offsets=[],calls=[];const native={getScale:o=>o.success({scale:15.25}),getCenterLocation:o=>o.success({latitude:40,longitude:116.3}),getRegion:o=>o.success({southwest:{latitude:39.9,longitude:116.2},northeast:{latitude:40.1,longitude:116.4}}),setCenterOffset:o=>{offsets.push(o.offset);o.success?.();},moveToLocation:o=>{calls.push(o);o.complete?.();}};
 global.wx={getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62}),createMapContext:()=>native,getStorageSync:k=>stored.get(k),setStorageSync:(k,v)=>stored.set(k,v),hideKeyboard(){},nextTick:f=>f()};
 const p={data:structuredClone(definition.data),...definition.methods,setData(v,done){Object.assign(this.data,v);done?.();},triggerEvent(){}};p.data._ready=true;p.resizeMap();t.after(()=>definition.lifetimes.detached.call(p));return {p,definition,offsets,calls,stored,native};
}
const event=(type='begin')=>({detail:{type,causedBy:'drag'}});
const touch=y=>({touches:[{clientX:100,clientY:y}],changedTouches:[{clientX:100,clientY:y}]});
test('the native map always fills the complete window, with half/third auxiliary slots only',()=>{
 for(const [w,h]of [[280,180],[390,680],[690,540],[940,490],[1108,620]]){const p=mapPanes(w,h);assert.equal(p.nativeLeft,0);assert.equal(p.nativeWidth,w);assert.equal(p.nativeHeight,h);if(p.wide)assert.ok(Math.abs(p.drawerWidth-w/(w>=1000?3:2))<=.5);}
 const source=readFileSync('miniprogram/travel/components/field-map/index.wxml','utf8');assert.match(source,/left:0;width:100%;height:{{mapHeight}}px/);assert.doesNotMatch(source,/class="search-button"/);
});
test('preview automatic collapse is independent of loading, and only manual expansion reenables reopening',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {p}=map(t);p.queueLoad=()=>{};p.refreshPreview=()=>{};
 for(let i=0;i<3;i++){p.moved(event());assert.equal(p.data.previewCollapsed,true);p.moved(event('end'));assert.equal(p.data.previewCollapsed,false);}
 p.previewDragStart(touch(100));p.previewDragMove(touch(160));p.previewDragEnd(touch(160));assert.equal(p.data._restoreExpanded,false);
 p.moved(event());p.moved(event('end'));assert.equal(p.data.previewCollapsed,true);
 p.previewDragStart(touch(160));p.previewDragEnd(touch(100));assert.equal(p.data._restoreExpanded,true);assert.equal(p.data.previewCollapsed,false);
 p.moved(event());p.moved(event('end'));assert.equal(p.data.previewCollapsed,false);
});
test('manual list collapse is a retained preference, including a late record response',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let resolve; t.mock.method(api,'api',()=>new Promise(r=>resolve=r));const {p}=map(t);p.queueLoad=()=>{};p.refreshPreview=()=>{};p.data.listOpen=true;
 const request=p.showRecords(false);p.recordDragStart(touch(100));p.recordDragMove(touch(180));p.recordDragEnd(touch(180));p.moved(event());p.moved(event('end'));resolve({items:[],total:0});await request;assert.equal(p.data.sheetCollapsed,true);assert.equal(p.data._restoreExpanded,false);
 p.recordDragStart(touch(180));p.recordDragEnd(touch(100));assert.equal(p.data.sheetCollapsed,false);assert.equal(p.data._restoreExpanded,true);
});
test('a missing native end event releases moving state, while a still-active finger keeps the panel collapsed',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {p}=map(t);p.queueLoad=()=>{};p.refreshPreview=()=>{};
 p.mapTouchStart();p.moved(event());t.mock.timers.tick(5000);assert.equal(p.data.mapMoving,true);p.mapTouchEnd();assert.equal(p.data.mapMoving,false);assert.equal(p.data.previewCollapsed,false);
 p.moved(event());t.mock.timers.tick(1900);assert.equal(p.data._moving,false);assert.equal(p.data.mapMoving,false);assert.equal(p.data.previewCollapsed,false);
});
test('hide invalidates pending motion/overlay callbacks and repeated show/hide keeps filters operable',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});t.mock.method(api,'api',async()=>({clusters:[],total:0}));const {p,definition}=map(t);p.load=async()=>{};
 for(let i=0;i<20;i++){p.openFilter({currentTarget:{dataset:{field:'period'}}});assert.equal(p.data.filterOpen,true);p.moved(event());definition.pageLifetimes.hide.call(p);t.mock.timers.tick(5000);assert.equal(p.data.nativeActive,false);assert.equal(p.data.filterOpen,false);assert.equal(p.data.mapMoving,false);definition.pageLifetimes.show.call(p);await settle();assert.equal(p.data.nativeActive,true);p.openFilter({currentTarget:{dataset:{field:'origin'}}});assert.equal(p.data.filterOpen,true);p.closeFilter();}
});
test('located coordinates occupy the midpoint between search and lower overlays without resizing the map',t=>{
 const {p,offsets}=map(t);p.centerMap();const last=offsets.at(-1);const top=(p.data.compact?8:16)+p.data.toolbarHeight,bottom=p.data.dockHeight;assert.deepEqual(last,mapCenterOffset(390,p.data.fieldHeight,top,bottom));const count=offsets.length;p.centerMap();p.collapsePreview();assert.equal(offsets.length,count+1);assert.ok(offsets.at(-1)[1]>last[1]);assert.equal(p.data.nativeHeight,p.data.fieldHeight);
 const compact=map(t,320,350);compact.p.data.listOpen=true;compact.p.data.sheetCollapsed=true;compact.p.centerMap();assert.deepEqual(compact.offsets.at(-1),mapCenterOffset(320,compact.p.data.fieldHeight,8+compact.p.data.toolbarHeight,compact.p.data.collapsedSheetHeight));
 const unfolded=map(t,940,666);unfolded.p.centerMap();const wideOffset=unfolded.offsets.at(-1);assert.deepEqual(wideOffset,mapCenterOffset(940,unfolded.p.data.fieldHeight,16+unfolded.p.data.toolbarHeight,unfolded.p.data.dockHeight));unfolded.p.collapsePreview();assert.ok(unfolded.offsets.at(-1)[1]>wideOffset[1]);
});
test('phone restores the photo preview, observation list and trip entry',async t=>{
 const {p}=map(t);assert.equal(p.data.dockHeight,186);
 const template=readFileSync('miniprogram/travel/components/field-map/index.wxml','utf8');
 assert.match(template,/class="[^"]*preview-photo"/);assert.match(template,/bindtap="locatePreview"/);assert.match(template,/bindtap="planTrip"/);assert.ok(!template.includes('regional-records'));
 const requests=[];t.mock.method(api,'api',async (path,method,query)=>{requests.push(query);return {items:[],total:0,sort:'recent'};});
 p.data.previewCollapsed=true;p.data._query={species:'sparrow'};p.list();await settle();
 assert.equal(p.data.listOpen,true);assert.equal(p.data.sheetCollapsed,false);assert.equal(requests[0].sort,'recent');assert.equal(requests[0].species,'sparrow');
});
test('all cross-page map links preserve a fractional last zoom regardless of old caller scale hints',t=>{
 const {stored}=map(t);stored.set('bird-assistant.map-view.v1',{version:1,latitude:40,longitude:116.3,scale:15.25});global.wx.switchTab=()=>{};
 for(const scale of [11,14,17]){api.openMap({latitude:39.99,longitude:116.31},'bird','鸟种',1,{scale,precisionLabel:'作者所选位置'});const focus=api.takeMapFocus();assert.equal(focus.scale,15.25);assert.equal(focus.longitude,116.31);}
});
test('wide bird and observation details replace one slot and back restores the previous detail without touching map filters',t=>{
 const {p}=map(t,1108,820);p.data.scope=1;p.data.period=3;p.openDetail('species','bird-a');p.openDetail('record','map-a');assert.equal(p.data.detailStack.length,2);assert.equal(p.data.detailScreen,'record');p.backDetail();assert.equal(p.data.detailId,'bird-a');p.closeDetail();assert.equal(p.data.detailId,'');assert.equal(p.data.scope,1);assert.equal(p.data.period,3);
});
test('wide observation details display private photo paths, release stale previews and retry public photos',async context=>{
  let definition,finishPrivate;
  global.Component=value=>{definition=value;};
  const file=require.resolve('../.test-build/travel/components/map-inspector/index.js');
  delete require.cache[file];
  require(file);
  const panel={data:{...structuredClone(definition.data),screen:'record',recordId:'obs_private'},...definition.methods,
    setData(values){Object.assign(this.data,values);}};
  const image=api.community+'/publications/map_public/photo';
  context.mock.method(api,'api',async path=>path.endsWith('/obs_private')?{visibility:'private',media:true}:{visibility:'public',image});
  const release=context.mock.fn(),privatePreview={path:'wxfile://preview',release,inlinePreview:()=>'data:image/jpeg;base64,abcd'};
  const privateRead=context.mock.method(api,'privatePhoto',async()=>privatePreview);
  await panel.load();
  assert.equal(panel.data.photo,privatePreview.path);
  panel.photoFailed({detail:{src:panel.data.photo}});
  assert.equal(panel.data.photo,privatePreview.inlinePreview());
  privateRead.mock.mockImplementation(()=>new Promise(resolve=>{finishPrivate=resolve;}));
  const pending=panel.load();
  await settle();
  panel.data.recordId='map_public';
  await panel.load();
  finishPrivate(privatePreview);
  await pending;
  assert.equal(release.mock.callCount(),2);
  assert.equal(panel.data.photo,api.imageUrl(image));
  const publication=require('../.test-build/services/publication-photo.js');
  const publicRelease=context.mock.fn();
  const publicRead=context.mock.method(publication,'readPublishedPhoto',async()=>({path:'blob:public',release:publicRelease}));
  await panel.photoFailed({detail:{src:panel.data.photo}});
  assert.deepEqual(publicRead.mock.calls[0].arguments,[image]);
  assert.equal(panel.data.photo,'blob:public');
  definition.lifetimes.detached.call(panel);
  assert.equal(publicRelease.mock.callCount(),1);
});
function hubPage(){let definition;global.Page=v=>definition=v;const file=require.resolve('../.test-build/field/hub/index.js');delete require.cache[file];require(file);const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const[k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);p.data.draft={reference:'keep',species:'bird',point:{latitude:39.997513,longitude:116.329087,system:'GCJ-02'}};p.data.map=true;p.data.post=false;p._sighting='obs_keep';return p;}
test('an old service cannot silently publish a displaced public location and the draft remains editable',async t=>{
 const requests=[];t.mock.method(api,'api',async path=>{requests.push(path);return {postGallery:1};});const p=hubPage(),draft=p.data.draft;p.flag({currentTarget:{dataset:{field:'exactPin'}}});await p.prepare({currentTarget:{dataset:{}}});assert.match(p.data.error,/位置服务暂不可用/);assert.equal(p.data.preview,null);assert.equal(p.data.draft,draft);assert.equal(p.data.busy,false);assert.deepEqual(requests,[api.community+'/capabilities']);
});
test('a capable service receives explicit selected-location consent without rounding or changing the private point',async t=>{
 const requests=[];t.mock.method(api,'api',async(path,method,body)=>{requests.push({path,method,body});return path.endsWith('/capabilities')?{mapSelectedLocation:1}:{id:'preview',display:{map:{locationPrecision:'selected',displayLocation:{latitude:39.997513,longitude:116.329087}}}};});const p=hubPage(),point=structuredClone(p.data.draft.point);p.flag({currentTarget:{dataset:{field:'exactPin'}}});await p.prepare({currentTarget:{dataset:{}}});assert.equal(p.data.error,'');assert.equal(requests.at(-1).body.location_precision,'selected');assert.deepEqual(p.data.draft.point,point);assert.match(p.data.previewLines[0],/所选位置/);assert.equal(p.data.busy,false);
});
test('a picker cancellation or open failure releases the map action for another attempt',async t=>{
 const {p}=map(t);let requests=0,route;wx.navigateTo=o=>{requests++;route=o;};
 const first=p.place();await p.place();assert.equal(requests,1);
 route.events.cancel();await first;const second=p.place();assert.equal(requests,2);route.fail({errMsg:'failed'});await second;
 const third=p.place();assert.equal(requests,3);route.events.cancel();await third;
});
test('map operation always collapses a focused record list while retaining its row order',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {p}=map(t);p.queueLoad=()=>{};p.refreshPreview=()=>{};p.data.listOpen=true;p.data.recordFocusLocked=true;p.data.selected=[{id:'first'},{id:'focused'}];p.moved(event());assert.equal(p.data.sheetCollapsed,true);assert.equal(p.data.recordFocusLocked,true);p.moved(event('end'));assert.equal(p.data.sheetCollapsed,false);assert.deepEqual(p.data.selected.map(row=>row.id),['first','focused']);
});

test('Pura B 07:31: retain inert rows while refreshing, then replace atomically even for empty results',async t=>{
 const {p}=map(t),replies=[];
 t.mock.method(api,'api',()=>new Promise(resolve=>replies.push(resolve)));
 const first=p.showRecords(false);replies.shift()({items:[{id:'old',displayLocation:{latitude:40,longitude:116}}],total:1,nextCursor:'end'});await first;
 const height=p.data.sheetHeight;
 const second=p.showRecords(false),third=p.showRecords(false);
 assert.equal(p.data.previousRegion,true);assert.equal(p.data.selected[0].id,'old');assert.equal(p.data.sheetHeight,height);
 p.openDetail=()=>assert.fail('previous area is inert');
 const tap={currentTarget:{dataset:{id:'old'}}};
 p.go(tap);p.guide(tap);await p.focusRecord(tap);p.more();assert.equal(replies.length,2);assert.equal(p.data.recordFocusLocked,false);
 replies[0]({items:[{id:'late'}],total:1});await second;assert.equal(p.data.selected[0].id,'old');assert.equal(p.data.previousRegion,true);
 replies[1]({items:[],total:0,nextCursor:''});await third;
 assert.equal(p.data.previousRegion,false);assert.deepEqual(p.data.selected,[]);assert.equal(p.data.listTotal,0);
});

test('Pura B: never reuse a different marker, a failed refresh, or rows from another session',async t=>{
 const {p}=map(t);let owner=3;
 t.mock.method(api,'sessionRevision',()=>owner);
 const response=()=>({items:[{id:'one',visibility:'private'}],total:1,nextCursor:''});
 const mock=t.mock.method(api,'api',async()=>response());
 await p.showRecords(false);const marker=p.showRecords(false,true);assert.deepEqual(p.data.selected,[]);await marker;
 mock.mock.mockImplementationOnce(async()=>{throw Error('offline');});
 await p.showRecords(false);assert.deepEqual(p.data.selected,[]);assert.match(p.data.recordsError,/失败/);
 await p.showRecords(false);const old=p.showRecords(false);owner++;await old;
 assert.deepEqual(p.data.selected,[]);assert.equal(p.data.listOpen,false);assert.equal(p.data.recordsLoading,false);
});

test('bird report collapse keeps one grip and heading geometry with full button targets',()=>{
 const css=readFileSync('miniprogram/travel/components/field-map/index.wxss','utf8');
 assert.match(css,/\.summary-head>\.preview-grab\{[^}]*height:16px/);
 assert.match(css,/\.dock-heading\{[^}]*height:44px/);
 for(const name of ['summary-main','trip-entry'])assert.match(css,new RegExp('\\.'+name+'\\{[^}]*min-height:44px'));
 assert.doesNotMatch(css,/\.preview-collapsed\b[^{]*\.(?:summary-card|summary-head|preview-grab|dock-heading|summary-main|trip-entry)\b/);
 const wxml=readFileSync('miniprogram/travel/components/field-map/index.wxml','utf8');
 for(const [condition,height,full] of [['previewCollapsed','collapsedDockHeight','dockHeight'],['sheetCollapsed','collapsedSheetHeight','sheetHeight']]){
  const expr=condition+' ? '+height+' : '+full;
  assert.ok(wxml.includes('height:{{'+expr+'}}px'));
  assert.ok(wxml.split('\n').find(line=>line.includes('class="map-actions"')).includes(expr));
 }
 assert.ok(wxml.includes('height:{{sheetCollapsed ? collapsedHeaderHeight : sheetHeaderHeight}}px'));
});

test('collapsed records keep the hint out of the header and reserve scan-tab space below the count',()=>{
 for(const width of [280,320,344,390,428,680,1100])for(const height of [0,54,108,180,259,260,290,300,319,320,419,420,700]){
  const d=mapPanes(width,height);
  assert.equal(d.collapsedDockHeight,d.compact?d.dockHeight:72);
  assert.equal(d.collapsedHeaderHeight,d.sheetHeaderHeight-(d.compact?0:18));
  assert.ok(d.collapsedHeaderHeight>=0&&d.collapsedSheetHeight<=d.sheetHeight);
  assert.equal(d.collapsedSheetHeight-d.collapsedHeaderHeight,Math.min(24,d.sheetHeight-d.collapsedHeaderHeight));
  if(height>=180)assert.ok(d.collapsedSheetHeight-d.collapsedHeaderHeight>=22);
  assert.equal(d.nativeHeight,height);
 }
});

test('both collapsed surfaces center the map against the actual visible footprint',t=>{
 for(const [width,height] of [[344,778],[390,844],[744,966],[1100,730]]){
  const {p,offsets}=map(t,width,height),d=p.data,expect=bottom=>mapCenterOffset(width,d.fieldHeight,16+d.toolbarHeight,bottom);
  p.collapsePreview();assert.deepEqual(offsets.at(-1),expect(72));
  p.expandPreview();assert.deepEqual(offsets.at(-1),expect(186));
  d.listOpen=true;p.collapseList();assert.deepEqual(offsets.at(-1),expect(94));
  p.openListPanel();assert.deepEqual(offsets.at(-1),d.wide?mapCenterOffset(width,d.fieldHeight,16+d.toolbarHeight,0,d.drawerWidth+16):expect(d.sheetHeight));
  p.collapseList();assert.deepEqual(offsets.at(-1),expect(94));
 }
});

test('compact maps with only a button row reach the list in one gesture even after a pan',t=>{
 for(const gesture of ['tap','up']){
  const {p}=map(t,520,480);let opened=0;p.list=()=>{opened++;};
  assert.equal(p.data.compact,true);
  p.collapsePreview();
  if(gesture==='up'){
   p.previewDragStart(touch(100));p.previewDragMove(touch(48));p.previewDragEnd(touch(48));
  }
  p.togglePreview();
  assert.equal(opened,1);
 }
});

test('public map defaults to an area, keeps the private point and resets precise consent when toggled',async t=>{
 const p=hubPage(),original=structuredClone(p.data.draft.point),bodies=[];
 const map={displayLocation:{latitude:40,longitude:116.3},placeName:'约十公里范围'};
 t.mock.method(api,'api',async(path,method,body)=>{bodies.push(body);return {id:'preview',display:{map}};});
 await p.prepare({currentTarget:{dataset:{}}});assert.equal(bodies[0].location_precision,'approximate');
 assert.deepEqual(p.data.draft.point,original);assert.match(p.data.previewLines[0],/约略区域中心/);
 const toggle=field=>p.flag({currentTarget:{dataset:{field}}});
 toggle('exactPin');assert.equal(p.data.exactPin,true);assert.equal(p.data.preview,null);
 toggle('map');toggle('map');assert.equal(p.data.exactPin,false);
});
test('a mismatched public map preview cannot be submitted, even when anonymous',async t=>{
 const p=hubPage();let map,calls=0;
 t.mock.method(api,'api',async()=>{calls++;return {id:'preview',display:{map}};});
 for(map of [{locationPrecision:'selected',displayLocation:{latitude:40,longitude:116.3}},
  {placeName:'约十公里范围',displayLocation:{latitude:40.002,longitude:116.3}},
  {placeName:'private nesting site',displayLocation:{latitude:40,longitude:116.3}}]){
  await p.prepare({currentTarget:{dataset:{}}});assert.equal(p.data.preview,null);assert.match(p.data.error,/公开范围/);await p.submit();
 }
 assert.equal(calls,3);
});

test('changing the selected point revokes precise sharing and drops the earlier preview',async()=>{
 const p=hubPage();p.data.exactPin=true;p.data.preview={id:'previous'};
 global.wx.navigateTo=o=>o.events.point({latitude:39.95,longitude:116.32,name:'must not replace the private point fields'});
 await p.choosePoint();assert.equal(p.data.exactPin,false);assert.equal(p.data.preview,null);
 assert.deepEqual(p.data.draft.point,{latitude:39.95,longitude:116.32,system:'GCJ-02'});
});
