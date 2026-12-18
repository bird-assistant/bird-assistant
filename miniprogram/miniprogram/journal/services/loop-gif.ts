import {Strip,Run,live,pause,sequence} from './loop-frames';

// A single median-cut palette for the whole loop avoids frame-to-frame colour flicker.
const key=(f:Uint8Array,i:number)=>(f[i]>>3)<<10|(f[i+1]>>3)<<5|(f[i+2]>>3);
const channel=(k:number,s:number)=>(k>>s)&31;
function palette(frames:Uint8Array[]){
 const freq=new Uint32Array(32768),colors:number[]=[];
 for(const f of frames)for(let i=0;i<f.length;i+=4){const k=key(f,i);if(!freq[k]++)colors.push(k);}
 function box(ids:number[]){
  let shift=0,spread=0,total=0;
  for(const k of ids)total+=freq[k];
  for(const s of [5,10,0]){
   let lo=31,hi=0;
   for(const k of ids){const v=channel(k,s);lo=Math.min(lo,v);hi=Math.max(hi,v);}
   if(hi-lo>spread){spread=hi-lo;shift=s;}
  }
  return {ids,shift,total,score:spread*Math.sqrt(total)};
 }
 const boxes=[box(colors)];
 while(boxes.length<256){
  let at=0;
  for(let j=1;j<boxes.length;j++)if(boxes[j].score>boxes[at].score)at=j;
  const {ids,shift,total,score}=boxes[at];if(!score)break;
  ids.sort((a,b)=>channel(a,shift)-channel(b,shift));
  let split=0,sum=0;
  while(split<ids.length-1&&sum<total/2)sum+=freq[ids[split++]];
  boxes[at]=box(ids.slice(0,split));boxes.push(box(ids.slice(split)));
 }
 const rgb=new Uint8Array(768),map=new Uint8Array(32768);
 boxes.forEach(({ids,total},i)=>{
  for(const k of ids)map[k]=i;
  [10,5,0].forEach((s,j)=>{
   const mean=ids.reduce((v,k)=>v+channel(k,s)*freq[k],0)/total;
   rgb[3*i+j]=Math.round(255*mean/31);
  });
 });
 return {rgb,map};
}
// GIF89a LZW. Start at 9 bits, grow after the decoder has consumed the previous symbol.
function lzw(f:Uint8Array,map:Uint8Array){
 const bytes=new Uint8Array(f.length/2+64),dict=new Map<number,number>();
 let width=9,next=258,n=0,bits=0,data=0;
 function emit(code:number){
  data|=code<<bits;bits+=width;
  while(bits>=8){bytes[n++]=data&255;data>>>=8;bits-=8;}
 }
 emit(256);
 let prefix=map[key(f,0)];
 for(let i=4;i<f.length;i+=4){
  const symbol=map[key(f,i)],pair=(prefix<<8)|symbol,found=dict.get(pair);
  if(found!==undefined){prefix=found;continue;}
  emit(prefix);
  if(next===(1<<width)&&width<12)width++;
  if(next<4096)dict.set(pair,next++);
  else{emit(256);dict.clear();next=258;width=9;}
  prefix=symbol;
 }
 emit(prefix);if(next===(1<<width)&&width<12)width++;
 emit(257);if(bits)bytes[n++]=data&255;
 return bytes.slice(0,n);
}
export async function encodeGif(strip:Strip,bounce:boolean,run:Run){
 const {width:w,height:h,frames}=strip;
 const {rgb,map}=palette(frames),blocks:Uint8Array[]=[];
 const byte=(...a:number[])=>blocks.push(Uint8Array.from(a));
 const ascii=(text:string)=>byte(...Array.from(text,x=>x.charCodeAt(0)));
 ascii('GIF89a');byte(w,w>>8,h,h>>8,247,0,0);blocks.push(rgb);
 byte(33,255,11);ascii('NETSCAPE2.0');byte(3,1,0,0,0);
 const packed:Uint8Array[]=[];
 for(const f of frames){live(run);packed.push(lzw(f,map));await pause();}
 for(const i of sequence(frames.length,bounce)){
  const data=packed[i];
  byte(33,249,4,4,10,0,0,0,44,0,0,0,0,w,w>>8,h,h>>8,0,8);
  for(let j=0;j<data.length;j+=255){const part=data.subarray(j,j+255);byte(part.length);blocks.push(part);}
  byte(0);
 }
 byte(59);
 const out=new Uint8Array(blocks.reduce((n,b)=>n+b.length,0));
 let offset=0;for(const block of blocks){out.set(block,offset);offset+=block.length;}
 return out.buffer;
}
