import {JournalDocument,textLayout} from './journal-model';
import {photoCrop} from './crop';
import {paperSource} from './journal-paper';
import {journalFontFamily} from './journal-appearance';
import {photoPresentation} from './journal-photo';
import {round2} from './numbers';

/** A render-only projection: no document history, source notes or editor state. */
export function journalThumbnail(document:JournalDocument,height=196){
  height=round2(height);
  const scale=height/document.height;
  return {id:document.id,width:document.width===document.height?height:document.width*scale,height,background:document.background,paper:paperSource(document.paper),
    elements:document.elements.map(e=>{
      const crop=photoCrop(e,scale);
      return {...(e.type==='photo'?photoPresentation(e,document,scale):{}),id:e.id,type:e.type,src:e.type==='photo'?e.src:e.type==='text'||e.type==='tape'?'':'/assets/decorations/'+e.type+'.png',color:e.color,font:e.font,
        style:`left:${e.x*scale}px;top:${e.y*scale}px;width:${e.w*scale}px;height:${e.h*scale}px;transform:rotate(${e.rotation}deg);opacity:${e.opacity??1};font-family:${journalFontFamily(e.font)}`,
        imageStyle:`left:${crop.imageX}px;top:${crop.imageY}px;width:${crop.imageW}px;height:${crop.imageH}px`,
        rows:e.type==='text'?textLayout(e,document).rows.map(r=>({text:r.text,style:`top:${r.y*scale}px;width:100%;text-align:${e.textAlign||'left'};font-size:${r.size*scale}px;font-weight:${r.bold?600:400};font-family:${journalFontFamily(e.font)}`})):[]};
    })};
}
