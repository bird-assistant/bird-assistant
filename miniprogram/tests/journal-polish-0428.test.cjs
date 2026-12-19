const {test}=require('node:test');
const assert=require('node:assert/strict');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const model=require('../.test-build/services/journal-model.js');
const workspace=require('../.test-build/services/journal-workspace.js');
const appearance=require('../.test-build/services/journal-appearance.js');
const {journalThumbnail}=require('../.test-build/services/journal-thumbnail.js');
const {renderJournal}=require('../.test-build/services/journal-render.js');
const network=require('../.test-build/services/writing-network.js');
const tap=(id,extra={})=>({currentTarget:{dataset:{id,...extra}}});
function page(t){
 t.mock.timers.enable({apis:['setTimeout']});let size={windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24,pixelRatio:3};
 global.wx={canIUse:()=>false,getWindowInfo:()=>size,getMenuButtonBoundingClientRect:()=>({left:size.windowWidth-100,top:30,bottom:62}),getStorageSync:()=>'',setStorageSync(){},nextTick:f=>f(),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};
 let def;global.Page=v=>def=v;const file=require.resolve('../.test-build/journal/editor/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(def.data),setData(v){Object.assign(this.data,v);},getTabBar:()=>({setData(){}})};
 for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 registerPage(p);p.onLoad();p._active=true;return {p,resize(w,h){size={...size,windowWidth:w,windowHeight:h,screenHeight:h};p.onResize();}};
}
test('both outer paper edges recede, and a swipe still reaches the neighboring front pose',()=>{
 for(const side of [-1,1]){const pose=workspace.journalDeckPose(side,0,220),angle=Number(pose.match(/rotateY\(([-.\d]+)deg/)[1]);const outerZ=-side*100*Math.sin(angle*Math.PI/180),innerZ=side*100*Math.sin(angle*Math.PI/180);assert.ok(outerZ<innerZ);}
 assert.equal(workspace.journalDeckPose(1,-220,220),workspace.journalDeckPose(0,0,220));
});
test('selection grows phone tools, focuses moderately, and the overview button returns to width-fit editing',t=>{
 const {p}=page(t);for(const ratio of ['3:4','1:1','4:3']){
  const doc=model.makeJournal([],'Keep',ratio);p.openDocument(doc,true);assert.equal(p.data.paperScale,1);assert.ok(p.data.stageWidth<=390-32);const before=structuredClone(p.data.doc),normal=p.data.controlsHeight;
  p.toggleOverview();assert.ok(p.data.paperScale<=1);p.select(tap(doc.elements[1].id));assert.equal(p.data.overview,false);assert.equal(p.data.paperScale,1.08);assert.ok(p.data.controlsHeight>=normal);assert.ok(p.data.controlsHeight<844*.5);assert.ok(p.data.focusY>=0);
  p.toggleOverview();assert.ok(p.data.shownHeight<=p.data.stageHeight+.01);p.toggleOverview();assert.equal(p.data.paperScale,1.08);assert.deepEqual(p.data.doc,before);
 }
});
test('portrait focus keeps the inspector, landscape expansion restores tools on ratio change and fold',t=>{
 const {p,resize}=page(t);p.openDocument(model.makeJournal([],'Portrait'),true);resize(1108,776);const width=p.data.editorPaneWidth;p.toggleEditorFocus();assert.equal(p.data.editorFocus,false);assert.equal(p.data.editorPaneWidth,width);
 p.applyRatio('4:3');p.toggleEditorFocus();assert.equal(p.data.editorFocus,true);p.applyRatio('3:4');assert.equal(p.data.editorFocus,false);assert.ok(p.data.editorPaneWidth<1108);resize(390,844);assert.equal(p.data.journalSplit,false);
});
test('font, ink, alignment and opacity survive an undoable edit and appear in thumbnails and export',async t=>{
 const {p}=page(t);const doc=model.makeJournal([],'Appearance');doc.paper='plain';doc.elements=doc.elements.filter(e=>e.type==='text');p.openDocument(doc,true);const id=doc.elements[1].id;p.select(tap(id));
 for(const[key,value]of [['font','brush'],['color','#a45c45'],['textAlign','center'],['opacity','.6'],['bold','yes']])p.appearance(tap('',{key,value}));
 assert.equal(p.data.selected.font,'brush');assert.equal(p.data.selected.textAlign,'center');assert.equal(p.data.selected.bold,true);assert.equal(p.data.selected.opacity,.6);assert.ok(model.validJournal(p.data.doc));
 const preview=journalThumbnail(p.data.doc).elements.find(e=>e.id===id);assert.match(preview.style,/opacity:0.6/);assert.match(preview.rows[0].style,/text-align:center/);
 const painted=[],ctx={save(){},restore(){},translate(){},rotate(){},fillRect(){},fillText(text,x,y){painted.push({text,x,y,font:this.font,align:this.textAlign,alpha:this.globalAlpha,color:this.fillStyle});}};
 await renderJournal({getContext:()=>ctx},p.data.doc);const line=painted.find(e=>e.text==='Appearance');assert.ok(line.font.includes(appearance.journalFallbackFamily('brush')));assert.equal(line.align,'center');assert.equal(line.x,0);assert.equal(line.alpha,.6);assert.equal(line.color,'#a45c45');
 p.undo();assert.equal(!!p.data.selected.bold,false);p.redo();assert.equal(p.data.selected.bold,true);
});
test('duplicating an element retains its original and changes document history once',t=>{
 const {p}=page(t);p.openDocument(model.makeJournal([],'Original'),true);const original=structuredClone(p.data.doc.elements[1]);p.select(tap(original.id));const count=p.data.doc.elements.length,history=p._past.length;p.duplicateElement();assert.equal(p.data.doc.elements.length,count+1);assert.equal(p._past.length,history+1);assert.notEqual(p.data.selectedId,original.id);assert.deepEqual(p.data.doc.elements.find(e=>e.id===original.id),original);p.undo();assert.equal(p.data.doc.elements.length,count);
});
test('local writing diagnostics inspect the configured helper without sending any draft, photo or model request',async()=>{
 const calls=[];global.wx={getDeviceInfo:()=>({platform:'devtools'}),getStorageSync:()=>true,request(o){calls.push(o);if(o.url.endsWith('/dev/writing/session'))o.success({statusCode:200,data:{access_token:'short-local-session',expires_in:600}});else o.success({statusCode:200,data:{version:1,configured:true,textModel:'qwen-plus',imageModel:'qwen3-vl-plus'}});}};
 const result=await network.inspectWritingConnection();assert.equal(result.textModel,'qwen-plus');assert.equal(result.name,'本机联调写作');assert.equal(calls.length,2);assert.ok(calls.every(o=>o.data===undefined));assert.ok(calls.every(o=>!o.url.endsWith('/suggestions')));
});
test('phones ignore a desktop-local flag and a hosted missing route is diagnosed before any generation',async()=>{
 global.wx={getDeviceInfo:()=>({platform:'android'}),getStorageSync:()=>true,request(o){assert.equal(o.method,'GET');o.success({statusCode:404,data:{}});}};assert.equal(network.usesLocalWriting(),false);
 await assert.rejects(network.writingReadiness('https://example.invalid','session'),e=>e.code==='NOT_DEPLOYED'&&/业务服务/.test(e.message));
});
test('the session renderer replaces a stale bitmap once without persisting a temporary file',async t=>{
 const {p}=page(t),shelf=require('../.test-build/services/journal-shelf.js'),doc=model.makeJournal([],'Cached');for(const e of doc.elements)if(e.type==='text')e.font='sans';
 const row={id:doc.id,title:doc.title,ratio:doc.ratio,updatedAt:doc.updatedAt,revision:'current',thumbnail:'old.png',thumbnailHeight:1440};
 const stored=new Map([[shelf.JOURNAL_SHELF_KEY,{version:1,rows:[structuredClone(row)]}],['bird-assistant.journal.preview.v1.'+doc.id,doc]]);let renders=0;
 const ctx={scale(){},fillRect(){},save(){},restore(){},translate(){},rotate(){},fillText(){},drawImage(){}};
 const canvas={getContext:()=>ctx,createImage(){return {width:240,height:240,set src(value){this.onload();}};}};
 const query={in(){return this;},select(){return this;},fields(){return this;},node(){return this;},exec(fn){fn([{node:canvas,width:1,height:1}]);}};
 Object.assign(global.wx,{env:{USER_DATA_PATH:'wxfile://user'},getStorageSync:k=>structuredClone(stored.get(k)||''),setStorageSync:(k,v)=>stored.set(k,structuredClone(v)),createSelectorQuery:()=>query,canvasToTempFilePath(o){renders++;o.success({tempFilePath:'wxfile://temp'});},getFileSystemManager:()=>({accessSync(){},copyFile(o){o.success({});},unlink(){}})});
 p._documents=[structuredClone(row)];p.data.libraryRows=[row];p.data.deckSlots=[{...row,index:0}];p.data.deckIndex=0;p.data.deckThumbnails={[doc.id]:'old.png'};
 await p.prepareDeckThumbnail();assert.equal(renders,1);assert.equal(p._documents[0].thumbnailRenderer,shelf.JOURNAL_PREVIEW_RENDERER);assert.equal(p.data.deckThumbnails[doc.id],'wxfile://temp');assert.deepEqual(shelf.readJournalShelf()[0],row);await p.prepareDeckThumbnail();assert.equal(renders,1);
});
