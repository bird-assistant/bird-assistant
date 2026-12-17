const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,build,host,tap}=require('./helpers/received-books.cjs');
function setup(){const e=environment();wx.getWindowInfo=()=>({windowWidth:365,windowHeight:814,screenHeight:814,statusBarHeight:26,safeArea:{bottom:790}});wx.getMenuButtonBoundingClientRect=()=>({top:32,bottom:64});wx.showToast=()=>{};wx.pageScrollTo=()=>{};wx.nextTick=f=>f();return e;}
test('reordering a picked photo preserves source-grid positions and the chosen composition order',async()=>{
 setup();const p=host('journal/editor');p.sample();const grid=p.data.assets.map(a=>a.id),first=grid[0];p.reorder({currentTarget:{dataset:{id:first,delta:1}}});
 assert.deepEqual(p.data.assets.map(a=>a.id),grid);assert.equal(p.data.picked[1].id,first);
 await p.next();await p.generate();assert.equal(p.data.doc.elements.find(e=>e.type==='photo').src,'/assets/samples/field-1.png');
});
test('session removal hides a reloaded observation without deleting its record or original, and new picker sessions restore it',t=>{
 const e=setup(),p=host('journal/editor'),repo=build('services/repository');p.canOpenAnother=()=>true;
 const record={id:'local-one',birdName:'原观察',imagePath:'/user/photo.jpg',notes:'retain',observedDate:'2026-12-16'};
 t.mock.method(repo,'localRepository',()=>({list:()=>[record]}));p.newJournal();const bytes=Buffer.from(e.files.get('/user/photo.jpg'));p.chooseAsset(tap('id',record.id));assert.equal(p.data.chosen,1);
 p.removeAsset(tap('id',record.id));p.loadAssets();assert.equal(p.data.assets.length,0);assert.equal(p.data.chosen,0);assert.deepEqual(e.files.get('/user/photo.jpg'),bytes);assert.equal(record.notes,'retain');
 p.newJournal();assert.equal(p.data.assets[0].id,record.id);
});
test('orientation metadata arrives without changing selection or reordering either gallery',()=>{
 setup();const p=host('journal/editor');p.sample();p.reorder({currentTarget:{dataset:{id:p.data.picked[0].id,delta:1}}});const order=p.data.picked.map(a=>a.id),id=p.data.assets[0].id;
 p.assetLoaded({currentTarget:{dataset:{id}},detail:{width:700,height:1400}});assert.match(p.data.assets[0].shapeLabel,/竖幅.*700×1400/);assert.deepEqual(p.data.picked.map(a=>a.id),order);assert.equal(p.data.chosen,4);
 p.clearSelection();p.chooseAsset(tap('id',id));assert.deepEqual(p.data.picked.map(a=>a.id),[id]);
});
test('the fourth and fifth recognition candidates remain selectable while an added reference cannot be chosen',t=>{
 setup();let options,chosen='',backs=0;wx.navigateBack=()=>backs++;t.mock.method(build('services/navigation'),'navigate',value=>options=value);
 build('services/field-guide').compareBirds(['one','two','three','four','five'],id=>chosen=id);
 const query=Object.fromEntries(new URL(options.url,'https://example.invalid').searchParams);assert.equal(query.ids,'one,two,three');assert.equal(query.candidates,'one,two,three,four,five');
 const p=host('field/compare');p.getOpenerEventChannel=()=>({emit:(event,body)=>options.events[event](body)});p.onLoad(query);p.remove(tap('id','one'));p.add(tap('id','four'));p.choose(tap('id','four'));assert.equal(chosen,'four');
 p.remove(tap('id','four'));p.add(tap('id','six'));p.choose(tap('id','six'));assert.equal(chosen,'four');assert.equal(backs,1);
 options.events.choose({id:'five'});assert.equal(chosen,'five');options.events.choose({id:'six'});assert.equal(chosen,'five');
});
test('shelf metadata labels the last edited page while retaining the explicit cover identity',()=>{
 setup();const {journal}=require('./helpers/received-books.cjs'),book=build('services/journal-book'),shelf=build('services/journal-shelf'),d=journal();
 const cover=book.journalCoverPage(d);shelf.updateJournalShelf(d);const row=shelf.readJournalShelf()[0];assert.equal(row.pageCount,2);assert.equal(row.lastPage,2);
 assert.equal(book.journalCoverPage(shelf.readJournalPreview(d.id)).activePageId,cover.activePageId);
 const first=book.switchJournalPage(d,book.journalPages(d)[0].id);shelf.updateJournalShelf(first);assert.equal(shelf.readJournalShelf()[0].lastPage,1);
});
