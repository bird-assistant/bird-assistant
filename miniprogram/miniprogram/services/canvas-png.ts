import {userRoot} from './local-space';
import {nativeDeadline} from './native-deadline';
import {retainJournalOutput,discardJournalOutput,withJournalQuotaRecovery} from './journal-output-storage';
let sequence=0;
export function pngSize(bytes:Uint8Array){if(bytes.length<24||[137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].some((value,index)=>bytes[index]!==value))return null;const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);return {width:view.getUint32(16),height:view.getUint32(20)};}
/** Export the backing bitmap directly; hidden canvas CSS dimensions must never downsample it. */
export async function backingPng(canvas:WechatMiniprogram.Canvas){
  if(typeof canvas.toDataURL!=='function'||typeof wx.base64ToArrayBuffer!=='function'||!userRoot())return '';
  const value=canvas.toDataURL('image/png',1);if(typeof value!=='string'||!value.startsWith('data:image/png;base64,'))return '';
  const encoded=value.slice(22),header=pngSize(new Uint8Array(wx.base64ToArrayBuffer(encoded.slice(0,Math.ceil(24/3)*4))));
  if(!header||header.width!==canvas.width||header.height!==canvas.height)throw new Error('画布尺寸不符合高清导出要求。');
  const path=retainJournalOutput(userRoot()+'/canvas-'+Date.now().toString(36)+'-'+(++sequence).toString(36)+'.png');
  try{await withJournalQuotaRecovery(()=>nativeDeadline<void>((resolve,reject)=>wx.getFileSystemManager().writeFile({filePath:path,data:encoded,encoding:'base64',success:()=>resolve(),fail:reject}),12000,'画布保存超时。','canvas-png-save'),[path]);}catch(error){discardJournalOutput(path);throw error;}
  return path;
}
export async function verifyCapture(path:string,width:number,height:number){
  if(typeof wx.getImageInfo!=='function')return;
  const info=await nativeDeadline<WechatMiniprogram.GetImageInfoSuccessCallbackResult>((resolve,reject)=>wx.getImageInfo({src:path,success:resolve,fail:reject}),8000,'预览像素核验未完成','capture-verify');
  if(info.width<width||info.height<height)throw new Error('预览生成失败，请重试。');
  try{wx.setStorageSync('bird-assistant.capture-diagnostic.v1',{at:new Date().toISOString(),width:info.width,height:info.height,requestedWidth:width,requestedHeight:height});}catch{}
}
