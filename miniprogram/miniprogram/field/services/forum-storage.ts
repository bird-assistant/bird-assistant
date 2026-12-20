import {checksum,protectedDirectory} from '../../services/protected-local-data';
import {utf8Length as utf8Bytes} from '../../services/protected-local-data';
import {SyncHash} from './media-sha256';
type DraftSource={owner:string;clip:{path:string;name:string;kind:'audio'|'video';bytes:number;duration:number;width:number;height:number}|null;photos?:Array<{path:string;name:string;bytes:number;width:number;height:number}>};

type Kind='audio'|'video'|'photo'|'backup';
type Entry={id:string;relative:string;name:string;kind:Kind;bytes:number;created:string;duration:number;width:number;height:number;gone?:true};
type Ledger={version:1;owner:string;items:Entry[]};
export type ForumLedger=Ledger;
export type ForumLedgerEntry=Entry;
type Work={current:()=>boolean;pinned?:()=>string[];progress?:(text:string)=>void};
type State='active'|'recycled'|'missing'|'collision'|'changed';
type Placement={state:State;path:string};
export type StorageRow={id:string;name:string;kind:Kind;bytes:number;created:string;state:State;reason:string;canRecycle:boolean;canRestore:boolean;canPurge:boolean;canAcknowledge:boolean;held:boolean};
export type StorageView={items:StorageRow[];total:number;more:boolean;offset:number;originalBytes:number;backupBytes:number;recycledBytes:number;protectedCount:number;unavailableCount:number;problem:string};
export type StorageAction={id:string;name:string;bytes:number;action:'recycle'|'restore'|'purge'};
type Prepared={owner:string;entry:Entry;path:string;hash:number;action:StorageAction['action'];release:()=>void};
const MAX_ITEMS=400,MAX_META=256*1024,CHUNK=256*1024,PAGE=20;
const root=()=>protectedDirectory(),home=()=>root()+'/forum-storage',fs=()=>wx.getFileSystemManager();
const ownerOK=(s:string)=>/^bird_[a-f0-9]{32}$/.test(s),idOK=(s:string)=>/^[a-z0-9-]{5,64}$/.test(s);
const nonce=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
const pins=new Map<string,number>(),prepared=new WeakMap<StorageAction,Prepared>();
function alive(work:Work){if(!work.current())throw Error('操作已暂停，原件与备份保留。');}
function hashText(s:string){let hash=2166136261;for(let i=0;i<s.length;i++)hash=Math.imul(hash^s.charCodeAt(i),16777619)>>>0;return hash;}
function missing(e:unknown){return /ENOENT|no such file|not exist/i.test(String((e as {errMsg?:string})?.errMsg||(e as Error)?.message||e));}
function stat(path:string):WechatMiniprogram.Stats|null{try{return fs().statSync(path) as WechatMiniprogram.Stats;}catch(e){if(missing(e))return null;throw Error('文件状态暂不可读，未改动文件。');}}
function mkdir(path:string){try{fs().mkdirSync(path,true);}catch{if(!stat(path))throw Error('本机文件目录暂不可用。');}}
function names(path:string){try{return fs().readdirSync(path);}catch(e){if(missing(e))return[];throw Error('本机目录暂不可读，未改动文件。');}}
function relativeOK(relative:string,kind:Kind){return kind==='backup'?/^clip-transfers\/clip-[a-z0-9-]+\.birdclip$/.test(relative):kind==='photo'?/^forum-clips\/photos\/[a-z0-9-]+\.(jpg|png|webp)$/.test(relative):kind==='video'?/^forum-clips\/[a-z0-9-]+\.mp4$/.test(relative):/^forum-clips\/[a-z0-9-]+\.(mp3|m4a|aac|wav|ogg)$/.test(relative);}
const original=(e:Entry)=>root()+'/'+e.relative;
function bin(owner:string,e:Entry){return home()+'/'+owner+'/recycle/'+e.id+'.'+e.relative.split('.').pop();}
function knownKeys(v:any,keys:string[]){return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&Object.keys(v).every(k=>keys.includes(k));}
function validEntry(v:any):v is Entry{return knownKeys(v,['id','relative','name','kind','bytes','created','duration','width','height',...(v?.gone!==undefined?['gone']:[])])&&(v.gone===undefined||v.gone===true)&&idOK(v.id)&&['audio','video','photo','backup'].includes(v.kind)&&typeof v.relative==='string'&&relativeOK(v.relative,v.kind)&&typeof v.name==='string'&&v.name.length<=100&&Number.isSafeInteger(v.bytes)&&v.bytes>=16&&v.bytes<=(v.kind==='backup'?64*1048576+32824:v.kind==='photo'?24*1048576:16*1048576)&&typeof v.created==='string'&&Number.isFinite(Date.parse(v.created))&&Number.isFinite(v.duration)&&v.duration>=0&&v.duration<=(v.kind==='video'?10.05:60.05)&&Number.isFinite(v.width)&&Number.isFinite(v.height)&&v.width>=0&&v.height>=0;}
function readJSON(path:string,limit=MAX_META){const s=stat(path);if(!s||!s.isFile()||s.size>limit||s.size<2)throw Error('本机记录不完整，文件继续保留。');const raw=fs().readFileSync(path,'utf8');if(typeof raw!=='string')throw Error('本机记录暂不可读。');try{return JSON.parse(raw);}catch{throw Error('本机记录校验失败，文件继续保留。');}}
function checked(v:any,owner:string){return knownKeys(v,['revision','value','checksum'])&&Number.isSafeInteger(v.revision)&&v.revision>0&&v.checksum===hashText(JSON.stringify(v.value))&&knownKeys(v.value,['version','owner','items'])&&v.value.version===1&&v.value.owner===owner&&Array.isArray(v.value.items)&&v.value.items.length<=MAX_ITEMS&&v.value.items.every(validEntry)&&new Set(v.value.items.map((e:Entry)=>e.id)).size===v.value.items.length&&new Set(v.value.items.map((e:Entry)=>e.relative)).size===v.value.items.length;}
function ledger(owner:string){
 if(!ownerOK(owner))throw Error('请先确认当前社区账号。');const valid:Array<{revision:number;value:Ledger}>=[];let damaged=false;
 if(stat(home()+'/'+owner+'/directory-repair-v1.json')||stat(home()+'/'+owner+'/directory-repair-v1.json.pending'))damaged=true;
 for(let i=0;i<2;i++){const path=home()+'/'+owner+'/index-'+i+'.json';if(stat(path+'.pending'))damaged=true;if(!stat(path))continue;try{const v=readJSON(path);if(!checked(v,owner))throw Error('integrity');valid.push(v);}catch{damaged=true;}}
 if(!valid.length&&damaged)throw Error('本机素材目录校验失败，原件与旧目录保留。');valid.sort((a,b)=>b.revision-a.revision);if(valid.length===2&&valid[0].revision===valid[1].revision&&JSON.stringify(valid[0].value)!==JSON.stringify(valid[1].value))damaged=true;
 return {revision:valid[0]?.revision||0,value:valid[0]?.value||{version:1 as const,owner,items:[]},damaged};
}
function writeLedger(value:Ledger,revision:number){
 const dir=home()+'/'+value.owner,target=dir+'/index-'+(revision%2)+'.json',pending=target+'.pending';mkdir(dir);
 const raw=JSON.stringify({revision,value,checksum:hashText(JSON.stringify(value))});if(utf8Bytes(raw)>MAX_META||!checked(JSON.parse(raw),value.owner))throw Error('本机素材目录已满，未纳入整理的原件继续保留。');
 try{fs().writeFileSync(pending,raw,'utf8');if(fs().readFileSync(pending,'utf8')!==raw)throw Error('write verification');fs().renameSync(pending,target);}catch{try{fs().unlinkSync(pending);}catch{}throw Error('素材占用记录尚未写入；原件继续保留，草稿可照常保存。');}
}
function foreignOwnership(owner:string){
 const foreign=new Set<string>(),owners=names(home()).filter(ownerOK);if(owners.length>20)throw Error('账号素材目录超过本次检查范围，文件继续保留。');
 const budget={bytes:0};for(const other of owners){if(other===owner)continue;const value=ledger(other);if(value.damaged)throw Error('有素材归属记录暂不可读，文件继续保留。');let archived:Entry[];try{archived=archivedOwnership(other,budget);}catch{throw Error('有旧素材归属副本暂不可读或超出范围，文件继续保留。');}for(const e of [...value.value.items,...archived])foreign.add(e.relative);}
 return foreign;
}
/** Old valid ownership claims survive selecting an older directory. Never infer a claim from damaged bytes. */
function archivedOwnership(owner:string,budget:{bytes:number}):Entry[]{
 const dir=home()+'/'+owner+'/directory-repairs',groups=names(dir).sort(),items:Entry[]=[];
 if(groups.length>20||groups.some(n=>!/^repair-[a-z0-9-]{5,100}$/.test(n)))throw Error('旧素材归属副本超出检查范围，文件继续保留。');
 const slotNames=['index-0.json','index-1.json','index-0.json.pending','index-1.json.pending'];
 const reserve=(bytes:number)=>{budget.bytes+=bytes;if(!Number.isSafeInteger(bytes)||bytes<0||budget.bytes>8*1048576)throw Error('旧素材归属副本超出本次核对范围。');};
 for(const id of groups){const complete=dir+'/'+id+'/completed.json',completeStat=stat(complete);if(!completeStat)continue;reserve(completeStat.size);const plan=dir+'/'+id+'/plan.json',planStat=stat(plan);if(!planStat?.isFile()||planStat.size!==completeStat.size)throw Error('旧素材归属修复计划不完整。');reserve(planStat.size);if(fs().readFileSync(plan,'utf8')!==fs().readFileSync(complete,'utf8'))throw Error('旧素材归属修复计划不一致。');const e=readJSON(complete),v=e?.value;
  if(!knownKeys(e,['value','checksum'])||!knownKeys(v,['version','owner','id','revision','value','before'])||v.version!==1||v.owner!==owner||v.id!==id||!Number.isSafeInteger(v.revision)||v.revision<2||v.revision%2||v.revision>Number.MAX_SAFE_INTEGER-2||e.checksum!==hashText(JSON.stringify(v))||!checked({revision:v.revision,value:v.value,checksum:hashText(JSON.stringify(v.value))},owner)||!Array.isArray(v.before)||v.before.length!==4)throw Error('旧素材归属副本未通过校验，文件继续保留。');
  items.push(...v.value.items);
  for(let i=0;i<4;i++){const s=v.before[i];if(!knownKeys(s,['name','present','bytes','sha'])||s.name!==slotNames[i]||typeof s.present!=='boolean'||!Number.isSafeInteger(s.bytes)||s.bytes<0||s.bytes>MAX_META||(s.present?!/^[a-f0-9]{64}$/.test(s.sha):s.bytes!==0||s.sha!==''))throw Error('旧素材归属副本记录暂不可读。');if(!s.present)continue;
   const p=dir+'/'+id+'/'+s.name+'.bin',f=stat(p);if(!f?.isFile()||f.size!==s.bytes)throw Error('旧素材归属副本不完整，文件继续保留。');reserve(s.bytes);const raw=fs().readFileSync(p);if(!(raw instanceof ArrayBuffer)||raw.byteLength!==s.bytes)throw Error('旧素材归属字节未完整读取。');const hash=new SyncHash();hash.update(new Uint8Array(raw));if(hash.hex()!==s.sha)throw Error('旧素材归属字节已变化，文件继续保留。');
   let old;try{old=JSON.parse(String(fs().readFileSync(p,'utf8')));}catch{continue;}if(checked(old,owner))items.push(...old.value.items);
  }
 }
 return items;
}
function remember(owner:string,values:Array<Omit<Entry,'id'|'created'>>){
 try{const state=ledger(owner);if(state.damaged)throw Error('素材目录有损坏或未完成记录，请先检查与修复目录；草稿与原件继续保留。');const items=state.value.items.filter(e=>!(e.gone&&!stat(original(e))&&!stat(bin(owner,e))&&!held(owner,e))),foreign=foreignOwnership(owner);let changed=items.length!==state.value.items.length;
  for(const value of values){if(foreign.has(value.relative))throw Error('素材归属尚不能确认，文件继续保留。');const candidate={...value,id:nonce(),created:new Date().toISOString()};if(!validEntry(candidate))throw Error('素材记录暂不能纳入整理。');const s=stat(original(candidate));if(!s?.isFile()||s.size!==candidate.bytes)throw Error('原件已变化，未纳入整理。');const old=items.find(e=>e.relative===value.relative);if(old){if(old.kind!==value.kind||old.bytes!==value.bytes)throw Error('原件记录已变化，文件继续保留。');continue;}if(items.length>=MAX_ITEMS)throw Error('本机素材目录已满，更多文件继续保留。');for(let n=0;n<20&&items.some(e=>e.id===candidate.id);n++)candidate.id=nonce();if(items.some(e=>e.id===candidate.id))throw Error('素材编号暂冲突，原件继续保留。');items.push(candidate);changed=true;}
  if(changed)writeLedger({...state.value,items},state.revision+1);return '';
 }catch(e){return e instanceof Error?e.message:'素材记录尚未更新，原件继续保留。';}
}
export function rememberForumDraft<T extends DraftSource>(draft:T){
 const values:Array<Omit<Entry,'id'|'created'>>=[],prefix=root()+'/';if(draft.clip){const c=draft.clip;values.push({relative:c.path.startsWith(prefix)?c.path.slice(prefix.length):'',name:c.name,kind:c.kind,bytes:c.bytes,duration:c.duration,width:c.width,height:c.height});}
 for(const p of draft.photos||[])values.push({relative:p.path.startsWith(prefix)?p.path.slice(prefix.length):'',name:p.name,kind:'photo',bytes:p.bytes,duration:0,width:p.width,height:p.height});return values.length?remember(draft.owner,values):'';
}
export function rememberForumExport(owner:string,path:string,name:string){try{if(!path.startsWith(root()+'/'))throw Error('备份路径不属于本机保护目录。');const s=stat(path);if(!s?.isFile())throw Error('备份记录暂未写入，文件继续保留。');return remember(owner,[{relative:path.slice((root()+'/').length),name:name.slice(0,100),kind:'backup',bytes:s.size,duration:0,width:0,height:0}]);}catch(e){return e instanceof Error?e.message:'备份未纳入整理，文件继续保留。';}}
function placement(owner:string,e:Entry):Placement{const a=stat(original(e)),b=stat(bin(owner,e));if(a&&b)return {state:'collision',path:''};const s=a||b;if(!s)return {state:'missing',path:''};if(!s.isFile()||s.size!==e.bytes)return {state:'changed',path:''};return {state:a?'active':'recycled',path:a?original(e):bin(owner,e)};}
export function holdForumFile(path:string){pins.set(path,(pins.get(path)||0)+1);let held=true;return()=>{if(!held)return;held=false;const n=(pins.get(path)||1)-1;if(n)pins.set(path,n);else pins.delete(path);};}
const held=(owner:string,e:Entry)=>(pins.get(original(e))||0)+(pins.get(bin(owner,e))||0)>0;
type SendMarker={version:1;owner:string;id:string;created:string};
function markers(owner:string){
 const dir=home()+'/'+owner+'/sending',rows=names(dir);if(rows.length>200)throw Error('发送保留记录过多，请先检查本机记录。');
 const result:Array<{path:string;value:SendMarker}>=[];for(const name of rows){if(!/^[a-z0-9-]+\.json$/.test(name))throw Error('发送保留记录暂不可读。');const path=dir+'/'+name,v=readJSON(path,2048);if(!knownKeys(v,['value','checksum'])||!knownKeys(v.value,['version','owner','id','created'])||v.checksum!==hashText(JSON.stringify(v.value))||v.value.version!==1||v.value.owner!==owner||!idOK(v.value.id)||typeof v.value.created!=='string'||!Number.isFinite(Date.parse(v.value.created)))throw Error('发送保留记录校验失败，文件继续保留。');result.push({path,value:v.value});}return result;
}
export function beginForumFileShare(owner:string,path:string){
 const state=ledger(owner);if(state.damaged)throw Error('素材目录尚待核对，暂不能开始系统发送。');const e=state.value.items.find(v=>original(v)===path);if(!e){if(!/^clip-transfers\/clip-[a-z0-9-]+\.birdclip$/.test(path.slice((root()+'/').length))||!path.startsWith(root()+'/')||foreignOwnership(owner).has(path.slice((root()+'/').length)))throw Error('备份归属暂未确认。');return holdForumFile(path);}
 if(placement(owner,e).state!=='active')throw Error('文件已整理，请刷新后重试。');const dir=home()+'/'+owner+'/sending';mkdir(dir);let target='';for(let n=0;n<20;n++){const p=dir+'/'+nonce()+'.json';if(!stat(p)){target=p;break;}}if(!target)throw Error('发送保留编号暂冲突。');const value:SendMarker={version:1,owner,id:e.id,created:new Date().toISOString()},raw=JSON.stringify({value,checksum:hashText(JSON.stringify(value))});
 try{fs().writeFileSync(target,raw,'utf8');if(fs().readFileSync(target,'utf8')!==raw)throw Error('verification');}catch{try{fs().unlinkSync(target);}catch{}throw Error('未能保留系统发送所需的文件记录，请腾出少量空间后重试。');}
 const release=holdForumFile(path);let waiting=true;return()=>{if(!waiting)return;waiting=false;release();try{fs().unlinkSync(target);}catch{/* An uncertain marker remains a retention hold after restart. */}};
}
export function acknowledgeForumFileSend(owner:string,id:string,work:Work){alive(work);const e=ledger(owner).value.items.find(v=>v.id===id);if(!e||held(owner,e))throw Error('系统仍在使用文件，请等待原发送界面结束。');const found=markers(owner).filter(v=>v.value.id===id);for(const m of found){alive(work);fs().unlinkSync(m.path);}return found.length;}
/** Independent of a readable index: a restart hold must not deadlock directory repair. */
export function forumFileSends(owner:string){if(!ownerOK(owner))throw Error('请先确认当前社区账号。');return markers(owner).map(v=>({key:v.path.slice(v.path.lastIndexOf('/')+1),id:v.value.id,created:v.value.created})).sort((a,b)=>a.key.localeCompare(b.key));}
export function acknowledgeForumSends(owner:string,expected:ReturnType<typeof forumFileSends>,work:Work){alive(work);if(pins.size)throw Error('系统或查看器仍在使用文件，请先结束原界面。');const now=forumFileSends(owner);if(JSON.stringify(now)!==JSON.stringify(expected))throw Error('发送保留记录已变化，请重新核对。');for(const row of now){alive(work);fs().unlinkSync(home()+'/'+owner+'/sending/'+row.key);}return now.length;}
export const forumRepairSupport={validEnvelope:checked,foreignPaths:foreignOwnership,assertIdle(owner:string){if(pins.size||forumFileSends(owner).length)throw Error('原件或备份仍在使用，或系统发送尚未确认结束，请先核对发送保留。');}};
export function assertForumFileIdle(path:string){if(pins.has(path))throw Error('文件仍在使用，暂不能移除。');for(const owner of names(home()).filter(ownerOK)){const value=ledger(owner),e=value.value.items.find(v=>original(v)===path||bin(owner,v)===path);if(e&&(value.damaged||markers(owner).some(v=>v.value.id===e.id)))throw Error('系统发送尚未确认，文件继续保留。');}}
async function references(owner:string,work:Work){
 alive(work);const strings:string[]=[],snapshots:Array<()=>void>=[];let serializedBytes=0;
 const signature=(value:unknown)=>{const raw=JSON.stringify(value);if(raw!==undefined){serializedBytes+=raw.length*2;if(serializedBytes>24*1048576)throw Error('引用记录超过本次检查范围，文件继续保留。');return raw.length+':'+hashText(raw);}return 'undefined';};
 const changed=()=>Error('引用记录在检查期间发生变化，请重新检查。');
 const fileJSON=(path:string,limit:number)=>{const value=readJSON(path,limit),expected=signature(value);snapshots.push(()=>{const raw=JSON.stringify(readJSON(path,limit));if(raw.length+':'+hashText(raw)!==expected)throw changed();});return value;};
 let nodes=0;const visit=(value:unknown,depth=0)=>{if(++nodes>100000||depth>60)throw Error('引用记录超出本次检查范围，文件继续保留。');if(typeof value==='string'){if(value.includes('/forum-clips/')||value.includes('/clip-transfers/')||value.includes('/forum-storage/'))strings.push(value);if(/^\s*[\[{]/.test(value)){let parsed:unknown;try{parsed=JSON.parse(value);}catch{}if(parsed!==undefined)visit(parsed,depth+1);}}else if(Array.isArray(value))for(const v of value)visit(v,depth+1);else if(value&&typeof value==='object')for(const v of Object.values(value))visit(v,depth+1);};
 if(typeof wx.getStorageInfoSync!=='function')throw Error('本机引用统计暂不可用，文件继续保留。');const keys=wx.getStorageInfoSync().keys;if(!Array.isArray(keys)||keys.length>2000)throw Error('引用记录过多，文件继续保留。');const keyOrder=JSON.stringify(keys.slice().sort());snapshots.push(()=>{if(JSON.stringify(wx.getStorageInfoSync().keys.slice().sort())!==keyOrder)throw changed();});
 for(let i=0;i<keys.length;i++){alive(work);const value=wx.getStorageSync(keys[i]),expected=signature(value),key=keys[i];snapshots.push(()=>{const raw=JSON.stringify(wx.getStorageSync(key)),actual=raw===undefined?'undefined':raw.length+':'+hashText(raw);if(actual!==expected)throw changed();});if(key.startsWith('bird-assistant.journal.trash.v1.')&&value){let v;try{v=typeof value==='string'?JSON.parse(value):value;}catch{throw Error('原稿回收站记录暂不可读，文件继续保留。');}if(v.version!==1||!Number.isSafeInteger(v.revision)||v.revision<1||!v.values||typeof v.values!=='object'||Array.isArray(v.values)||v.checksum!==hashText(JSON.stringify(v.values)))throw Error('原稿回收站记录暂不可读，文件继续保留。');}if(keys[i].startsWith('bird-assistant.journal.recovery.v1.')&&typeof value==='string'){try{visit(JSON.parse(value));}catch{throw Error('有手帐恢复记录暂不可读，暂不能整理。');}}else visit(value);if(i%16===0)await tick();}
 for(const directory of [root(),root()+'/journal-trash-v1'])for(let i=0;i<2;i++){const path=directory+'/records-'+i+'.json';if(stat(path+'.pending'))throw Error('原稿保护文件尚有未完成写入，暂不能整理。');if(!stat(path)){snapshots.push(()=>{if(stat(path)||stat(path+'.pending'))throw changed();});continue;}snapshots.push(()=>{if(stat(path+'.pending'))throw changed();});const v=fileJSON(path,4*1048576);if(v.version!==1||!Number.isSafeInteger(v.revision)||v.revision<1||!v.values||Array.isArray(v.values)||typeof v.values!=='object'||v.checksum!==hashText(JSON.stringify(v.values))||v.extras!==undefined&&(!v.extras||Array.isArray(v.extras)||typeof v.extras!=='object'||v.extraChecksum!==hashText(JSON.stringify(v.extras))))throw Error('有原稿保护记录校验失败，暂不能整理。');visit(v);await tick();}
 const drafts=names(root()+'/forum-clips').filter(n=>/^(?:studio-)?bird_[a-f0-9]{32}-[01]\.json(?:\.pending)?$/.test(n));const draftOrder=JSON.stringify(drafts.slice().sort());snapshots.push(()=>{if(JSON.stringify(names(root()+'/forum-clips').filter(n=>/^(?:studio-)?bird_[a-f0-9]{32}-[01]\.json(?:\.pending)?$/.test(n)).sort())!==draftOrder)throw changed();});if(drafts.length>400)throw Error('草稿记录超出检查范围，暂不能整理。');
 for(const name of drafts){alive(work);if(name.endsWith('.pending'))throw Error('媒体草稿尚有未完成写入，暂不能整理。');const v=fileJSON(root()+'/forum-clips/'+name,32768),who=name.slice(name.startsWith('studio-')?7:0).slice(0,37);if(!Number.isSafeInteger(v.revision)||v.revision<1||v.value?.version!==1||v.value?.owner!==who||v.checksum!==hashText(JSON.stringify(v.value)))throw Error('有媒体草稿记录校验失败，暂不能整理。');visit(v);await tick();}
 const other=foreignOwnership(owner),otherOrder=JSON.stringify([...other].sort()),pinned=work.pinned?.()||[],pinnedOrder=JSON.stringify(pinned.slice().sort());for(const relative of other)strings.push(root()+'/'+relative);for(const path of pinned)strings.push(path);snapshots.push(()=>{if(JSON.stringify([...foreignOwnership(owner)].sort())!==otherOrder||JSON.stringify((work.pinned?.()||[]).slice().sort())!==pinnedOrder)throw changed();});alive(work);return {strings,confirm(){alive(work);for(const check of snapshots)check();alive(work);}};
}
function used(strings:string[],owner:string,e:Entry){return strings.some(s=>s.includes(original(e))||s.includes('/'+e.relative)||s.includes(bin(owner,e)));}
export async function forumStorageView(owner:string,mode:'active'|'recycled'='active',offset=0,work:Work):Promise<StorageView>{
 alive(work);const state=ledger(owner);let refs:string[]=[],problem=state.damaged?'有目录副本暂不可读，整理功能已暂停。':'';let sending:ReturnType<typeof markers>=[];
 try{const snapshot=await references(owner,work);snapshot.confirm();refs=snapshot.strings;sending=markers(owner);}catch(e){alive(work);problem=e instanceof Error?e.message:'引用检查未完成，文件继续保留。';}
 alive(work);const rows:StorageRow[]=[];let originalBytes=0,backupBytes=0,recycledBytes=0,protectedCount=0,unavailableCount=0;
 for(let i=0;i<state.value.items.length;i++){alive(work);const e=state.value.items[i];let p:Placement;try{p=placement(owner,e);}catch{p={state:'changed',path:''};}if(p.state==='missing'&&e.gone)continue;const reference=used(refs,owner,e),live=held(owner,e),marked=sending.some(m=>m.value.id===e.id),waiting=live||marked;
  let reason='可移到回收站，仍可恢复';if(p.state==='recycled')reason='回收站仍占空间，可恢复或明确删除';if(reference)reason='草稿、原稿或恢复记录仍在使用';if(waiting)reason=live?'系统或当前查看仍在使用':'系统发送结果待确认，继续保留';if(problem)reason=problem;if(p.state==='missing'||p.state==='collision'||p.state==='changed'){reason=p.state==='missing'?'未找到文件，记录继续保留':p.state==='collision'?'原位置与回收站都有文件，未改动任何一份':'文件大小或类型已变化，未改动文件';unavailableCount++;}
  if(p.state==='active'){if(e.kind==='backup')backupBytes+=e.bytes;else originalBytes+=e.bytes;}if(p.state==='recycled')recycledBytes+=e.bytes;if(reference||waiting)protectedCount++;
  const valid=p.state==='active'||p.state==='recycled',canChange=valid&&!problem&&!waiting;
  if(mode==='recycled'?p.state==='recycled':p.state!=='recycled')rows.push({id:e.id,name:e.name,kind:e.kind,bytes:e.bytes,created:e.created,state:p.state,reason,canRecycle:canChange&&p.state==='active'&&!reference,canRestore:canChange&&p.state==='recycled',canPurge:canChange&&p.state==='recycled'&&!reference,canAcknowledge:valid&&!problem&&marked&&!live,held:waiting});
  if(i%20===0){work.progress?.('正在检查本机文件 '+(i+1)+' / '+state.value.items.length);await tick();}
 }
 const start=Number.isSafeInteger(offset)&&offset>=0?offset:0;return {items:rows.slice().reverse().slice(start,start+PAGE),total:rows.length,more:start+PAGE<rows.length,offset:start,originalBytes,backupBytes,recycledBytes,protectedCount,unavailableCount,problem};
}
async function hashFile(path:string,bytes:number,work:Work){let hash=2166136261;for(let at=0;at<bytes;at+=CHUNK){alive(work);const n=Math.min(CHUNK,bytes-at),raw=fs().readFileSync(path,undefined,at,n);if(!(raw instanceof ArrayBuffer)||raw.byteLength!==n)throw Error('文件未完整读取，未改动文件。');hash=checksum(new Uint8Array(raw),hash);if(at+n<bytes)await tick();}alive(work);return hash;}
function inspectAction(owner:string,e:Entry,action:StorageAction['action'],refs:string[]){const p=placement(owner,e);if(held(owner,e)||markers(owner).some(m=>m.value.id===e.id))throw Error('文件仍在使用或发送结果待确认。');if(action==='restore'?p.state!=='recycled':action==='purge'?p.state!=='recycled':p.state!=='active')throw Error('文件位置已变化，请刷新后重试。');if(action!=='restore'&&used(refs,owner,e))throw Error('原稿、草稿或恢复记录仍在引用，文件继续保留。');return p;}
export async function prepareForumStorageAction(owner:string,id:string,action:StorageAction['action'],work:Work):Promise<StorageAction>{
 alive(work);if(!['recycle','restore','purge'].includes(action))throw Error('整理操作无效。');const state=ledger(owner),e=state.value.items.find(v=>v.id===id);if(!e||state.damaged)throw Error('目录已变化或暂不可读，请刷新。');const snapshot=await references(owner,work);snapshot.confirm();const p=inspectAction(owner,e,action,snapshot.strings),hash=await hashFile(p.path,e.bytes,work);snapshot.confirm();alive(work);const token:StorageAction=Object.freeze({id:e.id,name:e.name,bytes:e.bytes,action}),release=holdForumFile(p.path);prepared.set(token,{owner,entry:JSON.parse(JSON.stringify(e)),path:p.path,hash,action,release});return token;
}
export function releaseForumStorageAction(token:StorageAction){const item=prepared.get(token);if(item){prepared.delete(token);item.release();}}
export async function applyForumStorageAction(token:StorageAction,work:Work){
 const item=prepared.get(token);if(!item)throw Error('请重新检查文件并确认操作。');
 try{alive(work);const state=ledger(item.owner),e=state.value.items.find(v=>v.id===token.id);if(!e||state.damaged||JSON.stringify(e)!==JSON.stringify(item.entry)||token.action!==item.action)throw Error('目录已变化，未改动文件。');const snapshot=await references(item.owner,work);if(await hashFile(item.path,e.bytes,work)!==item.hash)throw Error('文件在确认后发生变化，未改动文件。');snapshot.confirm();const latest=ledger(item.owner),currentEntry=latest.value.items.find(v=>v.id===e.id);if(latest.damaged||!currentEntry||JSON.stringify(currentEntry)!==JSON.stringify(item.entry))throw Error('目录在检查期间发生变化，请重新确认。');alive(work);item.release();const p=inspectAction(item.owner,e,token.action,snapshot.strings);if(p.path!==item.path)throw Error('文件位置已变化，未改动文件。');
  if(token.action==='recycle'){const target=bin(item.owner,e);if(stat(target))throw Error('回收站已有同名文件，未覆盖。');mkdir(home()+'/'+item.owner+'/recycle');fs().renameSync(p.path,target);}else if(token.action==='restore'){const target=original(e);if(stat(target))throw Error('原位置已有文件，未覆盖。');mkdir(target.slice(0,target.lastIndexOf('/')));fs().renameSync(p.path,target);}else{writeLedger({...latest.value,items:latest.value.items.map(v=>v.id===e.id?{...v,gone:true}:v)},latest.revision+1);fs().unlinkSync(p.path);}
  return token.action;
 }finally{releaseForumStorageAction(token);}
}
export function forumStorageFile(owner:string,id:string,work:Work){alive(work);const e=ledger(owner).value.items.find(v=>v.id===id);if(!e)throw Error('文件记录已变化。');const p=placement(owner,e);if(p.state!=='active')throw Error('请先恢复或检查这份文件。');return {entry:e,path:p.path};}
