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
for(const ratio of ['3:4','1:1','4:3'])for(const style of ['nature','magazine','minimal']){
 test('Pura album '+ratio+' '+style+' mixed aspects, no clipped notes or single strip',()=>{
  for(let n=1;n<=4;n++){
   const p=setup(n,ratio,style),d=p.starterDocument(),photos=d.elements.filter(e=>e.type==='photo');
   if(n===4)assert.ok(Math.max(...photos.map(e=>e.y))-Math.min(...photos.map(e=>e.y))>100);
   if(n===1&&ratio==='4:3')assert.ok(Math.abs(photos[0].x+photos[0].w/2-d.width/2)<10);
   assert.ok(model.validJournal(d));p.setData({detailPages:true,photoTexts:Object.fromEntries(p._catalog.map((a,i)=>[a.id,{heading:'池边的倒影',body:'鸟'.repeat(199)+i}]))});
   const draft=p.starterDocument();assert.equal(draft.pages.length,n+1);
   for(const [i,page] of draft.pages.slice(1).entries()){
     const inner=book.journalPageDocument(draft,page.id),head=inner.elements.find(e=>e.id===inner.headingId);
     assert.equal(head.text,'鸟'.repeat(199)+i);assert.equal(model.textLayout(head,inner).overflow,false);
   }
  }
 });
}
test('fill blank photo pages by matching source, keep typed notes private and unchanged, no mutation before Apply',()=>{
 const p=setup(4);p.setData({detailPages:true,photoTexts:{p1:{body:'私有备注'}}});
 const d=p.starterDocument(),photoIds=d.elements.filter(e=>e.type==='photo').map(e=>e.id);
 const {input,context}=writing.journalWritingBrief(d,{photoIds,prompt:'语气自然',purpose:'照片手帐',destination:'overview',includeTitle:true,includeCaptions:true,placement:2});
 assert.equal(JSON.parse(input.prompt).layoutPlan.detailPages,true);assert.ok(!input.prompt.includes('私有备注'));
 const suggestion={title:'池边',body:'池边有鸟。',design:{style:'nature',variant:2},captions:photoIds.map((id,i)=>({id,text:'图注'+i,...(i!==2?{note:'池塘边的观察'+i}:{})}))};
 const applied=writing.applyJournalWriting(d,context,suggestion,true).document;
 assert.equal(d.pages[1].elements[1].text,'');
 assert.deepEqual(applied.pages.slice(1).map(page=>page.elements[1].text),['池塘边的观察0','私有备注','图注2','池塘边的观察3']);
 assert.ok(model.validJournal(applied));
});
test('changing the preview layout stays local, text-only keeps it and a failed retry restores the suggestion',async t=>{
 const p=setup(2);p.scheduleSave=()=>{};p.persistDraft=async()=>true;p.projectSetup();await p.generateFromPhotos();
 const ai=build('services/journal-ai');t.after(()=>ai.installJournalAiTransport(null));let calls=0;
 ai.installJournalAiTransport({generate:input=>({cancel(){},result:++calls===3?Promise.reject(Error('offline')):Promise.resolve({version:1,requestId:input.requestId,title:'枝头',body:'鸟停在枝上。'+calls,design:{style:'minimal',variant:1},captions:input.images.map(i=>({id:i.id,text:'枝条'}))})})});
 await p.prepareAi();assert.ok(p.data.aiPagePreview,p.data.error);p.redoLayout();assert.equal(calls,1);
 assert.equal(p.data.aiSuggestion.design.variant,2);const evt=redo=>({currentTarget:{dataset:{redo}}});
 await p.prepareAi(evt('text'));assert.equal(p.data.aiSuggestion.design.variant,2);assert.match(p.data.aiSuggestion.body,/2$/);
 await p.prepareAi(evt('all'));assert.match(p.data.aiSuggestion.body,/2$/);assert.ok(p.data.aiPagePreview);assert.ok(p.data.error);
});

test('temporary post images survive active readers and retire only after replacement',()=>{
 const {files}=environment(),p=host('pages/community'),o=build('services/journal-output-storage'),path=o.retainJournalOutput('/user/canvas-new-1.png');
 files.set(path,Buffer.alloc(100));p._postRenders=[path];p.data.attachments=[{id:'pic',kind:'journal',path,label:'手帐'}];
 p.retirePostRenders();assert.ok(files.has(path));p.data.attachments=[];p._writingJob={};p.retirePostRenders();assert.ok(files.has(path));
 p._writingJob=null;p.retirePostRenders();assert.equal(files.has(path),false);assert.ok(files.has('/user/photo.jpg'));assert.equal(o.isJournalOutputActive(path),false);
});
test('shared title handles legacy percent escapes and malformed titles',()=>{
 const {sharedTitle}=build('journal/services/shared-journals');
 assert.equal(sharedTitle(encodeURIComponent('冬日来客'),true),'冬日来客');assert.equal(sharedTitle('100%'), '100%');assert.equal(sharedTitle('A%20B',true),'A%20B');
});
test('share preview reuses visited pages and releases their files when closed',async()=>{
 const {files}=environment(),p=host('pages/journal'),o=build('services/journal-output-storage');let calls=0;
 p._active=true;p._shareSnapshot=book.addJournalPage(model.makeJournal([],'水边'),true);p.data.shareOpen=true;
 p.loadJournalShare=async()=>({preview:async()=>{const path='/user/canvas-page-'+(++calls)+'.png';files.set(path,Buffer.alloc(100));return o.retainJournalOutput(path);}});
 for(const page of [0,1,0,1,0]){p.data.sharePageIndex=page;await p.renderSharePreview();}
 assert.equal(calls,2);assert.ok(files.has(p.data.shareBitmap));p.clearShareBitmap();assert.equal(files.has(p.data.shareBitmap),false);
});
