import {JournalDocument} from './journal-model';
import {getCanvas,exportCanvas} from './canvas';
import {verifyCapture} from './canvas-png';
import {renderJournal} from './journal-render';
import {journalThumbnailSize} from './journal-workspace';
/** Render source elements again; enlarging a previous thumbnail cannot recover its detail. */
export async function journalBitmap(page:WechatMiniprogram.Page.TrivialInstance,selector:string,document:JournalDocument){
  const size=journalThumbnailSize(document.width,document.height,3),canvas=await getCanvas(page,selector,size.width,size.height);
  try{canvas.getContext('2d').scale(size.width/document.width,size.height/document.height);await renderJournal(canvas,document);const path=await exportCanvas(canvas);await verifyCapture(path,size.width,size.height);return path;}
  finally{canvas.width=1;canvas.height=1;}
}
