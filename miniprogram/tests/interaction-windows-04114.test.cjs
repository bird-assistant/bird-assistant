const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,host,build}=require('./helpers/received-books.cjs');
const {readFileSync}=require('node:fs');
const touch=(x,y,id='a')=>({touches:[{clientX:x,clientY:y}],changedTouches:[{clientX:x,clientY:y}],currentTarget:{dataset:{index:0,id}}});
function geometry(){
  environment();
  const w={windowWidth:390,windowHeight:844,screenHeight:844,screenWidth:390,statusBarHeight:47,screenTop:0,safeArea:{left:0,right:390,top:47,bottom:810}};
  wx.getWindowInfo=()=>({...w});
  wx.getMenuButtonBoundingClientRect=()=>({left:w.windowWidth-96,top:w.statusBarHeight+6,bottom:w.statusBarHeight+38});
  return w;
}
function camera(){
  const p=host('pages/identify');
  Object.assign(p.data,{view:'live',zoom:2,maxZoom:10,zoomOpen:false,clueCollapsed:true,zoomEnabled:true});
  Object.assign(p,{_visible:true,_clueToggled:true,measureCameraViewport(){},measureClues(){},clearTracks(){},updateZoomView(){}});
  return p;
}
for(const event of ['onResize','onHide'])test('camera discards interrupted drags and their taps on '+event,()=>{
  const w=geometry(),p=camera();let zooms=0;
  p.setZoom=()=>zooms++;
  p.zoomStart(touch(180,160));p.clueStart(touch(180,260));
  Object.assign(w,{windowWidth:844,windowHeight:390,screenWidth:844,screenHeight:390,statusBarHeight:0,safeArea:{left:47,right:797,top:0,bottom:369}});
  for(const k of ['closeContextPickers','cancelCaptureAnalysis','releaseCapture','stopAudio','stopVision','cancelAnalysis'])p[k]=()=>{};
  p[event]();p.zoomMove(touch(30,160));p.clueMove(touch(180,110));
  p.zoomEnd();p.clueEnd();p.toggleZoom();p.toggleClues();
  assert.equal(zooms,0);assert.equal(p.data.zoomOpen,false);assert.equal(p.data.clueCollapsed,true);
  if(event==='onResize')assert.equal(p.data.captureSplit,true);
  p._visible=true;p.zoomStart(touch(20,20));p.zoomEnd();p.toggleZoom();
  assert.equal(p.data.zoomOpen,true);
});
test('vertical zoom motion emits one patch per change, independent of touch frequency',()=>{
  geometry();const p=camera();let writes=0;
  p.setData=values=>{writes++;Object.assign(p.data,values);};
  p.zoomStart(touch(50,150));
  for(let y=120;y>0;y--)p.zoomMove(touch(50,y));
  assert.equal(writes,1);assert.equal(p.data.zoomOpen,true);
  for(let y=180;y<300;y++)p.zoomMove(touch(50,y));
  p.zoomEnd();p.toggleZoom();assert.equal(writes,2);assert.equal(p.data.zoomOpen,false);
});
test('short camera protects the shutter and fits both zoom rows when the help caption is absent',()=>{
  const {captureWorkspace}=build('services/capture-workspace');
  for(const height of [280,292,310,338,379]){
    const c=captureWorkspace(375,height,{tools:270,footer:108});
    assert.ok(c.captureToolsHeight>=100);assert.equal(c.captureFooterHeight,108);assert.ok(c.capturePanelHeight<=height-72);
  }
});
test('paused and error controls are reachable through the same measured scroll area',()=>{
  const text=readFileSync('miniprogram/pages/identify/index.wxml','utf8');
  assert.match(text,/capture-tools-scroll[^>]+scroll-into-view="[^"]*camera-recovery/);
  const start=text.indexOf('class="capture-tools-content"'),end=text.indexOf('</scroll-view><view class="capture-footer"');
  assert.ok(start>0&&end>start);assert.match(text.slice(start,end),/class="camera-cover\b[^"]*"[\s\S]*bindtap="resumeOrDemo"/);
});
test('an interrupted journal hold cannot open or remove the new card at the old coordinates',t=>{
  const w=geometry(),p=host('pages/journal');let opened=0,departed=0;
  t.mock.timers.enable({apis:['setTimeout','Date'],now:10000});
  Object.assign(p.data,{libraryRows:[{id:'a'},{id:'b'}],deckIndex:0,view:'home',shareOpen:false,busy:false,exporting:false});
  Object.assign(p,{_active:true,openDraft(){opened++;},projectDeck(){},scheduleDeckThumbnail(){},departPaper(){departed++;}});
  p.deckTouchStart(touch(100,200));t.mock.timers.tick(100);
  Object.assign(w,{windowWidth:327,windowHeight:327,screenWidth:327,screenHeight:327,statusBarHeight:21});
  p.onResize();t.mock.timers.tick(1200);p.deckTouchEnd();p.deckCard(touch(100,200));
  assert.ok(p.data.homeTiny);assert.equal(opened,0);assert.equal(departed,0);
  p.data.paperArmedId='a';p.deckTouchStart(touch(100,150));p.onResize();p.deckTouchEnd();p.deckCard(touch(100,150));
  assert.equal(p.data.paperArmedId,'');assert.equal(opened,0);assert.equal(departed,0);
  p.deckTouchStart(touch(100,150));p.deckTouchEnd();p.deckCard(touch(100,150));assert.equal(opened,1);
});
test('map toolbar tap, swipe, search and resize share the same collapsed geometry',()=>{
  const w=geometry(),p=host('travel/components/field-map',true);let opened=0;
  Object.assign(p,{centerMap(){},sizeRecords(){},closeSearch(){},openFinder(){opened++;}});
  for(const [width,height,base,expanded] of [[327,327,52,90],[375,470,60,104]]){
    Object.assign(w,{windowWidth:width,windowHeight:height,screenWidth:width,screenHeight:height,statusBarHeight:21,safeArea:{left:0,right:width,top:21,bottom:height}});
    p.resizeMap();assert.equal(p.data.toolbarHeight,base);
    p.toggleFilters();p.resizeMap();assert.equal(p.data.toolbarHeight,expanded);
    p.searchFocus();assert.equal(p.data.toolbarHeight,base);assert.equal(p.data.filtersExpanded,false);
    p.toolbarDragStart(touch(90,65));p.toolbarDragEnd(touch(90,130));assert.equal(p.data.toolbarHeight,expanded);
    p.toolbarDragStart(touch(90,150));p.toolbarDragEnd(touch(90,60));assert.equal(p.data.toolbarHeight,base);
    p.toolbarDragStart(touch(90,50));p.resizeMap();p.toolbarDragEnd(touch(90,160));assert.equal(p.data.toolbarHeight,base);
    p.findBirds();
  }
  assert.equal(opened,2);
  const markup=readFileSync('miniprogram/travel/components/field-map/index.wxml','utf8');
  assert.doesNotMatch(markup,/<button[^>]*wx:if="[^"]*!short[^"]*"[^>]*bindtap="findBirds"/);
});
function thread(screen){
  const p=host('field/social');
  Object.assign(p,{_visible:true,fitInboxRows(){},measureMessages(){},loadThreadIndex(){}});
  Object.assign(p.data,{screen,active:true,registered:true,composerLines:9,text:'保留这条草稿',replyTarget:{id:'original'}});
  p.resizeSocial();return p;
}
for(const screen of ['chat','group'])for(const order of ['overlay','resize-first','height-first','legacy-resize'])test(screen+' keyboard preserves draft and subtracts once, '+order,()=>{
  const w=geometry();if(order==='legacy-resize')delete w.screenTop;
  const p=thread(screen),expected=844-315-91;
  p.composerFocused({detail:{}});
  if(order==='resize-first'||order==='legacy-resize'){w.windowHeight=529;p.onResize();}
  p.composerKeyboard({detail:{height:315}});
  if(order==='height-first'){w.windowHeight=529;p.onResize();}
  assert.equal(p.data.personalHeight,expected);assert.equal(p.data.socialBottomInset,0);assert.equal(p.data.chatKeyboard,true);
  p.composerKeyboard({detail:{height:NaN}});assert.equal(p.data.personalHeight,expected);
  p.composerBlur();w.windowHeight=844;p.onResize();
  p.composerKeyboard({detail:{height:315}});
  assert.equal(p.data.personalHeight,753);assert.equal(p.data.socialBottomInset,34);assert.equal(p.data.chatKeyboard,false);
  assert.equal(p.data.text,'保留这条草稿');assert.equal(p.data.replyTarget.id,'original');
});
test('focus with a keyboard height, rotation and dismissal keep current bounds and ignore hidden callbacks',()=>{
  const w=geometry(),p=thread('chat');
  p.composerFocused({detail:{height:330}});assert.equal(p.data.personalHeight,423);
  Object.assign(w,{windowWidth:844,screenWidth:844,screenHeight:390,windowHeight:390,statusBarHeight:0,safeArea:{left:47,right:797,top:0,bottom:369}});
  p.onResize();p.composerKeyboard({detail:{height:186}});assert.equal(p.data.personalHeight,160);
  p.composerKeyboard({detail:{height:0}});assert.equal(p.data.personalHeight,346);assert.equal(p.data.socialBottomInset,21);
  p._visible=false;p.composerKeyboard({detail:{height:260}});assert.equal(p.data.personalHeight,346);
});

