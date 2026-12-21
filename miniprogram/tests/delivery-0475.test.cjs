const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,build,host}=require('./helpers/received-books.cjs');
const OWNER='bird_'+'a'.repeat(32),OTHER='bird_'+'b'.repeat(32),ROOT='/user/bird-assistant-originals';
const work={current:()=>true};
function reload(path){const full=require.resolve('../.test-build/'+path+'.js');delete require.cache[full];return require(full);}
function env(){
 const e=environment(),rename=e.f.renameSync;e.f.renameSync=(a,b)=>{if(e.fail.rename)throw Error('rename failed');e.files.delete(b);rename(a,b);};
 e.f.mkdirSync=path=>{const parts=path.split('/').filter(Boolean);for(let i=1;i<=parts.length;i++)e.dirs.add('/'+parts.slice(0,i).join('/'));};
 e.f.copyFile=o=>{try{e.f.writeFileSync(o.destPath,e.files.get(o.srcPath));o.success({});}catch(error){o.fail(error);}};
 wx.getStorageInfoSync=()=>({keys:[...e.store.keys()],currentSize:0,limitSize:10240});
 wx.getWindowInfo=()=>({windowWidth:390,windowHeight:844,screenHeight:844,safeArea:{bottom:810},statusBarHeight:44});wx.getMenuButtonBoundingClientRect=()=>({left:294,top:50,bottom:82});
 const s=reload('field/services/forum-storage');reload('field/services/clip-draft-transfer');return {...e,s};
}
function source(e,name='sound',kind='audio',owner=OWNER){const path=ROOT+'/forum-clips/'+name+(kind==='video'?'.mp4':'.mp3'),raw=Buffer.alloc(40,7);raw.write(kind==='video'?'ftyp':'ID3',kind==='video'?4:0);e.files.set(path,raw);const clip={kind,path,name:name+(kind==='video'?'.mp4':'.mp3'),bytes:40,duration:2,width:kind==='video'?320:0,height:kind==='video'?180:0};return {...build('field/services/post-clips').blankClipDraft(owner),clip,title:'水岸原件',body:'先保留记录，再确认。'};}
async function rows(e,owner=OWNER,mode='active',offset=0,extra={}){return e.s.forumStorageView(owner,mode,offset,{...work,...extra});}
async function move(e,id,action='recycle',extra={}){const token=await e.s.prepareForumStorageAction(OWNER,id,action,{...work,...extra});return e.s.applyForumStorageAction(token,{...work,...extra});}
async function backup(e,n=0){const d=source(e,'backup-source-'+n),path=await build('field/services/clip-draft-transfer').exportClipTransfer(d,work);assert.equal(e.s.rememberForumExport(OWNER,path,'水岸备份 '+n),'');return {d,path};}
async function until(condition){const limit=Date.now()+5000;while(!condition()){if(Date.now()>limit)throw Error('controlled operation did not reach its acknowledgement');await new Promise(resolve=>setTimeout(resolve,1));}}
const tap=(id,action)=>({currentTarget:{dataset:{id,action}}});

