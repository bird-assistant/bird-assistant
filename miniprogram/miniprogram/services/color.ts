export function hexColor(value:string){
  const text=String(value).trim().replace(/^#/,'');
  if(/^[0-9a-f]{3}$/i.test(text))return '#'+Array.from(text).map(c=>c+c).join('').toLowerCase();
  return /^[0-9a-f]{6}$/i.test(text)?'#'+text.toLowerCase():'';
}
export function colorRgb(value:string){const hex=hexColor(value)||'#285b49';return {r:parseInt(hex.slice(1,3),16),g:parseInt(hex.slice(3,5),16),b:parseInt(hex.slice(5,7),16)};}
export function rgbColor(r:number,g:number,b:number){return '#'+[r,g,b].map(n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0')).join('');}
export function colorHsv(value:string){
  const rgb=colorRgb(value),r=rgb.r/255,g=rgb.g/255,b=rgb.b/255,max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
  const h=delta===0?0:max===r?((g-b)/delta)%6:max===g?(b-r)/delta+2:(r-g)/delta+4;
  return {h:(h*60+360)%360,s:max===0?0:delta/max*100,v:max*100};
}
export function hsvColor(h:number,s:number,v:number){
  h=((h%360)+360)%360;s=Math.max(0,Math.min(100,s))/100;v=Math.max(0,Math.min(100,v))/100;
  const c=v*s,x=c*(1-Math.abs(h/60%2-1)),m=v-c;
  const rgb=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return rgbColor((rgb[0]+m)*255,(rgb[1]+m)*255,(rgb[2]+m)*255);
}
/** Contrast against the selected element, with an opposite halo for the surrounding paper. */
export function selectionColors(value:string){
  const rgb=colorRgb(value),hsv=colorHsv(value),channel=(n:number)=>{n/=255;return n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4);};
  const luminance=.2126*channel(rgb.r)+.7152*channel(rgb.g)+.0722*channel(rgb.b);
  const ink=hsv.h>=65&&hsv.h<=180&&hsv.s>=12?(luminance>.35?'#14251b':'#ffffff'):'#285b49';
  return {ink,halo:ink==='#ffffff'?'#14251b99':'#ffffffcc'};
}
