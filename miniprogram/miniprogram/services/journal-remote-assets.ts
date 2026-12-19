import {journalAssets,journalFontFiles} from './journal-assets-index';
import {nativeDeadline} from './native-deadline';
import {businessOrigin} from './vision-network';

async function verifyFile(path:string,entry:[number,string]){
  const fs=wx.getFileSystemManager();
  const info=await nativeDeadline<WechatMiniprogram.GetFileInfoSuccessCallbackResult>(
    (resolve,reject)=>fs.getFileInfo({filePath:path,digestAlgorithm:'sha256',success:resolve,fail:reject}),
    8000,'手帐素材校验超时，请重试。','journal-asset-verify');
  if(info.size!==entry[0]||info.digest.toLowerCase()!==entry[1])throw new Error('手账素材下载不完整，请重试。');
}

async function withDownload<T>(name:string, entry:[number,string], consume:(temporary:string)=>Promise<T>|T){
  const fs=wx.getFileSystemManager();
  const url=businessOrigin()+'/journal-assets/v1/'+entry[1]+'-'+name;
  const result=await nativeDeadline<WechatMiniprogram.DownloadFileSuccessCallbackResult>(
    (resolve,reject)=>wx.downloadFile({url,timeout:25000,success:resolve,fail:reject}),
    27000,'手账素材下载超时，请重试。','journal-asset-download');
  const temporary=result.tempFilePath;
  try{
    if(result.statusCode!==200||!temporary)throw new Error(`手帐素材下载失败（HTTP ${result.statusCode}）。`);
    await verifyFile(temporary,entry);
    return await consume(temporary);
  }finally{
    if(temporary)try{fs.unlinkSync(temporary);}catch{}
  }
}

export function previewRemotePaper(name:string){
  return withDownload(name,journalAssets[name],temporary=>nativeDeadline<string>((resolve,reject)=>
    wx.getFileSystemManager().readFile({filePath:temporary,encoding:'base64',success:r=>resolve('data:image/jpeg;base64,'+r.data),fail:reject}),
    6000,'纸笺预览加载超时。','journal-paper-preview'));
}

export function downloadJournalPaper(name:string,folder:string){
  const fs=wx.getFileSystemManager();
  return withDownload(name,journalAssets[name],temporary=>{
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

export function journalFontFile(root:string,family:string,part:number){
  const entry=journalFontFiles[root][part];
  const extension=root==='typography'?'otf':'ttf';
  const name=`${family}S${part}.${extension}`;
  const fileName=entry[1]+'-'+name;
  return {entry,extension,name,path:wx.env.USER_DATA_PATH+'/journal-font-files/'+fileName,
    url:businessOrigin()+'/journal-assets/v1/'+fileName};
}

export function readJournalFontFile(file:ReturnType<typeof journalFontFile>){
  const fs=wx.getFileSystemManager();
  const read=(path:string)=>nativeDeadline<string>((resolve,reject)=>fs.readFile({filePath:path,encoding:'base64',success:result=>{
    if(typeof result.data==='string'&&result.data.length===4*Math.ceil(file.entry[0]/3))resolve(result.data);
    else reject(new Error('字体缓存读取不完整。'));
  },fail:reject}),12000,'字体缓存读取超时。','journal-font-read');
  return (async()=>{
    try{fs.accessSync(file.path);await verifyFile(file.path,file.entry);return await read(file.path);}catch{}
    return withDownload(file.name,file.entry,async temporary=>{
      const data=await read(temporary);
      const pending=file.path+'.pending';
      try{
        fs.mkdirSync(wx.env.USER_DATA_PATH+'/journal-font-files',true);
        fs.copyFileSync(temporary,pending);
        fs.renameSync(pending,file.path);
      }catch{try{fs.unlinkSync(pending);}catch{}}
      return data;
    });
  })();
}
