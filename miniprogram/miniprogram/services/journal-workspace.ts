import {round2} from './numbers';

/** The available WeChat window determines the layout, including desktop and split windows. */
export function journalWorkspace(width:number,height:number){
  const w=Math.max(0,Number.isFinite(width)?width:0),h=Math.max(0,Number.isFinite(height)?height:0);
  const split=w>=700&&h>=380,triple=split&&w>=1000;
  const inspectorWidth=split?Math.round(triple?Math.min(480,w/3):w/2):w;
  return {journalSplit:split,journalTriple:triple,inspectorWidth,editorPaneWidth:split?w-inspectorWidth:w,
    journalWindowWidth:w,flowHeight:h,flowImageHeight:Math.round(Math.max(72,Math.min(210,((split?w-inspectorWidth:w)-72)/2*.75)))};
}

export function journalEditorPanes(height:number,documentHeight:number,split:boolean,selected=false){
  const h=Math.max(0,height),chrome=h<360?96:128;
  const controls=split?h:selected?Math.min(350,Math.max(72,h*.44)):Math.min(240,Math.max(72,(h-chrome)*.34));
  const stageHeight=round2(Math.max(0,split?h-chrome:Math.min(documentHeight,h-chrome-controls)));
  return {stageHeight,controlsHeight:round2(split?h:Math.max(0,h-chrome-stageHeight))};
}

export function journalDeckLayout(width:number,height:number,ratio='3:4'){
  const parts=ratio.split(':').map(Number),aspect=parts[0]>0&&parts[1]>0?parts[0]/parts[1]:.75;
  const available=Math.max(0,width),maxHeight=Math.max(0,height-22);
  const paperWidth=round2(Math.max(0,Math.min(available*.68,maxHeight*aspect,600)));
  return {deckLaneWidth:available,deckHeight:Math.max(0,height),deckPaperWidth:paperWidth,
    deckPreviewHeight:round2(paperWidth/aspect),deckPitch:Math.max(1,paperWidth*(1+Math.SQRT1_2)/2)};
}

/** Equal faces of an octagonal prism. All faces rotate about the same axis behind the paper. */
export function journalDeckGeometry(slot:number,offset:number,pitch:number){
  const distance=slot+offset/Math.max(1,pitch),angle=distance*Math.PI/4,radius=Math.max(1,pitch)/Math.SQRT1_2;
  return {distance,angle,radius,x:radius*Math.sin(angle),z:radius*(Math.cos(angle)-1),width:2*radius*Math.tan(Math.PI/8)};
}

/** Only three bitmap nodes turn; matching pivot transforms also keep seams joined while settling. */
export function journalDeckPose(slot:number,offset:number,pitch:number){
  const {distance,radius}=journalDeckGeometry(slot,offset,pitch),amount=Math.min(1,Math.abs(distance));
  return 'transform:translateZ(-'+round2(radius)+'px) rotateY('+round2(distance*45)+'deg) translateZ('+round2(radius)+'px);opacity:'+round2(1-amount*.12)+';z-index:'+Math.max(1,10-Math.round(Math.abs(distance)*3));
}

/** Bound decoded RGBA memory as well as each edge. Old 384px previews can be upgraded in idle time. */
export function journalThumbnailSize(width:number,height:number,pixelRatio:number){
  const aspect=width>0&&height>0?width/height:.75,dpr=Math.max(1,Math.min(3,pixelRatio||1));
  let h=Math.max(768,Math.min(1440,520*dpr)),w=h*aspect;
  const shrink=Math.min(1,1440/Math.max(w,h),Math.sqrt(1600000/(w*h)));
  w=Math.max(1,Math.round(w*shrink));h=Math.max(1,Math.round(h*shrink));
  return {width:w,height:h};
}
