const {test}=require('node:test');
const assert=require('node:assert/strict');
const m=require('../.test-build/services/journal-model.js');
const state=require('../.test-build/services/journal-storage.js');
const places=require('../.test-build/services/saved-places.js');
const backup=require('../.test-build/field/services/local-backup.js');
const protectedData=require('../.test-build/services/protected-local-data.js');

function environment(){
 const store=new Map(),files=new Map(),dirs=new Set(['/user']),deleted=[];let diskFail=false,kvFail=false;
 const raw=v=>typeof v==='string'?Buffer.from(v):Buffer.from(v),missing=()=>Object.assign(Error('ENOENT: no such file'),{errMsg:'ENOENT: no such file'});
 const fs={
  accessSync(path){if(!files.has(path)&&!dirs.has(path))throw missing();},
  statSync(path){if(!files.has(path))throw missing();return {size:files.get(path).length,isFile:()=>true};},
  mkdirSync(path){dirs.add(path);},
  writeFileSync(path,value){if(diskFail&&path.includes('/records-')){files.set(path,Buffer.from('partial write'));throw Error('disk full');}files.set(path,raw(value));},
  appendFileSync(path,value){if(!files.has(path))throw missing();files.set(path,Buffer.concat([files.get(path),raw(value)]));},
  readFileSync(path,encoding,position=0,length){const value=files.get(path);if(!value)throw missing();const b=value.subarray(position,length==null?undefined:position+length);return encoding?b.toString(encoding):Uint8Array.from(b).buffer;},
  unlinkSync(path){deleted.push(path);files.delete(path);},rmdirSync(path){dirs.delete(path);},
  readdirSync(path){if(!dirs.has(path))throw missing();return [...files.keys()].filter(p=>p.startsWith(path+'/')&&!p.slice(path.length+1).includes('/')).map(p=>p.slice(path.length+1));}
 };
 global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>fs,getStorageSync:k=>structuredClone(store.get(k)??''),setStorageSync:(k,v)=>{if(kvFail)throw Error('KV full');store.set(k,structuredClone(v));},removeStorageSync:k=>store.delete(k),getStorageInfoSync:()=>({keys:[...store.keys()],currentSize:0}),canIUse:()=>false};
 return {store,files,dirs,fs,deleted,failDisk:()=>diskFail=true,failKV:()=>kvFail=true};
}
function fixture(e){
 e.files.set('/user/original.jpg',Buffer.from('ORIGINAL photo bytes + EXIF\0\xff','binary'));
 e.files.set('/user/undo-only.jpg',Buffer.from('UNDO-ONLY original photo'));
 const asset={id:'a',src:'/user/original.jpg',label:'Observed bird',sample:false,selected:true,persisted:true};
 const doc=m.makeJournal([asset],'Editable original'),prior=m.copy(doc);prior.elements.push(m.element('photo',{src:'/user/undo-only.jpg',persisted:true}));
 state.saveJournalState(doc,state.editorHistory([{document:prior,selected:''}],[]));
 const place=places.savePlace({name:'湖边',address:'本人的收藏',latitude:40,longitude:116.3});return {doc,place};
}
function externalCopy(e,path){const external='/outside/saved.birdbackup';e.files.set(external,Buffer.from(e.files.get(path)));return external;}
function wipeMiniProgram(e){e.store.clear();for(const path of e.files.keys())if(path.startsWith('/user/'))e.files.delete(path);e.dirs.clear();e.dirs.add('/user');}

