import {spaceStorage,userRoot} from './local-space';
import {nativeDeadline} from './native-deadline';
import {isJournalOutputActive,retainJournalOutput} from './journal-output-storage';
import {disposableFileReferences} from './local-file-references';
import {JournalDocument,journalContent,journalFingerprint,readJournals,validJournal,uid} from './journal-model';
import {journalCoverPage,journalPages} from './journal-book';

export const JOURNAL_PREVIEW_RENDERER='cover-04141-outlines';
export const JOURNAL_SHELF_KEY='bird-assistant.journal.shelf.v1';
const previewKey=(id:string)=>'bird-assistant.journal.preview.v1.'+id;
export interface ShelfRow {id:string;title:string;ratio:string;createdAt?:string;updatedAt:string;cover:string;thumbnail:string;revision:string;pageCount?:number;lastPage?:number;thumbnailHeight?:number;thumbnailRenderer?:string;overlay?:boolean;}
type Shelf={version:1;rows:ShelfRow[]};
const metadata=(d:JournalDocument):ShelfRow=>({id:d.id,title:d.title,ratio:d.ratio,createdAt:d.createdAt,updatedAt:d.updatedAt,
  pageCount:journalPages(d).length,lastPage:Math.max(1,journalPages(d).findIndex(p=>p.id===d.activePageId)+1),cover:journalCoverPage(d).elements.find(e=>e.type==='photo')?.src||'',thumbnail:'',revision:uid()});

/** A disposable index, separate from the atomic document + Undo/Redo source. */
export function readJournalShelf():ShelfRow[]{
  const value=spaceStorage.getStorageSync(JOURNAL_SHELF_KEY) as Shelf;
  if(value?.version===1&&Array.isArray(value.rows)&&value.rows.every(row=>typeof row.id==='string'&&typeof row.title==='string'&&typeof row.updatedAt==='string'&&typeof row.thumbnail==='string'))return value.rows;
  // One migration pass for older installations; never rewrite or evict their journals.
  const documents=readJournals(),rows=documents.map(metadata);
  try{for(const d of documents)spaceStorage.setStorageSync(previewKey(d.id),journalContent(d));spaceStorage.setStorageSync(JOURNAL_SHELF_KEY,{version:1,rows});}catch{/* A full cache must never hide the editable originals. */}
  return rows;
}
export function updateJournalShelf(document:JournalDocument){
  try{
    const rows=readJournalShelf(),previous=rows.find(row=>row.id===document.id),before=previous?readJournalPreview(document.id):null;
    const unchanged=!!before&&journalFingerprint(before)===journalFingerprint(document);
    const next=unchanged&&previous?{...previous,...metadata(document),revision:previous.revision,thumbnail:previous.thumbnail,thumbnailHeight:previous.thumbnailHeight,thumbnailRenderer:previous.thumbnailRenderer}:metadata(document);
    spaceStorage.setStorageSync(previewKey(document.id),journalContent(document));
    spaceStorage.setStorageSync(JOURNAL_SHELF_KEY,{version:1,rows:[next,...rows.filter(row=>row.id!==document.id)]});
    if(!unchanged)discardThumbnail(previous?.thumbnail||'');
  }catch{try{spaceStorage.removeStorageSync(JOURNAL_SHELF_KEY);}catch{/* Source content is already safely saved. */}}
}
export function removeJournalShelf(id:string){
  try{const rows=readJournalShelf();spaceStorage.setStorageSync(JOURNAL_SHELF_KEY,{version:1,rows:rows.filter(row=>row.id!==id)});spaceStorage.removeStorageSync(previewKey(id));discardThumbnail(rows.find(row=>row.id===id)?.thumbnail||'');}catch{try{spaceStorage.removeStorageSync(JOURNAL_SHELF_KEY);}catch{}}
}
export function readJournalPreview(id:string):JournalDocument|null{
  const value=spaceStorage.getStorageSync(previewKey(id));if(validJournal(value)&&value.id===id)return value as JournalDocument;
  const original=readJournals().find(d=>d.id===id);return original?journalContent(original):null;
}
export function saveJournalThumbnail(id:string,revision:string,path:string,height=0,renderer=JOURNAL_PREVIEW_RENDERER,overlay=false){
  const rows=readJournalShelf(),row=rows.find(item=>item.id===id);if(!row||row.revision!==revision)return false;
  spaceStorage.setStorageSync(JOURNAL_SHELF_KEY,{version:1,rows:rows.map(item=>item.id===id?{...item,thumbnail:path,thumbnailHeight:height,thumbnailRenderer:renderer,overlay}:item)});return true;
}
export function discardThumbnail(path:string){
  const prefix=userRoot()+'/journal-previews/';
  if(path&&path.startsWith(prefix)&&/^(?:[^/\\\0]+\.png|cover-[\w-]+\.jpg)$/.test(path.slice(prefix.length))&&!isJournalOutputActive(path))try{const references=disposableFileReferences();if(references.has(path))return;references.confirm();wx.getFileSystemManager().unlinkSync(path);}catch{/* An uncertain source reference keeps the derivative. */}
}
// Store one derivative per committed revision. Never evict user data for a cache write.
// A failed or over-budget copy leaves the verified temporary capture usable in memory.
export function rememberCover(id:string,revision:string,temporary:string,height:number,overlay:boolean){
  if(!userRoot()||!temporary||temporary.startsWith('data:'))return '';
  const dir=userRoot()+'/journal-previews';
  let copied=false;
  const path=dir+'/cover-'+uid().replace(/[^\w-]/g,'')+'.jpg';
  try{
    const fs=wx.getFileSystemManager();
    const rows=readJournalShelf(),row=rows.find(r=>r.id===id);
    if(!row||row.revision!==revision||!fs.copyFileSync||!fs.statSync)return '';
    const size=(fs.statSync(temporary) as WechatMiniprogram.Stats).size;
    if(!(size>0&&size<=256*1024))return '';
    try{fs.accessSync(dir);}catch{fs.mkdirSync(dir,true);}
    const names=fs.readdirSync(dir).filter(n=>/^cover-[\w-]+\.jpg$/.test(n));
    if(names.length>=16||names.length>0&&names.reduce((v,n)=>v+(fs.statSync(dir+'/'+n) as WechatMiniprogram.Stats).size,size)>2*1024*1024)return '';
    if(names.includes(path.slice(dir.length+1)))return '';
    fs.copyFileSync(temporary,path);copied=true;
    if((fs.statSync(path) as WechatMiniprogram.Stats).size===size&&saveJournalThumbnail(id,revision,path,height,JOURNAL_PREVIEW_RENDERER,overlay)){
      if(row.thumbnail!==path)discardThumbnail(row.thumbnail);
      return path;
    }
  }catch{/* The original document and its undo history are independent of this index. */}
  if(copied)discardThumbnail(path);
  return '';
}

