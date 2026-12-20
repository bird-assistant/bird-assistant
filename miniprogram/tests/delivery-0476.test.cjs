const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,build,host}=require('./helpers/received-books.cjs');
const ROOT='/user/bird-assistant-originals',OWNER='bird_'+'a'.repeat(32),work={current:()=>true};
function env(){const e=environment();e.dirs.add('/user/journal-previews');e.dirs.add('/user/journal-exports');wx.removeStorageSync=k=>e.store.delete(k);wx.getStorageInfoSync=()=>({keys:[...e.store.keys()],currentSize:0});return e;}
function vault(e,slot,values,extra={}){const hash=s=>{let v=2166136261;for(let i=0;i<s.length;i++)v=Math.imul(v^s.charCodeAt(i),16777619)>>>0;return v;};const value={version:1,revision:slot+1,values,checksum:hash(JSON.stringify(values)),...extra};e.files.set(ROOT+'/records-'+slot+'.json',Buffer.from(JSON.stringify(value)));return value;}
const file=(path,size)=>({path,stats:{isFile:()=>true,size}});
function stats(rows,saved=[],extra={}){global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>({stat:o=>o.success({stats:rows}),getSavedFileList:o=>o.success({fileList:saved}),...extra})};return build('personal/services/file-storage-info');}
const basics=v=>({files:v.files,bytes:v.bytes,partial:v.partial});

