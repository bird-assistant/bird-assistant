import {assertForumFileIdle} from './forum-storage';
import {checksum,protectedDirectory} from '../../services/protected-local-data';
import {utf8Length as utf8Bytes} from '../../services/protected-local-data';
import {uid} from '../../services/journal-model';
import {audioContainer} from '../../services/media-import';
import {nativeDeadline} from '../../services/native-deadline';
import {ClipDraft,LocalClip,blankClipDraft,readClipDraft,saveClipDraft} from './post-clips';
import {LocalPostPhoto,validPostPhoto,photoExtension,PHOTO_LIMIT,ORIGINAL_LIMIT,PHOTO_COUNT} from './post-photos';
const MAGIC='BIRDCP01',MIXED='BIRDCP02',CHUNK=256*1024,MAX=16*1024*1024,META=32768;
type PhotoText={name:string;extension:string;bytes:number;width:number;height:number};
type ClipText=PhotoText&{kind:'audio'|'video';duration:number};
export type ClipTransferInfo={kind:'bird-assistant-clip-draft';version:1|2;created:string;owner:string;title:string;body:string;anonymous:boolean;clip:ClipText;photos?:PhotoText[]};
type Work={current:()=>boolean;progress?:(message:string)=>void};
type Source={offset:number;bytes:number;hash:number;extension:string;photo:boolean};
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
const named=(v:any)=>typeof v.name==='string'&&v.name.length<=100&&Number.isSafeInteger(v.bytes)&&v.bytes>=16;
function validPhoto(v:any):v is PhotoText{return keys(v,['name','extension','bytes','width','height'])&&named(v)&&['jpg','png','webp'].includes(v.extension)&&v.bytes<=PHOTO_LIMIT&&Number.isSafeInteger(v.width)&&Number.isSafeInteger(v.height)&&v.width>0&&v.height>0&&v.width*v.height<=52000000;}
function valid(value:any):value is ClipTransferInfo{
 const c=value?.clip;if(!keys(value,['kind','version','created','owner','title','body','anonymous','clip',...(value?.version===2?['photos']:[])])||value.kind!=='bird-assistant-clip-draft'||![1,2].includes(value.version)||typeof value.created!=='string'||!Number.isFinite(Date.parse(value.created))||!/^bird_[a-f0-9]{32}$/.test(value.owner)||typeof value.title!=='string'||value.title.length>100||typeof value.body!=='string'||value.body.length>2000||typeof value.anonymous!=='boolean'||!keys(c,['kind','name','extension','bytes','duration','width','height'])||!['audio','video'].includes(c.kind)||!named(c)||typeof c.extension!=='string'||!(c.kind==='video'?c.extension==='mp4':['mp3','m4a','aac','wav','ogg'].includes(c.extension))||c.bytes>MAX||!Number.isFinite(c.duration)||c.duration<(c.kind==='video'?.25:0)||c.duration>(c.kind==='video'?10.05:60.05)||!Number.isFinite(c.width)||!Number.isFinite(c.height)||(c.kind==='video'?c.width<=0||c.height<=0||c.width*c.height>3840*2160:c.width!==0||c.height!==0))return false;
 return value.version===1||Array.isArray(value.photos)&&value.photos.length>0&&value.photos.length<=PHOTO_COUNT&&value.photos.every(validPhoto)&&c.bytes+value.photos.reduce((n:number,p:PhotoText)=>n+p.bytes,0)<=ORIGINAL_LIMIT;
}
function container(raw:ArrayBuffer,clip:ClipText){const header=new Uint8Array(raw);if(clip.kind==='video'){if(String.fromCharCode(...header.slice(4,8))!=='ftyp')throw Error('视频原件格式无效。');}else if(audioContainer(header)!==(clip.extension==='m4a'?'mp4':clip.extension))throw Error('声音原件格式与目录不符。');}
function photoHeader(raw:ArrayBuffer,extension:string){const b=new Uint8Array(raw),word=(a:number,z:number)=>String.fromCharCode(...b.slice(a,z));if(extension==='jpg'?!(b[0]===255&&b[1]===216&&b[2]===255):extension==='png'?!(b[0]===137&&word(1,4)==='PNG'&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10):!(word(0,4)==='RIFF'&&word(8,12)==='WEBP'))throw Error('照片原件格式与目录不符。');}
function inspect(path:string){
 const size=length(path);if(size<36||size>ORIGINAL_LIMIT+META+16+40)throw Error('请选择完整的 .birdclip 媒体草稿备份（原件合计最多 64 MiB）。');
 const magic=String(fs().readFileSync(path,'utf8',0,8));if(magic!==MAGIC&&magic!==MIXED)throw Error('请选择有效的 .birdclip 媒体草稿备份。');
 const bytes=new DataView(exact(path,8,4)).getUint32(0,true);if(!bytes||bytes>META||bytes+20>size)throw Error('媒体草稿备份目录超出范围。');const raw=exact(path,12,bytes);if(checksum(new Uint8Array(raw))!==new DataView(exact(path,12+bytes,4)).getUint32(0,true))throw Error('媒体草稿目录校验失败。');
 let info:ClipTransferInfo;try{info=JSON.parse(String(fs().readFileSync(path,'utf8',12,bytes)));}catch{throw Error('媒体草稿目录暂不可读。');}if(!valid(info)||(info.version===1?magic!==MAGIC:magic!==MIXED))throw Error('媒体草稿目录与版本不符。');
 let offset=16+bytes;const files:Source[]=[];for(const entry of [info.clip,...info.photos||[]]){if(offset+entry.bytes+4>size)throw Error('媒体草稿目录与完整文件长度不符。');const photo=files.length>0,header=exact(path,offset,Math.min(64,entry.bytes));if(photo)photoHeader(header,entry.extension);else container(header,info.clip);files.push({offset,bytes:entry.bytes,hash:new DataView(exact(path,offset+entry.bytes,4)).getUint32(0,true),extension:entry.extension,photo});offset+=entry.bytes+4;}
 if(offset!==size)throw Error('媒体草稿目录与完整文件长度不符。');return {info,offset:files[0].offset,total:size,hash:files[0].hash,files};
}
export function inspectClipTransfer(path:string){return inspect(path).info;}
async function hashSource(path:string,offset:number,bytes:number,work:Work){let hash=2166136261;for(let n=0;n<bytes;n+=CHUNK){run(work);hash=checksum(new Uint8Array(exact(path,offset+n,Math.min(CHUNK,bytes-n))),hash);if(n%(CHUNK*8)===0)work.progress?.('正在校验完整原件 '+Math.floor(n/bytes*100)+'%');await pause();}run(work);return hash;}
export async function validateClipTransfer(path:string,work:Work){const parsed=inspect(path);for(let i=0;i<parsed.files.length;i++){const file=parsed.files[i];work.progress?.('正在校验第 '+(i+1)+' / '+parsed.files.length+' 份原件…');if(await hashSource(path,file.offset,file.bytes,work)!==file.hash||length(path)!==parsed.total)throw Error('媒体原件校验失败，现有草稿未改动。');}const latest=inspect(path);if(JSON.stringify(latest.info)!==JSON.stringify(parsed.info)||JSON.stringify(latest.files)!==JSON.stringify(parsed.files))throw Error('备份在校验期间发生变化，请重新选择。');return parsed;}
export async function exportClipTransfer(draft:ClipDraft,work:Work){
 run(work);const clip=draft.clip,photos=draft.photos||[];if(!clip||!clip.path.startsWith(sourceFolder()+'/')||!/^[a-z0-9-]+\.(mp4|mp3|m4a|aac|wav|ogg)$/.test(clip.path.slice(sourceFolder().length+1))||photos.some(p=>!validPostPhoto(p)))throw Error('请先保留有效的本机媒体原件。');
 const photoTexts=photos.map(p=>({name:p.name,extension:p.extension,bytes:p.bytes,width:p.width,height:p.height}));
 const info:ClipTransferInfo={kind:'bird-assistant-clip-draft',version:photos.length?2:1,created:new Date().toISOString(),owner:draft.owner,title:draft.title,body:draft.body,anonymous:draft.anonymous,clip:{kind:clip.kind,name:clip.name,extension:clip.path.split('.').pop()||'',bytes:clip.bytes,duration:clip.duration,width:clip.width,height:clip.height},...(photos.length?{photos:photoTexts}:{})};
 if(!valid(info))throw Error('本机草稿或媒体原件暂不可读，当前内容保留。');const sources=[clip,...photos];for(const file of sources)if(length(file.path)!==file.bytes)throw Error('本机原件已经变化，请重新选择。');container(exact(clip.path,0,Math.min(64,clip.bytes)),info.clip);for(const photo of photos)if(photoExtension(photo.path)!==photo.extension)throw Error('照片原件格式与目录不符。');const meta=JSON.stringify(info),metaSize=utf8Bytes(meta);if(metaSize>META)throw Error('媒体草稿目录超出范围。');
 mkdir(folder());let target='';for(let tries=0;tries<20;tries++){const p=folder()+'/clip-'+uid()+'.birdclip';if(!exists(p)&&!exists(p+'.pending')){target=p;break;}}if(!target)throw Error('备份文件编号暂冲突，请重试。');const pending=target+'.pending';
 try{
  fs().writeFileSync(pending,info.version===1?MAGIC:MIXED,'utf8');fs().appendFileSync(pending,integer(metaSize));fs().appendFileSync(pending,meta,'utf8');fs().appendFileSync(pending,integer(checksum(new Uint8Array(exact(pending,12,metaSize)))));const hashes:number[]=[];
  for(const file of sources){let hash=2166136261;for(let n=0;n<file.bytes;n+=CHUNK){run(work);const raw=exact(file.path,n,Math.min(CHUNK,file.bytes-n));hash=checksum(new Uint8Array(raw),hash);fs().appendFileSync(pending,raw);await pause();}fs().appendFileSync(pending,integer(hash));hashes.push(hash);}
  for(let i=0;i<sources.length;i++){const file=sources[i];if(length(file.path)!==file.bytes||await hashSource(file.path,0,file.bytes,work)!==hashes[i])throw Error('原件在生成期间发生变化，请重试。');}await validateClipTransfer(pending,work);run(work);fs().renameSync(pending,target);return target;
 }catch(error){remove(pending);throw error;}
}
export async function restoreClipTransfer(path:string,owner:string,work:Work,expected?:ClipTransferInfo):Promise<ClipDraft>{
 run(work);const old=readClipDraft(owner);if(old?.pending||old?.receipt)throw Error('请先确认原提交；这份备份只能复制文字参考。');if(expected&&JSON.stringify(inspectClipTransfer(path))!==JSON.stringify(expected))throw Error('备份目录已变化，请重新预览后再导入。');const baseline=JSON.stringify(old),p=await validateClipTransfer(path,work),info=p.info;if(expected&&JSON.stringify(info)!==JSON.stringify(expected))throw Error('备份目录已变化，请重新预览后再导入。');
 if(info.owner!==owner)throw Error('备份来自另一个社区账号，仅可复制文字参考。');const outputs:string[]=[];
 try{
  for(const file of p.files){const dir=sourceFolder()+(file.photo?'/photos':'');mkdir(dir);let target='';for(let tries=0;tries<20;tries++){const value=dir+'/'+uid()+'.'+file.extension;if(!exists(value)){target=value;break;}}if(!target)throw Error('原件编号暂冲突，请重试。');outputs.push(target);let hash=2166136261;fs().writeFileSync(target,new ArrayBuffer(0));for(let n=0;n<file.bytes;n+=CHUNK){run(work);const raw=exact(path,file.offset+n,Math.min(CHUNK,file.bytes-n));hash=checksum(new Uint8Array(raw),hash);fs().appendFileSync(target,raw);await pause();}if(hash!==file.hash||length(target)!==file.bytes||length(path)!==p.total||await hashSource(target,0,file.bytes,work)!==file.hash)throw Error('媒体在导入期间发生变化。');}
  const rawClip=info.clip;container(exact(outputs[0],0,Math.min(64,rawClip.bytes)),rawClip);let clip:LocalClip={kind:rawClip.kind,name:rawClip.name,bytes:rawClip.bytes,duration:rawClip.duration,width:rawClip.width,height:rawClip.height,path:outputs[0]};
  if(clip.kind==='video'){const video=await nativeDeadline<WechatMiniprogram.GetVideoInfoSuccessCallbackResult>((success,fail)=>wx.getVideoInfo({src:clip.path,success,fail}),10000,'视频原件暂不能完整读取。','clip-transfer-video');run(work);if(!Number.isFinite(video.duration)||video.duration<.25||video.duration>10.05||!Number.isFinite(video.width)||!Number.isFinite(video.height)||video.width<=0||video.height<=0||video.width*video.height>3840*2160)throw Error('视频原件超出范围。');clip={...clip,duration:video.duration,width:video.width,height:video.height};}
  const photos:LocalPostPhoto[]=[];for(let i=0;i<(info.photos||[]).length;i++){const photo=info.photos![i],target=outputs[i+1];if(photoExtension(target)!==photo.extension)throw Error('照片原件格式与目录不符。');const actual=await nativeDeadline<WechatMiniprogram.GetImageInfoSuccessCallbackResult>((success,fail)=>wx.getImageInfo({src:target,success,fail}),10000,'照片原件暂不能完整读取。','clip-transfer-photo');run(work);const value={...photo,path:target,width:actual.width,height:actual.height};if(!validPostPhoto(value))throw Error('照片原件尺寸无效。');photos.push(value);}
  run(work);if(JSON.stringify(readClipDraft(owner))!==baseline)throw Error('当前草稿已变化，请重新检查备份。');const draft={...blankClipDraft(owner),title:info.title,body:info.body,anonymous:info.anonymous,clip,photos};saveClipDraft(draft);return draft;
 }catch(error){for(const file of outputs)remove(file);throw error;}
}
export function removeClipTransfer(path:string){if(!path.startsWith(folder()+'/clip-')||!/^[a-z0-9-]+\.birdclip$/.test(path.slice(folder().length+1)))throw Error('只能移除本次生成的草稿备份文件。');assertForumFileIdle(path);try{fs().unlinkSync(path);}catch{if(exists(path))throw Error('备份文件尚未移除，请重试。');}}
