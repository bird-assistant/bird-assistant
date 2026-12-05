// Real local files and separate processes; the wx adapter is controlled, not a native phone run.
import {mkdtempSync,readFileSync,writeFileSync,appendFileSync,openSync,readSync,closeSync,statSync,accessSync,mkdirSync,readdirSync,renameSync,unlinkSync,copyFile,existsSync,rmSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const script=fileURLToPath(import.meta.url),project=resolve(dirname(script),'..'),require=createRequire(import.meta.url),owner='bird_'+'a'.repeat(32);
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const phase=process.argv[2],fixture=process.argv[3];
function nativeAdapter(root){
 const store=new Map();
 const fs={accessSync,statSync,readdirSync,renameSync,unlinkSync,mkdirSync:path=>mkdirSync(path,{recursive:true}),copyFile:o=>copyFile(o.srcPath,o.destPath,error=>error?o.fail(error):o.success({})),writeFileSync:(path,data,encoding)=>writeFileSync(path,data instanceof ArrayBuffer?Buffer.from(data):data,encoding),appendFileSync:(path,data,encoding)=>appendFileSync(path,data instanceof ArrayBuffer?Buffer.from(data):data,encoding),readFileSync(path,encoding,position=0,length){if(encoding&&position===0&&length===undefined)return readFileSync(path,encoding);const size=length??statSync(path).size-position,bytes=Buffer.alloc(size),fd=openSync(path,'r');let n;try{n=readSync(fd,bytes,0,size,position);}finally{closeSync(fd);}const raw=bytes.subarray(0,n);return encoding?raw.toString(encoding):Uint8Array.from(raw).buffer;}};
 globalThis.wx={env:{USER_DATA_PATH:root},getFileSystemManager:()=>fs,getStorageSync:key=>structuredClone(store.get(key)??''),setStorageSync:(key,value)=>store.set(key,structuredClone(value)),getStorageInfoSync:()=>({keys:[...store.keys()],currentSize:0,limitSize:10240}),getAppBaseInfo:()=>({theme:'light'}),canIUse:()=>false,getImageInfo:o=>{try{const v=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height','-of','json',o.src],{encoding:'utf8'})).streams[0];o.success({width:v.width,height:v.height,path:o.src});}catch(error){o.fail(error);}}};
 return fs;
}
if(phase==='--setup'||phase==='--resume'){
 assert.ok(fixture&&fixture.startsWith(tmpdir()+'/bird-0475-contract-'));
 const root=join(fixture,'user');mkdirSync(root,{recursive:true});nativeAdapter(root);
 const storage=require(resolve(project,'.test-build/field/services/forum-storage.js')),clips=require(resolve(project,'.test-build/field/services/post-clips.js')),photos=require(resolve(project,'.test-build/field/services/post-photos.js')),transfer=require(resolve(project,'.test-build/field/services/clip-draft-transfer.js')),work={current:()=>true};
 if(phase==='--setup'){
  const audio=join(fixture,'controlled.wav'),image=join(fixture,'controlled.jpg');
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','anullsrc=r=8000:cl=mono','-t','1','-c:a','pcm_s16le',audio]);
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=0x2d5a48:s=80x60','-frames:v','1',image]);
  const clip=await clips.preservePostClip(audio,'audio','受控原始声音.wav',()=>true,1),photo=await photos.preservePostPhoto(image,'受控原始照片.jpg',()=>true);
  const draft={...clips.blankClipDraft(owner),title:'受控原件与备份',body:'只证明本机字节、放置与重启保留合同。',clip,photos:[photo]};clips.saveClipDraft(draft);assert.equal(storage.rememberForumDraft(draft),'');
  const backup=await transfer.exportClipTransfer(draft,work);assert.equal(storage.rememberForumExport(owner,backup,draft.title),'');
  const initial=await storage.forumStorageView(owner,'active',0,work);assert.equal(initial.items.length,3);assert.equal(initial.items.filter(v=>v.kind!=='backup').every(v=>!v.canRecycle),true);
  storage.beginForumFileShare(owner,backup);const held=await storage.forumStorageView(owner,'active',0,work);assert.equal(held.items.find(v=>v.kind==='backup').held,true);
  const state={clipPath:clip.path,photoPath:photo.path,backup,clipSHA256:digest(audio),photoSHA256:digest(image),backupSHA256:digest(backup),backupBytes:statSync(backup).size};
  writeFileSync(join(fixture,'state.json'),JSON.stringify(state));process.stdout.write(JSON.stringify({phase:'setup',ownerOriginalCount:2,portableVersion:2,durableUnacknowledgedSend:true})+'\n');
 }else{
  const state=JSON.parse(readFileSync(join(fixture,'state.json'),'utf8'));
  let view=await storage.forumStorageView(owner,'active',0,work),backupRow=view.items.find(v=>v.kind==='backup');assert.equal(backupRow.held,true);assert.equal(backupRow.canAcknowledge,true);
  await assert.rejects(storage.prepareForumStorageAction(owner,backupRow.id,'recycle',work));assert.equal(storage.acknowledgeForumFileSend(owner,backupRow.id,work),1);assert.equal(digest(state.backup),state.backupSHA256);
  const originalRow=view.items.find(v=>v.kind==='audio');await assert.rejects(storage.prepareForumStorageAction(owner,originalRow.id,'recycle',work));
  clips.saveClipDraft(clips.blankClipDraft(owner));clips.saveClipDraft(clips.blankClipDraft(owner));
  const act=async(id,action)=>storage.applyForumStorageAction(await storage.prepareForumStorageAction(owner,id,action,work),work);
  await act(originalRow.id,'recycle');await act(backupRow.id,'recycle');let bin=await storage.forumStorageView(owner,'recycled',0,work);assert.equal(bin.items.length,2);assert.equal(existsSync(state.clipPath),false);assert.equal(existsSync(state.backup),false);
  await act(originalRow.id,'restore');await act(backupRow.id,'restore');assert.equal(digest(state.clipPath),state.clipSHA256);assert.equal(digest(state.photoPath),state.photoSHA256);assert.equal(digest(state.backup),state.backupSHA256);assert.equal((await transfer.validateClipTransfer(state.backup,work)).files.length,2);
  const external=join(fixture,'external.birdclip');writeFileSync(external,readFileSync(state.backup));await act(backupRow.id,'recycle');await act(backupRow.id,'purge');assert.equal(existsSync(state.backup),false);assert.equal((await storage.forumStorageView(owner,'recycled',0,work)).items.length,0);assert.equal(digest(external),state.backupSHA256);assert.equal(digest(state.clipPath),state.clipSHA256);assert.equal(digest(state.photoPath),state.photoSHA256);
  const restored=await transfer.restoreClipTransfer(external,owner,work,transfer.inspectClipTransfer(external));assert.equal(digest(restored.clip.path),state.clipSHA256);assert.equal(digest(restored.photos[0].path),state.photoSHA256);assert.equal(restored.preview,'');assert.equal(restored.pending,false);assert.equal(restored.receipt,null);assert.equal(storage.rememberForumDraft(restored),'');
  const result={phase:'resume',separateProcess:true,nativeSendHeldAcrossRestart:true,explicitAcknowledgementKeepsFile:true,bothDraftSlotsProtectedBeforeRelease:true,recycleAndRestoreOriginalBytes:true,portableBackupBytesUnchanged:true,purgeOnlyRecycledBackup:true,externalBackupAndRawOriginalsKept:true,restoredPortableVersion:2,restoredUnsubmitted:true,noImportedServerIntentOrGrant:true,originals:[{kind:'audio',sha256:state.clipSHA256,bytes:statSync(state.clipPath).size},{kind:'photo',sha256:state.photoSHA256,bytes:statSync(state.photoPath).size}],backupBytes:state.backupBytes,backupSHA256:state.backupSHA256};
  process.stdout.write(JSON.stringify(result)+'\n');
 }
}else{
 const temp=mkdtempSync(join(tmpdir(),'bird-0475-contract-')),phases=[];let passed=false;
 try{
  for(const step of ['--setup','--resume']){const p=spawnSync(process.execPath,[script,step,temp],{cwd:project,encoding:'utf8',maxBuffer:1024*1024});if(p.status!==0)throw Error(p.stderr||p.stdout||'Storage contract process failed.');phases.push(JSON.parse(p.stdout.trim()));}
  const report={version:'0.4.75',passed:true,evidence:'Actual compiled client services, Node filesystem/atomic renames and two independent processes; real FFmpeg WAV/JPEG fixtures; controlled wx adapter',setup:phases[0],restart:phases[1],boundary:'Not WeChat native filesystem/permissions/codec or OS delivery acceptance; no real account, hosted mutation or production deletion'};
  const output=resolve(project,process.env.BIRD_STORAGE_CONTRACT_OUT||'docs/design/delivery-0.4.75/forum-storage-contract.json');mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify({passed:true,output,separateProcesses:true,allOriginalsAndBackupHashesMatch:true})+'\n');passed=true;
 }finally{if(passed)rmSync(temp,{recursive:true,force:true});else process.stderr.write('Retained controlled failed fixture at '+temp+'\n');}
}
