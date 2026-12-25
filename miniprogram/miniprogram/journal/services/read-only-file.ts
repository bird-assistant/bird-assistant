import {isJournalQuotaError} from '../../services/journal-output-storage';
import {journalFileBytes,pinJournalFile} from './journal-file-io';
import {assertJournalFileIdle,rememberJournalFile} from './journal-file-records';
import {mediaElement,cleanJournalClip} from '../../services/journal-media-model';
import {removeReadingProgress} from './reading-progress';
import {copy,journalContent,journalMedia,JournalDocument,validJournal,uid} from '../../services/journal-model';
import {journalPages} from '../../services/journal-book';
import {journalFonts,journalDecorations} from '../../services/journal-appearance';
import {checksum,protectedDirectory} from '../../services/protected-local-data';
import {utf8Length as utf8Bytes} from '../../services/protected-local-data';

const MAGIC='BIRDRO01',CHUNK=256*1024,MAX_MEDIA=32*1024*1024,MAX_META=1024*1024,MAX_BOOKS=60;
type Media={id:string;size:number;extension:string};
type Manifest={kind:'bird-assistant-readonly-journal';version:1|2|3;created:string;author:string;document:JournalDocument;media:Media[]};
export type ReadOnlyBook={id:string;title:string;author:string;created:string;pages:number;bytes:number;archived:boolean;receivedAt?:string};
type Work={current?:()=>boolean;progress?:(text:string)=>void;beforeCommit?:()=>Promise<void>};
const directory=()=>protectedDirectory()+'/received-books-v1';
const token=(id:string)=>'bird-readonly:'+id;
const goodId=(id:string)=>/^received-[a-z0-9-]{1,100}$/.test(id);
const pathFor=(id:string,archived=false)=>{if(!goodId(id))throw Error('手帐文件标识无效。');return directory()+(archived?'/later':'')+'/'+id+'.birdjournal';};
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
const running=(work:Work)=>{if(work.current&&!work.current())throw Error('手帐文件操作已暂停。');};
const u32=(v:number)=>{const b=new ArrayBuffer(4);new DataView(b).setUint32(0,v,true);return b;};
function fs(){const f=wx.getFileSystemManager();if(!wx.env?.USER_DATA_PATH||typeof f.appendFileSync!=='function'||typeof f.renameSync!=='function')throw Error('当前微信暂不支持整本手帐文件，请更新后重试。');return f;}
function size(f:WechatMiniprogram.FileSystemManager,path:string){const s=f.statSync(path) as WechatMiniprogram.Stats;if(!s.isFile()||!Number.isSafeInteger(s.size))throw Error('请选择完整的手帐文件。');return s.size;}
function exact(_f:WechatMiniprogram.FileSystemManager,path:string,position:number,length:number){if(!Number.isSafeInteger(length)||length<1||length>MAX_META+16)throw Error('手帐文件不完整。');
 const buffer=new Uint8Array(length);
 for(let offset=0;offset<length;offset+=CHUNK)buffer.set(journalFileBytes(path,position+offset,Math.min(length-offset,CHUNK)),offset);
 return buffer.buffer;}
