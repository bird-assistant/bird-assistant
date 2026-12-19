const {test}=require('node:test'),assert=require('node:assert/strict');
const {build,host,environment}=require('./helpers/received-books.cjs');
const model=build('services/journal-model'),writing=build('journal/services/journal-writing'),book=build('services/journal-book');
function setup(n,ratio='3:4',style='minimal'){
 environment();wx.getWindowInfo=()=>({windowWidth:390,windowHeight:844,screenHeight:844,safeArea:{bottom:820}});
 const p=host('journal/editor');p._active=true;
 p._catalog=[0,1,2,3].slice(0,n).map(i=>({id:'p'+i,src:'/user/photo-'+i+'.jpg',source:'album',label:'素材',width:i===0||i===3?4096:3072,height:i===0||i===3?3072:4096,selected:true,persisted:true,sample:false}));
 p.setData({assets:p._catalog,view:'setup',ratio,style,title:'冬日来客',setupSubtitle:'十二月的观鸟笔记',flowHeight:710,journalWindowWidth:390,editorHeight:660,scale:.36,stageWidth:324});
 return p;
}

test('Pura recording: reject once and explicitly retry using all four original IDs and no geometry',async t=>{
 const p=setup(4,'4:3','nature');p.scheduleSave=()=>{};p.persistDraft=async()=>true;
 p.setData({detailPages:true});p.projectSetup();await p.generateFromPhotos();
 const ai=build('services/journal-ai'),calls=[];t.after(()=>ai.installJournalAiTransport(null));
 const baseline=JSON.stringify(p.data.doc);
 ai.installJournalAiTransport({generate:input=>{
   calls.push(input);
   return {cancel(){},result:calls.length===1?Promise.reject(new ai.JournalAiError('INVALID_OUTPUT','检查失败')):Promise.resolve({version:1,requestId:input.requestId,title:'展翅',body:'翅膀展开。',design:{style:'nature',variant:1},captions:input.images.map(p=>({id:p.id,text:'观鸟记录',note:'湖边有只鸟。'}))})};
 }});
 await p.prepareAi();assert.equal(calls.length,1);assert.equal(p.data.aiRetry,true);assert.ok(p.data.error.includes(calls[0].requestId));
 assert.equal(JSON.stringify(p.data.doc),baseline);assert.equal(p.data.aiPhotoCount,4);
 await p.prepareAi();assert.equal(calls.length,2);assert.equal(JSON.parse(calls[1].prompt).compact,true);
 assert.deepEqual(calls[0].images,calls[1].images);assert.ok(p.data.aiPagePreview,p.data.error);
 assert.equal(p.data.aiRetry,false);assert.equal(JSON.stringify(p.data.doc),baseline);
});
test('focus navigation clamps both axes and never edits the page or moves the selection',()=>{
 const p=setup(2);p.setData({overview:false,inspectorTab:'element',selectedId:'test',canvasWidth:500,stageWidth:380,shownHeight:760,stageHeight:300,focusX:0,focusY:0});
 const evt=n=>({touches:[{clientX:n,clientY:n}]});p.panStart(evt(100));p.panMove(evt(500));
 assert.equal(p.data.focusX,120);assert.equal(p.data.focusY,460);p.panMove(evt(-200));p.panEnd();
 assert.equal(p.data.focusX,0);assert.equal(p.data.focusY,0);assert.equal(p.data.selectedId,'test');
 p.setData({inspectorTab:'ink'});p.panStart(evt(10));p.panMove(evt(75));assert.equal(p.data.focusY,0);
});
test('reader text is paired only with its text-free scene and never moved over overlapping ink',async t=>{
 const p=setup(1);const d=p.starterDocument(),cover=build('services/journal-cover'),fonts=build('services/journal-fonts');
 t.mock.method(fonts,'prepareJournalFonts',async(doc,scope)=>scope==='webview');
 const labels=await cover.previewLetters(d,p);assert.ok(labels.length);
 const copy=cover.previewWithoutLetters(d);assert.equal(copy.elements.length+labels.length,d.elements.length);
 const title=d.elements.find(e=>e.type==='text');d.strokes=[{id:'a',tool:'pen',width:5,color:'#123456',points:[[title.x+1,title.y+3],[title.x+8,title.y+5]]}];
 assert.deepEqual(await cover.previewLetters(d,p),[]);
});
test('a collapsed book retains selection, counts available pages and excludes already attached pages',()=>{
 environment();const p=host('pages/community');p._journalDocuments=[{id:'a',title:'池边'},{id:'b',title:'山下'}];
 p.updateBookChoices(['a','a','b'].map((id,i)=>({id:'page'+i,bookId:id,number:i+1,selected:i===1,attached:i===2})));
 assert.equal(p.data.journalGroups.length,1);assert.equal(p.data.journalGroups[0].pages.length,0);
 const e={currentTarget:{dataset:{id:'a'}}};p.openBookPages(e);assert.equal(p.data.journalGroups[0].pages.length,2);
 p.openBookPages(e);assert.equal(p.data.journalGroups[0].chosen,1);assert.equal(p.data.journalChosen,1);
});
test('generated observations drop image narration while keeping counts, locations, and uncertainty',()=>{
 const {forumProse}=build('services/post-writing');
 assert.equal(forumProse('第一张图里一只鸟正展翅。第二张是手帐页上的照片：两只鸟站在岩石上。'),'一只鸟正展翅。两只鸟站在岩石上。');
 assert.equal(forumProse('手帐第2页照片里，两只鸟站在水中。'),'两只鸟站在水中。');
 assert.equal(forumProse('两只鸟靠在一起。第一天去，没有认出鸟种。'),'两只鸟靠在一起。第一天去，没有认出鸟种。');
});
test('ink preview stays until the same owner’s active canvas has painted',()=>{
 const fs=require('fs'),markup=fs.readFileSync('miniprogram/journal/journal-ink/index.wxml','utf8');
 assert.match(markup,/wx:if="{{paperInk && paperOwner === owner}}"/);
});

