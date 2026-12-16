import {elasticTabStyle} from '../../services/elastic-tabs';
/** Animate the two edges, as in the forum. Scaling a rounded box distorts its corners. */
export function libraryIndicator(from:number,to:number,vertical=false,settled=false){
 const start=settled?to:Math.min(from,to),span=settled?1:Math.abs(to-from)+1;
 return vertical?'top:'+(start*44+2)+'px;height:'+(span*44-4)+'px;':elasticTabStyle(from,to,3,settled);
}
export interface LibraryJelly {from:number;to:number;span:number;count:number;at:number;}
export const LIBRARY_JELLY_MS=420;
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
/** The same samples feed CSS and interruption recovery; no animation-frame bridge updates. */
function jellyFrame(m:LibraryJelly,t:number){
 const progress=t===1?1:1-Math.exp(-7*t)*(Math.cos(10*t)+.7*Math.sin(10*t));
 const span=1+(m.span-1)*(1-t)*(1-t)+Math.min(.5,Math.abs(m.to-m.from)*.32)*Math.sin(2.8*Math.PI*t)*Math.exp(-2.3*t);
 const width=clamp(t===1?1:span,.86,Math.min(1.5,m.count));
 const center=m.from+(m.to-m.from)*progress+.5;
 return {position:clamp(center-width/2,0,Math.max(0,m.count-width)),span:width};
}
export function sampleLibraryJelly(m:LibraryJelly,now:number){
 const t=clamp((now-m.at)/LIBRARY_JELLY_MS,0,1),index=Math.min(15,Math.floor(t*16)),u=t===1?1:t*16-index;
 const a=jellyFrame(m,index/16),b=jellyFrame(m,(index+1)/16);
 return {position:a.position+(b.position-a.position)*u,span:a.span+(b.span-a.span)*u};
}
export function libraryJelly(from:number,to:number,count:number,now:number,previous?:LibraryJelly|null){
 count=clamp(Math.floor(count)||1,1,100);to=clamp(to,0,count-1);
 const start=previous&&previous.count===count?sampleLibraryJelly(previous,now):{position:clamp(from,0,count-1),span:1};
 return {from:start.position+(start.span-1)/2,to,span:start.span,count,at:now};
}
export function libraryJellyStyle(m:LibraryJelly,vertical=false){
 const f=(n:number)=>String(Math.round(n*10000)/10000),size=100/m.count;
 if(!vertical)return elasticTabStyle(m.from,m.to,m.count);
 let style=libraryIndicator(m.to,m.to,true,true);
 for(let i=0;i<=16;i++){
  const frame=jellyFrame(m,i/16),squeeze=Math.max(0,frame.span-1),inset=(vertical?2:4)+Math.min(1.4,squeeze*5);
  const position=vertical?f(frame.position*44+2)+'px':'calc('+f(frame.position*size)+'% + 4px)';
  const extent=vertical?f(frame.span*44-4)+'px':'calc('+f(frame.span*size)+'% - 8px)';
  style+=';--j'+i+'p:'+position+';--j'+i+'e:'+extent+';--j'+i+'i:'+f(inset)+'px;--j'+i+'r:'+f((vertical?9:10)+Math.min(4,squeeze*16))+'px';
 }
 return style;
}
/** Preserve a visible selected row; only reveal a row beyond the current rail viewport. */
export function atlasRailScroll(index:number,current:number,height:number,count:number){
 const max=Math.max(0,count*44-height),top=index*44,bottom=top+44,scroll=clamp(current,0,max);
 return top<scroll?clamp(top,0,max):bottom>scroll+height?clamp(bottom-height,0,max):scroll;
}
export interface AtlasAnchor {id:string;top:number;}
/** Cached document offsets keep scrolling free of selector queries and per-frame bridge work. */
export function activeAtlasOrder(anchors:AtlasAnchor[],scrollTop:number,header:number){
 if(!anchors.length)return '';let lo=0,hi=anchors.length-1;const line=scrollTop+header+16;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(anchors[mid].top<=line)lo=mid;else hi=mid-1;}return anchors[lo].id;
}
export function nextLibraryCover(previous:string,random=Math.random){
 const choices=['woodland','waterside'].filter(name=>name!==previous),index=Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)));
 return choices[index]||'woodland';
}
