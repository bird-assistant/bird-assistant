import {exportCanvas} from '../../services/canvas';
import {mapPalette} from '../../services/map-style';

// The border is drawn once per count/theme/filter and cached with the digits.
export function birdFrame(name:string){
  if(/麻雀|山雀|鹎/.test(name))return 'tit';
  if(/鹭|鹤/.test(name))return 'egret';
  if(/天鹅|鸭|雁/.test(name))return 'swan';
  if(/翠鸟/.test(name))return 'kingfisher';
  return 'watch';
}
function crest(c:WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D,variant:string,count:number){
  if(typeof c.moveTo!=='function'||typeof c.bezierCurveTo!=='function')return;
  const dark=variant.endsWith('-dark'),ink=dark?'#123b32':'#103e33',gold='#edb454',paper='#fff7dc';
  const disc=(x:number,y:number,r:number,color:string)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();};
  const line=(color:string,width:number,x:number,y:number,points:number[])=>{
    c.beginPath();c.moveTo(x,y);
    for(let i=0;i<points.length;i+=6)c.bezierCurveTo(points[i],points[i+1],points[i+2],points[i+3],points[i+4],points[i+5]);
    c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.stroke();
  };
  const wing=(x:number,y:number,w:number,color:string,weight:number)=>line(color,weight,x-w,y,[x-w*.55,y-1,x-3,y+1,x,y+w*.45,x+3,y,x+w*.55,y-2,x+w,y-1]);
  // Two fine arcs cradle the number without encroaching on its measure box.
  line(gold,3,10,63,[18,86,43,94,64,85]);
  if(count>=5){
    for(const bird of [[33,10,15],[63,7,12],[56,19,9]]){const x=bird[0],y=bird[1],w=bird[2];wing(x,y,w,ink,9);wing(x,y,w,paper,4);}
    return;
  }
  const tall=/swan|egret/.test(variant),blue=variant.includes('kingfisher');
  const x=tall?57:55,y=tall?7:12;
  const body=blue?'#4cb9cb':tall?paper:variant.includes('tit')?gold:'#e69154';
  for(const pen of [[ink,16],[body,10]] as const){
    const color=pen[0],weight=pen[1];
    line(color,weight,29,12,[39,18,44,23,52,19]);
    if(tall)line(color,weight-4,51,18,[59,15,46,7,x,y]);
  }
  line(ink,4,28,9,[35,13,43,13,48,18]);
  line(gold,4,x+5,y+1,[x+9,y+1,x+13,y+2,x+(blue?24:14),y+3]);
  disc(x,y,8,ink);disc(x,y,6,tall?paper:blue?'#00768b':ink);disc(x+2,y-1,2,tall?ink:paper);
  if(!tall&&!blue&&!variant.includes('tit')){
    for(const dx of [0,10]){disc(60+dx,18,7,ink);disc(60+dx,18,4,paper);disc(61+dx,18,2,'#5c9696');}
  }
}

/** Text travels inside the PNG, so native marker-label anchors cannot drift by platform. */
export function drawClusterIcon(canvas:WechatMiniprogram.Canvas,count:number,variant='public'){
  canvas.width=96;canvas.height=96;const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,96,96);ctx.beginPath();ctx.arc(48,48,44,0,Math.PI*2);
  const palette=mapPalette(variant.endsWith('-dark')?'dark':'light');ctx.fillStyle=variant.startsWith('private')?palette.privateFill:palette.publicFill;ctx.fill();ctx.lineWidth=5;ctx.strokeStyle=palette.outline;ctx.stroke();
  const text=String(count);let size=32;ctx.font='600 '+size+'px sans-serif';
  while(size>8&&ctx.measureText(text).width>72){size--;ctx.font='600 '+size+'px sans-serif';}
  ctx.fillStyle=palette.count;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,48,49,72);
  crest(ctx,variant,count);
}

export class MapIconCache {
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
        drawClusterIcon(canvas,count,variant);const path=await exportCanvas(canvas,'marker');
        if(this.closed){this.remove(path);return;}this.files.set(key,path);
      }
      for(const entry of this.files){const count=entry[0],path=entry[1];if(this.files.size<=128)break;if(!count.startsWith(variant+':')||!wanted.has(Number(count.split(':')[1]))){this.files.delete(count);this.remove(path);}}
    });
    this.chain=result.catch(()=>{});return result;
  }
  close(){this.closed=true;for(const path of this.files.values())this.remove(path);this.files.clear();}
}
