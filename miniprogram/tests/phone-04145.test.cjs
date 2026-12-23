const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {build,environment,host}=require('./helpers/received-books.cjs');
function setup(){
  environment();
  const win={windowWidth:404,windowHeight:890,screenHeight:890,screenTop:0,statusBarHeight:36};
  wx.nextTick=f=>f();wx.getWindowInfo=()=>win;
  wx.getMenuButtonBoundingClientRect=()=>({left:296,top:42,bottom:74});
  return win;
}
const field=(key,height=0)=>({currentTarget:{dataset:{key,field:key}},detail:{height}});
test('legacy frame fitting keeps the wire layout clean and previews only in the editor',async t=>{
  setup();
  const p=host('field/studio'),c=build('services/community'),m=build('services/profile-showcase');
  const choose=value=>p.choose({currentTarget:{dataset:{field:'frame',value}}});
  p.update(m.freshLayout(),false);
  for(const frame of m.profileFrames){
    choose(frame.id);
    assert.equal(p.data.frameSample,frame.id);
    assert.equal(p.data.dirty,false);
    assert.ok(!('frame' in p.data.layout));
  }
  choose('../unsafe');assert.equal(p.data.frameSample,'finch');
  choose('');assert.equal(p.data.frameSample,'');
  choose('egret');
  p.choose({currentTarget:{dataset:{field:'theme',value:'lake'}}});
  assert.equal(p.data.frameSample,'egret');assert.equal(p.data.dirty,true);
  p.togglePreview();assert.ok(!('frame' in p.data.display.layout));
  let sent;
  t.mock.method(c,'api',async(_,method,data)=>{sent={method,data};return {};});
  wx.navigateBack=()=>{};wx.showToast=()=>{};
  p._owner='owner';p._revision=c.sessionRevision();await p.save();
  assert.equal(sent.method,'PUT');assert.equal(sent.data.theme,'lake');assert.ok(!('frame' in sent.data));
  p.update(m.freshLayout(),false);assert.equal(p.data.frameSample,'');
  p.update({...m.freshLayout(),frame:'robin'},false);assert.equal(p.data.framesEnabled,true);
  choose('');assert.equal(p.data.layout.frame,'');assert.ok(p.data.dirty);
});
test('profile home and the account hub both expose the existing studio route',()=>{
  setup();
  const home=fs.readFileSync('miniprogram/pages/profile/index.wxml','utf8');
  const hub=fs.readFileSync('miniprogram/field/social/index.wxml','utf8');
  assert.match(home,/bird-growth-links"><button[^>]*bindtap="openStudio"[^>]*>布置主页/);
  assert.match(hub,/account-shortcuts"><button[^>]*bindtap="openStudio"[^>]*>布置主页/);
  assert.equal((hub.match(/aria-pressed="{{form\.(dm|bookmarks) /g)||[]).length,3);
  const style=fs.readFileSync('miniprogram/field/social/index.wxss','utf8');
  assert.match(style,/\.privacy-options>button\.picked\{[^}]*border-radius:12px/);
});
test('AI overlay scrollport extends under the keyboard, with the top below the capsule',()=>{
  const win=setup(),p=host('journal/editor');
  p.data.headerHeight=80;p.data.ai=true;p._active=true;
  for(const height of [300,568,740,890,1024])for(const keyboard of [0,140,210,290]){
    const visible=height-keyboard;
    for(const clipped of [0,Math.floor(keyboard/2),keyboard]){
      p.updateAiKeyboard(visible,{...win,windowHeight:height-clipped},keyboard>0);
      assert.equal(p.data.aiViewport,Math.max(0,visible-80));
      assert.equal(p.data.aiKeyboardInset,keyboard-clipped);
    }
  }
  const tpl=fs.readFileSync('miniprogram/journal/editor/index.wxml','utf8');
  assert.match(tpl,/bottom:0;[^"]*--ime:/);assert.match(tpl,/class="ai-scroll-tail"/);
  assert.doesNotMatch(tpl,/bottom:{{aiKeyboardInset}}/);
});
test('missing AI close event recovers, a late blur cannot hide a newer field',t=>{
  const win=setup(),p=host('journal/editor'),delays=[];
  t.mock.method(global,'setTimeout',fn=>delays.push(fn));
  p._active=true;p.data.ai=true;
  p._editorKeyboardListener=({height})=>p.updateAiKeyboard(890-height,win,height>0);
  p.focusAiField(field('writing-title',330));
  p.blurAiField(field('writing-title'));
  p.focusAiField(field('writing-prompt',330));delays.shift()();
  p.blurAiField(field('writing-title'));
  p.aiFieldKeyboard(field('writing-title',0));
  assert.equal(p.data.aiFocused,'writing-prompt');assert.equal(p.data.aiKeyboardInset,330);
  p.blurAiField(field('writing-prompt'));delays.shift()();
  assert.equal(p.data.aiKeyboardInset,0);assert.equal(p.data.aiKeyboardOpen,false);
});
for(const [path,method,key] of [['field/media-studio','keyboardChanged','body'],['encounter/review','keyboard','note'],['journal/discussion','keyboardChanged','body']]){
  test(path+' tracks title, body, stale keyboard and blur without a second height event',t=>{
    const delays=[];t.mock.method(global,'setTimeout',fn=>delays.push(fn));
    const win=setup(),p=host(path);p._active=true;
    p.focusForm(field('title',330));assert.equal(p.data.focusTarget,'field-title');
    assert.equal(p.data.overlap,330);
    p.focusForm(field(key));p.blurForm(field('title'));p[method](field('title',0));
    assert.equal(p.data.focusTarget,'field-'+key);
    for(const clip of [140,330,0]){
      win.windowHeight=890-clip;p.onResize();
      assert.equal(p.data.height??p.data.bodyHeight,480);
      assert.equal(p.data.overlap,330-clip);
    }
    p.blurForm(field(key));p.focusForm(field('title'));delays.shift()();
    assert.equal(p.data.focusTarget,'field-title');assert.equal(p.data.overlap,330);
    p.blurForm(field('title'));delays.shift()();assert.equal(p.data.keyboard,0);
    assert.equal(p.data.height??p.data.bodyHeight,810);
    p[method](field(key,330));assert.equal(p.data.overlap,0);
    p._active=false;p.focusForm(field('title',330));assert.equal(p.data.keyboard,0);
  });
}