test('a v3 book backup retains inactive and Undo-only page originals, cover choice and exact bytes after a wipe',async()=>{
 const e=environment(),book=require('../.test-build/services/journal-book.js'),bg=require('../.test-build/services/journal-background.js');
 for(const name of ['first','second','backdrop','removed-page'])e.files.set('/user/'+name+'.jpg',Buffer.from(name+' ORIGINAL bytes with EXIF\0','binary'));
 let d=m.makeJournal([{id:'a',src:'/user/first.jpg',label:'First',selected:true,persisted:true,sample:false}],'Multipage original');d.backgroundImage=bg.newJournalBackground('/user/backdrop.jpg',900,1200,true);
 d=book.addJournalPage(d,true);const second=d.activePageId;d.elements.find(e=>e.type==='photo').src='/user/second.jpg';d=book.setJournalCoverPage(d);const history=book.addJournalPage(d,true);history.elements.find(e=>e.type==='photo').src='/user/removed-page.jpg';
 state.saveJournalState(d,state.editorHistory([{document:history,selected:''}],[]));const before=structuredClone(m.readJournals()[0]),out=await backup.exportLocalBackup([d.id]);assert.equal(out.info.photos,4);
 const bytes=e.files.get(out.path),manifest=JSON.parse(bytes.subarray(12,12+bytes.readUInt32LE(8)).toString());assert.equal(manifest.version,3);
 const shelf=require('../.test-build/services/journal-shelf.js');assert.equal(shelf.readJournalShelf().length,1);await backup.restoreLocalBackup(out.path);assert.equal(shelf.readJournalShelf().length,2);assert.ok(shelf.readJournalShelf().every(row=>row.pageCount===2));
 const external=externalCopy(e,out.path);wipeMiniProgram(e);await backup.restoreLocalBackup(external);const restored=m.readJournals()[0];assert.equal(restored.pages.length,2);assert.equal(restored.coverPageId,second);assert.equal(restored.editHistory.past[0].document.pages.length,3);
 for(const old of [before,...before.editHistory.past.map(s=>s.document)])for(const page of book.journalPages(old)){const expected=page.elements.find(e=>e.type==='photo').src.split('/').at(-1).slice(0,-4)+' ORIGINAL bytes with EXIF\0';const target=old===before?restored:restored.editHistory.past[0].document;assert.equal(e.files.get(book.journalPageDocument(target,page.id).elements.find(e=>e.type==='photo').src).toString('binary'),expected);}
 assert.equal(e.files.get(restored.pages[0].backgroundImage.src).toString('binary'),'backdrop ORIGINAL bytes with EXIF\0');
});

