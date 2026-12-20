const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,build,host,tap}=require('./helpers/received-books.cjs');
function setup(){environment();Object.assign(wx,{pageScrollTo(){},nextTick:f=>f(),getWindowInfo:()=>({windowWidth:365,windowHeight:814,screenHeight:814,statusBarHeight:26}),getMenuButtonBoundingClientRect:()=>({top:33,bottom:65,left:265})});}
test('map update or unknown resize preserves a focused keyboard, a drag dismisses it once',t=>{
 setup();t.mock.timers.enable({apis:['setTimeout']});const p=host('travel/components/field-map',true);p.data._visible=p.data._ready=true;
 let hides=0;wx.hideKeyboard=()=>hides++;p.pollMotion=()=>{};p.searchFocus();
 for(const cause of ['update',undefined])p.moved({detail:{type:'begin',causedBy:cause}});
 assert.equal(hides,0);assert.equal(p.data.searchActive,true);assert.equal(p.data._moving,false);
 p.moved({detail:{type:'begin',causedBy:'drag'}});assert.equal(p.data.searchActive,false);assert.equal(hides,1);
 p.closeSearch();assert.equal(hides,1);
});
test('row and preview use a single camera update and preserve the fractional zoom, GPS recovers neighborhood scale',async t=>{
 setup();t.mock.timers.enable({apis:['setTimeout']});const p=host('travel/components/field-map',true);
 p.data._visible=p.data._ready=true;p.startMapRipple=()=>{};p.watchViewport=()=>{};p.queueLoad=()=>{};p.closeList=()=>{};
 const row={id:'test',placeName:'示意区域',visibility:'public',displayLocation:{latitude:31,longitude:119}};
 let moves=0;wx.createMapContext=()=>({getScale:o=>o.success({scale:15.625}),moveToLocation(){moves++;}});
 p.data.mapPreview=row;p.data.selected=[row];await p.locatePreview();await p.focusRecord(tap('id','test'));
 assert.equal(moves,0);assert.equal(p.data.scale,15.625);assert.equal(p.data.recordAnchor,'map-record-0');assert.match(p.data.focusLabel,/非精确/);
 wx.getLocation=o=>o.success({latitude:31,longitude:119,accuracy:20});const scales=[];p.focusMap=f=>scales.push(f.scale);
 for(const scale of [6,17.25]){wx.setStorageSync('bird-assistant.map-view.v1',{version:1,latitude:31,longitude:119,scale});await p.position();}
 assert.deepEqual(scales,[15,17.25]);
});
test('sort failures and repeated taps never relabel old rows',async t=>{
 setup();const p=host('field/hub'),old=[{id:'recent'}];p._closed=false;Object.assign(p.data,{placePoint:{latitude:31,longitude:119},places:old,placeSort:'recent'});
 let reject,calls=0;t.mock.method(build('services/community'),'api',()=>{calls++;return new Promise((res,rej)=>reject=rej);});
 const request=p.sortPlaces(tap('sort','distance'));p.sortPlaces(tap('sort','distance'));assert.equal(calls,1);assert.equal(p.data.placeSort,'recent');
 reject(Error('offline'));await request;assert.equal(p.data.placeSort,'recent');assert.equal(p.data.places,old);assert.ok(p.data.placesError);assert.equal(p.data.placeLoading,false);
});
const asset=(i,w,h)=>({id:String(i),src:'/user/photo'+i+'.jpg',label:'片段 '+i,notes:'',selected:true,sample:false,source:'album',width:w,height:h});
test('two portraits in the landscape picture story retain their vertical field and captions',()=>{
 setup();const model=build('services/journal-model');
 for(const pair of [[asset(1,900,1600),asset(2,990,1300)],[asset(1,900,1600),asset(2,1200,900)]]){
  const doc=model.makeJournal(pair,'湖边','4:3','magazine'),photos=doc.elements.filter(e=>e.type==='photo');
  for(const p of photos){assert.ok(Math.abs(p.iw/p.ih-p.w/p.h)<.001);const caption=doc.elements.find(e=>e.photoId===p.id);assert.ok(caption.y+caption.h<=doc.height);}
  assert.ok(photos[0].x+photos[0].w<photos[1].x);
 }
});
test('unknown photo sizes must be resolved before creation, late callbacks cannot replace a new selection',async()=>{
 setup();const p=host('journal/editor'),a=asset(1);p._catalog=[a];Object.assign(p.data,{view:'picker',chosen:1});
 let read;wx.getImageInfo=o=>{read=o;};p.projectSetup=()=>{};
 let check=p.next();assert.equal(p.data.view,'picker');read.fail({errMsg:'not found'});await check;
 assert.equal(p.data.view,'picker');assert.equal(p.data.chosen,1);assert.ok(p.data.error);
 check=p.next();a.selected=false;p.data.chosen=0;read.success({width:900,height:1600});await check;assert.equal(p.data.view,'picker');
 a.selected=true;p.data.chosen=1;check=p.next();read.success({width:900,height:1600});await check;
 assert.equal(p.data.view,'setup');assert.equal(p.data.assets[0].height,1600);
});
test('unavailable assets stay in the observation catalogue and cannot enter a book',()=>{
 setup();const p=host('journal/editor');p._catalog=[asset(1,600,400)];Object.assign(p.data,{source:'album',view:'picker',chosen:1});
 p.assetFailed(tap('id','1'));assert.equal(p.data.chosen,0);assert.equal(p._catalog[0].unavailable,true);
 p.chooseAsset(tap('id','1'));assert.equal(p._catalog[0].unavailable,false);assert.equal(p.data.chosen,0);
});
test('new text starts empty in unused space, even when the old fixed position was covered',()=>{
 const model=build('services/journal-model'),d=model.makeJournal([],'湖边');
 d.elements.push(model.element('photo',{x:30,y:340,w:800,h:460}));
 const e=build('journal/services/insert-text').blankText(d);
 assert.equal(e.text,'');assert.equal(e.title,'');assert.ok(e.y>800&&e.y+80<=d.height);
});

