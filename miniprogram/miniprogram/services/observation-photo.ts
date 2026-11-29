import {nativeDeadline} from './native-deadline';

export type ObservationPhoto={path:string;release?:()=>void;inlinePreview?:()=>string};

export function requestPhotoBytes(url:string,header?:Record<string,string>){
  return nativeDeadline<{statusCode:number;data:ArrayBuffer}>((resolve,reject)=>
    wx.request<ArrayBuffer>({url,header,responseType:'arraybuffer',dataType:'text',timeout:12000,success:resolve,
      fail:()=>reject(new Error('照片下载中断，请检查网络后重试。'))}),
  14000,'观察照片读取超时。');
}

const activePreviews=new Set<string>();
let fileSequence=0;
const previewDirectory=()=>wx.env.USER_DATA_PATH+'/bird-private-photo-previews';

function removePreview(path:string){
  try{wx.getFileSystemManager().unlinkSync(path);}catch{}
  activePreviews.delete(path);
}

export function clearPrivatePreviews(){
  for(const path of activePreviews)removePreview(path);
}

export function privateJpegFile(data:ArrayBuffer):ObservationPhoto{
  const bytes=new Uint8Array(data);
  if(bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217){
    throw new Error('下载的照片不完整，请重新加载。');
  }
  const files=wx.getFileSystemManager(),directory=previewDirectory();
  const basename=Date.now().toString(36)+'-'+(++fileSequence).toString(36)+'.jpg',path=directory+'/'+basename;
  try{
    try{files.accessSync(directory);}catch{files.mkdirSync(directory,true);}
    for(const name of files.readdirSync(directory)){
      const previous=directory+'/'+name;
      if(/^[a-z0-9]+-[a-z0-9]+\.jpg$/.test(name)&&!activePreviews.has(previous))removePreview(previous);
    }
    files.writeFileSync(path,data);
    activePreviews.add(path);
  }catch{
    removePreview(path);
    throw new Error('微信未能写入照片预览，请检查手机存储空间后重试。');
  }
  const size=bytes.byteLength;
  return {
    path,
    release(){if(activePreviews.has(path))removePreview(path);},
    inlinePreview(){
      if(size>384*1024||!activePreviews.has(path))return '';
      const base64=files.readFileSync(path,'base64');
      return typeof base64==='string'&&base64.length===4*Math.ceil(size/3)?'data:image/jpeg;base64,'+base64:'';
    }
  };
}

export function jpegPreview(data:ArrayBuffer):ObservationPhoto{
  const bytes=new Uint8Array(data);
  if(bytes[0]!==255||bytes[1]!==216)throw new Error('未能读取观察照片。');
  const path=wx.createBufferURL(bytes);
  return {path,release:()=>wx.revokeBufferURL(path)};
}
