import {JournalDocument} from './journal-model';
import {getCanvas,exportCanvas} from './canvas';
import {verifyCapture} from './canvas-png';
import {renderJournal} from './journal-render';
import {discardJournalOutput} from './journal-output-storage';
/** Render source elements again; enlarging a previous thumbnail cannot recover its detail. */
export async function journalBitmap(page:WechatMiniprogram.Page.TrivialInstance,selector:string,document:JournalDocument,options:{width?:number;height?:number;transparent?:boolean}={}){
  const factor=Math.min(1920/document.width,1920/document.height,Math.sqrt(2764800/(document.width*document.height))),size={width:options.width||Math.round(document.width*factor),height:options.height||Math.round(document.height*factor)},canvas=await getCanvas(page,selector,size.width,size.height);
  try{canvas.getContext('2d').scale(size.width/document.width,size.height/document.height);await renderJournal(canvas,document,{owner:page,transparent:options.transparent});const path=await exportCanvas(canvas);try{await verifyCapture(path,size.width,size.height);return path;}catch(error){discardJournalOutput(path);throw error;}}
  finally{canvas.width=1;canvas.height=1;}
}
