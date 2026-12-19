export const PAPER_HOLD_MS=1000;
export const PAPER_HOLD_SLOP=10;
export type PaperAction=''|'share'|'delete';

/** Screen coordinates. The heading and actions sit behind the opaque part.
 * Keep the entire feather above the untouched cover, even in a short window. */
export function paperCloudBounds(header:number,headingBottom:number,controlsBottom:number,cardTop:number,tiny=false){
  const top=Math.max(0,header);
  const edge=Math.max(top+2,headingBottom,controlsBottom);
  const room=cardTop>top?cardTop-top:edge-top+(tiny?8:16);
  const height=Math.max(2,Math.min(room-2,edge-top+(tiny?8:16)));
  const feather=height*.39; // opaque core is 61% in the sheet art
  return {top,height,bottom:top+height-feather};
}

/** Intent follows finger travel; the visual paper follows with resistance. */
export function paperDrag(dx:number,dy:number,viewport=900){
  if(![dx,dy,viewport].every(Number.isFinite))return {cancel:true,action:'' as PaperAction,progress:0,down:false,up:false,style:''};
  if(Math.abs(dx)>=36&&Math.abs(dx)>Math.abs(dy)*.7)return {cancel:true,action:'' as PaperAction,progress:0,down:false,up:false,style:''};
  const threshold=dy<0?Math.max(92,Math.min(112,viewport*.125)):Math.max(130,Math.min(210,viewport*.22));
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
  const intent=Math.max(0,Math.min(1,Number.isFinite(progress)?progress:0));
  // The first few millimetres raise the fog. The card then travels under it.
  const p=Math.max(0,(intent-.13)/.87);
  const h=Math.max(1,height),w=Math.max(1,width),margin=Math.min(10,Math.max(0,(bottom-top-2)/2));
  // This envelope includes perspective enlargement of the nearer bottom edge.
  const projection=1.25,space=Math.max(1,bottom-top-margin*2),endAngle=(departing?14:10)*Math.PI/180;
  const endScale=Math.max(.0001,Math.min(departing?.055:.22,space/((h*Math.cos(endAngle)+w*Math.sin(endAngle))*projection)));
  const endTop=(h*.6*Math.cos(endAngle)+w*.5*Math.sin(endAngle))*endScale*projection;
  const occupied=(h*Math.cos(endAngle)+w*Math.sin(endAngle))*endScale*projection;
  const travel=top+margin+(space-occupied)/2+endTop-origin,angle=p*(departing?14:10)*Math.PI/180;
  const scale=(1-p)+endScale*p,y=travel*p;
  const upper=origin+y-(h*.6*Math.cos(angle)+w*.5*Math.sin(angle))*scale*projection;
  const lower=origin+y+(h*.4*Math.cos(angle)+w*.5*Math.sin(angle))*scale*projection;
  // Complete the reveal before the nearest rotated corner touches the feather.
  // The projected upper corner recedes under rotateX. Ignoring that shortening
  // and the change in scale gives a conservative bound on its upward speed.
  const feather=(bottom-top)*.39/.61;
  const gap=origin-h*.6-bottom-feather;
  const firstContact=Math.max(0,gap)/Math.max(1,-travel+w*.5*endAngle);
  const full=Math.min(.28,.13+.87*firstContact);
  const reveal=intent<=.06?0:intent>=full?1:(intent-.06)/(full-.06),fog=reveal*reveal*(3-2*reveal);
  const concealed=p>=.58&&upper>=top-1e-7&&lower<=bottom+1e-7;
  return {scale,top:upper,bottom:lower,fog,style:`transform:translateY(${y}px) perspective(880px) rotateX(${p*(departing?60:48)}deg) rotate(${-p*(departing?14:10)}deg) scale(${scale});opacity:${departing||concealed?0:1}`};
}

/** The paper's transform origin arrives at the measured bin mouth before it becomes ready. */
export function paperDeletePose(progress:number,x:number,y:number,width=0,height=0,departing=false){
  const p=Math.max(0,Math.min(1,progress));
  const angle=10*Math.PI/180,contact=(height*.4*Math.cos(angle)+width*.5*Math.sin(angle))*.34;
  return `transform:translateX(${x*p}px) translateY(${(y-(departing?0:contact))*p}px) perspective(880px) rotateX(${-p*(departing?50:30)}deg) rotate(${p*(departing?18:10)}deg) scale(${departing?.055:1-p*.66});opacity:1`;
}

/** Sample once when armed, not on a frame timer; each bird has its own position and appearance phase. */
export function paperFlock(random= Math.random){
  return ['one','two','three','four','five','six'].map((id,index)=>({id,
    style:`left:${Math.round(8+(index%3)*27+random()*13)}%;top:${Math.round(10+(index%2)*35+random()*21)}%;width:${Math.round(16+random()*11)}px;height:${Math.round(9+random()*5)}px;--bird-x:${Math.round(-14+random()*28)}px;--bird-y:${Math.round(-7+random()*14)}px;--bird-scale:${.96+random()*.08};animation-name:cloud-bird-${index%3};animation-delay:${-Math.round(random()*160)/10}s;animation-duration:${4.5+Math.round(random()*75)/10}s`}));
}