test('saved-place and journal originals survive KV cache clearing, and explicit deletion remains deleted',()=>{
 const e=environment(),{doc,place}=fixture(e);e.store.clear();assert.equal(places.readSavedPlaces()[0].id,place.id);assert.equal(m.readJournals()[0].title,doc.title);
 places.removeSavedPlace(place.id);e.store.clear();assert.equal(places.readSavedPlaces().length,0);assert.equal(m.readJournals().length,1);
 state.deleteJournalState(doc.id);e.store.clear();assert.equal(m.readJournals().length,0);assert.equal(e.files.get('/user/original.jpg').toString('binary'),'ORIGINAL photo bytes + EXIF\0\xff');
});
test('legacy KV originals migrate to protected user files before the cache is discarded',()=>{
 const e=environment(),doc=m.makeJournal([],'Legacy text');e.store.set(m.JOURNAL_KEY,[doc]);e.store.set(places.SAVED_PLACES_KEY,{version:1,items:[]});
 m.readJournals();places.readSavedPlaces();e.store.clear();assert.equal(m.readJournals()[0].id,doc.id);assert.equal(places.readSavedPlaces().length,0);
});
test('a failed snapshot write retains the previous valid vault and never reports a newly saved bookmark',()=>{
 const e=environment(),{place}=fixture(e);e.failDisk();assert.throws(()=>places.savePlace({name:'unsaved',address:'',latitude:41,longitude:117}),/本地资料保存失败/);
 assert.deepEqual(places.readSavedPlaces().map(p=>p.id),[place.id]);assert.equal(m.readJournals().length,1);
});
test('a KV quota failure cannot hide a successfully committed protected original',()=>{
 const e=environment();e.failKV();const saved=places.savePlace({name:'File-backed place',address:'',latitude:30,longitude:120});assert.equal(places.readSavedPlaces()[0].id,saved.id);
});
test('both cache cleanup buttons preserve protected records, journal photos, editing history and backups',async()=>{
 const e=environment(),{doc}=fixture(e),result=await backup.exportLocalBackup([doc.id]);e.dirs.add('/user/journal-previews');e.files.set('/user/journal-previews/disposable.png',Buffer.from('thumbnail'));e.store.set('bird-assistant.journal.preview.v1.x',{thumbnail:'/user/journal-previews/disposable.png'});
 const preview=require('../.test-build/personal/services/preview-cache.js'),publicImages=require('../.test-build/services/public-guide-photos.js');preview.clearPreviewCache();publicImages.clearPublicGuideCache();
 assert.equal(places.readSavedPlaces().length,1);assert.equal(m.readJournals()[0].editHistory.past.length,1);assert.ok(e.files.has(result.path));assert.ok(e.files.has('/user/original.jpg'));assert.ok(e.files.has('/user/undo-only.jpg'));assert.equal(e.files.has('/user/journal-previews/disposable.png'),false);
 assert.equal(e.deleted.some(p=>p.includes('/bird-assistant-originals/')),false);
});
test('an external backup restores editable journals, bookmarks and exact original/Undo-only photo bytes after a full simulated wipe',async()=>{
 const e=environment(),{doc,place}=fixture(e),original=Buffer.from(e.files.get('/user/original.jpg')),undo=Buffer.from(e.files.get('/user/undo-only.jpg'));
 const exported=await backup.exportLocalBackup([doc.id]);assert.equal(exported.info.photos,2);const external=externalCopy(e,exported.path);wipeMiniProgram(e);
 assert.equal(m.readJournals().length,0);assert.equal(places.readSavedPlaces().length,0);const restored=await backup.restoreLocalBackup(external);assert.equal(restored.journals,1);assert.equal(restored.places,1);
 const j=m.readJournals()[0];assert.equal(j.id,doc.id);assert.equal(places.readSavedPlaces()[0].id,place.id);assert.deepEqual(e.files.get(j.elements.find(p=>p.type==='photo').src),original);
 const history=state.restoreEditorHistory(j);assert.deepEqual(e.files.get(history.past[0].document.elements.find(p=>p.type==='photo'&&p.src!==j.elements.find(p=>p.type==='photo').src).src),undo);
});
test('restoring into existing data creates a new journal instead of overwriting newer edits',async()=>{
 const e=environment(),{doc}=fixture(e),exported=await backup.exportLocalBackup([doc.id]);const newer=m.readJournals()[0];newer.title='Keep these newer edits';state.saveJournalState(newer,state.editorHistory([],[]));
 const result=await backup.restoreLocalBackup(exported.path);assert.equal(result.copies,1);assert.equal(result.places,0);const rows=m.readJournals();assert.equal(rows.length,2);assert.equal(rows.find(j=>j.id===doc.id).title,'Keep these newer edits');assert.match(rows.find(j=>j.id!==doc.id).title,/恢复副本/);assert.doesNotThrow(()=>state.restoreEditorHistory(rows.find(j=>j.id!==doc.id)));
});
test('damaged metadata and damaged photo frames cannot change existing records or original photos',async()=>{
 const e=environment(),{doc}=fixture(e),exported=await backup.exportLocalBackup([doc.id]),before=JSON.stringify(m.readJournals()),image=Buffer.from(e.files.get('/user/original.jpg'));
 const bytes=Buffer.from(e.files.get(exported.path));bytes[20]^=1;e.files.set('/outside/bad-metadata.birdbackup',bytes);await assert.rejects(backup.restoreLocalBackup('/outside/bad-metadata.birdbackup'),/目录校验失败/);
 const photo=Buffer.from(e.files.get(exported.path));photo[16+photo.readUInt32LE(8)+2]^=1;e.files.set('/outside/bad-photo.birdbackup',photo);await assert.rejects(backup.restoreLocalBackup('/outside/bad-photo.birdbackup'),/(?:照片|素材)校验失败/);
 assert.equal(JSON.stringify(m.readJournals()),before);assert.deepEqual(e.files.get('/user/original.jpg'),image);assert.equal([...e.files.keys()].some(p=>p.includes('/restored-')),false);
});
test('cancelled exports/imports remove only their own incomplete files and preserve the current library',async()=>{
 const e=environment(),{doc}=fixture(e);let checks=0;await assert.rejects(backup.exportLocalBackup([doc.id],{current:()=>++checks<3}),/已暂停/);assert.equal([...e.files.keys()].some(p=>p.includes('/exports/')),false);
 const exported=await backup.exportLocalBackup([doc.id]),before=JSON.stringify(m.readJournals());checks=0;await assert.rejects(backup.restoreLocalBackup(exported.path,{current:()=>++checks<3}),/已暂停/);
 assert.equal(JSON.stringify(m.readJournals()),before);assert.ok(e.files.has('/user/original.jpg'));assert.ok(e.files.has(exported.path));assert.equal([...e.files.keys()].some(p=>p.includes('/restored-')),false);
});
test('restore failure at commit keeps existing records and cleans staged image copies',async()=>{
 const e=environment(),{doc}=fixture(e),exported=await backup.exportLocalBackup([doc.id]),before=JSON.stringify(m.readJournals());e.failDisk();await assert.rejects(backup.restoreLocalBackup(exported.path),/本地资料保存失败/);
 assert.equal(JSON.stringify(m.readJournals()),before);assert.equal([...e.files.keys()].some(p=>p.includes('/restored-')),false);assert.ok(e.files.has('/user/original.jpg'));
});
test('an archive cannot import arbitrary file paths, even with a recomputed metadata checksum',async()=>{
 const e=environment(),{doc}=fixture(e),exported=await backup.exportLocalBackup([doc.id]),original=e.files.get(exported.path),length=original.readUInt32LE(8),manifest=JSON.parse(original.subarray(12,12+length).toString());
 manifest.journals[0].elements.find(p=>p.type==='photo').src='/user/original.jpg';const metadata=Buffer.from(JSON.stringify(manifest)),header=Buffer.alloc(12),hash=Buffer.alloc(4);header.write('BIRDBK01');header.writeUInt32LE(metadata.length,8);hash.writeUInt32LE(protectedData.checksum(new Uint8Array(metadata)));
 const malicious=Buffer.concat([header,metadata,hash,original.subarray(16+length)]);e.files.set('/outside/untrusted.birdbackup',malicious);await assert.rejects(backup.restoreLocalBackup('/outside/untrusted.birdbackup'),/备份素材引用异常/);assert.equal(m.readJournals().length,1);assert.ok(e.files.has('/user/original.jpg'));
});
test('missing original photos fail export instead of producing an apparently complete layout-only backup',async()=>{
 const e=environment(),{doc}=fixture(e);e.files.delete('/user/undo-only.jpg');await assert.rejects(backup.exportLocalBackup([doc.id]),/无法生成备份/);assert.equal([...e.files.keys()].some(p=>p.includes('/exports/')),false);assert.equal(m.readJournals().length,1);
});

