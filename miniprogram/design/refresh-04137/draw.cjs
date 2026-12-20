// Offline animation source. Node 24 + sharp 0.35.6. No runtime drawing or timers.
// Frame 0 is near-foot contact. A planted foot moves 36 / 2 logical pixels
// (27 / 2 for a duckling) against the body's motion during half a stride.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const {createHash}=require('node:crypto');
const dest=path.resolve(process.argv[2]||path.join(__dirname,'../../miniprogram/assets/companion'));
const N=12,tau=2*Math.PI,cos=p=>Math.cos(p*tau),sin=p=>Math.sin(p*tau);
const el=(x,y,a,b,c)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+c+'"/>';
const line=(d,c,w)=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
const fill=(d,c,edge='none',w=1)=>'<path d="'+d+'" fill="'+c+'" stroke="'+edge+'" stroke-width="'+w+'" stroke-linejoin="round"/>';
const group=(transform,s)=>'<g transform="'+transform+'">'+s+'</g>';
function gait(i,chick){
 const p=i/N,base=chick?32:44,step=chick?27:36;
 const lift=sin(2*p-.31),roll=sin(p-.1),push=cos(2*p-.17);
 // The centre of mass crosses the planted foot before the next heel strike.
 const y=(chick?3.15:2.45)*-lift,x=1.15*push;
 const pitch=(chick?4:3.35)*cos(2*p-.18)+(chick?3.6:2.65)*roll;
 const stride=step/base*132;
 function leg(near){
   const t=(p+(near?0:.5))%1,s=Math.max(0,(t-.5)*2),air=Math.sin(s*Math.PI);
   const contact=t<=.5;
   const dx=contact?stride*(t-.25):stride*.25*Math.cos(s*Math.PI);
   const hipX=67+x+(near?-2.1:2.1),hipY=75+y;
   const ankleX=68+dx,ankleY=105-air*(chick?15:14);
   const hockX=hipX*.4+ankleX*.6+6.5+3*air,hockY=hipY*.45+ankleY*.55-2;
   const angle=contact?0:-48*air*cos(s*.5-.045);
   const bend='M'+hipX+' '+hipY+' L'+hockX+' '+hockY+' L'+ankleX+' '+ankleY;
   const orange=near?'#ff9127':'#da581b',shadow=near?'#b64916':'#9d411a';
   const web=fill('M-2.8 -2 Q-6 1 -14 1 Q-20 0 -21 2 Q-21 3 -18 4 Q-21 5 -17 6 L1 6 Q5 5 3 -1Z',orange,shadow,1.9)+
       fill('M-17 2 L-2 1 L-8 4 Z',near?'#ffd064':'#ff9127');
   return line(bend,shadow,7.7)+line(bend,orange,4.9)+group('translate('+ankleX+' '+ankleY+') rotate('+angle+')',web);
 }
 const bob=(chick?4.7:3.1)*sin(2*p+.04);
 const neckX=(chick?1.9:3)*cos(2*p+.1),tilt=(chick?6:4)*sin(2*p-.22)+roll*1.2;
 // The head leads the torso. The wing and tail follow with separate phases.
 const head='translate('+neckX+' '+(-bob+y*.26)+') rotate('+tilt+' 36 37)';
 const wing='translate(0 '+(roll*2.1)+') rotate('+(-pitch*.69+3*sin(p+.04))+' 66 62)';
 const tail='rotate('+(6*sin(2*p-.29)+4*roll)+' 94 68)';
 const flank=chick?baby(wing,tail):adult(wing,tail);
 const body='translate('+x+' '+y+') rotate('+pitch+' 65 68)';
 const art=el(63,113,35-2*lift,2.6,'#30634a32')+leg(false)+leg(true)+
   group(body,flank)+group(head,chick?babyHead():adultHead());
 return '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="-6 -6 132 132">'+art+'</svg>';
}
function adult(wing,tail){
 return group(tail,fill('M82 65 Q94 63 110 62 L107 58 Q115 55 111 51 Q107 48 106 52 Q104 45 111 46 Q122 49 113 60 L118 58 Q111 75 88 80Z','#233747')+
  fill('M93 67 Q109 65 115 60 Q110 69 93 72Z','#fff0d6'))+
 fill('M31 44 Q49 40 54 53 C78 45 88 57 107 64 C102 83 86 93 64 92 C41 91 22 79 23 64 Q23 53 31 44Z','#e3be8a','#744637',1.7)+
 fill('M38 68 Q60 89 100 73 Q91 89 66 89 Q46 88 38 68Z','#ffe8b9')+
 fill('M30 43 C16 57 20 75 36 83 C31 69 51 68 55 49Z','#994121')+
 fill('M29 49 C21 57 21 70 31 75 Q26 64 38 51Z','#ca6331')+
 group(wing,fill('M47 61 C53 43 80 48 87 54 Q96 59 109 60 Q105 65 98 67 L102 68 Q72 87 51 73 Q44 68 47 61Z','#785038')+
 fill('M51 58 Q57 42 83 54 L98 61 Q75 70 51 58','#aa7852')+
 fill('M52 56 Q63 46 82 56 L72 55 L79 59 Q66 57 52 56','#e3b67c')+
 fill('M56 73 L75 63 Q89 66 100 64 Q80 79 56 73Z','#fff2d4')+
 fill('M65 73 L78 65 L94 65 L80 73Z','#15518a')+
 fill('M73 72 L82 66 L90 66 L82 70Z','#2697cb')+
 line('M50 66 Q56 69 61 67','#d69b65',2.6));
}
function eye(x,y,r){
 return el(x+.9,y+.5,r+1.2,r+1.2,'#efc088')+el(x,y,r,r,'#161e21')+el(x-1.1,y-1.45,r*.36,r*.36,'#ffffff');
}
function adultHead(){
 return fill('M29 52 Q34 46 29 41 C11 39 12 8 34 7 C58 4 64 27 53 41 L51 57 Q40 51 29 52Z','#073e3c','#0c4941',1.35)+
   fill('M17 31 Q15 11 34 9 Q53 7 56 24 Q46 17 38 22 Q31 19 17 31Z','#086751')+
   fill('M21 20 Q30 4 47 15 Q37 13 32 19 L33 16Z','#2b9573')+
   fill('M25 35 Q35 24 52 27 Q46 42 32 39 L40 36Z','#168062')+
   fill('M31 46 Q41 43 53 50 L52 56 Q43 49 28 52Z','#fff6d5')+
   fill('M18 26 Q15 33 4 35 Q1 36 4 39 C9 43 22 39 26 36 L21 32Z','#ffb629','#b86518',1.6)+
   fill('M3 37 Q11 39 24 34 Q14 41 4 39Z','#dd6a17')+el(16,33,1.9,1,'#854521')+eye(30,25,4.55);
}
function baby(wing,tail){
 return group(tail,fill('M86 59 Q103 68 115 54 Q117 68 109 73 L115 72 Q110 85 85 87Z','#ce7e26','#86402a',1.8))+
  fill('M35 50 Q58 36 85 53 C99 59 99 73 109 70 Q101 92 74 94 C51 98 23 84 24 67Z','#f9b036','#874420',2.3)+
  fill('M32 55 C19 70 36 93 64 91 L58 87 Q77 94 90 86 L76 83 Q58 66 63 54Z','#ffdc73')+
  fill('M35 61 Q24 75 47 85 L44 78 L58 81 Q43 68 56 61Z','#fff0ac')+
  group(wing,fill('M51 61 C63 42 87 44 98 60 L106 59 Q106 78 83 83 L87 79 Q60 86 51 61Z','#804323')+
   fill('M56 61 Q64 41 91 55 L83 55 L97 61 Q74 59 70 70Z','#ae6329')+
   fill('M65 76 L78 64 L87 67 L99 64 Q86 78 65 76Z','#ffcf5c')+
   fill('M63 60 L75 53 L72 57 L79 56 Q73 63 63 62Z','#ffe191'));
}
function babyHead(){
 return fill('M16 37 Q14 15 38 12 L51 5 L48 11 L61 9 L55 15 Q71 21 66 41 L69 39 C65 58 44 68 25 56 Q15 51 16 37Z','#ffce53','#a9551c',2)+
  fill('M16 37 Q15 16 36 12 L50 6 L46 13 L58 10 L54 15 Q67 21 66 33 Q44 17 16 37Z','#784023')+
  fill('M24 24 Q34 14 51 17 Q43 18 37 23 L39 19Z','#c48234')+
  fill('M27 39 L34 32 Q41 32 64 33 L53 37 L60 39 Q47 40 37 44Z','#713b23')+
  fill('M25 47 Q41 51 62 41 Q51 60 28 55Z','#fff1a3')+
  fill('M20 38 L13 42 L4 43 Q1 49 12 50 Q19 51 27 46Z','#ff9026','#ad461b',2)+
  line('M6 47 Q13 49 22 45','#c4511c',1.9)+eye(31,36,5.6);
}
(async()=>{
 fs.mkdirSync(dest,{recursive:true});
 const manifest={frames:N,sheets:[]};
 for(const [id,chick,size,colors,period] of [['mallard',false,88,16,560],['duckling',true,64,16,420]]){
  const cells=[];
  for(let i=0;i<N;i++){
   const input=await sharp(Buffer.from(gait(i,chick))).resize(size,size).png().toBuffer();
   cells.push({input,left:size*i,top:0});
  }
  const buf=await sharp({create:{width:N*size,height:size,channels:4,background:'#00000000'}})
   .composite(cells).png({palette:true,colours:colors,dither:0,effort:10,compressionLevel:9}).toBuffer();
  // Quantization can merge fully clear and barely visible samples. Restore
  // the transparent palette entry to prevent a rectangular tint on dark UI.
  const chunk=buf.indexOf('tRNS');
  if(chunk>0){
   const end=chunk+4+buf.readUInt32BE(chunk-4);
   for(let i=chunk+4;i<end;i++)if(buf[i]<12)buf[i]=0;
   buf.writeUInt32BE(require('node:zlib').crc32(buf.subarray(chunk,end)),end);
  }
  const filename=id+'-walk.png',item={filename,size,period,bytes:buf.length,sha256:createHash('sha256').update(buf).digest('hex')};
  manifest.sheets.push(item);fs.writeFileSync(path.join(dest,filename),buf);
  console.log(item);
 }
 fs.writeFileSync(path.join(__dirname,'sprites.json'),JSON.stringify(manifest,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
