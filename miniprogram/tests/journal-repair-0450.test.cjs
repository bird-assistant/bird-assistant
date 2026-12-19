const {test}=require('node:test');
const assert=require('node:assert/strict');
const m=require('../.test-build/services/journal-model.js');
const book=require('../.test-build/services/journal-book.js');
const bitmap=require('../.test-build/services/journal-bitmap.js');
const outputs=require('../.test-build/services/journal-output-storage.js');
const {saveJournalPngs,JournalPngExportError}=require('../.test-build/journal/services/journal-export.js');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
function document(){let d=m.makeJournal([],'Book');d.elements[0].text='First';d=book.addJournalPage(d,true);d.elements[0].text='Second';d=book.setJournalCoverPage(d);d=book.addJournalPage(d,true);d.elements[0].text='Third';return d;}
function page(route,storage=new Map()){
 global.wx={canIUse:()=>false,getStorageSync:k=>structuredClone(storage.get(k)||''),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),getWindowInfo:()=>({windowWidth:360,windowHeight:780,screenHeight:780,statusBarHeight:24,safeArea:{bottom:760}}),getMenuButtonBoundingClientRect:()=>({left:260,top:30,bottom:62}),nextTick:f=>f(),pageScrollTo(){}};
 let definition;global.Page=d=>definition=d;const file=require.resolve('../.test-build/'+route+'/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();},getTabBar:()=>({setData(){}})};for(const[k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);registerPage(p);return p;
}
function album(){const deleted=[];global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>({unlinkSync:path=>deleted.push(path)})};return deleted;}
test('whole-book PNG saving starts at page one, preserves cover/active page, and releases each bitmap before capturing the next',async t=>{
 const d=document(),before=structuredClone(d),deleted=album(),captured=[],saved=[];
 t.mock.method(bitmap,'journalBitmap',async(_host,_selector,p)=>{assert.equal(deleted.length,captured.length);captured.push(p.elements[0].text);return '/user/canvas-page-'+captured.length+'.png';});
 global.wx.saveImageToPhotosAlbum=o=>{saved.push(o.filePath);o.success({});};
 assert.deepEqual(await saveJournalPngs(d,{},'#book-export'),{saved:3,total:3});assert.deepEqual(captured,['First','Second','Third']);assert.deepEqual(deleted,saved);assert.deepEqual(d,before);
});
test('a later album failure reports an exact partial count and never claims that the unsaved pages succeeded',async t=>{
 const deleted=album();let captures=0,saves=0;t.mock.method(bitmap,'journalBitmap',async()=>'/user/canvas-page-'+(++captures)+'.png');
 global.wx.saveImageToPhotosAlbum=o=>{saves++;saves===2?o.fail({errMsg:'saveImageToPhotosAlbum:fail auth deny'}):o.success({});};
 await assert.rejects(saveJournalPngs(document(),{},'#book-export'),error=>error instanceof JournalPngExportError&&error.saved===1&&error.total===3&&/1 \/ 3/.test(error.message));assert.equal(captures,2);assert.equal(deleted.length,2);
});
test('closing a PNG operation during capture releases that output without writing to the album',async t=>{
 const deleted=album();let current=true;t.mock.method(bitmap,'journalBitmap',async()=>{current=false;return '/user/canvas-cancelled.png';});global.wx.saveImageToPhotosAlbum=()=>assert.fail('cancelled export must not save');
 await assert.rejects(saveJournalPngs(document(),{},'#book-export',{current:()=>current}),error=>error.saved===0);assert.deepEqual(deleted,['/user/canvas-cancelled.png']);
});
test('new books stop at eight pages while older larger books and their history remain valid and editable',()=>{
 let d=m.makeJournal([],'Eight');for(let i=1;i<8;i++)d=book.addJournalPage(d);assert.equal(d.pages.length,8);assert.throws(()=>book.addJournalPage(d),/8 页/);assert.throws(()=>book.addJournalPage(d,true),/8 页/);
 const old=structuredClone(d);old.pages.push({...structuredClone(old.pages[0]),id:'legacy-ninth'});assert.equal(m.validJournal(old),true);assert.equal(book.journalPages(old).length,9);assert.throws(()=>book.addJournalPage(old),/8 页/);assert.equal(book.removeJournalPage(old).pages.length,8);
});
test('shelf and editor sharing project the first authored page even when another page is active and selected as cover',()=>{
 const d=document(),before=structuredClone(d);assert.equal(book.journalCoverPage(d).elements[0].text,'Second');
 for(const route of ['pages/journal','journal/editor']){const p=page(route,new Map([[m.JOURNAL_KEY,[d]]]));p._active=true;if(route==='journal/editor')p.data.doc=structuredClone(d);p.data.deckThumbnails[d.id]='wrong-cover.png';p.shareJournal({currentTarget:{dataset:{id:d.id}}});assert.equal(p.data.shareBitmap,'');assert.equal(p.data.sharePageCount,3);assert.ok(p.data.sharePreview.elements.some(e=>e.rows.some(row=>row.text==='First')));assert.ok(!p.data.sharePreview.elements.some(e=>e.rows.some(row=>row.text==='Third')));}
 assert.deepEqual(d,before);
});
test('idle thumbnail work ignores journals outside the three mounted cover cards',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const p=page('pages/journal'),shelf=require('../.test-build/services/journal-shelf.js');p._active=true;
 const rows=Array.from({length:10},(_,i)=>({id:'j'+i,title:'Journal '+i,updatedAt:'2026-12-02',ratio:'3:4',revision:'r'+i,thumbnailRenderer:shelf.JOURNAL_PREVIEW_RENDERER,thumbnail:[2,3,4,5,6].includes(i)?'cached-'+i:''}));
 p._documents=rows;p.data.libraryRows=rows;p.data.deckThumbnails=Object.fromEntries(rows.filter(r=>r.thumbnail).map(r=>[r.id,r.thumbnail]));p.projectDeck(4);assert.equal(p.data.deckSlots.length,5);
 let renders=0;t.mock.method(bitmap,'journalBitmap',async()=>{renders++;throw new Error('offscreen');});await p.prepareDeckThumbnail();t.mock.timers.tick(1000);assert.equal(renders,0);assert.deepEqual(p.data.previewErrors,{});assert.equal(p._thumbBusy,false);
});
function filesystem(storage=new Map()){
 const files=new Map(),deleted=[];const absent=()=>{throw new Error('ENOENT');};
 const fs={accessSync:p=>files.has(p)?undefined:absent(),mkdirSync(){},statSync:p=>files.has(p)?{size:files.get(p).length,isFile:()=>true}:absent(),readFileSync:(p,encoding)=>files.has(p)?encoding?files.get(p).toString():Uint8Array.from(files.get(p)).buffer:absent(),writeFileSync:(p,d)=>files.set(p,Buffer.from(d)),readdirSync:p=>[...files.keys()].filter(f=>f.startsWith(p+'/')&&!f.slice(p.length+1).includes('/')).map(f=>f.slice(p.length+1)),unlinkSync:p=>{deleted.push(p);files.delete(p);}};
 global.wx={env:{USER_DATA_PATH:'/user'},getStorageInfoSync:()=>({keys:[...storage.keys()]}),getStorageSync:k=>storage.get(k)||'',setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),getFileSystemManager:()=>fs};return {files,deleted,fs,storage};
}
function vault(e,slot,revision,journals){const values={journals},raw=JSON.stringify(values);let checksum=2166136261;for(let i=0;i<raw.length;i++)checksum=Math.imul(checksum^raw.charCodeAt(i),16777619)>>>0;e.files.set('/user/bird-assistant-originals/records-'+slot+'.json',Buffer.from(JSON.stringify({version:1,revision,values,checksum})));}
test('quota cleanup protects current photos, undo-only media, drafts, both original snapshots and active outputs',()=>{
 const asset=src=>({id:src,src,label:'Photo',sample:true,selected:true,persisted:true}),d=m.makeJournal([asset('/user/canvas-original.png')],'Original'),undo=m.makeJournal([asset('/user/canvas-undo.png')],'Undo');undo.id=d.id;d.editHistory={version:1,past:[m.snapshot(undo,'')],future:[],selected:''};
 const e=filesystem(new Map([[m.JOURNAL_KEY,[d]],['draft-recovery',{path:'/user/canvas-draft.png'}],['bird-assistant.journal.shelf.v1',{thumbnail:'/user/journal-previews/disposable.png'}]]));
 vault(e,0,1,[m.makeJournal([asset('/user/canvas-old.png')],'Older protected slot')]);vault(e,1,2,[d]);
 const keep=['original','undo','draft','old','active','explicit'];for(const name of [...keep,'stale'])e.files.set('/user/canvas-'+name+'.png',Buffer.from('image'));e.files.set('/user/unrelated.png',Buffer.from('other'));e.files.set('/user/journal-previews/disposable.png',Buffer.from('cache'));outputs.retainJournalOutput('/user/canvas-active.png');
 const result=outputs.reclaimJournalOutputs(true,['/user/canvas-explicit.png']);assert.equal(result.removed,2);assert.deepEqual(e.deleted.sort(),['/user/canvas-stale.png','/user/journal-previews/disposable.png']);for(const name of keep)assert.ok(e.files.has('/user/canvas-'+name+'.png'));assert.ok(e.files.has('/user/unrelated.png'));assert.equal(e.storage.has('bird-assistant.journal.shelf.v1'),false);outputs.releaseJournalOutput('/user/canvas-active.png');
});
test('unreadable references make disposable cleanup fail closed',()=>{
 const e=filesystem();e.files.set('/user/canvas-unused.png',Buffer.from('image'));e.files.set('/user/bird-assistant-originals/records-0.json',Buffer.from('corrupt'));assert.equal(outputs.reclaimJournalOutputs(true).removed,0);assert.ok(e.files.has('/user/canvas-unused.png'));assert.equal(e.deleted.length,0);
});
test('a real quota error retries once after disposal; other errors do not remove files or repeat the write',async t=>{
 t.mock.method(m,'readJournals',()=>[]);const e=filesystem();e.files.set('/user/canvas-unused.png',Buffer.from('image'));let calls=0;
 assert.equal(await outputs.withJournalQuotaRecovery(async()=>{if(++calls===1)throw {errMsg:'writeFile:fail the maximum size of the file storage limit is exceeded'};return 'saved';}),'saved');assert.equal(calls,2);assert.equal(e.files.has('/user/canvas-unused.png'),false);
 e.files.set('/user/canvas-other.png',Buffer.from('keep'));calls=0;await assert.rejects(outputs.withJournalQuotaRecovery(async()=>{calls++;throw new Error('permission denied');}),/permission/);assert.equal(calls,1);assert.ok(e.files.has('/user/canvas-other.png'));
});
test('choosing a custom solid background removes image and texture reversibly',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const p=page('journal/editor'),d=m.makeJournal([],'Color');d.paper='grid';d.backgroundImage=require('../.test-build/services/journal-background.js').newJournalBackground('/user/photo.jpg',1000,800,true);p.openDocument(d,false);p.choosePaperColor();p.applyPalette({detail:{color:'#563c70'}});assert.equal(p.data.doc.background,'#563c70');assert.equal(p.data.doc.paper,'plain');assert.equal(p.data.doc.backgroundImage,undefined);p.undo();assert.equal(p.data.doc.paper,'grid');assert.equal(p.data.doc.backgroundImage.src,'/user/photo.jpg');
});
test('a gallery background finishing after a page switch cannot replace that other page',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const p=page('journal/editor');p.openDocument(document(),false);let pick;global.wx.chooseImage=o=>{pick=o;};global.wx.getImageInfo=()=>assert.fail('stale picker must stop before decoding');p.chooseBackground();const target=p.data.doc.pages[0].id;p.switchPage({currentTarget:{dataset:{id:target}}});pick.success({tempFilePaths:['/tmp/background.jpg']});assert.equal(p.data.doc.activePageId,target);assert.equal(p.data.doc.backgroundImage,undefined);assert.equal(p.data.backgroundPicking,false);
});

