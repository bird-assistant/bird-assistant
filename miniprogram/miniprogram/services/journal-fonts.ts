import type {JournalDocument} from './journal-model';
import {journalFontCatalog as faces} from './journal-font-catalog';
import {journalFontFile,journalFontFolder,readJournalFontFile} from './journal-remote-assets';
// Packable OpenType shards keep each native bridge transfer below 700 kB.
type FontPage={jobs:Map<string,Promise<boolean>>;ready:Set<string>;errors:Map<string,string>;closed:boolean;registration:Promise<void>};
const pages=new WeakMap<object,FontPage>(),fallbackOwner={};
function ownerPage(owner?:object){if(owner)return owner;try{if(typeof getCurrentPages==='function')return getCurrentPages().slice(-1)[0]||fallbackOwner;}catch{}return fallbackOwner;}
function pageState(owner:object){let state=pages.get(owner);if(!state){state={jobs:new Map(),ready:new Set(),errors:new Map(),closed:false,registration:Promise.resolve()};pages.set(owner,state);}return state;}
function visible(owner:object){
 if(typeof getCurrentPages!=='function')return true;
 const stack=getCurrentPages(),top=stack[stack.length-1];
 if(!top||top===owner)return true;
 const route=(owner as {route?:string}).route;
 return !!route&&top.route===route&&stack.filter(page=>page.route===route).length===1;
}
export function releaseJournalFonts(owner:object){const state=pages.get(owner);if(state)state.closed=true;pages.delete(owner);}
const sources=new Map<string,Promise<string>>(),sourceSizes=new Map<string,number>();
const SOURCE_LIMIT=6*1024*1024;let sourceBytes=0;
export function journalFontDiagnostics(){return {globalReplayBytes:0,sourceCacheBytes:sourceBytes,sourceCacheLimit:SOURCE_LIMIT};}
function trimSources(){for(const key of sources.keys()){if(sourceBytes<=SOURCE_LIMIT)break;const bytes=sourceSizes.get(key);if(bytes!=null){sources.delete(key);sourceSizes.delete(key);sourceBytes-=bytes;}}}
export const customFont=(id:string)=>id==='fangsong'?'serif':id;
type FontScope='webview'|'native';
export function journalFontReady(id:string,scope:FontScope='webview',owner?:object){const key=customFont(id);return !faces[key]||pageState(ownerPage(owner)).ready.has(key+':'+scope);}
export function journalFontIssue(id:string,owner:object){return pages.get(owner)?.errors.get(customFont(id)+':webview')||'字体加载中断，请点按重试。';}
function diagnostic(key:string,stage:string,error:unknown){console.warn('[journal-font]',key,stage,error);}
function fontSource(key:string,part:number):Promise<string>{
 const sourceKey=key+':'+part,old=sources.get(sourceKey);if(old){sources.delete(sourceKey);sources.set(sourceKey,old);return old;}const face=faces[key];
 const read=(path:string)=>new Promise<ArrayBuffer|null>(resolve=>{
  const timer=setTimeout(()=>resolve(null),12000);
  try{wx.getFileSystemManager().readCompressedFile({filePath:path,compressionAlgorithm:'br',success:r=>{clearTimeout(timer);resolve(r.data);},fail:()=>{clearTimeout(timer);resolve(null);}});}catch{clearTimeout(timer);resolve(null);}
 });
 const job=(async()=>{
  const file=journalFontFile(face.root,face.family,part);
  const path=journalFontFolder(face.root)+'/'+face.family.toLowerCase()+'.part-'+String(part).padStart(2,'0')+'.br';
  let base64='';
  try{
   wx.getFileSystemManager().accessSync(path);
   const bytes=await read(path);
   if(bytes?.byteLength===file.entry[0])base64=wx.arrayBufferToBase64(bytes);
  }catch{}
  if(!base64)base64=await readJournalFontFile(file);
  return `url("data:font/${file.extension};base64,${base64}")`;
 })().catch(error=>{diagnostic(sourceKey,'asset',error);return '';}).then(source=>{if(!source)sources.delete(sourceKey);else{sourceSizes.set(sourceKey,source.length);sourceBytes+=source.length;trimSources();}return source;});sources.set(sourceKey,job);return job;
}
function register(family:string,source:string,scope:FontScope){
 return new Promise<boolean>(resolve=>{
  let settled=false;const finish=(ok:boolean,error?:unknown)=>{if(settled)return;settled=true;clearTimeout(timer);if(!ok)diagnostic(family,scope,error);resolve(ok);};
  const timer=setTimeout(()=>finish(false,'registration timeout'),12000);
  try{
   const task:unknown=wx.loadFontFace({family,source,global:false,scopes:[scope],desc:{style:'normal',weight:'400'},success:result=>finish(!/^(error|failed|unloaded)$/i.test(result.status||''),result.status),fail:error=>finish(false,error)});
   if(task&&typeof (task as Promise<unknown>).then==='function')(task as Promise<unknown>).then(undefined,error=>finish(false,error));
  }catch(error){finish(false,error);}
 });
}
function queuedRegister(state:FontPage,page:object,family:string,source:string,scope:FontScope){
 const job=state.registration.then(async()=>{if(state.closed||!visible(page))return false;const ok=await register(family,source,scope);await new Promise<void>(resolve=>setTimeout(resolve,0));return ok;});state.registration=job.then(()=>{},()=>{});return job;
}
/** Page-owned readiness prevents global base64-font replay into every newly opened webview. */
export function loadJournalFont(id:string,scope:FontScope='webview',owner?:object):Promise<boolean>{
 const page=ownerPage(owner),state=pageState(page),{jobs,ready}=state;
 if(state.closed||!visible(page))return Promise.resolve(false);
 const key=customFont(id),face=faces[key],jobKey=key+':'+scope;if(!face||ready.has(jobKey))return Promise.resolve(true);
 const old=jobs.get(jobKey);if(old)return old;
 if(typeof wx.loadFontFace!=='function')return Promise.resolve(false);
 const job=(async()=>{
  for(let part=0;part<face.parts;part++){
   if(state.closed||!visible(page))return false;
   const partKey=jobKey+':'+part;if(ready.has(partKey))continue;
   const source=await fontSource(key,part);
   if(state.closed||!visible(page))return false;
   const family=face.family+'S'+part;
   if(!source||!await queuedRegister(state,page,family,source,scope)){
    const file=journalFontFile(face.root,face.family,part);
    if(!await queuedRegister(state,page,family,`url("${file.url}")`,scope)){
     state.errors.set(jobKey,source?'字体文件已读取，但微信未能显示该字形，请点按重试。':'云端字体未能载入，请确认网络后点按重试。');
     return false;
    }
   }
   ready.add(partKey);
  }
  ready.add(jobKey);state.errors.delete(jobKey);return true;
 })().catch(error=>{diagnostic(key,scope,error);return false;}).then(ok=>{jobs.delete(jobKey);return ok;});jobs.set(jobKey,job);return job;
}
export async function prepareJournalFonts(d:JournalDocument,scope:FontScope='webview',owner?:object){
 const ids=new Set<string>();for(const e of d.elements)if(e.type==='text'){ids.add(e.font);if(e.titleStyle?.font)ids.add(e.titleStyle.font);if(e.bodyStyle?.font)ids.add(e.bodyStyle.font);}
 return (await Promise.all(Array.from(ids).map(id=>loadJournalFont(id,scope,owner)))).every(Boolean);
}
