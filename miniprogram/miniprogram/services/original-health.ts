import {nativeDeadline} from './native-deadline';

/** Diagnose the exact local reference without rewriting it, reading the whole file or logging its name. */
export async function originalHealth(path:string):Promise<string>{
  if(!path)return '记录中没有原图路径。';
  let stage='文件';
  try{
    const fs=wx.getFileSystemManager();
    const stat=await nativeDeadline<{size:number}>((success,fail)=>fs.getFileInfo({filePath:path,success,fail}),4500,'检查超时');
    if(stat.size===0)return '本机原图为空文件。请保留这条记录。';
    stage='读取';
    await nativeDeadline((done,fail)=>fs.readFile({filePath:path,position:0,length:1,success:()=>done(true),fail}),4500,'读取超时');
    stage='解码';
    await nativeDeadline((done,fail)=>wx.getImageInfo({src:path,success:()=>done(true),fail}),6000,'解码超时');
    return '原图可读取，页面显示失败。可重试或查看原图。';
  }catch(error){
    const reason=String((error as {errMsg?:string})?.errMsg||error);
    if(/no such file|not found|does not exist|ENOENT|不存在/i.test(reason))return '未找到本机原图。请保留记录并检查手机相册。';
    if(/超时|timed? ?out/i.test(reason))return '原图检查超时，请稍后重试。';
    if(/denied|permission|EACCES|权限/i.test(reason))return '暂时没有权限读取本机原图。';
    return stage==='解码'?'原图可读取，但无法解码。请检查格式或文件完整性。':'暂时无法读取本机原图，请保留记录后重试。';
  }
}
