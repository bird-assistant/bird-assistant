const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,build,host,tap,journal}=require('./helpers/received-books.cjs');
const tick=()=>new Promise(setImmediate);
test('share preview serializes native renders and only displays the newest selected page, including ink',async t=>{
 environment();wx.getWindowInfo=()=>({windowWidth:365,windowHeight:814,statusBarHeight:24});
 const p=host('pages/journal'),d=journal(),pages=build('services/journal-book').journalPages(d);p._active=true;
 d.strokes=[{id:'ink',width:2,color:'#285b49',points:[[1,1],[10,10]]}];
 p._shareSnapshot=d;p.data.shareOpen=true;p.data.sharePageCount=pages.length;p.data.sharePreviewWidth=70;p.data.sharePreviewHeight=95;
 const work=[],paths=[];let resolve;
 p.loadJournalShare=async()=>({preview:async(_host,source,index)=>{work.push({source,index});return new Promise(done=>resolve=done);}});
 const outputs=build('services/journal-output-storage');t.mock.method(outputs,'discardJournalOutput',path=>paths.push(path));
 const first=p.renderSharePreview();await tick();p.changeSharePage(tap('delta',1));assert.equal(work.length,1);
 resolve('/tmp/stale.png');await first;await tick();assert.equal(work.length,2);assert.equal(work[1].index,1);assert.ok(work[1].source.strokes.length);
 resolve('/tmp/current.png');await tick();assert.equal(p.data.shareBitmap,'/tmp/current.png');assert.ok(paths.includes('/tmp/stale.png'));
 p.data.shareFromGesture=false;p.data.paperPhase='';p.closeShare();assert.ok(paths.includes('/tmp/current.png'));assert.equal(p.data.shareOpen,false);
});
test('share preview closed or replaced during module loading cannot mount an outdated bitmap',async()=>{
 environment();const p=host('pages/journal');p._active=true;p._shareSnapshot=journal();p.data.shareOpen=true;let ready,calls=0;
 p.loadJournalShare=()=>new Promise(resolve=>ready=resolve);const task=p.renderSharePreview();p.closeShare();ready({preview:async()=>{calls++;return '/tmp/wrong.png';}});await task;
 assert.equal(calls,0);assert.equal(p.data.shareBitmap,'');
});
test('image sharing sends the chosen page to the post draft without changing the journal',async t=>{
 environment();const p=host('pages/journal'),d=journal(),model=build('services/journal-model');
 t.mock.method(model,'readJournals',()=>[d]);const before=JSON.stringify(d);p._active=true;p.data.shareOpen=true;p.data.sharePageIndex=1;p._shareBefore=model.journalFingerprint(d);
 let rendered,saved;const bitmap=build('services/journal-bitmap'),drafts=build('services/post-draft');
 t.mock.method(bitmap,'journalBitmap',async(_page,_selector,source)=>{rendered=source;return '/tmp/page2.png';});
 t.mock.method(drafts,'savePostDraft',async draft=>{saved=draft;return {...draft,id:'post-draft'};});wx.switchTab=()=>{};
 await build('journal/services/shelf-share').shareImage(p,d.id,1);
 assert.ok(rendered.elements.some(e=>e.text==='第二页的文字'));assert.equal(saved.images[0].label,d.title+' · 第 2 页');assert.equal(JSON.stringify(d),before);
});
function windowEnvironment(){environment();let height=814;wx.getWindowInfo=()=>({windowWidth:365,windowHeight:height,screenHeight:814,screenTop:0,statusBarHeight:24,safeArea:{bottom:790}});wx.getMenuButtonBoundingClientRect=()=>({top:30,bottom:62});wx.pageScrollTo=()=>{};wx.nextTick=f=>f();return value=>height=value;}
test('compose keyboard owns the viewport, survives shrink-before-event and rejects a late reopen',()=>{
 const resize=windowEnvironment(),p=host('pages/community');p._visible=true;p.data.view='compose';p.resizeFeed();const full=p.data.feedHeight;
 p.composeFocus(tap('key','body'));resize(514);p.composeKeyboardChanged({detail:{height:300}});
 assert.ok(p.data.feedHeight<full);assert.ok(p.data.feedHeight>300);assert.equal(p.data.composeScrollTarget,'compose-input-body');assert.equal(p.data.title,'');
 p.composeBlur();p.composeKeyboardChanged({detail:{height:0}});const closed=p.data.feedHeight;p.composeKeyboardChanged({detail:{height:300}});assert.equal(p.data.composeKeyboard,0);assert.equal(p.data.feedHeight,closed);
});
test('reply keyboard anchors below custom chrome and pending replies stay distinct from public totals',()=>{
 windowEnvironment();const p=host('field/hub');let scroll;wx.pageScrollTo=options=>scroll=options;p._closed=false;
 p.replyInputFocus();p.replyKeyboardChanged({detail:{height:300}});assert.equal(p.data.replyKeyboard,300);assert.equal(scroll.selector,'.reply-input');assert.ok(scroll.offsetTop<0);
 p.blurReply();p.replyKeyboardChanged({detail:{height:0}});p.replyKeyboardChanged({detail:{height:300}});assert.equal(p.data.replyKeyboard,0);
 const reply=p.replyView([{id:'one',body:'等待审核',publicName:'我',status:'pending',created:'2026-12-16T00:00:00Z'}]);assert.equal(reply.replyPendingCount,1);
});
test('a cancelled reference-photo lookup cannot replace an existing credit when its response arrives late',async t=>{
 environment();const p=host('components/guide-card',true);p.data.birdId='bird';p.data._alive=true;p.data.photo={id:'kept',credit:'author'};let finish;
 t.mock.method(build('services/community'),'api',()=>new Promise(resolve=>finish=resolve));const task=p.findPhoto();assert.equal(p.data.busy,true);p.cancelReference();finish({photo:{id:'late'}});await task;
 assert.equal(p.data.photo.id,'kept');assert.equal(p.data.busy,false);assert.match(p.data.notice,/停止等待/);
});
