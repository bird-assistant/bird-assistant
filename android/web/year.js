'use strict';
// A local, tappable print. Only the year, monthly day counts and three
// aggregate totals reach the drawing functions. Do not capture the screen.
const Almanac=(()=>{
 const width=1200,height=1410;
 const shades=[['#476581','#9fbcc5'],['#327363','#91b378'],['#ba623a','#e7ac5b'],['#9a4331','#c78357']];
 function summary(days,year){
  const stops=Array.from({length:12},()=>[]),names=new Set();
  let count=0;
  for(const [date,rs] of days){
   if(date.slice(0,4)!==year)continue;
   stops[+date.slice(5,7)-1].push(date);
   for(const row of rs){
    const name=String(row.name||'').trim();
    if(name&&name!=='待辨认')names.add(name);
    count++;
   }
  }
  for(const arr of stops)arr.sort();
  const months=stops.map(v=>v.length);
  return {stops,months,totals:[months.reduce((a,b)=>a+b,0),names.size,count]};
 }
 function paint(canvas,year,months,totals){
  canvas.width=width;canvas.height=height;
  const g=canvas.getContext('2d'),cream='#fbf4dc',gold='#f8cf83',green='#15483f';
  function path(d,c){
   g.fillStyle=c;g.fill(new Path2D(d));
  }
  function label(text,x,y,size,color=green,align='center',font='sans-serif',weight=600){
   g.font=weight+' '+size+'px '+font;g.textAlign=align;g.fillStyle=color;g.fillText(text,x,y);
  }
  function disc(x,y,r,c){
   g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  }
  function line(d,c,size){
   g.strokeStyle=c;g.lineWidth=size;g.stroke(new Path2D(d));
  }
  function feather(x,y,i,active){
   const [dark,light]=shades[Math.floor(i/3)];
   g.save();g.translate(x-18,y);g.rotate(.27);
   g.scale(.97,active?.57+.43*Math.sqrt(active/Math.max(...months)):.61);
   if(active){
    path('M0 0C-24 -55 -78 -94 -45 -194L-34 -181L-42 -206Q-24 -249 0 -260Q36 -224 43 -167L28 -141L45 -152Q48 -121 39 -97L24 -79L36 -87Q27 -47 0 0Z',light);
    path('M0 0C-24 -55 -78 -94 -45 -194L-34 -181L-42 -206Q-24 -249 0 -260Q-7 -148 0 0',dark);
    for(let j=0;j<7;j++){
     const v=-38-j*23;
     line('M-4 '+v+'l-'+(j===0?19:j===6?27:31)+' -27',light,2.6);
     line('M0 '+(v-12)+'l'+(j===0?18:j===6?20:29)+' -31',dark,2.4);
    }
    line('M5 23Q-8 -103 0 -236',green,5);
    line('M2 22Q-10 -103 -1 -226',cream,2.3);
    disc(-10,-214,8,cream);
   }else{
    g.setLineDash([10,8]);
    line('M0 0C-28 -54 -94 -165 0 -260Q94 -161 0 0Z','#c1c1a8',4);
    g.setLineDash([]);line('M3 16Q-6 -100 0 -186','#c1c1a8',3);
   }
   g.restore();
  }
  g.fillStyle=cream;g.fillRect(0,0,width,height);
  const sky=g.createLinearGradient(0,0,width,375);
  sky.addColorStop(0,'#103733');sky.addColorStop(.66,'#246357');sky.addColorStop(1,'#698472');
  g.fillStyle=sky;g.fillRect(0,0,width,362);
  disc(910,219,109,gold);
  path('M0 265Q125 231 230 283T450 278T720 239L817 207L897 248L947 229L1011 241L1135 175L1200 150V355H0Z','#6c977d');
  path('M0 227Q194 242 323 292T672 274Q853 226 909 286Q1050 253 1200 170V356H0Z','#42775f');
  path('M0 265Q170 252 358 310T816 304Q1020 288 1200 207V362H0Z','#164d44');
  for(let i=0;i<25;i++){
   g.save();
   const x=1200-i*11;
   g.translate(x,227+i*3);g.scale(1,1.9-Math.sin(i*15)*.63-i/25);
   path('M0 -60L-9 -31H-5L-15 -14H-10L-20 0H20L10 -14H15L6 -31H9Z','#163f3a');g.restore();
  }
  line('M0 338H1200',gold,3);
  for(let i=0;i<4;i++){
   const x=337+i*88;
   g.fillStyle=gold;g.fillRect(x,310,83,23);
   for(let j=0;j<7;j++){g.fillStyle=green;g.fillRect(x+4+j*11,314,8,11);}
  }
  path('M690 333V299H686V294H727V299H723V313H749L746 290H764L760 313L782 333Z',gold);
  path('M696 302H715V314H696Z',green);
  path('M757 283Q718 260 689 271Q632 291 592 257Q623 272 674 255T757 283','#bdd1ae');
  path('M695 147Q724 143 742 154Q755 120 803 116Q766 135 744 174Q730 159 695 147M827 70Q851 62 861 73Q873 52 903 49Q876 64 864 87Q851 75 827 70M668 91Q693 89 701 96Q711 72 743 75Q721 83 702 109Z',cream);
  label('羽 迹    /    清 溪 号',66,89,40,gold,'left');
  label(year,59,224,118,cream,'left','serif');
  label('四季羽笺',330,217,68,cream,'left','serif');
  for(let i=0;i<12;i++){
   const x=120+i%6*192,y=659+Math.floor(i/6)*367;
   feather(x,y,i,months[i]);
   label((i+1)+'月',x,y+79,42,months[i]?green:'#8b8975');
  }
  g.setLineDash([14,12]);line('M0 1163H1200','#ada785',3);g.setLineDash([]);
  for(const x of [0,width])disc(x,1163,24,green);
  for(let i=0;i<3;i++){
   const x=197+i*403,num=String(totals[i]);
   label(num,x,1280,num.length<6?79:60,green,'center','serif');
   label(['观察天数','已记鸟名','观察记录'][i],x,1350,41,'#4d665a');
  }
 }
 function open(days,month,ride){
  const years=[...new Set([...days.keys()].map(d=>d.slice(0,4)))].sort().reverse();
  if(!years.length)return ride();
  const f=FieldPages.push('四季羽笺','annual');
  f.annual={days,years,ride};
  f.back=()=>{returnToRail(f);return true;};
  display(f,month.slice(0,4),+month.slice(5)-1);
 }
 function returnToRail(f){
  const {ride,month}=f.annual;
  FieldPages.pop(true,true);ride(month);
 }
 function display(f,year,focus){
  const a=f.annual;
  a.year=year;
  const {stops,months,totals}=summary(a.days,year);
  a.stops=stops;
  const maxMonth=months.lastIndexOf(Math.max(...months));
  f.body.innerHTML='<div class="annual-bar"><select aria-label="选择观鸟年份">'+a.years.map(y=>'<option value="'+y+'" '+(y===year?'selected':'')+'>'+y+' 年</option>').join('')+'</select>'+
    '<span>羽毛越长，观察天数越多</span></div>'+
    '<div class="annual-frame"><canvas role="img" aria-label="'+year+' 年观察 '+totals[0]+' 天，记录 '+totals[1]+' 个鸟名，共 '+totals[2]+' 条"></canvas>'+
    '<div class="annual-months">'+months.map((n,i)=>'<button aria-label="'+(i+1)+' 月，观察 '+n+' 天" data-act="year:month,'+i+'" '+(n?'':'disabled')+'></button>').join('')+'</div></div>'+
    '<div class="annual-days"></div>'+
    btn('year:print','保存或分享这张羽笺','secondary top','image')+
    '<small class="annual-foot">只印年份、每月羽毛与三项统计。鸟名按填写的名称合并，不计「待辨认」。仅统计有有效日期的本机记录。</small>';
  f.body.querySelector('select').onchange=e=>{display(f,e.target.value);f.body.querySelector('select').focus({preventScroll:true});};
  paint(f.body.querySelector('canvas'),year,months,totals);
  select(f,months[focus]?focus:maxMonth);
  if(!Motion.less())Motion.playEffect(f.body.querySelector('.annual-frame'),[
    {opacity:.2,transform:'translateY(11px) rotate(-1deg)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'});
 }
 function select(f,i){
  const a=f.annual,dates=a.stops[i];
  if(!dates||!dates.length)return;
  a.month=dates[0].slice(0,7);
  f.body.querySelectorAll('.annual-months button').forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
  const area=f.body.querySelector('.annual-days');
  area.innerHTML='<button data-act="year:rail"><b aria-live="polite">'+(i+1)+' 月 · 观察 '+dates.length+' 天</b><span>回到列车 '+icon('right',14)+'</span></button>'+
   '<div>'+dates.map(d=>'<button data-act="year:day,'+d+'" aria-label="查看 '+d+' 的观察">'+Number(d.slice(8))+' 日</button>').join('')+'</div>';
 }
 async function print(f){
  sheet('四季羽笺','只包含年份、羽毛和统计数字。请确认图片后再保存或分享。','<div class="annual-proof" role="status">正在印制…</div>');
  const proof=$('.annual-proof');
  try{
   const url=await encodePaper(f.body.querySelector('canvas'),.94);
   if(!proof.isConnected||f!==FieldPages.current())return;
   proof.innerHTML='<img alt="四季羽笺预览"><div class="creek-pair">'+btn('year:save','保存图片','secondary')+btn('year:share','分享羽笺','primary')+'</div>';
   proof.querySelector('img').src=url;
  }catch{if(proof.isConnected)proof.textContent='未能生成图片，请重试。';}
 }
 function act(arg){
  const f=FieldPages.current();
  if(!f||!f.annual)return;
  const [op,v]=arg.split(',');
  if(op==='month'){
   select(f,+v);Outing.hit();
   const days=f.body.querySelector('.annual-days');
   if(days.getBoundingClientRect().top>f.body.getBoundingClientRect().bottom-92)
    days.scrollIntoView({block:'center',behavior:Motion.less()?'instant':'smooth'});
  }
  if(op==='rail')return returnToRail(f);
  if(op==='day'&&v.startsWith(f.annual.month)&&f.annual.days.has(v)){
   FieldPages.pop(true,true);Library.act('day,'+v);
  }
  if(op==='print')return print(f);
  if(op==='share'||op==='save'){
   const img=$('.annual-proof img');
   if(img&&img.naturalWidth)try{native.send(img.src.split(',')[1],op==='share');}catch{toast('未能导出图片，请重试');}
  }
 }
 return {open,act};
})();
