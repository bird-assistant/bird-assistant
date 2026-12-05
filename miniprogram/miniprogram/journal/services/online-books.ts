import {api,sessionRevision} from '../../services/community';
import {protectedDirectory,checksum} from '../../services/protected-local-data';
import {journalPages} from '../../services/journal-book';
import {JournalDocument,uid} from '../../services/journal-model';
import {exportReadOnlyJournal} from './read-only-file';
export const ONLINE_BOOK_ROOT='/api/v1/community/books',ONLINE_CHUNK=256*1024,ONLINE_MAX_BYTES=33*1024*1024+4096;
export type OnlineBook={public?:boolean;publication?:import('./public-books').Publication;id:string;title:string;state:'staging'|'checking'|'ready';bytes:number;checksum:number;allowExport:boolean;owned:boolean;reader:string;ownerName:string;created:string;pages:number;clips:number;chunkBytes:number;chunks:number;nextChunk:number;collected:boolean;available:boolean;sha256?:string};
export type BookRow=OnlineBook|{id:string;title:string;available:false;collected:true;collectedAt?:string};
export type BookWork={current:()=>boolean;progress?:(value:number,message:string)=>void};
const idValid=(id:string)=>/^book_[0-9a-f]{32}$/.test(id);
const uint=(n:unknown,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
export function checkedOnlineBook(value:any):OnlineBook{
 if(!value||!idValid(value.id)||!['ready','staging','checking'].includes(value.state)||typeof value.title!=='string'||value.title.length>1000||!uint(value.bytes,ONLINE_MAX_BYTES)||value.bytes<16||!uint(value.checksum,0xffffffff)||typeof value.allowExport!=='boolean'||typeof value.owned!=='boolean'||!/^bird_[0-9a-f]{32}$/.test(value.reader)||typeof value.ownerName!=='string'||value.ownerName.length>100||!Number.isFinite(Date.parse(value.created))||!uint(value.pages,32)||!uint(value.clips,12)||value.chunkBytes!==ONLINE_CHUNK||value.chunks!==Math.ceil(value.bytes/ONLINE_CHUNK)||!uint(value.nextChunk,value.chunks)||typeof value.collected!=='boolean'||value.available!==(value.state==='ready'))throw Error('整本共享信息暂不可读，请刷新后重试。');
 if(value.state==='ready'&&(!value.pages||!/^[a-f0-9]{64}$/.test(value.sha256||'')))throw Error('整本目录尚未就绪。');
 if(value.public!==undefined&&typeof value.public!=='boolean')throw Error('公开整本状态无效。');
 return value as OnlineBook;
}
export async function requireOnlineBooks(){let value:any;try{value=await api(ONLINE_BOOK_ROOT+'/capabilities');}catch(error){if((error as {statusCode?:number}).statusCode!==404)throw error;throw Error('当前服务尚未提供在线整本共享；仍可使用「整本文件」发送与收录。');}if(value?.version!==1||value.privateBooks!==true||value.messageGrants!==true||value.chunkBytes!==ONLINE_CHUNK)throw Error('当前服务尚未提供兼容的在线整本共享；仍可使用「整本文件」。');return value;}
export async function onlineBook(id:string){if(!idValid(id))throw Error('共享手帐标识无效。');return checkedOnlineBook(await api(ONLINE_BOOK_ROOT+'/'+id));}
export async function onlineBookList(kind:'owned'|'collected',offset=0){const result=await api(ONLINE_BOOK_ROOT+'/'+kind+'?offset='+offset);if(!Array.isArray(result?.items)||result.items.length>20||typeof result.more!=='boolean')throw Error('整本列表暂不可读。');const items:BookRow[]=result.items.map((value:any)=>{if(kind==='collected'&&value?.available===false){if(!idValid(value.id)||value.collected!==true)throw Error('收录条目无效。');return {id:value.id,title:'共享手帐已不可访问',available:false,collected:true};}return checkedOnlineBook(value);});return {items,more:result.more};}
export async function collectOnlineBook(id:string,collected:boolean){if(!idValid(id))throw Error('共享手帐标识无效。');const result=await api(ONLINE_BOOK_ROOT+'/'+id+'/collection',collected?'PUT':'DELETE');if(result?.collected!==collected)throw Error('收录状态尚未确认，请刷新。');}
export async function withdrawOnlineBook(id:string){if(!idValid(id))throw Error('共享手帐标识无效。');const result=await api(ONLINE_BOOK_ROOT+'/'+id,'DELETE');if(result?.withdrawn!==true)throw Error('停止共享的结果尚未确认，请刷新。');}
function active(work:BookWork,revision:number){if(!work.current()||sessionRevision()!==revision)throw Error('整本传输已暂停，原稿仍保留。');}
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
function exact(path:string,offset:number,bytes:number){const data=wx.getFileSystemManager().readFileSync(path,undefined,offset,bytes);if(!(data instanceof ArrayBuffer)||data.byteLength!==bytes)throw Error('整本文件读取不完整，原稿仍保留。');return data;}
function remove(path:string){try{wx.getFileSystemManager().unlinkSync(path);}catch{}}
export async function publishOnlineBook(document:JournalDocument,allowExport:boolean,work:BookWork,reference='book-'+uid()){
 const revision=sessionRevision();let output='',book='',complete=false;
 try{active(work,revision);if(journalPages(document).some(p=>p.elements.length>300))throw Error('在线整本每页最多 300 个元素，请分册或使用整本文件；原稿仍保留。');await requireOnlineBooks();active(work,revision);work.progress?.(0,'正在生成本次共享的完整版本…');const exported=await exportReadOnlyJournal(document,'羽迹鸟友',{current:()=>work.current()&&revision===sessionRevision()});output=exported.path;active(work,revision);const info=wx.getFileSystemManager().statSync(output) as WechatMiniprogram.Stats;if(!info.isFile()||!uint(info.size,ONLINE_MAX_BYTES)||info.size<16)throw Error('完整文件超出在线共享范围，请分册或发送整本文件。');let hash=2166136261;
  for(let start=0;start<info.size;start+=ONLINE_CHUNK){active(work,revision);hash=checksum(new Uint8Array(exact(output,start,Math.min(ONLINE_CHUNK,info.size-start))),hash);await tick();}
  const meta=checkedOnlineBook(await api(ONLINE_BOOK_ROOT,'POST',{reference,bytes:info.size,checksum:hash,allowExport}));book=meta.id;active(work,revision);
  if(meta.state!=='ready')for(let i=meta.nextChunk;i<meta.chunks;i++){active(work,revision);const data=exact(output,i*ONLINE_CHUNK,Math.min(ONLINE_CHUNK,info.size-i*ONLINE_CHUNK));await api(ONLINE_BOOK_ROOT+'/'+book+'/chunks/'+i,'PUT',{data:wx.arrayBufferToBase64(data),checksum:checksum(new Uint8Array(data))});active(work,revision);work.progress?.(Math.round((i+1)/meta.chunks*90),'正在上传 '+(i+1)+' / '+meta.chunks+' 段');await tick();}
  work.progress?.(95,'正在校验整本文件…');const ready=checkedOnlineBook(await api(ONLINE_BOOK_ROOT+'/'+book+'/complete','POST'));active(work,revision);if(ready.state!=='ready')throw Error('整本共享尚未完成。');complete=true;work.progress?.(100,'在线版本已就绪，选择鸟友后才会授予访问。');return ready;
 }finally{if(output)remove(output);if(book&&!complete&&revision===sessionRevision())try{await withdrawOnlineBook(book);}catch{/* An unsent staging upload expires on the server. */}}
}
const activeFiles=new Set<string>();
export async function downloadOnlineBook(id:string,work:BookWork){const revision=sessionRevision();active(work,revision);let meta=await onlineBook(id);active(work,revision);const fs=wx.getFileSystemManager(),dir=protectedDirectory()+'/online-books',path=dir+'/fetch-'+uid()+'.birdjournal';try{fs.mkdirSync(dir,true);}catch{}let keep=false;
 try{fs.writeFileSync(path,new ArrayBuffer(0));let hashed=2166136261,bytes=0;for(let index=0;index<meta.chunks;index++){active(work,revision);const part=await api(ONLINE_BOOK_ROOT+'/'+id+'/chunks/'+index);active(work,revision);const expected=Math.min(ONLINE_CHUNK,meta.bytes-bytes);if(part?.position!==index||part.bytes!==expected||typeof part.data!=='string'||part.data.length>349528||!uint(part.checksum,0xffffffff))throw Error('整本片段信息异常，未打开内容。');const data=wx.base64ToArrayBuffer(part.data);if(data.byteLength!==expected||checksum(new Uint8Array(data))!==part.checksum)throw Error('整本片段校验失败，请重试。');hashed=checksum(new Uint8Array(data),hashed);fs.appendFileSync(path,data);bytes+=data.byteLength;work.progress?.(Math.round(bytes/meta.bytes*100),'正在读取 '+(index+1)+' / '+meta.chunks+' 段');await tick();}
  if(bytes!==meta.bytes||hashed!==meta.checksum)throw Error('整本文件校验失败，未打开内容。');const verified=await onlineBook(id);active(work,revision);if(verified.sha256!==meta.sha256||verified.bytes!==meta.bytes)throw Error('共享版本已变化，请重新打开。');meta=verified;keep=true;activeFiles.add(path);return {path,meta,release(){activeFiles.delete(path);remove(path);}};
 }finally{if(!keep)remove(path);}
}
/** Only abandoned files in this feature's own temporary directory are considered. */
export function pruneOnlineBookFiles(){const fs=wx.getFileSystemManager(),dir=protectedDirectory()+'/online-books';let names:string[];try{names=fs.readdirSync(dir);}catch{return;}for(const name of names.slice(0,200)){const path=dir+'/'+name;if(activeFiles.has(path)||!/^fetch-[a-z0-9-]+\.birdjournal$/.test(name))continue;try{const info=fs.statSync(path) as WechatMiniprogram.Stats;if(info.isFile()&&Date.now()/1000-info.lastModifiedTime>7200)fs.unlinkSync(path);}catch{}}}
