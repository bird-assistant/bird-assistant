import {photoCrop} from './crop';
import {clamp} from './map-model';
import {round2} from './numbers';

export interface JournalBackground {src:string;iw:number;ih:number;zoom:number;cropX:number;cropY:number;darken:number;lighten:number;textureOpacity:number;persisted:boolean;}
type Page={width:number;height:number;backgroundImage?:JournalBackground};
export function validJournalBackground(value:unknown):value is JournalBackground{
  const b=value as JournalBackground;
  return !!b&&typeof b.src==='string'&&!!b.src&&typeof b.persisted==='boolean'&&[b.iw,b.ih].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0)&&
    [b.zoom,b.cropX,b.cropY,b.darken,b.lighten,b.textureOpacity].every(n=>typeof n==='number'&&Number.isFinite(n))&&b.zoom>=1&&b.zoom<=3&&b.cropX>=0&&b.cropX<=100&&b.cropY>=0&&b.cropY<=100&&[b.darken,b.lighten,b.textureOpacity].every(n=>n>=0&&n<=1);
}
export function newJournalBackground(src:string,iw:number,ih:number,persisted=false):JournalBackground{
  return {src,iw,ih,persisted,zoom:1,cropX:50,cropY:50,darken:0,lighten:0,textureOpacity:.18};
}
/** Shared cover crop and layer order for native images, thumbnails and Canvas. */
export function backgroundProjection(page:Page,scale=1){
  const b=page.backgroundImage;if(!b)return null;
  const crop=photoCrop({...b,w:page.width,h:page.height},scale);
  return {...b,...crop,imageStyle:'left:'+crop.imageX+'px;top:'+crop.imageY+'px;width:'+crop.imageW+'px;height:'+crop.imageH+'px;'};
}
/** Keep the same source point under the gesture focal point, then clamp cover bounds. */
export function transformBackground(b:JournalBackground,width:number,height:number,dx:number,dy:number,zoom=b.zoom,focal={x:width/2,y:height/2}){
  const old=photoCrop({...b,w:width,h:height}),next={...b,zoom:round2(clamp(zoom,1,3))},crop=photoCrop({...next,w:width,h:height});
  const x=focal.x-(focal.x-old.imageX)*crop.imageW/old.imageW+dx,y=focal.y-(focal.y-old.imageY)*crop.imageH/old.imageH+dy;
  next.cropX=crop.canPanX?round2(clamp(-x/(crop.imageW-width)*100,0,100)):50;
  next.cropY=crop.canPanY?round2(clamp(-y/(crop.imageH-height)*100,0,100)):50;
  return next;
}
