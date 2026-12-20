// Offline frame renderer. The two neck contours, head, scapulars, stern,
// waterline and paddle wakes have individual trajectories. No raster input.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const {createHash}=require('node:crypto'),{crc32}=require('node:zlib');
const out=path.resolve(process.argv[2]||path.join(__dirname,'../../miniprogram/assets/companion'));
const frames=12;
const sin=t=>Math.sin(Math.PI*2*t),cos=t=>Math.cos(Math.PI*2*t);
const patch=(d,c,line='none',thick=1)=>'<path d="'+d+'" fill="'+c+'" stroke="'+line+'" stroke-linejoin="round" stroke-width="'+thick+'"/>';
const stroke=(d,c,w)=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-linecap="round" stroke-width="'+w+'"/>';
const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
const move=(dx,dy,theta,x,y,art)=>'<g transform="translate('+dx+' '+dy+') rotate('+theta+' '+x+' '+y+')">'+art+'</g>';
function adult(t,white){
 const wave=sin(t),lift=sin(t+.12),dip=((1-cos(t))*.5)**1.45;
 const plumage=white?'#ffefd7':'#292c3b',shade=white?'#c0bbba':'#171e2b';
 const pearl=white?'#fffaf0':'#474453',accent=white?'#ebdaca':'#3f5d69';
 const neck=white?'#fff3dd':'#2c2b39',mask='#171b25',tip=white?'#27202a':'#fff1d6';
 const x=32-10*dip+1.8*wave,y=18+20*dip-1.6*wave;
 const h=2.3*lift, flex=sin(t-.075);
 const stem=patch('M41 '+(68+h)+' C19 '+(58+h)+' '+(59-6*dip)+' '+(41+7*dip)+' '+(48-3*dip)+' '+(22+11*dip)+
  ' Q'+(42-5*dip)+' '+(10+14*dip)+' '+(x+5)+' '+(y+4)+' L'+(x-4)+' '+(y-5)+
  ' C'+(39-4*dip)+' '+(-4+26*dip)+' '+(66-3*dip)+' '+(7+14*dip)+' '+(60-1*dip)+' '+(30+10*dip)+
  ' C54 46 39 '+(58+h)+' 65 '+(54+h)+' L63 70Z',neck,shade,1.4);
 const crest=stroke('M'+(x+6)+' '+(y-5)+' Q'+(55-5*dip)+' '+(-2+22*dip)+' 56 '+(24+10*dip),pearl,2.6);
 const face=move(x,y,-6+12*wave-23*dip,0,0,
  patch('M-12 4 Q-10 -7 -1 -9 Q9 -11 12 -3 C11 4 4 10 -6 9Z',neck)+
  patch('M-12 2 Q-11 -3 -4 -2 Q1 3 -6 8 L-12 8Z',mask)+
  patch('M-10 3 Q-15 6 -21 11 Q-24 16 -16 15 L-4 7Z',white?'#f77822':'#eb433d','#923626',1.2)+
  patch('M-20 11 Q-22 14 -18 15 L-15 14 L-18 10Z',tip)+
  dot(-5.1,-.7,3.05,white?'#14141c':'#e4a06e')+dot(-5.1,-.7,2,mask)+dot(-5.7,-1.25,1.05,'white')+
  (white?dot(-10,1.3,2.4,mask):''));
 const rear=move(0,0,-4+5*sin(t-.11),95,56,
  patch('M84 53 Q110 61 130 48 Q122 63 105 67 L78 68Z',shade)+
  patch('M93 55 Q110 61 127 52 Q115 65 96 62Z',plumage));
 const torso=patch('M35 52 Q44 62 63 44 Q77 28 103 42 Q119 49 114 61 Q110 70 76 70 L42 69 Q30 64 35 52Z',plumage)+
  patch('M39 62 Q66 69 102 54 Q121 55 111 63 Q85 75 42 69Z',shade);
 const wing=move(0,0,-4+6.5*flex,61,56,
  patch('M49 57 Q63 34 84 26 Q89 25 86 31 C95 24 102 26 105 29 Q113 31 114 24 Q124 30 114 38 Q121 38 124 34 Q123 48 108 50 Q89 63 57 61Z',shade)+
  patch('M50 56 Q65 32 84 26 Q85 29 79 34 Q98 25 107 29 Q106 35 97 37 Q112 33 118 39 Q113 47 99 46 Q90 62 55 60Z',pearl)+
  patch('M58 57 Q73 39 91 37 Q92 42 86 44 Q96 40 109 42 Q101 52 93 51 Q85 62 58 57Z',accent)+
  patch('M53 58 Q66 43 79 43 Q78 48 73 50 L89 47 Q79 60 53 58Z',plumage));
 return move(0,h,1.8*wave,76,60,rear+torso)+stem+crest+face+move(0,h,0,0,0,wing);
}
function young(t){
 const wave=sin(t),h=2.5*wave,tilt=5*cos(t-.08);
 const head=move(2*cos(t),h*1.45,tilt-9*wave,24,25,
   patch('M27 47 Q29 40 21 37 C6 33 12 11 23 11 L21 8 L27 10 L33 8 L31 12 C44 13 45 29 38 36 L39 44Z','#c3b1a4','#6e655f',1.9)+
   patch('M14 27 Q16 12 30 14 Q40 15 40 23 Q30 20 27 24 L34 26 Q26 36 17 32Z','#f8e6cb')+
   patch('M15 26 Q12 29 5 31 Q4 35 12 34 L20 31Z','#4b4853','#352e33',1.2)+
   dot(21,23,3.6,'#292632')+dot(20,22,1.2,'white'));
 const body=move(0,h,tilt,45,47,
  patch('M19 39 Q22 33 33 36 Q46 21 65 32 Q77 41 82 34 Q81 55 58 56 L24 55 Q13 50 19 39Z','#b7a294','#6e655f',2)+
  patch('M21 38 Q27 39 32 34 Q26 50 52 54 L24 54 Q16 48 21 38Z','#f8e6cb')+
  move(0,0,-6+11*sin(t-.18),43,43,
   patch('M31 45 Q44 29 64 35 L58 39 L73 37 Q68 49 49 50 Q37 51 31 45Z','#867974')+
   patch('M31 44 Q38 33 60 34 L52 38 L63 38 Q52 51 31 44Z','#e1cbb4')));
 return body+head;
}
function wake(t,small,white){
 const sea=white?'#78c7bd':'#458a8a',edge=white?'#b6dfd5':'#83bbb0';
 const x=small?8:14,y=small?55:69,len=small?73:118;
 const wobble=2.3*sin(t),drop=(t+.2)%1;
 const s=stroke('M'+x+' '+(y-1)+' q9 4 21 1 q13 -3 '+len*.36+' 0 q'+len*.25+' '+(3+wobble)+' '+(len*.64-21)+' -1',sea,2.3)+
  stroke('M'+(x+10+6*cos(t))+' '+(y+4)+' q10 '+(2+wobble)+' 24 0',edge,2.1)+
  stroke('M'+(x+len*.55+7*sin(t-.19))+' '+(y+4)+' q10 '+(1-wobble)+' 27 0',sea,2)+
  dot(x+len-5+9*drop,y-2-6*Math.sin(drop*Math.PI),Math.sin(drop*Math.PI)*2.4,sea);
 return s;
}
function pose(i,kind){
 const t=i/frames,small=kind==='cygnet',white=kind==='ivory';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="432" height="288" viewBox="'+(small?'-3 -1 96 68':'-8 -7 150 100')+'">'+(small?young(t):adult(t,white))+wake(t,small,white)+'</svg>';
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const sheets=[];
 for(const [name,width,height,period] of [['black',96,64,960],['ivory',96,64,960],['cygnet',60,40,640]]){
  const cells=[];
  for(let i=0;i<frames;i++){
   const input=await sharp(Buffer.from(pose(i,name))).resize(width,height).png().toBuffer();
   cells.push({input,left:i*width,top:0});
  }
  const raw=await sharp({create:{width:frames*width,height,channels:4,background:'#00000000'}})
    .composite(cells).png({palette:true,colours:16,dither:0,effort:10,compressionLevel:9}).toBuffer();
  // Keep the corners fully clear after palette quantization.
  const pos=raw.indexOf('tRNS');
  if(pos>0){
   const end=pos+4+raw.readUInt32BE(pos-4);
   for(let i=pos+4;i<end;i++)if(raw[i]<12)raw[i]=0;
   raw.writeUInt32BE(crc32(raw.subarray(pos,end)),end);
  }
  const filename='swan-'+name+'.png';
  sheets.push({filename,width,height,period,bytes:raw.length,sha256:createHash('sha256').update(raw).digest('hex')});
  fs.writeFileSync(path.join(out,filename),raw);
 }
 fs.writeFileSync(path.join(__dirname,'sprites.json'),JSON.stringify({frames,sheets},null,2)+'\n');
 console.log(sheets.map(x=>[x.filename,x.bytes]));
})().catch(e=>{console.error(e);process.exitCode=1;});
