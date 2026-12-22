const {test}=require('node:test'),assert=require('node:assert/strict');
const {build,environment,host,journal}=require('./helpers/received-books.cjs');
const {markerBox,markerFrame,paintMarkerCount}=build('travel/services/marker-count');
const {MapIconCache,MARKER_SHEET}=build('travel/services/map-icons');
const api=build('services/community'),handoff=build('services/journal-forward');
const nav=build('services/navigation'),storage=build('services/journal-output-storage');
const online=build('journal/services/online-books'),{checksum}=build('services/protected-local-data');
const token=url=>decodeURIComponent(url.split('&page=')[1]);
test('fixed glyph paths fit every one-to-four-digit count and the capped count in all three frames',()=>{
  const {clusterMarker}=build('travel/services/map-presentation');
  let box;
  function point(x,y){
    if(!(x>=box.x-.001&&x<=box.x+box.width+.001&&y>=box.y-.001&&y<=box.y+box.height+.001&&Math.hypot(x-48,y-48)<41.5))assert.fail(JSON.stringify({x,y,box}));
  }
  const context={beginPath(){},moveTo:point,lineTo:point,quadraticCurveTo(x,y,a,b){point(x,y);point(a,b);},fill(){}};
  for(const frame of ['white-eye','egret','swift'])for(let i=1;i<=10001;i++){
    const n=i===10001?Number.MAX_SAFE_INTEGER:i;
    box=markerBox(n,frame);assert.equal(box.text,n>9999?'9999+':String(n));paintMarkerCount(context,box);
  }
  for(const count of [10,1000,9999,10000,500000]){
    const m=clusterMarker({latitude:0,longitude:0,count},0);
    assert.equal(m.callout.content,count+' 条');assert.equal(m.width,40);assert.equal(m.height,40);
  }
  assert.equal(markerFrame(8,'public-watch'),'swift');assert.equal(markerFrame(8,'private-watch-dark'),'white-eye');
  assert.equal(markerFrame(2,'public-finder-dark'),'egret');assert.equal(markerFrame(8,'public-swan'),'egret');
});
test('a local frame is decoded once and a decoding failure still paints vector digits',async t=>{
  const canvas=build('services/canvas');let loads=0,draws=0,fills=0;
  const ctx={clearRect(){},beginPath(){},arc(){},moveTo(){},lineTo(){},quadraticCurveTo(){},fill(){fills++},stroke(){},drawImage(){draws++}};
  const c={getContext:()=>ctx,createImage(){}};
  t.mock.method(canvas,'loadCanvasImage',async(_,path)=>{assert.equal(path,MARKER_SHEET);if(++loads===2)throw Error('missing');return {width:432,height:144};});
  t.mock.method(canvas,'exportCanvas',async(_,purpose)=>{assert.equal(purpose,'marker');return 'marker-'+fills;});
  for(let i=0;i<2;i++){
    const cache=new MapIconCache(async()=>c,()=>{});await cache.prepare([7,7,98]);await cache.prepare([7,10000],'private-dark');
    assert.ok(cache.get(10000,'private-dark'));cache.close();
  }
  assert.equal(loads,2);assert.equal(draws,4);assert.equal(fills,16);
});
function setup(){
  const e=environment();api.setSession(true);
  wx.getWindowInfo=()=>({windowWidth:360,windowHeight:780,screenHeight:780,statusBarHeight:24,safeArea:{bottom:760}});
  wx.getMenuButtonBoundingClientRect=()=>({left:260,top:30,bottom:62});wx.setNavigationBarTitle=()=>{};wx.nextTick=f=>f();
  return e;
}
test('the journal page handle is single use, expires, and never exposes an image URI in the route',t=>{
  const e=setup();t.mock.timers.enable({apis:['setTimeout','Date']});let route;
  t.mock.method(nav,'navigate',o=>{route=o;});
  const path='/user/canvas-142.png';
  function start(){
    e.files.set(path,Buffer.from('png'));handoff.forwardJournalPage({path:storage.retainJournalOutput(path),title:'private',revision:api.sessionRevision()});
    assert.doesNotMatch(route.url,/private|canvas|png/);return token(route.url);
  }
  let id=start();assert.equal(handoff.takeJournalPage(id).path,path);assert.equal(handoff.takeJournalPage(id),null);
  storage.discardJournalOutput(path);id=start();api.setSession(false);assert.equal(handoff.takeJournalPage(id),null);assert.ok(!e.files.has(path));
  api.setSession(true);id=start();route.fail();assert.ok(!e.files.has(path));id=start();t.mock.timers.tick(61000);
  assert.equal(handoff.takeJournalPage(id),null);assert.ok(!e.files.has(path));
});
for(const kind of ['chat','group'])test('confirmed page to '+kind+' uses the selected PNG, only once per retry and never as a post',async t=>{
  const e=setup(),d=journal(),p=host('field/social'),path='/user/canvas-forward.png';
  let url,upload=0;const posts=[];
  t.mock.method(nav,'navigate',o=>{url=o.url;});
  t.mock.method(api,'uploadPhoto',async file=>{assert.equal(file,path);upload++;return {id:'image'};});
  t.mock.method(api,'api',async (path,method,body)=>{posts.push({path,method,body});if(posts.length===1)throw Error('retry');});
  t.mock.method(build('services/journal-model'),'readJournals',()=>[d]);
  t.mock.method(build('services/journal-bitmap'),'journalBitmap',async(_,selector,page)=>{
    assert.equal(selector,'#journal-export');assert.equal(page.pages,undefined);assert.ok(page.elements.some(row=>row.text==='第二页的文字'));assert.ok(!page.elements.some(row=>row.photoMetadata?.extracted?.location));
    e.files.set(path,Buffer.from('png'));return storage.retainJournalOutput(path);
  });
  const source=host(kind==='group'?'journal/editor':'pages/journal');
  source._active=true;source._shareBefore=build('services/journal-model').journalFingerprint(d);
  source.setData({shareOpen:true,sharePageIndex:1,shareId:d.id});
  if(kind==='group')await source.shareJournalImage(d.id,3);else await build('journal/services/shelf-share').shareImage(source,d.id,3);
  assert.ok(url,source.data.shareError);p.onLoad({screen:'forward',page:token(url)});p._visible=true;
  p.setData({accepted:[{id:'peer',nickname:'friend'}],groups:[{id:'peer',name:'group'}]});
  p.chooseForward({currentTarget:{dataset:{kind,id:'peer'}}});assert.equal(upload,0);assert.equal(posts.length,0);
  await Promise.all([p.sendForward(),p.sendForward()]);assert.equal(posts.length,1);await p.sendForward();
  assert.equal(upload,1);assert.equal(posts.length,2);assert.deepEqual(posts[0],posts[1]);
  assert.equal(posts[0].path,api.community+(kind==='chat'?'/messages/peer':'/groups/peer/messages'));
  assert.equal(posts[0].body.card.kind,'journal');assert.match(posts[0].body.card.title,/第 2 页/);
  assert.equal(p.data.forwardTarget,null);p.releasePageForward();assert.ok(!e.files.has(path));
});
test('closing the recipient picker or changing account during upload cannot post a page',async t=>{
  setup();const p=host('field/social');p._visible=true;p._pageRequest=true;
  p.setData({accepted:[{id:'peer'}],forwardPage:{path:'png',title:'one',revision:api.sessionRevision()},forwardTarget:{kind:'chat',id:'peer'}});
  let sent=0,uploaded=0;t.mock.method(api,'api',async()=>{sent++;});
  t.mock.method(api,'uploadPhoto',async()=>{uploaded++;api.setSession(false);return {id:'image'};});
  await p.sendForward();assert.equal(uploaded,1);assert.equal(sent,0);assert.equal(p._pageMedia,'');
});
const id='book_'+'b'.repeat(32);
for(const scenario of ['normal','cancel','corrupt','revoked'])test('three concurrent book reads, ordered writes and cleanup / '+scenario,async t=>{
  const e=setup();wx.base64ToArrayBuffer=v=>Uint8Array.from(Buffer.from(v,'base64')).buffer;
  const size=online.ONLINE_CHUNK,raw=Buffer.concat(Array.from({length:7},(_,i)=>Buffer.alloc(i===6?256:size,i+1)));
  let pending=0,peak=0,reads=0,active=true;const progress=[],finished=[];
  t.mock.method(api,'api',async path=>{
    if(path.endsWith('/'+id)){
      reads++;
      if(scenario==='revoked'&&reads===2)throw Error('revoked');
      return {id,title:'测试',state:'ready',bytes:raw.length,checksum:checksum(raw),allowExport:false,owned:false,reader:'bird_'+'c'.repeat(32),ownerName:'鸟友',created:'2026-12-01',pages:1,clips:0,chunkBytes:size,chunks:7,nextChunk:7,collected:false,available:true,sha256:'a'.repeat(64)};
    }
    const i=Number(path.split('/').pop()),part=raw.subarray(i*size,(i+1)*size);peak=Math.max(peak,++pending);
    await new Promise(resolve=>setTimeout(resolve,i===0?18:1));pending--;finished.push(i);
    if(scenario==='cancel'&&i===1)active=false;
    return {position:i,bytes:part.length,checksum:scenario==='corrupt'&&i===2?0:checksum(part),data:part.toString('base64')};
  });
  const promise=online.downloadOnlineBook(id,{current:()=>active,progress:p=>progress.push(p)});
  if(scenario==='normal'){
    const f=await promise;assert.deepEqual(e.files.get(f.path),raw);assert.equal(reads,2);assert.equal(progress.at(-1),100);
    assert.deepEqual(progress,progress.slice().sort((a,b)=>a-b));f.release();
  }else await assert.rejects(promise,scenario==='corrupt'?/校验/:scenario==='cancel'?/暂停/:/revoked/);
  assert.equal(peak,3);assert.notEqual(finished[0],0);assert.ok(![...e.files.keys()].some(k=>k.includes('/fetch-')));
});
test('layout-only revision preserves chosen photo and print order, and leaves text alone',()=>{
  setup();const p=host('journal/editor'),prints=['c','a','b'].map(id=>({id,rotation:2,size:97}));p.previewDesign=()=>{};
  p._aiContext={photoIds:['a','b','c']};p.setData({aiCreation:true,aiPagePreview:{},aiRevision:'第二张作为主图，上下排，不要旋转',aiSuggestion:{body:'原文',design:{variant:1,lead:'c',prints}}});
  p.redoLayout();assert.deepEqual(p._aiContext.directions,{lead:'b',layout:'stack',tilt:0});
  assert.deepEqual(p.data.aiSuggestion.design.prints,prints);assert.equal(p.data.aiSuggestion.body,'原文');
  p.setData({aiRevision:''});p.redoLayout();assert.equal(p._aiContext.directions.lead,'b');
});
