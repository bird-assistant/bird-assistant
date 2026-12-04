import {journalAssets} from './journal-assets-index';
import {nativeDeadline} from './native-deadline';
import {businessOrigin} from './vision-network';

async function withDownload(name:string, install:(temporary:string)=>Promise<void>|void){
  const entry=journalAssets[name], bytes=entry[0], digest=entry[1];
  const fs=wx.getFileSystemManager();
  const url=businessOrigin()+'/journal-assets/v1/'+digest+'-'+name;
  const result=await nativeDeadline<WechatMiniprogram.DownloadFileSuccessCallbackResult>(
    (resolve,reject)=>wx.downloadFile({url,timeout:25000,success:resolve,fail:reject}),
    27000,'手账素材下载超时，请重试。','journal-asset-download');
  const temporary=result.tempFilePath;
  try{
    if(result.statusCode!==200||!temporary)throw new Error('手账素材下载失败，请重试。');
    const info=await nativeDeadline<WechatMiniprogram.GetFileInfoSuccessCallbackResult>(
      (resolve,reject)=>fs.getFileInfo({filePath:temporary,digestAlgorithm:'sha256',success:resolve,fail:reject}),
      8000,'手账素材校验超时，请重试。','journal-asset-verify');
    if(info.size!==bytes||info.digest.toLowerCase()!==digest)throw new Error('手账素材下载不完整，请重试。');
    await install(temporary);
  }finally{
    if(temporary)try{fs.unlinkSync(temporary);}catch{}
  }
}

export function downloadJournalPaper(name:string,folder:string){
  const fs=wx.getFileSystemManager();
  return withDownload(name,temporary=>{
    const target=folder+'/'+name, pending=target+'.pending';
    fs.mkdirSync(folder,true);
    try{
      fs.copyFileSync(temporary,pending);
      fs.renameSync(pending,target);
    }finally{try{fs.unlinkSync(pending);}catch{}}
  });
}

export function journalFontFolder(root:string){
  return wx.env.USER_DATA_PATH+'/journal-fonts-v1/'+root+'-'+journalAssets[root+'.zip'][1].slice(0,16);
}

const installing=new Map<string,Promise<void>>();
export function installJournalFont(root:string){
  const existing=installing.get(root);
  if(existing)return existing;
  const fs=wx.getFileSystemManager(), folder=journalFontFolder(root);
  const job=withDownload(root+'.zip',async temporary=>{
    const staging=folder+'.pending-'+Date.now().toString(36);
    fs.mkdirSync(staging,true);
    try{
      await nativeDeadline<void>((resolve,reject)=>fs.unzip({zipFilePath:temporary,targetPath:staging,success:()=>resolve(),fail:reject}),
        15000,'字体解压超时，请重试。','journal-font-unzip');
      try{fs.accessSync(folder);fs.rmdirSync(folder,true);}catch{}
      fs.renameSync(staging,folder);
    }finally{try{fs.rmdirSync(staging,true);}catch{}}
  }).finally(()=>installing.delete(root));
  installing.set(root,job);
  return job;
}
