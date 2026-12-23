const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {build,environment,host,tap}=require('./helpers/received-books.cjs');
const source=file=>fs.readFileSync('miniprogram/'+file,'utf8');
test('guide bookmark animates only a committed shelf change, filled state survives a reread',()=>{
 environment();const p=host('field/hub'),shelf=build('field/services/guide-shelf');
 Object.assign(p.data,{screen:'species',record:{id:'swan',name:'黑天鹅'}});
 try{
   p.bookmarkBird();assert.equal(p.data.guideBookmarked,true);assert.equal(p.data.reactionMotion.bookmark,'add');
   assert.deepEqual(shelf.readGuideShelf().saved.map(b=>b.id),['swan']);
   p.bookmarkBird();assert.equal(p.data.guideBookmarked,false);assert.equal(p.data.reactionMotion.bookmark,'release');
   p.stopReactionMotion();global.wx.setStorageSync=()=>{throw Error('storage');};p.bookmarkBird();
   assert.equal(p.data.guideBookmarked,false);assert.equal(p.data.reactionMotion.bookmark,'');assert.ok(p.data.guideLocalError);
 }finally{p.stopReactionMotion();}
 const html=source('field/hub/index.wxml');
 assert.ok(html.includes("collection{{guideBookmarked ? '-filled' : ''}}.png"));
 assert.ok(html.includes("guideBookmarked ? '已收藏' : '收藏'"));
});
test('nearest places expand independently, preserve map destinations and ignore stale toggles',()=>{
 environment();const p=host('travel/trip'),places=Array.from({length:26},(_,i)=>({id:String(i),displayLocation:{latitude:40,longitude:116+i/100}}));
 p.data.evidenceRows=[{id:'a',name:'鸳鸯',places},{id:'b',places:places.slice(0,3)}];
 for(const id of ['a','b','removed'])p.toggleNearbyBird(tap('id',id));
 assert.deepEqual(p.data.evidenceRows.map(b=>!!b.expanded),[true,false]);
 let go;p.openTripMap=(...args)=>go=args;p.watchMap({currentTarget:{dataset:{bird:'a',id:'25'}}});
 assert.deepEqual(go,[places[25].displayLocation,'a','鸳鸯',1]);
 p.toggleNearbyBird(tap('id','a'));assert.equal(p.data.evidenceRows[0].expanded,false);assert.deepEqual(p.data.evidenceRows[0].places,places);
 const html=source('travel/trip/index.wxml');assert.match(html,/placeIndex < 3 \|\| bird.expanded/);
 assert.doesNotMatch(html,/disabled="{{item.lines.length/);assert.match(html,/<view wx:if="{{item.lines.length <= 1}}" class="trip-section-heading"/);
});
test('two landscape prints on a 4:3 first preview use the page, preserve paper, caption links and explicit direction',()=>{
 environment();const m=build('services/journal-model'),w=build('journal/services/journal-writing');
 for(const style of ['nature','minimal','magazine'])for(const width of [4000,5333]){
  const d=m.makeJournal([1,2].map(i=>({id:'p'+i,src:'/user/'+i+'.jpg',selected:true,persisted:true,width,height:3000,label:'相遇'+i})),'湖边','4:3',style);
  assert.ok(m.composePage(d,{},true));const before=JSON.stringify(d),ids=d.elements.filter(e=>e.type==='photo').map(p=>p.id);
  const {context}=w.journalWritingBrief(d,{selectedId:'',purpose:'照片手帐',prompt:'像平时记笔记一样写。',destination:'overview',includeCaptions:true,includeTitle:true,placement:2,photoIds:ids,font:'serif'});
  const s={title:'水边的傍晚',body:'湖面泛起涟漪，水鸟在岸边停了一会儿。'.repeat(4),captions:ids.map(id=>({id,text:'水面微光'})),design:{style,variant:2,layout:'stack',lead:ids[0],paper:'ivory',tilt:2}};
  const preview=w.applyJournalWriting(d,context,s,true,true).document;
  const apply=w.applyJournalWriting(d,context,s,true).document;
  const boxes=page=>page.elements.filter(e=>e.type==='photo').map(({id,x,y,w,h})=>({id,x,y,w,h}));
  assert.deepEqual(boxes(preview),boxes(apply));assert.equal(apply.background,'#fcf5e7');
  for(const p of boxes(preview)){
    assert.ok(p.w>=260&&p.h>=145,JSON.stringify({p,style,width}));
    assert.ok(preview.elements.some(e=>e.photoId===p.id&&e.text==='水面微光'));
    assert.ok(p.x>=0&&p.y>=0&&p.x+p.w<=900.01&&p.y+p.h<=675.01);
  }
  const stack=boxes(w.applyJournalWriting(d,{...context,directions:{layout:'stack'}},s,true).document);
  assert.ok(stack[0].y+stack[0].h<=stack[1].y);assert.equal(JSON.stringify(d),before);
 }
});
const publicPath='/api/v1/community/publications/post_example/photos/1';
function fallback(statusCode=200,bytes=[255,216,1,2,255,217]){
 const calls=[],files=new Map();
 global.wx={env:{USER_DATA_PATH:'/user'},getExtConfigSync:()=>({}),
 downloadFile:o=>{calls.push(o.url);o.fail({errMsg:'downloadFile:fail network'});},
 request:o=>{calls.push(o.url);o.success({statusCode,data:new Uint8Array(bytes).buffer});},
 getFileSystemManager:()=>({accessSync(){},readdirSync:()=>[],writeFileSync:(path,data)=>files.set(path,data),unlinkSync:path=>files.delete(path)}),
 saveImageToPhotosAlbum:o=>{calls.push(o.filePath);assert.ok(files.has(o.filePath));o.success();}};
 return {calls,files};
}
test('public post download interruption uses the same public path exactly once, cleans up even on album denial',async()=>{
 const save=build('services/publication-photo').savePublishedPhoto;
 const {calls,files}=fallback();await save(publicPath);
 assert.equal(calls.length,3);assert.equal(calls[0],calls[1]);assert.ok(calls[1].endsWith(publicPath));assert.equal(files.size,0);
 const again=fallback();let n=0;wx.saveImageToPhotosAlbum=()=>{n++;return Promise.reject({errMsg:'auth deny'});};
 await assert.rejects(save(publicPath),/相册权限/);assert.equal(n,1);assert.equal(again.files.size,0);
});
test('no recovery after cancellation, withdrawal, bad HTTP status or incomplete fallback bytes',async()=>{
 const save=build('services/publication-photo').savePublishedPhoto;
 for(const status of [403,404,500,200]){
   const {calls,files}=fallback(status,[255,216,1]);await assert.rejects(save(publicPath));assert.equal(calls.length,2);assert.equal(files.size,0);
 }
 const {calls}=fallback();wx.downloadFile=o=>o.fail({errMsg:'downloadFile:fail cancel'});await assert.rejects(save(publicPath),/取消/);assert.equal(calls.length,0);
});
test('album and preset share fill geometry, badge poster paints only the original and text',async t=>{
 const studio=source('field/studio/index.wxml');
 assert.equal((studio.match(/class="preset-frame"><image class="preset-thumb" src="[^"]+" mode="aspectFill"/g)||[]).length,2);
 environment();const page=host('field/hub');
 Object.assign(page.data,{screen:'publish',id:'compose'});page.resizeChrome();assert.equal(page.data.hubTitle,'发布讨论');
 page.data.id='';page.resizeChrome();assert.equal(page.data.hubTitle,'发布观察');
 const canvas=build('services/canvas'),calls=[];
 const ctx={fillRect(){},fillText(){},drawImage(...args){calls.push(args);},measureText:()=>({width:60})};
 t.mock.method(canvas,'getCanvas',async()=>({getContext:()=>ctx}));
 t.mock.method(canvas,'loadCanvasImage',async()=>({width:400,height:500}));
 t.mock.method(canvas,'exportCanvas',async()=>'/user/card.png');
 const path=await build('field/services/badge-detail').badgeShareImage({},{earned:true,name:'收藏家',rule:'保留三条社区收藏。',earnedLabel:'已解锁',art:'badge.png'});
 assert.equal(path,'/user/card.png');assert.equal(calls.length,1);assert.equal(calls[0][3]/calls[0][4],.8);
});
test('map inspector ignores repeated save taps and stale completion after changing records',async t=>{
 environment();const p=host('travel/components/map-inspector',true);let calls=0,finish;
 const toasts=[];wx.showToast=o=>toasts.push(o.title);
 t.mock.method(build('services/publication-photo'),'savePublishedPhoto',()=>{calls++;return new Promise(resolve=>finish=resolve);});
 Object.assign(p.data,{photo:'preview',record:{image:publicPath,visibility:'public'}});
 const pending=p.savePhoto();await p.savePhoto();assert.equal(calls,1);p.data._seq++;finish();await pending;
 assert.equal(p.data.savingPhoto,false);assert.deepEqual(toasts,[]);
});