test('background originals and Undo-only backgrounds round trip with exact bytes; extended archives reject old readers',async()=>{
 const e=environment(),{doc}=fixture(e),bg=require('../.test-build/services/journal-background.js');
 const current=Buffer.from('CURRENT BACKGROUND ORIGINAL'),previous=Buffer.from('UNDO BACKGROUND ORIGINAL');e.files.set('/user/background.jpg',current);e.files.set('/user/background-old.jpg',previous);
 const j=m.readJournals()[0];j.backgroundImage=bg.newJournalBackground('/user/background.jpg',1800,1200,true);j.backgroundImage.cropX=27;j.backgroundImage.darken=.34;
 j.editHistory.past[0].document.backgroundImage=bg.newJournalBackground('/user/background-old.jpg',900,1200,true);
 state.saveJournalState(j,j.editHistory);const out=await backup.exportLocalBackup([doc.id]);assert.equal(out.info.photos,4);
 const bytes=e.files.get(out.path),manifest=JSON.parse(bytes.subarray(12,12+bytes.readUInt32LE(8)).toString());assert.equal(manifest.version,2);assert.match(manifest.journals[0].backgroundImage.src,/^bird-backup:media-/);
 const external=externalCopy(e,out.path);wipeMiniProgram(e);await backup.restoreLocalBackup(external);const restored=m.readJournals()[0];
 assert.deepEqual(e.files.get(restored.backgroundImage.src),current);assert.equal(restored.backgroundImage.cropX,27);assert.equal(restored.backgroundImage.darken,.34);
 assert.deepEqual(e.files.get(restored.editHistory.past[0].document.backgroundImage.src),previous);
});

