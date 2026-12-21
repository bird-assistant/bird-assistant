import {prepareJournalFonts} from './journal-fonts';
import {JournalDocument,JournalElement} from './journal-model';
import {journalCoverPage} from './journal-book';
import {journalThumbnail} from './journal-thumbnail';

/** Disposable cover composition only. Never save this back into the authored document/history. */
export function journalCoverDocument(source:JournalDocument){
  const cover=journalCoverPage(source);
  if(cover.width!==900){
    const scale=900/cover.width;cover.width=900;cover.height*=scale;if(cover.strokes)for(const stroke of cover.strokes){stroke.width*=scale;for(const point of stroke.points){point[0]*=scale;point[1]*=scale;}}
    for(const e of cover.elements){e.x*=scale;e.y*=scale;e.w*=scale;e.h*=scale;e.fontSize*=scale;
      if(e.titleSize)e.titleSize*=scale;
      if(e.titleStyle?.fontSize)e.titleStyle.fontSize*=scale;
      if(e.bodyStyle?.fontSize)e.bodyStyle.fontSize*=scale;
    }
  }
  return cover;
}
export function journalCoverPreview(source:JournalDocument,height=384){return journalThumbnail(journalCoverDocument(source),height);}

// Reader text is rendered in the WebView, which can use different faces from
// the native canvas on a phone. Keep the two layers only when z-order is safe.
function extent(e:JournalElement){
  const angle=e.rotation*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  return {x:e.x+e.w/2,y:e.y+e.h/2,w:(e.w*c+e.h*s)/2,h:(e.h*c+e.w*s)/2};
}
export async function previewLetters(page:JournalDocument,owner:object,onReady?:()=>void,onUnavailable?:()=>void){
  const texts=page.elements.filter(e=>e.type==='text');
  if(!texts.length)return [];
  for(const text of texts){
    const b=extent(text);
    for(const later of page.elements.slice(page.elements.indexOf(text)+1)){
      if(later.type==='text')continue;
      const a=extent(later);
      if(Math.abs(a.x-b.x)<a.w+b.w&&Math.abs(a.y-b.y)<a.h+b.h)return [];
    }
    for(const stroke of page.strokes||[]){
      const pts=stroke.points,dx=b.w+stroke.width,dy=b.h+stroke.width;
      if(!pts.every(p=>p[0]<b.x-dx)&&!pts.every(p=>p[0]>b.x+dx)&&
         !pts.every(p=>p[1]<b.y-dy)&&!pts.every(p=>p[1]>b.y+dy))return [];
    }
  }
  // A slow subpackage must not block the shared shelf rendering queue.
  const ready=await new Promise<boolean>(resolve=>{
    let late=false;const timer=setTimeout(()=>{late=true;resolve(false);},2200);
    void prepareJournalFonts(page,'webview',owner).then(ok=>{clearTimeout(timer);resolve(ok);if(ok&&late)onReady?.();},()=>{clearTimeout(timer);resolve(false);});
  });
  if(!ready){onUnavailable?.();return [];}
  const labels=journalThumbnail({...page,elements:texts},page.height*300/page.width,owner)
    .elements.map(({id,style,rows})=>({id,style,rows:rows.map(row=>({style:row.style,runs:row.runs.map(r=>({style:r.style,text:r.text}))}))}));
  // At most five on-screen pages, with headroom for the bitmap fallback.
  return JSON.stringify(labels).length<=36000?labels:[];
}
export function previewWithoutLetters(page:JournalDocument):JournalDocument{
  return {...page,elements:page.elements.filter(e=>e.type!=='text')};
}
export type PreviewLetters=Awaited<ReturnType<typeof previewLetters>>;
