import {disposableFileReferences} from '../../services/local-file-references';
import {JournalDocument,validJournal,journalMedia,element} from '../../services/journal-model';
import {nativeOperation,nativeDeadline} from '../../services/native-deadline';
import {audioContainer} from '../../services/media-import';
import {audioDuration} from './media-import';
import {verifyReadOnlyJournal,inspectReadOnlyJournal} from './read-only-file';
import {inspectReadingBackup} from './reading-backup';
import {removeReadingProgress} from './reading-progress';
import {FileWork,tick,fileRoot,fileSystem,fileStat,fileNames,fileDirectory,fileCurrent,journalFileHash,pinJournalFile,journalFileInUse,pendingJournalCopies,releaseCopyCheckpoint} from './journal-file-io';
import {JournalFileEntry,JournalFileKind,journalFileLedger,writeFileLedger,rememberJournalFile,fileRelative,journalFileKind,originalFile,recycledFile,journalFilePlacement,journalSendMarkers,beginJournalFileSend,assertJournalFileIdle} from './journal-file-records';

export type FileRow={id:string;name:string;kind:JournalFileKind;bytes:number;created:string;state:string;reason:string;canRecycle:boolean;canRestore:boolean;canPurge:boolean;canSend:boolean;canOpen:boolean;canAcknowledge:boolean;canAdopt:boolean};
export type FileAction={id:string;name:string;bytes:number;action:'recycle'|'restore'|'purge'|'adopt'|'forget'};
type Consent={entry:JournalFileEntry;path:string;hash:number;release:()=>void;action:FileAction['action'];candidate?:Candidate};
type Candidate={relative:string;path:string;name:string;kind:JournalFileKind;bytes:number;proof:'journal'|'archive'};
const consents=new WeakMap<FileAction,Consent>(),COPY_KEY='bird-assistant.journal.copy.v1.';
const alive=(work:FileWork)=>fileCurrent(work),err=(e:unknown)=>e instanceof Error?e.message:'文件检查未完成，原件仍保留。';
const media=(kind:JournalFileKind)=>kind==='photo'||kind==='audio'||kind==='video';
function held(e:JournalFileEntry){return journalFileInUse(originalFile(e))||journalFileInUse(recycledFile(e));}
function sourceReferences(){
 const paths=new Map<string,string>();let nodes=0;
 const visit=(value:unknown,depth=0)=>{if(++nodes>100000||depth>60)throw Error('原稿来源超出本次核对范围。');if(typeof value==='string'&&/^\s*[\[{]/.test(value)){try{visit(JSON.parse(value),depth+1);}catch(error){if(error instanceof SyntaxError)return;throw error;}}else if(Array.isArray(value))for(const item of value)visit(item,depth+1);else if(value&&typeof value==='object'){
  const d=value as JournalDocument;if((d.version===1||d.version===2)&&validJournal(d))for(const e of journalMedia(d)){try{const relative=fileRelative(e.src);if(journalFileKind(relative))paths.set(relative,d.title.slice(0,100));}catch{}}
  for(const item of Object.values(value))visit(item,depth+1);
 }};
 const keys=wx.getStorageInfoSync().keys;if(!Array.isArray(keys)||keys.length>2000)throw Error('本机来源目录暂不可读。');
 for(const key of keys)if(key==='bird-assistant.journals.v1'||key.startsWith('bird-assistant.journal.recovery.v1.')||key.startsWith('bird-assistant.journal.trash.v1.'))visit(wx.getStorageSync(key));
 for(const directory of [fileRoot(),fileRoot()+'/journal-trash-v1'])for(let i=0;i<2;i++){const path=directory+'/records-'+i+'.json',s=fileStat(path);if(!s)continue;if(!s.isFile()||s.size>4*1048576)throw Error('原稿来源记录过大或暂不可读。');const raw=fileSystem().readFileSync(path,'utf8');if(typeof raw!=='string')throw Error('原稿来源暂不可读。');visit(JSON.parse(raw));}
 return paths;
}
async function oldCandidates(work:FileWork){
 const known=new Set(journalFileLedger().value.items.map(e=>e.relative)),proof=sourceReferences(),candidates:Candidate[]=[];let retained=0;
 const roots=['journal-images','journal-clips','received-books-v1','received-books-v1/later','readonly-exports','reading-backups-v1/exports'];let visited=0;
 for(const folder of roots){alive(work);const names=fileNames(fileRoot()+'/'+folder);if(names.length>2000)throw Error('旧文件目录超出本次核对范围，其他文件继续保留。');for(const name of names){if(visited%32===0){await tick();alive(work);}if(++visited>6000)throw Error('旧文件过多，请先核对已登记文件。');const path=fileRoot()+'/'+folder+'/'+name;let relative:string;try{relative=fileRelative(path);}catch{retained++;continue;}const kind=journalFileKind(relative);if(!kind||known.has(relative)||fileStat(path+'.copying')){if(!kind)retained++;continue;}const stat=fileStat(path);if(!stat?.isFile()||stat.size<1||stat.size>128*1048576){retained++;continue;}if(media(kind)&&!proof.has(relative)){retained++;continue;}
  candidates.push({relative,path,name:media(kind)?(proof.get(relative)||'旧版手帐')+' · '+(kind==='photo'?'图片':kind==='audio'?'音频':'视频'):'待核对的整本'+(kind==='backup'?'阅读备份':'文件'),kind,bytes:stat.size,proof:media(kind)?'journal':'archive'});
 }}return {candidates,retained};
}
function references(e:JournalFileEntry,snapshot:ReturnType<typeof disposableFileReferences>){return snapshot.has(originalFile(e))||snapshot.has(recycledFile(e));}
export async function journalFileInventory(mode:'active'|'recycled'|'legacy',offset:number,work:FileWork){
 alive(work);const state=journalFileLedger();let problem=state.damaged?'有目录副本暂不可读，整理已暂停。':'',snapshot:ReturnType<typeof disposableFileReferences>|null=null,markers:ReturnType<typeof journalSendMarkers>=[],copies:ReturnType<typeof pendingJournalCopies>=[];
 try{snapshot=disposableFileReferences();markers=journalSendMarkers();copies=pendingJournalCopies();snapshot.confirm();}catch(error){problem=err(error);}alive(work);
 const rows:FileRow[]=[];let bytes=0,recycledBytes=0,protectedCount=0,unavailable=0,retained=0;
 for(const e of state.value.items){alive(work);const p=journalFilePlacement(e);if(e.gone&&p.state==='missing')continue;const reference=snapshot?references(e,snapshot):true,live=held(e),sending=markers.some(m=>m.value.id===e.id),available=p.state==='active'||p.state==='recycled';
  let reason=p.state==='recycled'?'仍占本机空间，可恢复或明确永久删除。':'未被引用时可移到回收站，仍可恢复。';if(reference)reason='原稿、Undo、恢复记录或其他资料仍在使用。';if(sending)reason=live?'系统发送或查看尚未结束。':'系统发送结果待确认，文件继续保留。';if(live)reason='正在查看、复制或系统发送。';if(!available){reason=p.state==='missing'?'未找到文件，保留原记录。':p.state==='collision'?'原位置与回收站都有文件，未改动任何一份。':'文件大小或类型已变化，未改动文件。';unavailable++;}if(problem)reason=problem;
  if(p.state==='active')bytes+=e.bytes;if(p.state==='recycled')recycledBytes+=e.bytes;if(reference||live||sending)protectedCount++;
  if(mode==='legacy'||(mode==='recycled')!==(p.state==='recycled'))continue;
  const can=available&&!problem&&!live&&!sending;rows.push({id:e.id,name:e.name,kind:e.kind,bytes:e.bytes,created:e.created,state:p.state,reason,canRecycle:can&&p.state==='active'&&!reference,canRestore:can&&p.state==='recycled',canPurge:can&&p.state==='recycled'&&!reference,canSend:can&&p.state==='active'&&!media(e.kind),canOpen:available&&!problem&&p.state==='active'&&media(e.kind),canAcknowledge:!problem&&sending&&!live,canAdopt:false});
 }
 if(mode==='legacy'&&!problem){const legacy=await oldCandidates(work);retained=legacy.retained;for(const c of legacy.candidates)rows.push({id:c.relative,name:c.name,kind:c.kind,bytes:c.bytes,created:'',state:'legacy',reason:c.proof==='journal'?'找到有效手帐引用；确认后再完整核对字节并登记。':'确认后完整核对文件格式与内容；不根据文件名直接认领。',canRecycle:false,canRestore:false,canPurge:false,canSend:false,canOpen:false,canAcknowledge:false,canAdopt:true});}
 rows.sort((a,b)=>b.created.localeCompare(a.created)||a.id.localeCompare(b.id));alive(work);const limit=Math.max(20,Math.min(500,offset+20));return {rows:rows.slice(0,limit),total:rows.length,more:rows.length>limit,bytes,recycledBytes,protectedCount,unavailable,retained,problem,copies:copies.map(c=>({id:c.checkpoint.path,name:c.checkpoint.path.split('/').pop()||'复制记录',live:c.live})),scope:'device-journal' as const};
}
function header(path:string){const s=fileStat(path);if(!s?.isFile()||s.size<4)throw Error('素材内容不完整。');const raw=fileSystem().readFileSync(path,undefined,0,Math.min(s.size,64));if(!(raw instanceof ArrayBuffer))throw Error('素材内容暂不可读。');return new Uint8Array(raw);}
export function journalImageExtension(path:string){const h=header(path),word=(start:number,n:number)=>String.fromCharCode(...h.slice(start,start+n));if(h[0]===255&&h[1]===216&&h[2]===255)return '.jpg';if(word(0,8)==='\x89PNG\r\n\x1a\n')return '.png';if(word(0,4)==='RIFF'&&word(8,4)==='WEBP')return '.webp';if(word(0,3)==='GIF')return '.gif';if(word(0,2)==='BM')return '.bmp';if(word(4,4)==='ftyp'&&/heic|heix|hevc|hevx|mif1|msf1/.test(word(8,48)))return '.heic';throw Error('图片格式尚不能核对，请换一张完整的原图。');}
async function validateArchive(path:string,kind:JournalFileKind,work:FileWork){
 const bytes=fileStat(path)?.size;if(!bytes)throw Error('文件暂不能读取。');const before=await journalFileHash(path,bytes,work),checked=await validateContents(path,kind,work),after=await journalFileHash(path,bytes,work);
 if(before!==after||after!==checked.checksum)throw Error('文件在核对时发生变化，未登记或发送。');return checked;
}
async function validateContents(path:string,kind:JournalFileKind,work:FileWork){
 if(kind==='book'||kind==='export'){const v=await verifyReadOnlyJournal(path,{current:work.current,progress:work.progress});return {name:v.title,bytes:v.bytes,checksum:v.checksum};}
 if(kind==='backup'){
  const info=inspectReadingBackup(path); // Inner books are checked before adoption, not just the outer header.
  const raw=fileSystem().readFileSync(path,undefined,8,4) as ArrayBuffer,length=new DataView(raw).getUint32(0,true),manifest=JSON.parse(String(fileSystem().readFileSync(path,'utf8',12,length)));let position=16+length;
  for(const item of manifest.items){alive(work);const dir=fileRoot()+'/journal-storage-v1/check',temp=dir+'/book-check.birdjournal';fileDirectory(dir);if(fileStat(temp))throw Error('有整本核对尚未结束，请稍后重试。');try{fileSystem().writeFileSync(temp,new ArrayBuffer(0));for(let at=0;at<item.bytes;at+=256*1024){alive(work);const count=Math.min(256*1024,item.bytes-at),part=fileSystem().readFileSync(path,undefined,position+at,count);if(!(part instanceof ArrayBuffer)||part.byteLength!==count)throw Error('阅读备份内容不完整。');fileSystem().appendFileSync(temp,part);}await verifyReadOnlyJournal(temp,{current:work.current});const crc=fileSystem().readFileSync(path,undefined,position+item.bytes,4) as ArrayBuffer;if(await journalFileHash(temp,item.bytes,work)!==new DataView(crc).getUint32(0,true))throw Error('阅读备份内文件校验失败。');}finally{try{fileSystem().unlinkSync(temp);}catch{}}position+=item.bytes+4;}
  return {name:'阅读备份 · '+info.books+' 本',bytes:info.bytes,checksum:await journalFileHash(path,info.bytes,work)};
 }
 const h=header(path),format=path.split('.').pop()!;if(kind==='photo')journalImageExtension(path);else if(audioContainer(h)!==(kind==='video'||format==='m4a'?'mp4':format))throw Error('音视频内容与记录格式不符。');const bytes=fileStat(path)!.size;return {name:'旧版手帐'+(kind==='photo'?'图片':kind==='audio'?'音频':'视频'),bytes,checksum:await journalFileHash(path,bytes,work)};
}
export async function prepareJournalFileAction(id:string,action:FileAction['action'],work:FileWork){
 alive(work);if(!['recycle','restore','purge','adopt','forget'].includes(action))throw Error('整理操作无效。');let entry:JournalFileEntry,path='',candidate:Candidate|undefined;
 const state=journalFileLedger();state.confirm();const snapshot=disposableFileReferences();
 if(action==='adopt'){
  candidate=(await oldCandidates(work)).candidates.find(c=>c.relative===id);if(!candidate)throw Error('旧文件归属尚不能核对，继续保留。');path=candidate.path;assertJournalFileIdle(path);const checked=await validateArchive(path,candidate.kind,work);snapshot.confirm();
  if(candidate.proof==='journal'&&!sourceReferences().has(candidate.relative))throw Error('手帐引用已经变化，未登记文件。');entry={id:'adopt-'+Date.now().toString(36),relative:candidate.relative,name:checked.name,kind:candidate.kind,bytes:checked.bytes,checksum:checked.checksum,created:new Date().toISOString(),origin:'adopted'};
 }else{const found=state.value.items.find(e=>e.id===id);if(!found)throw Error('文件记录已变化。');entry=JSON.parse(JSON.stringify(found));const p=journalFilePlacement(entry);if(action==='forget'){if(p.state!=='missing'||journalSendMarkers().some(m=>m.value.id===id))throw Error('只有已缺失且不在发送中的记录可以移出目录。');path='';}else{path=p.path;if(!path||(action==='restore'?p.state!=='recycled':action==='purge'?p.state!=='recycled':p.state!=='active'))throw Error('文件位置已变化，请刷新。');assertJournalFileIdle(path);if(action!=='restore'&&references(entry,snapshot))throw Error('原稿、Undo 或恢复资料仍在使用，未改动文件。');}}
 const hash=path?await journalFileHash(path,entry.bytes,work):entry.checksum;if(hash!==entry.checksum)throw Error('文件内容与登记时不同，未改动文件。');snapshot.confirm();alive(work);const release=path?pinJournalFile(path):()=>{},token=Object.freeze({id,name:entry.name,bytes:entry.bytes,action});consents.set(token,{entry,path,hash,release,action,candidate});return token;
}
export function releaseJournalFileAction(token:FileAction){const value=consents.get(token);if(value){consents.delete(token);value.release();}}
export async function applyJournalFileAction(token:FileAction,work:FileWork){
 const value=consents.get(token);if(!value||value.action!==token.action)throw Error('请重新核对文件并确认操作。');
 try{alive(work);const snapshot=disposableFileReferences();if(value.path&&await journalFileHash(value.path,value.entry.bytes,work)!==value.hash)throw Error('文件在确认后发生变化，未改动文件。');snapshot.confirm();const state=journalFileLedger();state.confirm();
  if(token.action==='adopt'){if(state.value.items.some(e=>e.relative===value.entry.relative)||value.candidate?.proof==='journal'&&!sourceReferences().has(value.entry.relative))throw Error('旧文件来源或目录已变化。');value.release();assertJournalFileIdle(value.path);rememberJournalFile(value.path,value.entry.name,value.entry.bytes,value.hash,'adopted');return 'adopt';}
  const entry=state.value.items.find(e=>e.id===token.id);if(!entry||JSON.stringify(entry)!==JSON.stringify(value.entry))throw Error('文件记录已变化。');value.release();if(value.path)assertJournalFileIdle(value.path);const p=journalFilePlacement(entry);if(token.action==='forget'){if(p.state!=='missing'||journalSendMarkers().some(m=>m.value.id===entry.id))throw Error('文件状态已变化。');writeFileLedger({...state.value,items:state.value.items.filter(e=>e.id!==entry.id)},state.revision+1);return 'forget';}
  if(p.path!==value.path||token.action==='restore'&&p.state!=='recycled'||token.action!=='restore'&&references(entry,snapshot))throw Error('文件位置或引用已变化，未改动文件。');alive(work);
  if(token.action==='recycle'||token.action==='restore'){const target=token.action==='restore'?originalFile(entry):recycledFile(entry);if(fileStat(target))throw Error('目标位置已有文件，未覆盖。');fileDirectory(target.slice(0,target.lastIndexOf('/')));fileSystem().renameSync(p.path,target);}else{writeFileLedger({...state.value,items:state.value.items.map(e=>e.id===entry.id?{...e,gone:true}:e)},state.revision+1);fileSystem().unlinkSync(p.path);if(entry.kind==='book'){const id=entry.relative.split('/').pop()!.replace(/\.birdjournal$/,'');removeReadingProgress(id);try{fileSystem().unlinkSync(fileRoot()+'/received-books-v1/summaries/'+id+'.json');}catch{}}}
  return token.action;
 }finally{releaseJournalFileAction(token);}
}
export async function prepareJournalSend(path:string,work:FileWork){
 alive(work);assertJournalFileIdle(path);const relative=fileRelative(path),kind=journalFileKind(relative);if(kind!=='book'&&kind!=='export'&&kind!=='backup')throw Error('只能发送已核对的整本或阅读备份。');const release=pinJournalFile(path);
 try{const info=await validateArchive(path,kind,work);alive(work);const entry=rememberJournalFile(path,info.name,info.bytes,info.checksum);return {entry,release:beginJournalFileSend(entry,path)};}finally{release();}
}
export async function sendJournalFile(path:string,title:string,work:FileWork){
 if(typeof wx.shareFileMessage!=='function')throw Error('当前微信暂不支持发送文件，请更新后重试。');const send=await prepareJournalSend(path,work);try{alive(work);work.native?.();}catch(error){send.release();throw error;}
 const suffix=path.endsWith('.birdreading')?'.birdreading':'.birdjournal';
 // Only actual bridge callbacks release the persistent hold; cancellation/hide/restart do not.
 await nativeOperation<void>((resolve,reject)=>wx.shareFileMessage({filePath:path,fileName:(title||'羽迹整本').replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,60)+suffix,success:()=>{send.release();resolve();},fail:error=>{send.release();reject(error);}}),'系统发送结果尚未确认，原文件仍保留。','journal-owned-send');
}
export async function managedFilePreview(id:string,work:FileWork){
 const state=journalFileLedger();state.confirm();const entry=state.value.items.find(e=>e.id===id);if(!entry||!media(entry.kind))throw Error('这份素材暂不能预览。');const p=journalFilePlacement(entry);if(p.state!=='active')throw Error('请先恢复这份素材。');const release=pinJournalFile(p.path);
 try{if(await journalFileHash(p.path,entry.bytes,work)!==entry.checksum)throw Error('素材内容已变化，未打开旧记录。');alive(work);if(entry.kind==='photo')return {entry,path:p.path,clip:null,release};const duration=entry.kind==='audio'?await audioDuration(p.path,work.current):(await nativeDeadline<WechatMiniprogram.GetVideoInfoSuccessCallbackResult>((success,fail)=>wx.getVideoInfo({src:p.path,success,fail}),10000,'视频信息暂未读到。')).duration;alive(work);if(!Number.isFinite(duration)||duration<.25||duration>(entry.kind==='video'?60:300))throw Error('片段信息超出阅读限制。');return {entry,path:p.path,clip:element(entry.kind,{src:p.path,persisted:true,media:{version:1,format:entry.relative.split('.').pop() as any,duration,start:0,end:duration,loop:false,muted:false,title:entry.name}}),release};}catch(error){release();throw error;}
}
export async function recoverJournalCopy(id:string,keep:boolean,work:FileWork){
 const record=pendingJournalCopies().find(c=>c.checkpoint.path===id);if(!record||record.live)throw Error('复制仍在等待系统，原件保留。');alive(work);
 if(keep){const c=record.checkpoint,kind=journalFileKind(fileRelative(c.path));if(!kind||!media(kind))throw Error('副本归属暂不能核对。');if(await journalFileHash(c.path,c.bytes,work)!==c.checksum)throw Error('副本未通过完整性检查，文件与原件都保留；可选择仅结束等待。');alive(work);rememberJournalFile(c.path,'恢复的'+(kind==='photo'?'图片':kind==='audio'?'音频':'视频')+'副本',c.bytes,c.checksum);}
 releaseCopyCheckpoint(record);return keep?'副本已核对并纳入素材目录；原文件未改动。':'已结束旧复制等待，没有删除任何文件；未核对的副本继续保留。';
}
export function managedFilePath(id:string){const state=journalFileLedger();state.confirm();const entry=state.value.items.find(e=>e.id===id);if(!entry)throw Error('文件记录已变化。');const p=journalFilePlacement(entry);if(p.state!=='active')throw Error('请先恢复文件。');return {entry,path:p.path};}
export {inspectReadOnlyJournal};
export const copyStorageKeyPrefix=COPY_KEY;
