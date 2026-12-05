import {checksum,protectedDirectory} from '../../services/protected-local-data';
import {utf8Bytes} from '../../services/local-backup';
import {uid} from '../../services/journal-model';
import {audioContainer} from '../../services/media-import';
import {nativeDeadline} from '../../services/native-deadline';
import {ClipDraft,LocalClip,blankClipDraft,readClipDraft,saveClipDraft} from './post-clips';
const MAGIC='BIRDCP01',CHUNK=256*1024,MAX=16*1024*1024,META=32768;
type ClipText={kind:'audio'|'video';name:string;extension:string;bytes:number;duration:number;width:number;height:number};
export type ClipTransferInfo={kind:'bird-assistant-clip-draft';version:1;created:string;owner:string;title:string;body:string;anonymous:boolean;clip:ClipText};
type Work={current:()=>boolean;progress?:(message:string)=>void};
const folder=()=>protectedDirectory()+'/clip-transfers',sourceFolder=()=>protectedDirectory()+'/forum-clips';
const run=(work:Work)=>{if(!work.current())throw Error('操作已暂停，原草稿与原件未覆盖。');};
const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
const fs=()=>wx.getFileSystemManager();
const exists=(path:string)=>{try{fs().accessSync(path);return true;}catch{return false;}};
const remove=(path:string)=>{try{fs().unlinkSync(path);}catch{}};
function mkdir(path:string){try{fs().mkdirSync(path,true);}catch{if(!exists(path))throw Error('文件目录暂不可用，请保留原件后重试。');}}
function length(path:string){const s=fs().statSync(path) as WechatMiniprogram.Stats;if(!s.isFile()||!Number.isSafeInteger(s.size))throw Error('文件暂不可读。');return s.size;}
function exact(path:string,offset:number,size:number){const raw=fs().readFileSync(path,undefined,offset,size);if(!(raw instanceof ArrayBuffer)||raw.byteLength!==size)throw Error('备份文件不完整，原稿未覆盖。');return raw;}
const integer=(n:number)=>{const value=new ArrayBuffer(4);new DataView(value).setUint32(0,n,true);return value;};
const keys=(v:any,names:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===names.length&&Object.keys(v).every(k=>names.includes(k));
function valid(value:any):value is ClipTransferInfo{
 const c=value?.clip;return keys(value,['kind','version','created','owner','title','body','anonymous','clip'])&&value.kind==='bird-assistant-clip-draft'&&value.version===1&&typeof value.created==='string'&&Number.isFinite(Date.parse(value.created))&&/^bird_[a-f0-9]{32}$/.test(value.owner)&&typeof value.title==='string'&&value.title.length<=100&&typeof value.body==='string'&&value.body.length<=2000&&typeof value.anonymous==='boolean'&&keys(c,['kind','name','extension','bytes','duration','width','height'])&&['audio','video'].includes(c.kind)&&typeof c.name==='string'&&c.name.length<=100&&typeof c.extension==='string'&&(c.kind==='video'?c.extension==='mp4':['mp3','m4a','aac','wav','ogg'].includes(c.extension))&&Number.isSafeInteger(c.bytes)&&c.bytes>=16&&c.bytes<=MAX&&Number.isFinite(c.duration)&&c.duration>=(c.kind==='video'?.25:0)&&c.duration<=(c.kind==='video'?10.05:60.05)&&Number.isFinite(c.width)&&Number.isFinite(c.height)&&(c.kind==='video'?c.width>0&&c.height>0&&c.width*c.height<=3840*2160:c.width===0&&c.height===0);
}
function container(raw:ArrayBuffer,clip:ClipText){const header=new Uint8Array(raw);if(clip.kind==='video'){if(String.fromCharCode(...header.slice(4,8))!=='ftyp')throw Error('视频原件格式无效。');}else if(audioContainer(header)!==(clip.extension==='m4a'?'mp4':clip.extension))throw Error('声音原件格式与目录不符。');}
function inspect(path:string){
 const size=length(path);if(size<36||size>MAX+META+20||fs().readFileSync(path,'utf8',0,8)!==MAGIC)throw Error('请选择完整的 .birdclip 媒体草稿备份（原件最多 16 MiB）。');
 const bytes=new DataView(exact(path,8,4)).getUint32(0,true);if(!bytes||bytes>META||bytes+20>size)throw Error('媒体草稿备份目录超出范围。');const raw=exact(path,12,bytes);if(checksum(new Uint8Array(raw))!==new DataView(exact(path,12+bytes,4)).getUint32(0,true))throw Error('媒体草稿目录校验失败。');
 let info:ClipTransferInfo;try{info=JSON.parse(String(fs().readFileSync(path,'utf8',12,bytes)));}catch{throw Error('媒体草稿目录暂不可读。');}if(!valid(info)||size!==20+bytes+info.clip.bytes)throw Error('媒体草稿目录与完整文件长度不符。');container(exact(path,16+bytes,Math.min(64,info.clip.bytes)),info.clip);return {info,offset:16+bytes,total:size,hash:new DataView(exact(path,16+bytes+info.clip.bytes,4)).getUint32(0,true)};
}
export function inspectClipTransfer(path:string){return inspect(path).info;}
async function hashSource(path:string,offset:number,bytes:number,work:Work){let hash=2166136261;for(let n=0;n<bytes;n+=CHUNK){run(work);hash=checksum(new Uint8Array(exact(path,offset+n,Math.min(CHUNK,bytes-n))),hash);if(n%(CHUNK*8)===0)work.progress?.('正在校验完整原件 '+Math.floor(n/bytes*100)+'%');await pause();}run(work);return hash;}
export async function validateClipTransfer(path:string,work:Work){const parsed=inspect(path);if(await hashSource(path,parsed.offset,parsed.info.clip.bytes,work)!==parsed.hash||length(path)!==parsed.total)throw Error('媒体原件校验失败，现有草稿未改动。');return parsed;}
export async function exportClipTransfer(draft:ClipDraft,work:Work){
 run(work);const clip=draft.clip;if(!clip||!clip.path.startsWith(sourceFolder()+'/')||!/^[a-z0-9-]+\.(mp4|mp3|m4a|aac|wav|ogg)$/.test(clip.path.slice(sourceFolder().length+1)))throw Error('请先保留一段有效的本机媒体原件。');
 const info:ClipTransferInfo={kind:'bird-assistant-clip-draft',version:1,created:new Date().toISOString(),owner:draft.owner,title:draft.title,body:draft.body,anonymous:draft.anonymous,clip:{kind:clip.kind,name:clip.name,extension:clip.path.split('.').pop()||'',bytes:clip.bytes,duration:clip.duration,width:clip.width,height:clip.height}};
 if(!valid(info)||length(clip.path)!==clip.bytes)throw Error('本机草稿或媒体原件暂不可读，当前内容保留。');container(exact(clip.path,0,Math.min(64,clip.bytes)),info.clip);const meta=JSON.stringify(info),metaSize=utf8Bytes(meta);if(metaSize>META)throw Error('媒体草稿目录超出范围。');
 mkdir(folder());let target='';for(let tries=0;tries<20;tries++){const p=folder()+'/clip-'+uid()+'.birdclip';if(!exists(p)&&!exists(p+'.pending')){target=p;break;}}if(!target)throw Error('备份文件编号暂冲突，请重试。');const pending=target+'.pending';
 try{
  fs().writeFileSync(pending,MAGIC,'utf8');fs().appendFileSync(pending,integer(metaSize));fs().appendFileSync(pending,meta,'utf8');fs().appendFileSync(pending,integer(checksum(new Uint8Array(exact(pending,12,metaSize)))));let hash=2166136261;
  for(let n=0;n<clip.bytes;n+=CHUNK){run(work);const raw=exact(clip.path,n,Math.min(CHUNK,clip.bytes-n));hash=checksum(new Uint8Array(raw),hash);fs().appendFileSync(pending,raw);await pause();}
  fs().appendFileSync(pending,integer(hash));if(length(clip.path)!==clip.bytes||await hashSource(clip.path,0,clip.bytes,work)!==hash)throw Error('原件在生成期间发生变化，请重试。');await validateClipTransfer(pending,work);run(work);fs().renameSync(pending,target);return target;
 }catch(error){remove(pending);throw error;}
}
export async function restoreClipTransfer(path:string,owner:string,work:Work):Promise<ClipDraft>{
 run(work);const old=readClipDraft(owner);if(old?.pending||old?.receipt)throw Error('请先确认原提交；这份备份只能复制文字参考。');const baseline=JSON.stringify(old),p=await validateClipTransfer(path,work),info=p.info;
 if(info.owner!==owner)throw Error('备份来自另一个社区账号，仅可复制文字参考。');mkdir(sourceFolder());let target='';for(let tries=0;tries<20;tries++){const value=sourceFolder()+'/'+uid()+'.'+info.clip.extension;if(!exists(value)){target=value;break;}}if(!target)throw Error('原件编号暂冲突，请重试。');
 try{
  let hash=2166136261;fs().writeFileSync(target,new ArrayBuffer(0));for(let n=0;n<info.clip.bytes;n+=CHUNK){run(work);const raw=exact(path,p.offset+n,Math.min(CHUNK,info.clip.bytes-n));hash=checksum(new Uint8Array(raw),hash);fs().appendFileSync(target,raw);await pause();}
  if(hash!==p.hash||length(target)!==info.clip.bytes||length(path)!==p.total)throw Error('媒体在导入期间发生变化。');container(exact(target,0,Math.min(64,info.clip.bytes)),info.clip);let clip:LocalClip={kind:info.clip.kind,name:info.clip.name,bytes:info.clip.bytes,duration:info.clip.duration,width:info.clip.width,height:info.clip.height,path:target};
  if(clip.kind==='video'){const video=await nativeDeadline<WechatMiniprogram.GetVideoInfoSuccessCallbackResult>((success,fail)=>wx.getVideoInfo({src:target,success,fail}),10000,'视频原件暂不能完整读取。','clip-transfer-video');run(work);if(!Number.isFinite(video.duration)||video.duration<.25||video.duration>10.05||!Number.isFinite(video.width)||!Number.isFinite(video.height)||video.width<=0||video.height<=0||video.width*video.height>3840*2160)throw Error('视频原件超出范围。');clip={...clip,duration:video.duration,width:video.width,height:video.height};}
  run(work);if(JSON.stringify(readClipDraft(owner))!==baseline)throw Error('当前草稿已变化，请重新检查备份。');const draft={...blankClipDraft(owner),title:info.title,body:info.body,anonymous:info.anonymous,clip};saveClipDraft(draft);return draft;
 }catch(error){remove(target);throw error;}
}
export function removeClipTransfer(path:string){if(!path.startsWith(folder()+'/clip-')||!/^[a-z0-9-]+\.birdclip$/.test(path.slice(folder().length+1)))throw Error('只能移除本次生成的草稿备份文件。');try{fs().unlinkSync(path);}catch{if(exists(path))throw Error('备份文件尚未移除，请重试。');}}
