import {nativeDeadline} from './native-deadline';
import {discardJournalOutput,isJournalOutputActive,retainJournalOutput,releaseJournalOutput,withJournalQuotaRecovery} from './journal-output-storage';
import {disposableFileReferences} from './local-file-references';
import {JournalDocument,journalContent,journalFingerprint,journalMedia,readJournals,validJournal,uid} from './journal-model';
import {journalCoverPage,journalPages} from './journal-book';

export const JOURNAL_PREVIEW_RENDERER='cover-0498-uniform-fonts';
export const JOURNAL_SHELF_KEY='bird-assistant.journal.shelf.v1';
const previewKey=(id:string)=>'bird-assistant.journal.preview.v1.'+id;
export interface ShelfRow {id:string;title:string;ratio:string;createdAt?:string;updatedAt:string;cover:string;thumbnail:string;revision:string;pageCount?:number;lastPage?:number;thumbnailHeight?:number;thumbnailRenderer?:string;}
type Shelf={version:1;rows:ShelfRow[]};
const metadata=(d:JournalDocument):ShelfRow=>({id:d.id,title:d.title,ratio:d.ratio,createdAt:d.createdAt,updatedAt:d.updatedAt,
  pageCount:journalPages(d).length,lastPage:Math.max(1,journalPages(d).findIndex(p=>p.id===d.activePageId)+1),cover:journalCoverPage(d).elements.find(e=>e.type==='photo')?.src||'',thumbnail:'',revision:uid()});

/** A disposable index, separate from the atomic document + Undo/Redo source. */
export function readJournalShelf():ShelfRow[]{
  const value=wx.getStorageSync(JOURNAL_SHELF_KEY) as Shelf;
  if(value?.version===1&&Array.isArray(value.rows)&&value.rows.every(row=>typeof row.id==='string'&&typeof row.title==='string'&&typeof row.updatedAt==='string'&&typeof row.thumbnail==='string'))return value.rows;
  // One migration pass for older installations; never rewrite or evict their journals.
  const documents=readJournals(),rows=documents.map(metadata);
  try{for(const d of documents)wx.setStorageSync(previewKey(d.id),journalContent(d));wx.setStorageSync(JOURNAL_SHELF_KEY,{version:1,rows});}catch{/* A full cache must never hide the editable originals. */}
  return rows;
}
export function updateJournalShelf(document:JournalDocument){
  try{
    const rows=readJournalShelf(),previous=rows.find(row=>row.id===document.id),before=previous?readJournalPreview(document.id):null;
    const unchanged=!!before&&journalFingerprint(before)===journalFingerprint(document);
    const next=unchanged&&previous?{...previous,...metadata(document),revision:previous.revision,thumbnail:previous.thumbnail,thumbnailHeight:previous.thumbnailHeight,thumbnailRenderer:previous.thumbnailRenderer}:metadata(document);
    wx.setStorageSync(previewKey(document.id),journalContent(document));
    wx.setStorageSync(JOURNAL_SHELF_KEY,{version:1,rows:[next,...rows.filter(row=>row.id!==document.id)]});
    if(!unchanged)discardThumbnail(previous?.thumbnail||'');
  }catch{try{wx.removeStorageSync(JOURNAL_SHELF_KEY);}catch{/* Source content is already safely saved. */}}
}
export function removeJournalShelf(id:string){
  try{const rows=readJournalShelf();wx.setStorageSync(JOURNAL_SHELF_KEY,{version:1,rows:rows.filter(row=>row.id!==id)});wx.removeStorageSync(previewKey(id));discardThumbnail(rows.find(row=>row.id===id)?.thumbnail||'');}catch{try{wx.removeStorageSync(JOURNAL_SHELF_KEY);}catch{}}
}
export function readJournalPreview(id:string):JournalDocument|null{
  const value=wx.getStorageSync(previewKey(id));return validJournal(value)?value as JournalDocument:null;
}
export function saveJournalThumbnail(id:string,revision:string,path:string,height=0,renderer=JOURNAL_PREVIEW_RENDERER){
  const rows=readJournalShelf(),row=rows.find(item=>item.id===id);if(!row||row.revision!==revision)return false;
  wx.setStorageSync(JOURNAL_SHELF_KEY,{version:1,rows:rows.map(item=>item.id===id?{...item,thumbnail:path,thumbnailHeight:height,thumbnailRenderer:renderer}:item)});return true;
}
export function discardThumbnail(path:string){
  const prefix=wx.env?.USER_DATA_PATH+'/journal-previews/';
  if(path&&path.startsWith(prefix)&&/^[^/\\\0]+\.png$/.test(path.slice(prefix.length))&&!isJournalOutputActive(path))try{const references=disposableFileReferences();if(references.has(path))return;references.confirm();wx.getFileSystemManager().unlinkSync(path);}catch{/* An uncertain source reference keeps the derivative. */}
}
export async function persistJournalThumbnail(temporary:string,id:string,revision:string){
  const fs=wx.getFileSystemManager(),folder=wx.env.USER_DATA_PATH+'/journal-previews';
  try{fs.accessSync(folder);}catch{fs.mkdirSync(folder,true);}
  const path=retainJournalOutput(folder+'/'+encodeURIComponent(id).slice(0,80)+'-'+revision+'-'+JOURNAL_PREVIEW_RENDERER+'-'+uid()+'.png');
  try{await withJournalQuotaRecovery(()=>nativeDeadline<void>((resolve,reject)=>fs.copyFile({srcPath:temporary,destPath:path,success:()=>resolve(),fail:reject}),12000,'手帐预览保存超时，可重试；原件仍保留。','journal-cache-save'),[temporary,path]);}catch(error){discardJournalOutput(path);throw error;}releaseJournalOutput(path);discardJournalOutput(temporary);return path;
}

/** Decode small disposable derivatives for the shelf; editable photo sources never change. */
export async function prepareThumbnailDocument(source:JournalDocument,maxEdge=640){
  const document=journalCoverPage(source),temporary:string[]=[];
  try{for(const image of journalMedia(document).filter(e=>!e.src.startsWith('/assets/'))){
    if(typeof wx.compressImage!=='function')continue;
    const info=await nativeDeadline<WechatMiniprogram.GetImageInfoSuccessCallbackResult>((resolve,reject)=>wx.getImageInfo({src:image.src,success:resolve,fail:reject}),8000,'预览素材读取超时','journal-photo-info'),scale=Math.min(1,maxEdge/Math.max(info.width,info.height));if(scale===1)continue;
    const result=await nativeDeadline<WechatMiniprogram.CompressImageSuccessCallbackResult>((resolve,reject)=>wx.compressImage({src:image.src,quality:92,compressedWidth:Math.max(1,Math.round(info.width*scale)),compressedHeight:Math.max(1,Math.round(info.height*scale)),success:resolve,fail:reject}),8000,'预览素材准备超时','journal-photo-copy');
    if(result.tempFilePath!==image.src){temporary.push(result.tempFilePath);image.src=result.tempFilePath;if(image===document.backgroundImage){document.backgroundImage.iw=Math.max(1,Math.round(info.width*scale));document.backgroundImage.ih=Math.max(1,Math.round(info.height*scale));}}
  }}catch(error){for(const path of temporary)try{wx.getFileSystemManager().unlink({filePath:path,fail:()=>{}});}catch{}throw error;}
  return {document,release(){for(const path of temporary)try{wx.getFileSystemManager().unlink({filePath:path,fail:()=>{}});}catch{}}};
}
