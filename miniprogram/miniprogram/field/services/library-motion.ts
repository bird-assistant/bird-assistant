import {elasticTabStyle} from '../../services/elastic-tabs';
/** Animate the two edges, as in the forum. Scaling a rounded box distorts its corners. */
export function libraryIndicator(from:number,to:number,vertical=false,settled=false){
 const start=settled?to:Math.min(from,to),span=settled?1:Math.abs(to-from)+1;
 return vertical?'top:'+(start*38+2)+'px;height:'+(span*38-4)+'px;':elasticTabStyle(from,to,3,settled);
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
