import {prepareOrnaments} from './journal-art';
import {mediaElement} from './journal-media-model';
import {journalOutlines} from './journal-glyphs';
import {journalFontCatalog} from './journal-font-catalog';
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
  const outlines=typeof wx!=='undefined'&&typeof wx.getFileSystemManager==='function'&&(typeof wx.base64ToArrayBuffer==='function'||typeof wx.arrayBufferToBase64==='function')?journalOutlines(d):null;
  const fontJob=outlines?outlines.then(()=>true,()=>false):prepareJournalFonts(d,'native',options.owner);
  const fontsReady=options.allowFontFallback?await new Promise<boolean>(resolve=>{
    const timer=setTimeout(()=>resolve(false),1200);void fontJob.then(ok=>{clearTimeout(timer);resolve(ok);});
  }):await fontJob;
  if(!fontsReady&&!options.allowFontFallback&&(outlines||typeof wx.loadFontFace==='function'))throw new Error('导出字体暂未载入，请联网后重试。');
  const paint=fontsReady&&outlines?await outlines:null;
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
          if(e.type==='video'){
            ctx.fillStyle='#e2ecde';ctx.fillRect(-e.w/2,-e.h/2,e.w,e.h);
            if(e.media.poster)try{
              const image=await loadCanvasImage(canvas,e.media.poster),scale=Math.max(e.w/image.width,e.h/image.height);
              const w=e.w/scale,h=e.h/scale;
              ctx.drawImage(image,(image.width-w)/2,(image.height-h)/2,w,h,-e.w/2,-e.h/2,e.w,e.h);
            }catch{/* A missing derived poster still leaves the play symbol. */}
          }
          const side=Math.min(e.w*.86,e.h*.86,88);
          ctx.fillStyle='#fffef9';ctx.beginPath();ctx.arc(0,0,side/2,0,2*Math.PI);ctx.fill();
          const symbol=e.type==='video'?'audio-play-04103':'sound';
          try{
            const icon=await loadCanvasImage(canvas,'/assets/icons/'+symbol+'.png');
            ctx.drawImage(icon,-side*.32,-side*.32,side*.64,side*.64);
          }catch{
            ctx.fillStyle='#214c3b';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='400 '+side*.4+'px sans-serif';ctx.fillText(e.type==='video'?'视频':'音频',0,0);
          }
        }else if(e.type==='text'){
          ctx.textBaseline='top';
          for(const row of textLayout(e,d).rows){
            const x=row.textAlign==='center'?0:row.textAlign==='right'?e.w/2:-e.w/2,y=-e.h/2+row.y;
            ctx.save();ctx.translate(x,y);if(row.italic)ctx.transform?.(1,0,-.176327,1,row.size*.12,0);
            ctx.fillStyle=row.color;ctx.strokeStyle=row.color;ctx.textAlign=row.textAlign;
            const prefix=(row.bold?'700 ':'400 ')+row.size+'px ';
            let textWidth:number;
            if(paint&&(row.font==='fangsong'||journalFontCatalog[row.font])){
              textWidth=paint(ctx,row);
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
