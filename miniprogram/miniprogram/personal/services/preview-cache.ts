import {spaceStorage,userRoot} from '../../services/local-space';
import {readJournals} from '../../services/journal-model';
import {readPostDrafts} from '../../services/post-draft';
import {localRepository} from '../../services/repository';
import {getDraft} from '../../services/community';
import {disposableFileReferences,journalCacheKey} from '../../services/local-file-references';
import {isJournalOutputActive} from '../../services/journal-output-storage';

export interface PreviewCacheInfo {files:number;kilobytes:number;entries:number;protectedFiles:number;}
function snapshot(){
  // Validate the authoritative collections before removing any disposable cache.
  // Raw manifests below also protect older complete drafts hidden by a recovery.
  const journals=readJournals();readPostDrafts();localRepository().list();localRepository().profile();
  const references=disposableFileReferences([journals,getDraft()]),cacheKeys=references.keys.filter(journalCacheKey);
  const folder=userRoot()+'/journal-previews',prefix=folder+'/';
  const fs=wx.getFileSystemManager();let names:string[]=[];
  try{names=fs.readdirSync(folder);}catch(error){if(!/no such file|not exist|ENOENT/i.test(String((error as {errMsg?:string})?.errMsg||error)))throw new Error('预览缓存目录暂不能读取，请稍后重试。');}
  const files:Array<{path:string;size:number}>=[];let protectedFiles=0;
  for(const name of names){
    if(!/^(?:[^/\\\0]+\.png|cover-[\w-]+\.jpg)$/i.test(name)||name==='.'||name==='..')continue;
    const path=prefix+name,stat=fs.statSync(path) as WechatMiniprogram.Stats;if(!stat.isFile())continue;
    if(references.has(path)||isJournalOutputActive(path)){protectedFiles++;continue;}
    files.push({path,size:stat.size});
  }
  references.confirm();return {fs,files,cacheKeys,protectedFiles,references};
}
export function previewCacheInfo():PreviewCacheInfo{
  const {files,cacheKeys,protectedFiles}=snapshot();return {files:files.length,kilobytes:Math.ceil(files.reduce((total,file)=>total+file.size,0)/1024),entries:cacheKeys.length,protectedFiles};
}
/** Only legacy PNGs, named cover JPEGs and their rebuildable index are owned here. */
export function clearPreviewCache(){
  const {fs,files,cacheKeys,protectedFiles,references}=snapshot();let removed=0,failed=0;
  // Drop the index first so a failed unlink can only leave an orphan, never a broken row.
  for(const key of cacheKeys)try{spaceStorage.removeStorageSync(key);}catch{failed++;}
  references.confirm();if(!failed)for(const file of files)try{if(isJournalOutputActive(file.path))continue;fs.unlinkSync(file.path);removed++;}catch{failed++;}
  return {removed,failed,protectedFiles};
}