test('VK viewfinder resizes once per rotation and drops stale native events during a zoom drag',()=>{
  const w=geometry(),p=camera(),sizes=[];
  Object.assign(p.data,{vkActive:true,paused:false,cameraReady:true,cameraError:'',liveActive:true});
  p._vkCamera={resize:(width,height)=>sizes.push([width,height])};
  p.zoomStart(touch(100,150));
  Object.assign(w,{windowWidth:844,windowHeight:390,screenWidth:844,screenHeight:390,statusBarHeight:0,safeArea:{left:47,right:797,top:0,bottom:369}});
  p.onResize();
  assert.equal(p.data.captureSplit,true);
  assert.deepEqual(sizes,[[p.data.cameraPaneWidth,p.data.cameraPaneHeight]]);
  assert.ok(sizes[0][0]>0&&sizes[0][0]<844&&sizes[0][1]>0);
  assert.equal(p._zoomDrag,null);
  p.cameraReady({detail:{maxZoom:1}});
  p.cameraStopped();
  p.cameraError({detail:{errMsg:'stale camera stop'}});
  p.zoomEnd();p.toggleZoom();
  assert.equal(p.data.maxZoom,10);
  assert.equal(p.data.zoomOpen,false);
  assert.equal(p.data.paused,false);
  assert.equal(p.data.cameraError,'');
  assert.equal(p.data.liveActive,true);
  assert.equal(p.data.vkActive,true);
});
