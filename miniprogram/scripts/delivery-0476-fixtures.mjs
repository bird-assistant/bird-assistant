export const delivery076Kinds=['deviceStorageReady','deviceStoragePartial','deviceStorageEmpty','deviceStorageBusy','deviceStorageError','deviceStorageLarge','deviceStorageCacheBlocked'];
/** Aggregate rows come from the compiled implementation through controlled read-only wx responses. */
export async function delivery076Fixture(kind,defaults,module,width,height,window,project){
 const path='personal/settings/index',data={...defaults(path),view:'settings',pageTitle:'设置与缓存',identity:'ready',storageKB:736,cacheInfo:{files:14,kilobytes:486,entries:15,protectedFiles:2},guideCacheInfo:{files:6,kilobytes:2400}};
 const previous=global.wx,root='/controlled',owner='bird_'+'a'.repeat(32),files=['bird-assistant-originals/records-0.json','bird-assistant-originals/received-books-v1/received-one.birdjournal','bird-assistant-originals/exports/one.birdbackup','journal-exports/yuji-one.pdf','journal-previews/one.png','display-media-cache/one.jpg','bird-assistant-originals/forum-storage/'+owner+'/recycle/one.mp3','legacy-original.jpg'];
 try{
  global.wx={...previous,env:{USER_DATA_PATH:root},getFileSystemManager:()=>({stat:o=>kind==='deviceStoragePartial'?o.fail(Error('controlled unreadable directory')):o.success({stats:kind==='deviceStorageEmpty'?[]:files.map((path,i)=>({path,stats:{isFile:()=>true,size:kind==='deviceStorageLarge'?1234567890123:(i+1)*1048576}}))}),getSavedFileList:o=>o.success({fileList:kind==='deviceStoragePartial'?[{filePath:root+'/bird-assistant-originals/exports/one.birdbackup',size:3145728}]:[]})})};
  if(!['deviceStorageBusy','deviceStorageError','deviceStorageCacheBlocked'].includes(kind))data.fileStorage=await module('personal/services/file-storage-info').fileStorageInfo();
 }finally{global.wx=previous;}
 if(kind==='deviceStorageBusy')data.fileStorageBusy=true;
 if(kind==='deviceStorageError')data.fileStorageError='文件占用暂未读取，可稍后重试。';
 if(kind==='deviceStorageCacheBlocked'){data.cacheInfo=null;data.cacheError='原稿保护文件尚未写完，缓存继续保留。';}
 const p=project(path,data,width,height,'resizeProfile');return {path,data:p.data};
}
