import {protectedDirectory} from '../../services/protected-local-data';
import {SyncHash} from './hash';
import {EncounterIndex,LocalDraft,SavedReport,validEncounterIndex,readReport,fileHash,encounterFileSends} from './files';

const NAMES=['state-0.json','state-1.json','state-0.json.pending','state-1.json.pending'];
const ACTIVE='directory-repair-v1.json',LIMIT=524288,MAX_ARCHIVES=20;
const fs=()=>wx.getFileSystemManager();
const ownerOK=(owner:string)=>/^bird_[a-f0-9]{32}$/.test(owner);
const home=(owner:string)=>{if(!ownerOK(owner))throw Error('请先核对当前鸟友号。');return protectedDirectory()+'/encounters/'+owner;};
const sha=(raw:ArrayBuffer)=>{const h=new SyncHash();h.update(new Uint8Array(raw));return h.hex();};
const textHash=(s:string)=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;return h;};
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const keys=(v:any,list:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===list.slice().sort().join(',');
type Stamp={name:string;present:boolean;bytes:number;sha:string};
type Snapshot=Stamp&{raw:ArrayBuffer|null};
type Candidate={key:string;label:string;revision:number;reports:number;sources:number;pending:boolean;draft:boolean;value:EncounterIndex};
type Intent={version:1;owner:string;id:string;revision:number;value:EncounterIndex;before:Stamp[];reports:Stamp[]};
type InspectionState={owner:string;before:Snapshot[];reportFiles:Snapshot[];candidates:Candidate[];intent:Intent|null;fingerprint:string};
export type RepairInspection={options:Array<Omit<Candidate,'value'>>;interrupted:boolean;message:string;archives:number;unlisted:number;unreadableReports:number};
export type RepairPlan={label:string;reports:number;sources:number;missing:number;changed:number;missingReports:number;changedReports:number;draft:boolean;snapshots:number;resuming:boolean};
export type RepairWork={current:()=>boolean;progress?:(message:string)=>void;beforeCommit?:()=>Promise<void>};
type Prepared={inspection:InspectionState;intent:Intent;files:Array<{path:string;bytes:number;file:boolean;present:boolean;sha:string}>};
const inspections=new WeakMap<RepairInspection,InspectionState>(),plans=new WeakMap<RepairPlan,Prepared>();
const stopped=()=>Error('核对已暂停，原件、报告与旧目录保留。');
function alive(work:RepairWork){if(!work.current())throw stopped();}
function stat(path:string):WechatMiniprogram.Stats|null{try{return fs().statSync(path) as WechatMiniprogram.Stats;}catch(e){if(/ENOENT|no such file|not exist/i.test(String((e as any)?.errMsg||(e as Error)?.message)))return null;throw Error('本机目录暂不可读，没有覆盖文件。');}}
function names(path:string){try{return fs().readdirSync(path).sort();}catch(e){if(/ENOENT|no such file|not exist/i.test(String((e as any)?.errMsg||(e as Error)?.message)))return [];throw Error('本机目录暂不可读，请保留现有数据。');}}
function read(owner:string,name:string):Snapshot{
 const path=home(owner)+'/'+name,s=stat(path);if(!s)return {name,present:false,bytes:0,sha:'',raw:null};
 if(!s.isFile()||!Number.isSafeInteger(s.size)||s.size<0||s.size>LIMIT)throw Error('有目录记录超出安全读取范围，请先保留完整外部备份。');
 const raw=fs().readFileSync(path);if(!(raw instanceof ArrayBuffer)||raw.byteLength!==s.size)throw Error('目录字节未完整读取，没有覆盖文件。');return {name,present:true,bytes:s.size,sha:sha(raw),raw};
}
const stamp=({name,present,bytes,sha}:Snapshot):Stamp=>({name,present,bytes,sha});
const same=(a:Stamp,b:Stamp)=>a.name===b.name&&a.present===b.present&&a.bytes===b.bytes&&a.sha===b.sha;
function decode(owner:string,name:string){const value=fs().readFileSync(home(owner)+'/'+name,'utf8');if(typeof value!=='string')throw Error('目录文字暂不可读。');return JSON.parse(value);}
function indexEnvelope(owner:string,name:string):EncounterIndex{
 const e=decode(owner,name);if(!keys(e,['value','checksum'])||!validEncounterIndex(e.value,owner)||e.checksum!==textHash(JSON.stringify(e.value)))throw Error('目录副本校验失败。');return e.value;
}
function reportSnapshots(owner:string){const rows=names(home(owner));if(rows.length>100)throw Error('相遇目录记录过多，请先保留外部备份。');let bytes=0;return rows.filter(n=>/^report-[A-Za-z0-9_-]{1,100}\.json(?:\.pending)?$/.test(n)).map(n=>{const s=stat(home(owner)+'/'+n);if(!s?.isFile()||!Number.isSafeInteger(s.size)||s.size<0||(bytes+=s.size)>4*1048576)throw Error('报告目录超过本次核对范围，请保留外部备份。');return read(owner,n);});}
function verifyReports(owner:string,expected:Stamp[]){const now=reportSnapshots(owner);if(now.length!==expected.length||now.some((s,i)=>!same(s,expected[i])))throw Error('报告在核对后变化，请重新检查；新内容没有被覆盖。');}
const fingerprint=(owner:string)=>JSON.stringify([read(owner,ACTIVE),read(owner,ACTIVE+'.pending')].map(stamp));
const archive=(owner:string,id:string)=>home(owner)+'/directory-repairs/'+id;
function archiveNames(owner:string){const rows=names(home(owner)+'/directory-repairs');if(rows.some(n=>!/^repair-[a-z0-9-]{5,100}$/.test(n))||rows.length>MAX_ARCHIVES)throw Error('修复记录超出范围，请保留外部备份。');return rows;}
function storedStamp(v:any,name?:string){return keys(v,['name','present','bytes','sha'])&&typeof v.name==='string'&&(name===undefined?/^report-[A-Za-z0-9_-]{1,100}\.json(?:\.pending)?$/.test(v.name):v.name===name)&&typeof v.present==='boolean'&&Number.isSafeInteger(v.bytes)&&v.bytes>=0&&v.bytes<=LIMIT&&(v.present?/^[a-f0-9]{64}$/.test(v.sha):v.bytes===0&&v.sha==='');}
function checkedIntent(owner:string,e:any):Intent{
 const v=e?.value;
 if(!keys(e,['value','checksum'])||!keys(v,['version','owner','id','revision','value','before','reports'])||v.version!==1||v.owner!==owner||!/^repair-[a-z0-9-]{5,100}$/.test(v.id)||!Number.isSafeInteger(v.revision)||v.revision<1||v.revision>Number.MAX_SAFE_INTEGER-3||!validEncounterIndex(v.value,owner)||v.revision<=v.value.revision||!Array.isArray(v.before)||v.before.length!==4||v.before.some((s:Stamp,i:number)=>!storedStamp(s,NAMES[i]))||!Array.isArray(v.reports)||v.reports.length>100||v.reports.some((s:Stamp)=>!storedStamp(s))||new Set(v.reports.map((s:Stamp)=>s.name)).size!==v.reports.length||e.checksum!==textHash(JSON.stringify(v)))throw Error('上次修复记录未通过校验，请保留原件与修复前副本。');
 return v;
}
function readIntent(owner:string):Intent|null{
 const a=read(owner,ACTIVE),b=read(owner,ACTIVE+'.pending');if(!a.present&&!b.present)return null;if(a.present&&b.present&&!same({...a,name:''},{...b,name:''}))throw Error('上次修复记录冲突，所有副本继续保留。');return checkedIntent(owner,decode(owner,a.present?ACTIVE:ACTIVE+'.pending'));
}
function saved(owner:string,intent:Intent,s:Stamp):Snapshot{
 if(!s.present)return {...s,raw:null};const path=archive(owner,intent.id)+'/'+s.name+'.bin',v=stat(path),raw=v?.isFile()&&v.size===s.bytes?fs().readFileSync(path):null;
 if(!(raw instanceof ArrayBuffer)||raw.byteLength!==s.bytes||sha(raw)!==s.sha)throw Error('修复前目录副本未通过字节校验，目录没有继续覆盖。');return {...s,raw};
}
function envelope(intent:Intent,i:number){const value={...intent.value,revision:intent.revision+i};return JSON.stringify({value,checksum:textHash(JSON.stringify(value))});}
function verifyBefore(owner:string,before:Stamp[]){for(const s of before)if(!same(read(owner,s.name),s))throw Error('目录在核对后变化，请重新检查；没有覆盖新内容。');}
function allowed(owner:string,intent:Intent){
 verifyReports(owner,intent.reports);
 for(let i=0;i<4;i++){
  const now=read(owner,NAMES[i]),old=intent.before[i];if(same(now,old)||i>=2&&!now.present)continue;
  if(i<2&&now.present&&fs().readFileSync(home(owner)+'/'+NAMES[i],'utf8')===envelope(intent,i))continue;
  throw Error('修复期间出现新的目录内容，已停止；所有副本保留。');
 }
 for(let i=0;i<2;i++){const temp='state-'+i+'.json.repair';if(read(owner,temp).present&&fs().readFileSync(home(owner)+'/'+temp,'utf8')!==envelope(intent,i))throw Error('修复临时文件已变化，没有覆盖。');}
}
function assertIdle(owner:string){if(encounterFileSends(owner).length)throw Error('原件或报告的系统发送尚未确认结束，请先返回核对发送保留。');}
function refs(value:EncounterIndex,owner:string){
 const sources=new Map<string,LocalDraft['sources'][number]>(),add=(draft:LocalDraft)=>{for(const source of draft.sources){const old=sources.get(source.path);if(old&&(old.bytes!==source.bytes||old.originalSha!==source.originalSha))throw Error('多份记录对同一原件的描述冲突，请先保留外部备份。');sources.set(source.path,source);}};
 if(value.draft)add(value.draft);let missingReports=0,changedReports=0;
 for(const row of value.reports){const path=home(owner)+'/report-'+row.id+'.json';if(!stat(path)){missingReports++;continue;}try{const r=readReport(owner,row.id);if(r.title!==row.title||r.created!==row.created||r.draft.sources.filter(s=>s.selected).length!==row.count)changedReports++;add(r.draft);}catch(e){if(String((e as Error)?.message).includes('描述冲突'))throw e;changedReports++;}}
 return {sources:[...sources.values()],missingReports,changedReports};
}
function candidate(key:string,label:string,value:EncounterIndex,pending=false):Candidate{return {key,label,revision:value.revision,reports:value.reports.length,sources:value.draft?.sources.length||0,pending,draft:!!value.draft,value:clone(value)};}
/** Metadata-only inspection. No repair, report import, original movement or network request. */
export function inspectEncounterDirectory(owner:string):RepairInspection{
 const before=NAMES.map(n=>read(owner,n)),reportFiles=reportSnapshots(owner),intent=readIntent(owner),candidates:Candidate[]=[];let unlisted=0,unreadableReports=0;
 const archived=archiveNames(owner).filter(id=>stat(archive(owner,id)+'/completed.json')?.isFile()),archives=archived.length;
 if(intent){for(const s of intent.before)saved(owner,intent,s);allowed(owner,intent);candidates.push(candidate('resume','继续上次已确认的修复',intent.value,true));}
 else{
  for(let i=0;i<2;i++)if(read(owner,'state-'+i+'.json.repair').present)throw Error('有未归属的修复临时文件，请保留完整外部备份，暂不覆盖目录。');
  for(const s of before)if(s.present)try{candidates.push(candidate(s.name,s.name.endsWith('.pending')?'待提交的目录':'已保存的目录',indexEnvelope(owner,s.name),s.name.endsWith('.pending')));}catch{/* Damaged bytes remain untouched and will be archived before any replacement. */}
  candidates.sort((a,b)=>b.revision-a.revision||Number(a.pending)-Number(b.pending));
  const latest=candidates.find(c=>!c.pending),conflict=candidates.some((c,i)=>candidates.some((d,j)=>i!==j&&c.revision===d.revision&&JSON.stringify(c.value)!==JSON.stringify(d.value))),healthy=before.every(s=>!s.present||candidates.some(c=>c.key===s.name))&&!before.slice(2).some(s=>s.present)&&!conflict;
  const validReports:SavedReport[]=[];for(const file of reportFiles)if(!file.name.endsWith('.pending')){const match=/^report-(.+)\.json$/.exec(file.name)!;try{validReports.push(readReport(owner,match[1]));}catch{unreadableReports++;}}
  const base=latest&&!conflict?clone(latest.value):null,known=new Set(base?.reports.map(r=>r.id)||[]),extra=validReports.filter(r=>!known.has(r.id));unlisted=extra.length;
  if((extra.length||!candidates.length&&validReports.length)&&validReports.length<=20){const value:EncounterIndex=base||{version:1,owner,revision:1,draft:null,reports:[]};for(const r of extra)value.reports.push({id:r.id,title:r.title,created:r.created,count:r.draft.sources.filter(s=>s.selected).length});if(value.reports.length<=20){value.reports.sort((a,b)=>b.created.localeCompare(a.created)||a.id.localeCompare(b.id));candidates.push(candidate('reports',base?'保留草稿，找回未列出的报告':'只找回完整报告 · 不恢复草稿',value));}}
  if(healthy){for(let i=candidates.length-1;i>=0;i--)if(candidates[i].key!=='reports')candidates.splice(i,1);}
  if((!healthy||!before.some(s=>s.present))&&!candidates.some(c=>c.key!=='reports'))for(const id of archived.slice(-4).reverse())try{const name='directory-repairs/'+id+'/completed.json';read(owner,name);const old=checkedIntent(owner,decode(owner,name));if(old.id!==id)continue;for(const slot of old.before)saved(owner,old,slot);const value={...old.value,revision:old.revision+1};if(validEncounterIndex(value,owner))candidates.push(candidate('archive:'+id,'已完成修复中的目录',value));}catch{/* An unreadable archive stays untouched and cannot authorize a repair. */}
 }
 const result:RepairInspection={options:candidates.map(({value,...rest})=>rest),interrupted:!!intent,archives,unlisted,unreadableReports,message:intent?'上次修复尚未结束，先重验副本，再继续。':candidates.length?'选择一份完整记录，再核对原件。较旧目录可能缺少最近编辑；未收录的文件继续留在原处。':'没有需要修复的完整候选。若目录已损坏且没有完整副本，不会按文件名猜测草稿或归属；请保留外部备份。'};
 inspections.set(result,{owner,before,reportFiles,candidates,intent,fingerprint:fingerprint(owner)});return result;
}
export async function prepareEncounterDirectoryRepair(inspection:RepairInspection,key:string,work:RepairWork):Promise<RepairPlan>{
 alive(work);const found=inspections.get(inspection),chosen=found?.candidates.find(c=>c.key===key);if(!found||!chosen)throw Error('请重新检查并选择一份目录。');const owner=found.owner;
 if(fingerprint(owner)!==found.fingerprint)throw Error('修复记录已变化，请重新检查。');if(found.intent)allowed(owner,found.intent);else{verifyBefore(owner,found.before);verifyReports(owner,found.reportFiles);}assertIdle(owner);
 const source=refs(chosen.value,owner),files:Prepared['files']=[];let missing=0,changed=0;
 for(const s of source.sources){alive(work);const f=stat(s.path);if(!f){missing++;files.push({path:s.path,bytes:0,file:false,present:false,sha:''});continue;}const file=f.isFile();let digest='';if(file&&Number.isSafeInteger(f.size)&&f.size>0&&f.size<=(s.kind==='photo'?24:10)*1048576){work.progress?.('正在核对 '+(files.length+1)+' / '+source.sources.length+' 份原件…');digest=await fileHash(s.path,f.size,work.current);}files.push({path:s.path,bytes:f.size,file,present:true,sha:digest});if(!file||f.size!==s.bytes||digest!==s.originalSha)changed++;}
 await work.beforeCommit?.();alive(work);assertIdle(owner);if(fingerprint(owner)!==found.fingerprint)throw Error('修复记录已变化。');if(found.intent)allowed(owner,found.intent);else{verifyBefore(owner,found.before);verifyReports(owner,found.reportFiles);}
 const revision=Math.max(0,...found.candidates.map(c=>c.revision))+1;if(revision>Number.MAX_SAFE_INTEGER-3)throw Error('目录版本超出安全范围。');
 const intent=found.intent||{version:1 as const,owner,id:'repair-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12),revision,value:clone(chosen.value),before:found.before.map(stamp),reports:found.reportFiles.map(stamp)};
 const plan=Object.freeze({label:chosen.label+' · 版本 '+chosen.revision,reports:chosen.reports,sources:source.sources.length,missing,changed,missingReports:source.missingReports,changedReports:source.changedReports,draft:chosen.draft,snapshots:found.before.filter(s=>s.present).length,resuming:!!found.intent});plans.set(plan,{inspection:found,intent,files});return plan;
}
function writeVerified(path:string,raw:string|ArrayBuffer,work:RepairWork){alive(work);fs().writeFileSync(path,raw,typeof raw==='string'?'utf8':undefined);const actual=fs().readFileSync(path,typeof raw==='string'?'utf8':undefined);if(typeof raw==='string'?actual!==raw:!(actual instanceof ArrayBuffer)||actual.byteLength!==raw.byteLength||sha(actual)!==sha(raw))throw Error('修复副本未完整写入，请保留文件并重新检查。');alive(work);}
/** Replace directory metadata only, after archiving every replaced slot byte for byte. */
export async function applyEncounterDirectoryRepair(plan:RepairPlan,work:RepairWork){
 const prepared=plans.get(plan);if(!prepared)throw Error('请重新核对并确认修复。');plans.delete(plan);alive(work);const {inspection,intent,files}=prepared,owner=intent.owner;
 if(fingerprint(owner)!==inspection.fingerprint)throw Error('修复记录在确认后变化，请重新检查。');assertIdle(owner);if(inspection.intent)allowed(owner,intent);else{verifyBefore(owner,inspection.before);verifyReports(owner,inspection.reportFiles);}
 await work.beforeCommit?.();alive(work);
 for(const file of files){alive(work);const now=stat(file.path);if(!!now!==file.present||now&&(now.isFile()!==file.file||now.size!==file.bytes)||file.sha&&await fileHash(file.path,file.bytes,work.current)!==file.sha)throw Error('原件在确认后变化，目录没有覆盖。');}
 alive(work);assertIdle(owner);if(fingerprint(owner)!==inspection.fingerprint)throw Error('修复记录已变化。');if(inspection.intent)allowed(owner,intent);else{verifyBefore(owner,inspection.before);verifyReports(owner,inspection.reportFiles);}
 const dir=archive(owner,intent.id),record=JSON.stringify({value:intent,checksum:textHash(JSON.stringify(intent))});
 if(!inspection.intent){if(archiveNames(owner).length>=MAX_ARCHIVES)throw Error('已保留20组修复目录，请先保留完整外部备份；现有记录没有删除。');if(stat(dir))throw Error('修复副本编号冲突，没有覆盖。');fs().mkdirSync(dir,true);for(const old of inspection.before)if(old.raw!==null)writeVerified(dir+'/'+old.name+'.bin',old.raw,work);writeVerified(dir+'/plan.json',record,work);verifyBefore(owner,inspection.before);verifyReports(owner,inspection.reportFiles);writeVerified(home(owner)+'/'+ACTIVE+'.pending',record,work);fs().renameSync(home(owner)+'/'+ACTIVE+'.pending',home(owner)+'/'+ACTIVE);}
 else if(!read(owner,ACTIVE).present)fs().renameSync(home(owner)+'/'+ACTIVE+'.pending',home(owner)+'/'+ACTIVE);
 for(const s of intent.before)saved(owner,intent,s);allowed(owner,intent);
 for(let i=0;i<2;i++){alive(work);allowed(owner,intent);const raw=envelope(intent,i),target=home(owner)+'/state-'+i+'.json',temporary=target+'.repair';writeVerified(temporary,raw,work);fs().renameSync(temporary,target);if(fs().readFileSync(target,'utf8')!==raw)throw Error('目录提交尚未确认，请重新检查后继续。');}
 allowed(owner,intent);for(const name of NAMES.slice(2)){alive(work);const now=read(owner,name),old=intent.before.find(s=>s.name===name)!;if(now.present){if(!same(now,old))throw Error('待提交目录已变化，所有副本保留。');fs().unlinkSync(home(owner)+'/'+name);}}
 writeVerified(dir+'/completed.json',record,work);alive(work);if(read(owner,ACTIVE+'.pending').present)fs().unlinkSync(home(owner)+'/'+ACTIVE+'.pending');fs().unlinkSync(home(owner)+'/'+ACTIVE);
 return '相遇管理目录已恢复，原件与报告没有移动或删除。修复前目录字节仍在本机，尚未另存到外部。'+(plan.missing||plan.changed||plan.missingReports||plan.changedReports?'缺失或变化的记录仍需分别核对。':'');
}