const remove=(f:WechatMiniprogram.FileSystemManager,path:string)=>{try{f.unlinkSync(path);}catch{}};
function folder(f:WechatMiniprogram.FileSystemManager,path:string){try{f.mkdirSync(path,true);}catch{/* A following write reports a real failure. */}}
/** Only public page content is portable. Undo, source paths and extracted metadata are not reader state. */
function clean(source:JournalDocument){
 const d=journalContent(source);if(!validJournal(d))throw Error('手帐格式暂不支持分享。');
 if(d.playback?.soundtrack){const music=d.playback.soundtrack;if(!journalPages(d).some(p=>p.id===music.pageId&&p.elements.some(e=>e.id===music.elementId&&e.type==='audio')))throw Error('配乐原片段已移除，请重新选择或移除配乐设置后分享。');}
 const allowed=new Set(['photo','text','audio','video',...journalDecorations.map(e=>e.id)]),pages=[d,...(d.pages||[])],fonts=new Set(journalFonts.map(f=>f.id));let elements=0;
 const elementKeys='media id type x y w h rotation color title text fontSize font src photoNumber opacity photoDimensionsKnown borderWidth borderColor cornerRadius photoShadow textAlign bold italic underline titleStyle bodyStyle textStyleLinked photoFit ornamentRatioLocked ornamentOriginalRatio ratioLock lockedRatio photoId titleSize maxLines flowPosition zoom cropX cropY persisted iw ih'.split(' ');
 const colour=(v:unknown)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
 for(const page of pages){
  if(page.id.length>200||!colour(page.background)||page.elements.length>300||page.elements.reduce((n,e)=>n+e.text.length+(e.title?.length||0),0)>60000)throw Error('手帐的颜色或单页内容超过文件阅读限制。');elements+=page.elements.length;
  if(page.backgroundImage){const b=page.backgroundImage;page.backgroundImage={src:b.src,iw:b.iw,ih:b.ih,zoom:b.zoom,cropX:b.cropX,cropY:b.cropY,darken:b.darken,lighten:b.lighten,textureOpacity:b.textureOpacity,persisted:b.persisted};}
  if(page.strokes)page.strokes=page.strokes.map(s=>({id:s.id,tool:s.tool,color:s.color,width:s.width,...(s.softness!==undefined?{softness:s.softness}:{}),points:s.points.map(p=>[p[0],p[1]])}));
  page.elements=page.elements.map(e=>{if(e.id.length>200||e.photoId!==undefined&&(typeof e.photoId!=='string'||e.photoId.length>200)||!allowed.has(e.type)||!colour(e.color)||!fonts.has(e.font)||typeof e.title!=='string'||e.title.length>1000||e.text.length>40000||Math.abs(e.rotation)>3600||Math.abs(e.x)>8000||Math.abs(e.y)>12000||e.w>8000||e.h>12000||e.fontSize<1||e.fontSize>500||e.zoom<.01||e.zoom>100||e.iw<1||e.ih<1||e.iw>100000||e.ih>100000)throw Error('这份手帐含暂不支持的元素或格式。');
   if(e.titleSize!==undefined&&(!Number.isFinite(e.titleSize)||e.titleSize<1||e.titleSize>500)||e.maxLines!==undefined&&(!Number.isSafeInteger(e.maxLines)||e.maxLines<0||e.maxLines>10000)||e.cropX<0||e.cropX>100||e.cropY<0||e.cropY>100)throw Error('手帐元素尺寸不符合阅读限制。');
   const row:Record<string,unknown>={};for(const key of elementKeys)if((e as unknown as Record<string,unknown>)[key]!==undefined)row[key]=(e as unknown as Record<string,unknown>)[key];if(e.media)row.media=cleanJournalClip(e.type,e.media);if(e.type!=='photo'&&!mediaElement(e.type))row.src='';return row as unknown as typeof e;});
 }
 if(d.pages)d.pages=d.pages.map(page=>{const result:Record<string,unknown>={};for(const key of ['id','style','background','variant','elements','strokes','headingId','paper','backgroundImage'])if((page as unknown as Record<string,unknown>)[key]!==undefined)result[key]=(page as unknown as Record<string,unknown>)[key];return result as unknown as typeof page;});
 if(d.title.length>1000||d.id.length>200||d.width>4000||d.height>6000||journalPages(d).length>32||elements>1200)throw Error('手帐超出文件限制，请分册分享。');
 // Rebuild the top-level envelope: local history and unknown transport fields cannot travel with it.
 const keys=['version','id','title','ratio','style','width','height','background','variant','elements','strokes','backgroundImage','createdAt','updatedAt','headingId','period','paper','pages','activePageId','coverPageId','playback'] as const;
 const out:Record<string,unknown>={};for(const key of keys)if(d[key]!==undefined)out[key]=d[key];return out as unknown as JournalDocument;
}
function inspect(path:string){
 const f=fs(),total=size(f,path);if(total<16||total>MAX_META+MAX_MEDIA+4096)throw Error('整本手帐文件大小不符合限制。');
 if(f.readFileSync(path,'utf8',0,8)!==MAGIC)throw Error('这不是羽迹整本手帐文件，请选择 .birdjournal。');
 const length=new DataView(exact(f,path,8,4)).getUint32(0,true);if(!length||length>MAX_META||16+length>total)throw Error('手帐目录不完整。');
 const raw=exact(f,path,12,length),stored=new DataView(exact(f,path,12+length,4)).getUint32(0,true);if(checksum(new Uint8Array(raw))!==stored)throw Error('手帐目录校验失败。');
 let m:Manifest;try{m=JSON.parse(String(f.readFileSync(path,'utf8',12,length)));}catch{throw Error('手帐目录读取失败。');}
 if(m.kind!=='bird-assistant-readonly-journal'||![1,2,3].includes(m.version)||typeof m.author!=='string'||m.author.length>80||typeof m.created!=='string'||!Number.isFinite(Date.parse(m.created))||!validJournal(m.document)||m.document.editHistory||!Array.isArray(m.media)||m.media.length>128||!m.media.every(e=>e&&/^media-[0-9]{1,3}$/.test(e.id)&&Number.isSafeInteger(e.size)&&e.size>0&&e.size<=MAX_MEDIA&&/^\.(jpg|png|webp|gif|bmp|heic|heif|mp4|mov|mp3|m4a|aac|wav|ogg)$/.test(e.extension))||new Set(m.media.map(e=>e.id)).size!==m.media.length)throw Error('手帐文件包含不支持的内容。');
 m.document=clean(m.document);if(m.document.playback&&m.version!==3)throw Error('整本配乐需要新版手帐文件。');const clips=journalPages(m.document).reduce<import('../../services/journal-model').JournalElement[]>((all,p)=>all.concat(p.elements.filter(e=>mediaElement(e.type))),[]);if(clips.length>12||clips.length&&m.version<2)throw Error('音视频手帐需要新版整本文件。');for(const clip of clips){const entry=m.media.find(e=>token(e.id)===clip.src);if(!entry||entry.extension!=='.'+clip.media!.format)throw Error('音视频素材格式与目录不符。');}const known=new Set(m.media.map(e=>token(e.id))),used=new Set<string>();for(const image of journalMedia(m.document)){if(!known.has(image.src))throw Error('手帐照片引用不完整或包含外部路径。');used.add(image.src);}
 if(used.size!==known.size)throw Error('手帐文件包含未关联的素材。');
 const mediaBytes=m.media.reduce((sum,e)=>sum+e.size,0);if(mediaBytes>MAX_MEDIA||16+length+mediaBytes+4*m.media.length!==total)throw Error('手帐照片数据不完整。');
 return {f,m,total,start:16+length};
}
export function inspectReadOnlyJournal(path:string){const s=inspect(path);return {title:s.m.document.title,author:s.m.author,created:s.m.created,pages:journalPages(s.m.document).length,bytes:s.total};}
type BufferedBook={info:ReturnType<typeof inspect>;data:Uint8Array};
/** Keep normal reads streaming. Only a quota failure on a disposable online download may use RAM. */
async function frames(path:string,work:Work={},destination?:string,extract?:string,digest=false,buffered?:BufferedBook){
 running(work);const s=buffered?.info??inspect(path),{f,m}=s;
 const read=(at:number,n:number)=>buffered?buffered.data.slice(at,at+n).buffer:exact(f,path,at,n);
 let position=s.start,fileChecksum=digest?checksum(new Uint8Array(exact(f,path,0,s.start))):0;const mapping=new Map<string,string>(),staged:string[]=[];
 try{for(let index=0;index<m.media.length;index++){
  const e=m.media[index],target=extract?extract+'/'+e.id+e.extension:'';if(target){staged.push(target);f.writeFileSync(target,new ArrayBuffer(0));mapping.set(token(e.id),target);}let hash=2166136261;work.progress?.('正在校验素材 '+(index+1)+' / '+m.media.length);
  for(let offset=0;offset<e.size;offset+=CHUNK){running(work);const b=read(position,Math.min(CHUNK,e.size-offset));position+=b.byteLength;hash=checksum(new Uint8Array(b),hash);if(digest)fileChecksum=checksum(new Uint8Array(b),fileChecksum);if(destination)f.appendFileSync(destination,b);if(target)f.appendFileSync(target,b);await tick();}
  const expected=read(position,4);position+=4;if(hash!==new DataView(expected).getUint32(0,true))throw Error('手帐照片校验失败。');if(digest)fileChecksum=checksum(new Uint8Array(expected),fileChecksum);if(destination)f.appendFileSync(destination,expected);
 }
 running(work);return {...s,mapping,staged,fileChecksum};}catch(error){for(const p of staged)remove(f,p);throw error;}
}
function mediaSource(path:string){
 if(/^\/journal\/assets\/papers\/[a-z-]+-(portrait|landscape|square)\.jpg$/.test(path))return path.slice(1);
 if(path.startsWith(wx.env.USER_DATA_PATH+'/')||/^wxfile:\/\//.test(path))return path;
 if(/^\/(assets|paper-art-[abc]|calendar-art)\/[A-Za-z0-9_./-]+$/.test(path)&&!path.split('/').some(p=>p==='..'||p==='.'))return path.slice(1);
 throw Error('一张照片尚未保存到本机，请先打开并保存原手帐。');
}
export async function exportReadOnlyJournal(source:JournalDocument,author:string,work:Work={}){
 running(work);const f=fs(),document=clean(copy(source)),sources=new Map<string,Media>();
 for(const image of journalMedia(document)){
  const src=mediaSource(image.src);if(!sources.has(src)){const bytes=size(f,src);if(bytes<1)throw Error('有照片读取失败，无法生成手帐。');const suffix=/\.(png|webp|gif|bmp|heic|heif|mp4|mov|mp3|m4a|aac|wav|ogg)$/i.exec(src)?.[1];const extension=suffix?'.'+suffix.toLowerCase():'.jpg';sources.set(src,{id:'media-'+sources.size,size:bytes,extension});}image.src=token(sources.get(src)!.id);
 }
 if(sources.size>128||[...sources.values()].reduce((sum,e)=>sum+e.size,0)>MAX_MEDIA)throw Error('整本素材超过 32 MB，请分册分享。');
 const m:Manifest={kind:'bird-assistant-readonly-journal',version:document.playback?3:journalPages(document).some(p=>p.elements.some(e=>mediaElement(e.type)))?2:1,created:new Date().toISOString(),author:String(author||'鸟友').replace(/[\x00-\x1f]/g,' ').slice(0,80),document,media:[...sources.values()]},text=JSON.stringify(m),length=utf8Bytes(text);if(length>MAX_META)throw Error('整本手帐目录超过 1 MB，请分册分享。');
 const dir=protectedDirectory()+'/readonly-exports',id='journal-'+uid(),pending=dir+'/'+id+'.pending',path=dir+'/'+id+'.birdjournal';folder(f,dir);
 try{f.writeFileSync(pending,MAGIC,'utf8');f.appendFileSync(pending,u32(length));f.appendFileSync(pending,text,'utf8');f.appendFileSync(pending,u32(checksum(new Uint8Array(exact(f,pending,12,length)))));
  let i=0;for(const entry of sources){const src=entry[0],e=entry[1];let hash=2166136261;work.progress?.('正在打包素材原件 '+(++i)+' / '+sources.size);for(let position=0;position<e.size;position+=CHUNK){running(work);const b=exact(f,src,position,Math.min(CHUNK,e.size-position));hash=checksum(new Uint8Array(b),hash);f.appendFileSync(pending,b);await tick();}if(size(f,src)!==e.size)throw Error('原照片在打包时发生变化，请重新生成。');f.appendFileSync(pending,u32(hash));}
  await frames(pending,work);if(work.beforeCommit)await work.beforeCommit();running(work);f.renameSync(pending,path);return {path,...inspectReadOnlyJournal(path)};
 }catch(error){remove(f,pending);throw error;}
}
type Summary=Omit<ReadOnlyBook,'id'|'archived'>;
function summaryHash(value:string){let h=2166136261;for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619)>>>0;return h;}
function rememberSummary(id:string,info:Summary){const f=fs(),dir=directory()+'/summaries',path=dir+'/'+id+'.json',pending=path+'.pending';folder(f,dir);const raw=JSON.stringify({version:1,info,checksum:summaryHash(JSON.stringify(info))});try{f.writeFileSync(pending,raw,'utf8');if(f.readFileSync(pending,'utf8')!==raw)throw Error('summary verification');try{f.unlinkSync(path);}catch{}f.renameSync(pending,path);}catch{remove(f,pending);/* The intact archive remains authoritative. */}}
function cachedSummary(id:string,archive:string):Summary|null{try{const f=fs(),path=directory()+'/summaries/'+id+'.json';if(size(f,path)>4000)return null;const value=JSON.parse(String(f.readFileSync(path,'utf8'))),b=value.info;if(value.version!==1||value.checksum!==summaryHash(JSON.stringify(b))||!b||typeof b.title!=='string'||b.title.length>1000||typeof b.author!=='string'||b.author.length>80||!Number.isFinite(Date.parse(b.created))||!Number.isInteger(b.pages)||b.pages<1||b.pages>32||b.bytes!==size(f,archive))return null;return {title:b.title,author:b.author,created:b.created,pages:b.pages,bytes:b.bytes};}catch{return null;}}
export function readOnlyJournals(archived=false){
 const f=fs(),dir=directory()+(archived?'/later':'');let names:string[];try{f.accessSync(dir);}catch{return {items:[] as ReadOnlyBook[],damaged:0,overflow:false};}names=f.readdirSync(dir).filter(n=>/^received-[a-z0-9-]+\.birdjournal$/.test(n));let damaged=0;const items:ReadOnlyBook[]=[];
 let uncached=0;for(const name of names.slice(0,MAX_BOOKS))try{const id=name.slice(0,-12),path=dir+'/'+name;let info=cachedSummary(id,path);if(!info&&uncached++<3){info=inspectReadOnlyJournal(path);rememberSummary(id,info);}const stamp=parseInt(id.split('-')[1],36),receivedAt=Number.isFinite(stamp)&&stamp>=0&&stamp<8640000000000000?new Date(stamp).toISOString():info?.created||'';items.push({id,receivedAt,...(info||{title:'整本手帐 · 打开后读取',author:'',created:'',pages:0,bytes:size(f,path)}),archived});}catch{damaged++;}
 return {items:items.sort((a,b)=>(b.receivedAt||b.created).localeCompare(a.receivedAt||a.created)||a.id.localeCompare(b.id)),damaged,overflow:names.length>MAX_BOOKS};
}
async function sameFile(f:WechatMiniprogram.FileSystemManager,a:string,b:string,total:number,work:Work){
 for(let offset=0;offset<total;offset+=CHUNK){running(work);const x=new Uint8Array(exact(f,a,offset,Math.min(CHUNK,total-offset))),y=new Uint8Array(exact(f,b,offset,x.length));for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;await tick();}return true;
}
export async function importReadOnlyJournal(source:string,work:Work={},archived=false){
 running(work);const info=inspect(source),f=info.f,state=readOnlyJournals(archived);for(const old of state.items.filter(b=>b.title===info.m.document.title&&b.created===info.m.created&&b.bytes===info.total).slice(0,3)){if(await sameFile(f,source,pathFor(old.id,archived),info.total,work)){await frames(source,work);return {...old,duplicate:true};}}if(state.items.length+state.damaged>=MAX_BOOKS||state.overflow)throw Error('本机整本手帐列表已满，请先整理已有收录。');const dir=directory()+(archived?'/later':'');folder(f,dir);let id='',pending='',path='';for(let attempt=0;attempt<20;attempt++){const candidate='received-'+uid(),target=pathFor(candidate,archived),temp=dir+'/'+candidate+'.pending';let occupied=false;for(const name of [target,temp])try{f.accessSync(name);occupied=true;}catch{}if(!occupied){id=candidate;pending=temp;path=target;break;}}if(!id)throw Error('收录编号冲突，请重试。');
 try{f.writeFileSync(pending,exact(f,source,0,info.start));await frames(source,work,pending);const verified=await frames(pending,work,undefined,undefined,true);if(work.beforeCommit)await work.beforeCommit();running(work);f.renameSync(pending,path);const received=inspectReadOnlyJournal(path);rememberSummary(id,received);try{rememberJournalFile(path,received.title,received.bytes,verified.fileChecksum);}catch{/* The intact archive remains readable even if its index is unavailable. */}return {id,...received,archived};}catch(error){remove(f,pending);throw error;}
}
export async function openReadOnlyJournal(id:string,archived=false,work:Work={}){
 const path=pathFor(id,archived),f=fs(),releaseFile=pinJournalFile(path),cache=directory()+'/views/view-'+uid();folder(f,cache);let result:Awaited<ReturnType<typeof frames>>;try{result=await frames(path,work,undefined,cache);}catch(error){releaseFile();try{f.rmdirSync(cache);}catch{}throw error;}
 rememberSummary(id,{title:result.m.document.title,author:result.m.author,created:result.m.created,pages:journalPages(result.m.document).length,bytes:result.total});
 for(const image of journalMedia(result.m.document))image.src=result.mapping.get(image.src)!;
 return {document:result.m.document,author:result.m.author,release(){releaseFile();for(const p of result.staged)remove(f,p);try{f.rmdirSync(cache);}catch{}}};
}
/** Online reads extract into a disposable view; no durable received-file copy is created. */
export async function openTransientReadOnlyJournal(path:string,work:Work={},releaseDownload?:()=>void){
 const f=fs(),cache=directory()+'/views/online-'+uid();folder(f,cache);let result:Awaited<ReturnType<typeof frames>>;
 try{
  try{result=await frames(path,work,undefined,cache);}
  catch(error){
   // frames has removed the partial view. Only the owner can relinquish its active download.
   const dir=protectedDirectory()+'/online-books/';
   if(!releaseDownload||!isJournalQuotaError(error)||!path.startsWith(dir)||!/^fetch-[a-z0-9-]+\.birdjournal$/.test(path.slice(dir.length)))throw error;
   running(work);
   const info=inspect(path);
   if(info.total>16*1024*1024)throw error;
   let data:Uint8Array;
   try{data=new Uint8Array(info.total);}catch{throw error;}
   for(let offset=0;offset<info.total;offset+=CHUNK){
    running(work);
    data.set(journalFileBytes(path,offset,Math.min(CHUNK,info.total-offset)),offset);
    await tick();
   }
   running(work);
   releaseDownload();
   result=await frames(path,work,undefined,cache,false,{info,data});
  }
 }catch(error){try{f.rmdirSync(cache);}catch{}throw error;}
 for(const media of journalMedia(result.m.document))media.src=result.mapping.get(media.src)!;
 return {document:result.m.document,author:result.m.author,release(){for(const file of result.staged)remove(f,file);try{f.rmdirSync(cache);}catch{}}};
}
/** Reversible organization moves only an intact file; existing copies are never overwritten. */
export function deferReadOnlyJournal(id:string,restore=false){const f=fs(),from=pathFor(id,restore),to=pathFor(id,!restore);assertJournalFileIdle(from);assertJournalFileIdle(to);inspect(from);const target=readOnlyJournals(!restore);if(target.items.length+target.damaged>=MAX_BOOKS||target.overflow)throw Error('目标列表已满，请先整理。');try{f.accessSync(to);throw Error('已有同名手帐。');}catch(error){if(error instanceof Error&&error.message==='已有同名手帐。')throw error;}folder(f,restore?directory():directory()+'/later');f.renameSync(from,to);}

export function receivedJournalFile(id:string,archived=false){const path=pathFor(id,archived);inspect(path);return path;}
/** Explicitly confirmed deletion is only available for files already in the local recycle bin. */
export function deleteReadOnlyJournal(id:string){const path=pathFor(id,true),f=fs();assertJournalFileIdle(path);f.unlinkSync(path);remove(f,directory()+'/summaries/'+id+'.json');removeReadingProgress(id);}

/** Full inner-file validation for portable reading backups; normal readers do not compute a second file digest. */
export async function verifyReadOnlyJournal(path:string,work:Work={}){const r=await frames(path,work,undefined,undefined,true);return {title:r.m.document.title,author:r.m.author,created:r.m.created,pages:journalPages(r.m.document).length,pageIds:journalPages(r.m.document).map(p=>p.id),bytes:r.total,checksum:r.fileChecksum};}
