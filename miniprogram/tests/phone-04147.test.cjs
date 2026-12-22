const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build,environment,host}=require('./helpers/received-books.cjs');
const tap=dataset=>({currentTarget:{dataset}});
function map(){
  environment();
  const p=host('travel/components/field-map',true),calls=[];
  Object.assign(p.data,{nativeWidth:390,mapHeight:690,headerHeight:85,finderOpen:true,showBookmarks:false});
  wx.showToast=()=>{};
  wx.createMapContext=()=>({fromScreenLocation(o){calls.push(o);}});
  function gesture(type,x=190,y=300){
    const touch={clientX:x,clientY:y};
    p.finderPin({detail:{type,touches:type==='touchend'?[]:[touch],changedTouches:[touch]}});
  }
  return {p,calls,gesture,places:build('services/saved-places')};
}
test('a repositioned draft writes once and coexists with search results on both maps',async()=>{
  const {p,calls,gesture,places}=map();
  p.finderChange({detail:{markers:[{id:3,latitude:37,longitude:120}],circles:[]}});
  gesture('longpress');gesture('touchend');
  gesture('touchstart');gesture('touchmove',100,240);gesture('touchend',110,250);
  assert.deepEqual(places.readSavedPlaces(),[]);
  const saving=p.confirmPin();await p.confirmPin();
  assert.equal(calls.length,1);assert.deepEqual([calls[0].x,calls[0].y],[110,165]);
  calls[0].success({latitude:39,longitude:116});await saving;
  assert.equal(places.readSavedPlaces().length,1);
  assert.equal(p.data.showBookmarks,true);assert.equal(p.data.pin,null);
  assert.equal(p.data.finderMarkers.length,2);assert.equal(p.data.finderMarkers[0].id,3);
  assert.equal(p.data.markers.length,1);assert.equal(p.data.markers[0].id,p.data.finderMarkers[1].id);
});
test('cancel and late or invalid native callbacks cannot add a place',async()=>{
  const {p,calls,gesture,places}=map();
  gesture('longpress');gesture('touchcancel');assert.equal(p.data.pin,null);
  gesture('longpress');gesture('touchend');
  const pending=p.confirmPin();p.cancelPin();calls[0].success({latitude:39,longitude:116});await pending;
  gesture('longpress');gesture('touchend');
  const bad=p.confirmPin();calls[1].success({latitude:NaN,longitude:115});await bad;
  assert.ok(p.data.pin);assert.equal(p.data.pinSaving,false);assert.deepEqual(places.readSavedPlaces(),[]);
});
test('repeating a drop preserves a named place and its address',async()=>{
  const {p,calls,gesture,places}=map();
  const saved=places.savePlace({latitude:39,longitude:116,name:'荷塘',address:'荷塘东侧'});
  gesture('longpress');gesture('touchend');
  const pending=p.confirmPin();calls[0].success({latitude:39,longitude:116});await pending;
  assert.deepEqual(places.readSavedPlaces(),[saved]);
});
test('pin controls fit narrow, short, phone and split views',()=>{
  const {pinPosition}=build('travel/services/map-bookmarks');
  for(const [w,h] of [[112,112],[320,402],[390,690],[720,234],[1024,728]]){
    for(const x of [-80,60,w,w+50])for(const y of [-40,0,76,78,h,h+100]){
      const pos=pinPosition(x,y+80,w,h,80);
      assert.ok(pos.railX>=0&&pos.railX+104<=w&&pos.railY>=0&&pos.railY+46<=h);
      assert.ok(pos.x>0&&pos.x<w&&pos.y>0&&pos.y<h);
    }
  }
  assert.equal(pinPosition(NaN,0,320,400,72),null);
});
function social(){
  environment();const c=build('services/community');c.setSession(true);
  const p=host('field/social');p._visible=true;p._sessionSeen=c.sessionRevision();
  Object.assign(p.data,{account:{nickname:'湖',avatar:'owl',birdNumber:'Lake7',bio:'',dm:'friends',bookmarks:'private',discoverable:true},active:true,registered:true});
  return {p,c};
}
test('privacy indicators stretch independently, unsupported portrait-only save is explicit',async t=>{
  const {p,c}=social();const writes=t.mock.method(c,'api',async()=>{throw Error('unexpected request');});
  let notice='';wx.showToast=o=>notice=o.title;
  p.edit();p.choice(tap({field:'bookmarks',value:'public'}));p.choice(tap({field:'dm',value:'everyone'}));
  assert.match(p.data.bookmarkIndicator,/--edge-l:108ms/);assert.match(p.data.dmIndicator,/--edge-l:88ms/);
  p.edit();p.choosePortrait(tap({value:'bird-owlet',source:'quick'}));await p.save();
  assert.match(notice,/预览/);assert.equal(p.data.form.avatar,'owl');assert.equal(writes.mock.callCount(),0);
  p.choosePortrait(tap({value:'water',source:'quick'}));assert.equal(p.data.form.avatar,'water');
});
test('refresh replaces the portrait on earlier messages and clears a removed frame',async t=>{
  const {p,c}=social();let avatar='bird-owlet',frame='egret';
  t.mock.method(c,'api',async url=>url.includes('/members/')?{profile:{nickname:'湖',avatar,frame}}:{items:[]});
  p.measureMessages=p.refreshThumbnails=wx.setNavigationBarTitle=()=>{};
  Object.assign(p.data,{screen:'chat',id:'peer',self:'me',lines:[{id:'old',sender:'peer',created:'2026-01-01',body:'Hi'}]});
  await p.refresh();assert.equal(p.data.error,'');assert.equal(p.data.lines[0].frame,'egret');
  avatar='letter';frame='';await p.refresh();assert.equal(p.data.lines[0].avatar,'letter');assert.equal(p.data.lines[0].frame,'');
});
test('AI keyboard close restores the pre-input height and leaves adjacent sheets alone',()=>{
  environment();const p=host('journal/editor');
  p.data.sheetHeights={journal0:550,journal1:190};p.data.headerHeight=80;
  p.updateAiKeyboard(450,{windowHeight:800},true);p.data.sheetHeights.journal0=250;
  p.updateAiKeyboard(800,{windowHeight:800},false);
  assert.equal(p.data.aiKeyboardOpen,false);assert.deepEqual(p.data.sheetHeights,{journal0:550,journal1:190});
});
test('classic art and frame files ship at the reviewed dimensions',()=>{
  const fs=require('node:fs');
  for(const [folder,size,ids] of [['avatars',160,'owl finch leaf mountain water'],['frames',288,'egret finch kingfisher robin swallow whiteeye']]){
    const seen=new Set();
    for(const id of ids.split(' ')){
      const png=fs.readFileSync('miniprogram/assets/'+folder+'/'+id+'.png');
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[size,size]);
      seen.add(png.toString('base64'));
    }
    assert.equal(seen.size,ids.split(' ').length);
  }
});

test('the account editor rechecks support after an upgrade during a cached session',async t=>{
  const {c}=social(),identity=build('services/birder-identity');
  let enabled=false;
  t.mock.method(c,'api',async()=>({id:'me',profile:{nickname:'湖'},...(enabled?{avatarSet:'birds-v1'}:{})}));
  assert.equal((await identity.readIdentity(true)).avatarSet,undefined);
  enabled=true;
  assert.equal((await identity.readIdentity()).avatarSet,undefined);
  assert.equal((await identity.readIdentity(true)).avatarSet,'birds-v1');
});
test('on clients without native point conversion, confirmation uses the existing place picker',async()=>{
  const {p,gesture,places}=map();let opened=0;
  wx.createMapContext=()=>({});p.saveMapPlace=async()=>{opened++;};
  gesture('longpress');gesture('touchend');await p.confirmPin();
  assert.equal(opened,1);assert.equal(p.data.pin,null);assert.deepEqual(places.readSavedPlaces(),[]);
});