test('background references cannot bypass backup media validation with a valid metadata checksum',async()=>{
 const e=environment(),{doc}=fixture(e),bg=require('../.test-build/services/journal-background.js');e.files.set('/user/background.jpg',Buffer.from('BACKGROUND'));
 doc.backgroundImage=bg.newJournalBackground('/user/background.jpg',900,1200,true);state.saveJournalState(doc,state.editorHistory([],[]));
 const out=await backup.exportLocalBackup([doc.id]),original=e.files.get(out.path),length=original.readUInt32LE(8),manifest=JSON.parse(original.subarray(12,12+length).toString());
 manifest.journals[0].backgroundImage.src='/outside/secret.jpg';const metadata=Buffer.from(JSON.stringify(manifest)),header=Buffer.alloc(12),hash=Buffer.alloc(4);header.write('BIRDBK01');header.writeUInt32LE(metadata.length,8);hash.writeUInt32LE(protectedData.checksum(new Uint8Array(metadata)));
 e.files.set('/outside/bad-background.birdbackup',Buffer.concat([header,metadata,hash,original.subarray(16+length)]));const before=JSON.stringify(m.readJournals());
 await assert.rejects(backup.restoreLocalBackup('/outside/bad-background.birdbackup'),/备份素材引用异常/);assert.equal(JSON.stringify(m.readJournals()),before);
});

test('0.4.126 • private observations are explicit, verified, and recoverable after a complete simulated wipe',async()=>{
 const e=environment(),{localRepository}=require('../.test-build/services/repository.js');
 const path='/user/voice.mp3';e.files.set(path,Buffer.from('ID3 example bytes'));
 const row=localRepository().save({source:'album',imagePath:path,birdName:'树麻雀',mediaKind:'audio',notes:'夕阳',observedDate:'2026-01-15',placeName:'水边',communityDraft:{reference:'private-ref',path}});
 const excluded=await backup.exportLocalBackup([]);assert.equal(excluded.info.photos,0);
 const out=await backup.exportLocalBackup([],{observationIds:[row.id]});
 assert.equal(out.info.observations,1);assert.equal(out.info.photos,1);
 const external=externalCopy(e,out.path);assert.equal(e.files.get(external).includes(Buffer.from('private-ref')),false);
 wipeMiniProgram(e);assert.equal(localRepository().list().length,0);
 await assert.rejects(backup.restoreLocalBackup(external),/确认恢复/);
 const info=await backup.restoreLocalBackup(external,{restoreObservations:true});assert.equal(info.observations,1);
 const [copy]=localRepository().list();assert.equal(copy.notes,'夕阳');assert.equal(copy.placeName,'水边');assert.equal(copy.visibility,'private');
 assert.equal(copy.communityDraft,undefined);assert.deepEqual(e.files.get(copy.imagePath),Buffer.from('ID3 example bytes'));
 await backup.restoreLocalBackup(external,{restoreObservations:true});
 assert.equal(new Set(localRepository().list().map(o=>o.id)).size,2);
});
test('0.4.126 • missing storage mirror, damaged archive and interrupted observation writes do not replace records',async()=>{
 const e=environment(),{localRepository}=require('../.test-build/services/repository.js');
 e.files.set('/user/original.jpg',Buffer.from('complete original'));const r=localRepository();
 e.failKV();const row=r.save({source:'camera',imagePath:'/user/original.jpg',birdName:'白鹭',notes:'远处'});
 assert.deepEqual(localRepository().list().map(o=>o.id),[row.id]);
 const out=await backup.exportLocalBackup([],{observationIds:[row.id]});
 const bytes=e.files.get(out.path);bytes[bytes.length-5]^=1;
 await assert.rejects(backup.restoreLocalBackup(out.path,{restoreObservations:true}),/校验/);
 e.failDisk();assert.throws(()=>r.update(row.id,{birdName:'修改'}));assert.equal(localRepository().list()[0].birdName,'白鹭');
});

