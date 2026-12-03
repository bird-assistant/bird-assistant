import type {JournalDocument} from './journal-model';
import {journalFontCatalog as faces} from './journal-font-catalog';
// Packable OpenType shards keep each native bridge transfer below 700 kB.
type FontPage={jobs:Map<string,Promise<boolean>>;ready:Set<string>;closed:boolean;registration:Promise<void>};
const pages=new WeakMap<object,FontPage>(),fallbackOwner={};
function ownerPage(owner?:object){if(owner)return owner;try{if(typeof getCurrentPages==='function')return getCurrentPages().slice(-1)[0]||fallbackOwner;}catch{}return fallbackOwner;}
function pageState(owner:object){let state=pages.get(owner);if(!state){state={jobs:new Map(),ready:new Set(),closed:false,registration:Promise.resolve()};pages.set(owner,state);}return state;}
function visible(owner:object){try{if(typeof getCurrentPages==='function'){const top=getCurrentPages().slice(-1)[0];return !top||top===owner;}}catch{}return true;}
export function releaseJournalFonts(owner:object){const state=pages.get(owner);if(state)state.closed=true;pages.delete(owner);}
const packages=new Map<string,Promise<boolean>>(),sources=new Map<string,Promise<string>>(),sourceSizes=new Map<string,number>();
const SOURCE_LIMIT=6*1024*1024;let sourceBytes=0;
export function journalFontDiagnostics(){return {globalReplayBytes:0,sourceCacheBytes:sourceBytes,sourceCacheLimit:SOURCE_LIMIT};}
function trimSources(){for(const key of sources.keys()){if(sourceBytes<=SOURCE_LIMIT)break;const bytes=sourceSizes.get(key);if(bytes!=null){sources.delete(key);sourceSizes.delete(key);sourceBytes-=bytes;}}}
export const customFont=(id:string)=>id==='fangsong'?'serif':id;
type FontScope='webview'|'native';
export function journalFontReady(id:string,scope:FontScope='webview',owner?:object){const key=customFont(id);return !faces[key]||pageState(ownerPage(owner)).ready.has(key+':'+scope);}
function diagnostic(key:string,stage:string,error:unknown){console.warn('[journal-font]',key,stage,error);}
function fontPackage(root:string){
 const old=packages.get(root);if(old)return old;if(typeof require.async!=='function')return Promise.resolve(false);
 const job=new Promise<boolean>(resolve=>{
  const timer=setTimeout(()=>resolve(false),12000);
  try{
   const loaded=root==='typography'?require.async('../typography/ready.js'):root==='typography-hand'?require.async('../typography-hand/ready.js'):root==='typography-brush'?require.async('../typography-brush/ready.js'):root==='typography-running'?require.async('../typography-running/ready.js'):require.async('../typography-cursive/ready.js');
   loaded.then(()=>{clearTimeout(timer);resolve(true);},error=>{clearTimeout(timer);diagnostic(root,'package',error);resolve(false);});
  }catch(error){clearTimeout(timer);diagnostic(root,'package',error);resolve(false);}
 }).then(ok=>{if(!ok)packages.delete(root);return ok;});packages.set(root,job);return job;
}
function fontSource(key:string,part:number):Promise<string>{
 const sourceKey=key+':'+part,old=sources.get(sourceKey);if(old){sources.delete(sourceKey);sources.set(sourceKey,old);return old;}const face=faces[key];
 const read=(path:string)=>new Promise<ArrayBuffer|null>(resolve=>{
  const timer=setTimeout(()=>resolve(null),12000);
  try{wx.getFileSystemManager().readCompressedFile({filePath:path,compressionAlgorithm:'br',success:r=>{clearTimeout(timer);resolve(r.data);},fail:()=>{clearTimeout(timer);resolve(null);}});}catch{clearTimeout(timer);resolve(null);}
 });
 const job=(async()=>{
  const path=face.root+'/assets/'+face.family.toLowerCase()+'.part-'+String(part).padStart(2,'0')+'.br';let bytes=await read(path);
  if(!bytes){await fontPackage(face.root);bytes=await read(path)||await read('/'+path);}
  if(!bytes||bytes.byteLength<12||bytes.byteLength>480*1024){diagnostic(sourceKey,'asset','Font shard missing or outside packet limit');return '';}
  const h=new Uint8Array(bytes,0,4),otf=h[0]===79&&h[1]===84&&h[2]===84&&h[3]===79,ttf=h[0]===0&&h[1]===1&&h[2]===0&&h[3]===0;
  if(!otf&&!ttf){diagnostic(sourceKey,'asset','Invalid OpenType signature');return '';}
  return 'url("data:font/'+(otf?'otf':'ttf')+';base64,'+wx.arrayBufferToBase64(bytes)+'")';
 })().catch(error=>{diagnostic(sourceKey,'asset',error);return '';}).then(source=>{if(!source)sources.delete(sourceKey);else{sourceSizes.set(sourceKey,source.length);sourceBytes+=source.length;trimSources();}return source;});sources.set(sourceKey,job);return job;
}
function register(family:string,source:string,scope:FontScope){
 return new Promise<boolean>(resolve=>{
  let settled=false;const finish=(ok:boolean,error?:unknown)=>{if(settled)return;settled=true;clearTimeout(timer);if(!ok)diagnostic(family,scope,error);resolve(ok);};
  const timer=setTimeout(()=>finish(false,'registration timeout'),12000);
  try{
   const task:unknown=wx.loadFontFace({family,source,global:false,scopes:[scope],desc:{style:'normal',weight:'400'},success:()=>finish(true),fail:error=>finish(false,error)});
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
 if(typeof wx.loadFontFace!=='function'||typeof wx.getFileSystemManager!=='function'||typeof wx.arrayBufferToBase64!=='function')return Promise.resolve(false);
 const job=(async()=>{
  for(let part=0;part<face.parts;part++){
   if(state.closed||!visible(page))return false;
   const partKey=jobKey+':'+part;if(ready.has(partKey))continue;
   const source=await fontSource(key,part);if(state.closed||!visible(page)||!source||!await queuedRegister(state,page,face.family+'S'+part,source,scope))return false;
   ready.add(partKey);
  }
  ready.add(jobKey);return true;
 })().catch(error=>{diagnostic(key,scope,error);return false;}).then(ok=>{jobs.delete(jobKey);return ok;});jobs.set(jobKey,job);return job;
}
export async function prepareJournalFonts(d:JournalDocument,scope:FontScope='webview',owner?:object){
 const ids=new Set<string>();for(const e of d.elements)if(e.type==='text'){ids.add(e.font);if(e.titleStyle?.font)ids.add(e.titleStyle.font);if(e.bodyStyle?.font)ids.add(e.bodyStyle.font);}
 return (await Promise.all(Array.from(ids).map(id=>loadJournalFont(id,scope,owner)))).every(Boolean);
}
