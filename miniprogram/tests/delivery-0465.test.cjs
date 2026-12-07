const {test}=require('node:test'),assert=require('node:assert/strict');
const {build,fresh,environment,journal,service,host,tap,rewrite}=require('./helpers/received-books.cjs');
const progress=()=>fresh('journal/services/reading-progress');
const id='received-book-fixture';
const file=(slot)=>'/user/bird-assistant-originals/received-books-v1/progress/'+id+'-'+slot+'.json';
function viewport(width=390,height=844){wx.getWindowInfo=()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:44,safeArea:{bottom:height-34}});wx.getMenuButtonBoundingClientRect=()=>({left:width-96,top:50,bottom:82});}
async function reader(t){const e=environment();viewport();t.mock.method(build('services/journal-fonts'),'prepareJournalFonts',async()=>true);const s=service(),out=await s.exportReadOnlyJournal(journal(),'鸟友'),book=await s.importReadOnlyJournal(out.path),p=host('journal/received');p.onLoad({});p._active=true;await p.openBook(book.id);return {e,s,out,book,p};}

test('reading progress and bookmarks survive cleared key-value storage without touching the book archive',()=>{
 const e=environment(),s=progress();assert.equal(s.readReadingProgress(id).value,null);s.saveReadingProgress(id,'page-one',['page-two']);e.store.clear();const actual=s.readReadingProgress(id);assert.equal(actual.value.page,'page-one');assert.deepEqual(actual.value.bookmarks,['page-two']);assert.equal(actual.writable,true);assert.ok([...e.files].filter(x=>x[0].includes('/progress/')).every(x=>!x[0].endsWith('.birdjournal')));
});
test('a torn newest progress slot falls back to the prior valid position and marks',()=>{
 const e=environment(),s=progress();s.saveReadingProgress(id,'one',['one']);s.saveReadingProgress(id,'two',['two']);e.files.set(file(0),Buffer.from('{torn'));const old=s.readReadingProgress(id);assert.equal(old.value.page,'one');assert.deepEqual(old.value.bookmarks,['one']);assert.equal(old.writable,true);assert.match(old.notice,/上一份/);s.saveReadingProgress(id,'three',['one','three']);assert.equal(s.readReadingProgress(id).value.page,'three');
});
test('progress write and rename failures retain the last verified slot',()=>{
 const e=environment(),s=progress();s.saveReadingProgress(id,'one',[]);e.fail.write=true;assert.throws(()=>s.saveReadingProgress(id,'two',[]),/保存失败/);e.fail.write=false;e.fail.rename=true;assert.throws(()=>s.saveReadingProgress(id,'two',[]),/保存失败/);e.fail.rename=false;assert.equal(s.readReadingProgress(id).value.page,'one');assert.ok(![...e.files.keys()].some(p=>p.includes('/progress/')&&p.endsWith('.pending')));
});
test('fully damaged progress remains untouched while reading can continue from the cover',()=>{
 const e=environment(),s=progress();s.saveReadingProgress(id,'one',[]);s.saveReadingProgress(id,'two',[]);e.files.set(file(0),Buffer.from('bad zero'));e.files.set(file(1),Buffer.from('bad one'));const before=[Buffer.from(e.files.get(file(0))),Buffer.from(e.files.get(file(1)))],value=s.readReadingProgress(id);assert.equal(value.writable,false);assert.equal(value.value,null);assert.throws(()=>s.saveReadingProgress(id,'three',[]),/读取失败/);assert.deepEqual(e.files.get(file(0)),before[0]);assert.deepEqual(e.files.get(file(1)),before[1]);
});
test('progress rejects outside paths, excessive marks and a mismatched envelope book identity',()=>{
 const e=environment(),s=progress();for(const key of ['../outside','received-../../other','arbitrary'])assert.throws(()=>s.saveReadingProgress(key,'one',[]));assert.throws(()=>s.saveReadingProgress(id,'one',Array.from({length:33},(_,i)=>'p'+i)));assert.throws(()=>s.saveReadingProgress(id,'one',['p','p']));assert.throws(()=>s.saveReadingProgress(id,'',[]));s.saveReadingProgress(id,'one',[]);const raw=JSON.parse(e.files.get(file(1)));raw.value.book='received-other';e.files.set(file(1),Buffer.from(JSON.stringify(raw)));assert.equal(s.readReadingProgress(id).writable,false);assert.ok(!e.files.has('/outside'));
});
test('recycling and restoring a received archive preserve progress; permanent removal releases only its state',async()=>{
 const e=environment(),s=service(),out=await s.exportReadOnlyJournal(journal(),'鸟友'),book=await s.importReadOnlyJournal(out.path),state=progress();state.saveReadingProgress(book.id,'two',['one']);s.deferReadOnlyJournal(book.id);s.deferReadOnlyJournal(book.id,true);assert.equal(state.readReadingProgress(book.id).value.page,'two');state.saveReadingProgress(id,'other',[]);s.deferReadOnlyJournal(book.id);s.deleteReadOnlyJournal(book.id);assert.equal(state.readReadingProgress(book.id).value,null);assert.equal(state.readReadingProgress(id).value.page,'other');assert.ok(e.files.has(out.path)&&e.files.has('/user/photo.jpg'));
});
test('contents search matches authored Chinese and English text with bounded eight-page groups',()=>{
 environment();const nav=build('journal/services/reading-navigation'),m=build('services/journal-model');const pages=Array.from({length:32},(_,i)=>({id:'p'+i,background:'#fffef9',style:'blank',variant:0,elements:[m.element('text',{text:i%2?'水岸 MALLARD 观察 '+i:'林间鸣声 '+i,title:''})]}));const all=nav.readingContents(pages,'p0',19,['p2','p19']);assert.equal(all.rows.length,8);assert.equal(all.total,32);assert.equal(all.more,true);const result=nav.readingContents(pages,'p0',19,['p2','p19'],'mallard',false,8);assert.equal(result.rows.length,8);assert.equal(result.total,16);assert.equal(result.page,2);assert.equal(result.more,false);assert.ok(result.rows.every(r=>r.excerpt.includes('MALLARD')));const marks=nav.readingContents(pages,'p0',19,['p2','p19'],'',true);assert.deepEqual(marks.rows.map(x=>x.id),['p2','p19']);assert.equal(marks.rows[1].current,true);assert.equal(nav.readingContents(pages,'p0',0,[],'不存在').total,0);
});
test('reading documents copy one normalized page and never mutate immutable received content',()=>{
 environment();const d=journal(),pages=build('services/journal-book').journalPages(d),before=JSON.stringify(d),n=build('journal/services/reading-navigation'),part=n.readingDocument(d,pages[0]);assert.equal(part.version,1);assert.equal(part.pages,undefined);assert.equal(part.editHistory,undefined);part.elements[0].text='local projection';assert.equal(JSON.stringify(d),before);assert.equal(n.readingPageHeight(200,160,{width:600,height:800}),136);
});
test('swipe and arrow navigation persist the last page and reopen there',async t=>{
 const {e,s,book,p}=await reader(t),archive=s.receivedJournalFile(book.id),bytes=Buffer.from(e.files.get(archive));p.pageChanged({detail:{current:1}});assert.equal(p.data.current,1);p.back();await p.openBook(book.id);assert.equal(p.data.current,1);p.turn(tap('delta',-1));assert.equal(p.data.current,0);assert.deepEqual(e.files.get(archive),bytes);assert.equal(build('services/journal-model').readJournals().length,0);
});
test('bookmarks toggle, filter and jump to a real page without rewriting or forwarding personal state',async t=>{
 const {e,s,out,book,p}=await reader(t),archive=s.receivedJournalFile(book.id),bytes=Buffer.from(e.files.get(archive));p.toggleBookmark();assert.equal(p.data.bookMarked,true);p.openContents();p.contentsFilter(tap('kind','marked'));assert.equal(p.data.contentsRows.length,1);assert.equal(p.data.contentsTarget,'received-page-0');p.choosePage(tap('id',p._pages[1].id));assert.equal(p.data.current,1);assert.equal(p.data.contentsOpen,false);p.toggleBookmark();p.back();await p.openBook(book.id);assert.equal(p.data.current,1);assert.equal(p.data.bookMarked,true);assert.equal(p.data.bookmarkIds.length,2);assert.deepEqual(e.files.get(archive),bytes);assert.ok(!e.files.get(out.path).includes(Buffer.from('bookmarks')));
});
test('keyword entry defers the scan until search is confirmed and keeps a bounded results projection',async t=>{
 const {p}=await reader(t);p.openContents();p.contentsInput({detail:{value:'第二页'}});assert.equal(p.data.contentsQuery,'');p.contentsSearch();assert.equal(p.data.contentsQuery,'第二页');assert.equal(p.data.contentsRows.length,1);assert.equal(p.data.contentsRows[0].id,p._pages[1].id);p.contentsTurn(tap('delta',1));assert.equal(p.data.contentsPage,1);p.contentsInput({detail:{value:'没有这句话'}});p.contentsSearch();assert.equal(p.data.contentsRows.length,0);
});
test('zoom uses only the selected page while fit mode keeps at most three page projections',async t=>{
 const {p}=await reader(t);const fit=p.data.preview.height;p.toggleZoom();assert.equal(p.data.zoomed,true);assert.ok(p.data.zoomPreview.height>fit);p.turn(tap('delta',1));assert.equal(p.data.current,1);assert.ok(p.data.zoomPreview.elements.some(e=>e.rows?.some(r=>r.text.includes('第二页'))));p.toggleZoom();assert.equal(p.data.zoomPreview,null);assert.ok(p.data.items.filter(i=>i.preview).length<=3);
});
test('a failed progress save keeps navigation working and does not claim a bookmark was retained',async t=>{
 const {e,p}=await reader(t);e.fail.write=true;p.turn(tap('delta',1));assert.equal(p.data.current,1);assert.match(p.data.readingNotice,/保存失败/);p.toggleBookmark();assert.equal(p.data.bookMarked,false);assert.deepEqual(p.data.bookmarkIds,[]);e.fail.write=false;p.toggleBookmark();assert.equal(p.data.bookMarked,true);assert.equal(p.data.readingNotice,'');
});
test('late native page-change and contents events cannot reopen a reader after exit',async t=>{
 const {p}=await reader(t);p.openContents();p.back();assert.equal(p.data.view,'read');assert.equal(p.data.contentsOpen,false);p.back();assert.equal(p.data.view,'list');p.pageChanged({detail:{current:1}});p.turn(tap('delta',1));p.toggleZoom();p.openContents();p.toggleBookmark();assert.equal(p.data.current,0);assert.equal(p.data.zoomed,false);assert.equal(p.data.contentsOpen,false);assert.equal(p.data.preview,null);
});
test('native stage fitting uses measured space once and ignores callbacks after leaving',async t=>{
 const {p}=await reader(t);let callback,calls=0;wx.nextTick=f=>f();wx.createSelectorQuery=()=>({in(){return this;},select(){return this;},boundingClientRect(){return this;},exec(cb){callback=cb;calls++;}});p.measureStage();assert.equal(calls,1);callback([{width:288,height:244}]);assert.equal(p.data.stageHeight,244);assert.equal(p.data.preview.height,220);p.measureStage();p.onHide();callback([{width:900,height:900}]);assert.equal(p.data.stageHeight,244);assert.ok(calls<5);
});
test('contents keyboard bounds stay clear of the capsule and tiny landscape preserves a close/search path',async t=>{
 const {p}=await reader(t);p.openContents();p.contentsKeyboard({detail:{height:300}});assert.ok(p.data.contentsHeight<=756-300);assert.equal(p.data.contentsTiny,false);viewport(780,360);p.onResize();p.contentsKeyboard({detail:{height:160}});assert.ok(p.data.contentsHeight<=272-160);assert.equal(p.data.contentsTiny,true);p.contentsKeyboard({detail:{height:-1}});assert.equal(p.data.contentsKeyboard,160);p.closeContents();assert.equal(p.data.contentsKeyboard,0);
});


