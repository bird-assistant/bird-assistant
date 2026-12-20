const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,host,build,tap}=require('./helpers/received-books.cjs');
const {profiles:referenceProfiles,stressProfiles}=require('../scripts/windows-04135.json');
const profiles=[...referenceProfiles,...stressProfiles];
const layout=build('services/journal-workspace'), model=build('services/journal-model');

function device(id){
 const p=profiles.find(p=>p.id===id);
 wx.getWindowInfo=()=>({windowWidth:p.width,windowHeight:p.height,screenHeight:p.height,statusBarHeight:p.statusBarHeight,safeArea:{bottom:p.height-p.safeBottom}});
 wx.getMenuButtonBoundingClientRect=()=>({left:p.width-96,top:p.statusBarHeight+6,bottom:p.statusBarHeight+38});
 return p;
}
function editor(){
 environment();device('pura');
 const p=host('journal/editor');p._active=true;p.scheduleSave=()=>{};
 p._catalog=[0,1,2,3].map(i=>({id:'p'+i,src:'/user/photo-'+i+'.jpg',source:'album',label:'素材',width:960,height:640,selected:true,persisted:true,sample:false}));
 p.setData({assets:p._catalog,view:'setup',ratio:'4:3',style:'minimal',title:'冬日湖边',detailPages:true,flowHeight:710,journalWindowWidth:400,editorHeight:806,scale:.36,stageWidth:368});
 return p;
}

test('editor keeps both rails, a usable stage and the gesture inset in the phone matrix',()=>{
 for(const {id,width,height,statusBarHeight,safeBottom} of profiles){
  const h=height-statusBarHeight-44,w=layout.journalWorkspace(width,h);
  const box=layout.journalEditorPanes(h,1200,w.editorSplit,false,safeBottom);
  assert.ok(box.controlsHeight>=245+safeBottom,id);assert.ok(box.stageHeight>=120,id);
  assert.ok(Math.abs(box.stageHeight+layout.editorChrome(h)+(w.editorSplit?0:box.controlsHeight)-h)<.01,id);
 }
 for(const width of [639,640,667,690,699,700,1080])for(const h of [269,270,379,380,500,810]){
  const v=layout.journalWorkspace(width,h);
  assert.equal(v.editorSplit,width>=640&&h>=270);
  assert.equal(v.journalSplit,width>=700&&h>=380);
  if(v.editorSplit)assert.equal(v.editorPaneWidth+v.inspectorWidth,width);
 }
});

test('resize between panes discards an old pan and retains paper, saved strokes and selection',()=>{
 const p=editor(),doc=p.starterDocument();
 doc.strokes=[{id:'s1',tool:'marker',color:'#285b49',width:12,softness:.6,points:[[20,50],[45,80]]}];
 const selectedId=doc.elements.find(e=>e.type==='photo').id;
 p.setData({doc,view:'editor',selectedId,inspectorTab:'element',overview:false});
 p.resizeEditor();
 const before=structuredClone(p.data.doc);
 p.panStart({touches:[{clientX:11,clientY:15}]});assert.ok(p._pan);
 device('hw-open');p.onResize();
 assert.equal(p.data.editorSplit,true);assert.equal(p._pan,null);assert.equal(p.data.selectedId,selectedId);
 const position=[p.data.focusX,p.data.focusY];
 p.panMove({touches:[{clientX:200,clientY:220}]});assert.deepEqual([p.data.focusX,p.data.focusY],position);
 assert.deepEqual(p.data.doc,before);
 p.setData({inspectorTab:'ink',selectedId:'',overview:true});
 device('hw-compact');p.onResize();assert.equal(p.data.editorSplit,false);
 assert.ok(p.data.doc.height*p.data.drawScale<=p.data.stageHeight+.01);
 assert.deepEqual(p.data.doc,before);
});

test('first reader frame reserves playback and the bottom inset before measurements arrive',()=>{
 environment();const p=host('journal/reader'),doc=model.makeJournal([],'初雪','3:4');
 p._document=doc;
 for(const window of profiles){
  const {height,statusBarHeight,safeBottom}=device(window.id);p.resize();
  assert.equal(p.data.readerHeight,height-statusBarHeight-44);
  assert.ok(p.data.stageHeight+252+safeBottom<=p.data.readerHeight);
 }
 device('ios-island');p.resize();const initial=p.data.stageHeight;
 doc.elements.push(model.element('audio',{src:'/user/call.mp3',persisted:true,media:{version:1,title:'水岸',duration:12,start:2,end:10,loop:false,muted:false,format:'mp3'}}));
 p.project(false);
 assert.equal(p.data.mediaCount,1);assert.equal(p.data.stageHeight,initial-52);
 assert.ok(p.data.pageHeight<=p.data.stageHeight-32);
});

