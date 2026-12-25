import {nativeDeadline} from '../../services/native-deadline';
type Group={id:string;label:string;files:number;bytes:number;sizeLabel:string};
const categories=[['originals','原稿与本机素材'],['reading','收到的整本与阅读资料'],['backups','备份与整本文件'],['outputs','成品与画布输出'],['previews','手帐缩略图'],['public','公开参考与展示缓存'],['recycle','素材与整本回收站'],['other','其他与未归类文件']];
const detail=[['runtimeLogs','运行日志目录'],['drafts','帖子草稿素材'],['recovery','恢复与导入文件'],['mediaWork','媒体处理文件'],['papers','纸张与外观素材'],['saved','微信另存的素材'],['privatePreview','本机照片预览']];
const MAX_FILES=20000;
function category(path:string,root:string){
 if(!path.startsWith(root+'/'))return /^(?:wxfile|https?):\/\/store[\/_]/.test(path)?'saved':'other';
 const relative=path.slice(root.length+1).replace(/^yuji1_[\w.-]+\//,''),p=relative.replace(/^bird-assistant-originals\//,'');
 if(/^(forum-storage\/[^/]+\/recycle|journal-storage-v1\/recycle|received-books-v1\/later|journal-trash-v1)\//.test(p))return 'recycle';
 if(/^(exports|readonly-exports|clip-transfers|book-post-transfer)\//.test(p)||/^reading-backups-v1\/exports\//.test(p))return 'backups';
 if(/^(received-books-v1|online-books|reading-backups-v1)\//.test(p))return 'reading';
 if(/^miniprogramLog(?:\/|$)/i.test(relative))return 'runtimeLogs';
 if(/^bird-post-draft\//.test(relative))return 'drafts';
 if(/^(capture-recovery-v1|restored-observations)\//.test(relative))return 'recovery';
 if(/^(bird-(post-clips|post-photos|studio)-temp\/|bird-loop-)/.test(relative))return 'mediaWork';
 if(/^(journal-presets-v1|bird-assistant-appearance)\//.test(relative))return 'papers';
 if(/^bird-private-photo-previews\//.test(relative))return 'privatePreview';
 if(/^journal-previews\//.test(relative))return 'previews';
 if(/^(display-media-cache|guide-photo-cache-v1)\//.test(relative))return 'public';
 if(/^journal-exports\//.test(relative)||/^canvas-[\w-]+\.(png|jpg)$/.test(relative))return 'outputs';
 if(relative.startsWith('bird-assistant-originals/'))return 'originals';
 return 'other';
}
const label=(bytes:number)=>bytes<1024?bytes+' B':bytes<1048576?(bytes/1024).toFixed(1)+' KiB':(bytes/1048576).toFixed(2)+' MiB';
/** On demand, bounded, read-only and device-wide. Only fixed aggregate rows reach setData. */
export async function fileStorageInfo(current:()=>boolean=()=>true){
 const alive=()=>{if(!current())throw Error('文件统计已暂停，可重新查看。');};alive();
 const fs=wx.getFileSystemManager(),root=wx.env?.USER_DATA_PATH;if(!root)throw Error('文件目录读取失败。');
 const results=await Promise.all([
  nativeDeadline<unknown>((resolve,reject)=>fs.stat({path:root,recursive:true,success:resolve,fail:reject}),8000,'文件目录统计超时。'),
  nativeDeadline<unknown>((resolve,reject)=>fs.getSavedFileList({success:resolve,fail:reject}),8000,'已保存文件统计超时。')
 ].map(job=>job.then(value=>({ok:true,value}),()=>({ok:false,value:null}))));alive();
 const known=new Map<string,number>();let partial=false,readable=0,visited=0;
 for(let source=0;source<results.length;source++){
  const result=results[source],value=result.value as any,rows=source===0?value?.stats:value?.fileList;
  if(!result.ok||!Array.isArray(rows)){partial=true;continue;}readable++;
  for(const row of rows){
   alive();if(++visited>MAX_FILES){partial=true;break;}if(visited%128===0){await new Promise<void>(resolve=>setTimeout(resolve,0));alive();}
   let path:unknown,size:unknown;
   try{if(source===0){if(typeof row?.stats?.isFile!=='function')throw Error();if(!row.stats.isFile())continue;path=row.path;size=row.stats.size;}else{path=row?.filePath;size=row?.size;}}catch{partial=true;continue;}
   if(typeof path!=='string'||!path||path.includes('\\')||/[\x00-\x1f]/.test(path)||path.split('/').some(s=>s==='.'||s==='..')||!Number.isSafeInteger(size)||(size as number)<0){partial=true;continue;}
   let filePath=path;
   // Recursive stat may return "/folder/name" under the native usr root.
   // Normalize only for accounting. Never use these paths for file operations.
   const nativeRoot=/^(?:(?:https?|wxfile):\/\/usr|\/usr)$/.test(root);
   if(nativeRoot){
    filePath=path.replace(/^(?:(?:https?|wxfile):\/\/usr|\/usr)\//,root+'/').replace(/^(?:wxfile|https?):\/\/store([\/_])/,'wxfile://store$1');
   }
   if(source===0&&!filePath.startsWith(root+'/')){
    if(filePath.includes('://')||filePath.startsWith('//')||(!nativeRoot&&filePath.startsWith('/'))){partial=true;continue;}
    filePath=root+'/'+filePath.replace(/^\//,'');
   }
   if(source===1&&!filePath.startsWith('/')&&!/^\w+:\/\//.test(filePath)){partial=true;continue;}
   const old=known.get(filePath);if(old!==undefined){if(old!==size)partial=true;continue;}known.set(filePath,size as number);
  }
 }
 if(!readable)throw Error('文件占用读取失败，请稍后重试。');alive();
 const groups:Group[]=categories.concat(detail).map(row=>({id:row[0],label:row[1],files:0,bytes:0,sizeLabel:'0 B'}));let bytes=0;
 known.forEach((size,path)=>{if(!Number.isSafeInteger(bytes+size)){partial=true;return;}const group=groups.find(g=>g.id===category(path,root))!;group.files++;group.bytes+=size;bytes+=size;});
 for(const group of groups)group.sizeLabel=label(group.bytes);
 return {files:groups.reduce((n,g)=>n+g.files,0),bytes,mebibytes:Math.round(bytes/1048576*100)/100,partial,groups:groups.filter((g,i)=>i<categories.length||g.files>0)};
}
