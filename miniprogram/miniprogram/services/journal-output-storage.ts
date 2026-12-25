import {spaceStorage,userRoot} from './local-space';
import {notifyJournalChanges} from './journal-events';
import {readJournals} from './journal-model';
import {disposableFileReferences,journalCacheKey} from './local-file-references';
/** Disposable outputs have explicit names. Originals, backups and arbitrary user files are never candidates. */
const active=new Map<string,number>();
const missing=(error:unknown)=>/no such file|not exist|ENOENT/i.test(String((error as {errMsg?:string})?.errMsg||error));
export function isJournalQuotaError(error:unknown):boolean{
 for(let i=0;i<5&&error;i++){
  const e=error as {code?:string;errMsg?:string;message?:string;cause?:unknown;detail?:unknown};
  if(/maximum.*(?:size|storage)|storage.*(?:limit|exceed|full)|quota|ENOSPC|no space left|disk full|file storage limit|空间不足|存储已满/i.test((e.code||'')+' '+(e.errMsg||e.message||error)))return true;
  error=e.cause??e.detail;
 }
 return false;
}
export function retainJournalOutput(path:string){active.set(path,(active.get(path)||0)+1);return path;}
export function releaseJournalOutput(path:string){const count=active.get(path)||0;if(count>1)active.set(path,count-1);else active.delete(path);}
export const isJournalOutputActive=(path:string)=>active.has(path);
function owned(path:string){
  const root=userRoot();if(!root||!path.startsWith(root+'/'))return false;
  return /^(?:canvas-[\w-]+\.(?:png|jpg)|journal-exports\/(?:bird-book-[\w-]+\.pdf|yuji-[^/\\\0]+\.(?:png|pdf|mp4))|journal-previews\/(?:[^/\\\0]+\.png|cover-[\w-]+\.jpg))$/.test(path.slice(root.length+1));
}
/** The caller must own this generated file; temporary native captures are also disposable. */
export function discardJournalOutput(path:string){
  releaseJournalOutput(path);if(active.has(path)||!path||(!owned(path)&&!/^(?:wxfile:\/\/tmp[/_-]|https?:\/\/tmp\/)/.test(path)))return;
  try{wx.getFileSystemManager().unlinkSync(path);}catch{}
}
/** Fail closed if references cannot be inspected. Both protected snapshots and every stored draft count. */
export function reclaimJournalOutputs(evictPreviews=false,keep:string[]=[],coversOnly=false){
  let removed=0,bytes=0;
  try{
    if(!userRoot()||typeof spaceStorage.getStorageInfoSync!=='function')return {removed,bytes};
    const fs=wx.getFileSystemManager();if(typeof fs.readdirSync!=='function'||typeof fs.statSync!=='function')return {removed,bytes};
    const root=userRoot(),references=disposableFileReferences([readJournals()]),keys=references.keys;
    const candidates:Array<{path:string;size:number;preview:boolean}>=[];
    for(const directory of coversOnly?['/journal-previews']:['', '/journal-exports',...(evictPreviews?['/journal-previews']:[])]){
      let names:string[];try{names=fs.readdirSync(root+directory);}catch(error){if(missing(error))continue;return {removed,bytes};}
      for(const name of names){
        const path=root+directory+'/'+name;if(!owned(path)||active.has(path)||keep.includes(path)||references.has(path))continue;
        const stat=fs.statSync(path) as WechatMiniprogram.Stats;if(stat.isFile())candidates.push({path,size:stat.size,preview:directory==='/journal-previews'});
      }
    }
    // Invalidate a rebuildable index before evicting its derivatives. Never invalidate source collections.
    references.confirm();if(candidates.some(f=>f.preview))for(const key of keys.filter(journalCacheKey))spaceStorage.removeStorageSync(key);
    references.confirm();
    let previewRemoved=false;for(const file of candidates)try{fs.unlinkSync(file.path);removed++;bytes+=file.size;previewRemoved ||= file.preview;}catch{}
    if(previewRemoved)notifyJournalChanges();
  }catch{/* An unavailable/corrupt reference store is not permission to delete its files. */}
  return {removed,bytes};
}
/** Retry the same write once after a real quota failure; all source references remain protected. */
export async function withJournalQuotaRecovery<T>(write:()=>Promise<T>,keep:string[]=[],coversOnly=false,current:()=>boolean=()=>true):Promise<T>{
  try{return await write();}catch(error){if(!current()||!isJournalQuotaError(error)||!reclaimJournalOutputs(true,keep,coversOnly).removed)throw error;return write();}
}

// Once per session, retire legacy shelf PNGs only when over budget. No exports or originals.
let checked=false;
export function retireLargeCovers(){
  if(checked)return;
  try{
    const fs=wx.getFileSystemManager(),dir=userRoot()+'/journal-previews/';
    const paths=fs.readdirSync(dir.slice(0,-1)).filter(n=>/^[\w%.-]+\.png$/.test(n)).map(n=>dir+n);
    if(paths.length>2000||!paths.length)return;
    let bytes=0;
    for(const path of paths)bytes+=(fs.statSync(path) as WechatMiniprogram.Stats).size;
    checked=true;
    if(bytes>2*1024*1024)reclaimJournalOutputs(true,[],true);
  }catch{}
}
