import {nativeDeadline} from './native-deadline';
type File={path:string;size:number};
/** Read on demand; only aggregate numbers cross setData, never the directory listing. */
export async function fileStorageInfo(){
 const fs=wx.getFileSystemManager(),root=wx.env.USER_DATA_PATH,known=new Map<string,number>();
 const results=await Promise.all([
  nativeDeadline<File[]>((resolve,reject)=>fs.stat({path:root,recursive:true,success:r=>{
   if(!Array.isArray(r.stats)){reject(new Error('文件目录暂不可读。'));return;}
   resolve(r.stats.filter(item=>item.stats.isFile()).map(item=>({path:item.path.startsWith(root+'/')?item.path:root+'/'+item.path.replace(/^\/+/,''),size:item.stats.size})));
  },fail:reject}),8000,'文件目录统计超时。'),
  nativeDeadline<File[]>((resolve,reject)=>fs.getSavedFileList({success:r=>resolve(r.fileList.map(item=>({path:item.filePath,size:item.size}))),fail:reject}),8000,'已保存文件统计超时。')
 ].map(job=>job.then(value=>({ok:true,value}),()=>({ok:false,value:[] as File[]}))));
 for(const result of results)if(result.ok)for(const file of result.value)if(Number.isFinite(file.size)&&file.size>=0)known.set(file.path,file.size);
 if(results.every(result=>!result.ok))throw new Error('文件占用暂未读取，可稍后重试。');
 return {files:known.size,mebibytes:Math.round([...known.values()].reduce((sum,size)=>sum+size,0)/1048576*100)/100,partial:results.some(result=>!result.ok)};
}
