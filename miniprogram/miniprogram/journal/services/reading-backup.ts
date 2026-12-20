import {assertJournalFileIdle} from './journal-file-records';
import {pinJournalFile} from './journal-file-io';
import {checksum,protectedDirectory} from '../../services/protected-local-data';
import {uid} from '../../services/journal-model';
import {utf8Length as utf8Bytes} from '../../services/protected-local-data';
import {readOnlyJournals,receivedJournalFile,verifyReadOnlyJournal,importReadOnlyJournal} from './read-only-file';
import {readReadingProgress,saveReadingProgress} from './reading-progress';
const MAGIC='BIRDRL01',CHUNK=256*1024,MAX_BYTES=64*1024*1024,MAX_META=1024*1024,MAX_BOOKS=60;
type Progress={page:string;bookmarks:string[]};
type Entry={id:string;title:string;author:string;pages:number;bytes:number;archived:boolean;progress:Progress|null};
type Manifest={kind:'bird-assistant-reading-backup';version:1;created:string;items:Entry[]};
export type ReadingBackupInfo={created:string;books:number;archived:number;progress:number;bytes:number;titles:string[]};
export type ReadingRestoreRow={id:string;title:string;archived:boolean;reused:boolean;progress:'none'|'restored'|'merged'|'kept'|'unavailable'};
export type ReadingRestoreResult={items:ReadingRestoreRow[];complete:boolean;total:number};
type Work={current?:()=>boolean;progress?:(text:string)=>void;completed?:(result:ReadingRestoreResult)=>void};
const directory=()=>protectedDirectory()+'/reading-backups-v1';
const running=(w:Work)=>{if(w.current&&!w.current())throw Error('操作已暂停；已完成的收录保留，现有原件未覆盖。');};
const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
const u32=(n:number)=>{const b=new ArrayBuffer(4);new DataView(b).setUint32(0,n,true);return b;};
function fs(){const f=wx.getFileSystemManager();if(typeof f.appendFileSync!=='function'||typeof f.renameSync!=='function')throw Error('当前微信暂不支持阅读资料备份，请升级后重试。');return f;}
function exists(f:WechatMiniprogram.FileSystemManager,p:string){try{f.accessSync(p);return true;}catch{return false;}}
function size(f:WechatMiniprogram.FileSystemManager,p:string){const s=f.statSync(p) as WechatMiniprogram.Stats;if(!s.isFile()||!Number.isSafeInteger(s.size))throw Error('文件暂不能读取。');return s.size;}
function exact(f:WechatMiniprogram.FileSystemManager,p:string,offset:number,bytes:number){const b=f.readFileSync(p,undefined,offset,bytes);if(!(b instanceof ArrayBuffer)||b.byteLength!==bytes)throw Error('阅读备份不完整，现有资料未覆盖。');return b;}
const remove=(f:WechatMiniprogram.FileSystemManager,p:string)=>{try{f.unlinkSync(p);}catch{}};
function mkdir(f:WechatMiniprogram.FileSystemManager,p:string){try{f.mkdirSync(p,true);}catch{if(!exists(f,p))throw Error('可用空间不足或目录暂不能创建，原资料仍保留。');}}
const pageId=(p:unknown):p is string=>typeof p==='string'&&p.length>0&&p.length<=240;
const progressValid=(p:any)=>p===null||!!p&&typeof p==='object'&&Object.keys(p).every(k=>['page','bookmarks'].includes(k))&&pageId(p.page)&&Array.isArray(p.bookmarks)&&p.bookmarks.length<=32&&p.bookmarks.every(pageId)&&new Set(p.bookmarks).size===p.bookmarks.length;
function inspect(path:string){
 const f=fs(),total=size(f,path);if(total<16||total>MAX_BYTES+MAX_META+16+MAX_BOOKS*4||f.readFileSync(path,'utf8',0,8)!==MAGIC)throw Error('阅读备份超出范围或格式不完整，请重新选择 .birdreading 文件。');
 const length=new DataView(exact(f,path,8,4)).getUint32(0,true);if(!length||length>MAX_META||16+length>total)throw Error('阅读备份目录不完整。');const raw=exact(f,path,12,length);if(checksum(new Uint8Array(raw))!==new DataView(exact(f,path,12+length,4)).getUint32(0,true))throw Error('阅读备份目录校验失败。');
 let m:Manifest;try{m=JSON.parse(String(f.readFileSync(path,'utf8',12,length)));}catch{throw Error('阅读备份目录暂不可读。');}
 if(!m||Object.keys(m).some(k=>!['kind','version','created','items'].includes(k))||m.kind!=='bird-assistant-reading-backup'||m.version!==1||typeof m.created!=='string'||!Number.isFinite(Date.parse(m.created))||!Array.isArray(m.items)||!m.items.length||m.items.length>MAX_BOOKS)throw Error('阅读备份版本或目录无效。');
 if(!m.items.every((e,i)=>e&&Object.keys(e).every(k=>['id','title','author','pages','bytes','archived','progress'].includes(k))&&e.id==='copy-'+i&&typeof e.title==='string'&&e.title.length<=1000&&typeof e.author==='string'&&e.author.length<=80&&Number.isSafeInteger(e.pages)&&e.pages>=1&&e.pages<=32&&Number.isSafeInteger(e.bytes)&&e.bytes>=16&&e.bytes<=33*1024*1024+4096&&typeof e.archived==='boolean'&&progressValid(e.progress)))throw Error('阅读备份含无法读取的条目，现有资料未覆盖。');
 const bytes=m.items.reduce((n,e)=>n+e.bytes,0);if(bytes>MAX_BYTES||16+length+bytes+4*m.items.length!==total)throw Error('阅读备份文件内容与目录不符。');return {f,m,total,start:16+length};
}
export function inspectReadingBackup(path:string):ReadingBackupInfo{const r=inspect(path);return {created:r.m.created,books:r.m.items.length,archived:r.m.items.filter(e=>e.archived).length,progress:r.m.items.filter(e=>e.progress).length,bytes:r.total,titles:r.m.items.map(e=>e.title)};}
export function readingBackupBooks(){const active=readOnlyJournals(),later=readOnlyJournals(true);return {items:active.items.concat(later.items).map(e=>({...e,key:(e.archived?'later':'active')+'|'+e.id})),damaged:active.damaged+later.damaged,overflow:active.overflow||later.overflow};}
/** Only independent received files travel. Online-only books, credentials and remote grants never enter this archive. */
export async function exportReadingBackup(keys:string[],includeProgress:boolean,work:Work={}){
 const holds:Array<()=>void>=[];try{

 running(work);const f=fs(),available=readingBackupBooks().items,chosen=new Set(keys);if(!keys.length||keys.length>MAX_BOOKS||chosen.size!==keys.length||keys.some(k=>!available.some(e=>e.key===k)))throw Error('请选择 1—60 本仍在列表中的本机手帐。');
 const items:Entry[]=[],sources:Array<{path:string;checksum:number}>=[];let total=0;
 for(const key of keys){running(work);const row=available.find(e=>e.key===key)!,path=receivedJournalFile(row.id,row.archived);holds.push(pinJournalFile(path));work.progress?.('正在校验整本 '+(items.length+1)+' / '+keys.length);const info=await verifyReadOnlyJournal(path,work);running(work);total+=info.bytes;if(total>MAX_BYTES)throw Error('整本文件合计超过 64 MiB，请减少勾选、分批备份。');
  const p=includeProgress?readReadingProgress(row.id):null;if(p&&!p.writable)throw Error('一本手帐的阅读进度暂不可读。可取消「包含阅读进度」后备份原文件，旧进度未覆盖。');const progress=p?.value?{page:info.pageIds.includes(p.value.page)?p.value.page:info.pageIds[0],bookmarks:p.value.bookmarks.filter(id=>info.pageIds.includes(id))}:null;
  items.push({id:'copy-'+items.length,title:info.title,author:info.author,pages:info.pages,bytes:info.bytes,archived:row.archived,progress});sources.push({path,checksum:info.checksum});
 }
 const m:Manifest={kind:'bird-assistant-reading-backup',version:1,created:new Date().toISOString(),items},text=JSON.stringify(m),length=utf8Bytes(text);if(length>MAX_META)throw Error('阅读目录过大，请分批备份。');const dir=directory()+'/exports';mkdir(f,dir);const path=dir+'/reading-'+uid()+'.birdreading',pending=path+'.pending';if(exists(f,path)||exists(f,pending))throw Error('备份编号暂冲突，请重试。');
 try{f.writeFileSync(pending,MAGIC,'utf8');f.appendFileSync(pending,u32(length));f.appendFileSync(pending,text,'utf8');f.appendFileSync(pending,u32(checksum(new Uint8Array(exact(f,pending,12,length)))));
  for(let i=0;i<sources.length;i++){running(work);work.progress?.('正在备份整本 '+(i+1)+' / '+sources.length);let hash=2166136261;const source=sources[i],entry=items[i];for(let offset=0;offset<entry.bytes;offset+=CHUNK){running(work);const b=exact(f,source.path,offset,Math.min(CHUNK,entry.bytes-offset));hash=checksum(new Uint8Array(b),hash);f.appendFileSync(pending,b);await pause();}if(size(f,source.path)!==entry.bytes||hash!==source.checksum)throw Error('原手帐在备份期间已变化，请重新生成。');f.appendFileSync(pending,u32(hash));}
  running(work);inspect(pending);f.renameSync(pending,path);return {path,info:inspectReadingBackup(path)};
 }catch(error){remove(f,pending);throw error;}

 }finally{for(const release of holds)release();}
}
export function discardReadingBackup(path:string){assertJournalFileIdle(path);const prefix=directory()+'/exports/';if(!path.startsWith(prefix)||!/^reading-[a-z0-9-]+\.birdreading$/.test(path.slice(prefix.length)))throw Error('只能移除本次生成的临时阅读备份。');const f=fs();if(exists(f,path))f.unlinkSync(path);}
export class ReadingRestoreError extends Error{constructor(message:string,public readonly result:ReadingRestoreResult){super(message);}}
/** Validate every outer frame and nested book before committing the first received copy. Later disk/cancellation failures are additive and reported explicitly. */
export async function restoreReadingBackup(path:string,work:Work={}):Promise<ReadingRestoreResult>{
 running(work);const r=inspect(path),f=r.f;let stage='';for(let tries=0;tries<20;tries++){const next=directory()+'/stage-'+uid();if(!exists(f,next)){mkdir(f,next);stage=next;break;}}if(!stage)throw Error('临时目录未能创建，请重试。');const staged:string[]=[],result:ReadingRestoreResult={items:[],complete:false,total:r.m.items.length};
 try{let position=r.start;const valid:Array<Awaited<ReturnType<typeof verifyReadOnlyJournal>>>=[];
  for(let i=0;i<r.m.items.length;i++){running(work);const e=r.m.items[i],target=stage+'/copy-'+i+'.birdjournal';staged.push(target);f.writeFileSync(target,new ArrayBuffer(0));let hash=2166136261;work.progress?.('完整校验 '+(i+1)+' / '+r.m.items.length);
   for(let offset=0;offset<e.bytes;offset+=CHUNK){running(work);const b=exact(f,path,position,Math.min(CHUNK,e.bytes-offset));position+=b.byteLength;hash=checksum(new Uint8Array(b),hash);f.appendFileSync(target,b);await pause();}
   if(hash!==new DataView(exact(f,path,position,4)).getUint32(0,true))throw Error('一本手帐的备份校验失败；尚未加入任何收录。');position+=4;const info=await verifyReadOnlyJournal(target,work);if(info.title!==e.title||info.author!==e.author||info.pages!==e.pages||e.progress&&(!info.pageIds.includes(e.progress.page)||e.progress.bookmarks.some(id=>!info.pageIds.includes(id))))throw Error('阅读目录与整本书页不符；尚未加入任何收录。');valid.push(info);
  }
  running(work);if(size(f,path)!==r.total)throw Error('阅读备份在校验期间发生变化，请重新选择。');
  for(let i=0;i<r.m.items.length;i++){running(work);work.progress?.('正在合并收录 '+(i+1)+' / '+r.m.items.length);const e=r.m.items[i],received=await importReadOnlyJournal(staged[i],{current:work.current},e.archived),row:ReadingRestoreRow={id:received.id,title:valid[i].title,archived:e.archived,reused:!!('duplicate' in received&&received.duplicate),progress:'none'};result.items.push(row);
   if(e.progress){const old=readReadingProgress(received.id);if(!old.writable)row.progress='unavailable';else try{const ids=valid[i].pageIds,marks=Array.from(new Set((old.value?.bookmarks||[]).concat(e.progress.bookmarks))).filter(id=>ids.includes(id)),page=old.value&&ids.includes(old.value.page)?old.value.page:e.progress.page;if(old.value&&old.value.page===page&&JSON.stringify(old.value.bookmarks)===JSON.stringify(marks))row.progress='kept';else{saveReadingProgress(received.id,page,marks);row.progress=old.value?'merged':'restored';}}catch{row.progress='unavailable';}}
   work.completed?.({...result,items:result.items.map(x=>({...x}))});
  }
  result.complete=true;return result;
 }catch(error){throw new ReadingRestoreError(error instanceof Error?error.message:'阅读恢复未完成，现有原件仍保留。',{...result,items:result.items.map(x=>({...x}))});}finally{for(const file of staged)remove(f,file);try{f.rmdirSync(stage);}catch{}}
}
