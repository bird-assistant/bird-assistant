import {nativeDeadline,nativeEffect} from './native-deadline';
import {jpegDimensions} from './jpeg-dimensions';
export interface EncodedCameraFrame {image:ArrayBuffer;width:number;height:number;prepareMs?:number;encodeMs?:number;native?:boolean;}
export type CameraEncoding=EncodedCameraFrame|Promise<EncodedCameraFrame>;
const encoding=new WeakSet<object>();
const prepared=new WeakMap<object,{width:number;height:number;context:WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D;pixels:WechatMiniprogram.ImageData}>();
export const cameraEncoding=(canvas:object)=>encoding.has(canvas);
/** Native Canvas may ignore the readback hint. */
export function readbackContext(canvas:WechatMiniprogram.Canvas){try{return (canvas.getContext as (kind:'2d',options?:{willReadFrequently:boolean})=>WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D).call(canvas,'2d',{willReadFrequently:true});}catch{return canvas.getContext('2d');}}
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
/** One canvas owner, no queue. Native JPEG export yields instead of blocking a frame callback. */
export function encodeCameraFrame(canvas:WechatMiniprogram.Canvas,frame:WechatMiniprogram.OnCameraFrameCallbackResult,quality:number,maxSide=0,current:()=>boolean=()=>true):CameraEncoding|undefined{
 if(encoding.has(canvas)||!current())return;encoding.add(canvas);const started=Date.now();
 try{
  const scale=maxSide?Math.min(1,maxSide/Math.max(frame.width,frame.height)):1,width=Math.max(1,Math.round(frame.width*scale)),height=Math.max(1,Math.round(frame.height*scale));
  const resized=canvas.width!==width||canvas.height!==height;if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
  let cache=prepared.get(canvas);if(!cache||resized||cache.width!==width||cache.height!==height){const context=readbackContext(canvas);cache={width,height,context,pixels:context.createImageData(width,height)};prepared.set(canvas,cache);}
  const {context,pixels}=cache,source=new Uint8Array(frame.data);
  if(width===frame.width&&height===frame.height)pixels.data.set(source);
  else for(let y=0;y<height;y++)for(let x=0;x<width;x++){const from=(Math.floor(y*frame.height/height)*frame.width+Math.floor(x*frame.width/width))*4,to=(y*width+x)*4;pixels.data[to]=source[from];pixels.data[to+1]=source[from+1];pixels.data[to+2]=source[from+2];pixels.data[to+3]=255;}
  context.putImageData(pixels,0,0);
  if(typeof wx.canvasToTempFilePath==='function'&&typeof wx.getFileSystemManager==='function'&&typeof wx.getFileSystemManager().readFile==='function'){const task=nativeFrame(canvas,width,height,quality,current),prepareMs=Math.max(0,Date.now()-started);return task.then(image=>({image,width,height,prepareMs,encodeMs:Math.max(0,Date.now()-started),native:true})).finally(()=>encoding.delete(canvas));}
  const data=canvas.toDataURL('image/jpeg',quality);if(!/^data:image\/(jpeg|png);base64,/.test(data))throw Error('取景编码不可用');
  const image=wx.base64ToArrayBuffer(data.slice(data.indexOf(',')+1));encoding.delete(canvas);return {image,width,height,prepareMs:Math.max(0,Date.now()-started),encodeMs:Math.max(0,Date.now()-started),native:false};
 }catch(error){encoding.delete(canvas);throw error;}
}