test('partial eraser splits a long line once, preserving style, untouched strokes and original arrays',()=>{
 const {erasePart}=build('journal/services/erase-part'),{validJournalInk}=build('services/journal-ink');
 const ink=[{id:'a',tool:'marker',width:6,color:'#223435',softness:.4,points:[[10,50],[240,50]]},{id:'b',tool:'pen',width:1,color:'#122345',points:[[0,99]]}];
 const before=structuredClone(ink),pieces=erasePart(ink,[120,20],[120,80],12);
 assert.equal(pieces.length,3);assert.equal(pieces[2],ink[1]);assert.equal(pieces[0].tool,'marker');assert.equal(pieces[1].softness,.4);
 assert.ok(pieces[0].points.at(-1)[0]<110);assert.ok(pieces[1].points[0][0]>130);assert.ok(validJournalInk(pieces,250,100));assert.deepEqual(ink,before);
 assert.equal(erasePart(ink,[70,5],[180,5],8),ink);
 assert.equal(erasePart(Array.from({length:64},(_,i)=>({...ink[0],id:String(i)})),[120,50],[120,50],8),null);
});
test('two album batches get different generated captions without overwriting a handmade label',async t=>{
 setup();const p=host('journal/editor');p.data.view='picker';p._catalog=[{...asset(1,100,101),label:'我的题注'}];p.data.chosen=1;
 t.mock.method(build('services/media-import'),'acceptPickedMedia',async values=>values);
 t.mock.method(build('services/journal-metadata'),'readJournalPhotoMetadata',async()=>({extracted:{},manual:{},state:'missing'}));
 wx.chooseImage=o=>o.success({tempFilePaths:['second.jpg']});p.importPhotos();await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(p._catalog.map(a=>a.label),['我的题注','片段 2']);
});