test('new reader measurement wins after resize, hide and a delayed native callback',()=>{
 environment();device('pura');const p=host('journal/reader');p._active=true;
 const callbacks=[];wx.nextTick=fn=>fn();wx.createSelectorQuery=()=>({in(){return this},select(){return this},boundingClientRect(){return this},exec(fn){callbacks.push(fn)}});
 const bounds=n=>[{height:n},{height:78},null,{height:58},{height:116},null];
 p.resize();p.measureStage();device('ios-island');p.onResize();p.measureStage();
 callbacks[1](bounds(740));assert.equal(p.data.stageHeight,454);
 callbacks[0](bounds(806));assert.equal(p.data.stageHeight,454);
 p.measureStage();p.onHide();p._active=true;device('hw-nova');p.resize();
 const current=p.data.stageHeight;callbacks[2](bounds(700));assert.equal(p.data.stageHeight,current);
 p.measureStage();callbacks[3]([{height:300},null]);assert.equal(p.data.stageHeight,current);
 p.measureStage();p.onUnload();callbacks[4](bounds(800));assert.equal(p.data.stageHeight,current);
});

test('a malformed successful HTTP body retains the draft, and new inputs clear the old retry',async t=>{
 const p=editor(),ai=build('services/journal-ai');p.persistDraft=async()=>true;
 p.projectSetup();await p.generateFromPhotos();
 const original=structuredClone(p.data.doc),compact=[];
 ai.installJournalAiTransport({generate:input=>{
  compact.push(!!JSON.parse(input.prompt).compact);
  return {cancel(){},result:Promise.resolve({version:1,requestId:input.requestId,title:'样本',body:'湖面有水鸟。',design:{style:'nature',variant:1},captions:[{id:'unexpected',text:'错误编号'}]})};
 }});
 t.after(()=>ai.installJournalAiTransport(null));
 for(const change of [()=>p.prompt({detail:{value:'写短一点'}}),()=>p.aiPhoto(tap('id',p.data.aiPhotos[0].id)),()=>p.aiPhotosAll()]){
  await p.prepareAi();assert.equal(p.data.aiRetry,true);assert.equal(p.data.aiScroll,'ai-validation');
  assert.match(p.data.error,/原稿.*照片.*反馈编号/);change();
  assert.equal(p.data.aiRetry,false);assert.equal(p.data.aiScroll,'');assert.equal(p.data.aiPagePreview,null);
 }
 assert.deepEqual(compact,[false,false,false]);assert.deepEqual(p.data.doc,original);
});

test('offline display replay strips device strings and keeps window coordinates and header height',()=>{
 const {displayWindow}=require('../scripts/display-window.cjs');
 const {windowHeader,windowSafeInsets}=build('services/layout');
 environment();
 const info={windowWidth:360,windowHeight:780,screenWidth:360,screenHeight:792,screenTop:12,
   statusBarHeight:44,safeArea:{left:0,right:360,top:44,bottom:768}};
 wx.getWindowInfo=()=>info;
 wx.getMenuButtonBoundingClientRect=()=>({left:264,top:53,bottom:85});
 wx.getDeviceInfo=()=>({brand:'private-device',model:'../../not-a-path'});
 const report=build('field/services/display-report').displayReport('dark');
 const p=displayWindow(report,310);
 assert.deepEqual(p,{id:'local-window',width:360,height:780,statusBarHeight:32,safeLeft:0,safeRight:0,
   safeBottom:24,ime:310,headerHeight:82,capsuleHeight:32,capsuleGap:9});
 assert.equal(displayWindow(report).ime,304);
 const local={windowWidth:p.width,windowHeight:p.height,statusBarHeight:p.statusBarHeight,
   safeArea:{left:p.safeLeft,right:p.width-p.safeRight,bottom:p.height-p.safeBottom}};
 const top=p.statusBarHeight+p.capsuleGap;
 assert.equal(windowHeader(local,{left:p.width-96,top,bottom:top+p.capsuleHeight}).headerHeight,report.headerHeight);
 assert.deepEqual(windowSafeInsets(local),report.insets);
 const split=displayWindow({...report,window:{...report.window,screenTop:68},headerHeight:44,insets:{bottom:0,left:0,right:0}});
 assert.equal(split.statusBarHeight,0);assert.equal(split.safeBottom,0);
 assert.throws(()=>displayWindow({...report,schema:'other'}),/bird-display/);
 assert.throws(()=>displayWindow({...report,window:{...report.window,width:'360'}}),/width/);
 assert.throws(()=>displayWindow({...report,insets:{bottom:-5}}),/bottom/);
 assert.throws(()=>displayWindow({...report,headerHeight:1000}),/headerHeight/);
 assert.throws(()=>displayWindow(report,800),/keyboard/);
});
