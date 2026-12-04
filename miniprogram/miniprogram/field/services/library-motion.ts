/** One fixed-size highlight moves and stretches; buttons never retain painted selection backgrounds. */
export function libraryIndicator(from:number,to:number,vertical=false,settled=false){
 const start=settled?to:Math.min(from,to),span=settled?1:Math.abs(to-from)+1;
 return vertical?'transform:translateY('+(start*38)+'px) scaleY('+span+');':'transform:translateX('+(start*100)+'%) scaleX('+span+');';
}
export function nextLibraryCover(previous:string,random=Math.random){
 const choices=['woodland','waterside'].filter(name=>name!==previous),index=Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)));
 return choices[index]||'woodland';
}
