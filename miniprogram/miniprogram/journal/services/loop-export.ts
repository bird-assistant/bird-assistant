import {userRoot} from '../../services/local-space';
import {JournalDocument,JournalElement} from '../../services/journal-model';
import {nativeDeadline,nativeOperation} from '../../services/native-deadline';
import {pinJournalFile,removeCreated} from './journal-file-io';
import {readStrip,live,Run,localClip} from './loop-frames';
import {encodeGif} from './loop-gif';
import {recordMovie} from './loop-movie';

type Host={data:{doc:JournalDocument|null;view:string;selectedId:string;busy:boolean;exporting:boolean;
 mediaPicking:boolean;voiceState:string;loopBounce:boolean};setData:(v:Record<string,unknown>)=>void};
type Job=Run&{key:string;path?:string;format:'gif'|'mp4';release?:()=>void;sending?:boolean};
const jobs=new WeakMap<Host,Job>();
const target=(h:Host)=>h.data.doc?.elements.find(e=>e.id===h.data.selectedId);
const signature=(h:Host,e?:JournalElement)=>JSON.stringify([h.data.doc?.id,h.data.doc?.activePageId,e?.id,e?.src,e?.media?.start,e?.media?.end,h.data.loopBounce]);
const clear={loopBusy:false,loopReady:'',loopStatus:'',loopSending:false};
export const loopData={...clear,loopBounce:true};
function discard(job:Job){
 if(job.sending)return;
 job.release?.();job.release=undefined;
 if(job.path)removeCreated(job.path);
 job.path=undefined;
}
export function cancelLoop(host:Host){
 const job=jobs.get(host);if(!job)return;
 jobs.delete(host);job.stop?.();discard(job);host.setData(clear);
}
export function checkLoop(host:Host){const job=jobs.get(host);if(job&&!job.current())cancelLoop(host);}
function gifFile(bytes:ArrayBuffer){
 const path=userRoot()+'/bird-loop-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'.gif';
 const fs=wx.getFileSystemManager();
 try{fs.accessSync(path);throw Error('occupied');}catch(e){if(!/ENOENT|not exist|no such/i.test(String((e as Error)?.message||(e as {errMsg?:string})?.errMsg)))throw Error('无法确认文件名可用，请重试。');}
 try{fs.writeFileSync(path,bytes);return path;}catch{removeCreated(path);throw Error('无法写入动图，请检查可用空间。');}
}
export const loopMethods={
 changeLoop(this:Host,event:WechatMiniprogram.TouchEvent){
  const bounce=event.currentTarget.dataset.kind==='bounce';if(this.data.loopBounce===bounce)return;
  cancelLoop(this);this.setData({loopBounce:bounce,...clear});
 },
 stopLoop(this:Host){cancelLoop(this);},
 async prepareLoop(this:Host,event:WechatMiniprogram.TouchEvent){
  const e=target(this),d=this.data,format=event.currentTarget.dataset.format;
  if(d.view!=='editor'||!e?.media||e.type!=='video'||d.busy||d.exporting||d.mediaPicking||d.voiceState!=='idle'||(format!=='gif'&&format!=='mp4')||jobs.has(this))return;
  if(format==='mp4'&&(!wx.createMediaRecorder||!wx.createOffscreenCanvas)){
   this.setData({loopStatus:'当前微信不支持视频合成，可尝试 GIF。'});return;
  }
  const key=signature(this,e),bounce=d.loopBounce;
  const job:Job={format,key,current:()=>jobs.get(this)===job&&this.data.view==='editor'&&signature(this,target(this))===key};
  jobs.set(this,job);this.setData({...clear,loopBusy:true,loopStatus:'正在本机读取视频帧…'});
  const release=pinJournalFile(e.src);
  try{
   const strip=await readStrip(e,job);live(job);
   this.setData({loopStatus:'正在制作 '+format.toUpperCase()+'…'});
   if(format==='gif'){const bytes=await encodeGif(strip,bounce,job);live(job);job.path=gifFile(bytes);}
   else{
    const path=await recordMovie(strip,bounce,job);
    if(!localClip(path,true)||path===e.src||path===e.media.poster||d.doc?.elements.some(n=>n.src===path||n.media?.poster===path))throw Error('未生成独立副本。');
    job.path=path;live(job);
    const header=wx.getFileSystemManager().readFileSync(path,undefined,0,12);
    if(!(header instanceof ArrayBuffer)||String.fromCharCode(...new Uint8Array(header).slice(4,8))!=='ftyp')throw Error('合成文件不完整，可尝试 GIF。');
    const output=await nativeDeadline<WechatMiniprogram.GetVideoInfoSuccessCallbackResult>((success,fail)=>
     wx.getVideoInfo({src:path,success,fail}),7000,'无法核对合成视频。','loop-output');
    const length=(strip.frames.length*(bounce?2:1)-(bounce?2:0))/10;
    if(output.width!==strip.width||output.height!==strip.height||!(output.duration>0)||Math.abs(output.duration-length)>.2)
     throw Error('合成视频的尺寸或时长异常，请改用 GIF。');
   }
   live(job);job.release=pinJournalFile(job.path);
   const seconds=(strip.frames.length*(bounce?2:1)-(bounce?2:0))/10;
   this.setData({loopBusy:false,loopReady:format,loopStatus:strip.width+' × '+strip.height+' · '+seconds.toFixed(1)+' 秒 · 静音副本'});
  }catch(error){
   if(job.current()){
    jobs.delete(this);this.setData({...clear,loopStatus:error instanceof Error&&/[\u4e00-\u9fa5]/.test(error.message)?error.message:'制作未完成，请尝试更短的视频或 GIF。'});
   }else if(jobs.get(this)===job)cancelLoop(this);
   discard(job);
  }finally{release();}
 },
 async deliverLoop(this:Host){
  const job=jobs.get(this);if(!job||!job.current()||!job.path||job.sending)return;
  const path=job.path;
  job.sending=true;this.setData({loopSending:true});
  try{
   await nativeOperation<void>((resolve,reject)=>{
    const response={filePath:path,success:()=>resolve(),fail:reject};
    return job.format==='gif'?wx.shareFileMessage({...response,fileName:'羽迹动图.gif'}):wx.saveVideoToPhotosAlbum(response);
   },'导出未完成。','loop-delivery');
   if(job.current())this.setData({loopStatus:job.format==='gif'?'动图已交给微信。':'视频已保存到相册。'});
  }catch(error){
   if(job.current())this.setData({loopStatus:/cancel/i.test(String((error as {errMsg?:string})?.errMsg))?'已取消，仍可重试。':'保存失败，请检查微信版本及相册权限。'});
  }finally{
   job.sending=false;if(job.current())this.setData({loopSending:false});else discard(job);
  }
 }
};
