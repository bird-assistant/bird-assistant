import {protectedDirectory} from '../../services/protected-local-data';

export type ReadingProgress={version:1;revision:number;book:string;page:string;bookmarks:string[];updated:number};
const safeId=(id:string)=>/^received-[a-z0-9-]{1,100}$/.test(id);
const pageId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=240;
const folder=()=>protectedDirectory()+'/received-books-v1/progress';
function pathFor(id:string,slot:number){if(!safeId(id))throw Error('阅读进度标识无效。');return folder()+'/'+id+'-'+slot+'.json';}
function digest(text:string){let h=2166136261;for(let i=0;i<text.length;i++){const n=text.charCodeAt(i);h=Math.imul(h^(n&255),16777619)>>>0;h=Math.imul(h^(n>>>8),16777619)>>>0;}return h;}
function exists(fs:WechatMiniprogram.FileSystemManager,path:string){try{fs.accessSync(path);return true;}catch{return false;}}
function latest(id:string){
 const fs=wx.getFileSystemManager(),values:ReadingProgress[]=[];let damaged=false;
 for(let slot=0;slot<2;slot++){
  const path=pathFor(id,slot);if(!exists(fs,path))continue;
  try{
   // JSON escaping can use six bytes per code unit; allow every valid 32-page ID list.
   if((fs.statSync(path) as WechatMiniprogram.Stats).size>65536)throw Error('size');
   const raw=String(fs.readFileSync(path,'utf8')),envelope=JSON.parse(raw),p=envelope.value as ReadingProgress;
   if(!p||envelope.checksum!==digest(JSON.stringify(p))||Object.keys(p).some(k=>!['version','revision','book','page','bookmarks','updated'].includes(k))||p.version!==1||p.book!==id||!Number.isSafeInteger(p.revision)||p.revision<1||p.revision%2!==slot||!pageId(p.page)||!Number.isFinite(p.updated)||p.updated<0||!Array.isArray(p.bookmarks)||p.bookmarks.length>32||!p.bookmarks.every(pageId)||new Set(p.bookmarks).size!==p.bookmarks.length)throw Error('format');
   values.push(p);
  }catch{damaged=true;}
 }
 values.sort((a,b)=>b.revision-a.revision);return {fs,value:values[0]||null,damaged,blocked:damaged&&!values.length};
}
/** Personal reading state is separate from the author's immutable received archive. */
export function readReadingProgress(id:string){
 try{const state=latest(id);return {value:state.value,writable:!state.blocked,notice:state.blocked?'阅读进度暂不可读，本次仍可从封面阅读。':state.damaged?'已从上一份有效进度继续阅读。':''};}
 catch{return {value:null,writable:false,notice:'阅读进度暂不可用，整本手帐仍可阅读。'};}
}
export function saveReadingProgress(id:string,page:string,bookmarks:string[]){
 if(!pageId(page)||bookmarks.length>32||!bookmarks.every(pageId)||new Set(bookmarks).size!==bookmarks.length)throw Error('阅读进度格式无效。');
 const state=latest(id);if(state.blocked)throw Error('阅读进度暂不可读，已有记录未覆盖。');
 const revision=(state.value?.revision||0)+1;if(!Number.isSafeInteger(revision))throw Error('阅读进度暂不能保存。');
 const value:ReadingProgress={version:1,revision,book:id,page,bookmarks:bookmarks.slice(),updated:Date.now()},raw=JSON.stringify({value,checksum:digest(JSON.stringify(value))}),target=pathFor(id,revision%2),pending=target+'.pending';
 try{
  try{state.fs.mkdirSync(folder(),true);}catch{}
  state.fs.writeFileSync(pending,raw,'utf8');if(state.fs.readFileSync(pending,'utf8')!==raw)throw Error('verification');
  // Only replace the older slot. A promotion failure leaves the last valid slot intact.
  if(exists(state.fs,target))state.fs.unlinkSync(target);state.fs.renameSync(pending,target);return value;
 }catch(error){try{state.fs.unlinkSync(pending);}catch{}throw Error('阅读进度未能保存；手帐原文件仍保留。');}
}
export function removeReadingProgress(id:string){
 const fs=wx.getFileSystemManager();for(let slot=0;slot<2;slot++)for(const suffix of ['', '.pending'])try{fs.unlinkSync(pathFor(id,slot)+suffix);}catch{}
}
