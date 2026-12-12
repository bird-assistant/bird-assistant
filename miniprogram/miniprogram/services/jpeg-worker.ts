import {jpegDimensions} from './jpeg-dimensions';
const WORKER_PATH='workers/jpeg-encoder.js';
const le=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
type WorkerHandle=WechatMiniprogram.Worker&{onProcessKilled?:(cb:()=>void)=>void;onError?:(cb:(err:unknown)=>void)=>void;};
type WorkerMsg={id?:number;ok?:boolean;skipped?:boolean;jpeg?:unknown;width?:number;height?:number;motionSig?:number[]|null;error?:string;};
type Job={resolve:(m:WorkerMsg)=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>;};
export interface ChunkedEncodeResult {skipped?:boolean;image?:ArrayBuffer;width:number;height:number;motionSig?:number[];encodeMs:number;}
export interface ChunkedEncodeSession {pushStrip:(offset:number,chunk:ArrayBuffer,isFinal:boolean)=>boolean;abort:()=>void;result:Promise<ChunkedEncodeResult>;}
let worker:WorkerHandle|null=null,disabled=false,errs=0,seq=0,pendingId=0,pending:Job|null=null;
const xMaps=new Map<string,Int32Array>();

export function isIosCameraHost():boolean{
 try{const p=wx.getDeviceInfo?.()?.platform??wx.getSystemInfoSync?.()?.platform;return typeof p==='string'&&p.toLowerCase()==='ios';}catch{return false;}
}
function downscaleRgba(frame:WechatMiniprogram.OnCameraFrameCallbackResult,w:number,h:number):ArrayBuffer{
 if(w===frame.width&&h===frame.height)return frame.data.slice(0);
 const buf=new ArrayBuffer(w*h*4),dst=new Uint8Array(buf),src=new Uint8Array(frame.data);
 if(le&&!((src.byteOffset|dst.byteOffset|src.byteLength|dst.byteLength)&3)){
  const key=frame.width+'->'+w;let xm=xMaps.get(key);
  if(!xm){if(xMaps.size>=4)xMaps.clear();xm=new Int32Array(w);for(let x=0;x<w;x++)xm[x]=Math.floor(x*frame.width/w);xMaps.set(key,xm);}
  const s32=new Uint32Array(frame.data),d32=new Uint32Array(buf);
  for(let y=0;y<h;y++){const sr=Math.floor(y*frame.height/h)*frame.width,dr=y*w;for(let x=0;x<w;x++)d32[dr+x]=s32[sr+xm[x]]|0xff000000;}
 }else{
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const f=(Math.floor(y*frame.height/h)*frame.width+Math.floor(x*frame.width/w))*4,t=(y*w+x)*4;dst[t]=src[f];dst[t+1]=src[f+1];dst[t+2]=src[f+2];dst[t+3]=255;}
 }
 return buf;
}
function asArrayBuffer(v:unknown):ArrayBuffer|null{
 if(!v||typeof v!=='object')return null;
 if(v instanceof ArrayBuffer||Object.prototype.toString.call(v)==='[object ArrayBuffer]')return v as ArrayBuffer;
 if(ArrayBuffer.isView(v))return v.buffer.slice(v.byteOffset,v.byteOffset+v.byteLength) as ArrayBuffer;
 return null;
}
function validJpeg(raw:unknown,w:number,h:number):ArrayBuffer{
 const jpeg=asArrayBuffer(raw);if(!jpeg||!jpeg.byteLength)throw Error('worker-encode-failed');
 const bytes=new Uint8Array(jpeg),sz=jpegDimensions(bytes,true);
 if(sz.width!==w||sz.height!==h||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw Error('取景画面尺寸不一致');
 return jpeg;
}
function postMsg(h:WorkerHandle,msg:object,tr?:ArrayBuffer[]){
 const post=h.postMessage as (m:object,t?:ArrayBuffer[])=>void;
 if(tr)try{post.call(h,msg,tr);return;}catch{}
 post.call(h,msg);
}
function rejectPending(reason:string){const j=pending;pending=null;pendingId=0;if(j){clearTimeout(j.timer);j.reject(Error(reason));}}
function dropWorker(permanent:boolean){const h=worker;worker=null;if(permanent)disabled=true;rejectPending(permanent?'worker-unavailable':'worker-reset');if(h)try{h.terminate();}catch{}}
function ensureWorker():WorkerHandle|null{
 if(disabled||typeof wx==='undefined'||typeof wx.createWorker!=='function')return null;
 if(worker)return worker;
 const create=wx.createWorker as (path:string,opts?:{useExperimentalWorker?:boolean})=>WorkerHandle;
 let h:WorkerHandle;
 if(isIosCameraHost()){try{h=create(WORKER_PATH,{useExperimentalWorker:true});}catch{try{h=create(WORKER_PATH);}catch{disabled=true;return null;}}}
 else{try{h=create(WORKER_PATH);}catch{disabled=true;return null;}}
 if(!h||typeof h.postMessage!=='function'||typeof h.onMessage!=='function'){try{h?.terminate?.();}catch{}disabled=true;return null;}
 try{
  h.onMessage((raw:unknown)=>{
   if(worker!==h)return;
   const m=raw as WorkerMsg|null;
   if(!m||m.id!==pendingId||!pending)return;
   const j=pending;pending=null;pendingId=0;clearTimeout(j.timer);
   if(m.ok===true)j.resolve(m);else{errs++;j.reject(Error(m.error||'worker-encode-failed'));if(errs>=2)dropWorker(true);}
  });
  h.onProcessKilled?.(()=>{if(worker===h){worker=null;errs++;if(errs>=2)disabled=true;try{h.terminate();}catch{}rejectPending('worker-killed');}});
  h.onError?.(()=>{if(worker===h){errs++;dropWorker(errs>=2);}});
 }catch{disabled=true;try{h.terminate();}catch{}return null;}
 return worker=h;
}
export function warmJpegWorker(){ensureWorker();}
export function terminateJpegWorker(){const h=worker;worker=null;rejectPending('取景已停止');xMaps.clear();if(h)try{h.terminate();}catch{}}
export function resetJpegWorkerForTests(){terminateJpegWorker();disabled=false;errs=0;seq=0;}

export function encodeFrameWithWorker(frame:WechatMiniprogram.OnCameraFrameCallbackResult,w:number,h:number,quality:number,current:()=>boolean):Promise<ArrayBuffer>|null{
 const handle=ensureWorker();if(!handle||pending)return null;
 let rgba:ArrayBuffer;try{rgba=downscaleRgba(frame,w,h);}catch{return null;}
 const id=++seq;
 return new Promise<ArrayBuffer>((resolve,reject)=>{
  const timer=setTimeout(()=>{if(pendingId===id){errs++;dropWorker(errs>=2);}},10000);
  pendingId=id;
  pending={resolve:m=>{
   if(!current()){reject(Error('取景已停止'));return;}
   try{const jpeg=validJpeg(m.jpeg,w,h);errs=0;resolve(jpeg);}
   catch{reject(Error('worker-encode-failed'));if(++errs>=2)dropWorker(true);}
  },reject,timer};
  try{postMsg(handle,{type:'encode',id,rgba,width:w,height:h,quality},[rgba]);}
  catch{try{const cp=rgba.slice(0);postMsg(handle,{type:'encode',id,rgba:cp,width:w,height:h,quality},[cp]);}catch{errs++;dropWorker(errs>=2);}}
 });
}

export function beginChunkedWorkerEncode(opts:{width:number;height:number;quality:number;needMotion?:boolean},current:()=>boolean):ChunkedEncodeSession|null{
 const handle=ensureWorker();if(!handle||pending||!current())return null;
 const id=++seq,totalBytes=opts.width*opts.height*4;let encodeStarted=0,done=false;
 const result=new Promise<ChunkedEncodeResult>((resolve,reject)=>{
  const timer=setTimeout(()=>{if(pendingId===id){errs++;dropWorker(errs>=2);}},10000);
  pendingId=id;
  pending={resolve:m=>{
   done=true;if(!current()){reject(Error('取景已停止'));return;}
   const encodeMs=encodeStarted?Math.max(0,Date.now()-encodeStarted):0;
   if(m.skipped){errs=0;resolve({skipped:true,width:opts.width,height:opts.height,encodeMs});return;}
   try{const jpeg=validJpeg(m.jpeg,opts.width,opts.height);errs=0;resolve({image:jpeg,width:opts.width,height:opts.height,motionSig:Array.isArray(m.motionSig)?m.motionSig:undefined,encodeMs});}
   catch{reject(Error('worker-encode-failed'));if(++errs>=2)dropWorker(true);}
  },reject:e=>{done=true;reject(e);},timer};
 });
 return {
  result,
  abort(){if(!done){done=true;if(pendingId===id)rejectPending('取景已停止');}},
  pushStrip(offset:number,chunk:ArrayBuffer,isFinal:boolean):boolean{
   if(done||pendingId!==id||!current())return false;
   if(isFinal)encodeStarted=Date.now();
   try{postMsg(handle,{type:'encode-chunk',id,offset,totalBytes,width:opts.width,height:opts.height,quality:opts.quality,needMotion:!!opts.needMotion,final:isFinal,chunk},[chunk]);return true;}
   catch{errs++;dropWorker(errs>=2);return false;}
  }
 };
}
