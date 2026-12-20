const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const model=require('../.test-build/services/journal-model.js');
const shelf=require('../.test-build/services/journal-shelf.js');
const workspace=require('../.test-build/services/journal-workspace.js');
const {MapViewportWork}=require('../.test-build/travel/services/map-viewport-work.js');
function environment(){
 const storage=new Map(),reads=[],removed=[];
 global.wx={canIUse:()=>false,env:{USER_DATA_PATH:'wxfile://user'},getStorageSync:k=>{reads.push(k);return structuredClone(storage.has(k)?storage.get(k):'');},setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),removeStorageSync:k=>storage.delete(k),getStorageInfoSync:()=>({keys:[...storage.keys()]}),getFileSystemManager:()=>({statSync(){throw Error('ENOENT');},unlinkSync:path=>removed.push(path)}),getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24,pixelRatio:3}),getMenuButtonBoundingClientRect:()=>({left:290,top:30,bottom:62}),nextTick:f=>f(),pageScrollTo(){}};
 return {storage,reads,removed};
}
function journalPage(t,count=4){
 t.mock.timers.enable({apis:['setTimeout']});const state=environment();
 const rows=Array.from({length:count},(_,i)=>({id:'j'+i,title:'Journal '+i,ratio:['3:4','1:1','4:3'][i%3],createdAt:'2026-11-20T00:00:00Z',updatedAt:'2026-11-29T00:00:00Z',cover:'',revision:'revision'+i,thumbnail:'wxfile://user/journal-previews/j'+i+'.png',thumbnailHeight:1440,thumbnailRenderer:shelf.JOURNAL_PREVIEW_RENDERER}));
 state.storage.set(shelf.JOURNAL_SHELF_KEY,{version:1,rows});
 let definition;global.Page=value=>definition=value;const file=require.resolve('../.test-build/journal/editor/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();},getTabBar:()=>({setData(){}})};
 for(const[k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 registerPage(p);p.onLoad();p.onShow();return {...state,p,rows};
}
test('unchanged saves preserve the exact saved capture and content revision; real edits invalidate only that journal',()=>{
 const {storage,removed}=environment(),one=model.makeJournal([],'First'),two=model.makeJournal([],'Second');
 for(const doc of [one,two])shelf.updateJournalShelf(doc);
 const before=shelf.readJournalShelf();for(const row of before)shelf.saveJournalThumbnail(row.id,row.revision,'wxfile://user/journal-previews/'+row.id+'.png',1440);
 const original=shelf.readJournalShelf().find(row=>row.id===one.id),other=shelf.readJournalShelf().find(row=>row.id===two.id);
 const same={...structuredClone(one),updatedAt:'2026-11-30T12:00:00Z'};shelf.updateJournalShelf(same);
 let row=shelf.readJournalShelf().find(row=>row.id===one.id);assert.equal(row.thumbnail,original.thumbnail);assert.equal(row.revision,original.revision);assert.equal(row.updatedAt,same.updatedAt);assert.deepEqual(removed,[]);
 same.elements.find(e=>e.type==='text').text='A real content change';shelf.updateJournalShelf(same);row=shelf.readJournalShelf().find(row=>row.id===one.id);
 assert.equal(row.thumbnail,'');assert.notEqual(row.revision,original.revision);assert.deepEqual(removed,[original.thumbnail]);assert.deepEqual(shelf.readJournalShelf().find(row=>row.id===two.id),other);
 assert.equal(storage.has(model.JOURNAL_KEY),false,'the disposable cache never rewrites the authoritative journal collection');
});
test('200 warm swipes and tab returns never read authored pages, recreate layout previews or enter Canvas',async t=>{
 const {p,reads}=journalPage(t,120);let exports=0;global.wx.canvasToTempFilePath=()=>exports++;
 const paths=structuredClone(p.data.deckThumbnails);reads.length=0;
 for(let i=0;i<200;i++){p.projectDeck(1+i%118,true);p.moveDeck(-p.data.deckPitch*.4);p.projectDeck(1+i%118,true);assert.ok(p.data.deckSlots.length>=4&&p.data.deckSlots.length<=5);assert.deepEqual(p.data.deckPreviews,{});}
 await p.prepareDeckThumbnail();p.onHide();p.onShow();t.mock.timers.tick(6000);
 assert.equal(exports,0);assert.equal(reads.some(key=>key===model.JOURNAL_KEY||key.startsWith('bird-assistant.journal.preview.v1.')),false);assert.deepEqual(p.data.deckThumbnails,paths);assert.ok(!p._thumbTimer);
});
test('a mounted saved image remains decoded across an ordinary tab return',t=>{
 const {p}=journalPage(t);const id=p.data.deckCurrent.id,path=p.data.deckThumbnails[id];p.thumbnailLoaded({currentTarget:{dataset:{id,path}}});
 p.onHide();p.onShow();assert.equal(p.data.deckReady[id],path);
});
test('cold captures queue in idle time, while a warm library never queues resolution upgrades after a fold',t=>{
 const {p}=journalPage(t);let renders=0;p.prepareDeckThumbnail=()=>renders++;
 p.scheduleDeckThumbnail();t.mock.timers.tick(2000);assert.equal(renders,0);
 p.data.deckThumbnails.j0='';p.scheduleDeckThumbnail();t.mock.timers.tick(89);assert.equal(renders,0);t.mock.timers.tick(1);assert.equal(renders,1);
 p._paperTouch={};p.scheduleDeckThumbnail();t.mock.timers.tick(2000);assert.equal(renders,1);p._paperTouch=null;
});
test('three dots travel between interior journals, while the first and last focus their endpoint',()=>{
 for(const index of [0,1,7]){const dots=workspace.journalDeckDots(index,8);assert.equal(dots.filter(dot=>dot.visible).length,3);}
 const active=index=>workspace.journalDeckDots(index,8).find(dot=>dot.index===index);
 assert.match(active(0).style,/translateX\(-44px\)/);assert.match(active(7).style,/translateX\(44px\)/);assert.match(active(3).style,/translateX\(0px\)/);
 for(const index of [0,3,6]){const end=workspace.journalDeckDots(index,8,-100,100),next=workspace.journalDeckDots(index+1,8);for(const item of end.filter(dot=>dot.visible)){const target=next.find(dot=>dot.index===item.index);assert.equal(item.style,target.style);assert.equal(item.dotStyle,target.dotStyle);}}
 assert.match(active(0).dotStyle,/scale\(1.5\)/);assert.deepEqual(workspace.journalDeckDots(3,8,-10000,100),workspace.journalDeckDots(3,8,-100,100));
});
test('bookmark visibility persists and rerenders gold saved pins without refetching or changing sighting filters',()=>{
 const state=environment();let definition;global.Component=value=>definition=value;const file=require.resolve('../.test-build/travel/components/field-map/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(definition.data),...definition.methods,setData(v){Object.assign(this.data,v);}};
 definition.lifetimes.attached.call(p);const places=require('../.test-build/services/saved-places.js');places.savePlace({name:'My lake',address:'',latitude:40,longitude:116});
 p.data.scope=2;p.data.species='bird';p.data.period=3;p.data._groups=[];let calls=0;p.load=()=>calls++;
 p.renderClusters(12);assert.ok(p.data.markers.some(marker=>marker.iconPath.endsWith('map-bookmark-gold.png')));
 p.toggleBookmarks({detail:{value:false}});assert.equal(p.data.markers.length,0);assert.equal(calls,0);assert.equal(p.data.scope,2);assert.equal(p.data.species,'bird');assert.equal(p.data.period,3);
 const again={data:structuredClone(definition.data),setData(v){Object.assign(this.data,v);}};definition.lifetimes.attached.call(again);assert.equal(again.data.showBookmarks,false);
 p.toggleBookmarks({detail:{value:true}});assert.ok(p.data.markers.some(marker=>marker.iconPath.endsWith('map-bookmark-gold.png')));assert.equal(calls,0);
 assert.equal(require('../.test-build/travel/services/map-layers.js').readBookmarksVisible(),true);assert.ok(state.storage.size>0);
});
test('map summaries retain the year for recent, old and unknown dates',()=>{
 const {mapRecordView}=require('../.test-build/travel/services/map-preview.js');
 for(const year of [2006,2019,2026])assert.equal(mapRecordView({id:'r',date:year+'-11-09'}).dateLabel,year+'年11月9日');
 assert.equal(mapRecordView({id:'r'}).dateLabel,'日期未填');
});
test('overlapping viewport events share one native read without waiting for business requests',async()=>{
 const gate=new MapViewportWork();let calls=0,resolve;
 const first=gate.read(()=>{calls++;return new Promise(done=>resolve=done);});
 const rest=Array.from({length:100},()=>gate.read(()=>{calls++;return Promise.resolve('extra');}));assert.equal(calls,1);resolve('viewport');assert.deepEqual(await Promise.all([first,...rest]),Array(101).fill('viewport'));
 assert.equal(await gate.read(async()=>{calls++;return 'new viewport';}),'new viewport');assert.equal(calls,2);
});
test('a rejected native read clears its gate; a hidden generation cannot clear the newer read',async()=>{
 const gate=new MapViewportWork();await assert.rejects(gate.read(()=>Promise.reject(new Error('bridge'))),/bridge/);
 let oldDone,newDone;const old=gate.read(()=>new Promise(resolve=>oldDone=resolve));gate.clear();const current=gate.read(()=>new Promise(resolve=>newDone=resolve));oldDone('old');await old;
 assert.equal(gate.read(()=>Promise.resolve('wrong')),current);newDone('current');assert.equal(await current,'current');
});
test('optional page-scroll restoration handles both a synchronous bridge failure and a null promise rejection',async()=>{
 const {resetPageScroll}=require('../.test-build/services/navigation.js');let calls=0;global.wx={nextTick:f=>f(),pageScrollTo(o){calls++;assert.equal(typeof o.fail,'function');return Promise.reject(null);}};
 resetPageScroll({data:{},setData(){},getTabBar:()=>({setData(){}})});await new Promise(resolve=>setImmediate(resolve));
 global.wx.pageScrollTo=()=>{calls++;throw new Error('detached');};assert.doesNotThrow(()=>resetPageScroll({data:{},setData(){}}));assert.equal(calls,2);
});
test('every isolated component passes the same selector gate that catches the reported guide and palette warnings',async()=>{
 const {assertNativeWxss}=await import('../scripts/native-wxss.mjs');
 for(const file of readdirSync('miniprogram',{recursive:true})){
  if(!file.endsWith('.json'))continue;
  const config=JSON.parse(readFileSync('miniprogram/'+file,'utf8'));
  if(config.component!==true)continue;
  const style='miniprogram/'+file.slice(0,-5)+'.wxss';
  assert.doesNotThrow(()=>assertNativeWxss(readFileSync(style,'utf8'),style));
 }
 for(const selector of ['.photo-choice image','.color-values input','.x[disabled]','#id'])assert.throws(()=>assertNativeWxss(selector+'{color:red}'),/Unsupported native component selector/);
 assert.doesNotThrow(()=>assertNativeWxss(':host{display:block}.x:not(.active)::after{border:0}@keyframes spin{from{opacity:0}to{opacity:1}}'));
});

test('a lost derivative-preparation bridge callback times out without modifying the authored page',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});environment();global.wx.getImageInfo=()=>{};global.wx.compressImage=()=>{};
 const doc=model.makeJournal([{id:'photo',src:'wxfile://original.jpg',label:'Keep',sample:true,selected:true}],'Keep'),before=JSON.stringify(doc);
 const pending=shelf.prepareThumbnailDocument(doc),rejection=assert.rejects(pending,/预览素材读取超时/);t.mock.timers.tick(8000);await rejection;assert.equal(JSON.stringify(doc),before);
});

test('a personal avatar crop fits a tiny cover window and preserves its normalized crop when folding',()=>{
 environment();let definition;global.Page=value=>definition=value;const file=require.resolve('../.test-build/pages/profile/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(definition.data),setData(v){Object.assign(this.data,v);}};for(const[k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 Object.assign(p.data,{crop:true,cropPath:'wxfile://keep.jpg',cropWidth:3000,cropHeight:4000,cropZoom:1.4,cropRotation:18,cropX:10,cropY:-7});p.resizeProfile();const before={x:p.data.cropX/p.data.cropSide,y:p.data.cropY/p.data.cropSide,w:p.data.cropDisplayW/p.data.cropSide,h:p.data.cropDisplayH/p.data.cropSide};
 for(const [width,height]of [[216,215],[940,666],[390,844]]){global.wx.getWindowInfo=()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:24});p.resizeProfile();assert.ok(p.data.cropSide<=width-44);assert.equal(p.data.cropPath,'wxfile://keep.jpg');assert.equal(p.data.cropZoom,1.4);assert.ok(Math.abs(p.data.cropX/p.data.cropSide-before.x)<.001);assert.ok(Math.abs(p.data.cropY/p.data.cropSide-before.y)<.001);assert.ok(Math.abs(p.data.cropDisplayW/p.data.cropSide-before.w)<.001);assert.ok(Math.abs(p.data.cropDisplayH/p.data.cropSide-before.h)<.001);}
});
