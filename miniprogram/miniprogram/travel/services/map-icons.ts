import {markerBox,markerFrame,paintMarkerCount} from './marker-count';
import {exportCanvas,loadCanvasImage} from '../../services/canvas';
import {mapPalette} from '../../services/map-style';

// The border is drawn once per count/theme/filter and cached with the digits.
export function birdFrame(name:string){
  if(/麻雀|山雀|鹎|绣眼/.test(name))return 'tit';
  if(/鹭|鹤/.test(name))return 'egret';
  if(/天鹅|鸭|雁/.test(name))return 'swan';
  if(/翠鸟/.test(name))return 'kingfisher';
  if(/燕|雨燕/.test(name))return 'swift';
  return 'watch';
}
export const MARKER_SHEET='/travel/assets/count-frames.png';
/** Decode the ornaments locally. The circle and digits also work offline if decoding fails. */
export function drawClusterIcon(canvas:WechatMiniprogram.Canvas,count:number,variant='public',sheet?:WechatMiniprogram.Image){
  if(!Number.isSafeInteger(count)||count<1)throw Error('地图记录数无效。');
  canvas.width=96;canvas.height=96;const ctx=canvas.getContext('2d');
  const frame=markerFrame(count,variant),palette=mapPalette(variant.endsWith('-dark')?'dark':'light');
  ctx.clearRect(0,0,96,96);ctx.beginPath();ctx.arc(48,48,44,0,Math.PI*2);
  ctx.fillStyle=variant.startsWith('private')?palette.privateFill:palette.publicFill;ctx.fill();
  ctx.lineWidth=5;ctx.strokeStyle=palette.outline;ctx.stroke();
  let framed=false;
  if(sheet&&sheet.width===432&&sheet.height===144){
    const source=frame==='swift'?0:frame==='egret'?144:288;
    try{ctx.drawImage(sheet,source,0,144,144,0,0,96,96);framed=true;}catch{/* Continue with the plain circle. */}
  }
  ctx.fillStyle=palette.count;
  const box=markerBox(count,frame);
  if(typeof ctx.quadraticCurveTo==='function'){
    if(!framed){box.x=(96-box.width)/2;box.y=(96-box.height)/2;}
    paintMarkerCount(ctx,box);
    return;
  }
  // Older reduced canvases may lack curve paths. Protect the rim even with unusual font metrics.
  const text=box.text,cx=framed?box.x+box.width/2:48,cy=framed?box.y+box.height/2:49;
  const w=framed?box.width:70,h=framed?box.height:38;
  let size=Math.min(32,h);ctx.font='600 '+size+'px sans-serif';
  while(size>1&&ctx.measureText(text).width>w){size--;ctx.font='600 '+size+'px sans-serif';}
  if(ctx.clip&&ctx.rect){ctx.beginPath();ctx.rect(cx-w/2,cy-h/2,w,h);ctx.clip();}
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,cx,cy,w);
}

export class MapIconCache {
  private files=new Map<string,string>();
  private chain:Promise<unknown>=Promise.resolve();
  private closed=false;
  private sheet?:WechatMiniprogram.Image;
  private attempted=false;
  constructor(private canvas:()=>Promise<WechatMiniprogram.Canvas>,private remove:(path:string)=>void){}
  get(count:number,variant='public'){return this.files.get(variant+':'+count);}
  prepare(counts:number[],variant='public',current:()=>boolean=()=>true){
    const wanted=new Set(counts.filter(n=>Number.isSafeInteger(n)&&n>0).slice(0,256));
    const result=this.chain.then(async()=>{
      let canvas:WechatMiniprogram.Canvas|undefined;
      for(const count of wanted){
        if(this.closed||!current())return;const key=variant+':'+count;if(this.files.has(key))continue;
        if(!canvas)canvas=await this.canvas();if(this.closed||!current())return;
        if(!this.attempted&&typeof canvas.createImage==='function'){
          this.attempted=true;
          try{this.sheet=await loadCanvasImage(canvas,MARKER_SHEET,1500);}catch{/* A missing ornament must not hide counts. */}
          if(this.closed){this.sheet=undefined;return;}
        }
        drawClusterIcon(canvas,count,variant,this.sheet);const path=await exportCanvas(canvas,'marker');
        if(this.closed){this.remove(path);return;}this.files.set(key,path);
      }
      for(const entry of this.files){const count=entry[0],path=entry[1];if(this.files.size<=128)break;if(!count.startsWith(variant+':')||!wanted.has(Number(count.split(':')[1]))){this.files.delete(count);this.remove(path);}}
    });
    this.chain=result.catch(()=>{});return result;
  }
  close(){this.closed=true;this.sheet=undefined;for(const path of this.files.values())this.remove(path);this.files.clear();}
}
