import {checksum} from '../../services/protected-local-data';
import {FileWork,fileSystem,fileStat,fileDirectory,fileNames,fileCurrent,journalFileHash,journalFileInUse,pendingJournalCopies} from './journal-file-io';
import {FileLedger,fileLedgerHome,textHash,validFileLedger,journalFileLedger,journalSendMarkers,originalFile,recycledFile,fileNonce} from './journal-file-records';

const NAMES=['index-0.json','index-1.json','index-0.json.pending','index-1.json.pending'];
const MAX=512*1024,ACTIVE='repair-v1.json';
type Snapshot={name:string;bytes:number;hash:number;present:boolean;raw:ArrayBuffer|null};
type StoredSnapshot=Pick<Snapshot,'name'|'bytes'|'hash'|'present'>;
type Intent={version:1;id:string;revision:number;value:FileLedger;snapshots:StoredSnapshot[]};
type Candidate={key:string;label:string;revision:number;count:number;pending:boolean;value:FileLedger};
export type RepairInspection={options:Array<Omit<Candidate,'value'>>;interrupted:boolean;message:string};
export type RepairPlan={label:string;items:number;missing:number;changed:number;snapshots:number;resuming:boolean};
type Prepared={intent:Intent;before:Snapshot[];resume:boolean;fingerprint:string;files:Array<{path:string;bytes:number;hash:number}>};
const inspections=new WeakMap<RepairInspection,{before:Snapshot[];candidates:Candidate[];intent:Intent|null;fingerprint:string}>();
const plans=new WeakMap<RepairPlan,Prepared>();
const home=()=>fileLedgerHome(),path=(name:string)=>home()+'/'+name;
const archive=(id:string)=>home()+'/repairs/'+id;
const envelope=(value:FileLedger,revision:number)=>({revision,value,checksum:textHash(JSON.stringify(value))});
function read(name:string):Snapshot{
 const p=path(name),s=fileStat(p);if(!s)return {name,bytes:0,hash:0,present:false,raw:null};
 if(!s.isFile()||s.size>MAX)throw Error('有目录文件超出安全核对范围，未改动任何内容。请先另存完整备份。');
 const raw=fileSystem().readFileSync(p);if(!(raw instanceof ArrayBuffer)||raw.byteLength!==s.size)throw Error('目录字节暂不可读，原件继续保留。');
 return {name,bytes:s.size,hash:checksum(new Uint8Array(raw)),present:true,raw};
}
const same=(a:Snapshot,b:StoredSnapshot)=>a.name===b.name&&a.bytes===b.bytes&&a.hash===b.hash&&a.present===b.present;
const fingerprint=()=>JSON.stringify([read(ACTIVE),read(ACTIVE+'.pending')].map(s=>({name:s.name,bytes:s.bytes,hash:s.hash,present:s.raw!==null})));
function verifyBefore(before:Snapshot[]){for(const old of before){const now=read(old.name);if(!same(now,old)||(now.raw===null)!==(old.raw===null))throw Error('目录在检查后变化，请重新检查；没有覆盖新内容。');}}
function checkedIntent(raw:unknown):Intent{
 const v=raw as {value?:Intent;checksum?:number},x=v?.value;
 if(!x||x.version!==1||!/^repair-[a-z0-9-]{5,100}$/.test(x.id)||!Number.isSafeInteger(x.revision)||x.revision<1||x.revision>Number.MAX_SAFE_INTEGER-2||!validFileLedger(envelope(x.value,x.revision))||v.checksum!==textHash(JSON.stringify(x))||!Array.isArray(x.snapshots)||x.snapshots.length!==4||x.snapshots.some((s,i)=>s.name!==NAMES[i]||!Number.isSafeInteger(s.bytes)||s.bytes<0||s.bytes>MAX||typeof s.present!=='boolean'||!s.present&&(s.bytes!==0||s.hash!==0)||!Number.isInteger(s.hash)||s.hash<0||s.hash>0xffffffff))throw Error('上次修复记录不完整，原件和修复前副本均保留。');
 return x;
}
function readIntent(){
 const active=fileStat(path(ACTIVE))?ACTIVE:fileStat(path(ACTIVE+'.pending'))?ACTIVE+'.pending':'';if(!active)return null;
 try{const raw=fileSystem().readFileSync(path(active),'utf8');if(typeof raw!=='string'||raw.length>MAX)throw Error('size');return checkedIntent(JSON.parse(raw));}catch{throw Error('上次修复记录暂不可读，原件和修复前副本仍保留。请先保存完整外部备份。');}
}
function readSavedSnapshot(intent:Intent,s:StoredSnapshot){
 if(!s.present)return {name:s.name,bytes:0,hash:0,present:false,raw:null} as Snapshot;
 const p=archive(intent.id)+'/'+s.name+'.bin',stat=fileStat(p),raw=stat?.isFile()?fileSystem().readFileSync(p):null;
 if(!(raw instanceof ArrayBuffer)||raw.byteLength!==s.bytes||checksum(new Uint8Array(raw))!==s.hash)throw Error('修复前副本未通过字节核对，目录未覆盖。');
 return {...s,raw};
}
function assertIdle(value:FileLedger){
 if(journalSendMarkers().length||pendingJournalCopies().length)throw Error('有复制或系统发送尚未结束，请先回素材列表核对等待记录。');
 for(const entry of value.items)if(journalFileInUse(originalFile(entry))||journalFileInUse(recycledFile(entry)))throw Error('原件仍在播放、查看或复制，请先关闭后重试。');
}
function allowedDuringResume(intent:Intent,before:Snapshot[]){
 for(let i=0;i<4;i++){
  const now=read(NAMES[i]),old=before[i];if(same(now,old)&&(now.raw===null)===(old.raw===null))continue;
  if(i>=2&&now.raw===null)continue;
  if(i<2&&now.raw!==null&&typeof fileSystem().readFileSync(path(NAMES[i]),'utf8')==='string'&&fileSystem().readFileSync(path(NAMES[i]),'utf8')===JSON.stringify(envelope(intent.value,intent.revision+i)))continue;
  throw Error('修复期间出现新的目录内容，已停止；所有副本继续保留。');
 }
}
/** Read metadata only. No candidate is applied and no original file is moved. */
export function inspectJournalDirectory():RepairInspection{
 const before=NAMES.map(read),intent=readIntent(),candidates:Candidate[]=[];
 if(intent){for(const s of intent.snapshots)readSavedSnapshot(intent,s);allowedDuringResume(intent,intent.snapshots.map(s=>readSavedSnapshot(intent,s)));candidates.push({key:'resume',label:'继续上次已确认的修复',revision:intent.revision,count:intent.value.items.length,pending:true,value:intent.value});}
 else for(const slot of before){if(!slot.raw)continue;try{const v=JSON.parse(String(fileSystem().readFileSync(path(slot.name),'utf8')));if(validFileLedger(v))candidates.push({key:slot.name,label:slot.name.endsWith('.pending')?'待提交副本':'已提交副本',revision:v.revision,count:v.value.items.length,pending:slot.name.endsWith('.pending'),value:v.value});}catch{/* Preserve damaged bytes; never infer records from their filenames. */}}
 const healthy=!intent&&!journalFileLedger().damaged&&before.some(s=>s.present);
 if(!intent&&!healthy&&candidates.length===0){
  const names=fileNames(home()+'/repairs').filter(n=>/^repair-[a-z0-9-]{5,100}$/.test(n)).sort().reverse().slice(0,20);
  for(const id of names)try{const p=archive(id)+'/completed.json',stat=fileStat(p);if(!stat?.isFile()||stat.size>MAX)continue;const saved=checkedIntent(JSON.parse(String(fileSystem().readFileSync(p,'utf8'))));if(saved.id!==id)continue;for(const old of saved.snapshots)readSavedSnapshot(saved,old);candidates.push({key:'archive:'+id,label:'已完成修复中的完整目录',revision:saved.revision+1,count:saved.value.items.length,pending:false,value:saved.value});}catch{/* Unreadable archives remain untouched and cannot authorize a repair. */}
 }
 if(healthy)candidates.length=0;
 candidates.sort((a,b)=>Number(a.pending)-Number(b.pending)||b.revision-a.revision);
 const result={options:candidates.map(c=>({key:c.key,label:c.label,revision:c.revision,count:c.count,pending:c.pending})),interrupted:!!intent,message:healthy?'目前未发现目录损坏，无需修复。可以返回素材列表继续核对文件。':intent?'上次修复尚未结束，先核对副本再继续。':candidates.length?'选择一份完整目录，核对文件后再确认。较旧目录可能没有最近的记录；所有修复前字节都会保留。':'没有完整可用的目录副本。原文件未改动；请保留完整外部备份，不会按文件名重建归属。'};
 inspections.set(result,{before,candidates,intent,fingerprint:fingerprint()});return result;
}
export async function prepareJournalDirectoryRepair(inspection:RepairInspection,key:string,work:FileWork):Promise<RepairPlan>{
 fileCurrent(work);const found=inspections.get(inspection),candidate=found?.candidates.find(c=>c.key===key);if(!found||!candidate)throw Error('请重新检查目录并选择副本。');
 verifyBefore(found.before);if(fingerprint()!==found.fingerprint)throw Error('修复记录已变化，请重新检查。');assertIdle(candidate.value);
 const files:Prepared['files']=[];let missing=0,changed=0;
 for(const e of candidate.value.items){fileCurrent(work);const a=fileStat(originalFile(e)),b=fileStat(recycledFile(e));if(a&&b){changed++;continue;}const p=a?originalFile(e):b?recycledFile(e):'',s=a||b;if(!s){if(!e.gone)missing++;continue;}if(e.gone||!s.isFile()||s.size!==e.bytes){changed++;continue;}work.progress?.('正在核对 '+(files.length+1)+' / '+candidate.count+' 份原件…');const hash=await journalFileHash(p,e.bytes,work);files.push({path:p,bytes:e.bytes,hash});if(hash!==e.checksum)changed++;}
 fileCurrent(work);verifyBefore(found.before);if(fingerprint()!==found.fingerprint)throw Error('修复状态已变化。');assertIdle(candidate.value);
 const max=found.candidates.reduce((n,c)=>Math.max(n,c.revision),0),intent=found.intent||{version:1 as const,id:'repair-'+fileNonce(),revision:max+1,value:JSON.parse(JSON.stringify(candidate.value)),snapshots:found.before.map(({name,bytes,hash,present})=>({name,bytes,hash,present}))};
 if(!validFileLedger(envelope(intent.value,intent.revision))||intent.revision>Number.MAX_SAFE_INTEGER-2)throw Error('目录版本超出安全范围。');
 const token=Object.freeze({label:candidate.label+' · 版本 '+candidate.revision,items:candidate.count,missing,changed,snapshots:found.before.filter(s=>s.raw).length,resuming:!!found.intent});
 plans.set(token,{intent,before:found.intent?intent.snapshots.map(s=>readSavedSnapshot(intent,s)):found.before,resume:!!found.intent,fingerprint:found.fingerprint,files});return token;
}
function writeVerified(p:string,raw:string|ArrayBuffer){
 fileSystem().writeFileSync(p,raw,typeof raw==='string'?'utf8':undefined);
 const actual=fileSystem().readFileSync(p,typeof raw==='string'?'utf8':undefined);
 if(typeof raw==='string'?actual!==raw:!(actual instanceof ArrayBuffer)||actual.byteLength!==raw.byteLength||checksum(new Uint8Array(actual))!==checksum(new Uint8Array(raw)))throw Error('修复副本尚未完整写入，原件继续保留；可重新检查后继续。');
}
/** Redo metadata only. Every destructive metadata replacement has a verified byte-exact archive first. */
export async function applyJournalDirectoryRepair(token:RepairPlan,work:FileWork){
 const plan=plans.get(token);if(!plan)throw Error('请重新核对并确认目录修复。');plans.delete(token);fileCurrent(work);
 if(fingerprint()!==plan.fingerprint)throw Error('修复记录已变化，请重新检查。');assertIdle(plan.intent.value);
 if(plan.resume)allowedDuringResume(plan.intent,plan.before);else verifyBefore(plan.before);
 for(const f of plan.files){if(await journalFileHash(f.path,f.bytes,work)!==f.hash)throw Error('原件在确认后变化，目录未覆盖。');}
 fileCurrent(work);assertIdle(plan.intent.value);if(fingerprint()!==plan.fingerprint)throw Error('修复状态已变化。');
 if(plan.resume)allowedDuringResume(plan.intent,plan.before);else verifyBefore(plan.before);
 const intent=plan.intent,dir=archive(intent.id),record=JSON.stringify({value:intent,checksum:textHash(JSON.stringify(intent))});
 if(!plan.resume&&fileStat(dir))throw Error('修复副本编号已存在，请重新检查；未覆盖任何副本。');
 fileDirectory(dir);
 if(!plan.resume){for(const s of plan.before)if(s.raw)writeVerified(dir+'/'+s.name+'.bin',s.raw);writeVerified(dir+'/plan.json',record);verifyBefore(plan.before);writeVerified(path(ACTIVE+'.pending'),record);fileSystem().renameSync(path(ACTIVE+'.pending'),path(ACTIVE));}
 else if(!fileStat(path(ACTIVE)))fileSystem().renameSync(path(ACTIVE+'.pending'),path(ACTIVE));
 for(const s of intent.snapshots)readSavedSnapshot(intent,s);
 allowedDuringResume(intent,plan.before);
 for(let i=0;i<2;i++){
  const raw=JSON.stringify(envelope(intent.value,intent.revision+i)),target=path(NAMES[i]),temporary=target+'.repair';
  if(fileStat(temporary)&&fileSystem().readFileSync(temporary,'utf8')!==raw)throw Error('修复临时副本已变化，未覆盖。');
  writeVerified(temporary,raw);fileSystem().renameSync(temporary,target);if(fileSystem().readFileSync(target,'utf8')!==raw)throw Error('目录提交尚未确认，可重新检查后继续。');
 }
 for(const name of NAMES.slice(2)){const current=read(name),old=plan.before.find(s=>s.name===name)!;if(current.raw){if(!same(current,old))throw Error('待提交目录已变化，已停止。');fileSystem().unlinkSync(path(name));}}
 writeVerified(dir+'/completed.json',record);fileSystem().unlinkSync(path(ACTIVE));
 return '管理目录已恢复。修复前副本保留在本机，原件没有移动或删除。'+(token.missing||token.changed?'缺失或已变化的文件仍保留原记录，需要分别核对。':'');
}
export function directoryRepairArchives(){return fileNames(home()+'/repairs').filter(n=>/^repair-[a-z0-9-]{5,100}$/.test(n)&&fileStat(archive(n)+'/completed.json')?.isFile()).length;}
