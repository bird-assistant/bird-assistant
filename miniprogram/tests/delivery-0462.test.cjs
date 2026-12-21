const {test}=require('node:test'),assert=require('node:assert/strict');
const requireBuild=path=>require('../.test-build/'+path+'.js');
function environment(){
 const store=new Map(),files=new Map();let fail=false;
 const fs={accessSync(p){if(!files.has(p))throw Error('ENOENT');},mkdirSync(){},statSync(p){if(!files.has(p))throw Error('ENOENT');return {size:files.get(p).length,isFile:()=>true};},
 writeFileSync(p,v){if(fail&&p.includes('/records-'))throw Error('disk full');files.set(p,Buffer.from(v));},appendFileSync(p,v){files.set(p,Buffer.concat([files.get(p),Buffer.from(v)]));},
 readFileSync(p,encoding,offset=0,size){if(!files.has(p))throw Error('ENOENT');const data=files.get(p).subarray(offset,size===undefined?undefined:offset+size);return encoding?data.toString(encoding):Uint8Array.from(data).buffer;},
 renameSync(a,b){files.set(b,files.get(a));files.delete(a);},unlinkSync(p){files.delete(p);},rmdirSync(){}};
 global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>fs,getStorageSync:k=>structuredClone(store.get(k)??''),setStorageSync:(k,v)=>store.set(k,structuredClone(v)),getAppBaseInfo:()=>({theme:'light'}),canIUse:()=>false};
 return {store,files,fail:()=>fail=true};
}
const input=(body='两只鸟\n\n保留换行')=>({title:'湖边记录',body,tags:['水鸟'],observationId:'obs-private',pinned:true});
function host(path,component=false){let definition;global[component?'Component':'Page']=v=>definition=v;const file=require.resolve('../.test-build/'+path+'/index.js');delete require.cache[file];require(file);const h={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const [k,v]of Object.entries(component?definition.methods:definition))if(k!=='data')h[k]=typeof v==='function'?v.bind(h):structuredClone(v);return h;}

