import {localRepository,Observation} from './repository';
import {observationContext} from './observation-context';
import {nativeDeadline} from './native-deadline';
import type {Draft} from './community';

type CaptureMetadata={name?:string;date?:string;time?:string;place?:string;latitude?:number;longitude?:number};
export type CaptureReceipt={version:1;id:string;created:string;temporary:string;bytes:number;metadata:CaptureMetadata};
export type CaptureRecoveryRow={id:string;path:string;name:string;date:string;state:'ready'|'retry'|'missing'};
const MAX=100,MAX_JSON=12000;
let recoveredThisSession=0;
const inFlight=new Set<string>();
export const captureReceiptDirectory=()=>wx.env.USER_DATA_PATH+'/capture-recovery-v1';
const validId=(id:string)=>/^[A-Za-z0-9_-]{1,100}$/.test(id);
const photo=(id:string)=>captureReceiptDirectory()+'/'+id+'.jpg';
const file=(id:string)=>captureReceiptDirectory()+'/'+id+'.json';
function hash(s:string){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;return h;}
function fs(){if(!wx.env?.USER_DATA_PATH||typeof wx.getFileSystemManager!=='function')throw Error('照片恢复暂不可用，请保留当前素材并重试。');return wx.getFileSystemManager();}
function size(path:string){try{const value=fs().statSync(path) as WechatMiniprogram.Stats;return Number.isFinite(value.size)&&value.size>0?value.size:0;}catch{return 0;}}
function valid(value:CaptureReceipt){
 if(!value||value.version!==1||!validId(value.id)||typeof value.created!=='string'||!Number.isFinite(Date.parse(value.created))||typeof value.temporary!=='string'||value.temporary.length>2000||!Number.isSafeInteger(value.bytes)||value.bytes<1||value.bytes>100*1024*1024)return false;
 const m=value.metadata;if(!m||Array.isArray(m)||typeof m!=='object')return false;
 if([['name',160],['date',10],['time',5],['place',160]].some(pair=>m[pair[0] as keyof CaptureMetadata]!==undefined&&(typeof m[pair[0] as keyof CaptureMetadata]!=='string'||String(m[pair[0] as keyof CaptureMetadata]).length>Number(pair[1]))))return false;
 if((m.latitude===undefined)!==(m.longitude===undefined)||m.latitude!==undefined&&(!Number.isFinite(m.latitude)||!Number.isFinite(m.longitude)||Math.abs(m.latitude)>90||Math.abs(m.longitude!)>180))return false;
 try{observationContext({observedDate:m.date||'',observedTime:m.time||'',placeName:m.place||''},value.created);}catch{return false;}return true;
}
function read(path:string){
 if(size(path)>MAX_JSON)throw Error('照片恢复记录过大，原件未改动。');
 const raw=fs().readFileSync(path,'utf8');if(typeof raw!=='string')throw Error('照片恢复记录暂不可读。');
 const envelope=JSON.parse(raw),receipt=envelope.receipt as CaptureReceipt;
 if(!valid(receipt)||envelope.checksum!==hash(JSON.stringify(receipt)))throw Error('照片恢复记录未通过校验，原件未改动。');return receipt;
}
function ledger(archived=false){
 const directory=captureReceiptDirectory()+(archived?'/later':'');
 const result:{receipts:CaptureReceipt[];damaged:number;overflow:boolean;error:string}={receipts:[],damaged:0,overflow:false,error:''};
 try{const manager=fs();let names:string[];try{manager.accessSync(directory);}catch{return result;}names=manager.readdirSync(directory);
  const candidates=names.filter(name=>/^[A-Za-z0-9_-]+\.json(?:\.pending)?$/.test(name)).sort((a,b)=>Number(a.endsWith('.pending'))-Number(b.endsWith('.pending'))||a.localeCompare(b));
  result.overflow=candidates.length>MAX*2;const ids=new Set<string>();
  for(const name of candidates.slice(0,MAX*2)){try{const receipt=read(directory+'/'+name);if(name!==receipt.id+'.json'&&name!==receipt.id+'.json.pending')throw Error('identity');if(!ids.has(receipt.id)){ids.add(receipt.id);result.receipts.push(receipt);}}catch{result.damaged++;}}
 }catch{result.error='照片恢复列表暂未读取，原件未改动。';}return result;
}
function intent(id:string){if(!validId(id))throw Error('照片恢复标识无效。');for(const path of [file(id),file(id)+'.pending'])try{return read(path);}catch{}throw Error('照片恢复记录暂不可读，原件未改动。');}
function finish(id:string){for(const path of [file(id),file(id)+'.pending'])try{fs().unlinkSync(path);}catch{/* A later pass deduplicates the saved observation before retrying cleanup. */}}
function acknowledged(receipt:CaptureReceipt){return localRepository().list().find(r=>r.source==='camera'&&r.mediaKind!=='video'&&r.mediaKind!=='audio'&&r.communityDraft?.reference===receipt.id);}
/** Persist the intent before copying. Its deterministic destination also recovers a late native copy. */
async function prepare(id:string,temporary:string,metadata:CaptureMetadata){
 if(!validId(id))throw Error('照片恢复标识无效。');const manager=fs();
 if(typeof manager.copyFile!=='function'||typeof manager.writeFileSync!=='function'||typeof manager.renameSync!=='function')throw Error('当前环境不能保护照片恢复记录，请保留本次素材。');
 let receipt:CaptureReceipt|null=null;try{receipt=intent(id);}catch{}
 if(!receipt){for(const path of [file(id),file(id)+'.pending']){let present=false;try{manager.accessSync(path);present=true;}catch{}if(present)throw Error('已有恢复记录暂不可读，原件未覆盖。');}const state=ledger();if(state.error||state.overflow)throw Error('请先检查「照片恢复」中的待处理记录，当前素材仍保留。');if(state.receipts.length+state.damaged>=MAX)throw Error('待恢复照片已满，请先恢复已有照片。');
  receipt={version:1,id,temporary,metadata:{...metadata},created:new Date().toISOString(),bytes:size(temporary)};
  if(!valid(receipt))throw Error('照片或观察信息暂不可读，当前素材仍保留。');
  const raw=JSON.stringify({receipt,checksum:hash(JSON.stringify(receipt))});if(raw.length>MAX_JSON)throw Error('照片恢复信息过大。');
  try{manager.mkdirSync(captureReceiptDirectory(),true);}catch{/* The verified write below reports a real failure. */}
  manager.writeFileSync(file(id)+'.pending',raw,'utf8');if(manager.readFileSync(file(id)+'.pending','utf8')!==raw)throw Error('照片恢复信息写入核验失败。');manager.renameSync(file(id)+'.pending',file(id));
 }
 const destination=photo(id);if(size(destination)!==receipt.bytes){
  if(size(receipt.temporary)!==receipt.bytes)throw Error('原照片暂不可读，请保留现有数据后重试。');
  const staging=destination+'.copying-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
  await nativeDeadline<void>((resolve,reject)=>manager.copyFile({srcPath:receipt!.temporary,destPath:staging,success:()=>{try{if(size(staging)!==receipt!.bytes)throw Error('照片副本尚未完整。');manager.renameSync(staging,destination);resolve();}catch(error){reject(error);}},fail:reject}),12000,'照片保存尚未完成，可在照片恢复中重试。','capture-copy');
  if(size(destination)!==receipt.bytes)throw Error('照片副本尚未通过完整性检查，恢复记录已保留。');
 }
 return destination;
}
export async function prepareCaptureReceipt(id:string,temporary:string,metadata:CaptureMetadata){
 if(inFlight.has(id))throw Error('这张照片正在保存，请稍候。');inFlight.add(id);
 try{return await prepare(id,temporary,metadata);}catch(error){inFlight.delete(id);throw error;}
}
export function commitCaptureReceipt(id:string,values?:Parameters<ReturnType<typeof localRepository>['save']>[0]):Observation{
 try{const receipt=intent(id),existing=acknowledged(receipt);if(existing){finish(id);return existing;}
 const path=photo(id);if(size(path)!==receipt.bytes)throw Error('原照片尚未保存完整，恢复记录已保留。');
 const m=receipt.metadata,point=m.latitude===undefined?null:{latitude:m.latitude,longitude:m.longitude!,system:'WGS84' as const};
 const draft:Draft={reference:id,path,species:null,speciesName:'待鉴定',analysis:null,target:null,date:m.date||'',time:m.time||'',note:'',place:m.place||'',point,device:''};
 const result=localRepository().save(values?{...values,imagePath:path,source:'camera',mediaKind:'photo',communityDraft:{...(values.communityDraft||draft),reference:id,path}}:{imagePath:path,source:'camera',birdName:'',notes:'',mediaKind:'photo',mediaName:m.name,evidenceKind:'shutter',timeSource:'capture',communityDraft:draft,observedDate:m.date,observedTime:m.time,placeName:m.place});
 finish(id);return result;}finally{inFlight.delete(id);}
}
/** Called only after an independently completed manual save; never remove the photo. */
export function acknowledgeCaptureReceipt(id:string){try{const receipt=intent(id);if(acknowledged(receipt))finish(id);}catch{/* Optional cleanup cannot turn an acknowledged save into a failure. */}}
export function captureRecoveryRows(archived=false){
 const state=ledger(archived);return {...state,items:state.receipts.map(r=>({id:r.id,path:size(photo(r.id))===r.bytes?photo(r.id):'',name:r.metadata.name||'相机照片',date:r.metadata.date||r.created.slice(0,10),state:size(photo(r.id))===r.bytes?'ready':size(r.temporary)===r.bytes?'retry':'missing'} as CaptureRecoveryRow)),recovered:recoveredThisSession};
}
export function reconcileCaptureReceipts(limit=4){
 const state=ledger();let recovered=0,duplicates=0,failed=0;
 const known=new Set<string>();if(state.receipts.length)try{for(const record of localRepository().list())if(record.source==='camera'&&record.mediaKind!=='video'&&record.mediaKind!=='audio'&&record.communityDraft?.reference)known.add(record.communityDraft.reference);}catch{return {recovered,duplicates,failed:1,damaged:state.damaged,error:'观察列表暂不可读，恢复信息及原照片仍保留。'};}
 let attempts=0;for(const receipt of state.receipts){if(attempts>=Math.max(0,Math.min(20,limit)))break;if(inFlight.has(receipt.id))continue;try{const existing=known.has(receipt.id);if(existing){attempts++;finish(receipt.id);duplicates++;}else if(size(photo(receipt.id))===receipt.bytes){attempts++;commitCaptureReceipt(receipt.id);recovered++;}}catch{attempts++;failed++;}}
 recoveredThisSession+=recovered;return {recovered,duplicates,failed,damaged:state.damaged,error:state.error};
}
export async function retryCaptureReceipt(id:string){const r=intent(id);await prepareCaptureReceipt(id,r.temporary,r.metadata);const existed=acknowledged(r),result=commitCaptureReceipt(id);if(!existed)recoveredThisSession++;return result;}

/** Move only the recovery metadata. Original photo bytes are never removed. */
export function deferCaptureReceipt(id:string,restore=false){
 if(!validId(id)||inFlight.has(id))throw Error('这张照片正在处理，请稍候。');const manager=fs(),root=captureReceiptDirectory(),from=root+(restore?'/later':''),to=root+(restore?'':'/later');
 let found=false;for(const suffix of ['.json','.json.pending']){let exists=false;try{manager.accessSync(from+'/'+id+suffix);exists=true;}catch{}if(!exists)continue;
  const receipt=read(from+'/'+id+suffix);if(receipt.id!==id)throw Error('恢复记录标识不一致，原件未改动。');
  let occupied=false;try{manager.accessSync(to+'/'+id+suffix);occupied=true;}catch{}if(occupied)throw Error('已有同名恢复记录，原件未覆盖。');
  try{manager.mkdirSync(to,true);}catch{}manager.renameSync(from+'/'+id+suffix,to+'/'+id+suffix);found=true;
 }if(!found)throw Error('恢复记录已变化，请重新读取。');
}