test('0.4.157 • migrate real photo, editable journal, linked note and GCJ place without a login',async()=>{
 const e=environment(),{doc}=fixture(e);
 const fs=require('node:fs'),path=require('node:path');
 const original=fs.readFileSync(path.resolve(__dirname,'../miniprogram/travel/assets/trip-dawn.jpg'));
 for(const key of ['/user/original.jpg','/user/undo-only.jpg'])e.files.set(key,original);
 const repo=require('../.test-build/services/repository.js').localRepository();
 const analysis={analysisId:'fixture-only',kind:'photo',model:{name:'现场识别',backend:'test',revision:'v2'},state:'candidate',reason:'sample',
  candidates:[{rank:1,speciesId:'egret',scientificName:'Egretta garzetta',name:'白鹭',score:0.876,scoreType:'relative_similarity',mapped:true}],subjects:[]};
 const row=repo.save({source:'album',imagePath:'/user/original.jpg',birdName:'白鹭',notes:'湖岸',observedDate:'2026-12-25',placeName:'西岸',analysis});
 repo.save({source:'album',imagePath:'/user/other.heic',mediaKind:'photo',birdName:'树麻雀',notes:'跳过'});
 for(const [key,mediaKind] of [['voice.wav','audio'],['flight.mp4','video']]){
  const imagePath='/user/'+key;
  e.files.set(imagePath,process.env.YUJI_TEST_MEDIA?fs.readFileSync(path.join(process.env.YUJI_TEST_MEDIA,key)):Buffer.from('fixture '+key));
  repo.save({source:'album',imagePath,mediaKind,birdName:'灰喜鹊',notes:'原件'});
 }
 const notes=require('../.test-build/services/field-notes.js');
 notes.saveFieldNote(notes.blankFieldNote().id,{title:'晨雾',body:'两只白鹭',tags:['湿地'],observationId:row.id,pinned:true,folderId:''},0);
 let page;
 global.Page=p=>page=p;
 require('../.test-build/field/backup/index.js');
 page.setData=v=>Object.assign(page.data,v);
 page.refresh();
 assert.equal(page.data.selectedObservations,0);
 assert.equal(page.data.observations.length,4);
 page.data.androidMode=true;page._visible=true;page.refresh();
 assert.equal(page.data.omitted,1);assert.equal(page.data.selectedObservations,3);
 assert.ok(page.data.observations.some(o=>o.id===row.id));assert.equal(page.data.rows[0].id,doc.id);
 page.togglePlaces();await page.generate();
 assert.equal(backup.inspectLocalBackup(page.data.readyPath).places,0);
 page.togglePlaces();assert.equal(page.data.readyPath,'');await page.generate();
 assert.equal(page.data.error,'');
 const file=page.data.readyPath,info=backup.inspectLocalBackup(file);
 assert.deepEqual([info.journals,info.notes,info.observations,info.places,info.photos],[1,1,3,1,4]);
 assert.equal(e.files.get(file).indexOf(Buffer.from('other.heic')),-1);
 assert.deepEqual(e.files.get('/user/original.jpg'),original);
 if(process.env.YUJI_TEST_BACKUP)fs.writeFileSync(process.env.YUJI_TEST_BACKUP,e.files.get(file),{flag:'wx'});
 await assert.rejects(backup.exportLocalBackup([],{android:true,includePlaces:false,includeNotes:false}),/没有可迁移/);
});

