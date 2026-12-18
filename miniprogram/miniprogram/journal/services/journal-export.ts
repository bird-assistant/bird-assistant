import {confirmStaticMedia,hasJournalClips} from './journal-static';
import {journalExportStamp,journalExportName} from './journal-export-name';
import {retainJournalOutput,withJournalQuotaRecovery} from '../../services/journal-output-storage';
import {JournalDocument,journalContent} from '../../services/journal-model';
import {journalPages,journalPageDocument} from '../../services/journal-book';
import {journalBitmap} from '../../services/journal-bitmap';
import {nativeOperation} from '../../services/native-deadline';
import {discardJournalOutput,reclaimJournalOutputs} from '../../services/journal-output-storage';

type Work={current?:()=>boolean;progress?:(page:number,total:number)=>void};
export class JournalPngExportError extends Error {
  constructor(readonly saved:number,readonly total:number,readonly cause:unknown){super(saved?'已保存 '+saved+' / '+total+' 页；其余页面未保存，手帐原件仍保留。':'相册保存未完成，手帐原件仍保留。');}
}
/** Capture/save/release one page at a time, always in book order, independently of the editor's active page. */
export async function saveJournalPngs(source:JournalDocument,page:WechatMiniprogram.Page.TrivialInstance,selector:string,work:Work={}){
  const document=journalContent(source),pages=journalPages(document);let saved=0;const stamp=journalExportStamp();
  if(hasJournalClips(document)&&!await confirmStaticMedia(document))throw Error('已取消静态导出，手帐与素材仍保留。');if(work.current&&!work.current())throw Error('已暂停保存。');
  reclaimJournalOutputs();
  try{
    for(let i=0;i<pages.length;i++){
      if(work.current&&!work.current())throw new Error('已暂停保存。');
      work.progress?.(i+1,pages.length);
      const captured=await journalBitmap(page,selector,journalPageDocument(document,pages[i].id));let path=captured;
      try{
        path=await namedAlbumPage(captured,journalExportName(document.title,stamp,i+1));
        if(work.current&&!work.current())throw new Error('已暂停保存。');
        await nativeOperation<void>((resolve,reject)=>wx.saveImageToPhotosAlbum({filePath:path,success:()=>resolve(),fail:reject}),'相册保存未完成，请检查权限后重试。','journal-album-save');saved++;
      }finally{discardJournalOutput(path);if(path!==captured)discardJournalOutput(captured);}
    }
    return {saved,total:pages.length};
  }catch(error){throw new JournalPngExportError(saved,pages.length,error);}
}

async function namedAlbumPage(source:string,name:string){
 const fs=wx.getFileSystemManager?.(),root=wx.env?.USER_DATA_PATH;if(!root||typeof fs?.copyFile!=='function')return source;
 const folder=root+'/journal-exports';try{fs.mkdirSync(folder,true);}catch{}
 const path=retainJournalOutput(folder+'/'+name);
 try{await withJournalQuotaRecovery(()=>nativeOperation<void>((resolve,reject)=>fs.copyFile({srcPath:source,destPath:path,success:()=>resolve(),fail:reject}),'图片命名未完成，请重试。','journal-export-name'),[source,path]);return path;}
 catch(error){discardJournalOutput(path);throw error;}
}
