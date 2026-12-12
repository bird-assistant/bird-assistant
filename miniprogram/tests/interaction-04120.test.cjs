const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build,environment,host,tap,fresh}=require('./helpers/received-books.cjs');
function component(route,props){
  let def;
  global.Component=value=>{def=value;};
  fresh(route+'/index');
  const page={...def.methods,data:{...structuredClone(def.data),...props},setData(v,done){Object.assign(this.data,v);done?.();}};
  return {page,def};
}
const point=(clientX,clientY)=>({touches:[{clientX,clientY}]});
test('pending and rejected attachments do not hit any public photo or interaction endpoint',async t=>{
  environment();
  const service=build('services/community'),calls=[];
  const gallery=[0,1].map(i=>({image:'/api/v1/community/publications/post_hidden/photos/'+i,kind:'photo',label:'照片'}));
  let status='pending';
  t.mock.method(service,'api',async path=>{
    calls.push(path);
    return {items:[{id:'post_hidden',status,channel:'post',body:'正文',image:gallery[0].image,gallery}]};
  });
  const p=host('pages/community');
  p._visible=true;p.data.feedTab='mine';
  for(status of ['pending','rejected']){
    await p.loadFeed();
    const row=p.data.remotePosts[0];
    assert.equal(row.restricted,true);assert.equal(row.heldImages,2);
    assert.equal(row.image,'');assert.deepEqual(row.gallery,[]);
    assert.ok(calls.every(path=>path.endsWith('/mine')));
  }
  status='approved';await p.loadFeed();
  assert.equal(p.data.remotePosts[0].gallery.length,2);
  assert.ok(p.data.remotePosts[0].gallery[1].image.endsWith('/photos/1'));
});
test('old account feed responses cannot replace the current screen',async t=>{
  environment();const service=build('services/community');
  let resolve;
  t.mock.method(service,'api',()=>new Promise(r=>{resolve=r;}));
  const p=host('pages/community');p._visible=true;p.data.feedTab='mine';
  const loading=p.loadFeed();service.setSession(true);
  resolve({items:[{id:'old',channel:'post',status:'pending'}]});await loading;
  assert.equal(p.data.remotePosts.length,0);assert.equal(p.data.feedLoading,false);
  service.setSession(false);
});
test('photo component rotates on both taps, fits a wide image, ignores stale size results and survives same-src updates',()=>{
  environment();
  const {page:p,def}=component('components/photo-card',{fileInfo:{iso:100},width:320,height:280,src:'a',pixelRatio:2});
  const queries=[];
  p.createSelectorQuery=()=>({select(){return this;},boundingClientRect(fn){queries.push(fn);return this;},exec(){}});
  const fit=()=>def.observers['height,width,pixelRatio'].call(p);
  def.observers.src.call(p);p.data.pixelRatio=2;fit();p.data.height=140;fit();
  queries[1]({width:320,height:140});queries[0]({width:320,height:280});
  assert.equal(p.data.fitStyle,'width:280px;height:140px');
  p.tapCard();def.observers.src.call(p);
  assert.equal(p.data.rotation,180);assert.equal(p.data.flipped,true);
  p.tapCard();assert.equal(p.data.rotation,360);assert.equal(p.data.flipped,false);
  p.touchStart(point(40,50));p.touchMove(point(40,20));p.tapCard();assert.equal(p.data.rotation,360);
  p.data.src='b';def.observers.src.call(p);assert.equal(p.data.rotation,0);assert.equal(p.data.fitStyle,'');
});
test('swiping the zoom presets closes the tray without selecting a lens and a horizontal gesture leaves it open',()=>{
  environment();const p=host('pages/identify');
  p.data.zoomOpen=true;const selected=[];p.setZoom=z=>selected.push(z);p.openZoomPanel=v=>{p.data.zoomOpen=v;};
  p.beginPresetSwipe(point(20,50));p.movePresetSwipe(point(23,94));p.endPresetSwipe();
  p.zoomPreset({currentTarget:{dataset:{zoom:5}}});assert.deepEqual(selected,[]);assert.equal(p.data.zoomOpen,false);
  p.data.zoomOpen=true;p.beginPresetSwipe(point(20,50));p.movePresetSwipe(point(95,60));p.endPresetSwipe();
  assert.equal(p.data.zoomOpen,true);
  p.beginPresetSwipe(point(30,60));p.endPresetSwipe();p.zoomPreset({currentTarget:{dataset:{zoom:2}}});
  assert.deepEqual(selected,[2]);assert.equal(p.data.zoomGlide,true);
  p.zoomStart(point(50,50));assert.equal(p.data.zoomGlide,false);
});
test('clue body respects scroll ownership, then dismisses at the top in either mode',()=>{
  environment();const p=host('pages/identify');p.measureClues=()=>{};
  for(const focus of ['visual','audio']){
    Object.assign(p.data,{focus,captureScrollable:true,clueCollapsed:false,expanded:true});
    const swipe=()=>{p.beginBodySwipe(point(50,50));p.clueMove(point(51,84));p.clueEnd();};
    p.toolsScrolled({detail:{scrollTop:38}});swipe();assert.equal(p.data.clueCollapsed,false);
    p.toolsScrolled({detail:{scrollTop:0}});swipe();assert.equal(p.data.clueCollapsed,true);
  }
});
test('browse ink is owned by the sheet and is retired when the page changes',()=>{
  const ctx=new Proxy({}, {get:()=>()=>{}});
  const canvas={getContext:()=>ctx,toDataURL:()=> 'data:image/png;base64,YQ=='};
  environment();Object.assign(wx,{nextTick:fn=>fn(),createSelectorQuery:()=>{const q={in:()=>q,select:()=>q,fields:()=>q,exec:fn=>fn([{node:canvas,width:300,height:400,left:25,top:40}])};return q;}});
  const {page:p,def}=component('journal/journal-ink',{width:900,height:1200,scale:1/3,active:false,owner:'a/1',strokes:[{id:'ink',tool:'marker',width:6,color:'#205534',points:[[3,4],[5,6]]}]});
  def.lifetimes.ready.call(p);assert.equal(p.data.paperOwner,'a/1');assert.match(p.data.paperInk,/^data:image\/png/);
  p.data.owner='a/2';p.data.strokes=[];Object.values(def.observers)[0].call(p);
  assert.equal(p.data.paperInk,'');assert.equal(p.data.paperOwner,'');def.lifetimes.detached.call(p);
});
test('a dismissed journal filter cannot close its replacement or fire after hide',async()=>{
  environment();const p=host('pages/journal');p._active=true;
  p.data.libraryToolsOpen=true;p.dismissLibraryTools();p.dismissLibraryTools();
  assert.equal(p.data.sheetLeaving,'filters');assert.equal(p.data.libraryToolsOpen,true);
  p.stopSheetExit();await new Promise(done=>setTimeout(done,210));
  assert.equal(p.data.sheetLeaving,'');assert.equal(p.data.libraryToolsOpen,true);
  p.dismissLibraryTools();await new Promise(done=>setTimeout(done,210));assert.equal(p.data.libraryToolsOpen,false);
});

