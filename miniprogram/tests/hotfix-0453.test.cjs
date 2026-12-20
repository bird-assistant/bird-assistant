const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const binary=require('../.test-build/journal/services/binary-file.js');
const model=require('../.test-build/services/journal-model.js'),book=require('../.test-build/services/journal-book.js');
const {fontRuntime}=require('./helpers/journal-font-runtime.cjs');
const tick=()=>new Promise(setImmediate);

test('native binary bytes accept cross-realm buffers and typed subviews without including neighboring bytes',()=>{
 const alien=vm.runInNewContext('new Uint8Array([11,22,33]).buffer');assert.equal(alien instanceof ArrayBuffer,false);assert.deepEqual([...binary.binaryBytes(alien)],[11,22,33]);
 assert.deepEqual([...binary.binaryBytes(Buffer.from([9,11,22,8]).subarray(1,3))],[11,22]);assert.equal(binary.binaryBytes('bytes'),null);assert.equal(binary.binaryBytes({data:'bytes'}),null);
});
test('binary read has a real base64 fallback and rejects empty or oversized native results',()=>{
 global.wx={getFileSystemManager:()=>({readFileSync:(_p,encoding)=>encoding==='base64'?'AQID':'unrecognized native value'}),base64ToArrayBuffer:s=>Uint8Array.from(Buffer.from(s,'base64')).buffer};assert.deepEqual([...binary.readBinaryFile('/a')],[1,2,3]);
 global.wx.getFileSystemManager=()=>({readFileSync:()=>new ArrayBuffer(0)});assert.throws(()=>binary.readBinaryFile('/a'),/大小无效/);global.wx.getFileSystemManager=()=>({readFileSync:()=>new ArrayBuffer(4)});assert.throws(()=>binary.readBinaryFile('/a',3),/大小无效/);
});
test('PDF exports actual JPEG bytes from Buffer views, builds valid xref offsets and releases every page',async()=>{
 const jpeg=require('./helpers/tiny-jpeg.cjs'),files=new Map(),released=[];
 const manager={mkdirSync(){},writeFileSync:(p,d)=>files.set(p,Buffer.from(d,'binary')),appendFileSync:(p,d)=>files.set(p,Buffer.concat([files.get(p),Buffer.from(d,typeof d==='string'?'binary':undefined)])),readFileSync:p=>Buffer.concat([Buffer.from([8,9]),jpeg,Buffer.from([10])]).subarray(2,2+jpeg.length),unlinkSync:p=>files.delete(p)};
 global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>manager};let d=book.addJournalPage(model.makeJournal([],'冬日清华园'));const path=await require('../.test-build/journal/pdf.js').exportJournalPdf(d,async page=>({path:page.id,release:()=>released.push(page.id)}));
 const pdf=files.get(path),text=pdf.toString('binary');assert.match(path,/yuji-冬日清华园_\d{8}-\d{6}\.pdf$/);assert.equal(released.length,2);assert.match(text,/\/Count 2/);assert.equal(text.split('/DCTDecode').length-1,2);
 const xref=Number(text.match(/startxref\n(\d+)/)[1]);assert.equal(text.slice(xref,xref+4),'xref');const offsets=text.slice(xref).split('\n').slice(3,11).map(row=>Number(row.slice(0,10)));offsets.forEach((offset,i)=>assert.ok(text.slice(offset).startsWith((i+1)+' 0 obj')));assert.ok(pdf.includes(jpeg));
});
test('one PNG action automatically names and saves every page, retains files through album callbacks and then releases them',async t=>{
 const files=new Map(),saved=[],bitmap=require('../.test-build/services/journal-bitmap.js');let captures=0;
 global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>({mkdirSync(){},copyFile:o=>{files.set(o.destPath,files.get(o.srcPath));o.success({});},unlinkSync:p=>files.delete(p)}),saveImageToPhotosAlbum:o=>{assert.ok(files.has(o.filePath));saved.push(o.filePath);o.success({});}};
 t.mock.method(bitmap,'journalBitmap',async()=>{const path='/user/canvas-page-'+(++captures)+'.png';files.set(path,Buffer.from('PNG'));return path;});const d=book.addJournalPage(model.makeJournal([],'My / Journal: 冬日'));
 assert.deepEqual(await require('../.test-build/journal/services/journal-export.js').saveJournalPngs(d,{},'#canvas'),{saved:2,total:2});assert.match(saved[0],/yuji-My Journal 冬日_\d{8}-\d{6}_p01\.png$/);assert.equal(saved[1],saved[0].replace('p01.png','p02.png'));assert.equal(files.size,0);
});
test('font registration is page-owned, has no global replay and keeps its source cache bounded across all faces',async()=>{
 const runtime=fontRuntime({loaded:true}),a={},b={};assert.equal(await runtime.fonts.loadJournalFont('hand','webview',a),true);assert.equal(runtime.fonts.journalFontReady('hand','webview',a),true);assert.equal(runtime.fonts.journalFontReady('hand','webview',b),false);
 assert.equal(await runtime.fonts.loadJournalFont('hand','webview',b),true);for(const id of ['serif','brush','running','cursive'])assert.equal(await runtime.fonts.loadJournalFont(id,'native',a),true);
 assert.ok(runtime.registrations.every(call=>call.global===false&&call.source.length<700000));const info=runtime.fonts.journalFontDiagnostics();assert.equal(info.globalReplayBytes,0);assert.ok(info.sourceCacheBytes<=info.sourceCacheLimit);assert.equal(info.sourceCacheLimit,6*1024*1024);
});
test('leaving a font owner during an asset read cancels its remaining native registrations',async()=>{
 const runtime=fontRuntime({loaded:true}),owner={};let complete;runtime.wx.getFileSystemManager().readCompressedFile=o=>complete=o;const pending=runtime.fonts.loadJournalFont('hand','webview',owner);runtime.fonts.releaseJournalFonts(owner);complete.success({data:new ArrayBuffer(require('../.test-build/services/journal-assets-index.js').journalFontFiles['typography-hand'][0][0])});assert.equal(await pending,false);assert.equal(runtime.registrations.length,0);
});
test('ink curves pass through stable endpoints, feathering keeps marker opacity and softness survives page duplication',()=>{
 const ink=require('../.test-build/services/journal-ink.js'),stroke={id:'s',tool:'marker',width:20,color:'#285b49',softness:.8,points:[[10,10],[40,60],[100,20],[120,80]]};const curves=ink.inkCurve(stroke.points);assert.deepEqual(curves[0],{control:[40,60],end:[70,40]});const layers=ink.inkLayers(stroke);assert.equal(layers.length,5);assert.ok(layers[0].width>stroke.width);assert.ok(layers.at(-1).width<stroke.width);assert.ok(Math.abs(1-layers.reduce((remaining,layer)=>remaining*(1-layer.alpha),1)-.26)<1e-12);assert.equal(ink.validJournalInk([{...stroke,softness:1.01}],900,1200),false);
 let d=model.makeJournal([]);d.strokes=[stroke];d=book.addJournalPage(d,true);assert.equal(d.strokes[0].softness,.8);assert.ok(ink.inkHit(stroke,[70,40],1));
});
test('rapid ink moves coalesce into one paint, reuse the committed raster and send one commit after the gesture',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let definition,draws=0,bridge=0,queries=0,commits=0,baseDraws=0;
 const context=new Proxy({clearRect(){draws++;}}, {get:(o,k)=>o[k]||(()=>{}),set:()=>true}),baseContext=new Proxy({stroke(){baseDraws++;}}, {get:(o,k)=>o[k]||(()=>{}),set:()=>true});const canvas={width:0,height:0,getContext:()=>context};
 global.wx={nextTick:fn=>fn(),createOffscreenCanvas:()=>({getContext:()=>baseContext}),createSelectorQuery:()=>{queries++;const q={in:()=>q,select:()=>q,fields:()=>q,exec:fn=>fn([{node:canvas,width:450,height:600,left:0,top:0}])};return q;}};global.Component=d=>definition=d;const path=require.resolve('../.test-build/journal/journal-ink/index.js');delete require.cache[path];require(path);
 const host={data:{width:900,height:1200,scale:.5,owner:'doc/p',active:true,tool:'marker',color:'#285b49',size:18,softness:.7,strokes:[{id:'old',tool:'pen',color:'#285b49',width:4,points:[[1,1],[9,9]]}]},setData(){bridge++;},triggerEvent(){commits++;}};for(const[k,v]of Object.entries(definition.methods))host[k]=v.bind(host);definition.lifetimes.ready.call(host);const before=draws,base=baseDraws,queryCount=queries;const event=x=>({touches:[{clientX:x,clientY:20}],changedTouches:[{clientX:x,clientY:20}]});host.start(event(10));for(let x=11;x<90;x++)host.move(event(x));assert.equal(draws,before);t.mock.timers.tick(32);assert.equal(draws,before+1);assert.equal(baseDraws,base);assert.equal(queries,queryCount);assert.equal(bridge,0);host.end(event(90));assert.equal(commits,1);definition.lifetimes.detached.call(host);t.mock.timers.tick(100);assert.equal(commits,1);
});
test('future calendar months vary, bundled photos have provenance, and the library refuses remote image URLs',async t=>{
 const scene=require('../.test-build/services/calendar-spotlight.js').calendarSpotlight,images=new Set();for(let m=1;m<=12;m++)images.add(scene('2027-'+String(m).padStart(2,'0')).image);assert.ok(images.size>=8);assert.notEqual(scene('2027-01').image,scene('2028-01').image);
 const catalogue=require('../.test-build/services/calendar-photo-catalog.js').calendarPhotos;assert.equal(catalogue.length,6);for(const p of catalogue){assert.ok(fs.existsSync('miniprogram'+p.image));assert.ok(p.source.startsWith('https://commons.wikimedia.org/'));assert.ok(p.license.startsWith('https://creativecommons.org/'));}
 const request=[],network=require('../.test-build/services/vision-network.js');t.mock.method(network,'businessOrigin',()=> 'https://api.example.org');global.wx={request:o=>{request.push(o);o.success({statusCode:200,data:{version:1,items:[{id:'x',image:'https://untrusted.example/x.jpg',title:'X',caption:'',credit:'Y',source:'https://example.org/',license:'test',months:[]}]}});}};const library=require('../.test-build/services/calendar-library.js');await library.refreshCalendarLibrary();assert.equal(request.length,1);assert.equal(library.librarySpotlight('2027-01').image,scene('2027-01').image);await library.refreshCalendarLibrary();assert.equal(request.length,1);
});
test('file storage reports actual bytes separately from key-value KB and deduplicates saved paths',async()=>{
 const info=require('../.test-build/personal/services/file-storage-info.js');global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>({stat:o=>o.success({stats:[{path:'original.jpg',stats:{isFile:()=>true,size:1048576}},{path:'folder',stats:{isFile:()=>false,size:999999}}]}),getSavedFileList:o=>o.success({fileList:[{filePath:'/user/original.jpg',size:1048576},{filePath:'wxfile://store/other.jpg',size:2097152}]})})};const full=await info.fileStorageInfo();assert.deepEqual({files:full.files,mebibytes:full.mebibytes,partial:full.partial},{files:2,mebibytes:3,partial:false});assert.equal(full.groups.find(g=>g.id==='other').bytes,1048576);assert.equal(full.groups.find(g=>g.id==='saved').bytes,2097152);global.wx.getFileSystemManager=()=>({stat:o=>o.fail(Error('unavailable')),getSavedFileList:o=>o.success({fileList:[{filePath:'wxfile://store/photo.jpg',size:1048576}]})});const partial=await info.fileStorageInfo();assert.deepEqual({files:partial.files,mebibytes:partial.mebibytes,partial:partial.partial},{files:1,mebibytes:1,partial:true});
});

test('different font faces and scopes share one page registration queue',async()=>{
 const runtime=fontRuntime({loaded:true}),owner={};let running=0,maximum=0;
 runtime.wx.loadFontFace=o=>{running++;maximum=Math.max(maximum,running);setTimeout(()=>{running--;o.success({});},1);};
 assert.deepEqual(await Promise.all([runtime.fonts.loadJournalFont('hand','native',owner),runtime.fonts.loadJournalFont('brush','webview',owner)]),[true,true]);assert.equal(maximum,1);assert.equal(running,0);
});
