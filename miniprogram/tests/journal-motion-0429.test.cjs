const {test}=require('node:test');
const assert=require('node:assert/strict');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const {journalDeckGeometry,journalDeckLayout,journalDeckPose}=require('../.test-build/services/journal-workspace.js');
const {paperDeletePose}=require('../.test-build/services/paper-gesture.js');
const {elasticTabStyle}=require('../.test-build/services/elastic-tabs.js');
const model=require('../.test-build/services/journal-model.js');
function page(t){
 t.mock.timers.enable({apis:['setTimeout','Date']});
 global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({left:290,top:30,bottom:62}),getStorageSync:()=>'',setStorageSync(){},nextTick:f=>f(),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};
 let def;global.Page=v=>def=v;const file=require.resolve('../.test-build/pages/journal/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(def.data),setData(v,done){Object.assign(this.data,v);done?.();}};
 for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 registerPage(p);p._active=true;return p;
}
test('adjoining prism faces share the same 3D seam, including its full height, throughout a swipe',()=>{
 for(const w of [240,327,390,940,1108])for(const h of [160,320,600]){
  const m=journalDeckLayout(w,h),pitch=m.deckPitch;
  for(const fraction of [-1,-.75,-.5,0,.25,.5,1])for(const slot of [-1,0]){
   const a=journalDeckGeometry(slot,pitch*fraction,pitch),b=journalDeckGeometry(slot+1,pitch*fraction,pitch),half=a.width/2;
   const right=[a.x+half*Math.cos(a.angle),a.z-half*Math.sin(a.angle)],left=[b.x-half*Math.cos(b.angle),b.z+half*Math.sin(b.angle)];
   assert.ok(Math.abs(right[0]-left[0])<1e-8);assert.ok(Math.abs(right[1]-left[1])<1e-8);
   for(const y of [-m.deckPreviewHeight/2,m.deckPreviewHeight/2])assert.ok(Math.abs(y*1000/(1000-right[1])-y*1000/(1000-left[1]))<1e-8);
  }
  assert.equal(journalDeckPose(1,-pitch,pitch),journalDeckPose(0,0,pitch));
 }
});
test('a short hold does not arm sharing or deletion; one second does',t=>{
 const p=page(t);p.data.libraryRows=[{id:'keep'}];p.data.deckIndex=0;
 p.deckTouchStart({touches:[{clientX:190,clientY:400}],currentTarget:{dataset:{id:'keep'}}});
 t.mock.timers.tick(999);assert.equal(p.data.paperArmedId,'');t.mock.timers.tick(1);assert.equal(p.data.paperArmedId,'keep');assert.equal(p.data.paperPhase,'armed');
});
test('home sharing keeps the paper hidden until dismissal, then restores it through the return phase',t=>{
 const p=page(t),doc=model.makeJournal([],'Keep my journal');p.data.doc=doc;p.data.view='home';
 p.shareJournal({currentTarget:{dataset:{id:doc.id}}});assert.equal(p.data.shareOpen,true);assert.equal(p.data.paperPhase,'hidden');assert.equal(p.data.paperVisualId,doc.id);
 p.onResize();assert.equal(p.data.paperPhase,'hidden');assert.equal(p.data.paperVisualId,doc.id);t.mock.timers.tick(2000);assert.equal(p.data.paperPhase,'hidden');assert.equal(p.data.doc.id,doc.id);
 p.closeShare();assert.equal(p.data.shareOpen,false);assert.equal(p.data.paperPhase,'returning');t.mock.timers.tick(339);assert.equal(p.data.paperPhase,'returning');t.mock.timers.tick(1);assert.equal(p.data.paperPhase,'');assert.equal(p.data.paperVisualId,'');
});
test('deletion arrives at the measured bin mouth instead of stopping at a fixed 116px',()=>{
 assert.match(paperDeletePose(1,-87,294),/translateX\(-87px\) translateY\(294px\)/);assert.ok(Math.abs(Number(paperDeletePose(1,-87,294).match(/scale\(([^)]+)\)/)[1])-.08)<1e-8);
 assert.match(paperDeletePose(0,-87,294),/translateX\(0px\) translateY\(0px\)/);
});
test('bin geometry is read after the armed view renders, and its actual mouth determines both landing axes',t=>{
 const p=page(t),pending=[];let queried=0;
 p.setData=(v,done)=>{Object.assign(p.data,v);if(done)pending.push(done);};
 p.data.libraryRows=[{id:'keep'}];p._paperTouch={id:'keep',active:false,started:Date.now()-1000,x:200,y:400,lastX:200,lastY:400};
 const chain={select(){return this;},boundingClientRect(){return this;},exec(fn){queried++;fn([{bottom:150},{bottom:190},{left:100,top:200,width:250,height:400},{left:180,top:670,width:42,height:39}]);}};
 global.wx.createSelectorQuery=()=>chain;
 p.startDeckGesture({currentTarget:{dataset:{id:'keep'}}});assert.equal(queried,0);assert.equal(pending.length,1);pending[0]();assert.equal(queried,1);assert.equal(p._paperDeleteX,-24);assert.equal(p._paperDeleteY,242);
});
test('a tab crossing two modules stretches to cover the path then settles to one cell in either direction',()=>{
 assert.equal(elasticTabStyle(0,2,3),elasticTabStyle(2,0,3));assert.match(elasticTabStyle(0,2,3),/width:calc\(100% - 8px\)/);
 assert.match(elasticTabStyle(0,2,3,true),/left:calc\(66\.666/);assert.match(elasticTabStyle(2,0,3,true),/left:calc\(0%/);
});
