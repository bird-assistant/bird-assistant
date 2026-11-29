import type {JournalDocument,JournalElement} from './journal-model';

export const journalBorderColors=['#fffef9','#285b49','#8b765f','#25342d','#c5a66e','#a5b7ab'];
export function photoAppearance(e:JournalElement,d:JournalDocument){
  return {border:e.borderWidth??6,color:e.borderColor||'#fffef9',radius:(e.cornerRadius??0)*d.width/360,shadow:e.photoShadow||'none'};
}
export function photoPresentation(e:JournalElement,d:JournalDocument,scale:number){
  const p=photoAppearance(e,d),r=p.radius*scale,b=p.border*scale;
  const shadow=p.shadow==='lift'?`0 ${10*scale}px ${24*scale}px #183d3040`:p.shadow==='soft'?`0 ${4*scale}px ${12*scale}px #183d302e`:'';
  return {photoStyle:`border-radius:${r}px;box-shadow:0 0 0 ${b}px ${p.color}${shadow?','+shadow:''}`,clipStyle:`border-radius:${r}px`};
}
export function roundedPhotoPath(ctx:WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){
  r=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
}