test('notes and folders survive a KV clear, and their envelope remains readable by the legacy vault validator',()=>{
 const e=environment(),notes=requireBuild('services/field-notes'),folders=requireBuild('services/note-folders'),folder=folders.createNoteFolder('湖边');
 const n=notes.saveFieldNote('n',{...input(),folderId:folder.id,location:{name:'水岸',latitude:40,longitude:116}},0);folders.renameNoteFolder(folder.id,'水岸',folder.name);e.store.clear();
 assert.equal(notes.readFieldNotes()[0].body,n.body);assert.equal(folders.readNoteFolders()[0].name,'水岸');
 const current=[...e.files.entries()].filter(([p])=>/records-\d.json$/.test(p)).map(([,v])=>JSON.parse(v)).sort((a,b)=>b.revision-a.revision)[0];
 assert.ok(Object.keys(current.values).every(k=>['places','journals'].includes(k)));let sum=2166136261;for(const c of JSON.stringify(current.values))sum=Math.imul(sum^c.charCodeAt(0),16777619)>>>0;assert.equal(current.checksum,sum);assert.equal(current.extras.notes.items[0].id,'n');
});
test('v4 backups restore text, folders, optional location and recycle state after a complete local wipe',async()=>{
 const e=environment(),notes=requireBuild('services/field-notes'),folders=requireBuild('services/note-folders'),backup=requireBuild('field/services/local-backup'),f=folders.createNoteFolder('水岸');
 const n=notes.saveFieldNote('note',{...input(),folderId:f.id,location:{name:'选定的公园',latitude:40,longitude:116}},0);notes.trashFieldNote(n.id,n.revision);const before=notes.readFieldNotes();
 const out=await backup.exportLocalBackup([]);assert.equal(out.info.notes,1);assert.equal(out.info.folders,1);const bytes=Buffer.from(e.files.get(out.path));e.files.clear();e.store.clear();e.files.set('/outside/notes.birdbackup',bytes);
 const result=await backup.restoreLocalBackup('/outside/notes.birdbackup');assert.equal(result.notes,1);assert.equal(result.folders,1);assert.deepEqual(notes.readFieldNotes(),before);assert.equal(folders.readNoteFolders()[0].id,f.id);assert.equal(e.store.has('bird-assistant.floating-note.enabled.v1'),false);
 const again=await backup.restoreLocalBackup('/outside/notes.birdbackup');assert.equal(again.notes,0);assert.equal(again.folders,0);
});
test('restoring notes preserves newer originals and remaps conflicting folders, without duplicate IDs',()=>{
 environment();const {mergeNotesArchive}=requireBuild('field/services/notes-backup'),stamp='2026-12-04T07:00:00.000Z';
 const note={...input(),id:'n',folderId:'f',createdAt:stamp,updatedAt:stamp,deletedAt:'',revision:2};const current={notes:[note],folders:[{id:'f',name:'现有目录'}]},incoming={notes:[{...note,body:'备份文字',revision:1}],folders:[{id:'f',name:'备份目录'}]};
 const merged=mergeNotesArchive(current,incoming);assert.equal(merged.notes[0].body,note.body);assert.equal(merged.noteCopies,1);assert.equal(merged.notes[1].body,'备份文字');assert.notEqual(merged.notes[1].id,'n');assert.notEqual(merged.notes[1].folderId,'f');assert.match(merged.notes[1].title,/恢复副本/);assert.equal(current.notes.length,1);
 const full={notes:Array.from({length:300},(_,i)=>({...note,id:'n'+i})),folders:current.folders};assert.throws(()=>mergeNotesArchive(full,incoming),/300篇/);assert.equal(full.notes.length,300);
});
test('failed v4 restore commits leave all existing collections unchanged; notes can be excluded explicitly',async()=>{
 const e=environment(),notes=requireBuild('services/field-notes'),backup=requireBuild('field/services/local-backup');const n=notes.saveFieldNote('n',input(),0),out=await backup.exportLocalBackup([]);notes.saveFieldNote(n.id,input('新的原文'),n.revision);const before=notes.readFieldNotes();
 const excluded=await backup.exportLocalBackup([],{includeNotes:false});assert.equal(excluded.info.notes,0);e.fail();await assert.rejects(backup.restoreLocalBackup(out.path),/本地资料保存失败/);assert.deepEqual(notes.readFieldNotes(),before);
});
test('the bird-news preview opens the same observation route after a cancelled drag, with location actions independent',()=>{
 environment();const p=host('travel/components/field-map',true),opened=[];p.data.mapPreview={id:'obs_one'};p.openDetail=(...args)=>opened.push(args);const g=p.panelGesture();g.begin({touches:[{clientX:0,clientY:0}]});g.move({touches:[{clientX:0,clientY:20}]});g.end({});assert.equal(g.consumesTap(),true);p.openPreview();assert.deepEqual(opened,[['record','obs_one']]);
 const source=require('node:fs').readFileSync('miniprogram/travel/components/field-map/index.wxml','utf8'),button=source.match(/<button[^>]*class="component-button preview-main[^>]*>/)[0];assert.match(button,/bindtap="openPreview"/);assert.doesNotMatch(button,/catchtouch/);
});
test('the library uses fixed-radius edge motion and scrolls 1000 events without querying native layout',t=>{
 environment();t.mock.timers.enable({apis:['setTimeout']});const motion=requireBuild('field/services/library-motion'),p=host('field/hub');p.data.screen='library';p.data.atlas={index:[{id:'a'},{id:'b'},{id:'c'}]};p.data.atlasActive='a';p._atlasAnchors=[{id:'a',top:150},{id:'b',top:650},{id:'c',top:1000}];wx.createSelectorQuery=()=>{throw Error('scroll measured layout');};
 for(let i=0;i<1000;i++)p.onPageScroll({scrollTop:i});assert.equal(p.data.atlasActive,'c');t.mock.timers.tick(150);assert.match(p.data.atlasRailStyle,/^top:90px;height:40px;/);assert.match(p.data.atlasRailMotion,/atlas-jelly-v-/);assert.doesNotMatch(motion.libraryIndicator(0,2),/scale|transform/);assert.match(motion.libraryIndicator(0,2),/width:calc/);p.stopAtlasMotion();
 const source=require('node:fs').readFileSync('miniprogram/field/hub/index.wxml','utf8'),tabs=source.match(/<view class="atlas-tabs">[\s\S]*?<\/view>/)[0],rail=source.match(/<button wx:for="{{atlas.index}}"[^>]*>/)[0];assert.ok(source.includes('atlas-tab-selected')&&source.includes('atlas-order-selected'));assert.doesNotMatch(tabs+rail,/\? 'active'/);
});
test('density bins preserve loaded public counts, remain bounded and never create probability values',()=>{
 environment();const {occurrenceDensity}=requireBuild('travel/services/occurrence-density');const areas=Array.from({length:250},(_,i)=>({id:String(i),name:'公开区域',latitude:-80+(i%160),longitude:-179+(i*11)%358,records:i+1}));const result=occurrenceDensity(areas);
 assert.ok(result.polygons.length<=80);assert.equal(result.cells.reduce((sum,c)=>sum+c.records,0),31375);assert.equal(result.records,31375);assert.ok(result.polygons.every(p=>p.points.length===24&&p.points.every(v=>v.latitude>=-90&&v.latitude<=90&&v.longitude>=-180&&v.longitude<=180)));assert.equal('probability' in result,false);assert.equal(occurrenceDensity([{latitude:90,longitude:0,records:1}]).polygons.length,0);
});
test('journal cards use the selected public attachment, reject private sources and never share a local file path',()=>{
 environment();const {journalShareCard,sharedPublicationPages}=requireBuild('journal/services/journal-share-link');const pages=sharedPublicationPages({visibility:'public',status:'approved',gallery:[{kind:'photo',image:'/p'},{kind:'journal',label:'第一页',image:'/j1'},{kind:'photo',image:'/p2'},{kind:'journal',label:'第二页',image:'/j2'}]});assert.deepEqual(pages.map(p=>p.index),[1,3]);assert.throws(()=>sharedPublicationPages({visibility:'private',gallery:[]}),/不可见/);assert.throws(()=>sharedPublicationPages({visibility:'public',status:'withdrawn'}),/不可见/);
 const share=journalShareCard('public-id',3,'第二页','wxfile://private');assert.match(share.path,/publication=public-id&index=3$/);assert.equal(share.imageUrl,undefined);assert.equal(journalShareCard('',0,'').path,'/pages/home/index');
 const p=host('journal/shared');p.onLoad({message:'private-message'});p.setData({canShare:true,image:'wxfile://private'});assert.equal(p.onShareAppMessage().path,'/pages/home/index');
});
test('journal reader page turns preserve actual gallery indexes in WeChat cards and a withdrawn image clears sharing',()=>{
 environment();const p=host('journal/shared');p.onLoad({publication:'pub',index:'1'});p.setData({canShare:true,pages:[{index:1,image:'https://example.test/1',label:'第一张'},{index:3,image:'https://example.test/3',label:'第二张'}],image:'https://example.test/1'});p.turn({currentTarget:{dataset:{delta:1}}});assert.match(p.onShareAppMessage().path,/index=3$/);assert.equal(p.data.current,1);p.imageFailed();assert.equal(p.data.canShare,false);assert.equal(p.data.image,'');assert.equal(p.onShareAppMessage().path,'/pages/home/index');
});
test('unconfigured and unavailable map AI stops before a model request and reports the actual service state',async t=>{
 environment();const community=requireBuild('services/community'),calls=[];t.mock.method(community,'api',async path=>{calls.push(path);return {version:1,configured:false};});const p=host('travel/components/bird-finder',true);p.data._active=true;p.data.birds=[{id:'duck',name:'鸳鸯'}];p.triggerEvent=()=>{};await p.askAi();assert.deepEqual(calls,['/api/v1/map/find-birds-capabilities']);assert.match(p.data.adviceNotice,/尚未配置/);assert.equal(p.data.adviceBusy,false);
 const {finderFailure}=requireBuild('travel/services/finder-status');assert.match(finderFailure({statusCode:404}),/暂不可用/);assert.match(finderFailure({code:'FINDER_NO_SOURCES'}),/可靠公开来源/);assert.match(finderFailure({statusCode:429}),/额度/);
});
test('changing finder inputs while readiness is pending prevents the stale model request',async t=>{
 environment();const community=requireBuild('services/community'),calls=[];let ready;t.mock.method(community,'api',path=>{calls.push(path);return new Promise(resolve=>ready=resolve);});const p=host('travel/components/bird-finder',true);p.data._active=true;p.data.birds=[{id:'duck',name:'鸳鸯'}];p.triggerEvent=()=>{};const job=p.askAi();p.invalidateAdvice();ready({version:1,configured:true});await job;assert.equal(calls.length,1);assert.deepEqual(p.data.advice,[]);assert.equal(p.data.adviceBusy,false);
});
test('a public journal card can load without login, while publicRead cannot bypass private or write authentication',async t=>{
 environment();const community=requireBuild('services/community'),network=requireBuild('services/vision-network');let authenticated=0,requests=0;t.mock.method(network,'businessOrigin',()=> 'https://example.test');t.mock.method(network,'connectBusiness',async()=>{authenticated++;throw Error('auth required');});wx.request=options=>{requests++;options.success({statusCode:200,data:{visibility:'public',gallery:[]}});};
 await community.api('/api/v1/community/publications/public','GET',undefined,{publicRead:true});assert.equal(authenticated,0);assert.equal(requests,1);
 await assert.rejects(community.api('/api/v2/observations/private','GET',undefined,{publicRead:true}),/auth required/);await assert.rejects(community.api('/api/v1/community/publications/public','PUT',{}, {publicRead:true}),/auth required/);assert.equal(authenticated,2);assert.equal(requests,1);
});
test('a checksummed v4 archive with invalid note coordinates cannot change any existing note or folder',async()=>{
 const e=environment(),notes=requireBuild('services/field-notes'),backup=requireBuild('field/services/local-backup'),protectedData=requireBuild('services/protected-local-data');notes.saveFieldNote('kept',{...input(),location:{name:'原地点',latitude:40,longitude:116}},0);const out=await backup.exportLocalBackup([]),before=notes.readFieldNotes(),old=e.files.get(out.path),size=old.readUInt32LE(8),manifest=JSON.parse(old.subarray(12,12+size));manifest.notes[0].location.latitude=999;const metadata=Buffer.from(JSON.stringify(manifest)),header=Buffer.from('BIRDBK01\0\0\0\0'),hash=Buffer.alloc(4);header.writeUInt32LE(metadata.length,8);hash.writeUInt32LE(protectedData.checksum(metadata));e.files.set('/outside/tampered.birdbackup',Buffer.concat([header,metadata,hash,old.subarray(16+size)]));await assert.rejects(backup.restoreLocalBackup('/outside/tampered.birdbackup'),/笔记或文件夹格式/);assert.deepEqual(notes.readFieldNotes(),before);
});
test('iPhone safe areas and capsule heights keep note controls within the usable viewport',()=>{
 environment();const {headerMetrics}=requireBuild('services/layout'),{noteBounds,noteResizeLimits}=requireBuild('services/floating-note');
 for(const [width,height,status,safe]of [[320,568,20,0],[375,667,20,0],[390,844,44,34],[430,932,59,34],[780,360,0,21]]){
  const header=headerMetrics(width,status,{left:width-96,top:status+6,bottom:status+38}).headerHeight;
  for(const keyboard of [0,Math.min(300,height*.4)]){const view={width,height,top:header,bottom:90+safe,compactBottom:safe,keyboard},b=noteBounds(view,true,{width:1000,height:1000});assert.ok(b.minX+b.width<=width);assert.ok(b.minY+b.height<=height-Math.max(90+safe,keyboard));const limits=noteResizeLimits(view,b.minX,b.minY,b.width);assert.ok(limits.maxWidth<=width-24);assert.ok(limits.maxHeight<=height-Math.max(90+safe,keyboard)-b.minY);}
 }
});
test('opening a journal card as the first page has a working return to the journal tab',()=>{
 environment();const p=host('journal/shared');global.getCurrentPages=()=>[{route:'journal/shared/index'}];let destination='';wx.switchTab=o=>{destination=o.url;};p.back();assert.equal(destination,'/pages/journal/index');delete global.getCurrentPages;
});
test('an unsupported native share menu cannot reject out of the reader or lose its current image',async()=>{
 environment();const p=host('journal/shared');p.data.image='https://example.test/page';wx.showShareMenu=()=>Promise.reject(Error('unsupported'));p.shareMenu(true);await new Promise(resolve=>setImmediate(resolve));assert.equal(p.data.image,'https://example.test/page');
});
test('a valid large notes collection can be backed up beyond the older two-MiB journal metadata limit',async()=>{
 const e=environment(),protectedData=requireBuild('services/protected-local-data'),backup=requireBuild('field/services/local-backup'),notes=requireBuild('services/field-notes'),stamp='2026-12-04T07:00:00.000Z';const items=Array.from({length:300},(_,i)=>({...input('🪶'.repeat(2000)),id:'n'+i,createdAt:stamp,updatedAt:stamp,deletedAt:'',revision:1}));protectedData.commitProtectedData({notes:{version:1,items},folders:{version:1,items:[]}});const out=await backup.exportLocalBackup([]);assert.equal(out.info.notes,300);assert.ok(out.info.bytes>2*1024*1024);const bytes=Buffer.from(e.files.get(out.path));e.files.clear();e.store.clear();e.files.set('/outside/full-notes.birdbackup',bytes);await backup.restoreLocalBackup('/outside/full-notes.birdbackup');assert.equal(notes.readFieldNotes().length,300);assert.equal(notes.readFieldNotes()[299].body,items[299].body);
});
test('restoring folders cannot silently refile existing orphan notes, and identical unfiled notes do not duplicate',()=>{
 environment();const {mergeNotesArchive}=requireBuild('field/services/notes-backup'),stamp='2026-12-04T07:00:00.000Z',note={...input(),id:'n',folderId:'removed',createdAt:stamp,updatedAt:stamp,deletedAt:'',revision:1};const current={notes:[note],folders:[]};assert.equal(mergeNotesArchive(current,{notes:[note],folders:[]}).addedNotes,0);
 const merged=mergeNotesArchive(current,{notes:[{...note,id:'other'}],folders:[{id:'removed',name:'备份目录'}]});assert.notEqual(merged.folders[0].id,'removed');assert.equal(merged.notes[0].folderId,'removed');assert.equal(merged.notes[1].folderId,merged.folders[0].id);
});
test('switching account while map AI readiness is pending cannot send the old location under a new session',async t=>{
 environment();const community=requireBuild('services/community'),calls=[];let revision=1,ready;t.mock.method(community,'sessionRevision',()=>revision);t.mock.method(community,'api',path=>{calls.push(path);return new Promise(resolve=>ready=resolve);});const p=host('travel/components/bird-finder',true);p.data._active=true;p.data.birds=[{id:'duck',name:'鸳鸯'}];p.triggerEvent=()=>{};const job=p.askAi();revision++;ready({version:1,configured:true});await job;assert.equal(calls.length,1);assert.deepEqual(p.data.advice,[]);assert.equal(p.data.adviceBusy,false);
});