test('received content rejects excessive page and element identities before projecting into controls',async()=>{
 const e=environment(),s=service(),d=journal(),out=await s.exportReadOnlyJournal(d,'鸟友'),original=Buffer.from(e.files.get(out.path));
 for(const change of [m=>{m.document.pages[0].id='p'.repeat(201);},m=>{m.document.elements[0].id='e'.repeat(201);},m=>{m.document.elements.find(x=>x.type==='photo').photoId='i'.repeat(201);}]){
  e.files.set(out.path,Buffer.from(original));rewrite(e,out.path,change);await assert.rejects(()=>s.importReadOnlyJournal(out.path));
 }
 e.files.set(out.path,original);assert.equal(s.inspectReadOnlyJournal(out.path).pages,2);assert.ok(e.files.has('/user/photo.jpg'));
});


test('all 32 bounded page identities round-trip even when JSON must escape their characters',()=>{
 const e=environment(),s=progress(),marks=Array.from({length:32},(_,i)=>String(i)+'\u0000'.repeat(235));s.saveReadingProgress(id,marks[31],marks);const result=s.readReadingProgress(id);assert.equal(result.writable,true);assert.equal(result.value.page,marks[31]);assert.deepEqual(result.value.bookmarks,marks);assert.ok(e.files.get(file(1)).byteLength<65536);
});
