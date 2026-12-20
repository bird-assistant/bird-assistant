const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,host,build,tap}=require('./helpers/received-books.cjs');
const {profiles}=require('../scripts/windows-04135.json');
function setup(profile='pura'){
  const env=environment(),p=profiles.find(v=>v.id===profile);
  wx.getWindowInfo=()=>({windowWidth:p.width,windowHeight:p.height,screenHeight:p.height,statusBarHeight:p.statusBarHeight,safeArea:{bottom:p.height-p.safeBottom}});
  wx.getMenuButtonBoundingClientRect=()=>({left:p.width-96,top:p.statusBarHeight+6,bottom:p.statusBarHeight+38});
  return env;
}
function open(profile,ratio='1:1',style='nature'){
  setup(profile);
  const p=host('journal/editor');p._active=true;p.scheduleSave=()=>{};
  p._catalog=[[2300,1724],[3456,5624],[3072,4096],[3149,2363]].map(([width,height],i)=>({
    id:'p'+i,src:'/user/photo-'+i+'.jpg',width,height,source:'album',label:'素材',date:i===3?'':'12 月 '+(14+i)+' 日',selected:true,persisted:true,sample:false
  }));
  p.setData({assets:p._catalog,view:'setup',ratio,style,title:'冬日来客',detailPages:false,flowHeight:710,journalWindowWidth:400,editorHeight:806,scale:.36,stageWidth:368});
  const doc=p.starterDocument();
  p.setData({doc,view:'editor',inspectorTab:'page'});p.resizeEditor();
  return p;
}
const touch=(x,y,id='')=>({touches:[{clientX:x,clientY:y}],currentTarget:{dataset:{id}}});
const end=(x,y)=>({touches:[],changedTouches:[{clientX:x,clientY:y}]});

