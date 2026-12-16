import {journalDecorations} from '../../services/journal-appearance';
import {element,JournalDocument} from '../../services/journal-model';
import {round2} from '../../services/numbers';

export const ornamentGroups=['鸟与印记','林间与水岸','天色与纸饰'].map((name,index)=>({
  name,items:journalDecorations.slice(index*8,index*8+8)
}));

/** Try margins before the middle. Keep the drawing's proportion and every existing layer. */
export function insertOrnament(d:JournalDocument,type:string){
  const art=journalDecorations.find(item=>item.id===type)!;
  const ratio=art.width/art.height,longEdge=Math.min(type==='frame'?240:ratio>2?196:150,d.width-48,d.height-48);
  const w=round2(longEdge*Math.min(1,ratio)),h=round2(longEdge/Math.max(1,ratio));
  let x=24,y=24,score=Infinity;
  const occupied=d.elements.map(e=>{
    const angle=e.rotation*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    const halfW=(e.w*c+e.h*s)/2+8,halfH=(e.w*s+e.h*c)/2+8;
    return {cx:e.x+e.w/2,cy:e.y+e.h/2,halfW,halfH};
  });
  for(const col of [.67,.15,.45,0,.82,1]){
    for(const row of [.5,.25,.67,.125,.75,.375,.625,0,.875,1]){
      const left=24+(d.width-w-48)*col,top=24+(d.height-h-48)*row;
      let area=0;
      for(const box of occupied){
        const dx=Math.min(left+w,box.cx+box.halfW)-Math.max(left,box.cx-box.halfW);
        const dy=Math.min(top+h,box.cy+box.halfH)-Math.max(top,box.cy-box.halfH);
        if(dx>0&&dy>0)area+=dx*dy;
      }
      // Keep room below and to the right for a first corner drag. Do not cover a photo to do so.
      const growth=Math.min((d.width-left-26)/w,(d.height-top-26)/h);
      const cost=area+Math.max(0,2-growth);
      if(cost<score){score=cost;x=round2(left);y=round2(top);}
      if(!score)break;
    }
    if(!score)break;
  }
  return element(type,{x,y,w,h,color:'#b7be90',ornamentOriginalRatio:ratio,ornamentRatioLocked:true});
}
