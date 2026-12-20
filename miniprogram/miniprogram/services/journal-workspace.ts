import {round2} from './numbers';

/** The available WeChat window determines the layout, including desktop and split windows. */
export function journalWorkspace(width:number,height:number){
  const w=Math.max(0,Number.isFinite(width)?width:0),h=Math.max(0,Number.isFinite(height)?height:0);
  const split=w>=700&&h>=380,triple=split&&w>=1000;
  const editorSplit=w>=640&&h>=270;
  const inspectorWidth=editorSplit?Math.round(triple?Math.min(480,w/3):w/2):w;
  return {journalSplit:split,journalTriple:triple,editorSplit,inspectorWidth,editorPaneWidth:editorSplit?w-inspectorWidth:w,
    journalWindowWidth:w,flowHeight:h,pickedViewportHeight:Math.round(Math.max(24,Math.min(125,(h-230)*.4))),flowImageHeight:Math.round(Math.max(72,Math.min(210,((split?w-inspectorWidth:w)-72)/2*.75)))};
}

// Name + actions + space on both sides of paper + caption + lower inset.
export const editorChrome=(height:number)=>height<548?46+52+18+20+4:54+60+18+28+12;
// When the actions fit, give the two button rows room above the gesture area.
// Otherwise, start the second row below the fold instead of slicing its buttons.
export function journalEditorPanes(height:number,documentHeight:number,split:boolean,selected=false,safeBottom=0){
  const h=Math.max(0,height),chrome=editorChrome(h);
  if(!split&&h<360)return {stageHeight:Math.max(120,Math.min(documentHeight,h-240)),controlsHeight:Math.max(120,h-240),mediaGap:12};
  const safe=Math.min(60,Math.max(0,safeBottom)),budget=h-chrome-120;
  const firstRow=12+44+18+44+1+16+44;
  const both=firstRow+12+48+12+16+safe;
  // Leave at least eight pixels between the second row and the gesture inset.
  const fitBoth=firstRow+12+48+8+safe;
  // The brush and page controls share one envelope to keep the page at the same scale.
  const controls=split?h:selected?Math.min(350,Math.max(72,h*.44)):
    budget>=fitBoth?Math.min(both,budget):Math.min(firstRow+safe+12,Math.max(72,budget));
  const stageHeight=round2(Math.max(0,split?h-chrome:Math.min(documentHeight,h-chrome-controls)));
  const controlsHeight=round2(split?h:Math.max(0,h-chrome-stageHeight));
  return {stageHeight,controlsHeight,mediaGap:split||selected||controlsHeight>=fitBoth?12:Math.max(12,Math.ceil(controlsHeight-firstRow)+8)};
}

export function journalDeckLayout(width:number,height:number,_documentRatio='3:4'){
  // The tallest possible page sets the slot envelope. Each cover uses its own aspect inside it.
  const aspect=.75;
  const available=Math.max(0,width),maxHeight=Math.max(0,height-(height<32?2:22));
  const paperWidth=round2(Math.max(0,Math.min(available*.74,maxHeight*aspect,600)));
  return {deckLaneWidth:available,deckHeight:Math.max(0,height),deckPaperWidth:paperWidth,
    deckPreviewHeight:round2(paperWidth/aspect),deckPitch:Math.max(1,paperWidth*.73),deckPerspective:Math.max(1,paperWidth*6)};
}

/** E reference: 5% inner gap, 90% near-edge height, and only a narrow side strip in the viewport. */
export function journalDeckGeometry(slot:number,offset:number,pitch:number){
  const distance=slot+offset/Math.max(1,pitch),amount=Math.abs(distance),width=Math.max(1,pitch)/.73,angle=distance*Math.PI/3;
  const centre=.55/.9+.25,depth=6*(1/.9-1)+Math.sqrt(3)/4;
  const bend=amount<=1?Math.sign(distance)*.1*amount*(1-amount):0;
  return {distance,angle,width,perspective:width*6,x:width*(centre*distance+bend),z:-width*depth*distance*distance};
}

/** Three cached bitmap nodes, with the reference's separate covers rather than joined prism walls. */
export function journalDeckPose(slot:number,offset:number,pitch:number){
  const {distance,x,z,perspective}=journalDeckGeometry(slot,offset,pitch),amount=Math.min(1,Math.abs(distance));
  // A settled cover needs no 3D layer. Each moving/side cover owns the same centred projection.
  if(distance===0)return 'transform:none;opacity:1;z-index:10';
  return 'transform:perspective('+round2(perspective)+'px) translateX('+round2(x)+'px) translateZ('+round2(z)+'px) rotateY('+round2(distance*60)+'deg);opacity:'+round2(1-amount*.1)+';z-index:'+Math.max(1,10-Math.round(Math.abs(distance)*3));
}

/** A finite three-position window. Only interior transitions travel the window itself. */
export const JOURNAL_DOT_PITCH=44;
export function journalDeckDots(index:number,count:number,offset=0,pitch=1){
  const total=Math.max(0,Math.floor(count)),current=Math.max(0,Math.min(total-1,index));
  const position=Math.max(0,Math.min(total-1,current-Math.max(-1,Math.min(1,offset/Math.max(1,pitch)))));
  const windowStart=Math.max(0,Math.min(Math.max(0,total-3),position-1));
  const slots=total>=3?Array.from({length:5},(_,i)=>Math.floor(windowStart)-1+i):Array.from({length:total},(_,i)=>i);
  return slots.map(item=>{
    const available=item>=0&&item<total;
    const distance=total>=3?item-windowStart-1:item-(total-1)/2;
    const amount=Math.abs(distance),focus=available?Math.max(0,1-Math.abs(item-position)):0;
    const scale=amount<=1?1+focus*.5:Math.max(.2,1-(amount-1)*.8);
    const opacity=total>=3?Math.max(0,Math.min(1,2-amount)):amount<=1?1:0;
    const from=[159,180,168],to=[63,150,110],color=from.map((value,i)=>Math.round(value+(to[i]-value)*focus));
    return {id:'dot'+item,index:item,available,visible:opacity>.5,
      style:`transform:translateX(${distance*JOURNAL_DOT_PITCH}px);opacity:${opacity}`,
      dotStyle:`transform:scale(${scale});background:rgb(${color.join(',')})`};
  });
}

/** One static cover, capped at 960 px high and under 0.7 megapixels. */
export function journalThumbnailSize(width:number,height:number,pixelRatio:number){
  const aspect=width>0&&height>0?width/height:.75,dpr=Math.max(1,Math.min(2,pixelRatio||1));
  let h=Math.max(512,Math.min(960,480*dpr)),w=h*aspect;
  const shrink=Math.min(1,960/Math.max(w,h),Math.sqrt(691200/(w*h)));
  w=Math.max(1,Math.round(w*shrink));h=Math.max(1,Math.round(h*shrink));
  return {width:w,height:h};
}
