import {businessOrigin} from './vision-network';
import {nativeDeadline,nativeOperation} from './native-deadline';
import {jpegPreview,privateJpegFile,requestPhotoBytes,ObservationPhoto} from './observation-photo';

export function imageUrl(path?:string){return path?.startsWith('/api/v1/community'+'/publications/')?businessOrigin()+path:'';}

/** Only public, server-redacted publication images. Never expose an upload or private file URL. */
export function publishedPhotoUrl(value:string):string {
  const origin=businessOrigin(),path=value.startsWith(origin)?value.slice(origin.length):value;
  if(!/^\/api\/v1\/community\/publications\/[a-zA-Z0-9_-]{1,128}\/(?:photo|photos\/[0-8])$/.test(path))throw new Error('这张图片暂不提供保存，请从公开帖子重新打开。');
  return origin+path;
}
export async function readPublishedPhoto(value:string){
  const reply=await requestPhotoBytes(publishedPhotoUrl(value));
  if(reply.statusCode!==200)throw new Error('公开照片暂不可用。');
  return jpegPreview(reply.data);
}

function checkStatus(status:number){
  if(status===404||status===403)throw new Error('图片已撤回或暂不可见，未保存到相册。');
  if(status!==200)throw new Error('图片下载未完成，请稍后重试。');
}

async function albumCopy(value:string):Promise<ObservationPhoto>{
  const url=publishedPhotoUrl(value);
  let file:{statusCode:number;tempFilePath:string};
  try{
    file=await nativeDeadline<typeof file>((success,fail)=>wx.downloadFile({url,timeout:12000,success,fail}),14000,'公开照片下载超时。');
  }catch(error){
    if(/cancel|abort/i.test(String((error as {errMsg?:string})?.errMsg||error)))throw Error('已取消下载。');
    // Same redacted endpoint and validation as the viewer. Never retry an HTTP denial.
    const reply=await requestPhotoBytes(url);
    checkStatus(reply.statusCode);
    return privateJpegFile(reply.data);
  }
  checkStatus(file.statusCode);
  const path=file.tempFilePath;
  if(!path)throw new Error('图片下载未完成，请稍后重试。');
  return {path,release(){try{wx.getFileSystemManager().unlink({filePath:path,success:()=>{},fail:()=>{}});}catch{}}};
}
export async function savePublishedPhoto(value:string):Promise<void>{
  const copy=await albumCopy(value);
  try{
    await nativeOperation<void>((resolve,fail)=>wx.saveImageToPhotosAlbum({filePath:copy.path,success:()=>resolve(),fail}),'相册保存未完成。');
  }catch(error){
    const message=String((error as {errMsg?:string})?.errMsg||error);
    throw new Error(/auth deny|authorize|permission|授权|拒绝/i.test(message)?'尚未允许保存照片，可在微信设置中开启相册权限后重试。':'相册保存未完成，图片仍可查看。');
  }finally{copy.release?.();}
}
