import {audioContainer} from '../../services/media-import';
import {nativeDeadline} from '../../services/native-deadline';
import {protectedDirectory} from '../../services/protected-local-data';
import {element,JournalElement,uid} from '../../services/journal-model';
import {JournalClip} from '../../services/journal-media-model';

const LIMIT=24*1024*1024;
function check(active:()=>boolean){if(!active())throw Error('素材添加已暂停，原稿仍保留。');}
function stat(path:string){const value=wx.getFileSystemManager().statSync(path) as WechatMiniprogram.Stats;if(!value.isFile()||!Number.isSafeInteger(value.size)||value.size<4||value.size>LIMIT)throw Error('请选择 24 MiB 以内的完整音视频文件。');return value.size;}
function header(path:string){const size=stat(path),v=wx.getFileSystemManager().readFileSync(path,undefined,0,Math.min(size,64));if(!(v instanceof ArrayBuffer))throw Error('素材内容暂不可读。');return new Uint8Array(v);}
export function audioDuration(path:string,active:()=>boolean=()=>true):Promise<number>{
 if(typeof wx.createInnerAudioContext!=='function')return Promise.reject(Error('当前微信暂不支持读取音频，请升级后重试。'));
 return new Promise((resolve,reject)=>{
  const audio=wx.createInnerAudioContext();let done=false,timer:ReturnType<typeof setTimeout>|undefined,attempts=0;
  const finish=(error?:Error,n=0)=>{if(done)return;done=true;if(timer!==undefined)clearTimeout(timer);try{audio.destroy();}catch{}error?reject(error):resolve(n);};
  const inspect=()=>{if(done)return;if(!active()){finish(Error('素材添加已暂停。'));return;}const n=audio.duration;if(Number.isFinite(n)&&n>0){finish(n>300?Error('音频最长五分钟，请先裁剪再添加。'):undefined,n);return;}if(++attempts>=40){finish(Error('暂未读到音频时长，请换一个受支持的文件重试。'));return;}timer=setTimeout(inspect,200);};
  audio.autoplay=false;audio.onError(()=>finish(Error('音频暂不能解码，请选择 MP3、M4A、WAV、AAC 或 OGG 文件。')));audio.onCanplay(()=>{if(timer!==undefined)clearTimeout(timer);inspect();});audio.src=path;timer=setTimeout(inspect,200);
 });
}
async function preserve(path:string,extension:string,active:()=>boolean){
 const fs=wx.getFileSystemManager(),bytes=stat(path),dir=protectedDirectory()+'/journal-clips',target=dir+'/'+uid()+extension;check(active);try{fs.mkdirSync(dir,true);}catch{}
 try{await nativeDeadline<void>((resolve,reject)=>fs.copyFile({srcPath:path,destPath:target,success:()=>resolve(),fail:reject}),15000,'素材未能保存在本机，原稿仍保留。','journal-media-copy');check(active);if(stat(target)!==bytes)throw Error('素材保存核验失败。');return target;}catch(error){try{fs.unlinkSync(target);}catch{}throw error;}
}
/** Only this operation's acknowledged copies may be removed on a failed import. */
export async function pickJournalMedia(kind:'audio'|'video',active:()=>boolean):Promise<JournalElement|null>{
 const copied:string[]=[];
 try{
  let source='',name='',duration=0,width=720,height=405,poster='',format:JournalClip['format']='mp4';
  if(kind==='video'){
   if(typeof wx.chooseMedia!=='function'||typeof wx.getVideoInfo!=='function')throw Error('当前微信暂不支持选择视频，请升级后重试。');
   const picked=await nativeDeadline<WechatMiniprogram.ChooseMediaSuccessCallbackResult>((resolve,reject)=>wx.chooseMedia({count:1,mediaType:['video'],sourceType:['album'],maxDuration:60,success:resolve,fail:reject}),120000,'视频选择已暂停。','journal-video-picker');check(active);const file=picked.tempFiles[0];if(!file)return null;source=file.tempFilePath;poster=file.thumbTempFilePath||'';
   const info=await nativeDeadline<WechatMiniprogram.GetVideoInfoSuccessCallbackResult>((resolve,reject)=>wx.getVideoInfo({src:source,success:resolve,fail:reject}),10000,'视频信息读取超时。','journal-video-info');check(active);duration=info.duration;width=info.width;height=info.height;
   const bytes=header(source);if(String.fromCharCode(...bytes.slice(4,8))!=='ftyp')throw Error('请选择有效的 MP4 或 MOV 视频。');format=/\.mov$/i.test(source)?'mov':'mp4';name='视频片段';
  }else{
   if(typeof wx.chooseMessageFile!=='function')throw Error('当前微信暂不支持选择音频文件，请升级后重试。');
   const picked=await nativeDeadline<WechatMiniprogram.ChooseMessageFileSuccessCallbackResult>((resolve,reject)=>wx.chooseMessageFile({count:1,type:'file',extension:['mp3','m4a','aac','wav','ogg'],success:resolve,fail:reject}),120000,'音频选择已暂停。','journal-audio-picker');check(active);const file=picked.tempFiles[0];if(!file)return null;source=file.path;name=(file.name||'音频片段').replace(/\.[^.]+$/,'').slice(0,120);format=(file.name||source).split('.').pop()?.toLowerCase() as JournalClip['format'];const container=audioContainer(header(source));if(!['mp3','m4a','aac','wav','ogg'].includes(format)||container!==(format==='m4a'?'mp4':format))throw Error('音频内容与文件格式不符，请重新选择。');duration=await audioDuration(source,active);
  }
  if(!Number.isFinite(duration)||duration<.25||duration>(kind==='video'?60:300)||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error(kind==='video'?'视频需为 60 秒以内的完整文件。':'音频需为五分钟以内的完整文件。');
  const path=await preserve(source,'.'+format,active);copied.push(path);let savedPoster='';
  if(poster){try{await nativeDeadline<void>((resolve,reject)=>wx.getImageInfo({src:poster,success:()=>resolve(),fail:reject}),8000,'封面读取超时。');savedPoster=await preserve(poster,'.jpg',active);copied.push(savedPoster);}catch{check(active);}}
  check(active);const media:JournalClip={version:1,duration,start:0,end:duration,loop:false,muted:false,title:name,format,...(savedPoster?{poster:savedPoster,posterPersisted:true}:{})};return element(kind,{src:path,persisted:true,x:100,y:300,w:520,h:kind==='video'?Math.max(180,Math.min(420,520*height/width)):180,iw:width,ih:height,media});
 }catch(error){for(const path of copied)try{wx.getFileSystemManager().unlinkSync(path);}catch{}if(/cancel/i.test(String((error as {errMsg?:string})?.errMsg||'')))return null;throw error;}
}
