import {protectedDirectory} from '../../services/protected-local-data';
import {SyncHash} from '../../services/media-sha256';
import {utf8Bytes} from '../../services/local-backup';
import {forumRepairSupport,ForumLedger} from '../../services/forum-storage';

const SLOTS=['index-0.json','index-1.json','index-0.json.pending','index-1.json.pending'];
const ACTIVE='directory-repair-v1.json',LIMIT=262144,MAX_ARCHIVES=20;
const fs=()=>wx.getFileSystemManager(),root=()=>protectedDirectory();
const home=(owner:string)=>{if(!/^bird_[a-f0-9]{32}$/.test(owner))throw Error('请先核对当前鸟友号。');return root()+'/forum-storage/'+owner;};
const keys=(v:any,list:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===list.slice().sort().join(',');
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const hashText=(s:string)=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;return h;};
const digest=(raw:ArrayBuffer)=>{const h=new SyncHash();h.update(new Uint8Array(raw));return h.hex();};
type Stamp={name:string;present:boolean;bytes:number;sha:string};
type Snapshot=Stamp&{raw:ArrayBuffer|null};
type Candidate={key:string;label:string;revision:number;items:number;pending:boolean;value:ForumLedger;proof?:Stamp[]};
type Intent={version:1;owner:string;id:string;revision:number;value:ForumLedger;before:Stamp[]};
type Inspection={owner:string;before:Snapshot[];options:Candidate[];intent:Intent|null;fingerprint:string};
type FileState={path:string;present:boolean;file:boolean;bytes:number;sha:string};
export type ForumRepairInspection={options:Array<Omit<Candidate,'value'|'proof'>>;interrupted:boolean;healthy:boolean;archives:number;message:string};
export type ForumRepairPlan={label:string;items:number;originals:number;backups:number;recycled:number;missing:number;changed:number;collisions:number;snapshots:number;resuming:boolean};
export type ForumRepairWork={current:()=>boolean;progress?:(text:string)=>void;beforeCommit?:()=>Promise<void>};
const inspections=new WeakMap<ForumRepairInspection,Inspection>(),plans=new WeakMap<ForumRepairPlan,{state:Inspection;intent:Intent;files:FileState[];proof:Stamp[]}>();
const alive=(work:ForumRepairWork)=>{if(!work.current())throw Error('核对已暂停，旧目录、草稿与原件保留。');};
function stat(path:string):WechatMiniprogram.Stats|null{try{return fs().statSync(path) as WechatMiniprogram.Stats;}catch(e){if(/ENOENT|no such file|not exist/i.test(String((e as any)?.errMsg||(e as Error)?.message)))return null;throw Error('本机文件状态暂不可读，没有覆盖文件。');}}
function names(path:string){try{return fs().readdirSync(path).sort();}catch(e){if(/ENOENT|no such file|not exist/i.test(String((e as any)?.errMsg||(e as Error)?.message)))return [];throw Error('本机目录暂不可读，请保留完整外部备份。');}}
function read(owner:string,name:string):Snapshot{
 const path=home(owner)+'/'+name,s=stat(path);if(!s)return {name,present:false,bytes:0,sha:'',raw:null};
 if(!s.isFile()||!Number.isSafeInteger(s.size)||s.size<0||s.size>LIMIT)throw Error('目录记录超出本次读取范围，请先保留完整外部备份。');
 const raw=fs().readFileSync(path);if(!(raw instanceof ArrayBuffer)||raw.byteLength!==s.size)throw Error('目录字节未完整读取，未覆盖文件。');return {name,present:true,bytes:s.size,sha:digest(raw),raw};
}
const stamp=({name,present,bytes,sha}:Snapshot):Stamp=>({name,present,bytes,sha});
const same=(a:Stamp,b:Stamp)=>a.name===b.name&&a.present===b.present&&a.bytes===b.bytes&&a.sha===b.sha;
function decode(owner:string,name:string){const text=fs().readFileSync(home(owner)+'/'+name,'utf8');if(typeof text!=='string')throw Error('目录文字暂不可读。');try{return JSON.parse(text);}catch{throw Error('目录文字未通过校验，文件继续保留。');}}
function envelope(owner:string,name:string){const e=decode(owner,name);if(!forumRepairSupport.validEnvelope(e,owner))throw Error('目录副本校验失败。');return e as {revision:number;value:ForumLedger;checksum:number};}
const fingerprint=(owner:string)=>JSON.stringify([read(owner,ACTIVE),read(owner,ACTIVE+'.pending')].map(stamp));
const archive=(owner:string,id:string)=>home(owner)+'/directory-repairs/'+id;
function archives(owner:string){const values=names(home(owner)+'/directory-repairs');if(values.length>MAX_ARCHIVES||values.some(id=>!/^repair-[a-z0-9-]{5,100}$/.test(id)))throw Error('修复副本记录超出本次范围，请保留完整外部备份。');return values;}
function validStamp(v:any,name:string){return keys(v,['name','present','bytes','sha'])&&v.name===name&&typeof v.present==='boolean'&&Number.isSafeInteger(v.bytes)&&v.bytes>=0&&v.bytes<=LIMIT&&(v.present?/^[a-f0-9]{64}$/.test(v.sha):v.bytes===0&&v.sha==='');}
function checkedIntent(owner:string,e:any):Intent{
 const v=e?.value;
 if(!keys(e,['value','checksum'])||!keys(v,['version','owner','id','revision','value','before'])||v.version!==1||v.owner!==owner||!/^repair-[a-z0-9-]{5,100}$/.test(v.id)||!Number.isSafeInteger(v.revision)||v.revision<2||v.revision%2!==0||v.revision>Number.MAX_SAFE_INTEGER-2||!forumRepairSupport.validEnvelope({revision:v.revision,value:v.value,checksum:hashText(JSON.stringify(v.value))},owner)||!Array.isArray(v.before)||v.before.length!==4||v.before.some((s:Stamp,i:number)=>!validStamp(s,SLOTS[i]))||e.checksum!==hashText(JSON.stringify(v)))throw Error('修复记录校验失败，所有旧目录与原件继续保留。');
 return v;
}
function readIntent(owner:string):Intent|null{
 const a=read(owner,ACTIVE),b=read(owner,ACTIVE+'.pending');if(!a.present&&!b.present)return null;
 if(a.present&&b.present&&!same({...a,name:''},{...b,name:''}))throw Error('上次修复记录冲突，暂不能覆盖目录。');const intent=checkedIntent(owner,decode(owner,a.present?ACTIVE:ACTIVE+'.pending'));verifyPlan(owner,intent);return intent;
}
function verifyPlan(owner:string,intent:Intent){const name='directory-repairs/'+intent.id+'/plan.json',s=read(owner,name);if(!s.present||fs().readFileSync(home(owner)+'/'+name,'utf8')!==JSON.stringify({value:intent,checksum:hashText(JSON.stringify(intent))}))throw Error('修复计划与保留副本不一致，目录没有继续覆盖。');}
function saved(owner:string,intent:Intent,s:Stamp):Snapshot{
 if(!s.present)return {...s,raw:null};const p=archive(owner,intent.id)+'/'+s.name+'.bin',f=stat(p),raw=f?.isFile()&&f.size===s.bytes?fs().readFileSync(p):null;
 if(!(raw instanceof ArrayBuffer)||raw.byteLength!==s.bytes||digest(raw)!==s.sha)throw Error('修复前目录副本未通过字节核验，未继续覆盖目录。');return {...s,raw};
}
const replacement=(intent:Intent,index:number)=>JSON.stringify({revision:intent.revision+index,value:intent.value,checksum:hashText(JSON.stringify(intent.value))});
function verifyBefore(owner:string,before:Stamp[]){for(const s of before)if(!same(read(owner,s.name),s))throw Error('目录在核对后发生变化，请重新检查；新记录未覆盖。');}
function allowed(owner:string,intent:Intent){
 for(let i=0;i<SLOTS.length;i++){const now=read(owner,SLOTS[i]);if(same(now,intent.before[i])||i>=2&&!now.present)continue;if(i<2&&now.present&&fs().readFileSync(home(owner)+'/'+SLOTS[i],'utf8')===replacement(intent,i))continue;throw Error('修复期间出现新的目录内容，已停止；所有副本保留。');}
 for(let i=0;i<2;i++){const name='index-'+i+'.json.repair';if(read(owner,name).present&&fs().readFileSync(home(owner)+'/'+name,'utf8')!==replacement(intent,i))throw Error('修复临时文件已变化，未覆盖。');}
}
function ownership(owner:string,value:ForumLedger){const foreign=forumRepairSupport.foreignPaths(owner);if(value.items.some(e=>foreign.has(e.relative)))throw Error('候选目录含有其他账号已登记的素材，暂不能采用。');}
function option(key:string,label:string,revision:number,value:ForumLedger,pending=false):Candidate{return {key,label,revision,items:value.items.length,pending,value:clone(value)};}
/** Reads only current-account metadata. Unlisted files are never adopted by name. */
export function inspectForumDirectory(owner:string):ForumRepairInspection{
 const before=SLOTS.map(n=>read(owner,n)),intent=readIntent(owner),options:Candidate[]=[],old=archives(owner),completed=old.filter(id=>stat(archive(owner,id)+'/completed.json')?.isFile());let healthy=false;
 if(intent){for(const s of intent.before)saved(owner,intent,s);allowed(owner,intent);options.push(option('resume','继续上次已确认的修复',intent.revision,intent.value,true));}
 else{
  for(let i=0;i<2;i++)if(read(owner,'index-'+i+'.json.repair').present)throw Error('有未归属的修复临时文件，请保留完整备份，暂不覆盖目录。');
  for(const s of before)if(s.present)try{const e=envelope(owner,s.name);options.push(option(s.name,s.name.endsWith('.pending')?'待提交的素材目录':'已保存的素材目录',e.revision,e.value,s.name.endsWith('.pending')));}catch{/* Old bytes remain untouched. */}
  options.sort((a,b)=>b.revision-a.revision||Number(a.pending)-Number(b.pending));
  const conflict=options.some((a,i)=>options.some((b,j)=>i!==j&&a.revision===b.revision&&JSON.stringify(a.value)!==JSON.stringify(b.value)));
  healthy=before.some(s=>s.present)&&before.every(s=>!s.present||options.some(o=>o.key===s.name))&&!before.slice(2).some(s=>s.present)&&!conflict||!before.some(s=>s.present)&&!old.length;
  if(healthy)options.splice(0);
  if(!options.length&&!healthy)for(const id of completed.slice(-4).reverse())try{
   const name='directory-repairs/'+id+'/completed.json';read(owner,name);const previous=checkedIntent(owner,decode(owner,name));if(previous.id!==id)continue;verifyPlan(owner,previous);for(const s of previous.before)saved(owner,previous,s);const restored=option('archive:'+id,'已完成修复中的素材目录',previous.revision+1,previous.value);restored.proof=[stamp(read(owner,name)),stamp(read(owner,'directory-repairs/'+id+'/plan.json')),...previous.before.filter(s=>s.present).map(s=>stamp(read(owner,'directory-repairs/'+id+'/'+s.name+'.bin')))];options.push(restored);
  }catch{/* An incomplete archive cannot authorize a repair. */}
 }
 const inspection:ForumRepairInspection={options:options.map(({value,proof,...rest})=>rest),interrupted:!!intent,healthy,archives:completed.length,message:intent?'上次修复未完成，先重新核对，再继续。':healthy?'当前目录可读取，暂时不需要修复。原件与独立备份仍需妥善保留。':options.length?'选择一份完整目录，再核对文件。较旧目录可能缺少最近登记；未收录的文件仍留在原处。':'没有可用于修复的完整候选。不会按文件名猜测原件归属，现有文件继续保留。'};
 inspections.set(inspection,{owner,before,options,intent,fingerprint:fingerprint(owner)});return inspection;
}
async function fileState(path:string,work:ForumRepairWork):Promise<FileState>{
 alive(work);const s=stat(path);if(!s)return {path,present:false,file:false,bytes:0,sha:''};const file=s.isFile();let sha='';
 if(file&&Number.isSafeInteger(s.size)&&s.size>=0&&s.size<=64*1048576+32824){const h=new SyncHash();for(let at=0;at<s.size;at+=262144){alive(work);const n=Math.min(262144,s.size-at),raw=fs().readFileSync(path,undefined,at,n);if(!(raw instanceof ArrayBuffer)||raw.byteLength!==n)throw Error('文件字节未完整读取，目录没有覆盖。');h.update(new Uint8Array(raw));await new Promise<void>(resolve=>setTimeout(resolve,0));}sha=h.hex();}
 alive(work);return {path,present:true,file,bytes:s.size,sha};
}
function confirmMetadata(state:Inspection,proof:Stamp[]=[]){if(fingerprint(state.owner)!==state.fingerprint)throw Error('修复记录已变化，请重新检查。');if(state.intent){verifyPlan(state.owner,state.intent);for(const s of state.intent.before)saved(state.owner,state.intent,s);allowed(state.owner,state.intent);}else verifyBefore(state.owner,state.before);verifyBefore(state.owner,proof);}
async function checkBudget(paths:string[],work:ForumRepairWork){let bytes=0;for(let i=0;i<paths.length;i++){alive(work);const s=stat(paths[i]);if(s?.isFile()&&Number.isSafeInteger(s.size)&&s.size>=0&&s.size<=64*1048576+32824)bytes+=s.size;if(bytes>128*1048576)throw Error('本次文件核对超过 128 MiB，请先保留完整外部备份，暂不修复目录。');if(i%20===0)await new Promise<void>(resolve=>setTimeout(resolve,0));}alive(work);}
const paths=(owner:string,entry:ForumLedger['items'][number])=>[root()+'/'+entry.relative,home(owner)+'/recycle/'+entry.id+'.'+entry.relative.split('.').pop()];
export async function prepareForumDirectoryRepair(inspection:ForumRepairInspection,key:string,work:ForumRepairWork):Promise<ForumRepairPlan>{
 alive(work);const state=inspections.get(inspection),choice=state?.options.find(o=>o.key===key);if(!state||!choice)throw Error('请重新检查并选择完整目录。');const owner=state.owner;
 const proof=choice.proof||[];confirmMetadata(state,proof);forumRepairSupport.assertIdle(owner);ownership(owner,choice.value);
 const selectedPaths:string[]=[];for(const entry of choice.value.items)selectedPaths.push(...paths(owner,entry));await checkBudget(selectedPaths,work);
 const files:FileState[]=[];let originals=0,backups=0,recycled=0,missing=0,changed=0,collisions=0;
 for(const entry of choice.value.items){
  alive(work);work.progress?.('正在核对 '+(files.length/2+1)+' / '+choice.items+' 份文件记录…');
  const pair=paths(owner,entry),a=await fileState(pair[0],work),b=await fileState(pair[1],work);files.push(a,b);
  if(a.present&&b.present)collisions++;if(!a.present&&!b.present){if(!entry.gone)missing++;continue;}
  if([a,b].some(f=>f.present&&(!f.file||f.bytes!==entry.bytes)))changed++;
  if(b.present)recycled++;if(a.present){if(entry.kind==='backup')backups++;else originals++;}
 }
 await work.beforeCommit?.();alive(work);confirmMetadata(state,proof);forumRepairSupport.assertIdle(owner);ownership(owner,choice.value);
 let revision=state.intent?.revision||0;if(!state.intent){const maximum=Math.max(0,...state.options.map(o=>o.revision));revision=maximum+2-maximum%2;if(!Number.isSafeInteger(revision)||revision>Number.MAX_SAFE_INTEGER-2)throw Error('目录版本超出安全范围。');}
 const intent=state.intent||{version:1 as const,owner,id:'repair-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12),revision,value:clone(choice.value),before:state.before.map(stamp)};
 const plan=Object.freeze({label:choice.label+' · 版本 '+choice.revision,items:choice.items,originals,backups,recycled,missing,changed,collisions,snapshots:state.before.filter(s=>s.present).length,resuming:!!state.intent});plans.set(plan,{state,intent,files,proof});return plan;
}
function writeVerified(path:string,raw:string|ArrayBuffer,work:ForumRepairWork){alive(work);fs().writeFileSync(path,raw,typeof raw==='string'?'utf8':undefined);const actual=fs().readFileSync(path,typeof raw==='string'?'utf8':undefined);if(typeof raw==='string'?actual!==raw:!(actual instanceof ArrayBuffer)||actual.byteLength!==raw.byteLength||digest(actual)!==digest(raw))throw Error('修复副本未完整写入，请保留文件后重新检查。');alive(work);}
/** Archives every replaced slot, then commits metadata only. Original files never move. */
export async function applyForumDirectoryRepair(plan:ForumRepairPlan,work:ForumRepairWork){
 const prepared=plans.get(plan);if(!prepared)throw Error('请重新核对并确认目录。');plans.delete(plan);const {state,intent,files,proof}=prepared,owner=intent.owner;alive(work);confirmMetadata(state,proof);forumRepairSupport.assertIdle(owner);
 await work.beforeCommit?.();alive(work);
 await checkBudget(files.map(f=>f.path),work);
 for(const before of files){const now=await fileState(before.path,work);if(JSON.stringify(now)!==JSON.stringify(before))throw Error('文件在确认后发生变化，目录没有覆盖。');}
 await work.beforeCommit?.();alive(work);confirmMetadata(state,proof);forumRepairSupport.assertIdle(owner);ownership(owner,intent.value);
 const dir=archive(owner,intent.id),record=JSON.stringify({value:intent,checksum:hashText(JSON.stringify(intent))});
 if(utf8Bytes(record)>LIMIT)throw Error('修复记录超出本机读取范围，没有覆盖目录。');
 if(!state.intent){
  if(archives(owner).length>=MAX_ARCHIVES)throw Error('已保留20组修复目录，请先保留完整外部备份；旧记录没有删除。');if(stat(dir))throw Error('修复编号冲突，未覆盖副本。');fs().mkdirSync(dir,true);
  for(const old of state.before)if(old.raw!==null)writeVerified(dir+'/'+old.name+'.bin',old.raw,work);writeVerified(dir+'/plan.json',record,work);confirmMetadata(state,proof);ownership(owner,intent.value);forumRepairSupport.assertIdle(owner);
  writeVerified(home(owner)+'/'+ACTIVE+'.pending',record,work);fs().renameSync(home(owner)+'/'+ACTIVE+'.pending',home(owner)+'/'+ACTIVE);
 }else if(!read(owner,ACTIVE).present)fs().renameSync(home(owner)+'/'+ACTIVE+'.pending',home(owner)+'/'+ACTIVE);
 for(const s of intent.before)saved(owner,intent,s);allowed(owner,intent);
 for(let i=0;i<2;i++){alive(work);allowed(owner,intent);const raw=replacement(intent,i),target=home(owner)+'/index-'+i+'.json';writeVerified(target+'.repair',raw,work);fs().renameSync(target+'.repair',target);if(fs().readFileSync(target,'utf8')!==raw)throw Error('目录提交尚未确认，请重新检查后继续。');}
 allowed(owner,intent);for(const name of SLOTS.slice(2)){alive(work);const now=read(owner,name);if(now.present){const old=intent.before.find(s=>s.name===name)!;if(!same(now,old))throw Error('待提交目录已变化，文件继续保留。');fs().unlinkSync(home(owner)+'/'+name);}}
 writeVerified(dir+'/completed.json',record,work);alive(work);if(read(owner,ACTIVE+'.pending').present)fs().unlinkSync(home(owner)+'/'+ACTIVE+'.pending');fs().unlinkSync(home(owner)+'/'+ACTIVE);
 return '素材管理目录已恢复。草稿、帖子、原件与备份没有移动或删除；修复前目录仅保存在本机，还不是外部备份。'+(plan.missing||plan.changed||plan.collisions?'缺失、变化或重复位置仍需分别核对。':'');
}
