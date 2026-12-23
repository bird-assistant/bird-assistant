import {backingPng} from './canvas-png';
import {retainJournalOutput,withJournalQuotaRecovery} from './journal-output-storage';
import {nativeDeadline} from './native-deadline';
/** Canvas 2D uses decoded images, never page-relative draw commands. */
export function canvasImagePath(path:string):string {
  return /^(?:\.\/)?assets\//.test(path) ? '/'+path.replace(/^\.\//,'') : path;
}

export function deadline<T>(operation:Promise<T>,message:string,milliseconds=12000):Promise<T> {
  return new Promise<T>((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error(message)),milliseconds);
    operation.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
  });
}

export function getCanvas(page:WechatMiniprogram.Page.TrivialInstance|WechatMiniprogram.Component.TrivialInstance,selector:string,width:number,height:number):Promise<WechatMiniprogram.Canvas> {
  return deadline(new Promise<WechatMiniprogram.Canvas>((resolve,reject)=>{
    const query=()=>wx.createSelectorQuery().in(page).select(selector).fields({node:true,size:true}).exec(results=>{
      const canvas=(results[0] as {node?:WechatMiniprogram.Canvas}|undefined)?.node;
      if(!canvas){reject(new Error('画布未就绪，请重试。'));return;}
      canvas.width=width;canvas.height=height;resolve(canvas);
    });
    const sizes:Record<string,string>={'#journal-share-preview-export':'journalSharePreview','#journal-export':'journalExport','#journal-thumbnail-export':'journalThumbnailExport','#book-export':'bookExport','#post-journal-export':'postJournalExport'},key=sizes[selector];
    if(key&&typeof page.setData==='function'){page.setData({[key+'Width']:width,[key+'Height']:height});if(wx.nextTick)wx.nextTick(query);else query();}else query();
  }),'画布初始化超时，请重试。');
}

// Only the release build hosts these built-in decorations. Never download
// authored paths, personal photos or arbitrary URLs on behalf of a journal.
const artFiles=new Map<string,Promise<string>>();
async function canvasArt(source:string) {
  if(!/^https:\/\/api\.auroraliu\.cn:8080\/journal-assets\/v1\/ui-[a-f0-9]{16}\/(?:journal|field)\/assets\/(?:decorations|textures|badges|badges-v2)\/[a-z0-9-]+\.png$/.test(source))return source;
  const pending=artFiles.get(source);
  if(pending)return pending;
  const job=nativeDeadline<string>((resolve,reject)=>wx.getImageInfo({
    src:source,success:info=>info.path?resolve(info.path):reject(Error('未能读取内置素材。')),fail:reject
  }),10000,'内置素材下载超时，请联网后重试。','canvas-art');
  artFiles.set(source,job);
  try{return await job;}catch(error){artFiles.delete(source);throw error;}
}

export async function loadCanvasImage(canvas:WechatMiniprogram.Canvas,source:string,timeout=12000):Promise<WechatMiniprogram.Image> {
  const path=source.startsWith('https://')?await canvasArt(source):source;
  return deadline(new Promise<WechatMiniprogram.Image>((resolve,reject)=>{
    const image=canvas.createImage();
    image.onload=()=>resolve(image);
    image.onerror=()=>{artFiles.delete(source);reject(new Error('有素材读取失败，导出中断。'));};
    image.src=canvasImagePath(path);
  }),'图片读取超时，导出失败。',timeout);
}

export async function exportCanvas(canvas:WechatMiniprogram.Canvas,purpose:'document'|'marker'='document'):Promise<string> {
  // The map owns short-lived markers. Never allocate a persistent journal PNG or
  // evict a user's generated files just to draw a count on the map.
  if(purpose==='marker')return nativeDeadline<string>((resolve,reject)=>wx.canvasToTempFilePath({
    canvas,width:canvas.width,height:canvas.height,destWidth:canvas.width,destHeight:canvas.height,fileType:'png',
    success:r=>r.tempFilePath?resolve(r.tempFilePath):reject(Error('地图图标为空')),fail:reject
  }),6000,'地图图标生成超时','map-icon');
  try{const path=await backingPng(canvas);if(path)return path;}catch(error){console.warn('[Bird Assistant] backing PNG unavailable; checking native export',error instanceof Error?error.message:'native export');}
  return withJournalQuotaRecovery(()=>nativeDeadline<string>((resolve,reject)=>wx.canvasToTempFilePath({
    canvas,width:canvas.width,height:canvas.height,destWidth:canvas.width,destHeight:canvas.height,fileType:'png',
    success:r=>resolve(retainJournalOutput(r.tempFilePath)),fail:error=>{console.warn('[Bird Assistant] canvas export failed',error);const failure=new Error('图片导出失败，请重试。') as Error&{errMsg?:string};failure.errMsg=error?.errMsg;reject(failure);}
  }),12000,'图片导出超时，请重试。','journal-export'));
}