test('twelve same-title journals bypass a full WeChat filesystem, encrypted with dropped ACK and desktop readback',async t=>{
 const disk=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
 const {receiver,verifyFile}=require('../tools/receive/receive.cjs');
 const {pairing,sendToDesk}=require('../.test-build/field/services/desk.js');
 const e=environment(),ids=[],originals=new Map();
 for(let i=0;i<12;i++){
  const src='/user/bird-'+i+'.jpg',photo=Buffer.alloc(7*1048576,i);
  e.files.set(src,photo);
  const d=m.makeJournal([{id:'a',src,label:'bird',sample:false,selected:true,persisted:true}],'我的观鸟手帐');
  state.saveJournalState(d,state.editorHistory([],[]));ids.push(d.id);originals.set(d.id,photo);
 }
 assert.equal(m.readJournals().length,12);
 const before=structuredClone(m.readJournals());
 let writes=0;
 e.fs.writeFileSync=e.fs.appendFileSync=()=>{writes++;throw Error('file storage limit is exceeded')};
 const opts={android:true,includePlaces:false,includeNotes:false};
 await assert.rejects(backup.exportLocalBackup(ids,opts),/64 MiB/);
 const folder=process.env.YUJI_DESK_TEST||disk.mkdtempSync(path.join(require('node:os').tmpdir(),'yuji-'));
 if(!process.env.YUJI_DESK_TEST)t.after(()=>disk.rmSync(folder,{recursive:true,force:true}));
 const key=crypto.randomBytes(32),rx=receiver(folder,key),code='YUJI1|192.168.1.42|34567|'+key.toString('hex');
 assert.throws(()=>pairing(code.replace('192.168.1.42','1.1.1.1')));
 const plans=backup.batches(ids,opts);
 assert.equal(plans.length,2);
 wx.getRandomValues=({length,success})=>success({randomValues:Uint8Array.from(crypto.randomBytes(length)).buffer});
 let dropped=false,frames=0,max=0;
 wx.request=({data,success,fail})=>{
  const packet=Buffer.from(data);frames++;max=Math.max(max,packet.length);
  if(frames===1){const bad=Buffer.from(packet);bad[25]^=1;assert.throws(()=>rx.consume(bad));}
  const response=rx.consume(packet);
  if(frames===5){dropped=true;return fail();}
  success({statusCode:200,data:Uint8Array.from(response).buffer});
 };
 let progress=0;
 await sendToDesk(pairing(code),plans,opts,n=>{progress=n});
 assert.ok(dropped&&max<=262173);assert.equal(progress,100);
 assert.equal(rx.state.complete,true);
 const report=JSON.parse(disk.readFileSync(path.join(folder,'verified.json'),'utf8'));
 assert.equal(report.journals,12);
 for(const part of report.files){
  const file=path.join(folder,part.file);
  assert.equal(verifyFile(file).sha.toString('hex'),part.sha256);
  const raw=disk.readFileSync(file),end=12+raw.readUInt32LE(8),manifest=JSON.parse(raw.subarray(12,end));
  let cursor=end+4;
  for(const entry of manifest.media){
   const j=manifest.journals.find(j=>j.elements.some(a=>a.src==='bird-backup:'+entry.id));
   assert.ok(j&&originals.has(j.id));assert.ok(raw.subarray(cursor,cursor+entry.size).equals(originals.get(j.id)));
   originals.delete(j.id);cursor+=entry.size+4;
  }
 }
 assert.equal(originals.size,0);assert.equal(writes,0);assert.deepEqual(e.deleted,[]);
 assert.deepEqual(m.readJournals(),before);rx.stop();
});

test('manual export failure and cleanup leave the original and legacy sync copies intact',async()=>{
 const e=environment(),{doc}=fixture(e),guard=require('../.test-build/field/services/rescue-files.js');
 const legacy=await backup.exportLocalBackup([doc.id]),append=e.fs.appendFileSync;
 e.files.set('/user/original.jpg',Buffer.alloc(300000,17));
 e.fs.appendFileSync=()=>{throw Error('fs_appendFileSync:fail the maximum size of the file storage limit is exceeded')};
 await assert.rejects(backup.exportLocalBackup([doc.id],{manual:true}),/空间/);
 e.fs.appendFileSync=append;assert.equal(guard.listArchives().length,1);
 const manual=await backup.exportLocalBackup([doc.id],{manual:true}),outside=externalCopy(e,manual.path);
 const list=guard.listArchives(),row=list.find(x=>x.manual);
 assert.ok(row.valid);
 const yes=async()=>true;
 await assert.rejects(guard.removeVerified(list.find(x=>!x.manual),outside,()=>true,yes));
 e.files.get(outside)[25]^=1;
 await assert.rejects(guard.removeVerified(row,outside,()=>true,yes));
 externalCopy(e,manual.path);
 assert.equal(await guard.removeVerified(row,outside,()=>true,async()=>false),false);
 assert.equal(await guard.removeVerified(row,outside,()=>true,yes),true);
 assert.ok(e.files.has(legacy.path)&&e.files.has(outside)&&e.files.has('/user/original.jpg'));
 assert.equal(m.readJournals().length,1);
});