test('Settings pushes its own route and returns once without resetting the profile or scrolling it',()=>{
  setup();const events=[];
  Object.assign(wx,{navigateTo:o=>events.push(o.url),navigateBack:()=>events.push('back'),pageScrollTo:()=>events.push('scroll')});
  const profile=host('pages/profile');profile.data.view='home';
  profile.menu(tap('id','settings'));
  assert.equal(profile.data.view,'home');
  const page=host('personal/settings');page.back();
  assert.deepEqual(events,['/personal/settings/index','back']);
});
test('backgrounding Settings invalidates pending storage results',async t=>{
  setup();let finish;
  t.mock.method(build('personal/services/file-storage-info'),'fileStorageInfo',()=>new Promise(r=>finish=r));
  const page=host('personal/settings');page._visible=true;
  const pending=page.inspectFileStorage();assert.equal(page.data.fileStorageBusy,true);
  page.onHide();finish({files:999,bytes:88});await pending;
  assert.equal(page.data.fileStorage,null);assert.equal(page.data.fileStorageBusy,false);
});
test('the actual wide/tall/tall/wide order has a balanced story and no invented fourth date',()=>{
  const p=open('pura','4:3','magazine'),elements=p.data.doc.elements,photos=elements.filter(e=>e.type==='photo');
  assert.equal(photos.length,4);
  const mid=e=>e.y+e.h/2;
  assert.ok(photos[0].x<photos[1].x&&photos[2].x<photos[3].x);
  assert.ok(Math.max(...photos.slice(0,2).map(mid))<Math.min(...photos.slice(2).map(mid)));
  const captions=elements.filter(e=>e.type==='text'&&e.photoId);
  assert.ok(captions.length>=3);assert.ok(captions.every(e=>e.text!=='04'));
  assert.equal(captions.find(e=>e.photoId===photos[3].id)?.text||'','');
  assert.equal(new Set(captions.map(e=>e.font)).size,1);
});
for(const profile of ['hw-nova','pura','ios-island','vivo','oppo','xiaomi']){
  test(profile+' keeps explicit magnification through selection, pan, Undo and Redo',()=>{
    const p=open(profile),id=p.data.doc.elements.find(e=>e.type==='photo').id;
    assert.equal(p.data.overview,true);
    p.dragStart(touch(114,156,id));p.dragEnd();
    assert.equal(p.data.selectedId,id);assert.equal(p.data.overview,true);
    p.background();assert.equal(p.data.overview,true);assert.equal(p.data.selectedId,'');
    p.toggleOverview();assert.equal(p.data.overview,false);
    const before=structuredClone(p.data.doc),x=p.data.focusX;
    p.panStart(touch(150,170));assert.ok(p._pan);p.panMove(touch(x>0?80:220,171));p.panEnd();
    assert.notEqual(p.data.focusX,x);assert.deepEqual(p.data.doc,before);
    p.dragStart(touch(114,156,id));p.dragMove(touch(136,164,id));p.dragEnd();
    assert.equal(p.data.selectedId,id);assert.equal(p.data.overview,false);
    assert.notDeepEqual(p.data.doc,before);p.undo();assert.equal(p.data.overview,false);
    p.redo();assert.equal(p.data.overview,false);
    p.toggleOverview();assert.equal(p.data.overview,true);
    p.setData({inspectorTab:'ink'});p.toggleOverview();assert.equal(p.data.overview,true);
  });
}
test('only a held upward release can finish sharing between move events',()=>{
  setup();const p=host('pages/journal'),departures=[];
  p.departPaper=(id,action)=>departures.push([id,action]);p._paperViewport=882;
  const arm=()=>{p._paperTouch={x:100,y:500,lastX:100,lastY:500,id:'swan',active:true,started:Date.now()-1100};p._paperLatest=null;};
  arm();p.deckTouchEnd(end(103,442));
  arm();p._paperLatest={action:'share'};p.deckTouchEnd(end(100,497));
  arm();p.deckTouchEnd(end(100,795));
  arm();p._paperTouch.active=false;p.projectDeck=()=>{};p.deckTouchEnd(end(103,442));
  assert.deepEqual(departures,[['swan','share']]);
});
test('covers survive a new read only for the matching revision, within file and byte budgets',()=>{
  const {f,files,store}=setup(),s=build('services/journal-shelf');
  const row={id:'swan',title:'page',ratio:'1:1',updatedAt:'2026',revision:'a',thumbnail:''};
  store.set(s.JOURNAL_SHELF_KEY,{version:1,rows:[row]});
  const source='/user/render.jpg',dir='/user/journal-previews/';
  files.set(source,Buffer.alloc(8192));
  f.readdirSync=()=>[...files.keys()].filter(path=>path.startsWith(dir)).map(path=>path.slice(dir.length));
  f.copyFileSync=(from,to)=>files.set(to,Buffer.from(files.get(from)));
  const put=revision=>s.rememberCover(row.id,revision,source,128,true);
  assert.equal(put('old'),'');
  const path=put('a');assert.match(path,/\/journal-previews\/cover-[\w-]+\.jpg$/);
  const cached=s.readJournalShelf()[0];assert.equal(cached.thumbnail,path);assert.equal(cached.overlay,true);
  assert.equal(cached.thumbnailRenderer,s.JOURNAL_PREVIEW_RENDERER);
  assert.deepEqual(files.get(path),files.get(source));
  for(let i=0;i<15;i++)files.set(dir+'cover-'+i+'.jpg',Buffer.alloc(32));
  assert.equal(put('a'),'');
  for(let i=0;i<8;i++)files.set(dir+'cover-'+i+'.jpg',Buffer.alloc(256*1024));
  files.delete(dir+'cover-14.jpg');assert.equal(put('a'),'');
  assert.equal(s.readJournalShelf()[0].thumbnail,path);assert.ok(files.has('/user/photo.jpg'));
});
test('horizontal reading uses original gallery indices, rejects vertical scroll and single pages',()=>{
  setup();const p=host('journal/shared');p._active=true;
  const pages=[{index:0,image:'one'},{index:3,image:'two'}];p.setData({pages,current:0,collecting:false,busy:false});
  const swipe=(x,y)=>{p.startSwipe(touch(150,150));p.endSwipe(end(x,y));};
  swipe(60,285);assert.equal(p.data.current,0);
  swipe(60,151);assert.equal(p.data.current,1);assert.equal(p._index,3);assert.equal(p.data.image,'two');
  swipe(235,157);assert.equal(p.data.current,0);
  p.data.pages=[pages[0]];swipe(60,151);assert.equal(p.data.current,0);
});
test('only two public cover lookups run and a hidden shelf rejects both late replies',async t=>{
  setup();const p=host('journal/collection'),api=build('services/community'),pending=[];
  t.mock.method(api,'api',path=>new Promise(resolve=>pending.push({resolve,path})));
  p._active=true;p._revision=api.sessionRevision();p._requested=new Set();p._covers=new Map();
  p.data.items=['a','b','c'].map(id=>({id,source:'publication',index:0}));
  p.data.items.unshift({id:'private',source:'message'});p._refs=p.data.items;
  p.fillCovers();assert.equal(pending.length,2);assert.ok(pending.every(r=>!r.path.includes('private')));
  p.onHide();for(const r of pending)r.resolve({id:r.path.split('/').pop(),visibility:'public',gallery:[{kind:'journal',image:r.path+'/photo'}]});
  await new Promise(resolve=>setImmediate(resolve));assert.equal(p._covers.size,0);assert.deepEqual(p.data.items,[]);
});
test('home shows a retry for a slow package and drops the timer after map readiness',t=>{
  setup();t.mock.timers.enable({apis:['setTimeout']});
  const page=host('pages/home');
  page.waitForMap();t.mock.timers.tick(9000);assert.equal(page.data.mapRetry,true);
  page.retryMap();assert.equal(page.data.mapMounted,true);assert.equal(page.data.mapRetry,false);
  page.mapDidMount();t.mock.timers.tick(18000);assert.equal(page.data.mapReady,true);assert.equal(page.data.mapRetry,false);
});
test('an asynchronously mounted map recovers a queued finder intent on its first ready',()=>{
  setup();let definition;global.Component=d=>definition=d;require('./helpers/received-books.cjs').fresh('travel/components/field-map/index');
  const events=[],map={...definition.methods,data:structuredClone(definition.data),setData(v,cb){Object.assign(this.data,v);cb?.();}};
  const finder=build('services/find-birds-navigation');wx.switchTab=()=>{};finder.openFindBirds({originLabel:'北京'});
  for(const key of ['startPreview','watchViewport','resizeMap','renderClusters','load','centerMap'])map[key]=()=>{};
  map.triggerEvent=key=>events.push(key);
  map.resumeFinder=()=>{const value=finder.takeFindBirdIntent();if(value)events.push(value.originLabel);};
  definition.lifetimes.ready.call(map);definition.pageLifetimes.show.call(map);
  assert.deepEqual(events,['mapready','北京']);assert.equal(finder.pendingFindBirds(),false);
});