export async function captureCover(canvas:WechatMiniprogram.Canvas,width:number,height:number){
  const path=await nativeDeadline<string>((ok,fail)=>wx.canvasToTempFilePath({canvas,width,height,destWidth:width,destHeight:height,fileType:'jpg',quality:.84,success:r=>ok(r.tempFilePath),fail}),10000,'封面预览超时','cover-render');
  if(!path)throw Error('未能生成封面');
  return retainJournalOutput(path);
}

/** Decode small disposable derivatives for the shelf; editable photo sources never change. */
export async function prepareThumbnailDocument(source:JournalDocument,maxEdge=640){
  const document=journalCoverPage(source),temporary:string[]=[];
  // The archive includes playable tracks. Only downsample actual page images.
  // A poster is optional and the renderer can handle a missing poster itself.
  const photos=document.elements.filter(e=>e.type==='photo');
  const images=document.backgroundImage?[...photos,document.backgroundImage]:photos;
  try{for(const image of images.filter(e=>!e.src.startsWith('/journal/assets/papers/')&&!e.src.startsWith('/assets/'))){
    if(typeof wx.compressImage!=='function')continue;
    const info=await nativeDeadline<WechatMiniprogram.GetImageInfoSuccessCallbackResult>((resolve,reject)=>wx.getImageInfo({src:image.src,success:resolve,fail:reject}),8000,'预览素材读取超时','journal-photo-info'),scale=Math.min(1,maxEdge/Math.max(info.width,info.height));if(scale===1)continue;
    const result=await nativeDeadline<WechatMiniprogram.CompressImageSuccessCallbackResult>((resolve,reject)=>wx.compressImage({src:image.src,quality:92,compressedWidth:Math.max(1,Math.round(info.width*scale)),compressedHeight:Math.max(1,Math.round(info.height*scale)),success:resolve,fail:reject}),8000,'预览素材准备超时','journal-photo-copy');
    if(result.tempFilePath!==image.src){temporary.push(result.tempFilePath);image.src=result.tempFilePath;if(image===document.backgroundImage){document.backgroundImage.iw=Math.max(1,Math.round(info.width*scale));document.backgroundImage.ih=Math.max(1,Math.round(info.height*scale));}}
  }}catch(error){for(const path of temporary)try{wx.getFileSystemManager().unlink({filePath:path,fail:()=>{}});}catch{}throw error;}
  return {document,release(){for(const path of temporary)try{wx.getFileSystemManager().unlink({filePath:path,fail:()=>{}});}catch{}}};
}
