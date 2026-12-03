const {test}=require('node:test'),assert=require('node:assert/strict');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const model=require('../.test-build/services/journal-model.js');
const tap=id=>({currentTarget:{dataset:{id}}});
const touch=(id,resize=false)=>({touches:[{clientX:120,clientY:180}],currentTarget:{dataset:{id,...(resize?{resize:'yes'}:{})}}});
function fixture(t){
 t.mock.timers.enable({apis:['setTimeout']});const stored=new Map();
 global.wx={canIUse:()=>false,nextTick:f=>f(),pageScrollTo(){},
  getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24,pixelRatio:3}),
  getMenuButtonBoundingClientRect:()=>({left:290,top:30,bottom:62}),
  getStorageSync:k=>structuredClone(stored.get(k)||''),setStorageSync:(k,v)=>stored.set(k,structuredClone(v)),
  getFileSystemManager:()=>({unlink(){}})};
 let definition;global.Page=d=>definition=d;const file=require.resolve('../.test-build/journal/editor/index.js');delete require.cache[file];require(file);
 const page={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();},getTabBar:()=>({setData(){}})};
 for(const[key,value]of Object.entries(definition))if(key!=='data')page[key]=typeof value==='function'?value.bind(page):structuredClone(value);
 registerPage(page);page.onLoad();page._active=true;
 const doc=model.makeJournal([{id:'photo',src:'/assets/samples/field-0.png',sample:true,label:'Photo',selected:true}],'Selection check');
 doc.elements.push(model.element('leaf',{x:42,y:70,w:35,h:40}));page.openDocument(doc,false);
 return page;
}
test('canvas touch selection opens element tools even when no later tap event arrives',t=>{
 const p=fixture(t);
 for(const kind of ['photo','text','leaf'])for(const resize of [false,true]){
  p.background();const item=p.data.doc.elements.find(e=>e.type===kind),before=model.journalFingerprint(p.data.doc),history=p._past.length;
  p.dragStart(touch(item.id,resize));
  assert.equal(p.data.selectedId,item.id);assert.equal(p.data.inspectorTab,'element');assert.equal(p.data.backgroundSelected,false);
  p.dragEnd();assert.equal(p.data.inspectorTab,'element');assert.equal(model.journalFingerprint(p.data.doc),before);
  assert.equal(p._past.length,history,'selection without movement must not add an undo entry');
 }
});
test('a manual page-tab choice survives refresh; touching the object again returns to element tools',t=>{
 const p=fixture(t),item=p.data.doc.elements.find(e=>e.type==='text');
 p.select(tap(item.id));p.inspector(tap('page'));p.refresh();assert.equal(p.data.inspectorTab,'page');
 p.dragStart(touch(item.id));p.dragEnd();t.mock.timers.tick(140);assert.equal(p.data.inspectorTab,'element');
 p.background();assert.equal(p.data.selectedId,'');assert.equal(p.data.inspectorTab,'page');
});
test('full-journal view opens page tools and preserves selection for returning to element tools',t=>{
 const p=fixture(t),item=p.data.doc.elements.find(e=>e.type==='text');
 p.select(tap(item.id));p.toggleOverview();assert.equal(p.data.overview,true);assert.equal(p.data.selectedId,item.id);assert.equal(p.data.inspectorTab,'page');
 p.toggleOverview();assert.equal(p.data.overview,false);assert.equal(p.data.selectedId,item.id);assert.equal(p.data.inspectorTab,'element');
 p.toggleOverview();
 p.dragStart(touch(item.id));p.dragEnd();assert.equal(p.data.overview,false);assert.equal(p.data.inspectorTab,'element');assert.equal(p.data.selectedId,item.id);
});
test('a stale canvas touch cannot select a missing element or disturb the current module',t=>{
 const p=fixture(t),before={selectedId:p.data.selectedId,inspectorTab:p.data.inspectorTab};
 assert.doesNotThrow(()=>p.dragStart(touch('removed-element')));
 assert.deepEqual({selectedId:p.data.selectedId,inspectorTab:p.data.inspectorTab},before);assert.equal(p._drag,null);
});
