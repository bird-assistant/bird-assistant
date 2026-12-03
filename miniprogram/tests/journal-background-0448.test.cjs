const {test}=require('node:test');
const assert=require('node:assert/strict');
const bg=require('../.test-build/services/journal-background.js');
const m=require('../.test-build/services/journal-model.js');
const {journalThumbnail}=require('../.test-build/services/journal-thumbnail.js');
const {renderJournal}=require('../.test-build/services/journal-render.js');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
function page(t){
 t.mock.timers.enable({apis:['setTimeout']});global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:360,windowHeight:780,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({left:260,top:30,bottom:62}),getStorageSync:()=>'',setStorageSync(){},nextTick:f=>f(),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};
 let def;global.Page=d=>def=d;const file=require.resolve('../.test-build/journal/editor/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(def.data),setData(v){Object.assign(this.data,v);},getTabBar:()=>({setData(){}})};for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);registerPage(p);p.onLoad();p._active=true;
 const d=m.makeJournal([],'Background test');d.paper='plain';p.openDocument(d,true);return p;
}
test('cover crop stays in bounds through all page ratios, pan extremes and pinch focal points',()=>{
 for(const [w,h]of [[900,1200],[900,900],[1200,900]])for(const [iw,ih]of [[4000,1000],[1000,4000],[1000,1000]]){
  let b=bg.newJournalBackground('/user/background.jpg',iw,ih,true);
  for(const zoom of [1,1.4,3])for(const dx of [-10000,0,10000]){
   b=bg.transformBackground(b,w,h,dx,-dx,zoom,{x:w*.2,y:h*.7});const c=bg.backgroundProjection({width:w,height:h,backgroundImage:b});
   assert.ok(c.sourceX>=0&&c.sourceY>=0);assert.ok(c.sourceX+c.sourceW<=iw+.001&&c.sourceY+c.sourceH<=ih+.001);assert.ok(c.imageW>=w-.001&&c.imageH>=h-.001);assert.ok(bg.validJournalBackground(b));
  }
 }
});
test('cancel does not edit the journal; apply, remove, undo and redo retain the original background and tonal settings',t=>{
 const p=page(t),before=m.journalContent(p.data.doc),b=bg.newJournalBackground('/user/back.jpg',1600,1200,true);
 p.editBackground(b);p.adjustBackground({currentTarget:{dataset:{key:'darken'}},detail:{value:.3}});p.cancelBackground();assert.deepEqual(m.journalContent(p.data.doc),before);
 p.editBackground(b);p.adjustBackground({currentTarget:{dataset:{key:'lighten'}},detail:{value:.4}});p.applyBackground();assert.equal(p.data.doc.backgroundImage.lighten,.4);assert.ok(m.validJournal(p.data.doc));
 p.removeBackground();assert.equal(p.data.doc.backgroundImage,undefined);p.undo();assert.equal(p.data.doc.backgroundImage.src,b.src);assert.equal(p.data.doc.backgroundImage.lighten,.4);p.undo();assert.equal(p.data.doc.backgroundImage,undefined);p.redo();assert.equal(p.data.doc.backgroundImage.lighten,.4);
});
test('malformed persisted background fields are rejected and original sources join the normal media lifecycle',()=>{
 const d=m.makeJournal([],'Validation');d.backgroundImage=bg.newJournalBackground('/user/bg.jpg',900,1200,true);
 assert.ok(m.validJournal(d));assert.equal(m.journalMedia(d)[0].src,'/user/bg.jpg');
 for(const patch of [{zoom:0},{cropX:101},{iw:NaN},{darken:2},{lighten:null},{textureOpacity:-1},{persisted:'yes'},{src:''}]){const value=structuredClone(d);Object.assign(value.backgroundImage,patch);assert.equal(m.validJournal(value),false,JSON.stringify(patch));}
});
test('thumbnail and Canvas use the same crop and tone/texture order without changing authored photos or text',async()=>{
 global.wx={};const d=m.makeJournal([],'Render');d.elements=[];d.paper='plain';d.backgroundImage={...bg.newJournalBackground('/user/bg.jpg',1600,900,true),zoom:1.6,cropX:20,cropY:70,darken:.3,lighten:.2,textureOpacity:0};
 const c=bg.backgroundProjection(d),thumb=journalThumbnail(d,240);assert.equal(thumb.backgroundLayer.sourceX,c.sourceX);assert.equal(thumb.backgroundLayer.sourceY,c.sourceY);
 const calls=[],stack=[],ctx={globalAlpha:1,fillStyle:'',fillRect(...v){calls.push(['fill',this.fillStyle,this.globalAlpha,...v]);},drawImage(_image,...v){calls.push(['image',...v]);},save(){stack.push(this.globalAlpha);},restore(){this.globalAlpha=stack.pop();}};
 const canvas={getContext:()=>ctx,createImage(){return {width:1600,height:900,set src(_v){this.onload();}};}};await renderJournal(canvas,d);
 assert.deepEqual(calls.find(x=>x[0]==='image').slice(1,5),[c.sourceX,c.sourceY,c.sourceW,c.sourceH]);assert.deepEqual(calls.filter(x=>x[0]==='fill').slice(-2).map(x=>x.slice(1,3)),[['#000',.3],['#fff',.2]]);assert.equal(ctx.globalAlpha,1);
});
test('a gallery picker completing after another document opens cannot change that document',async t=>{
 const p=page(t);let picker;wx.chooseImage=options=>picker=options;wx.getImageInfo=options=>options.success({width:800,height:600});
 p.chooseBackground();const newer=m.makeJournal([],'Other journal');p.openDocument(newer,true);await picker.success({tempFilePaths:['/tmp/late.jpg']});assert.equal(p.data.doc.id,newer.id);assert.equal(p.data.doc.backgroundImage,undefined);assert.equal(p.data.backgroundOpen,false);assert.equal(p.data.backgroundPicking,false);
});

test('an error from an old background cannot disable a newly selected one',t=>{
 const p=page(t);p.editBackground(bg.newJournalBackground('/user/new.jpg',800,600,true));
 p.backgroundFailed({detail:{src:'/user/old.jpg'}});assert.equal(p.data.backgroundError,'');p.backgroundFailed({detail:{src:'/user/new.jpg'}});assert.match(p.data.backgroundError,/不能读取/);p.applyBackground();assert.equal(p.data.doc.backgroundImage,undefined);
});

test('shelf preparation bounds background decoding and releases only the disposable derivative',async()=>{
 const d=m.makeJournal([],'Large background');d.elements=[];d.backgroundImage=bg.newJournalBackground('/user/original-bg.jpg',4000,3000,true);const before=structuredClone(d),deleted=[];
 global.wx={getImageInfo:o=>o.success({width:4000,height:3000}),compressImage:o=>{assert.equal(o.compressedWidth,640);assert.equal(o.compressedHeight,480);o.success({tempFilePath:'/tmp/bg-small.jpg'});},getFileSystemManager:()=>({unlink:o=>deleted.push(o.filePath)})};
 const prepared=await require('../.test-build/services/journal-shelf.js').prepareThumbnailDocument(d,640);assert.deepEqual(d,before);assert.equal(prepared.document.backgroundImage.src,'/tmp/bg-small.jpg');assert.equal(prepared.document.backgroundImage.iw,640);assert.equal(prepared.document.backgroundImage.ih,480);prepared.release();assert.deepEqual(deleted,['/tmp/bg-small.jpg']);
});
