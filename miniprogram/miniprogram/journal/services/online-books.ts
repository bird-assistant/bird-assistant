import {api,sessionRevision} from '../../services/community';
import {protectedDirectory,checksum} from '../../services/protected-local-data';
import {journalPages} from '../../services/journal-book';
import {JournalDocument,uid} from '../../services/journal-model';
import {exportReadOnlyJournal} from './read-only-file';
export const ONLINE_BOOK_ROOT='/api/v1/community/books',ONLINE_CHUNK=256*1024,ONLINE_MAX_BYTES=33*1024*1024+4096;
export type OnlineBook={binaryWindow?:number;public?:boolean;publication?:import('./public-books').Publication;id:string;title:string;state:'staging'|'checking'|'ready';bytes:number;checksum:number;allowExport:boolean;owned:boolean;reader:string;ownerName:string;created:string;pages:number;clips:number;chunkBytes:number;chunks:number;nextChunk:number;collected:boolean;available:boolean;sha256?:string};
export type BookRow=OnlineBook|{id:string;title:string;available:false;collected:true;collectedAt?:string};
export type BookWork={current:()=>boolean;progress?:(value:number,message:string)=>void};
const idValid=(id:string)=>/^book_[0-9a-f]{32}$/.test(id);
const uint=(n:unknown,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
export function checkedOnlineBook(value:any):OnlineBook{
 if(!value||!idValid(value.id)||!['ready','staging','checking'].includes(value.state)||typeof value.title!=='string'||value.title.length>1000||!uint(value.bytes,ONLINE_MAX_BYTES)||value.bytes<16||!uint(value.checksum,0xffffffff)||typeof value.allowExport!=='boolean'||typeof value.owned!=='boolean'||!/^bird_[0-9a-f]{32}$/.test(value.reader)||typeof value.ownerName!=='string'||value.ownerName.length>100||!Number.isFinite(Date.parse(value.created))||!uint(value.pages,32)||!uint(value.clips,12)||value.chunkBytes!==ONLINE_CHUNK||value.chunks!==Math.ceil(value.bytes/ONLINE_CHUNK)||!uint(value.nextChunk,value.chunks)||typeof value.collected!=='boolean'||value.available!==(value.state==='ready'))throw Error('共享信息读取失败，请刷新重试。');
 if(value.state==='ready'&&(!value.pages||!/^[a-f0-9]{64}$/.test(value.sha256||'')))throw Error('整本目录尚未就绪。');
 if(value.public!==undefined&&typeof value.public!=='boolean')throw Error('公开整本状态无效。');
 return value as OnlineBook;
}
export async function requireOnlineBooks(){let value:any;try{value=await api(ONLINE_BOOK_ROOT+'/capabilities');}catch(error){if((error as {statusCode?:number}).statusCode!==404)throw error;throw Error('在线整本共享暂不可用，请使用「整本文件」发送。');}if(value?.version!==1||value.privateBooks!==true||value.messageGrants!==true||value.chunkBytes!==ONLINE_CHUNK)throw Error('在线整本共享暂不可用，请使用「整本文件」。');return value;}
export async function onlineBook(id:string){if(!idValid(id))throw Error('共享手帐标识无效。');return checkedOnlineBook(await api(ONLINE_BOOK_ROOT+'/'+id));}
export async function onlineBookList(kind:'owned'|'collected',offset=0){const result=await api(ONLINE_BOOK_ROOT+'/'+kind+'?offset='+offset);if(!Array.isArray(result?.items)||result.items.length>20||typeof result.more!=='boolean')throw Error('整本列表读取失败。');const items:BookRow[]=result.items.map((value:any)=>{if(kind==='collected'&&value?.available===false){if(!idValid(value.id)||value.collected!==true)throw Error('收录条目无效。');return {id:value.id,title:'共享手帐已不可访问',available:false,collected:true};}return checkedOnlineBook(value);});return {items,more:result.more};}
export async function collectOnlineBook(id:string,collected:boolean){if(!idValid(id))throw Error('共享手帐标识无效。');const result=await api(ONLINE_BOOK_ROOT+'/'+id+'/collection',collected?'PUT':'DELETE');if(result?.collected!==collected)throw Error('收录状态尚未确认，请刷新。');}
export async function withdrawOnlineBook(id:string){if(!idValid(id))throw Error('共享手帐标识无效。');const result=await api(ONLINE_BOOK_ROOT+'/'+id,'DELETE');if(result?.withdrawn!==true)throw Error('停止共享的结果尚未确认，请刷新。');}
function active(work:BookWork,revision:number){if(!work.current()||sessionRevision()!==revision)throw Error('整本传输已暂停。');}
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
function exact(path:string,offset:number,bytes:number){const data=wx.getFileSystemManager().readFileSync(path,undefined,offset,bytes);if(!(data instanceof ArrayBuffer)||data.byteLength!==bytes)throw Error('整本文件读取失败。');return data;}
function remove(path:string){try{wx.getFileSystemManager().unlinkSync(path);}catch{}}
export async function publishOnlineBook(document:JournalDocument,allowExport:boolean,work:BookWork,reference='book-'+uid(),movieInput=false){
 const revision=sessionRevision();let output='',book='',complete=false;
 try{active(work,revision);if(journalPages(document).some(p=>p.elements.length>300))throw Error('在线整本每页最多 300 个元素，请分册或使用整本文件。');const capabilities=await requireOnlineBooks();if(movieInput&&capabilities.movieInputs!==true)throw Error('当前服务尚不支持视频临时素材。');if(document.playback&&capabilities.playbackFileVersion!==3)throw Error('在线共享暂不支持整本配乐，可先发送整本文件。');active(work,revision);work.progress?.(0,'正在生成本次共享的完整版本…');const exported=await exportReadOnlyJournal(document,'羽迹鸟友',{current:()=>work.current()&&revision===sessionRevision()});output=exported.path;active(work,revision);const info=wx.getFileSystemManager().statSync(output) as WechatMiniprogram.Stats;if(!info.isFile()||!uint(info.size,ONLINE_MAX_BYTES)||info.size<16)throw Error('完整文件超出在线共享范围，请分册或发送整本文件。');let hash=2166136261;
  for(let start=0;start<info.size;start+=ONLINE_CHUNK){active(work,revision);hash=checksum(new Uint8Array(exact(output,start,Math.min(ONLINE_CHUNK,info.size-start))),hash);await tick();}
  const meta=checkedOnlineBook(await api(ONLINE_BOOK_ROOT,'POST',{reference,bytes:info.size,checksum:hash,allowExport,...(movieInput?{movieInput:true}:{})}));book=meta.id;active(work,revision);
  if(meta.state!=='ready')for(let i=meta.nextChunk;i<meta.chunks;i++){active(work,revision);const data=exact(output,i*ONLINE_CHUNK,Math.min(ONLINE_CHUNK,info.size-i*ONLINE_CHUNK));await api(ONLINE_BOOK_ROOT+'/'+book+'/chunks/'+i,'PUT',{data:wx.arrayBufferToBase64(data),checksum:checksum(new Uint8Array(data))});active(work,revision);work.progress?.(Math.round((i+1)/meta.chunks*90),'正在上传 '+(i+1)+' / '+meta.chunks+' 段');await tick();}
  work.progress?.(95,'正在校验整本文件…');const ready=checkedOnlineBook(await api(ONLINE_BOOK_ROOT+'/'+book+'/complete','POST'));active(work,revision);if(ready.state!=='ready')throw Error('整本共享尚未完成。');complete=true;work.progress?.(100,'在线版本已就绪，选择鸟友后才会授予访问。');return ready;
 }finally{if(output)remove(output);if(book&&!complete&&revision===sessionRevision())try{await withdrawOnlineBook(book);}catch{/* An unsent staging upload expires on the server. */}}
}
const activeFiles=new Set<string>();
export async function downloadOnlineBook(id:string,work:BookWork,metadata?:OnlineBook){const revision=sessionRevision();active(work,revision);let meta=metadata?checkedOnlineBook(metadata):await onlineBook(id);active(work,revision);if(meta.id!==id||!meta.available)throw Error('共享版本已变化，请重新打开。');const fs=wx.getFileSystemManager(),dir=protectedDirectory()+'/online-books',path=dir+'/fetch-'+uid()+'.birdjournal';try{fs.mkdirSync(dir,true);}catch{}let keep=false;
 try{fs.writeFileSync(path,new ArrayBuffer(0));let hashed=2166136261,bytes=0;
  // Keep a bounded window. Replies can arrive out of order, but decoding, hashing,
  // appending and progress always follow file order. Settle abandoned reads too.
  // An older server advertises no binary window and keeps the JSON path.
  const binary=meta.binaryWindow===4,step=binary?4:1;
  const read=(index:number)=>api(ONLINE_BOOK_ROOT+'/'+id+(binary?'/windows/':'/chunks/')+index,'GET',undefined,{binaryBook:binary})
    .then(part=>({part}),error=>({error}));
  const queue:ReturnType<typeof read>[]=[];
  let next=0;
  for(let index=0;index<meta.chunks;index+=step){
    active(work,revision);
    while(next<meta.chunks&&queue.length<(binary?2:3)){queue.push(read(next));next+=step;}
    const result=await queue.shift()!;active(work,revision);
    if('error' in result)throw result.error;
    // Refill as soon as the head resolves so network time overlaps local
    // verification and appends. The same bound applies to queued requests.
    if(next<meta.chunks){queue.push(read(next));next+=step;}
    const part=result.part,stop=Math.min(index+step,meta.chunks);
    const view=binary&&part instanceof ArrayBuffer?new DataView(part):null;
    const windowStart=bytes,decoded=binary?new Uint8Array(Math.min(meta.bytes-bytes,(stop-index)*ONLINE_CHUNK)):null;
    let offset=0;
    for(let i=index;i<stop;i++){
      const expected=Math.min(ONLINE_CHUNK,meta.bytes-bytes);
      let data:ArrayBuffer,digest:number;
      if(binary){
        if(!view||offset+12+expected>view.byteLength||view.getUint32(offset,true)!==i||view.getUint32(offset+4,true)!==expected)
          throw Error('整本片段信息异常，未打开内容。');
        digest=view.getUint32(offset+8,true);offset+=12;
        data=part.slice(offset,offset+expected);offset+=expected;
      }else{
        if(part?.position!==i||part.bytes!==expected||typeof part.data!=='string'||part.data.length>349528||!uint(part.checksum,0xffffffff))
          throw Error('整本片段信息异常，未打开内容。');
        data=wx.base64ToArrayBuffer(part.data);digest=part.checksum;
      }
      const chunk=new Uint8Array(data);
      if(data.byteLength!==expected||checksum(chunk)!==digest)throw Error('整本片段校验失败，请重试。');
      hashed=checksum(chunk,hashed);
      if(!binary)fs.appendFileSync(path,data);
      else decoded!.set(chunk,bytes-windowStart);
      bytes+=data.byteLength;
    }
    if(view&&offset!==view.byteLength)throw Error('整本片段信息异常，未打开内容。');
    if(decoded)fs.appendFileSync(path,decoded.buffer);
    work.progress?.(Math.round(bytes/meta.bytes*100),'正在读取 '+stop+' / '+meta.chunks+' 段 · '+(bytes/1048576).toFixed(1)+' MB');
    await tick();
  }
  active(work,revision);if(bytes!==meta.bytes||hashed!==meta.checksum)throw Error('整本文件校验失败。');const verified=await onlineBook(id);active(work,revision);if(verified.id!==id||verified.reader!==meta.reader||!verified.available||verified.sha256!==meta.sha256||verified.bytes!==meta.bytes)throw Error('共享版本已变化，请重新打开。');meta=verified;keep=true;activeFiles.add(path);return {path,meta,release(){if(activeFiles.delete(path))remove(path);}};
 }finally{if(!keep)remove(path);}
}
/** Only abandoned files in this feature's own temporary directory are considered. */
export function pruneOnlineBookFiles(){const fs=wx.getFileSystemManager(),dir=protectedDirectory()+'/online-books';let names:string[];try{names=fs.readdirSync(dir);}catch{return;}for(const name of names.slice(0,200)){const path=dir+'/'+name;if(activeFiles.has(path)||!/^fetch-[a-z0-9-]+\.birdjournal$/.test(name))continue;try{const info=fs.statSync(path) as WechatMiniprogram.Stats;if(info.isFile()&&Date.now()/1000-info.lastModifiedTime>7200)fs.unlinkSync(path);}catch{}}}
