const {test}=require('node:test');
const assert=require('node:assert/strict');
const m=require('../.test-build/services/journal-model.js');
const book=require('../.test-build/services/journal-book.js');
const {newJournalBackground}=require('../.test-build/services/journal-background.js');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const asset={id:'bird',src:'/assets/samples/field-0.png',label:'A quiet moment',sample:true,selected:true};
const tap=id=>({currentTarget:{dataset:{id}}});
function host(route,storage=new Map(),extra={}){
 global.wx={canIUse:()=>false,getStorageSync:k=>structuredClone(storage.get(k)||''),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),getWindowInfo:()=>({windowWidth:360,windowHeight:780,screenHeight:780,statusBarHeight:24,safeArea:{bottom:760}}),getMenuButtonBoundingClientRect:()=>({left:260,top:30,bottom:62}),nextTick:f=>f(),pageScrollTo(){},...extra};
 let definition;global.Page=d=>definition=d;const file=require.resolve('../.test-build/'+route+'/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();},getTabBar:()=>({setData(){}})};for(const[k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);registerPage(p);return p;
}
test('opening and reading an old journal leaves the v1 original unchanged; page edits promote only their copy',()=>{
 const old=m.makeJournal([asset],'Legacy'),before=structuredClone(old),pages=book.journalPages(old),single=book.journalPageDocument(old,pages[0].id);
 assert.deepEqual(old,before);assert.equal(old.version,1);assert.equal(single.version,1);assert.deepEqual(single.elements,old.elements);
 const d=book.addJournalPage(old);assert.equal(d.version,2);assert.equal(d.pages.length,2);assert.equal(d.elements.length,0);assert.equal(d.coverPageId,pages[0].id);assert.deepEqual(old,before);assert.ok(m.validJournal(d));
});
test('page duplication remaps its internal links and keeps independent text, crops, background and cover choices',()=>{
 const source=m.makeJournal([asset],'Book');source.backgroundImage=newJournalBackground('/user/bg.jpg',1600,900,true);source.elements.find(e=>e.type==='photo').cropX=17;
 let d=book.addJournalPage(source,true),first=d.pages[0].id,second=d.activePageId;
 const a=book.journalPageDocument(d,first),b=book.journalPageDocument(d,second);
 assert.ok(b.elements.every(e=>!a.elements.some(old=>old.id===e.id)));assert.ok(b.elements.some(e=>e.photoId===b.elements.find(p=>p.type==='photo').id));assert.equal(b.headingId,b.elements.find(e=>e.title==='Book').id);
 d.elements.find(e=>e.type==='photo').cropX=82;d.elements.find(e=>e.title==='Book').text='Second-page words';d.backgroundImage.lighten=.4;
 d=book.setJournalCoverPage(d);d=book.moveJournalPage(d,-1);assert.equal(d.pages[0].id,second);assert.equal(d.coverPageId,second);
 d=book.switchJournalPage(d,first);assert.equal(d.backgroundImage.lighten,0);assert.equal(d.elements.find(e=>e.type==='photo').cropX,17);assert.notEqual(d.elements.find(e=>e.title==='Book').text,'Second-page words');
 assert.equal(require('../.test-build/services/journal-cover.js').journalCoverDocument(d).elements.find(e=>e.type==='photo').cropX,82);
 d=book.switchJournalPage(d,second);d=book.removeJournalPage(d);assert.equal(d.pages.length,1);assert.equal(d.coverPageId,first);assert.throws(()=>book.removeJournalPage(d),/至少一页/);
});
test('page navigation is not a content edit and all-page ratio changes retain original media and crop values',()=>{
 let d=book.addJournalPage(m.makeJournal([asset],'All ratios'),true);const id=d.pages[0].id,fingerprint=m.journalFingerprint(d),past=[],future=[];
 let next=book.switchJournalPage(d,id);assert.equal(m.journalFingerprint(next),fingerprint);assert.equal(m.recordHistory(past,future,m.snapshot(d,''),next),false);
 for(const ratio of ['1:1','4:3','3:4']){m.changeJournalRatio(next,ratio);for(const page of book.journalPages(next)){const p=book.journalPageDocument(next,page.id);assert.equal(p.ratio,ratio);assert.ok(p.elements.filter(e=>e.type==='photo').every(e=>e.src===asset.src&&e.zoom===1&&e.cropX===50&&e.x+e.w<=p.width+.01&&e.y+e.h<=p.height+.01));}assert.ok(m.validJournal(next));}
 next.elements[0].text='A real change';assert.notEqual(m.journalFingerprint(next),fingerprint);
});
test('malformed hidden pages, duplicate page IDs, missing covers and oversized books fail validation',()=>{
 const d=book.addJournalPage(m.makeJournal([asset],'Validate'),true);
 for(const damage of [v=>delete v.pages[0].elements,v=>v.pages[0].elements[0].x=NaN,v=>v.pages[0].backgroundImage={src:'bad'},v=>v.pages[1].id=v.pages[0].id,v=>v.coverPageId='missing',v=>v.activePageId='missing',v=>v.pages=Array(33).fill(v.pages[0])]){const bad=structuredClone(d);damage(bad);assert.equal(m.validJournal(bad),false);}
});
test('AI suggestions are scoped to their page even when navigation leaves the book content fingerprint unchanged',()=>{
 const writing=require('../.test-build/journal/services/journal-writing.js');let d=book.addJournalPage(m.makeJournal([],'Page-specific writing'),true);
 const brief=writing.journalWritingBrief(d,{destination:'new',selectedId:'',placement:1,includeTitle:false,includeCaptions:false,purpose:'观察正文',prompt:'整理：看到一只鸟，鸟种不确定。',photoIds:[]});
 const other=book.switchJournalPage(d,d.pages[0].id);assert.equal(m.journalFingerprint(other),m.journalFingerprint(d));const suggestion={version:1,requestId:'answer',title:'一只鸟',body:'看到一只鸟，鸟种暂不确定。'};
 assert.throws(()=>writing.applyJournalWriting(other,brief.context,suggestion),/当前页已切换/);const result=writing.applyJournalWriting(d,brief.context,suggestion).document;assert.ok(result.elements.some(e=>e.text===suggestion.body));assert.equal(book.journalPageDocument(result,result.pages[0].id).elements.some(e=>e.text===suggestion.body),false);
});
test('editor page edits survive autosave and reopen with book-wide undo/redo; switching does not add history',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const storage=new Map(),p=host('journal/editor',storage);p.onLoad();p._active=true;p.openDocument(m.makeJournal([asset],'Durable book'),true);
 p.applyPageChange('duplicate');const second=p.data.doc.activePageId,first=p.data.doc.pages[0].id;
 const text=p.data.doc.elements.find(e=>e.title==='Durable book');p.select(tap(text.id));p.text({currentTarget:{dataset:{key:'text'}},detail:{value:'Words on page two'}});p.endTextEdit();
 const n=p._past.length;p.switchPage(tap(first));assert.equal(p._past.length,n);assert.equal(p.data.pageCount,2);p.applyPageChange('cover');assert.equal(p.data.pageIsCover,true);
 await p.persistDraft();const saved=m.readJournals()[0];assert.equal(book.journalPageDocument(saved,second).elements.find(e=>e.id===text.id).text,'Words on page two');
 const q=host('journal/editor',storage);q.onLoad();q.openDocument(saved,false);q.switchPage(tap(second));q.applyPageChange('remove');assert.equal(q.data.pageCount,1);q.undo();assert.equal(q.data.pageCount,2);assert.equal(q.data.doc.activePageId,second);q.redo();assert.equal(q.data.pageCount,1);q.undo();await q.persistDraft();assert.equal(m.readJournals()[0].pages.length,2);
});
test('the native deck routes to separate creation, editing and reading pages and refreshes a committed editor save',()=>{
 const routes=[],storage=new Map(),p=host('pages/journal',storage,{navigateTo:o=>routes.push(o.url)});p.onLoad();p.onShow();p.newJournal();p.sample({currentTarget:{dataset:{count:4}}});p.openDraft(tap('a/b'));p.openReader(tap('a/b'));
 assert.deepEqual(routes,['/journal/editor/index?action=new','/journal/editor/index?action=sample&count=4','/journal/editor/index?action=open&id=a%2Fb','/journal/reader/index?id=a%2Fb']);
 const d=book.addJournalPage(m.makeJournal([asset],'Saved from workbench'));require('../.test-build/services/journal-storage.js').saveJournalState(d,{version:1,past:[],future:[],selected:''});assert.equal(p.data.libraryTotal,1);assert.equal(p.data.libraryRows[0].pageCount,2);
});
test('the reader renders only current and adjacent pages, preserves the source and previews only an authored photograph',()=>{
 let d=m.makeJournal([asset],'Reader');for(let i=0;i<6;i++)d=book.addJournalPage(d,true);const before=structuredClone(d),storage=new Map([[m.JOURNAL_KEY,[d]]]),previews=[];
 const p=host('journal/reader',storage,{previewImage:o=>previews.push(o)});p.onLoad({id:d.id});p.onShow();assert.equal(p.data.items.length,7);assert.equal(p.data.items.filter(i=>i.preview).length,2);
 p.pageChanged({detail:{current:3}});assert.equal(p.data.items.filter(i=>i.preview).length,3);p.photo({detail:{src:'https://outside.example/photo'}});assert.equal(previews.length,0);p.photo({detail:{src:asset.src}});assert.equal(previews[0].current,asset.src);p.toggleZoom();assert.ok(p.data.zoomPreview.width>p.data.pageWidth);assert.deepEqual(m.readJournals()[0],before);
});
