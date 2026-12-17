import {exportCanvas,loadCanvasImage} from './canvas';
import {mapPalette} from './map-style';

/** Text travels inside the PNG, so native marker-label anchors cannot drift by platform. */
export function drawClusterIcon(canvas:WechatMiniprogram.Canvas,count:number,variant='public',bird?:WechatMiniprogram.Image){
  canvas.width=96;canvas.height=96;const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,96,96);
  if(bird){
    ctx.beginPath();ctx.arc(40,39,36,0,Math.PI*2);ctx.fillStyle='#fffef9';ctx.fill();
    ctx.drawImage(bird,7,6,66,66);
  }
  const long=count>99;
  const cx=bird?(long?48:70):48,cy=bird?71:48;
  ctx.beginPath();
  if(bird&&long){ctx.moveTo(25,49);ctx.lineTo(71,49);ctx.arc(71,71,22,-Math.PI/2,Math.PI/2);ctx.lineTo(25,93);ctx.arc(25,71,22,Math.PI/2,Math.PI*1.5);}
  else ctx.arc(cx,cy,bird?22:44,0,Math.PI*2);
  const palette=mapPalette(variant.endsWith('-dark')?'dark':'light');ctx.fillStyle=variant.startsWith('private')?palette.privateFill:palette.publicFill;ctx.fill();ctx.lineWidth=5;ctx.strokeStyle=palette.outline;ctx.stroke();
  const text=String(count),limit=bird&&!long?36:72;let size=bird?27:32;ctx.font='600 '+size+'px sans-serif';
  while(size>8&&ctx.measureText(text).width>limit){size--;ctx.font='600 '+size+'px sans-serif';}
  ctx.fillStyle=palette.count;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,cx,cy+1,limit);
}

export class MapIconCache {
  private art=new Map<string,WechatMiniprogram.Image|null>();
  private files=new Map<string,string>();
  private chain:Promise<unknown>=Promise.resolve();
  private closed=false;
  constructor(private canvas:()=>Promise<WechatMiniprogram.Canvas>,private remove:(path:string)=>void){}
  get(count:number,variant='public'){return this.files.get(variant+':'+count);}
  prepare(counts:number[],variant='public'){
    const wanted=new Set(counts.filter(n=>Number.isSafeInteger(n)&&n>0).slice(0,256));
    const result=this.chain.then(async()=>{
      for(const count of wanted){
        if(this.closed)return;const key=variant+':'+count;if(this.files.has(key))continue;
        const canvas=await this.canvas();if(this.closed)return;
        const logo=variant.endsWith('-dark')?'/assets/brand/owl-night.png':'/assets/brand/bird-day.png';
        if(typeof canvas.createImage==='function'&&!this.art.has(logo)){
          const bird=await loadCanvasImage(canvas,logo).catch(()=>null);
          if(this.closed)return;
          this.art.set(logo,bird);
        }
        drawClusterIcon(canvas,count,variant,this.art.get(logo)||undefined);const path=await exportCanvas(canvas);
        if(this.closed){this.remove(path);return;}this.files.set(key,path);
      }
      for(const entry of this.files){const count=entry[0],path=entry[1];if(this.files.size<=128)break;if(!wanted.has(Number(count.split(':')[1]))){this.files.delete(count);this.remove(path);}}
    });
    this.chain=result.catch(()=>{});return result;
  }
  close(){this.closed=true;this.art.clear();for(const path of this.files.values())this.remove(path);this.files.clear();}
}
