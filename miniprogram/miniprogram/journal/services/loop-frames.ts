/** Frames stay on the device. Keep only downsampled, evenly spaced copies of the chosen interval. */
import {nativeDeadline} from '../../services/native-deadline';
import {JournalElement} from '../../services/journal-model';
import {validJournalClip} from '../../services/journal-media-model';

export type Strip={width:number;height:number;frames:Uint8Array[]};
export type Run={current:()=>boolean;stop?:()=>void};
export const FPS=10;
export const pause=()=>new Promise<void>(done=>setTimeout(done,0));
export function live(run:Run){if(!run.current())throw Error('已停止制作，原视频未改变。');}
export function sequence(count:number,bounce:boolean){
 const ids=Array.from({length:count},(_,i)=>i);
 return bounce?ids.concat(ids.slice(1,-1).reverse()):ids;
}
export function resize(frame:WechatMiniprogram.FrameDataOptions,orientation:string,infoWidth:number){
 const {width:w,height:h,data}=frame;
 if(!Number.isInteger(w)||!Number.isInteger(h)||Math.min(w,h)<2||w*h>10000000||data?.byteLength!==w*h*4)
  throw Error('视频帧格式暂不支持，请尝试 720p 副本。');
 // Some bridges already transpose portrait frames. Never turn an already upright portrait twice.
 const turn=orientation.split('-')[0],side=turn==='right'||turn==='left';
 const rotate=side&&w!==h&&h===infoWidth?'up':turn;
 const swap=rotate==='left'||rotate==='right',mirror=orientation.endsWith('-mirrored');
 const scale=Math.min(1,400/Math.max(w,h)),even=(d:number)=>Math.max(2,Math.round(d*scale/2)*2);
 const width=even(swap?h:w),height=even(swap?w:h);
 const src=new Uint8Array(data),out=new Uint8Array(width*height*4);
 for(let row=0,i=0;row<height;row++)for(let col=0;col<width;col++,i+=4){
  const x=(mirror?width-col-.5:col+.5)/width,y=(row+.5)/height;
  const u=rotate==='right'?y:rotate==='left'?1-y:rotate==='down'?1-x:x;
  const v=rotate==='right'?1-x:rotate==='left'?x:rotate==='down'?1-y:y;
  const pos=(Math.floor(v*h)*w+Math.floor(u*w))*4;
  out[i]=src[pos];out[i+1]=src[pos+1];out[i+2]=src[pos+2];out[i+3]=255;
 }
 return {width,height,pixels:out};
}
export function localClip(path:string,temporary=false){
 if(!path||/[\\?#%\u0000-\u001f]/.test(path)||path.split('/').some(s=>s==='.'||s==='..'))return false;
 if(/^(?:wxfile:\/\/tmp(?:\/|_)|https?:\/\/tmp\/)[^/]/.test(path))return true;
 if(temporary)return false;
 return !!(wx.env?.USER_DATA_PATH&&path.startsWith(wx.env.USER_DATA_PATH+'/'))||/^(?:wxfile|https?):\/\/(?:usr|store)\/[^/]/.test(path);
}
export async function readStrip(e:JournalElement,run:Run):Promise<Strip>{
 const clip=e.media;
 if(!clip||e.type!=='video'||!validJournalClip('video',clip)||!localClip(e.src))throw Error('请先选择本机视频。');
 if(!wx.createVideoDecoder||!wx.getVideoInfo)throw Error('当前微信不支持逐帧读取，请更新微信后再试。');
 const info=await nativeDeadline<WechatMiniprogram.GetVideoInfoSuccessCallbackResult>((success,fail)=>
  wx.getVideoInfo({src:e.src,success,fail}),7000,'无法读取视频时长。','loop-info');
 live(run);
 const fps=info.fps,end=Math.min(clip.end,clip.start+3,info.duration);
 if(!Number.isFinite(fps)||fps<1||fps>120||!Number.isFinite(end)||end-clip.start<.24)
  throw Error('无法核对视频帧率或片段过短，请换一段视频。');
 const count=Math.min(30,Math.floor((end-clip.start)*FPS+.001));
 const decoder=wx.createVideoDecoder(),strip:Strip={width:0,height:0,frames:[]};
 let done=false,removed=false,index=0,empty=0;
 const ended=()=>{done=true;};
 const stop=()=>{
  if(removed)return;removed=true;
  try{decoder.off('ended',ended);}catch{}
  try{void Promise.resolve(decoder.stop()).catch(()=>{});}catch{}
  try{void Promise.resolve(decoder.remove()).catch(()=>{});}catch{}
 };
 run.stop=stop;
 try{
  decoder.on('ended',ended);
  const wait=(start:()=>Promise<unknown>)=>nativeDeadline<void>((resolve,reject)=>start().then(()=>resolve(),reject),7000,'解码超时，请尝试较小的视频。','loop-decode');
  await wait(()=>decoder.start({source:e.src,mode:1,abortAudio:true}));live(run);
  if(clip.start>0){await wait(()=>decoder.seek(Math.round(clip.start*1000)));live(run);}
  const deadline=Date.now()+18000;
  while(strip.frames.length<count){
   live(run);
   if(Date.now()>deadline)throw Error('视频读取超时，请缩短片段或尝试 720p 副本。');
   const frame=decoder.getFrameData();
   if(!frame){if(done&&++empty>2)break;await new Promise<void>(r=>setTimeout(r,10));continue;}
   empty=0;
   if(index>=Math.floor(strip.frames.length*fps/FPS)){
    const scaled=resize(frame,info.orientation||'up',info.width);
    if(strip.width&&(strip.width!==scaled.width||strip.height!==scaled.height))throw Error('视频中途变更尺寸，无法制作动图。');
    strip.width=scaled.width;strip.height=scaled.height;
    do{strip.frames.push(scaled.pixels);}while(strip.frames.length<count&&index>=Math.floor(strip.frames.length*fps/FPS));
   }
   if(++index%4===0)await pause();
  }
  if(strip.frames.length<2||strip.frames.length<count-1)throw Error('视频读取不完整，原件仍保留。');
  return strip;
 }finally{stop();run.stop=undefined;}
}
