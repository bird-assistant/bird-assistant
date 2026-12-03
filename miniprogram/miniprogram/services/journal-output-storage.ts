import {notifyJournalChanges} from './journal-events';
import {readJournals} from './journal-model';
/** Disposable outputs have explicit names. Originals, backups and arbitrary user files are never candidates. */
const active=new Set<string>();
const cacheKey=(key:string)=>key==='bird-assistant.journal.shelf.v1'||key.startsWith('bird-assistant.journal.preview.v1.');
const missing=(error:unknown)=>/no such file|not exist|ENOENT/i.test(String((error as {errMsg?:string})?.errMsg||error));
export const isJournalQuotaError=(error:unknown):boolean=>/maximum.*(?:size|storage)|storage.*(?:limit|exceed|full)|quota|ENOSPC|file storage limit|空间不足/i.test(String((error as {errMsg?:string})?.errMsg||(error as Error)?.message||error))||!!(error&&typeof error==='object'&&'cause' in error&&(error as {cause:unknown}).cause!==error&&isJournalQuotaError((error as {cause:unknown}).cause));
export function retainJournalOutput(path:string){active.add(path);return path;}
export function releaseJournalOutput(path:string){active.delete(path);}
function owned(path:string){
  const root=wx.env?.USER_DATA_PATH;if(!root||!path.startsWith(root+'/'))return false;
  return /^(?:canvas-[\w-]+\.(?:png|jpg)|journal-exports\/(?:bird-book-[\w-]+\.pdf|yuji-[^/\\\0]+\.(?:png|pdf))|journal-previews\/[^/\\\0]+\.png)$/.test(path.slice(root.length+1));
}
/** The caller must own this generated file; temporary native captures are also disposable. */
export function discardJournalOutput(path:string){
  active.delete(path);if(!path||(!owned(path)&&!/^(?:wxfile:\/\/tmp[/_-]|https?:\/\/tmp\/)/.test(path)))return;
  try{wx.getFileSystemManager().unlinkSync(path);}catch{}
}
/** Fail closed if references cannot be inspected. Both protected snapshots and every stored draft count. */
export function reclaimJournalOutputs(evictPreviews=false,keep:string[]=[]){
  let removed=0,bytes=0;
  try{
    if(!wx.env?.USER_DATA_PATH||typeof wx.getStorageInfoSync!=='function')return {removed,bytes};
    const fs=wx.getFileSystemManager();if(typeof fs.readdirSync!=='function'||typeof fs.statSync!=='function')return {removed,bytes};
    const root=wx.env.USER_DATA_PATH,keys=wx.getStorageInfoSync().keys,references:string[]=[];
    const visit=(value:unknown)=>{if(typeof value==='string')references.push(value);else if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')Object.values(value).forEach(visit);};
    visit(readJournals());for(const key of keys)if(!cacheKey(key))visit(wx.getStorageSync(key));
    for(let i=0;i<2;i++){
      const path=root+'/bird-assistant-originals/records-'+i+'.json';
      try{fs.accessSync(path);}catch(error){if(missing(error))continue;return {removed,bytes};}
      const raw=fs.readFileSync(path,'utf8');if(typeof raw!=='string')return {removed,bytes};const vault=JSON.parse(raw);if(vault.version!==1||!vault.values||typeof vault.values!=='object')return {removed,bytes};const serialized=JSON.stringify(vault.values);let hash=2166136261;for(let j=0;j<serialized.length;j++)hash=Math.imul(hash^serialized.charCodeAt(j),16777619)>>>0;if(vault.checksum!==hash)return {removed,bytes};visit(vault);
    }
    const candidates:Array<{path:string;size:number;preview:boolean}>=[];
    for(const directory of ['', '/journal-exports',...(evictPreviews?['/journal-previews']:[])]){
      let names:string[];try{names=fs.readdirSync(root+directory);}catch(error){if(missing(error))continue;return {removed,bytes};}
      for(const name of names){
        const path=root+directory+'/'+name;if(!owned(path)||active.has(path)||keep.includes(path)||references.some(value=>value.includes(path)))continue;
        const stat=fs.statSync(path) as WechatMiniprogram.Stats;if(stat.isFile())candidates.push({path,size:stat.size,preview:directory==='/journal-previews'});
      }
    }
    // Invalidate a rebuildable index before evicting its derivatives. Never invalidate source collections.
    if(candidates.some(f=>f.preview))for(const key of keys.filter(cacheKey))wx.removeStorageSync(key);
    let previewRemoved=false;for(const file of candidates)try{fs.unlinkSync(file.path);removed++;bytes+=file.size;previewRemoved ||= file.preview;}catch{}
    if(previewRemoved)notifyJournalChanges();
  }catch{/* An unavailable/corrupt reference store is not permission to delete its files. */}
  return {removed,bytes};
}
/** Retry the same write once after a real quota failure; all source references remain protected. */
export async function withJournalQuotaRecovery<T>(write:()=>Promise<T>,keep:string[]=[]):Promise<T>{
  try{return await write();}catch(error){if(!isJournalQuotaError(error)||!reclaimJournalOutputs(true,keep).removed)throw error;return write();}
}
