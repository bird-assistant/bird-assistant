import {mediaElement,clipLabel} from './journal-media-model';
import {JournalDocument,textLayout} from './journal-model';
import {photoCrop} from './crop';
import {paperSource} from './journal-paper';
import {journalDisplayRuns,journalFontFamily,journalLineStyle} from './journal-appearance';
import {photoPresentation} from './journal-photo';
import {round2} from './numbers';
import {backgroundProjection} from './journal-background';

/** A render-only projection: no document history, source notes or editor state. */
export function journalThumbnail(document:JournalDocument,height=196){
  height=round2(height);
  const scale=height/document.height;
  return {id:document.id,width:document.width===document.height?height:document.width*scale,height,inkWidth:document.width,inkHeight:document.height,inkScale:scale,strokes:document.strokes||[],background:document.background,backgroundLayer:backgroundProjection(document,scale),paper:paperSource(document.paper),
    elements:document.elements.map(e=>{
      const crop=photoCrop(e,scale),cardHeight=e.h*scale,cardFont=Math.max(5,Math.min(11,cardHeight*.45));
      return {...(e.type==='photo'?photoPresentation(e,document,scale):{}),id:e.id,type:e.type,media:mediaElement(e.type)&&e.media?{title:e.media.title,label:clipLabel(e.type,e.media),poster:e.media.poster||'',kind:e.type,compact:cardHeight<36,copyStyle:`padding:${cardHeight<36?0:5}px ${cardHeight<36?4:8}px`,labelStyle:`font-size:${cardFont}px;line-height:${Math.min(cardHeight,cardFont*1.35)}px`}:null,src:mediaElement(e.type)?e.media?.poster||'':e.type==='photo'?e.src:e.type==='text'||e.type==='tape'?'':'/assets/decorations/'+e.type+'.png',color:e.color,font:e.font,
        style:`left:${e.x*scale}px;top:${e.y*scale}px;width:${e.w*scale}px;height:${e.h*scale}px;transform:rotate(${e.rotation}deg);opacity:${e.opacity??1};font-family:${journalFontFamily(e.font)}`,
        imageStyle:`left:${crop.imageX}px;top:${crop.imageY}px;width:${crop.imageW}px;height:${crop.imageH}px`,
        rows:e.type==='text'?textLayout(e,document).rows.map(r=>({text:r.text,runs:journalDisplayRuns(r.font,r.text),style:journalLineStyle(r,scale)})):[]};
    })};
}
