const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build,environment,host,tap}=require('./helpers/received-books.cjs');
const lens=require('../miniprogram/pages/identify/lens.wxs');
function phone(width=365,height=814){
  const e=environment();
  wx.getWindowInfo=()=>({windowWidth:width,windowHeight:height,screenWidth:width,screenHeight:height,statusBarHeight:24,safeArea:{left:0,right:width,bottom:height-14}});
  return e;
}

test('the view layer tracks every pixel, coalesces camera steps and discards gestures on a resize',()=>{
  phone();const p=host('pages/identify'),state={},moves=[],zooms=[];
  const ruler={getDataset:()=>({shift:0,span:478,octave:144,zoom:1}),setStyle:({transform})=>moves.push(transform)};
  const owner={getState:()=>state,selectComponent:()=>ruler,callMethod:(method,payload)=>p[method](payload)};
  const touch=x=>({touches:[{clientX:210-x,clientY:170}]});
  Object.assign(p.data,{zoomEnabled:true,zoomOpen:true});
  p.zoomLimit=()=>10;p.setZoom=z=>zooms.push(z);p.measureClues=()=>{};
  lens.start(touch(0),owner);
  for(let x=1;x<=100;x++)lens.move(touch(x),owner);
  assert.equal(p.data.rulerDragging,true);
  assert.equal(new Set(moves).size,96);
  assert.equal(moves.at(-1),'translate3d(-100px,0,0)');
  assert.ok(zooms.length<=8);
  assert.equal(zooms.at(-1),1.6);
  lens.end({},owner);assert.equal(moves.at(-1),'');assert.equal(p._zoomDrag,null);assert.equal(p.data.rulerDragging,false);
  lens.start(touch(0),owner);lens.move(touch(50),owner);
  lens.reset(1,0,owner,ruler);const before=zooms.length;
  lens.move(touch(100),owner);assert.equal(zooms.length,before);assert.equal(moves.at(-1),'');
  lens.start(touch(0),owner);lens.move({touches:[{},{}]},owner);assert.equal(state.lens,null);assert.equal(p.data.rulerDragging,false);
  lens.start(touch(0),owner);lens.move(touch(3),owner);assert.equal(p.data.rulerDragging,false);
  lens.move(touch(15),owner);assert.equal(p.data.rulerDragging,true);
  lens.cancel({},owner);assert.equal(p.data.rulerDragging,false);
  lens.start(touch(0),owner);lens.move(touch(20),owner);
  const rev=p.data.railReset;p.resetZoomRequests();
  assert.equal(p.data.railReset,rev+1);assert.equal(p._zoomDrag,null);assert.equal(p.data.rulerDragging,false);
  lens.reset(rev+1,rev,owner,ruler);
  p.zoomStart(touch(0));p.zoomMove(touch(60));assert.equal(p.data.rulerDragging,false);p.zoomEnd();
});

test('compact note clamps legacy bottom coordinates on all tabs, including safe insets, keyboard and short windows',()=>{
  phone();
  const {placeNote}=build('services/floating-note');
  for(const [width,height,top,inset,keyboard] of [[320,568,70,0,0],[365,814,84,22,0],[844,390,40,21,0],[393,852,92,34,344]]){
    const v={width,height,top,compactBottom:66+inset,bottom:inset,keyboard};
    const at=placeNote(v,false,9999,9999);
    assert.equal(at.y+at.height,height-Math.max(keyboard,v.compactBottom));
    assert.equal(at.x+at.width,width);
    assert.equal(placeNote(v,false,-10,-10).y,top);
  }
});

test('guest bio is off by default and a change of attribution or channel clears consent',()=>{
  phone();const p=host('field/hub');
  const flag=name=>p.flag(tap('field',name));
  assert.equal(p.data.shareProfile,false);
  flag('anonymous');flag('shareProfile');assert.equal(p.data.shareProfile,true);
  flag('anonymous');assert.equal(p.data.shareProfile,false);
  flag('anonymous');flag('shareProfile');flag('post');assert.equal(p.data.shareProfile,false);
});

test('finder collapse closes transient menus but keeps the watch list and selection',()=>{
  phone();const p=host('travel/components/bird-finder',true);
  Object.assign(p.data,{filterOpen:true,originOpen:true,searchOpen:true,selected:'lake',birdIds:['one','two']});
  p.foldFinder();assert.ok(p.data.topFolded);
  assert.ok(!p.data.filterOpen&&!p.data.searchOpen&&!p.data.originOpen);
  p.foldResults();assert.ok(p.data.resultsFolded);
  p.foldFinder();p.foldResults();
  assert.equal(p.data.selected,'lake');assert.deepEqual(p.data.birdIds,['one','two']);
});