test('owned inventory counts each original and generated backup while leaving untracked files untouched',async()=>{
 const e=env(),d=source(e),untracked=ROOT+'/forum-clips/legacy.mp3';e.files.set(untracked,Buffer.alloc(99));assert.equal(e.s.rememberForumDraft(d),'');const b=await backup(e),view=await rows(e);assert.equal(view.items.length,2);assert.equal(view.originalBytes,40);assert.equal(view.backupBytes,e.files.get(b.path).length);assert.equal(e.files.get(untracked).length,99);assert.equal(view.items.some(v=>v.name==='legacy.mp3'),false);assert.equal(view.items.every(v=>v.canRecycle),true);
});
test('another account cannot list or adopt a file whose ownership is already recorded',async()=>{
 const e=env(),d=source(e);assert.equal(e.s.rememberForumDraft(d),'');assert.equal((await rows(e,OTHER)).items.length,0);assert.match(e.s.rememberForumDraft({...d,owner:OTHER}),/归属/);assert.equal((await rows(e,OTHER)).items.length,0);assert.equal((await rows(e)).items[0].name,'sound.mp3');
});
test('both valid media draft slots protect sources, including the previous recovery slot',async()=>{
 const e=env(),a=source(e,'first'),b=source(e,'second'),store=build('field/services/post-clips');e.s.rememberForumDraft(a);e.s.rememberForumDraft(b);store.saveClipDraft(a);store.saveClipDraft(b);let view=await rows(e);assert.equal(view.protectedCount,2);assert.equal(view.items.every(v=>!v.canRecycle),true);store.saveClipDraft(store.blankClipDraft(OWNER));view=await rows(e);assert.equal(view.items.find(v=>v.name==='first.mp3').canRecycle,true);assert.equal(view.items.find(v=>v.name==='second.mp3').canRecycle,false);
});
test('protected original snapshots, Undo paths and escaped JSON recovery all count as references',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const p=build('services/protected-local-data');p.commitProtectedData({journals:[{editHistory:{past:[{document:{elements:[{src:d.clip.path}]}}]}}]});assert.equal((await rows(e)).items[0].canRecycle,false);p.commitProtectedData({journals:[]});assert.equal((await rows(e)).items[0].canRecycle,false);p.commitProtectedData({journals:[]});assert.equal((await rows(e)).items[0].canRecycle,true);e.store.set('bird-assistant.journal.recovery.v1.journal',JSON.stringify({document:{elements:[{src:d.clip.path}]}}).replaceAll('/','\\u002f'));assert.equal((await rows(e)).items[0].canRecycle,false);
});
test('damaged, unavailable or unfinished reference stores fail closed without changing source files',async t=>{
 for(const which of ['slot','records','pending','storage','recovery'])await t.test(which,async()=>{const e=env(),d=source(e);e.s.rememberForumDraft(d);if(which==='slot'){build('field/services/post-clips').saveClipDraft(d);e.files.set(ROOT+'/forum-clips/'+OWNER+'-1.json',Buffer.from('{broken'));}if(which==='records')e.files.set(ROOT+'/records-0.json',Buffer.from(JSON.stringify({version:1,revision:1,values:{},checksum:0})));if(which==='pending')e.files.set(ROOT+'/records-0.json.pending',Buffer.from('{}'));if(which==='storage')wx.getStorageInfoSync=()=>{throw Error('storage unavailable');};if(which==='recovery')e.store.set('bird-assistant.journal.recovery.v1.bad','{broken');const before=Buffer.from(e.files.get(d.clip.path)),v=await rows(e);assert.ok(v.problem);assert.equal(v.items[0].canRecycle,false);await assert.rejects(e.s.prepareForumStorageAction(OWNER,v.items[0].id,'recycle',work));assert.deepEqual(e.files.get(d.clip.path),before);});
});
test('recycling is byte preserving and placement is recovered from files after a fresh service load',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const id=(await rows(e)).items[0].id,raw=Buffer.from(e.files.get(d.clip.path));await move(e,id);assert.equal(e.files.has(d.clip.path),false);e.s=reload('field/services/forum-storage');const v=await rows(e,OWNER,'recycled');assert.equal(v.items[0].id,id);assert.equal(v.recycledBytes,raw.length);await move(e,id,'restore');assert.deepEqual(e.files.get(d.clip.path),raw);assert.equal((await rows(e,OWNER,'recycled')).items.length,0);
});
test('restore never overwrites an occupied original path or an existing recycle destination',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const id=(await rows(e)).items[0].id;await move(e,id);e.files.set(d.clip.path,Buffer.from('other file'));const before=new Map(e.files);await assert.rejects(e.s.prepareForumStorageAction(OWNER,id,'restore',work));assert.deepEqual(e.files,before);assert.equal((await rows(e)).items[0].state,'collision');
});
test('a changed file after consent is retained even when its length is unchanged',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const id=(await rows(e)).items[0].id,token=await e.s.prepareForumStorageAction(OWNER,id,'recycle',work),raw=Buffer.from(e.files.get(d.clip.path));raw[39]^=1;e.files.set(d.clip.path,raw);await assert.rejects(e.s.applyForumStorageAction(token,work),/文件已变化/);assert.deepEqual(e.files.get(d.clip.path),raw);assert.equal((await rows(e)).items[0].held,false);
});
test('a reference added while the confirmation is open prevents the move',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const id=(await rows(e)).items[0].id,token=await e.s.prepareForumStorageAction(OWNER,id,'recycle',work);build('field/services/post-clips').saveClipDraft(d);await assert.rejects(e.s.applyForumStorageAction(token,work),/引用/);assert.ok(e.files.has(d.clip.path));
});
test('a pinned current unsaved selection and an active file viewer prevent cleanup',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);let row=(await rows(e,OWNER,'active',0,{pinned:()=>[d.clip.path]})).items[0];assert.equal(row.canRecycle,false);const release=e.s.holdForumFile(d.clip.path);row=(await rows(e)).items[0];assert.equal(row.held,true);await assert.rejects(e.s.prepareForumStorageAction(OWNER,row.id,'recycle',work),/使用/);release();assert.equal((await rows(e)).items[0].canRecycle,true);
});
test('only a recycle-bin file can be permanently deleted and its deletion receipt is written first',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const id=(await rows(e)).items[0].id;await assert.rejects(e.s.prepareForumStorageAction(OWNER,id,'purge',work));await move(e,id);const token=await e.s.prepareForumStorageAction(OWNER,id,'purge',work);e.fail.write=true;await assert.rejects(e.s.applyForumStorageAction(token,work),/写入/);e.fail.write=false;assert.equal((await rows(e,OWNER,'recycled')).items.length,1);await move(e,id,'purge');assert.equal((await rows(e,OWNER,'recycled')).items.length,0);assert.equal((await rows(e)).items.length,0);assert.equal(e.files.has(d.clip.path),false);
});
test('a failed unlink stays visible in the recycle bin and remains recoverable',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const id=(await rows(e)).items[0].id;await move(e,id);const unlink=e.f.unlinkSync;e.f.unlinkSync=path=>{if(path.includes('/recycle/'))throw Error('busy');return unlink(path);};await assert.rejects(move(e,id,'purge'),/busy/);assert.equal((await rows(e,OWNER,'recycled')).items.length,1);e.f.unlinkSync=unlink;await move(e,id,'restore');assert.ok(e.files.has(d.clip.path));
});
test('a failed rename retains both the current file and all ownership metadata',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const id=(await rows(e)).items[0].id,before=new Map(e.files);e.fail.rename=true;await assert.rejects(move(e,id),/rename/);assert.deepEqual(e.files,before);e.fail.rename=false;assert.equal((await rows(e)).items[0].canRecycle,true);
});
test('cancellation during validation and released or forged consent tokens cannot mutate files',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const id=(await rows(e)).items[0].id,token=await e.s.prepareForumStorageAction(OWNER,id,'recycle',work);e.s.releaseForumStorageAction(token);await assert.rejects(e.s.applyForumStorageAction(token,work),/重新检查/);await assert.rejects(e.s.applyForumStorageAction({...token},work));let checks=0;await assert.rejects(e.s.prepareForumStorageAction(OWNER,id,'recycle',{current:()=>++checks<4}),/暂停/);assert.ok(e.files.has(d.clip.path));assert.equal((await rows(e)).items[0].held,false);
});
test('a corrupt ledger is retained, never replaced with an empty successful inventory',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const p=[...e.files.keys()].find(p=>p.includes('/forum-storage/')&&p.endsWith('index-1.json'));e.files.set(p,Buffer.from('{broken'));const before=new Map(e.files);await assert.rejects(rows(e),/校验失败/);assert.match(e.s.rememberForumDraft(d),/校验失败/);assert.deepEqual(e.files,before);
});
test('failed ownership writes do not invalidate a saved draft or remove its original',async()=>{
 const e=env(),d=source(e);build('field/services/post-clips').saveClipDraft(d);e.fail.write=true;assert.match(e.s.rememberForumDraft(d),/未写入|尚未写入/);e.fail.write=false;assert.equal(build('field/services/post-clips').readClipDraft(OWNER).clip.path,d.clip.path);assert.ok(e.files.has(d.clip.path));assert.equal((await rows(e)).items.length,0);assert.equal(e.s.rememberForumDraft(d),'');assert.equal((await rows(e)).items[0].canRecycle,false);
});
test('inventory pages are bounded and counts include all tracked files without revealing filesystem paths',async()=>{
 const e=env();for(let i=0;i<25;i++)assert.equal(e.s.rememberForumDraft(source(e,'file-'+i)),'');const a=await rows(e),b=await rows(e,OWNER,'active',20);assert.equal(a.items.length,20);assert.equal(a.more,true);assert.equal(a.total,25);assert.equal(a.originalBytes,1000);assert.equal(b.items.length,5);assert.equal(b.more,false);assert.equal(JSON.stringify(a.items).includes('/user/'),false);
});
test('an active native file-send hold survives page cancellation and blocks the older cleanup function',async()=>{
 const e=env(),b=await backup(e),release=e.s.beginForumFileShare(OWNER,b.path),row=(await rows(e)).items[0];assert.equal(row.held,true);assert.equal(row.canAcknowledge,false);assert.throws(()=>build('field/services/clip-draft-transfer').removeClipTransfer(b.path),/使用|确认/);assert.throws(()=>e.s.acknowledgeForumFileSend(OWNER,row.id,work),/系统仍/);release();assert.equal((await rows(e)).items[0].canRecycle,true);assert.ok(e.files.has(b.path));
});
test('after process restart an unacknowledged send remains held until explicit acknowledgement',async()=>{
 const e=env(),b=await backup(e);e.s.beginForumFileShare(OWNER,b.path);e.s=reload('field/services/forum-storage');const row=(await rows(e)).items[0];assert.equal(row.held,true);assert.equal(row.canAcknowledge,true);await assert.rejects(e.s.prepareForumStorageAction(OWNER,row.id,'recycle',work),/确认/);assert.equal(e.s.acknowledgeForumFileSend(OWNER,row.id,work),1);assert.equal((await rows(e)).items[0].canRecycle,true);assert.ok(e.files.has(b.path));
});
test('an unwriteable send marker fails before the OS can use a managed file',async()=>{
 const e=env(),b=await backup(e);e.fail.write=true;assert.throws(()=>e.s.beginForumFileShare(OWNER,b.path),/所需的文件记录/);e.fail.write=false;assert.equal((await rows(e)).items[0].held,false);assert.ok(e.files.has(b.path));
});
test('both portable versions remain readable after their files are recycled and restored',async()=>{
 const e=env(),b=await backup(e),raw=Buffer.from(e.files.get(b.path));let id=(await rows(e)).items[0].id;await move(e,id);await move(e,id,'restore');assert.deepEqual(e.files.get(b.path),raw);assert.equal(build('field/services/clip-draft-transfer').inspectClipTransfer(b.path).version,1);
 const d=source(e,'mixed'),path=ROOT+'/forum-clips/photos/photo.jpg',bytes=Buffer.alloc(40,4);bytes.set([255,216,255,224]);e.files.set(path,bytes);d.photos=[{path,name:'照片',extension:'jpg',bytes:40,width:80,height:60}];const mixed=await build('field/services/clip-draft-transfer').exportClipTransfer(d,work);assert.equal(e.s.rememberForumExport(OWNER,mixed,'有序照片备份'),'');id=(await rows(e)).items.find(v=>v.name==='有序照片备份').id;await move(e,id);await move(e,id,'restore');assert.equal((await build('field/services/clip-draft-transfer').validateClipTransfer(mixed,work)).files.length,2);
});
test('same-size damaged clip copies fail and clean only their newly allocated target',async()=>{
 const e=env(),d=source(e),target=ROOT+'/forum-clips/destination.mp3',before=Buffer.from(e.files.get(d.clip.path));e.f.copyFile=o=>{const wrong=Buffer.from(e.files.get(o.srcPath));wrong[39]^=1;e.files.set(o.destPath,wrong);o.success({});};await assert.rejects(build('field/services/post-clips').copyPostClipFile(d.clip.path,target,()=>true),/校验失败/);assert.deepEqual(e.files.get(d.clip.path),before);assert.equal(e.files.has(target),false);
});
test('clip preservation refuses an occupied destination and yields with bounded checksum reads',async()=>{
 const e=env(),d=source(e),service=build('field/services/post-clips'),target=ROOT+'/forum-clips/target.mp3';e.files.set(target,Buffer.from('existing independent file'));await assert.rejects(service.copyPostClipFile(d.clip.path,target,()=>true),/已存在/);assert.equal(e.files.get(target).toString(),'existing independent file');e.files.delete(target);const raw=Buffer.alloc(700000,3);raw.write('ID3');e.files.set(d.clip.path,raw);const read=e.f.readFileSync,lengths=[];e.f.readFileSync=(p,encoding,offset,n)=>{if(n!==undefined)lengths.push(n);return read(p,encoding,offset,n);};await service.copyPostClipFile(d.clip.path,target,()=>true);assert.ok(Math.max(...lengths)<=262144);assert.deepEqual(e.files.get(target),raw);
});
test('the page keeps a stored-file native send held through cancellation and releases it on acknowledgement',async()=>{
 const e=env(),b=await backup(e),id=(await rows(e)).items[0].id,p=host('field/post-clip');p._active=true;p._owner=OWNER;p._revision=build('services/community').sessionRevision();p._draft=b.d;p.setData({storageOpen:true});let os;wx.shareFileMessage=o=>os=o;const task=p.sendStorageFile(tap(id));await until(()=>os);p.cancel();assert.equal((await rows(e)).items[0].held,true);assert.ok(e.files.has(b.path));os.success({});await task;assert.equal((await rows(e)).items[0].held,false);assert.equal(p.data.storageSending,false);
});
test('a native refresh tap reloads the first page rather than becoming a truthy append flag',async()=>{
 const e=env();for(let i=0;i<21;i++)e.s.rememberForumDraft(source(e,'row-'+i));const p=host('field/post-clip');p._active=true;p._owner=OWNER;p._revision=build('services/community').sessionRevision();p._draft=build('field/services/post-clips').blankClipDraft(OWNER);await p.refreshStorage();assert.equal(p.data.storageItems.length,20);await p.refreshStorage(true);assert.equal(p.data.storageItems.length,21);p.reloadStorage({currentTarget:{dataset:{}}});await until(()=>!p.data.storageBusy);assert.equal(p.data.storageItems.length,20);assert.equal(p.data.storageOffset,0);
});
test('leaving a storage confirmation cannot apply its late approval',async t=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const id=(await rows(e)).items[0].id,p=host('field/post-clip');p._active=true;p._owner=OWNER;p._revision=build('services/community').sessionRevision();p._draft=build('field/services/post-clips').blankClipDraft(OWNER);let answer;t.mock.method(build('services/app-dialogs'),'showAppModal',()=>new Promise(resolve=>answer=resolve));const task=p.storageAction(tap(id,'recycle'));await until(()=>answer);p.onHide();answer({confirm:true});await task;assert.ok(e.files.has(d.clip.path));assert.equal((await rows(e)).items[0].held,false);
});
test('a storage reference changed during a yielding scan invalidates that snapshot',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);e.store.set('first',{});e.store.set('second',{});const get=wx.getStorageSync;let changed=false;wx.getStorageSync=key=>{const value=get(key);if(key==='second'&&!changed){changed=true;e.store.set('first',{src:d.clip.path});}return value;};const view=await rows(e);assert.match(view.problem,/发生变化/);assert.equal(view.items[0].canRecycle,false);assert.ok(e.files.has(d.clip.path));
});
test('a protected snapshot changed after it was read cannot permit cleanup from stale references',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const p=build('services/protected-local-data');p.commitProtectedData({journals:[]});p.commitProtectedData({journals:[]});const path=ROOT+'/records-0.json',read=e.f.readFileSync;let scheduled=false;e.f.readFileSync=(file,encoding,offset,n)=>{const value=read(file,encoding,offset,n);if(file===path&&encoding&&!scheduled){scheduled=true;setTimeout(()=>{const v=JSON.parse(e.files.get(path));v.values={journals:[{src:d.clip.path}]};let hash=2166136261;for(const char of JSON.stringify(v.values))hash=Math.imul(hash^char.charCodeAt(0),16777619)>>>0;v.checksum=hash;e.files.set(path,Buffer.from(JSON.stringify(v)));},0);}return value;};const view=await rows(e);assert.match(view.problem,/发生变化/);assert.equal(view.items[0].canRecycle,false);assert.ok(e.files.has(d.clip.path));
});
test('purging one file cannot overwrite a newer ownership entry arriving during validation',async()=>{
 const e=env(),d=source(e);d.clip.bytes=300000;e.files.set(d.clip.path,Buffer.alloc(d.clip.bytes,7));e.s.rememberForumDraft(d);const id=(await rows(e)).items[0].id;await move(e,id);const token=await e.s.prepareForumStorageAction(OWNER,id,'purge',work),bin=[...e.files.keys()].find(p=>p.includes('/recycle/')),read=e.f.readFileSync;let scheduled=false;e.f.readFileSync=(file,encoding,offset,n)=>{const value=read(file,encoding,offset,n);if(file===bin&&!encoding&&!scheduled){scheduled=true;setTimeout(()=>e.s.rememberForumDraft(source(e,'arriving')),0);}return value;};await e.s.applyForumStorageAction(token,work);const view=await rows(e);assert.equal(view.items.length,1);assert.equal(view.items[0].name,'arriving.mp3');assert.equal(view.originalBytes,40);
});
test('a damaged ownership store from another account blocks cleanup without disclosing its names',async()=>{
 const e=env(),a=source(e),b=source(e,'private-other','audio',OTHER);e.s.rememberForumDraft(a);e.s.rememberForumDraft(b);const path=[...e.files.keys()].find(p=>p.includes(OTHER+'/index-'));e.files.set(path,Buffer.from('{broken'));const view=await rows(e);assert.ok(view.problem);assert.equal(view.items.length,1);assert.equal(view.items[0].name,'sound.mp3');assert.equal(view.items[0].canRecycle,false);assert.equal(JSON.stringify(view).includes('private-other'),false);
});
test('a late photo viewer acknowledgement clears old-account data and releases only its file hold',async t=>{
 const e=env(),d=source(e),path=ROOT+'/forum-clips/photos/photo.jpg',raw=Buffer.alloc(40,8);raw.set([255,216,255,224]);e.files.set(path,raw);d.photos=[{path,name:'照片',extension:'jpg',bytes:40,width:80,height:60}];e.s.rememberForumDraft(d);const id=(await rows(e)).items.find(v=>v.kind==='photo').id,c=build('services/community');let revision=c.sessionRevision();t.mock.method(c,'sessionRevision',()=>revision);const p=host('field/post-clip');p._active=true;p._owner=OWNER;p._revision=revision;p._draft=d;p.setData({storageOpen:true,storageOriginalSize:'OLD',photos:d.photos,title:'old account'});let viewer;wx.previewImage=o=>viewer=o;await p.viewStorageFile(tap(id));revision++;viewer.complete({});assert.equal(p._owner,'');assert.equal(p.data.storageOpen,false);assert.equal(p.data.storageOriginalSize,'0 B');assert.deepEqual(p.data.photos,[]);assert.equal(p._native,false);assert.deepEqual(e.files.get(path),raw);assert.equal((await rows(e)).items.find(v=>v.id===id).held,false);
});
test('a source changed during a successful native copy does not become a falsely verified original',async()=>{
 const e=env(),d=source(e),target=ROOT+'/forum-clips/target.mp3',changed=Buffer.from(e.files.get(d.clip.path));changed[39]^=1;e.f.copyFile=o=>{e.files.set(o.destPath,Buffer.from(e.files.get(o.srcPath)));e.files.set(o.srcPath,changed);o.success({});};await assert.rejects(build('field/services/post-clips').copyPostClipFile(d.clip.path,target,()=>true),/校验失败/);assert.equal(e.files.has(target),false);assert.deepEqual(e.files.get(d.clip.path),changed);
});
test('a corrupt restart send marker retains the file and cannot be acknowledged as successful',async()=>{
 const e=env(),b=await backup(e);e.s.beginForumFileShare(OWNER,b.path);e.s=reload('field/services/forum-storage');const marker=[...e.files.keys()].find(p=>p.includes('/sending/')),v=JSON.parse(e.files.get(marker));v.checksum=0;e.files.set(marker,Buffer.from(JSON.stringify(v)));const view=await rows(e);assert.ok(view.problem);assert.equal(view.items[0].canRecycle,false);assert.equal(view.items[0].canAcknowledge,false);assert.throws(()=>e.s.acknowledgeForumFileSend(OWNER,view.items[0].id,work),/校验/);assert.ok(e.files.has(b.path));
});
test('an unreadable inventory is displayed as unknown instead of a successful zero-byte result',async()=>{
 const e=env(),d=source(e);e.s.rememberForumDraft(d);const file=[...e.files.keys()].find(p=>p.includes('/forum-storage/')&&p.includes('/index-'));e.files.set(file,Buffer.from('{broken'));const p=host('field/post-clip');p._active=true;p._owner=OWNER;p._revision=build('services/community').sessionRevision();p._draft=d;p.setData({storageKnown:true,storageOriginalSize:'OLD',storageCount:9,storageItems:[{id:'old'}]});await p.refreshStorage();assert.equal(p.data.storageKnown,false);assert.equal(p.data.storageOriginalSize,'未读取');assert.equal(p.data.storageCount,0);assert.deepEqual(p.data.storageItems,[]);assert.ok(p.data.storageProblem);assert.ok(e.files.has(d.clip.path));
});
