import {audioContainer} from '../../services/media-import';
import {selectedRecording} from './audio-source';
import {isJournalQuotaError,withJournalQuotaRecovery} from '../../services/journal-output-storage';
import {nativeOperation,nativeDeadline} from '../../services/native-deadline';
import {copyJournalFile,journalFileBytes,tick} from './journal-file-io';
import {rememberJournalFile} from './journal-file-records';
import {element,JournalElement} from '../../services/journal-model';
import {JournalClip} from '../../services/journal-media-model';

const LIMIT=24*1024*1024;
function check(active:()=>boolean){if(!active())throw Error('已暂停添加素材。');}
function stat(path:string){const value=wx.getFileSystemManager().statSync(path) as WechatMiniprogram.Stats;if(!value.isFile()||!Number.isSafeInteger(value.size)||value.size<4||value.size>LIMIT)throw Error('请选择 24 MB 以内的音视频文件。');return value.size;}
function header(path:string){return journalFileBytes(path,0,Math.min(stat(path),64));}
type MediaProgress=(message:string,poster?:string)=>void;
async function posterExtension(path:string){
 const h=header(path);
 if(h[0]===255&&h[1]===216&&h[2]===255)return '.jpg';
 if(String.fromCharCode(...h.slice(0,8))==='\x89PNG\r\n\x1a\n')return '.png';
 if(String.fromCharCode(...h.slice(0,4))==='RIFF'&&String.fromCharCode(...h.slice(8,12))==='WEBP')return '.webp';
 const info=await nativeDeadline<WechatMiniprogram.GetImageInfoSuccessCallbackResult>(
  (success,fail)=>wx.getImageInfo({src:path,success,fail}),2000,'封面读取超时。','journal-video-poster');
 return ['png','webp'].includes(info.type)?'.'+info.type:'.jpg';
}
export function audioDuration(path:string,active:()=>boolean=()=>true):Promise<number>{
 if(typeof wx.createInnerAudioContext!=='function')return Promise.reject(Error('当前微信暂不支持读取音频，请升级后重试。'));
 return new Promise((resolve,reject)=>{
  const audio=wx.createInnerAudioContext();let done=false,timer:ReturnType<typeof setTimeout>|undefined,attempts=0;
  const finish=(error?:Error,n=0)=>{if(done)return;done=true;if(timer!==undefined)clearTimeout(timer);try{audio.destroy();}catch{}error?reject(error):resolve(n);};
  const inspect=()=>{if(done)return;if(!active()){finish(Error('素材添加已暂停。'));return;}let n=0;try{n=audio.duration;}catch{finish(Error('音频时长读取失败。'));return;}if(Number.isFinite(n)&&n>0){finish(n>300?Error('音频最长五分钟，请先裁剪再添加。'):undefined,n);return;}if(++attempts>=40){finish(Error('暂未读到音频时长，请换一个受支持的文件重试。'));return;}timer=setTimeout(inspect,200);};
  audio.autoplay=false;audio.onError(()=>finish(Error('音频暂不能解码，请选择 MP3、M4A、WAV、AAC 或 OGG 文件。')));audio.onCanplay(()=>{if(timer!==undefined)clearTimeout(timer);inspect();});timer=setTimeout(inspect,200);
  try{audio.src=path;}catch{finish(Error('音频打开失败，请检查录音文件。'));}
 });
}
async function preserve(path:string,extension:string,active:()=>boolean,name='手帐素材原件',progress?:MediaProgress){
 const saved=await withJournalQuotaRecovery(()=>copyJournalFile(path,'journal-clips',extension,{current:active,progress}),[path],true,active);
 try{rememberJournalFile(saved.path,name,saved.bytes,saved.checksum);}catch{/* Optional indexing cannot invalidate the preserved original. */}
 return saved.path;
}
/** Only this operation's acknowledged copies may be removed on a failed import. */
export async function pickJournalMedia(kind:'audio'|'video',active:()=>boolean,recording?:{path:string;durationMs:number},progress?:MediaProgress,observationId?:string):Promise<JournalElement|null>{
 const copied:string[]=[];
 try{
  let compressed=false,source='',name='',duration=0,width=720,height=405,poster='',format:JournalClip['format']='mp4';
  if(kind==='video'){
   if(typeof wx.chooseMedia!=='function'||typeof wx.getVideoInfo!=='function')throw Error('当前微信暂不支持选择视频，请升级后重试。');
   const picked=await nativeOperation<WechatMiniprogram.ChooseMediaSuccessCallbackResult>((success,fail)=>wx.chooseMedia({
    count:1,mediaType:['video'],sourceType:['album'],sizeType:['original'],maxDuration:60,success,fail
   }),'视频选择未完成。','journal-video-picker');
   check(active);const file=picked.tempFiles[0];if(!file)return null;
   source=file.tempFilePath;poster=file.thumbTempFilePath||'';
   if(!source)throw Error('没有取得视频，请重新选择。');
   // Show the temporary thumbnail before compression. Never persist a temporary path in the journal.
   if(progress){progress('正在读取视频信息…',poster);await tick();check(active);}
   const complete=[file.width,file.height,file.duration].every(n=>Number.isFinite(n)&&n>0);
   const info=complete&&file.duration>=.25&&file.duration<60?file:
    await nativeDeadline<WechatMiniprogram.GetVideoInfoSuccessCallbackResult>((success,fail)=>wx.getVideoInfo({src:source,success,fail}),10000,'视频信息读取超时。','journal-video-info');
   check(active);duration=info.duration;width=info.width;height=info.height;
   if(!Number.isFinite(duration)||duration<.25||duration>60)throw Error('视频需为 60 秒以内的完整文件。');
   if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('视频尺寸读取失败，请重新选择。');
   const sourceBytes=(wx.getFileSystemManager().statSync(source) as WechatMiniprogram.Stats).size;
   if(sourceBytes>LIMIT){
     if(typeof wx.compressVideo!=='function')throw Error('视频超过 24 MB 且当前微信不支持压缩，请先降低分辨率后重试。');
     progress?.('视频 '+(sourceBytes/1048576).toFixed(1)+' MB，正在本机压缩…');
     const original=source;
     for(const retry of [false,true]){
       check(active);
       if(retry)progress?.('尝试更小的视频副本，原片不变…');
       const candidate=await nativeDeadline<WechatMiniprogram.CompressVideoSuccessCallbackResult>((success,fail)=>wx.compressVideo({
         src:original,bitrate:Math.floor(Math.min(retry?2600:6500,(retry?105000:155000)/duration)),
         fps:retry?24:30,resolution:Math.min(1,(retry?854:1280)/Math.max(width,height)),...(retry?{quality:'low' as const}:{}),success,fail
       }),90000,'视频压缩超时，请在相册导出 720p 副本重试。','journal-video-compress').catch(error=>{
         if(isJournalQuotaError(error)||/cancel|超时/i.test(String(error?.errMsg||error?.message)))throw error;
         if(!retry)return null;
         throw Error('视频压缩失败，请在相册导出 720p 副本重试。原片未修改。');
       });
       check(active);
       const path=candidate?.tempFilePath;
       if(path&&path!==original){
         const size=(wx.getFileSystemManager().statSync(path) as WechatMiniprogram.Stats).size;
         if(size>8&&size<=LIMIT){source=path;break;}
       }
       if(retry)throw Error('压缩后仍超过 24 MiB，请缩短或导出 720p 副本。原片未修改。');
     }
     progress?.('正在检查压缩副本…');
     const saved=await nativeDeadline<WechatMiniprogram.GetVideoInfoSuccessCallbackResult>((success,fail)=>wx.getVideoInfo({src:source,success,fail}),10000,'压缩副本信息读取超时。','journal-video-copy-info');
     check(active);if(Math.abs(saved.duration-duration)>Math.max(.5,duration*.04))throw Error('压缩副本时长不完整，请重新选择原片。');
     duration=saved.duration;width=saved.width;height=saved.height;compressed=true;
   }
   const bytes=header(source);if(String.fromCharCode(...bytes.slice(4,8))!=='ftyp')throw Error('请选择有效的 MP4 或 MOV 视频。');format=/\.mov$/i.test(source)?'mov':'mp4';name=compressed?'视频片段 · 压缩副本':'视频片段';
  }else if(recording){
   source=recording.path;duration=recording.durationMs/1000;name='现场录音';format='mp3';
   if(audioContainer(header(source))!=='mp3')throw Error('录音文件格式不可读，请重新录制。');
  }else{
   check(active);
   let extension='';
   if(observationId){
    const file=selectedRecording(observationId);
    source=file.path;name=file.name;extension=file.extension;
   }else{
    if(typeof wx.chooseMessageFile!=='function')throw Error('当前微信无法选择聊天文件，请改用观察录音。');
    const picked=await nativeOperation<WechatMiniprogram.ChooseMessageFileSuccessCallbackResult>(
     (success,fail)=>wx.chooseMessageFile({count:1,type:'file',extension:['mp3','m4a','aac','wav','ogg'],success,fail}),
     '音频选择未完成。','journal-audio-picker');
    check(active);const file=picked.tempFiles[0];if(!file)return null;
    source=file.path;name=(file.name||'音频片段').replace(/\.[^.]+$/,'').slice(0,120);
    extension=(file.name||source).split('.').pop()?.toLowerCase()||'';
   }
   progress?.('正在核对音频格式和时长…');
   let container='';
   try{container=audioContainer(header(source));}
   catch{throw Error('无法读取音频，请确认原件仍在且不超过 24 MB。');}
   const kind=extension||(container==='mp4'?'m4a':container);
   if(!['mp3','m4a','aac','wav','ogg'].includes(kind)||container!==(kind==='m4a'?'mp4':kind))
    throw Error('音频内容与格式不符，请选择 MP3、M4A、WAV、AAC 或 OGG 文件。');
   format=kind as JournalClip['format'];
   duration=await audioDuration(source,active);check(active);
   if(observationId&&selectedRecording(observationId).path!==source)throw Error('所选录音已变化，请重新选择。');
  }
  if(!Number.isFinite(duration)||duration<.25||duration>(kind==='video'?60:300)||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error(kind==='video'?'视频需为 60 秒以内的完整文件。':'音频需为五分钟以内的完整文件。');
  const path=await preserve(source,'.'+format,active,name,progress);copied.push(path);let savedPoster='';
  if(poster){
   check(active);progress?.('正在保存封面…');
   try{
    const extension=await posterExtension(poster);check(active);
    savedPoster=await preserve(poster,extension,active,'视频封面原件');copied.push(savedPoster);
   }catch{check(active);}
  }
  check(active);const media:JournalClip={version:1,duration,start:0,end:duration,loop:false,muted:false,title:name,format,...(savedPoster?{poster:savedPoster,posterPersisted:true}:{})};return element(kind,{src:path,persisted:true,x:100,y:300,w:kind==='video'?520:112,h:kind==='video'?Math.max(180,Math.min(420,520*height/width)):112,iw:width,ih:height,media});
 }catch(error){for(const path of copied)try{wx.getFileSystemManager().unlinkSync(path);}catch{}if(/cancel/i.test(String((error as {errMsg?:string})?.errMsg||'')))return null;throw error;}
}
