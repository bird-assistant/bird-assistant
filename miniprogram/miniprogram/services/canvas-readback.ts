import {nativeDeadline,nativeEffect} from './native-deadline';
import {jpegDimensions} from './jpeg-dimensions';
import {encodeFrameWithWorker,terminateJpegWorker,warmJpegWorker} from './jpeg-worker';
export interface EncodedCameraFrame {image:ArrayBuffer;width:number;height:number;prepareMs?:number;encodeMs?:number;native?:boolean;encoder?:string;}
export type CameraEncoding=EncodedCameraFrame|Promise<EncodedCameraFrame>;
const encoding=new WeakSet<object>(),le=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
let encoderEpoch=0;
const scratch=new WeakMap<object,{ctx:WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D;w:number;h:number;img:WechatMiniprogram.ImageData;xm?:Int32Array;sw?:number}>();
export const cameraEncoding=(canvas:object)=>encoding.has(canvas);
export const warmCameraEncoder=()=>warmJpegWorker();
export const releaseCameraEncoder=()=>{encoderEpoch++;terminateJpegWorker();};
export function readbackContext(canvas:WechatMiniprogram.Canvas){try{return (canvas.getContext as (k:'2d',o?:{willReadFrequently:boolean})=>WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D).call(canvas,'2d',{willReadFrequently:true});}catch{return canvas.getContext('2d');}}
function discard(path:string){if(path)try{const fs=wx.getFileSystemManager();if(typeof fs.unlink==='function')nativeEffect(fail=>fs.unlink({filePath:path,success:()=>{},fail}),'camera-cleanup');else fs.unlinkSync(path);}catch{}}
async function nativeFrame(canvas:WechatMiniprogram.Canvas,width:number,height:number,quality:number,current:()=>boolean){
 let path='',accepting=true,acknowledged=false;
 try{
  path=await nativeDeadline<string>((success,fail)=>wx.canvasToTempFilePath({canvas,width,height,destWidth:width,destHeight:height,fileType:'jpg',quality,success:r=>{if(accepting&&!acknowledged){acknowledged=true;path=r.tempFilePath;success(path);}else if(r.tempFilePath!==path||!accepting)discard(r.tempFilePath);},fail}),15000,'取景画面编码尚未完成，可重新开启。','camera-export');
  if(!current())throw Error('取景已停止');
  const image=await nativeDeadline<ArrayBuffer>((success,fail)=>wx.getFileSystemManager().readFile({filePath:path,success:r=>typeof r.data==='string'?fail(Error('取景数据格式无效')):success(r.data),fail}),15000,'取景画面尚未读取，可重新开启。','camera-read');
  if(!current())throw Error('取景已停止');
  const size=jpegDimensions(new Uint8Array(image),true);if(size.width!==width||size.height!==height)throw Error('取景画面尺寸不一致');
  return image;
 }finally{accepting=false;discard(path);}
}
function encodeWithCanvas(canvas:WechatMiniprogram.Canvas,frame:WechatMiniprogram.OnCameraFrameCallbackResult,width:number,height:number,quality:number,started:number,current:()=>boolean):CameraEncoding{
 if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
 let s=scratch.get(canvas);
 if(!s){const ctx=readbackContext(canvas);s={ctx,w:width,h:height,img:ctx.createImageData(width,height)};scratch.set(canvas,s);}
 else if(s.w!==width||s.h!==height){s.w=width;s.h=height;s.img=s.ctx.createImageData(width,height);s.xm=undefined;}
 const px=s.img,src=new Uint8Array(frame.data);
 if(width===frame.width&&height===frame.height)px.data.set(src);
 else if(le&&!((src.byteOffset|px.data.byteOffset|src.byteLength|px.data.byteLength)&3)){
  if(!s.xm||s.sw!==frame.width){const xm=new Int32Array(width);for(let x=0;x<width;x++)xm[x]=Math.floor(x*frame.width/width);s.xm=xm;s.sw=frame.width;}
  const s32=new Uint32Array(frame.data),d32=new Uint32Array(px.data.buffer,px.data.byteOffset,width*height),xm=s.xm;
  for(let y=0;y<height;y++){const sr=Math.floor(y*frame.height/height)*frame.width,dr=y*width;for(let x=0;x<width;x++)d32[dr+x]=s32[sr+xm[x]]|0xff000000;}
 }else for(let y=0;y<height;y++)for(let x=0;x<width;x++){const f=(Math.floor(y*frame.height/height)*frame.width+Math.floor(x*frame.width/width))*4,t=(y*width+x)*4;px.data[t]=src[f];px.data[t+1]=src[f+1];px.data[t+2]=src[f+2];px.data[t+3]=255;}
 s.ctx.putImageData(px,0,0);
 if(typeof wx.canvasToTempFilePath==='function'&&typeof wx.getFileSystemManager==='function'&&typeof wx.getFileSystemManager().readFile==='function'){const task=nativeFrame(canvas,width,height,quality,current),prepareMs=Math.max(0,Date.now()-started);return task.then(image=>({image,width,height,prepareMs,encodeMs:Math.max(0,Date.now()-started),native:true,encoder:'native-async'})).finally(()=>encoding.delete(canvas));}
 const data=canvas.toDataURL('image/jpeg',quality);if(!/^data:image\/(jpeg|png);base64,/.test(data))throw Error('取景编码不可用');
 const image=wx.base64ToArrayBuffer(data.slice(data.indexOf(',')+1));encoding.delete(canvas);return {image,width,height,prepareMs:Math.max(0,Date.now()-started),encodeMs:Math.max(0,Date.now()-started),native:false,encoder:'sync-fallback'};
}
export function encodeCameraFrame(canvas:WechatMiniprogram.Canvas,frame:WechatMiniprogram.OnCameraFrameCallbackResult,quality:number,maxSide=0,current:()=>boolean=()=>true):CameraEncoding|undefined{
 if(encoding.has(canvas)||!current())return;encoding.add(canvas);const started=Date.now();
 try{
  const scale=maxSide?Math.min(1,maxSide/Math.max(frame.width,frame.height)):1,width=Math.max(1,Math.round(frame.width*scale)),height=Math.max(1,Math.round(frame.height*scale));
  const epoch=encoderEpoch,valid=()=>epoch===encoderEpoch&&current();
  const workerTask=encodeFrameWithWorker(frame,width,height,quality,valid);
  if(workerTask){
   const prepareMs=Math.max(0,Date.now()-started);
   return workerTask.then(image=>{encoding.delete(canvas);if(!valid())throw Error('取景已停止');return {image,width,height,prepareMs,encodeMs:Math.max(0,Date.now()-started),native:true,encoder:'worker-jpeg'};},err=>{
    if(!valid()||frame.data.byteLength<frame.width*frame.height*4){encoding.delete(canvas);throw err;}
    try{
     const fallback=encodeWithCanvas(canvas,frame,width,height,quality,Date.now(),valid);
     return fallback instanceof Promise?fallback:Promise.resolve(fallback);
    }catch(fallbackErr){encoding.delete(canvas);throw fallbackErr;}
   });
  }
  return encodeWithCanvas(canvas,frame,width,height,quality,started,valid);
 }catch(error){encoding.delete(canvas);throw error;}
}
