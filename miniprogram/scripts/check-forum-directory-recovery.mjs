// Real filesystem and FFmpeg bytes across three processes. The wx adapter is controlled.
import * as nodefs from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const script=fileURLToPath(import.meta.url),project=resolve(dirname(script),'..'),require=createRequire(import.meta.url),owner='bird_'+'a'.repeat(32),work={current:()=>true};
const hash=p=>createHash('sha256').update(nodefs.readFileSync(p)).digest('hex');
const phase=process.argv[2],fixture=process.argv[3];
const tool=(name,args)=>execFileSync(name,args,{encoding:'utf8',timeout:20000,maxBuffer:2*1048576});
function adapter(user){
 const store=new Map(),fs={...nodefs,mkdirSync:p=>nodefs.mkdirSync(p,{recursive:true}),copyFile:o=>nodefs.copyFile(o.srcPath,o.destPath,e=>e?o.fail(e):o.success({})),writeFileSync:(p,v,encoding)=>nodefs.writeFileSync(p,v instanceof ArrayBuffer?Buffer.from(v):v,encoding),appendFileSync:(p,v,encoding)=>nodefs.appendFileSync(p,v instanceof ArrayBuffer?Buffer.from(v):v,encoding),readFileSync(p,encoding,position=0,length){
  if(encoding&&position===0&&length===undefined)return nodefs.readFileSync(p,encoding);const n=length??nodefs.statSync(p).size-position,raw=Buffer.alloc(n),fd=nodefs.openSync(p,'r');let count;try{count=nodefs.readSync(fd,raw,0,n,position);}finally{nodefs.closeSync(fd);}const bytes=raw.subarray(0,count);return encoding?bytes.toString(encoding):Uint8Array.from(bytes).buffer;
 }};
 const probe=p=>JSON.parse(tool('ffprobe',['-v','error','-show_entries','stream=width,height,duration:format=duration','-of','json',p]));
 globalThis.wx={env:{USER_DATA_PATH:user},getFileSystemManager:()=>fs,getStorageSync:k=>structuredClone(store.get(k)??''),setStorageSync:(k,v)=>store.set(k,structuredClone(v)),getStorageInfoSync:()=>({keys:[...store.keys()]}),getAppBaseInfo:()=>({theme:'light'}),canIUse:()=>false,
  getImageInfo:o=>{try{const v=probe(o.src).streams[0];o.success({path:o.src,width:v.width,height:v.height});}catch(e){o.fail(e);}},getVideoInfo:o=>{try{const p=probe(o.src),v=p.streams[0];o.success({duration:Number(p.format.duration),width:v.width,height:v.height});}catch(e){o.fail(e);}}
 };return fs;
}
if(['--seed','--interrupt','--resume'].includes(phase)){
 assert.ok(fixture&&fixture.startsWith(join(tmpdir(),'bird-0497-media-repair-')));const user=join(fixture,'user');nodefs.mkdirSync(user,{recursive:true});const fs=adapter(user),ledger=require(resolve(project,'.test-build/services/forum-storage.js')),repair=require(resolve(project,'.test-build/maintenance/services/forum-directory-repair.js')),clips=require(resolve(project,'.test-build/field/services/post-clips.js')),photos=require(resolve(project,'.test-build/field/services/post-photos.js')),transfer=require(resolve(project,'.test-build/field/services/clip-draft-transfer.js'));
 const home=join(user,'bird-assistant-originals/forum-storage',owner),statePath=join(fixture,'state.json');
 if(phase==='--seed'){
  const wav=join(fixture,'sound.wav'),jpg=join(fixture,'photo.jpg'),mp4=join(fixture,'video.mp4');
  tool('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','anullsrc=r=8000:cl=mono','-t','1','-c:a','pcm_s16le',wav]);
  tool('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=0x285b49:s=80x60','-frames:v','1',jpg]);
  tool('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=0x285b49:s=160x120:r=10','-t','0.5','-c:v','libx264','-pix_fmt','yuv420p',mp4]);
  const audio=await clips.preservePostClip(wav,'audio','林间声音🪶.wav',()=>true,1),photo=await photos.preservePostPhoto(jpg,'水岸照片.jpg',()=>true),video=await clips.preservePostClip(mp4,'video','水岸视频.mp4',()=>true);
  const draft={...clips.blankClipDraft(owner),title:'受控素材目录修复',body:'保留原始文件、草稿与原提交意图。',clip:audio,photos:[photo],pending:true,preview:'preview_'+'c'.repeat(32)};clips.saveClipDraft(draft);clips.saveClipDraft(draft);assert.equal(ledger.rememberForumDraft(draft),'');assert.equal(ledger.rememberForumDraft({...draft,clip:video,photos:[]}),'');
  const backup=await transfer.exportClipTransfer(draft,work);assert.equal(ledger.rememberForumExport(owner,backup,'独立媒体草稿'),'');ledger.beginForumFileShare(owner,backup);
  nodefs.writeFileSync(join(home,'index-0.json'),'broken controlled directory bytes');nodefs.copyFileSync(join(home,'index-1.json'),join(home,'index-0.json.pending'));
  const originalPaths=[audio.path,photo.path,video.path,backup],draftPaths=[0,1].map(i=>join(user,'bird-assistant-originals/forum-clips',owner+'-'+i+'.json'));
  const state={owner,home,originals:originalPaths.map(path=>({path,sha256:hash(path),bytes:nodefs.statSync(path).size})),media:[audio.path,photo.path,video.path],backup,drafts:draftPaths.map(path=>({path,sha256:hash(path)})),slots:['index-0.json','index-1.json','index-0.json.pending'].map(name=>({name,sha256:hash(join(home,name)),bytes:nodefs.statSync(join(home,name)).size}))};
  nodefs.writeFileSync(statePath,JSON.stringify(state));console.log(JSON.stringify({phase:'seed',realOriginals:3,backup:1,oldSlots:3,unacknowledgedNativeSend:true}));
 }else{
  const state=JSON.parse(nodefs.readFileSync(statePath,'utf8')),unchanged=()=>{for(const f of [...state.originals,...state.drafts])assert.equal(hash(f.path),f.sha256);};
  if(phase==='--interrupt'){
   const inspection=repair.inspectForumDirectory(owner);assert.equal(inspection.interrupted,false);assert.equal(inspection.options[0].items,4);await assert.rejects(repair.prepareForumDirectoryRepair(inspection,inspection.options[0].key,work),/发送/);const expected=ledger.forumFileSends(owner);assert.equal(expected.length,1);assert.equal(ledger.acknowledgeForumSends(owner,expected,work),1);
   const plan=await repair.prepareForumDirectoryRepair(inspection,inspection.options[0].key,work);assert.equal(plan.items,4);const rename=fs.renameSync;fs.renameSync=(a,b)=>{if(b===join(home,'index-1.json'))throw Error('controlled power loss before second commit');return rename(a,b);};await assert.rejects(repair.applyForumDirectoryRepair(plan,work),/controlled power loss/);unchanged();assert.ok(nodefs.existsSync(join(home,'directory-repair-v1.json')));console.log(JSON.stringify({phase:'interrupt',restartSendHeld:true,explicitAcknowledgementOnly:true,firstIndexCommitted:true,secondIndexInterrupted:true,allOriginalAndDraftHashesMatch:true}));
  }else{
   const inspection=repair.inspectForumDirectory(owner);assert.equal(inspection.interrupted,true);assert.equal(inspection.options[0].key,'resume');const plan=await repair.prepareForumDirectoryRepair(inspection,'resume',work);assert.equal(plan.resuming,true);await repair.applyForumDirectoryRepair(plan,work);unchanged();assert.equal(repair.inspectForumDirectory(owner).healthy,true);assert.equal(nodefs.existsSync(join(home,'directory-repair-v1.json')),false);assert.equal(nodefs.existsSync(join(home,'index-0.json.pending')),false);assert.equal((await transfer.validateClipTransfer(state.backup,work)).files.length,2);assert.equal(clips.readClipDraft(owner).pending,true);console.log(JSON.stringify({phase:'resume',resumed:true,allOriginalAndDraftHashesMatch:true,pendingSubmissionUnchanged:true,portableBackupReadable:true}));
  }
 }
}else{
 if(phase)throw Error('Usage: node scripts/check-forum-directory-recovery.mjs');
 const compile=spawnSync(process.execPath,[resolve(project,'node_modules/typescript/bin/tsc'),'--noEmit','false','--module','Node16','--moduleResolution','Node16','--outDir','.test-build','--rootDir','miniprogram'],{cwd:project,stdio:'inherit',timeout:60000});if(compile.status!==0)throw Error('Current production sources did not compile; recovery contract did not run.');
 const temp=nodefs.mkdtempSync(join(tmpdir(),'bird-0497-media-repair-')),phases=[];let passed=false;
 try{
  for(const action of ['--seed','--interrupt','--resume']){const p=spawnSync(process.execPath,[script,action,temp],{cwd:project,encoding:'utf8',timeout:120000,maxBuffer:2*1048576});if(p.status!==0)throw Error(p.stderr||p.stdout||'Controlled recovery process failed');phases.push(JSON.parse(p.stdout.trim()));}
  const python=String.raw`import json,hashlib,subprocess,sys,pathlib
p=pathlib.Path(sys.argv[1]);s=json.loads((p/'state.json').read_text());home=pathlib.Path(s['home'])
digest=lambda path:hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest()
for f in s['originals']+s['drafts']:assert digest(f['path'])==f['sha256']
groups=[x for x in (home/'directory-repairs').iterdir() if (x/'completed.json').exists()];assert len(groups)==1
group=groups[0];assert (group/'plan.json').read_bytes()==(group/'completed.json').read_bytes()
for old in s['slots']:
 q=group/(old['name']+'.bin');assert digest(q)==old['sha256'] and q.stat().st_size==old['bytes']
def fnv(value):
 raw=json.dumps(value,ensure_ascii=False,separators=(',',':')).encode('utf-16-le');h=2166136261
 for i in range(0,len(raw),2):h=((h^(raw[i]+256*raw[i+1]))*16777619)&0xffffffff
 return h
for i in [0,1]:
 v=json.loads((home/('index-'+str(i)+'.json')).read_text());assert v['checksum']==fnv(v['value']) and v['value']['owner']==s['owner'] and len(v['value']['items'])==4
for path in s['media']:subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-i',path,'-f','null','-'],check=True,timeout=20,capture_output=True)
print(json.dumps({'passed':True,'independentPythonSHA256':True,'independentUTF16Checksum':True,'archivedSlots':len(s['slots']),'realOriginalsDecoded':len(s['media']),'backupAndDraftHashesExact':True}))
`;
  const independent=JSON.parse(tool('python',['-c',python,temp])),report={version:'0.4.97',passed:true,basis:'Actual compiled services, real Node filesystem/renames and FFmpeg JPEG/WAV/H264 bytes; three separate client processes plus independent Python verification.',phases,independent,boundary:'Controlled wx adapter and account, not native WeChat filesystem/codec, real accounts/devices, provider access or external delivery acceptance.'};
  const output=resolve(project,process.env.BIRD_FORUM_RECOVERY_OUT||'.test-output/forum-directory-recovery.json');nodefs.mkdirSync(dirname(output),{recursive:true});nodefs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:true,separateClientProcesses:3,independentPython:true,archivedSlots:3,realOriginalsDecoded:3,backupAndDraftHashesExact:true,output}));passed=true;
 }finally{if(passed)nodefs.rmSync(temp,{recursive:true,force:true});else console.error('Retained controlled failed fixture at '+temp);}
}
