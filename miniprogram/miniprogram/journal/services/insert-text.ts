import {element,JournalDocument} from '../../services/journal-model';

/** Find room for two lines without moving existing edits. Prefer full-width space,
 * then a side column. On dense pages minimize intersection with photos and text. */
export function blankText(d:JournalDocument){
 let best={x:60,y:Math.max(0,d.height-112),w:600},score=Infinity;
 const occupied=d.elements.map(e=>{
  const angle=e.rotation*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  const w=e.w*c+e.h*s,h=e.w*s+e.h*c;
  return {l:e.x+(e.w-w)/2-8,t:e.y+(e.h-h)/2-8,r:e.x+(e.w+w)/2+8,b:e.y+(e.h+h)/2+8};
 });
 for(const w of [600,416,280]){
  for(let y=d.height-114;y>=24;y-=12){
   for(let x=48;x+w<=d.width-36;x+=36){
    let area=0;
    for(const r of occupied)area+=Math.max(0,Math.min(x+w,r.r)-Math.max(x,r.l))*Math.max(0,Math.min(y+80,r.b)-Math.max(y,r.t));
    const cost=area/(w*80)+(600-w)/12000+Math.abs(x-72)/200000;
    if(cost<score){score=cost;best={x,y,w};}
   }
  }
  if(score<.005)break;
 }
 return element('text',{...best,h:40,title:'',text:'',fontSize:28});
}
