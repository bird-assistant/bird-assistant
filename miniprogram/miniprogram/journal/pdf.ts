import {userRoot} from '../services/local-space';
import {confirmStaticMedia,hasJournalClips} from './services/journal-static';
import {journalExportStamp,journalExportName} from './services/journal-export-name';
import {readBinaryFile} from './services/binary-file';
import {jpegDimensions} from './services/canvas-jpeg';
import {reclaimJournalOutputs,retainJournalOutput,releaseJournalOutput,isJournalQuotaError} from '../services/journal-output-storage';
import {JournalDocument,journalContent} from '../services/journal-model';
import {journalPages,journalPageDocument} from '../services/journal-book';

type Capture={path:string;release:()=>void};
type Work={current?:()=>boolean;progress?:(current:number,total:number)=>void};
const active=(work:Work)=>{if(work.current&&!work.current())throw new Error('整本导出已暂停。');};
export {jpegDimensions} from './services/canvas-jpeg';
/** A page is captured, appended and released before decoding the next one. */
export async function exportJournalPdf(source:JournalDocument,capture:(page:JournalDocument)=>Promise<Capture>,work:Work={},retry=true):Promise<string>{
  active(work);if(retry&&hasJournalClips(source)&&!await confirmStaticMedia(source))throw Error('已取消导出。');active(work);reclaimJournalOutputs();const document=journalContent(source),pages=journalPages(document),fs=wx.getFileSystemManager(),folder=userRoot()+'/journal-exports';
  if(typeof fs.appendFileSync!=='function')throw new Error('当前微信不支持整本导出，请更新微信后重试。');
  try{fs.mkdirSync(folder,true);}catch{}
  const path=retainJournalOutput(folder+'/'+journalExportName(document.title,journalExportStamp())),offsets:number[]=[0];let offset=0;
  const append=(data:string|ArrayBuffer)=>{fs.appendFileSync(path,data,typeof data==='string'?'binary':undefined);offset+=typeof data==='string'?data.length:data.byteLength;if(offset>64*1024*1024)throw new Error('整本文件超过 64 MB，请减少大图后重试。');};
  const object=(id:number,body:string)=>{offsets[id]=offset;append(id+' 0 obj\n'+body+'\nendobj\n');};
  try{
    fs.writeFileSync(path,'%PDF-1.4\n','binary');offset=9;
    object(1,'<< /Type /Catalog /Pages 2 0 R >>');object(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_p,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
    for(let i=0;i<pages.length;i++){
      active(work);work.progress?.(i+1,pages.length);const image=await capture(journalPageDocument(document,pages[i].id));
      try{
        active(work);const bytes=readBinaryFile(image.path),{width,height}=jpegDimensions(bytes),pageId=3+i*3,streamId=pageId+1,imageId=pageId+2,w=540,h=Math.round(w*height/width*100)/100;
        object(pageId,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /P'+i+' '+imageId+' 0 R >> >> /Contents '+streamId+' 0 R >>');
        const stream='q\n'+w+' 0 0 '+h+' 0 0 cm\n/P'+i+' Do\nQ\n';object(streamId,'<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
        offsets[imageId]=offset;append(imageId+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.byteLength+' >>\nstream\n');append(new Uint8Array(bytes).buffer);append('\nendstream\nendobj\n');
      }finally{image.release();}
      await new Promise<void>(resolve=>setTimeout(resolve,0));
    }
    active(work);const xref=offset,size=3+pages.length*3;if(offsets.length!==size||offsets.some((v,i)=>i>0&&!v))throw new Error('整本目录未完成，请重试。');
    append('xref\n0 '+size+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+size+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');return path;
  }catch(error){try{fs.unlinkSync(path);}catch{}if(retry&&isJournalQuotaError(error)&&reclaimJournalOutputs(true).removed)return exportJournalPdf(source,capture,work,false);throw error;}finally{releaseJournalOutput(path);}
}