test('late map mount behind another tab defers loading until home is shown',t=>{
  setup();let definition,loads=0;
  global.Component=d=>definition=d;require('./helpers/received-books.cjs').fresh('travel/components/field-map/index');
  const old=global.getCurrentPages;t.after(()=>{global.getCurrentPages=old;});
  global.getCurrentPages=()=>[{route:'pages/profile/index'}];
  const map={...definition.methods,data:structuredClone(definition.data),setData(v,cb){Object.assign(this.data,v);cb?.();}};
  for(const key of ['startPreview','watchViewport','resizeMap','renderClusters','resumeFinder','centerMap'])map[key]=()=>{};
  map.suspend=()=>map.data._visible=false;
  const ticks=[];wx.nextTick=f=>ticks.push(f);map.load=()=>loads++;
  definition.lifetimes.ready.call(map);assert.equal(loads,0);
  global.getCurrentPages=()=>[{route:'pages/home/index'}];
  definition.pageLifetimes.show.call(map);definition.pageLifetimes.hide.call(map);
  ticks.splice(0).forEach(f=>f());assert.equal(loads,0);
  definition.pageLifetimes.show.call(map);ticks.splice(0).forEach(f=>f());assert.equal(loads,1);
});
test('bounce and partial scroll events leave joystick coordinates in bounds',()=>{
  const p=open('ios-island');
  Object.assign(p.data,{overview:false,canvasWidth:490,stageWidth:340,stageHeight:280,shownHeight:490,focusX:65,focusY:32});
  p.onCanvasScroll({detail:{scrollTop:-8}});assert.equal(p.data.focusY,0);assert.equal(p.data.focusX,65);
  p.onCanvasScroll({detail:{scrollTop:234,scrollLeft:202}});assert.equal(p.data.focusY,210);assert.equal(p.data.focusX,150);
  p.onCanvasScroll({detail:{scrollTop:Infinity,scrollLeft:NaN}});assert.equal(p.data.focusY,210);assert.equal(p.data.focusX,150);
});
test('missing cutout metrics use local safe top without overriding an explicit zero or split screen',()=>{
  setup();const {windowHeader}=build('services/layout');
  const info={screenWidth:393,windowWidth:393,windowHeight:852,safeArea:{top:59,bottom:818}};
  assert.equal(windowHeader(info,null).headerHeight,103);
  assert.equal(windowHeader({...info,statusBarHeight:0},null).headerHeight,44);
  assert.equal(windowHeader({...info,screenTop:20},null).headerHeight,83);
  assert.equal(windowHeader({...info,screenWidth:820},null).headerHeight,68);
  assert.equal(windowHeader({...info,safeArea:{top:232,bottom:392}},null).headerHeight,68);
});
