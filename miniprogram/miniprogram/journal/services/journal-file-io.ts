import {binaryBytes} from './binary-file';
import {checksum,protectedDirectory} from '../../services/protected-local-data';
import {retainJournalOutput,releaseJournalOutput,isJournalOutputActive} from '../../services/journal-output-storage';
import {nativeDeadline} from '../../services/native-deadline';
import {uid,JournalDocument,journalMedia} from '../../services/journal-model';

export type FileWork={current:()=>boolean;progress?:(text:string)=>void;native?:()=>void};
export const fileRoot=()=>protectedDirectory();
export const fileSystem=()=>wx.getFileSystemManager();
export const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
export function fileCurrent(work:FileWork){if(!work.current())throw Error('文件操作已暂停，原件仍保留。');}
const missing=(e:unknown)=>/ENOENT|no such file|not exist/i.test(String((e as {errMsg?:string})?.errMsg||(e as Error)?.message||e));
export function fileStat(path:string):WechatMiniprogram.Stats|null{
 try{return fileSystem().statSync(path) as WechatMiniprogram.Stats;}catch(error){if(missing(error))return null;throw Error('文件状态暂不可读，未改动文件。');}
}
export function fileNames(path:string){try{return fileSystem().readdirSync(path);}catch(error){if(missing(error))return[];throw Error('文件目录暂不可读，原件继续保留。');}}
export function fileDirectory(path:string){try{fileSystem().mkdirSync(path,true);}catch{const s=fileStat(path);if(!s||!s.isDirectory())throw Error('文件目录暂不可写。');}}
export function removeCreated(path:string){try{fileSystem().unlinkSync(path);}catch{}}
export function pinJournalFile(path:string){retainJournalOutput(path);let held=true;return()=>{if(held){held=false;releaseJournalOutput(path);}};}
export const journalFileInUse=(path:string)=>isJournalOutputActive(path);
const documents=new Map<string,number>();
export function pinJournalDocument(document:JournalDocument){
 const paths=Array.from(new Set(journalMedia(document).map(e=>e.src).filter(Boolean))),releases=paths.map(pinJournalFile),id=document.id;documents.set(id,(documents.get(id)||0)+1);let held=true;
 return()=>{if(!held)return;held=false;for(const release of releases)release();const n=(documents.get(id)||1)-1;if(n)documents.set(id,n);else documents.delete(id);};
}
export const journalDocumentInUse=(id:string)=>documents.has(id);
/** The last block does not yield: callers can bind confirmation to these exact bytes. */
export async function journalFileHash(path:string,bytes:number,work:FileWork){
 const stat=fileStat(path);if(!stat?.isFile()||stat.size!==bytes||!Number.isSafeInteger(bytes)||bytes<1||bytes>128*1048576)throw Error('文件大小或位置已变化，原件继续保留。');
 let hash=2166136261;
 for(let at=0;at<bytes;at+=256*1024){fileCurrent(work);const count=Math.min(256*1024,bytes-at),data=journalFileBytes(path,at,count);hash=checksum(data,hash);if(at+count<bytes)await tick();}
 fileCurrent(work);const after=fileStat(path);if(!after?.isFile()||after.size!==bytes)throw Error('文件在读取时发生变化。');return hash;
}
const liveCopies=new Set<string>();
export type CopyCheckpoint={version:1;source:string;path:string;bytes:number;checksum:number;created:string;key:string};
const copyHash=(raw:string)=>{let h=2166136261;for(let i=0;i<raw.length;i++)h=Math.imul(h^raw.charCodeAt(i),16777619)>>>0;return h;};
export function pendingJournalCopies(){
 const results:Array<{checkpoint:CopyCheckpoint;marker:string;raw:string;live:boolean}>=[];
 for(const folder of ['journal-images','journal-clips']){
  const names=fileNames(fileRoot()+'/'+folder).filter(n=>n.endsWith('.copying'));if(names.length>40)throw Error('未完成复制记录过多，原件仍保留。');
  for(const name of names){const marker=fileRoot()+'/'+folder+'/'+name,stat=fileStat(marker);if(!stat?.isFile()||stat.size>4096)throw Error('复制保留记录暂不可读。');const raw=fileSystem().readFileSync(marker,'utf8');if(typeof raw!=='string')throw Error('复制保留记录暂不可读。');const v=JSON.parse(raw),c=v.value;
   if(v.checksum!==copyHash(JSON.stringify(c))||c?.version!==1||typeof c.source!=='string'||c.path!==marker.slice(0,-8)||!/^bird-assistant\.journal\.copy\.v1\.[a-z0-9-]+$/.test(c.key)||!Number.isSafeInteger(c.bytes)||c.bytes<1||c.bytes>24*1048576||!Number.isInteger(c.checksum)||c.checksum<0||c.checksum>0xffffffff||!Number.isFinite(Date.parse(c.created)))throw Error('复制保留记录校验失败。');
   results.push({checkpoint:c,marker,raw,live:liveCopies.has(c.path)});
  }
 }
 return results;
}
export function releaseCopyCheckpoint(record:ReturnType<typeof pendingJournalCopies>[number]){
 if(liveCopies.has(record.checkpoint.path))throw Error('本次复制仍在等待系统回调，请稍后重试。');
 if(fileSystem().readFileSync(record.marker,'utf8')!==record.raw)throw Error('复制保留记录已变化。');
 const value=wx.getStorageSync(record.checkpoint.key);if(value&&value!==record.raw)throw Error('复制保留镜像已变化。');
 fileSystem().unlinkSync(record.marker);if(value===record.raw){if(typeof wx.removeStorageSync==='function')wx.removeStorageSync(record.checkpoint.key);else wx.setStorageSync(record.checkpoint.key,'');}
}
/** Allocate a new destination and durable reservation; never overwrite an existing file. */
export async function copyJournalFile(source:string,folder:'journal-images'|'journal-clips',extension:string,work:FileWork){
 fileCurrent(work);if(!/^\.(jpg|png|webp|gif|bmp|heic|heif|mp4|mov|mp3|m4a|aac|wav|ogg)$/.test(extension))throw Error('素材格式暂不支持。');
 const bytes=fileStat(source)?.size;if(!bytes||bytes>24*1048576)throw Error('请选择 24 MiB 以内的完整素材。');
 const releaseSource=pinJournalFile(source);let releaseTarget=()=>{},path='',marker='',key='',raw='',started=false,callback=false,abandoned=false,complete=false;
 let released=false;const release=()=>{if(released)return;released=true;releaseSource();releaseTarget();if(path)liveCopies.delete(path);};
 const clean=()=>{if(path)removeCreated(path);if(marker)removeCreated(marker);if(key)try{if(wx.getStorageSync(key)===raw){if(typeof wx.removeStorageSync==='function')wx.removeStorageSync(key);else wx.setStorageSync(key,'');}}catch{}};
 try{
  const expected=await journalFileHash(source,bytes,work),dir=fileRoot()+'/'+folder;fileDirectory(dir);fileCurrent(work);
  for(let i=0;i<20;i++){const id=uid(),candidate=dir+'/'+id+extension,reservation=candidate+'.copying',storage='bird-assistant.journal.copy.v1.'+id;if(fileStat(candidate)||fileStat(reservation)||wx.getStorageSync(storage))continue;path=candidate;marker=reservation;key=storage;break;}
  if(!path)throw Error('素材编号暂冲突，已有文件未覆盖。');
  const value:CopyCheckpoint={version:1,source,path,bytes,checksum:expected,created:new Date().toISOString(),key};raw=JSON.stringify({value,checksum:copyHash(JSON.stringify(value))});
  fileSystem().writeFileSync(marker,raw,'utf8');wx.setStorageSync(key,raw);if(fileSystem().readFileSync(marker,'utf8')!==raw||wx.getStorageSync(key)!==raw)throw Error('复制保留记录未能完整写入。');
  releaseTarget=pinJournalFile(path);liveCopies.add(path);
  await nativeDeadline<void>((resolve,reject)=>{started=true;return fileSystem().copyFile({srcPath:source,destPath:path,
   success:()=>{callback=true;if(abandoned||!work.current()){clean();release();reject(Error('素材保存已暂停。'));}else resolve();},
   fail:error=>{callback=true;clean();release();reject(error);}
  });},15000,'素材复制尚未确认，原件仍保留。','journal-owned-copy');
  fileCurrent(work);const copied=await journalFileHash(path,bytes,work),current=await journalFileHash(source,bytes,work);
  if(copied!==expected||current!==expected)throw Error('素材复制的字节核验失败，已有原件未改动。');
  fileCurrent(work);removeCreated(marker);if(wx.getStorageSync(key)===raw){if(typeof wx.removeStorageSync==='function')wx.removeStorageSync(key);else wx.setStorageSync(key,'');}complete=true;return {path,bytes,checksum:expected};
 }finally{
  if(!complete){abandoned=true;if(callback||!started)clean();}
  if(complete||callback||!started)release();
  // An uncertain native copy keeps its source/target pins and durable intent until its callback.
 }
}
/** Only inspect the requested range. DevTools and native plugins can return foreign buffers or views. */
export function journalFileBytes(path:string,offset:number,count:number){
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(count)||count<1||count>256*1024)throw Error('文件读取范围无效。');
 const fs=fileSystem();
 let bytes:Uint8Array|null=null;
 try{bytes=binaryBytes(fs.readFileSync(path,undefined,offset,count));}catch{}
 if(!bytes&&typeof wx.base64ToArrayBuffer==='function'){
   const raw=fs.readFileSync(path,'base64',offset,count);
   if(typeof raw==='string'&&raw.length===Math.ceil(count/3)*4)bytes=binaryBytes(wx.base64ToArrayBuffer(raw));
 }
 if(!bytes||bytes.length!==count)throw Error('文件未完整读取。');
 return bytes;
}