test('storage classification accounts all eight device-wide groups exactly once and exposes only aggregate rows',async()=>{
 const paths=['bird-assistant-originals/records-0.json','bird-assistant-originals/received-books-v1/received-one.birdjournal','bird-assistant-originals/reading-backups-v1/exports/reading-one.birdreading','journal-exports/yuji-one.pdf','journal-previews/one.png','guide-photo-cache-v1/one.jpg','bird-assistant-originals/forum-storage/'+OWNER+'/recycle/one.mp3','old-private-name.jpg'];
 const service=stats(paths.map((p,i)=>file(i%2?'/user/'+p:p,(i+1)*1024)),[{filePath:'/user/'+paths[1],size:2048}]);
 const result=await service.fileStorageInfo();assert.deepEqual(basics(result),{files:8,bytes:36*1024,partial:false});assert.equal(result.groups.length,8);for(let i=0;i<8;i++){assert.equal(result.groups[i].files,1);assert.equal(result.groups[i].bytes,(i+1)*1024);assert.ok(result.groups[i].sizeLabel);}
 assert.equal(result.groups.reduce((n,g)=>n+g.bytes,0),result.bytes);assert.doesNotMatch(JSON.stringify(result),/old-private-name|received-one|bird_/);
});
test('backup formats and reading stages stay separately classified without parsing private content',async()=>{
 const paths=['exports/a.birdbackup','readonly-exports/a.birdjournal','clip-transfers/a.birdclip','book-post-transfer/a.birddraft','reading-backups-v1/exports/a.pending','received-books-v1/progress/a.json','online-books/a.mp4','reading-backups-v1/stage-a/book.birdjournal'];const result=await stats(paths.map(p=>file('bird-assistant-originals/'+p,10))).fileStorageInfo();assert.equal(result.groups.find(g=>g.id==='backups').bytes,50);assert.equal(result.groups.find(g=>g.id==='reading').bytes,30);assert.equal(result.files,8);
});
test('malformed file rows, traversal, foreign recursive paths and invalid sizes make a partial snapshot',async()=>{
 const result=await stats([file('ok',100),null,file('../outside',8),file('/outside/a',9),file('x\\y',10),file('negative',-1),file('fraction',.1),file('infinite',Infinity),{path:'throws',stats:{isFile(){throw Error('native');}}}],[{filePath:'relative',size:10},{filePath:'wxfile://store/retained',size:20}]).fileStorageInfo();assert.deepEqual(basics(result),{files:2,bytes:120,partial:true});
});
test('duplicate size disagreement keeps the directory value and marks its snapshot partial',async()=>{
 const result=await stats([file('same',100)],[{filePath:'/user/same',size:200}]).fileStorageInfo();assert.deepEqual(basics(result),{files:1,bytes:100,partial:true});
});
test('unreadable sources are partial or an explicit error, never a successful empty complete inventory',async()=>{
 let service=stats([],[],{stat:o=>o.fail(Error('unreadable'))});assert.deepEqual(basics(await service.fileStorageInfo()),{files:0,bytes:0,partial:true});service=stats([],[],{stat:o=>o.success({stats:null}),getSavedFileList:o=>o.success({fileList:null})});await assert.rejects(service.fileStorageInfo(),/暂未读取/);
});
test('large directory scanning yields, is bounded and can be cancelled after a yield',async()=>{
 const rows=Array.from({length:20020},(_,i)=>file('item-'+i,1)),service=stats(rows);let yielded=false;setTimeout(()=>yielded=true,0);const value=await service.fileStorageInfo();assert.equal(yielded,true);assert.deepEqual(basics(value),{files:20000,bytes:20000,partial:true});let calls=0;await assert.rejects(service.fileStorageInfo(()=>++calls<135),/暂停/);await assert.rejects(service.fileStorageInfo(()=>false),/暂停/);
});
test('manual preview cleanup protects paths present only in the previous protected snapshot',()=>{
 const e=env(),model=build('services/journal-model'),old='/user/journal-previews/old.png',free='/user/journal-previews/free.png';
 const d=model.makeJournal([],'Old');d.elements.push(model.element('photo',{src:old}));vault(e,0,{journals:[d]});vault(e,1,{journals:[]});e.files.set(old,Buffer.from('original'));e.files.set(free,Buffer.from('preview'));
 const cache=build('personal/services/preview-cache'),info=cache.previewCacheInfo();assert.equal(info.protectedFiles,1);assert.equal(info.files,1);assert.equal(cache.clearPreviewCache().removed,1);assert.ok(e.files.has(old));assert.equal(e.files.has(free),false);
});
test('unfinished protected writes suspend both manual and quota cleanup even when no complete slot exists',()=>{
 const e=env(),preview='/user/journal-previews/free.png',canvas='/user/canvas-free.png';e.files.set(preview,Buffer.from('preview'));e.files.set(canvas,Buffer.from('canvas'));e.files.set(ROOT+'/records-0.json.pending',Buffer.from('unfinished'));
 assert.throws(()=>build('personal/services/preview-cache').clearPreviewCache());assert.equal(build('services/journal-output-storage').reclaimJournalOutputs(true).removed,0);assert.ok(e.files.has(preview));assert.ok(e.files.has(canvas));
});
test('corrupt extras or invalid protected envelope keep generated files despite a valid main checksum',async t=>{
 for(const extra of [{extras:{notes:[]},extraChecksum:0},{revision:0},{extras:[],extraChecksum:0}])await t.test(JSON.stringify(extra),()=>{const e=env(),path='/user/canvas-free.png';e.files.set(path,Buffer.from('canvas'));vault(e,0,{journals:[]},extra);assert.equal(build('services/journal-output-storage').reclaimJournalOutputs(true).removed,0);assert.ok(e.files.has(path));});
});
test('invalid JSON recovery records and oversized references fail closed',async t=>{
 for(const value of ['{broken',JSON.stringify({body:'x'.repeat(13*1048576)})])await t.test(value.length>50?'oversized':'malformed',()=>{const e=env(),path='/user/canvas-free.png';e.files.set(path,Buffer.from('canvas'));e.store.set('bird-assistant.journal.recovery.v1.doc',value);assert.equal(build('services/journal-output-storage').reclaimJournalOutputs(true).removed,0);assert.ok(e.files.has(path));});
});
test('reference changes during disposable index invalidation prevent every file unlink',()=>{
 const e=env(),path='/user/journal-previews/free.png';e.files.set(path,Buffer.from('preview'));e.store.set('bird-assistant.journal.shelf.v1',{version:1,rows:[]});const remove=wx.removeStorageSync;wx.removeStorageSync=k=>{remove(k);e.store.set('new-live-reference',{path});};assert.throws(()=>build('personal/services/preview-cache').clearPreviewCache(),/变化/);assert.ok(e.files.has(path));
});
test('independent users of one generated output retain it until the final release',()=>{
 const e=env(),outputs=build('services/journal-output-storage'),path='/user/canvas-shared.png';e.files.set(path,Buffer.from('canvas'));outputs.retainJournalOutput(path);outputs.retainJournalOutput(path);outputs.discardJournalOutput(path);assert.ok(e.files.has(path));assert.equal(outputs.isJournalOutputActive(path),true);assert.equal(outputs.reclaimJournalOutputs().removed,0);outputs.discardJournalOutput(path);assert.equal(outputs.isJournalOutputActive(path),false);assert.equal(e.files.has(path),false);
});
test('preview cleanup leaves a live output alone while still reclaiming unrelated derivatives',()=>{
 const e=env(),outputs=build('services/journal-output-storage'),live='/user/journal-previews/live.png',free='/user/journal-previews/free.png';e.files.set(live,Buffer.from('live'));e.files.set(free,Buffer.from('free'));outputs.retainJournalOutput(live);try{const info=build('personal/services/preview-cache').previewCacheInfo();assert.equal(info.protectedFiles,1);assert.equal(info.files,1);assert.equal(build('personal/services/preview-cache').clearPreviewCache().removed,1);assert.ok(e.files.has(live));}finally{outputs.releaseJournalOutput(live);}
});
test('raw JSON string references and nested Undo records protect matching generated outputs',()=>{
 const e=env(),path='/user/canvas-undo.png',escaped='/user/canvas-escaped.png';e.files.set(path,Buffer.from('undo'));e.files.set(escaped,Buffer.from('escaped'));e.store.set('history',{past:[{src:path}]});e.store.set('private-string',JSON.stringify({src:escaped}).replaceAll('/','\\/'));assert.equal(build('services/journal-output-storage').reclaimJournalOutputs().removed,0);assert.ok(e.files.has(path));assert.ok(e.files.has(escaped));
});
test('unknown files survive every disposable cleanup path',()=>{
 const e=env();for(const path of ['/user/original.png','/user/journal-exports/original.bin',ROOT+'/received-books-v1/received-one.birdjournal',ROOT+'/exports/original.birdbackup'])e.files.set(path,Buffer.from('original'));assert.equal(build('services/journal-output-storage').reclaimJournalOutputs(true).removed,0);assert.equal(e.files.size,6);
});
test('same-size source changes during the forum reference scan invalidate consent before recycle',async()=>{
 const e=env(),service=build('field/services/forum-storage'),path=ROOT+'/forum-clips/race.mp3',raw=Buffer.alloc(40,7);raw.write('ID3');e.files.set(path,raw);const d={...build('field/services/post-clips').blankClipDraft(OWNER),clip:{kind:'audio',path,name:'race.mp3',bytes:40,duration:2,width:0,height:0}};assert.equal(service.rememberForumDraft(d),'');const id=(await service.forumStorageView(OWNER,'active',0,work)).items[0].id,token=await service.prepareForumStorageAction(OWNER,id,'recycle',work);e.store.set('probe','unchanged');const read=wx.getStorageSync;let changed=false;wx.getStorageSync=k=>{if(k==='probe'&&!changed){changed=true;e.files.set(path,Buffer.alloc(40,9));}return read(k);};await assert.rejects(service.applyForumStorageAction(token,work),/文件在确认后发生变化/);assert.equal(changed,true);assert.ok(e.files.has(path));assert.deepEqual(e.files.get(path),Buffer.alloc(40,9));
});
test('a profile scan finishing after leaving Settings cannot install stale totals or an error',async t=>{
 const e=env(),service=build('personal/services/file-storage-info');let finish; t.mock.method(service,'fileStorageInfo',()=>new Promise(resolve=>finish=resolve));const p=host('personal/settings');p._visible=true;const task=p.inspectFileStorage();p.onHide();finish({files:10,bytes:10,mebibytes:0,partial:false,groups:[]});await task;assert.equal(p.data.fileStorage,null);assert.equal(p.data.fileStorageError,'');assert.equal(p.data.fileStorageBusy,false);
});

test('routine thumbnail replacement retains derivatives referenced by protected snapshots or pending writes',()=>{const e=env(),path='/user/journal-previews/kept.png';e.files.set(path,Buffer.from('original'));vault(e,0,{journals:[{src:path}]});build('services/journal-shelf').discardThumbnail(path);assert.ok(e.files.has(path));e.files.delete(ROOT+'/records-0.json');e.files.set(ROOT+'/records-0.json.pending',Buffer.from('partial'));build('services/journal-shelf').discardThumbnail(path);assert.ok(e.files.has(path));e.files.delete(ROOT+'/records-0.json.pending');build('services/journal-shelf').discardThumbnail(path);assert.equal(e.files.has(path),false);});
