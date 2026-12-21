// Numerals have a 16 x 24 design box. Counter paths wind opposite their outlines.
// Keeping them in the PNG makes the bounds independent of native fonts and zoom.
const outlines:Record<string,string>={
  '0':'M8 0 Q16 0 16 12 Q16 24 8 24 Q0 24 0 12 Q0 0 8 0 M8 4 Q5 4 5 12 Q5 20 8 20 Q11 20 11 12 Q11 4 8 4',
  '1':'M1 6 L8 0 L12 0 L12 20 L16 20 L16 24 L1 24 L1 20 L7 20 L7 6 L3 10',
  '2':'M0 7 Q1 0 8 0 Q16 0 16 7 Q16 11 11 16 L7 20 L16 20 L16 24 L0 24 L0 20 L8 12 Q11 9 11 7 Q11 4 8 4 Q5 4 5 8',
  '3':'M0 6 Q1 0 8 0 Q16 0 16 6 Q16 10 12 11.5 Q16 13 16 17 Q16 24 8 24 Q1 24 0 18 L4.5 17 Q5 20 8 20 Q11 20 11 17 Q11 14 7 14 L5 14 L5 10 L7 10 Q11 10 11 7 Q11 4 8 4 Q5 4 4.5 7',
  '4':'M0 14 L8 0 L14 0 L14 14 L16 14 L16 18 L14 18 L14 24 L9 24 L9 18 L0 18 M4 14 L9 14 L9 5',
  '5':'M1 0 L15 0 L15 4 L5 4 L5 9 Q6 8 9 8 Q16 8 16 16 Q16 24 8 24 Q1 24 0 18 L4.5 17 Q5 20 8 20 Q11 20 11 16 Q11 12 8 12 Q6 12 5 14 L.5 13',
  '6':'M15.5 5 L11 6 Q10 4 8 4 Q5 4 5 10 Q7 8 9 8 Q16 8 16 16 Q16 24 8 24 Q0 24 0 13 Q0 0 8 0 Q14 0 15.5 5 M8 12 Q5 12 5 16 Q5 20 8 20 Q11 20 11 16 Q11 12 8 12',
  '7':'M0 0 L16 0 L16 4 Q9 14 8 24 L2.5 24 Q4 13 11 4 L0 4',
  '8':'M8 0 Q16 0 16 6 Q16 10 12.5 11.5 Q16 13 16 17 Q16 24 8 24 Q0 24 0 17 Q0 13 3.5 11.5 Q0 10 0 6 Q0 0 8 0 M8 4 Q5 4 5 7 Q5 10 8 10 Q11 10 11 7 Q11 4 8 4 M8 13.5 Q5 13.5 5 17 Q5 20 8 20 Q11 20 11 17 Q11 13.5 8 13.5',
  '9':'M.5 19 L5 18 Q6 20 8 20 Q11 20 11 14 Q9 16 7 16 Q0 16 0 8 Q0 0 8 0 Q16 0 16 11 Q16 24 8 24 Q2 24 .5 19 M8 4 Q5 4 5 8 Q5 12 8 12 Q11 12 11 8 Q11 4 8 4',
  '+':'M0 10 L6 10 L6 4 L10 4 L10 10 L16 10 L16 14 L10 14 L10 20 L6 20 L6 14 L0 14'
};
const glyphs:Record<string,string[]>={};
for(const key of Object.keys(outlines))glyphs[key]=outlines[key].match(/[MLQ]|[.0-9]+/g)!;
export type MarkerFrame='swift'|'egret'|'white-eye';
export function markerFrame(count:number,variant:string):MarkerFrame{
  if(/egret|swan|finder/.test(variant))return 'egret';
  if(/tit|white-eye/.test(variant)||variant.startsWith('private'))return 'white-eye';
  if(/kingfisher|swift/.test(variant))return 'swift';
  return count<5?'white-eye':'swift';
}
export function markerBox(count:number,frame:MarkerFrame){
  const text=count>9999?'9999+':String(count);
  const n=text.length;
  // Optical centres and measured clear areas of the three different illustrations.
  const fit=frame==='swift'?[51,51,60]:
    frame==='egret'?[54,52,n===2?47:n===3?52:56]:[43,51,n===2?46:n===3?54:56];
  const cx=fit[0],cy=fit[1],maxWidth=fit[2];
  const height=[0,40,34,29,24,21][n];
  const width=Math.min(maxWidth,[0,26,50,60,62,62][n]);
  return {text,x:cx-width/2,y:cy-height/2,width,height};
}
type Context=WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D;
export function paintMarkerCount(ctx:Context,box:ReturnType<typeof markerBox>){
  const {text,x,y,width,height}=box;
  const sx=width/(19*text.length-3),sy=height/24;
  ctx.beginPath();
  for(let i=0;i<text.length;i++){
    const path=glyphs[text[i]],left=x+19*sx*i;
    let j=0;
    const nextX=()=>left+sx*Number(path[j++]),nextY=()=>y+sy*Number(path[j++]);
    while(j<path.length){
      const command=path[j++];
      if(command==='M')ctx.moveTo(nextX(),nextY());
      else if(command==='L')ctx.lineTo(nextX(),nextY());
      else ctx.quadraticCurveTo(nextX(),nextY(),nextX(),nextY());
    }
  }
  ctx.fill();
}
