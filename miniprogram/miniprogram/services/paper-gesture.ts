export const PAPER_HOLD_MS=1000;
export const PAPER_HOLD_SLOP=10;
export type PaperAction=''|'share'|'delete';

/** Intent follows finger travel; the visual paper follows with resistance. */
export function paperDrag(dx:number,dy:number,viewport=900){
  if(![dx,dy,viewport].every(Number.isFinite))return {cancel:true,action:'' as PaperAction,progress:0,down:false,up:false,style:''};
  if(Math.abs(dx)>=36&&Math.abs(dx)>Math.abs(dy)*.7)return {cancel:true,action:'' as PaperAction,progress:0,down:false,up:false,style:''};
  const threshold=Math.max(130,Math.min(210,viewport*.22));
  const progress=Math.min(1,Math.abs(dy)/threshold),travel=116*(1-Math.exp(-Math.abs(dy)/220));
  const action:PaperAction=Math.abs(dy)>=threshold&&Math.abs(dy)>Math.abs(dx)*1.8?(dy<0?'share':'delete'):'';
  return {cancel:false,action,progress,down:dy>12,up:dy < -12,
    style:`transform:translateY(${Math.sign(dy)*travel}px) rotate(${Math.sign(dy)*progress*2.8}deg) scale(${1-progress*.46});opacity:${dy<0?1:1-Math.max(0,progress-.65)*.6}`};
}

export function paperCloudOpacity(origin:number,height:number,width:number,travel:number,progress:number,boundary:number){
  if(progress<=0||![origin,height,width,travel,progress,boundary].every(Number.isFinite))return 0;
  const scale=1-progress*.46,angle=progress*2.8*Math.PI/180;
  const top=origin+travel*progress-height*.6*scale*Math.cos(angle)-width*.5*scale*Math.sin(angle);
  const approach=Math.max(16,Math.min(64,origin-height*.6-boundary));
  return Math.max(0,Math.min(1,(approach-(top-boundary))/Math.max(1,approach-16)));
}

/** The paper's transform origin arrives at the measured bin mouth before it becomes ready. */
export function paperDeletePose(progress:number,x:number,y:number,width=0,height=0,departing=false){
  const p=Math.max(0,Math.min(1,progress));
  const angle=2.8*Math.PI/180,contact=(height*.4*Math.cos(angle)+width*.5*Math.sin(angle))*.54;
  return `transform:translateX(${x*p}px) translateY(${(y-(departing?0:contact))*p}px) rotate(${p*(departing?12:2.8)}deg) scale(${departing?.08:1-p*.46});opacity:1`;
}

/** Sample once when armed, not on a frame timer; each bird has its own position and appearance phase. */
export function paperFlock(random= Math.random){
  return ['one','two','three','four','five','six'].map((id,index)=>({id,
    style:`left:${Math.round(9+(index%3)*27+random()*12)}%;top:${Math.round(12+(index%2)*43+random()*18)}%;animation-delay:${-Math.round(random()*120)/10}s;animation-duration:${9+Math.round(random()*50)/10}s`}));
}
