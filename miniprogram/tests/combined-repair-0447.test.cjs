require('./helpers/app-dialog-host.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const {EditorViewport}=require('../.test-build/services/editor-viewport.js');
const {conversationPreview}=require('../.test-build/field/services/messaging-layout.js');
const {publicShareBody}=require('../.test-build/services/social-local.js');
const {adviceHeading}=require('../.test-build/travel/services/trip-advice.js');
const community=require('../.test-build/services/community.js');
const model=require('../.test-build/services/journal-model.js');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const tap=data=>({currentTarget:{dataset:data}});
function host(path){
 let definition;global.Page=d=>definition=d;const file=require.resolve('../.test-build/'+(path==='pages/journal'?'journal/editor':path)+'/index.js');delete require.cache[file];require(file);
 const page={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();},getTabBar:()=>({setData(){}})};
 for(const[key,value]of Object.entries(definition))if(key!=='data')page[key]=typeof value==='function'?value.bind(page):structuredClone(value);
 registerPage(page);return page;
}
function environment(){
 const stored=new Map(),listeners=new Set();let window={windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24,pixelRatio:3};
 global.wx={canIUse:()=>false,nextTick:fn=>fn(),pageScrollTo(){},setNavigationBarTitle(){},
  getWindowInfo:()=>window,getMenuButtonBoundingClientRect:()=>({left:290,top:30,bottom:62}),
  getStorageSync:k=>structuredClone(stored.get(k)||''),setStorageSync:(k,v)=>stored.set(k,structuredClone(v)),
  getFileSystemManager:()=>({unlink(){}}),onKeyboardHeightChange:fn=>listeners.add(fn),offKeyboardHeightChange:fn=>listeners.delete(fn)};
 return {listeners,resize(height){window={...window,windowHeight:height};},keyboard(height){for(const fn of listeners)fn({height});}};
}
test('fixed-editor keyboard avoidance handles overlay and already-resized Android windows exactly once',()=>{
 const full={windowHeight:844,screenHeight:844},resized={...full,windowHeight:524};
 for(const order of ['resize-first','keyboard-first']){
  const viewport=new EditorViewport();assert.equal(viewport.measure(full),844);viewport.focus(full);
  if(order==='resize-first')assert.equal(viewport.measure(resized),524);
  assert.equal(viewport.keyboardChanged(320,order==='resize-first'?resized:full),524);
  assert.equal(viewport.measure(resized),524);assert.equal(viewport.measure(full),524);
  viewport.blur();assert.equal(viewport.keyboardChanged(0,full),844);
 }
});
test('keyboard viewport recovers after rotation and after the keyboard closes while focus remains',()=>{
 const p=new EditorViewport();p.focus({windowHeight:800,screenHeight:844});
 assert.equal(p.keyboardChanged(300,{windowHeight:800,screenHeight:844}),500);
 assert.equal(p.measure({windowHeight:346,screenHeight:390}),46);
 assert.equal(p.keyboardChanged(0,{windowHeight:346,screenHeight:390}),346);
 p.blur();assert.equal(p.measure({windowHeight:760,screenHeight:804}),760);
 assert.equal(p.keyboardChanged(NaN,{windowHeight:760,screenHeight:804}),760);
});
test('keyboard resize keeps one text edit, the selected module and manual inspector scrolling',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const env=environment(),p=host('journal/editor');p.onLoad();
 const doc=model.makeJournal([{id:'sample',src:'/assets/samples/field-0.png',sample:true,label:'Photo',selected:true}],'Keyboard check');
 p.openDocument(doc,false);const text=p.data.doc.elements.find(e=>e.type==='text');p.select(tap({id:text.id}));
 const history=p._past.length;p.editorInputFocus({currentTarget:{id:'editor-field-title'}});
 p.text({currentTarget:{dataset:{key:'title'}},detail:{value:'Typing before keyboard'}});
 env.resize(524);p.onResize();env.keyboard(320);
 assert.equal(p.data.editorHeight,456);assert.equal(p.data.editorScrollTarget,'editor-field-title');assert.equal(p.data.inspectorTab,'element');
 p.onEditorScroll({detail:{scrollTop:160}});assert.equal(p._scrollTop,160);assert.equal(p._editorInputId,'editor-field-title');
 p.text({currentTarget:{dataset:{key:'title'}},detail:{value:'Typing after scroll'}});
 assert.equal(p._past.length,history,'keyboard layout must not split the undo transaction');
 p.editorInputBlur();assert.equal(p._past.length,history+1);assert.equal(p.data.selected.title,'Typing after scroll');
 env.resize(844);env.keyboard(0);assert.equal(p.data.editorHeight,776);
 p.persistDraft=async()=>true;p.onUnload();assert.equal(env.listeners.size,0);assert.equal(p._editorViewport,null);
});
test('forwarded content has the same readable preview in private, group and split conversation lists',()=>{
 environment();const body=publicShareBody({kind:'publication',id:'post_example',title:'冬日岸线'}),p=host('field/social');p.data.self='owner';
 assert.equal(conversationPreview({body,sender:'owner'},'owner'),'我：公开内容 · 冬日岸线');
 p.projectGroups([{id:'g',state:'joined',name:'Group',created:'2026-12-01T00:00:00Z',lastMessage:{body,sender:'peer',nickname:'Bird'}}]);
 assert.equal(p.data.groups[0].previewText,'Bird：公开内容 · 冬日岸线');
 p._rawInbox=[{peer:'peer',body,sender:'peer',created:'2026-12-01T00:00:00Z'}];p.projectInbox();
 assert.equal(p.data.inbox[0].previewText,'公开内容 · 冬日岸线');
});
test('truncated or invalid forwarded envelopes never leak JSON or internal IDs; drafts keep their own text',()=>{
 for(const value of ['[羽迹公开内容] {"id":"post_secret","title":"truncated','[羽迹公开内容] {bad json}']){
  assert.equal(conversationPreview({body:value},''),'公开内容');assert.equal(conversationPreview({excerpt:value},''),'公开内容');
 }
 const body=publicShareBody({kind:'publication',id:'post_example',title:'岸线'});
 assert.equal(conversationPreview({body,excerpt:'[草稿] My unfinished reply',hasDraft:true},''),'[草稿] My unfinished reply');
 assert.equal(conversationPreview({body,card:{kind:'journal',title:'My journal'}},''),'[手帐] My journal');
 assert.equal(conversationPreview({body:'Plain text'},''),'Plain text');
});
test('post-detail reactions animate both directions without duplicate requests or coupled pending state',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});environment();const p=host('field/hub');p.data.id='post_motion';p.data.record={id:'post_motion',liked:false,bookmarked:false,reactions:[],likes:2,hasLikes:true};
 const requests=[];t.mock.method(community,'api',(path,method)=>new Promise((resolve,reject)=>requests.push({path,method,resolve,reject})));
 const like=p.action(tap({op:'like'})),bookmark=p.action(tap({op:'bookmark'}));void p.action(tap({op:'like'}));
 assert.equal(requests.length,2);assert.deepEqual(p.data.reactionMotion,{like:'add',bookmark:'add'});
 requests[1].resolve({active:true});await bookmark;requests[0].resolve({active:true,likes:3});await like;
 assert.equal(p.data.record.liked,true);assert.equal(p.data.record.bookmarked,true);t.mock.timers.tick(560);
 const remove=p.action(tap({op:'like'}));assert.equal(p.data.reactionMotion.like,'release');assert.equal(requests[2].method,'DELETE');
 requests[2].resolve({active:false,likes:2});await remove;assert.equal(p.data.record.liked,false);assert.equal(p.data.record.bookmarked,true);
 const failed=p.action(tap({op:'bookmark'}));assert.equal(p.data.reactionMotion.bookmark,'release');requests[3].reject(new Error('offline'));await failed;
 assert.equal(p.data.record.bookmarked,true);assert.equal(p.data.reactionMotion.bookmark,'');assert.equal(p.data.reactionBusy.bookmark,false);
 p.onHide();assert.deepEqual(p.data.reactionMotion,{like:'',bookmark:''});
});
test('a late post reaction cannot update the next account or document',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});environment();const p=host('field/hub');p.data.id='old';p.data.record={liked:false,reactions:[]};
 let finish;t.mock.method(community,'api',()=>new Promise(resolve=>finish=resolve));
 const pending=p.react(tap({op:'like'}));p._generation++;p.data.id='new';p.data.record={title:'New document'};
 finish({active:true,likes:99});await pending;t.mock.timers.tick(600);assert.deepEqual(p.data.record,{title:'New document'});
});
test('a long trip headline is preserved as body text and cannot become an oversized paragraph heading',()=>{
 assert.deepEqual(adviceHeading('沿公共步道观察水鸟'),{title:'沿公共步道观察水鸟',lead:''});
 const long='请沿公共步道安静观察，'.repeat(12);assert.deepEqual(adviceHeading(long),{title:'这次的出行建议',lead:long});
 assert.deepEqual(adviceHeading(undefined),{title:'这次的出行建议',lead:''});
});
test('an empty preview cache cannot start a clear operation, while an index-only cache remains reclaimable',()=>{
 environment();let modal;global.wx.showModal=options=>modal=options;const p=host('personal/settings');
 p.data.cacheInfo={files:0,kilobytes:0,entries:0,protectedFiles:2};p.cleanPreviewCache();assert.equal(modal,undefined);
 p.data.cacheInfo={files:0,kilobytes:0,entries:1,protectedFiles:2};p.cleanPreviewCache();assert.match(modal.title,/清理/);
});
