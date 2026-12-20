const {test}=require('node:test');
const assert=require('node:assert/strict');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const layout=require('../.test-build/services/journal-workspace.js');
const model=require('../.test-build/services/journal-model.js');
const shelf=require('../.test-build/services/journal-shelf.js');
const tap=id=>({currentTarget:{dataset:{id}}});
function page(t){
 t.mock.timers.enable({apis:['setTimeout']});let window={windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24,pixelRatio:3};const storage=new Map();
 global.wx={canIUse:()=>false,getWindowInfo:()=>window,getMenuButtonBoundingClientRect:()=>({left:window.windowWidth-100,top:30,bottom:62}),getStorageSync:k=>structuredClone(storage.get(k)||''),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),nextTick:f=>f(),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};
 let def;global.Page=v=>def=v;const file=require.resolve('../.test-build/journal/editor/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(def.data),setData(v){Object.assign(this.data,v);},getTabBar:()=>({setData(){}})};
 for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 registerPage(p);p.onLoad();p._active=true;return {p,storage,resize(w,h){window={...window,windowWidth:w,windowHeight:h,screenHeight:h};p.onResize();}};
}
const assets=[{id:'one',src:'/assets/samples/field-0.png',sample:true,label:'Observation',selected:true}];
test('available-window layout keeps both panes usable and falls back in a short or partial window',()=>{
 for(const w of [280,320,390,680,759,760,940,1119,1120,1440,1920])for(const h of [150,260,379,380,550,900]){
  const p=layout.journalWorkspace(w,h);assert.equal(p.journalSplit,w>=700&&h>=380);
  if(p.journalSplit){assert.ok(p.inspectorWidth>=300&&p.inspectorWidth<=560);assert.ok(p.editorPaneWidth>=340);assert.equal(p.editorPaneWidth+p.inspectorWidth,w);}
  if(p.journalTriple)assert.ok(p.editorPaneWidth>=p.inspectorWidth*2-1);
  for(const ratio of [.75,1,4/3]){const q=layout.journalEditorPanes(h,900/ratio,p.journalSplit);assert.ok(q.stageHeight>=0&&q.controlsHeight>=0);if(!p.journalSplit&&h<360){assert.ok(q.stageHeight>=120);assert.ok(q.controlsHeight>=120);}else assert.ok(q.stageHeight+layout.editorChrome(h)<=(p.journalSplit?h:Math.max(h,layout.editorChrome(h)))+.01);if(!p.journalSplit&&h>=360)assert.ok(Math.abs(q.stageHeight+q.controlsHeight+layout.editorChrome(h)-h)<=.01);else if(p.journalSplit)assert.equal(q.controlsHeight,h);else assert.ok(q.stageHeight+q.controlsHeight+120>=360);}
 }
});
test('all carousel covers fit the measured gallery in one ratio, independently of authored ratio',()=>{
 for(const w of [240,327,390,717,940,1200])for(const h of [24,60,160,320,660])for(const ratio of ['3:4','1:1','4:3']){
  const p=layout.journalDeckLayout(w,h,ratio),n=ratio.split(':').map(Number);assert.ok(p.deckPreviewHeight<=h+.01);assert.ok(p.deckPaperWidth<=w*.74+.01);assert.ok(Math.abs(p.deckPaperWidth/p.deckPreviewHeight-.75)<.002||p.deckPreviewHeight===0);
 }
});
test('a neighboring paper turns continuously into the front position at the completed swipe',()=>{
 assert.equal(layout.journalDeckPose(1,-220,220),layout.journalDeckPose(0,0,220));
 assert.equal(layout.journalDeckPose(0,-220,220),layout.journalDeckPose(-1,0,220));
 assert.match(layout.journalDeckPose(0,-110,220),/rotateY\(-30deg\)/);
});
test('folding during an unsaved edit preserves the document, selection, history and tool tab',t=>{
 const {p,resize}=page(t),doc=model.makeJournal(assets,'Keep my original');p.openDocument(doc,true);const selected=doc.elements.find(e=>e.type==='text');p.select(tap(selected.id));p.text({currentTarget:{dataset:{key:'text'}},detail:{value:'My newest edit'}});p.endTextEdit();
 const before=structuredClone(p.data.doc),past=structuredClone(p._past);
 for(const [w,h]of [[940,666],[1180,820],[327,327],[390,500],[390,844]]){resize(w,h);assert.deepEqual(p.data.doc,before);assert.equal(p.data.selectedId,selected.id);assert.equal(p.data.inspectorTab,'element');assert.deepEqual(p._past,past);assert.equal(p.data.dirty,true);assert.equal(p.data.view,'editor');}
});
test('creation preview and ratio changes do not save a journal or alter the chosen originals',t=>{
 const {p,storage,resize}=page(t);p._catalog=structuredClone(assets);p.data.chosen=1;p.next();const before=structuredClone(p._catalog);assert.equal(p.data.view,'setup');assert.ok(p.data.setupPreview);
 p.setting({currentTarget:{dataset:{key:'ratio',id:'1:1'}}});assert.equal(p.data.setupPreview.width,p.data.setupPreview.height);resize(1180,820);assert.equal(p.data.view,'setup');assert.deepEqual(p._catalog,before);assert.equal(storage.has(model.JOURNAL_KEY),false);p.back();assert.equal(p.data.view,'picker');assert.equal(p.data.chosen,1);
});
test('interrupted carousel movement resets its actual paper poses and still mounts only five nodes',t=>{
 const {p}=page(t);p.data.libraryRows=Array.from({length:60},(_,i)=>({id:String(i),title:'Journal '+i,ratio:'3:4'}));p.data.deckIndex=30;p.projectDeck();assert.equal(p.data.deckSlots.length,5);p.moveDeck(-100);assert.match(p.data.deckSlots[2].pose,/rotateY\(/);p.closePaperAction();assert.equal(p.data.deckOffset,0);assert.equal(p.data.deckSlots[2].pose,layout.journalDeckPose(0,0,p.data.deckPitch));assert.equal(p.data.deckCurrent.id,'30');
});
test('Back closes a child sheet before changing the editor or setup route',t=>{
 const {p}=page(t);p.openDocument(model.makeJournal(assets,'Keep'),false);for(const [key,open]of [['filterOpen',true],['calendarOpen',true],['libraryToolsOpen',true]]){p.data[key]=open;p.back();assert.equal(p.data[key],false);assert.equal(p.data.view,'editor');}p.data.view='setup';p.data.filterOpen=true;p.back();assert.equal(p.data.view,'setup');p.back();assert.equal(p.data.view,'picker');
});
test('More uses the existing dismissible choice sheet and routes the selected action to its journal',t=>{
 const {p}=page(t);p.data.doc=model.makeJournal(assets,'Chosen');let renamed='';p.renameJournal=e=>renamed=e.currentTarget.dataset.id;p.openJournalMore(tap(p.data.doc.id));assert.equal(p.data.filterOpen,true);assert.equal(p.data.filterSelected,-1);p.chooseJournalChoice({detail:{value:1}});assert.equal(p.data.filterOpen,false);assert.equal(renamed,p.data.doc.id);
});
test('dense-screen preview dimensions are bounded by both edge size and decoded pixel memory',()=>{
 for(const ratio of [.25,.75,1,4/3,4])for(const dpr of [1,2,3,3.5,Infinity]){const p=layout.journalThumbnailSize(ratio*1000,1000,dpr);assert.ok(p.width<=1920&&p.height<=1920);assert.ok(p.width*p.height<=2764800+1920);assert.ok(Math.abs(p.width/p.height-ratio)<.01);}
 assert.ok(layout.journalThumbnailSize(900,1200,3).height>384);
});
test('a stale preview cannot replace a newer editable revision or its cache dimensions',t=>{
 const {storage}=page(t);storage.set(shelf.JOURNAL_SHELF_KEY,{version:1,rows:[{id:'one',title:'Keep',updatedAt:'2026-11-29',thumbnail:'old.png',revision:'new'}]});assert.equal(shelf.saveJournalThumbnail('one','old','stale.png',1440),false);assert.equal(shelf.readJournalShelf()[0].thumbnail,'old.png');assert.equal(shelf.saveJournalThumbnail('one','new','sharp.png',1200),true);assert.equal(shelf.readJournalShelf()[0].thumbnailHeight,1200);
});
test('wide focus uses the whole canvas window, Back restores its inspector, and folding restores phone tools',t=>{
 const {p,resize}=page(t);p.openDocument(model.makeJournal(assets,'Focus keeps my draft','4:3'),true);resize(1108,776);const before=structuredClone(p.data.doc),past=structuredClone(p._past);p.toggleEditorFocus();assert.equal(p.data.editorFocus,true);assert.equal(p.data.editorPaneWidth,1108);p.back();assert.equal(p.data.view,'editor');assert.equal(p.data.editorFocus,false);assert.ok(p.data.editorPaneWidth<1108);p.toggleEditorFocus();resize(390,844);assert.equal(p.data.editorFocus,false);assert.equal(p.data.editorPaneWidth,390);assert.deepEqual(p.data.doc,before);assert.deepEqual(p._past,past);assert.equal(p.data.dirty,true);
});
