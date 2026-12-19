import {prepareOrnaments} from './journal-art';
import {mediaElement,clipLabel} from './journal-media-model';
import {journalFontRuns} from './journal-font-catalog';
import {drawJournalInk} from './journal-ink';
import {photoAppearance,roundedPhotoPath} from './journal-photo';
import {photoCrop} from './crop';
import {loadCanvasImage} from './canvas';
import {JournalDocument,textLayout} from './journal-model';
import {paperSource} from './journal-paper';
import {journalFontFamily,journalFallbackFamily,ornamentSource} from './journal-appearance';
import {prepareJournalFonts} from './journal-fonts';
import {backgroundProjection} from './journal-background';

/** The editor and forum snapshots use the same rendering path. */
export async function renderJournal(canvas:WechatMiniprogram.Canvas,d:JournalDocument,options:{allowFontFallback?:boolean;owner?:object;transparent?:boolean}={}){
  if((!options.transparent&&paperSource(d.paper))||d.backgroundImage?.src.startsWith('/journal/assets/papers/')||d.elements.some(e=>ornamentSource(e.type)))await prepareOrnaments();
  const fontJob=prepareJournalFonts(d,'native',options.owner);
  const fontsReady=options.allowFontFallback?await new Promise<boolean>(resolve=>{
    const timer=setTimeout(()=>resolve(false),1200);void fontJob.then(ok=>{clearTimeout(timer);resolve(ok);});
  }):await fontJob;
  if(!fontsReady&&!options.allowFontFallback&&typeof wx.loadFontFace==='function')throw new Error('导出字体暂未载入，请联网后重试。');
  const ctx=canvas.getContext('2d');
if(!options.transparent){ctx.fillStyle=d.background;ctx.fillRect(0,0,d.width,d.height);}
      let background=options.transparent?null:backgroundProjection(d);
      if(background){const image=await loadCanvasImage(canvas,background.src);background=backgroundProjection({...d,backgroundImage:{...d.backgroundImage!,iw:image.width,ih:image.height}})!;ctx.drawImage(image,background.sourceX,background.sourceY,background.sourceW,background.sourceH,0,0,d.width,d.height);
        ctx.save();ctx.fillStyle='#000';ctx.globalAlpha=background.darken;ctx.fillRect(0,0,d.width,d.height);ctx.fillStyle='#fff';ctx.globalAlpha=background.lighten;ctx.fillRect(0,0,d.width,d.height);ctx.restore();}
      const texture=options.transparent?null:paperSource(d.paper);if(texture&&(!background||background.textureOpacity)){const image=await loadCanvasImage(canvas,texture);ctx.save();ctx.globalAlpha=background?background.textureOpacity:1;ctx.drawImage(image,0,0,image.width,image.height,0,0,d.width,d.height);ctx.restore();}
      for(const e of d.elements){
        ctx.save();ctx.globalAlpha=e.opacity??1;ctx.translate(e.x+e.w/2,e.y+e.h/2);ctx.rotate(e.rotation*Math.PI/180);
        if(e.type==='photo'){
          const image=await loadCanvasImage(canvas,e.src),crop=photoCrop({...e,iw:image.width,ih:image.height});
          const p=photoAppearance(e,d),custom=e.cornerRadius!==undefined||e.photoShadow!==undefined||e.borderWidth!==undefined||e.borderColor!==undefined;
          if(!custom){ctx.fillStyle='#fffef9';ctx.fillRect(-e.w/2-6,-e.h/2-6,e.w+12,e.h+12);}
          else {
            ctx.shadowColor=p.shadow==='none'?'transparent':p.shadow==='lift'?'#183d3040':'#183d302e';ctx.shadowBlur=p.shadow==='lift'?24:p.shadow==='soft'?12:0;ctx.shadowOffsetY=p.shadow==='lift'?10:p.shadow==='soft'?4:0;
            roundedPhotoPath(ctx,-e.w/2-p.border,-e.h/2-p.border,e.w+2*p.border,e.h+2*p.border,p.radius+p.border);ctx.fillStyle=p.color;ctx.fill();
            ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0;roundedPhotoPath(ctx,-e.w/2,-e.h/2,e.w,e.h,p.radius);ctx.clip();
          }
          ctx.drawImage(image,crop.sourceX,crop.sourceY,crop.sourceW,crop.sourceH,-e.w/2,-e.h/2,e.w,e.h);
        }else if(mediaElement(e.type)&&e.media){
          ctx.fillStyle='#e2ecde';ctx.fillRect(-e.w/2,-e.h/2,e.w,e.h);
          if(e.media.poster){try{const image=await loadCanvasImage(canvas,e.media.poster);ctx.drawImage(image,-e.w/2,-e.h/2,e.w,e.h);}catch{/* A missing derived poster never hides the retained clip label. */}}
          const height=Math.min(e.h,58);ctx.fillStyle='#fffef9';ctx.fillRect(-e.w/2,e.h/2-height,e.w,height);ctx.fillStyle='#214c3b';ctx.font='400 18px sans-serif';ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillText(clipLabel(e.type,e.media)+' · 静态封面',-e.w/2+12,e.h/2-height/2,Math.max(1,e.w-24));
        }else if(e.type==='text'){
          ctx.textBaseline='top';
          for(const row of textLayout(e,d).rows){
            const x=row.textAlign==='center'?0:row.textAlign==='right'?e.w/2:-e.w/2,y=-e.h/2+row.y;
            ctx.save();ctx.translate(x,y);if(row.italic)ctx.transform?.(1,0,-.176327,1,row.size*.12,0);
            ctx.fillStyle=row.color;ctx.strokeStyle=row.color;ctx.textAlign=row.textAlign;
            const prefix=(row.bold?'700 ':'400 ')+row.size+'px ',runs=fontsReady?journalFontRuns(row.font,row.text):null;
            let textWidth:number;
            if(runs){
              // 画布只用已注册的单一字族，粗体在绘制时描边。
              const face=(family:string)=>row.size+'px '+(family.split('"')[1]||family);
              const measured=runs.map(run=>{ctx.font=face(run.family);return {run,width:(ctx.measureText?.(run.text)?.width??Array.from(run.text).length*row.size)};});
              textWidth=measured.reduce((sum,part)=>sum+part.width,0);let cursor=row.textAlign==='center'?-textWidth/2:row.textAlign==='right'?-textWidth:0;ctx.textAlign='left';
              for(const part of measured){ctx.font=face(part.run.family);if(row.bold&&typeof ctx.strokeText==='function'){ctx.lineWidth=Math.max(.35,row.size*.025);ctx.strokeText(part.run.text,cursor,0);}ctx.fillText(part.run.text,cursor,0);cursor+=part.width;}
            }else{
              ctx.font=prefix+(fontsReady?journalFontFamily(row.font):journalFallbackFamily(row.font));if(row.bold&&typeof ctx.strokeText==='function'){ctx.lineWidth=Math.max(.35,row.size*.025);ctx.strokeText(row.text,0,0);}ctx.fillText(row.text,0,0);textWidth=ctx.measureText?.(row.text)?.width??row.text.length*row.size;
            }
            if(row.underline){
              const width=Math.min(e.w,textWidth);
              const left=row.textAlign==='center'?-width/2:row.textAlign==='right'?-width:0;
              ctx.beginPath();ctx.lineWidth=Math.max(.8,row.size*.045);ctx.moveTo(left,row.size*1.13);ctx.lineTo(left+width,row.size*1.13);ctx.stroke();
            }
            ctx.restore();
          }
        }else if(e.type==='tape'){ctx.fillStyle=e.color;ctx.globalAlpha=(e.opacity??1)*.65;ctx.fillRect(-e.w/2,-e.h/2,e.w,e.h);
          const tape=await loadCanvasImage(canvas,ornamentSource('tape'));
          ctx.globalAlpha*=.35;ctx.drawImage(tape,-e.w/2,-e.h/2,e.w,e.h);
        }
        else {const image=await loadCanvasImage(canvas,ornamentSource(e.type));ctx.drawImage(image,-e.w/2,-e.h/2,e.w,e.h);}
        ctx.restore();
      }
  drawJournalInk(ctx,d.strokes);
  return {fontsReady,fontJob};
}