test('blank composition hint expires, and back from a successful submission can only consume that draft once',t=>{
  phone();const p=host('pages/community'),api=build('services/community');
  t.mock.timers.enable({apis:['setTimeout']});
  Object.assign(p.data,{view:'compose',body:'   ',draftId:'bird'});p._visible=true;
  p.publish();assert.match(p.data.composeHint,/帖子内容/);
  t.mock.timers.tick(2801);assert.equal(p.data.composeHint,'');
  api.markForumSubmission('bird');p.loadFeed=async()=>{};
  p.onShow();assert.equal(p.data.view,'feed');assert.equal(api.takeForumSubmission(),'');
  p.data.view='compose';api.markForumSubmission('other');p.onShow();assert.equal(p.data.view,'compose');
  p.onUnload();
});

test('swiping mixed media uses the active path and ignores stale programmatic changes and late size reads',()=>{
  phone();const p=host('pages/community'),pending=[];
  p._visible=true;p.data.view='compose';p.data.draftId='bird';wx.getImageInfo=opts=>pending.push(opts);
  const images=['tall','wide'].map(id=>({id,path:id+'.jpg',kind:'photo',label:id,manualCamera:{}}));
  Object.assign(p.data,{attachments:images,activeAttachment:'tall',image:'tall.jpg',composeMediaIndex:0});
  p.fitComposePhoto();const stale=pending.at(-1);
  p.composeMediaChange({detail:{source:'touch',current:1}});
  pending.at(-1).success({width:2560,height:1440});
  const wide=p.data.composeMediaHeight;assert.ok(wide>170&&wide<200);
  stale.success({width:600,height:1000});assert.equal(p.data.composeMediaHeight,wide);
  p.composeMediaChange({detail:{source:'',current:0}});assert.equal(p.data.activeAttachment,'wide');
  p.composeMediaChange({detail:{source:'touch',current:0}});
  p.composePhotoLoaded({currentTarget:{dataset:images[0]},detail:{width:600,height:1000}});
  assert.ok(p.data.composeMediaHeight>wide*2);p.onUnload();
});

test('extreme portraits stay within the workspace, panoramas retain a tap target, malformed geometry cannot override a valid frame',()=>{
  phone();const {composePhotoHeight:h}=build('services/post-media');
  assert.equal(h(320,9000,300,700),476);
  assert.equal(h(780,1000,500,346),198);
  assert.equal(h(320,1,600,700),44);
  assert.equal(h(320,600,0,700),null);
  assert.equal(h(320,900,1600,700),180);
});

test('moving through camera parameters does not cancel the flip or open a viewer and new photo starts on its front',()=>{
  phone();let component;global.Component=value=>component=value;
  const {fresh}=require('./helpers/received-books.cjs');fresh('components/photo-card/index');
  const card={...component.methods,data:{...component.data,fileInfo:{device:'test'}},setData(data){Object.assign(this.data,data)}};
  const update=component.observers['fileInfo,manualInfo'];
  update.call(card,card.data.fileInfo,null);card.tapCard();assert.equal(card.data.flipped,true);
  update.call(card,{...card.data.fileInfo},null);assert.equal(card.data.flipped,true);
  const at=clientY=>({touches:[{clientX:20,clientY}]});
  card.touchStart(at(15));card.touchMove(at(32));card.tapCard();assert.equal(card.data.flipped,true);
  card.touchStart(at(32));card.tapCard();assert.equal(card.data.flipped,false);
  card.flip();component.observers.src.call(card);assert.equal(card.data.flipped,false);
  update.call(card,null,null);assert.equal(card.data.canFlip,false);
});

test('a missing optional label endpoint does not retry on each pan, explicit retry restores fresh results',async t=>{
  phone();const {fresh}=require('./helpers/received-books.cjs'),api=build('services/community');
  const service=fresh('travel/services/place-label');let calls=0;
  t.mock.method(api,'api',async()=>{
    calls++;
    if(calls===1)throw Object.assign(Error('unavailable'),{statusCode:404});
    return {available:false,version:1};
  });
  const at=i=>({latitude:40+i/100,longitude:116});
  for(let i=0;i<50;i++)await service.lookupPlaceLabel(at(i));
  assert.equal(calls,1);
  await service.lookupPlaceLabel(at(5),true);await service.lookupPlaceLabel(at(6));
  assert.equal(calls,3);
});

test('group avatar crop reserves the measured header after split-screen resize and keeps the image centred',()=>{
  phone(365,814);
  const p=host('field/avatar-crop',true);
  Object.assign(p.data,{headerInset:82,iw:1200,ih:900,ready:true});
  p.resize();
  const full=p.data.side;
  phone(375,460);p.resize();
  assert.ok(p.data.side<full);
  assert.ok(p.data.side+82+14+220<=460);
  assert.equal(Math.abs(p.data.x)+Math.abs(p.data.y),0);
  assert.ok(p.data.displayW>=p.data.side&&p.data.displayH>=p.data.side);
  phone(844,390);p.data.headerInset=44;p.resize();
  assert.equal(p.data.wide,true);
  assert.ok(p.data.side+44+14+120<=390);
});
