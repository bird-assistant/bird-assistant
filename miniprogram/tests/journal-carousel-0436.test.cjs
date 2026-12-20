const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const model=require('../.test-build/services/journal-model.js');
const shelf=require('../.test-build/services/journal-shelf.js');
const {journalDeckLayout}=require('../.test-build/services/journal-workspace.js');
const {paperSharePose}=require('../.test-build/services/paper-gesture.js');
const {journalCoverDocument}=require('../.test-build/services/journal-cover.js');
function fixture(t){
 t.mock.timers.enable({apis:['setTimeout','Date']});const stored=new Map(),patches=[];
 global.wx={canIUse:()=>false,nextTick:f=>f(),getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24,pixelRatio:2}),getMenuButtonBoundingClientRect:()=>({left:290,top:30,bottom:62}),getStorageSync:k=>structuredClone(stored.get(k)||''),setStorageSync:(k,v)=>stored.set(k,structuredClone(v)),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};
 let def;global.Page=d=>def=d;const path=require.resolve('../.test-build/journal/editor/index.js');delete require.cache[path];require(path);
 const p={data:structuredClone(def.data),setData(v,done){patches.push(structuredClone(v));Object.assign(this.data,v);done?.();},getTabBar:()=>({setData(){}})};
 for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 registerPage(p);p._active=true;
 const documents=['3:4','1:1','4:3','3:4'].map((ratio,i)=>({...model.makeJournal([],'Journal '+i,ratio),id:'j'+i,paper:'plain'}));
 const rows=documents.map(doc=>({id:doc.id,title:doc.title,ratio:doc.ratio,updatedAt:doc.updatedAt,revision:doc.id,thumbnail:'cached-'+doc.id+'.png',thumbnailHeight:1440,thumbnailRenderer:shelf.JOURNAL_PREVIEW_RENDERER}));
 for(const doc of documents)stored.set('bird-assistant.journal.preview.v1.'+doc.id,doc);
 stored.set(shelf.JOURNAL_SHELF_KEY,{version:1,rows});p._documents=structuredClone(rows);p.data.libraryRows=structuredClone(rows);p.data.deckIndex=1;p.data.deckThumbnails=Object.fromEntries(rows.map(row=>[row.id,row.thumbnail]));p.projectDeck();
 return {p,stored,documents,rows,patches};
}
test('mixed authored ratios produce identical carousel frame, pitch and perspective in every measured window',()=>{
 for(const width of [216,280,327,390,720,940,1108,1800])for(const height of [24,64,180,360,760]){
  const expected=journalDeckLayout(width,height,'3:4');for(const ratio of ['1:1','4:3','bad'])assert.deepEqual(journalDeckLayout(width,height,ratio),expected);
  if(expected.deckPreviewHeight)assert.ok(Math.abs(expected.deckPaperWidth/expected.deckPreviewHeight-.75)<.003);
 }
});
test('covers preserve the authored ratio in a disposable copy instead of clipping titles, distorting photos or changing the original',()=>{
 for(const ratio of ['3:4','1:1','4:3']){
  const source=model.makeJournal([{id:'photo',src:'original.jpg',label:'Keep',selected:true,sample:true}],'Full cover title',ratio),before=JSON.stringify(source),cover=journalCoverDocument(source);
  assert.equal(cover.width/cover.height,source.width/source.height);assert.equal(cover.ratio,ratio);assert.deepEqual(cover.elements,source.elements);assert.equal(JSON.stringify(source),before);assert.notEqual(cover,source);
  assert.equal(cover.elements.find(e=>e.type==='photo').src,'original.jpg');assert.ok(cover.elements.find(e=>e.type==='text').x>=0);
 }
});
test('square and landscape sharing uses the actual authored page rather than the uniform gallery cover cache',t=>{
 const {p,documents}=fixture(t);
 for(const source of documents.filter(doc=>doc.ratio!=='3:4')){
  p.data.doc=source;p.shareJournal({currentTarget:{dataset:{id:source.id}}});assert.equal(p.data.shareBitmap,'');assert.equal(p.data.shareRatio,source.ratio);
  assert.ok(Math.abs(p.data.sharePreview.width/p.data.sharePreview.height-source.width/source.height)<.001);p.closeShare();
 }
});
test('a mixed-ratio swipe settles the index, slots and transforms in one bridge update',t=>{
 const {p,patches,documents}=fixture(t);const before=structuredClone(documents),frame=journalDeckLayout(390,400);p.setData(frame);patches.length=0;
 p.slideDeck(1);t.mock.timers.tick(220);const settled=patches.filter(patch=>patch.deckIndex===2);
 assert.equal(settled.length,1);assert.equal(settled[0].deckSettling,false);assert.equal(settled[0].deckOffset,0);assert.equal(settled[0].deckSlots[2].slot,0);
 assert.equal(p.data.deckPaperWidth,frame.deckPaperWidth);assert.equal(p.data.deckPreviewHeight,frame.deckPreviewHeight);assert.deepEqual(documents,before);
});
test('each pending neighbor retains its saved path and static placeholder until its matching bitmap loads',t=>{
 const {p}=fixture(t);assert.deepEqual(p.data.deckPreviews,{});assert.equal(p.data.deckSlots.length,4);
 p.thumbnailLoaded({currentTarget:{dataset:{id:'j1',path:'stale.png'}}});assert.deepEqual(p.data.deckPreviews,{});assert.equal(p.data.deckReady.j1,undefined);
 p.thumbnailLoaded({currentTarget:{dataset:{id:'j1',path:'cached-j1.png'}}});assert.equal(p.data.deckReady.j1,'cached-j1.png');assert.equal(p.data.deckPreviews.j1,undefined);assert.equal(p.data.deckThumbnails.j0,'cached-j0.png');assert.equal(p.data.deckThumbnails.j2,'cached-j2.png');
 p.thumbnailFailed({currentTarget:{dataset:{id:'j1',path:'stale.png'}}});assert.equal(p.data.deckThumbnails.j1,'cached-j1.png');
});
test('a returning mounted neighbor retains the same verified bitmap without a blank placeholder',t=>{
 const {p}=fixture(t);p.thumbnailLoaded({currentTarget:{dataset:{id:'j0',path:'cached-j0.png'}}});p.projectDeck(3,true);assert.equal(p.data.deckSlots.length,3);p.projectDeck(1,true);
 assert.equal(p.data.deckReady.j0,'cached-j0.png');assert.deepEqual(p.data.deckPreviews,{});assert.equal(p.data.deckSlots.length,4);
});
test('returning from another journal view waits for fresh image-load events even when the same rows return',t=>{
 const {p}=fixture(t);p.thumbnailLoaded({currentTarget:{dataset:{id:'j1',path:'cached-j1.png'}}});assert.ok(p.data.deckReady.j1);
 p.data.view='editor';p.back();assert.equal(p.data.view,'home');assert.equal(p.data.deckReady.j1,undefined);assert.deepEqual(p.data.deckPreviews,{});
 p.data.view='editor';p.thumbnailLoaded({currentTarget:{dataset:{id:'j1',path:'cached-j1.png'}}});assert.equal(p.data.deckReady.j1,undefined);
});
test('an unreadable current preview cannot stop a good neighbor from rendering at rest',async t=>{
 const {p,stored}=fixture(t);stored.delete('bird-assistant.journal.preview.v1.j1');p.data.deckThumbnails={};p._documents.forEach(row=>row.thumbnail='');
 const ctx={scale(){},fillRect(){},save(){},restore(){},translate(){},rotate(){},fillText(){},drawImage(){}},canvas={getContext:()=>ctx,createImage(){return {width:240,height:240,set src(v){this.onload();}};}};
 global.wx.env={USER_DATA_PATH:'wxfile://user'};global.wx.canvasToTempFilePath=o=>o.success({tempFilePath:'wxfile://temporary'});
 global.wx.getFileSystemManager=()=>({accessSync(){},copyFile:o=>o.success({}),unlink(){}});
 global.wx.createSelectorQuery=()=>({in(){return this;},select(){return this;},fields(){return this;},exec(fn){fn([{node:canvas}]);}});
 await p.prepareDeckThumbnail();assert.equal(p.data.previewErrors.j1,true);assert.equal(p._thumbBusy,false);
 t.mock.timers.tick(240);for(let i=0;i<30;i++)await Promise.resolve();
 assert.ok(p.data.deckThumbnails.j0,'next preview completes without another touch');assert.equal(p._thumbBusy,false);
});
test('delayed frame measurements cannot replace a newer resize or reset a settling drag',t=>{
 const {p}=fixture(t),callbacks=[];global.wx.createSelectorQuery=()=>({select(){return this;},boundingClientRect(fn){callbacks.push(fn);return this;},exec(){}});
 p.fitDeck();p.fitDeck();callbacks[1]({width:720,height:460});const expected=p.data.deckPaperWidth;callbacks[0]({width:320,height:100});assert.equal(p.data.deckPaperWidth,expected);
 p.fitDeck();p.moveDeck(-80,true);callbacks[2]({width:390,height:230});assert.equal(p.data.deckOffset,-80);assert.equal(p.data.deckSettling,true);
});
test('cancelling a held operation resumes idle preview work after the return animation',t=>{
 const {p}=fixture(t);p.data.deckThumbnails.j1='';clearTimeout(p._thumbTimer);let resumed=0;p.prepareDeckThumbnail=()=>{resumed++;};
 p.data.paperVisualId='j1';p.data.paperPhase='armed';p.returnPaper();t.mock.timers.tick(339);assert.equal(resumed,0);
 t.mock.timers.tick(1);assert.equal(p.data.paperPhase,'');t.mock.timers.tick(240);assert.equal(resumed,1);
});
test('upward drag has a hard stop inside the fog for short, ordinary and unfolded covers',()=>{
 for(const width of [90,260,440,600])for(const height of [120,350,600,800])for(const fogHeight of [24,48,100,180]){
  const top=100,bottom=top+fogHeight,origin=bottom+height*.6+40;
  const last=paperSharePose(1,origin,width,height,top,bottom);assert.ok(last.scale<=.32);assert.ok(last.top>=top-1e-8);assert.ok(last.bottom<=bottom+1e-8);assert.equal(last.fog,1);
  assert.deepEqual(paperSharePose(20,origin,width,height,top,bottom),last);
  const depart=paperSharePose(1,origin,width,height,top,bottom,true);assert.ok(depart.scale<=.080001);assert.ok(depart.top>=top-1e-8&&depart.bottom<=bottom+1e-8);assert.match(depart.style,/opacity:0/);
 }
});
test('journal header uses a non-scrolling view and fallback removal follows image load rather than a path assignment',()=>{
 const markup=readFileSync('miniprogram/journal/editor/index.wxml','utf8'),css=readFileSync('miniprogram/pages/journal/index.wxss','utf8');
 assert.match(markup,/<view class="library-side">/);assert.doesNotMatch(markup,/<scroll-view[^>]*class="library-side"/);
 assert.match(markup,/bindload="thumbnailLoaded"/);assert.match(markup,/mode="aspectFit" data-id="{{item.id}}" data-path=/);
 assert.doesNotMatch(markup,/<image src="{{part.src}}" style="{{part.imageStyle}}"/,'pending covers must not decode full-size photo originals');
 assert.match(css,/\.journal-studio \.library-side,\.library-split \.library-side\{overflow:hidden\}/);
});
