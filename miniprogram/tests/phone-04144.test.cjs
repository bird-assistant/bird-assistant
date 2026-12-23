const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {build,environment,host}=require('./helpers/received-books.cjs');
function setup(){
  const e=environment();wx.nextTick=f=>f();
  wx.getWindowInfo=()=>({windowWidth:404,windowHeight:890,screenHeight:890,statusBarHeight:36});
  wx.getMenuButtonBoundingClientRect=()=>({top:42,bottom:74,left:297});
  return e;
}
function map(){
  setup();
  const p=host('travel/components/field-map',true);
  p.data._ready=true;p.data._visible=true;p.queueLoad=()=>{};
  return p;
}
test('alternating fractional bearings after returning from a bird page never write camera bindings or toggle the dock',()=>{
  const p=map(),changes=[];
  const write=p.setData;p.setData=(v,done)=>{changes.push(v);write.call(p,v,done);};
  const src=fs.readFileSync('miniprogram/travel/components/field-map/index.wxml','utf8');
  assert.equal(src.match(/rotate="{{initialBearing}}" skew="{{initialTilt}}"/g).length,2);
  for(let i=0;i<120;i++){
    const causedBy=i%2?'update':undefined;
    p.moved({detail:{type:'begin',causedBy}});
    p.moved({detail:{type:'end',causedBy,rotate:i%2?-4.2:-4.3,skew:2.3,scale:12}});
  }
  assert.equal(changes.length,0);assert.equal(p.data.rotate,355.8);
  assert.equal(p.data.initialBearing,0);assert.equal(p.data._moving,false);
  p.mapTouchStart();p.moved({detail:{type:'begin',causedBy:'drag'}});
  assert.equal(p.data.mapMoving,true);
  p.moved({detail:{type:'end',causedBy:'update'}});
  assert.equal(p.data.mapMoving,true);p.mapTouchEnd();assert.equal(p.data.mapMoving,false);
});
test('single finder selection fits the measured gap, does not reset zoom and rejects out-of-order panel measurements',()=>{
  const p=map(),offsets=[],queries=[];
  wx.createMapContext=()=>({setCenterOffset:o=>offsets.push(o.offset)});
  p.data.finderOpen=true;p.data.scale=14.3;
  p.selectComponent=()=>({createSelectorQuery:()=>({select(){return this;},boundingClientRect(){return this;},exec(f){queries.push(f);}})});
  const rows=[{top:80,bottom:780,height:700,width:404,left:0,right:404},{bottom:145,right:199},{top:418,left:8}];
  const focus=latitude=>p.finderFocus({detail:{latitude,longitude:116}});
  focus(39);focus(40);queries[1](rows);queries[0](rows);
  assert.equal(p.data.latitude,40);assert.equal(p.data.scale,14.3);
  assert.equal(offsets.length,1);assert.ok(Math.abs(offsets[0][1]*700+80-281.5)<1);
  focus(41);queries[2](rows);assert.equal(offsets.length,1);
  p.finderClose();assert.equal(offsets.length,2);
});
test('profile frames use a finite set of local assets, keep legacy payloads unchanged and clear explicitly',()=>{
  setup();const studio=host('field/studio'),profile=build('services/profile-showcase');
  const choose=value=>studio.choose({currentTarget:{dataset:{field:'frame',value}}});
  studio.update(profile.present().layout,false);choose('egret');
  assert.ok(!Object.hasOwn(studio.data.layout,'frame'));
  assert.equal(profile.present({layout:{frame:'../../x'}}).layout.frame,undefined);
  studio.update(profile.present({layout:{frame:''}}).layout,false);
  assert.equal(studio.data.frames.length,6);
  for(const bird of studio.data.frames){
    choose(bird.id);assert.equal(studio.data.display.layout.frame,bird.id);
    const png=fs.readFileSync('miniprogram/assets/frames/'+bird.id+'.png');
    assert.equal(png.readUInt32BE(16),png.readUInt32BE(20));assert.ok(png.readUInt32BE(16)>=92);
  }
  choose('http://example.org');assert.equal(studio.data.layout.frame,'finch');
  choose('');assert.equal(studio.data.layout.frame,'');assert.equal(studio.data.dirty,true);
  studio.togglePreview();assert.equal(studio.data.studioAnchor,'studio-start');
});
test('audio width and corner handles stay square, including at the edge of the paper',()=>{
  const {resizeOrnament}=build('services/journal-resize');
  const clip={type:'audio',w:100,h:80,x:10,y:431},page={width:720,height:540};
  for(const key of ['w','h'])for(const value of [66,93,210,84]){
    resizeOrnament(clip,key,value,page);assert.equal(clip.w,clip.h);assert.equal(clip.w,Math.min(value,109));
  }
});
test('AI prompt keyboard uses the same available height with an overlay and with an already-resized Android window',()=>{
  setup();const p=host('journal/editor'),{EditorViewport}=build('services/editor-viewport');
  p._active=true;p.data.ai=true;p.data.aiFocused='writing-prompt';
  for(const height of [568,699,890,1024])for(const kb of [240,330]){
    const win={windowHeight:height,screenHeight:height,statusBarHeight:24};
    const viewport=new EditorViewport();viewport.focus(win);
    for(const resized of [false,true]){
      const now={...win,windowHeight:height-(resized?kb:0)};
      p.updateAiKeyboard(viewport.keyboardChanged(kb,now),now,true);
      assert.equal(p.data.aiKeyboardInset,resized?0:kb);
      assert.equal(p.data.aiAvailable,height-kb-32);
      assert.equal(p.data.aiScroll,'writing-prompt');
    }
    p.updateAiKeyboard(height,win,false);assert.equal(p.data.aiKeyboardInset,0);
  }
});
test('layout-only switches between three composition requests without changing captions or making a model call',()=>{
  setup();const p=host('journal/editor'),layouts=[];
  p._aiContext={photoIds:['a','b','c']};
  p.setData({aiCreation:true,aiPagePreview:{},aiSuggestion:{body:'雨后的湖面',design:{variant:1},captions:[{id:'b',text:'湖边'}]}});
  p.previewDesign=()=>layouts.push(p.data.aiSuggestion.design.layout);
  for(let i=0;i<3;i++)p.redoLayout();
  assert.deepEqual(layouts,['stack','side','columns']);
  assert.deepEqual(p.data.aiSuggestion.captions,[{id:'b',text:'湖边'}]);
});
test('a short phone fits the selected point during the finder fold, before native bounds catch up',()=>{
  const p=map(),offsets=[];
  wx.createMapContext=()=>({setCenterOffset:o=>offsets.push(o.offset)});
  p.data.finderOpen=true;
  const rows=[{top:68,bottom:502,height:434,width:320,left:0,right:320},{top:76,bottom:306,right:308},{top:319,left:0}];
  p.selectComponent=()=>({data:{topFolded:true},createSelectorQuery:()=>({select(){return this;},boundingClientRect(){return this;},exec(f){f(rows);}})});
  p.finderFocus({detail:{latitude:40,longitude:116}});
  assert.equal(offsets.length,1);assert.ok(Math.abs(offsets[0][1]*434+68-221.5)<1);
  rows[1].bottom=124;
  p.finderFocus({detail:{latitude:39,longitude:116}});
  assert.equal(offsets.length,1);assert.equal(p.data.latitude,39);
});
