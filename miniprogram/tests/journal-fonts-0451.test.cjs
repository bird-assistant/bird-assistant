const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {fontRuntime}=require('./helpers/journal-font-runtime.cjs');
const model=require('../.test-build/services/journal-model.js');
const shelf=require('../.test-build/services/journal-shelf.js');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const catalog=require('../.test-build/services/journal-font-catalog.js').journalFontCatalog;
test('all shipped font shards pass compressed/decoded checksums, table bounds and native packet limits',async()=>{
 const {verifyJournalFontAssets}=await import('../scripts/journal-font-assets.mjs'),fonts=verifyJournalFontAssets(path.resolve(__dirname,'..'));
 assert.deepEqual(fonts.map(f=>f.family),['YujiSong','YujiHand','YujiBrush','YujiRunning','YujiCursive']);
 for(const font of fonts){assert.ok(font.glyphs>=4000);assert.ok(font.packageBytes<2*1024*1024);for(const part of font.parts)assert.ok(part.decodedBytes<=480*1024);}
});
test('each remote face downloads once for both scopes with exact decoded bytes and bounded bridge calls',async()=>{
 const runtime=fontRuntime();let parts=0;
 for(const[key,face]of Object.entries(catalog)){
  const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../design/journal-fonts',face.root,'assets/manifest.json')));parts+=manifest.parts.length;
  const [web,native]=await Promise.all([runtime.fonts.loadJournalFont(key),runtime.fonts.loadJournalFont(key,'native')]);assert.equal(web,true);assert.equal(native,true);
  for(const registration of runtime.registrations.filter(o=>o.family.startsWith(manifest.family+'S'))){
   const decoded=Buffer.from(registration.source.match(/base64,([^"\)]+)/)[1],'base64'),part=manifest.parts.find(p=>p.family===registration.family);
   assert.equal(decoded.length,part.decodedBytes);assert.equal(crypto.createHash('sha256').update(decoded).digest('hex'),part.decodedSha256);assert.ok(registration.source.length<700000);
  }
 }
 assert.equal(runtime.packageCalls,parts);assert.equal(runtime.reads.length,parts);assert.equal(runtime.registrations.length,parts*2);assert.equal(runtime.warnings.length,0);
});
test('already-loaded font assets work without another asynchronous package fetch or a remote font URL',async()=>{
 const runtime=fontRuntime({loaded:true});assert.equal(await runtime.fonts.loadJournalFont('hand'),true);assert.equal(runtime.packageCalls,0);assert.equal(runtime.reads.length,catalog.hand.parts);assert.match(runtime.registrations[0].source,/data:font\/ttf;base64/);assert.doesNotMatch(runtime.registrations[0].source,/https?:/);
});
test('offline cold start remains retryable and cannot report a missing face as ready',async()=>{
 const runtime=fontRuntime({missing:true});
 for(let attempt=0;attempt<2;attempt++)assert.equal(await runtime.fonts.loadJournalFont('brush'),false);
 assert.equal(runtime.fonts.journalFontReady('brush'),false);assert.equal(runtime.downloads.length,2);
});
test('a fresh offline session reuses all persisted files of a previously loaded face',async()=>{
 const cold=fontRuntime();assert.equal(await cold.fonts.loadJournalFont('hand'),true);
 const warm=fontRuntime({missing:true,files:cold.files});assert.equal(await warm.fonts.loadJournalFont('hand'),true);
 assert.deepEqual(warm.downloads,[]);assert.ok(warm.registrations.every(call=>call.source.includes('data:font/ttf')));
});
test('cache quota does not prevent rendering, and a rejected data URL uses the equivalent direct font',async()=>{
 const runtime=fontRuntime({quota:true,failRegistration:call=>call.source.includes('data:')});
 assert.equal(await runtime.fonts.loadJournalFont('hand'),true);
 assert.equal(runtime.files.size,0);
 assert.deepEqual(runtime.registrations.filter(call=>call.source.startsWith('url("https://')).map(call=>call.source),runtime.downloads.map(url=>`url("${url}")`));
});
test('a rejected native font cannot prevent deck photos from rendering or alter the authored font',async t=>{
 const fonts=require('../.test-build/services/journal-fonts.js');t.mock.method(fonts,'prepareJournalFonts',async()=>false);
 const filename=require.resolve('../.test-build/services/journal-render.js'),exports={};const localRequire=file=>require(path.resolve(path.dirname(filename),file));localRequire.async=async()=>({});
 const wx={loadFontFace(){}};vm.runInNewContext(fs.readFileSync(filename,'utf8'),{exports,require:localRequire,wx,setTimeout,clearTimeout});
 const d=model.makeJournal([{id:'photo',src:'/user/photo.jpg',label:'Photo',selected:true,sample:true,persisted:true}],'Font failure');d.paper='plain';const before=structuredClone(d),calls=[];
 const ctx=new Proxy({drawImage(image){calls.push(image.src);},fillText(text){calls.push(text);}}, {get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
 const canvas={getContext:()=>ctx,createImage:()=>({width:400,height:300,set src(value){this._src=value;this.onload();},get src(){return this._src;}})};
 await assert.rejects(exports.renderJournal(canvas,d),/字体暂未载入/);assert.equal(calls.length,0);
 assert.equal((await exports.renderJournal(canvas,d,{allowFontFallback:true})).fontsReady,false);assert.ok(calls.includes('/user/photo.jpg'));assert.deepEqual(d,before);
});
test('slow font preparation has a bounded shelf wait and leaves its completion available for a correct refresh',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const fonts=require('../.test-build/services/journal-fonts.js');let complete;
 t.mock.method(fonts,'prepareJournalFonts',()=>new Promise(resolve=>complete=resolve));global.wx={};
 const {renderJournal}=require('../.test-build/services/journal-render.js'),d=model.makeJournal([],'Slow font');d.paper='plain';d.elements=[];
 let fills=0;const pending=renderJournal({getContext:()=>({fillRect(){fills++;}})},d,{allowFontFallback:true});
 t.mock.timers.tick(1200);const result=await pending;assert.equal(fills,1);assert.equal(result.fontsReady,false);complete(true);assert.equal(await result.fontJob,true);
});
function deck(t){
 t.mock.timers.enable({apis:['setTimeout']});const storage=new Map();global.wx={canIUse:()=>false,getStorageSync:k=>structuredClone(storage.get(k)||''),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),getWindowInfo:()=>({windowWidth:390,windowHeight:844}),nextTick:f=>f()};
 let definition;global.Page=d=>definition=d;const file=require.resolve('../.test-build/pages/journal/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(definition.data),setData(v){Object.assign(this.data,v);},getTabBar:()=>({setData(){}})};for(const[k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);registerPage(p);p._active=true;
 const d=model.makeJournal([],'Retained'),row={id:d.id,title:d.title,ratio:d.ratio,updatedAt:d.updatedAt,revision:'r1',thumbnail:'old-good.png',thumbnailRenderer:'previous-renderer'};
 p._documents=[structuredClone(row)];p.data.libraryRows=[row];p.data.deckSlots=[{...row,index:0}];p.data.deckIndex=0;p.data.deckThumbnails={[d.id]:row.thumbnail};p.data.deckReady={[d.id]:row.thumbnail};storage.set(shelf.JOURNAL_SHELF_KEY,{version:1,rows:[row]});storage.set('bird-assistant.journal.preview.v1.'+d.id,d);return {p,d,storage};
}
test('retry and a failed refresh retain a loaded bitmap; returning to the shelf clears sticky failure state',async t=>{
 const {p,d}=deck(t);p.data.previewErrors[d.id]=true;p.retryThumbnail({currentTarget:{dataset:{id:d.id}}});assert.equal(p.data.deckThumbnails[d.id],'old-good.png');assert.equal(p.data.deckReady[d.id],'old-good.png');assert.equal(p.data.previewErrors[d.id],false);
 const canvas=require('../.test-build/services/canvas.js');t.mock.method(canvas,'getCanvas',async()=>{throw new Error('rejected canvas');});await p.prepareDeckThumbnail();assert.equal(p.data.deckThumbnails[d.id],'old-good.png');assert.equal(p.data.previewErrors[d.id],true);
 p.filterLibrary(false);assert.equal(p.data.previewErrors[d.id],undefined);assert.equal(p.data.deckThumbnails[d.id],'old-good.png');
});
test('a fallback preview is usable but remains eligible for a font-correct refresh on the next visit',async t=>{
 const {p,d,storage}=deck(t),canvas=require('../.test-build/services/canvas.js'),render=require('../.test-build/services/journal-render.js'),capture=require('../.test-build/services/canvas-png.js');
 t.mock.method(canvas,'getCanvas',async()=>({getContext:()=>({scale(){}})}));t.mock.method(render,'renderJournal',async(_canvas,_document,options)=>{assert.equal(options.allowFontFallback,true);return {fontsReady:false};});t.mock.method(canvas,'exportCanvas',async()=>'/tmp/preview.png');t.mock.method(capture,'verifyCapture',async()=>{});t.mock.method(shelf,'persistJournalThumbnail',async()=>'/user/fallback.png');
 await p.prepareDeckThumbnail();assert.equal(p.data.deckThumbnails[d.id],'/user/fallback.png');assert.equal(p.data.previewErrors[d.id],true);assert.equal(storage.get(shelf.JOURNAL_SHELF_KEY).rows[0].thumbnailRenderer,shelf.JOURNAL_PREVIEW_RENDERER+'-fallback');
 p.filterLibrary(false);assert.equal(p.data.previewErrors[d.id],undefined);assert.notEqual(p._documents[0].thumbnailRenderer,shelf.JOURNAL_PREVIEW_RENDERER);
});
test('a late successful font registration refreshes a fallback cover automatically without losing its bitmap',async t=>{
 const {p,d}=deck(t),canvas=require('../.test-build/services/canvas.js'),render=require('../.test-build/services/journal-render.js'),capture=require('../.test-build/services/canvas-png.js');let complete;
 const fontJob=new Promise(resolve=>complete=resolve);t.mock.method(canvas,'getCanvas',async()=>({getContext:()=>({scale(){}})}));t.mock.method(render,'renderJournal',async()=>({fontsReady:false,fontJob}));t.mock.method(canvas,'exportCanvas',async()=>'/tmp/preview.png');t.mock.method(capture,'verifyCapture',async()=>{});t.mock.method(shelf,'persistJournalThumbnail',async()=>'/user/fallback.png');
 await p.prepareDeckThumbnail();assert.equal(p.data.previewErrors[d.id],true);complete(true);await Promise.resolve();assert.equal(p.data.previewErrors[d.id],false);assert.equal(p.data.deckThumbnails[d.id],'/user/fallback.png');assert.ok(p._thumbTimer);
});
