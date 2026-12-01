import {scrollPage} from '../../services/navigation';

export function speciesScrollTarget(tab:string,top:number,scroll:number,header:number,height:number){
  if(tab==='identity')return 0;
  return top>header+(height-header)/2?Math.max(0,scroll+top-header-18):null;
}

/** The page owns cancellation, so a finger or a new tab immediately takes over. */
export function easeSpeciesScroll(from:number,to:number,active:()=>boolean){
  const duration=Math.min(480,Math.max(260,Math.abs(to-from)*.32)),start=Date.now();
  let timer=0;
  const step=()=>{if(!active())return;const t=Math.min(1,(Date.now()-start)/duration);
    scrollPage({scrollTop:from+(to-from)*(1-Math.pow(1-t,3)),duration:0});
    if(t<1)timer=setTimeout(step,16);
  };
  step();return ()=>clearTimeout(timer);
}

/** Animate one fixed-width layer; changing left/width leaves stale native raster edges. */
export function speciesUnderlineStyle(from:number,to:number,settled=false){
  const left=settled?to:Math.min(from,to),span=settled?1:Math.abs(to-from)+1;
  return `transform:translateX(${left*100}%) scaleX(${span});`;
}
