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

/** The complete rotated cover fits inside the measured fog at the drag's hard stop. */
export function paperSharePose(progress:number,origin:number,width:number,height:number,top:number,bottom:number,departing=false){
  const p=Math.max(0,Math.min(1,Number.isFinite(progress)?progress:0));
  const h=Math.max(1,height),w=Math.max(1,width),space=Math.max(1,bottom-top-24),endAngle=(departing?12:8)*Math.PI/180;
  const endScale=Math.max(.001,Math.min(departing?.08:.32,space/(h*Math.cos(endAngle)+w*Math.sin(endAngle))));
  const endTop=(h*.6*Math.cos(endAngle)+w*.5*Math.sin(endAngle))*endScale;
  const occupied=(h*Math.cos(endAngle)+w*Math.sin(endAngle))*endScale;
  const travel=top+12+(bottom-top-24-occupied)/2+endTop-origin,angle=p*(departing?12:8)*Math.PI/180;
  const scale=(1-p)+endScale*p,y=travel*p;
  const upper=origin+y-(h*.6*Math.cos(angle)+w*.5*Math.sin(angle))*scale;
  const lower=origin+y+(h*.4*Math.cos(angle)+w*.5*Math.sin(angle))*scale;
  const approach=Math.max(16,Math.min(64,origin-h*.6-bottom));
  const fog=p?Math.max(0,Math.min(1,(approach-(upper-bottom))/Math.max(1,approach-16))):0;
  return {scale,top:upper,bottom:lower,fog,style:`transform:translateY(${y}px) rotate(${-p*(departing?12:8)}deg) scale(${scale});opacity:${departing?0:Math.max(0,1-Math.max(0,(p-.88)/.12))}`};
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
    style:`left:${Math.round(8+(index%3)*27+random()*13)}%;top:${Math.round(10+(index%2)*35+random()*21)}%;width:${Math.round(16+random()*11)}px;height:${Math.round(9+random()*5)}px;--bird-x:${Math.round(-14+random()*28)}px;--bird-y:${Math.round(-7+random()*14)}px;--bird-scale:${.96+random()*.08};animation-name:cloud-bird-${index%3};animation-delay:${-Math.round(random()*160)/10}s;animation-duration:${4.5+Math.round(random()*75)/10}s`}));
}
