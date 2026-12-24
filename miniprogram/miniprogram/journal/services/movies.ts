import {userRoot} from '../../services/local-space';
import {api,sessionRevision} from '../../services/community';
import {businessOrigin} from '../../services/vision-network';
import {checksum} from '../../services/protected-local-data';
import {uid} from '../../services/journal-model';
import {journalExportName,journalExportStamp} from './journal-export-name';
import {retainJournalOutput,discardJournalOutput,withJournalQuotaRecovery} from '../../services/journal-output-storage';
import {BookWork} from './online-books';
export const MOVIES='/api/v1/journal/movies',MOVIE_CHUNK=256*1024,MOVIE_MAX=32*1024*1024;
export type MovieJob={version:1;id:string;source:string;title:string;inputReference:string;inputBook:string;state:'preparing'|'queued'|'running'|'ready'|'failed'|'cancelled';progress:number;created:string;errorCode:string;message:string;retryable:boolean;bytes:number;checksum:number;sha256:string;duration:number;width:number;height:number;chunkBytes:number;chunks:number};
const validId=(id:string)=>/^movie_[0-9a-f]{32}$/.test(id);
const uint=(n:unknown,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
export function checkedMovie(value:any):MovieJob{
 if(value?.version!==1||!validId(value.id)||typeof value.source!=='string'||!value.source||value.source.length>200||typeof value.title!=='string'||value.title.length>120||value.inputReference!=='movie-input-'+value.id.slice(6)||typeof value.inputBook!=='string'||value.inputBook&&!/^book_[0-9a-f]{32}$/.test(value.inputBook)||!['preparing','queued','running','ready','failed','cancelled'].includes(value.state)||!uint(value.progress,100)||!Number.isFinite(Date.parse(value.created))||typeof value.errorCode!=='string'||typeof value.message!=='string'||value.message.length>500||typeof value.retryable!=='boolean'||!uint(value.bytes,MOVIE_MAX)||!uint(value.checksum,0xffffffff)||typeof value.sha256!=='string'||value.chunkBytes!==MOVIE_CHUNK||value.chunks!==Math.ceil(value.bytes/MOVIE_CHUNK))throw Error('视频制作状态读取失败，请刷新。');
 if(value.state==='ready'&&(!value.bytes||!/^[a-f0-9]{64}$/.test(value.sha256)||typeof value.duration!=='number'||!Number.isFinite(value.duration)||value.duration<5||value.duration>120||!uint(value.width,720)||!uint(value.height,720)||value.width<2||value.height<2||value.width%2||value.height%2))throw Error('视频成品信息未通过检查，请刷新。');
 return value;
}
export async function movieCapabilities(){const c=await api(MOVIES+'/capabilities');if(c?.version!==1||typeof c.enabled!=='boolean'||!/^bird_[a-f0-9]{32}$/.test(c.owner)||c.maxPages!==8||c.maxSeconds!==120||c.maxBytes!==MOVIE_MAX||c.maxSide!==720||c.fps!==24||c.retentionHours!==24||c.chunkBytes!==MOVIE_CHUNK||c.playbackFileVersion!==3)throw Error('当前服务尚未提供兼容的视频导出。');return {enabled:c.enabled as boolean,owner:c.owner as string,origin:businessOrigin()};}
export async function movieJobs(){const value=await api(MOVIES);if(!Array.isArray(value?.items)||value.items.length>12)throw Error('最近视频记录读取失败。');return value.items.map(checkedMovie) as MovieJob[];}
export async function movieStatus(id:string){if(!validId(id))throw Error('制作标识无效。');return checkedMovie(await api(MOVIES+'/'+id));}
export async function reserveMovie(source:string,title:string,reference='movie-'+uid()){return checkedMovie(await api(MOVIES,'POST',{source,title:title.slice(0,120)||'观鸟手帐',reference,consent:true,minPageSeconds:5}));}
export async function attachMovie(job:MovieJob){if(!validId(job.id)||!/^book_[0-9a-f]{32}$/.test(job.inputBook))throw Error('完整素材尚未就绪，请刷新记录。');return checkedMovie(await api(MOVIES+'/'+job.id+'/input','PUT',{inputBook:job.inputBook,consent:true}));}
export async function cancelMovie(id:string){if(!validId(id))throw Error('制作标识无效。');const r=await api(MOVIES+'/'+id,'DELETE');if(r?.cancelled!==true)throw Error('取消尚未确认，请刷新记录。');}
/** The result is an owned derived output, pinned until the preview or native save finishes. */
export async function downloadMovie(job:MovieJob,work:BookWork){
 job=checkedMovie(job);if(job.state!=='ready')throw Error('视频尚未制作完成。');
 const revision=sessionRevision(),origin=businessOrigin(),active=()=>{if(!work.current()||sessionRevision()!==revision||businessOrigin()!==origin)throw Error('视频读取已暂停，请重新打开。');};
 const fs=wx.getFileSystemManager(),folder=userRoot()+'/journal-exports';try{fs.mkdirSync(folder,true);}catch{}
 const path=retainJournalOutput(folder+'/'+journalExportName(job.title,journalExportStamp()).replace(/\.pdf$/, '-'+uid()+'.mp4'));let keep=false;
 try{active();await withJournalQuotaRecovery(async()=>fs.writeFileSync(path,new ArrayBuffer(0)),[path]);let bytes=0,hash=2166136261;
  for(let position=0;position<job.chunks;position++){
   active();const part=await api(MOVIES+'/'+job.id+'/chunks/'+position);active();
   if(part?.id!==job.id||part.position!==position||typeof part.data!=='string'||part.data.length>349528||!uint(part.checksum,0xffffffff))throw Error('视频片段信息无效，请重新读取。');
   const data=wx.base64ToArrayBuffer(part.data),expected=Math.min(MOVIE_CHUNK,job.bytes-bytes);
   if(data.byteLength!==expected||checksum(new Uint8Array(data))!==part.checksum)throw Error('视频片段校验失败，请重试。');
   await withJournalQuotaRecovery(async()=>{const current=fs.statSync(path) as WechatMiniprogram.Stats;if(current.size!==bytes){if(current.size<bytes||typeof fs.truncateSync!=='function')throw Error('视频写入中断，请重试。');fs.truncateSync({filePath:path,length:bytes});}fs.appendFileSync(path,data);},[path]);if((fs.statSync(path) as WechatMiniprogram.Stats).size!==bytes+data.byteLength)throw Error('视频保存校验失败，请重试。');hash=checksum(new Uint8Array(data),hash);bytes+=data.byteLength;work.progress?.(Math.round(bytes/job.bytes*100),'正在读取成品 '+(position+1)+' / '+job.chunks+' 段');await new Promise<void>(r=>setTimeout(r,0));
  }
  if(bytes!==job.bytes||hash!==job.checksum)throw Error('视频完整性检查失败，请重试。');let diskHash=2166136261;for(let at=0;at<bytes;at+=MOVIE_CHUNK){active();const count=Math.min(MOVIE_CHUNK,bytes-at),part=fs.readFileSync(path,undefined,at,count);if(!(part instanceof ArrayBuffer)||part.byteLength!==count)throw Error('视频保存内容不完整，请重试。');diskHash=checksum(new Uint8Array(part),diskHash);if(at+count<bytes)await new Promise<void>(r=>setTimeout(r,0));}if(diskHash!==job.checksum)throw Error('视频保存校验失败，请重试。');const fresh=await movieStatus(job.id);active();if(fresh.state!=='ready'||fresh.sha256!==job.sha256||fresh.bytes!==job.bytes)throw Error('视频记录已变化，请重新读取。');keep=true;return path;
 }finally{if(!keep)discardJournalOutput(path);}
}