test('an undersized native JPEG falls back to a verified full backing bitmap',async()=>{
 const e=filesystem(),jpeg=require('./helpers/tiny-jpeg.cjs');global.wx.getImageInfo=o=>o.success({width:1,height:1});global.wx.canvasToTempFilePath=o=>o.success({tempFilePath:'wxfile://tmp/native.jpg'});global.wx.base64ToArrayBuffer=b64=>Uint8Array.from(Buffer.from(b64,'base64')).buffer;e.fs.writeFile=o=>{e.files.set(o.filePath,Buffer.from(o.data,o.encoding));o.success({});};
 const canvas={width:2,height:3,toDataURL:()=> 'data:image/jpeg;base64,'+jpeg.toString('base64')},capture=require('../.test-build/journal/services/canvas-jpeg.js');
 const path=await capture.exportCanvasJpeg(canvas);assert.ok(path.startsWith('/user/canvas-'));assert.deepEqual(capture.jpegDimensions(Uint8Array.from(e.files.get(path))),{width:2,height:3});assert.ok(e.deleted.includes('wxfile://tmp/native.jpg'));outputs.discardJournalOutput(path);
});
test('native success and an undersized backing JPEG cannot produce a false successful page export',async()=>{
 filesystem();const jpeg=require('./helpers/tiny-jpeg.cjs');global.wx.getImageInfo=o=>o.success({width:1,height:1});global.wx.canvasToTempFilePath=o=>o.success({tempFilePath:'wxfile://tmp/native.jpg'});global.wx.base64ToArrayBuffer=b64=>Uint8Array.from(Buffer.from(b64,'base64')).buffer;
 await assert.rejects(require('../.test-build/journal/services/canvas-jpeg.js').exportCanvasJpeg({width:20,height:30,toDataURL:()=> 'data:image/jpeg;base64,'+jpeg.toString('base64')}),/清晰度不足/);
});
test('font registration isolates a native failure from the page face and permits a native retry',async()=>{
 const {fontRuntime}=require('./helpers/journal-font-runtime.cjs');let failNative=true;
 const runtime=fontRuntime({failRegistration:o=>o.scopes[0]==='native'&&failNative}),fonts=runtime.fonts;
 assert.equal(await fonts.loadJournalFont('brush'),true);assert.equal(await fonts.loadJournalFont('brush','native'),false);
 assert.equal(fonts.journalFontReady('brush'),true);assert.equal(fonts.journalFontReady('brush','native'),false);
 failNative=false;assert.equal(await fonts.loadJournalFont('brush','native'),true);
 const parts=require('../.test-build/services/journal-font-catalog.js').journalFontCatalog.brush.parts;assert.equal(runtime.registrations.filter(o=>o.scopes[0]==='webview').length,parts);assert.equal(runtime.registrations.filter(o=>o.scopes[0]==='native').length,parts+2);assert.equal(runtime.packageCalls,parts);assert.equal(runtime.reads.length,parts);
});
test('a PDF quota failure reclaims only disposable previews and retries the complete book',async t=>{
 t.mock.method(m,'readJournals',()=>[]);const e=filesystem(),jpeg=require('./helpers/tiny-jpeg.cjs'),preview='/user/journal-previews/disposable.png';e.files.set(preview,Buffer.from('cache'));let attempts=0,captures=0;
 const write=e.fs.writeFileSync;e.fs.writeFileSync=(p,d)=>{write(p,d);if(p.endsWith('.pdf')){attempts++;if(e.files.has(preview))throw {errMsg:'writeFile:fail maximum file storage limit exceeded'};}};e.fs.appendFileSync=(p,d)=>e.files.set(p,Buffer.concat([e.files.get(p),Buffer.from(d)]));
 const path=await require('../.test-build/journal/pdf.js').exportJournalPdf(document(),async()=>{const p='/tmp/page-'+(++captures)+'.jpg';e.files.set(p,jpeg);return {path:p,release:()=>e.files.delete(p)};});assert.equal(attempts,2);assert.equal(captures,3);assert.ok(!e.files.has(preview));assert.match(e.files.get(path).toString('binary'),/\/Count 3/);assert.equal([...e.files.keys()].filter(p=>p.endsWith('.pdf')).length,1);
});
test('a PDF share handoff waits for reader readiness and exports only once across a return from the document viewer',()=>{
 const d=document(),p=page('journal/reader',new Map([[m.JOURNAL_KEY,[d]]]));let exports=0;p.exportPdf=async()=>{exports++;};p.onLoad({id:d.id,export:'pdf'});p.onShow();assert.equal(exports,0);p.onReady();assert.equal(exports,1);p.onShow();assert.equal(exports,1);
});
