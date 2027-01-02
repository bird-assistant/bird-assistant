'use strict';
// NOAA fractional-year approximation, longitude positive east, UTC+08.
// https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF
// This display intentionally covers only places whose sunrise and sunset
// both fall inside the selected Beijing date. No location request or network.
const Daylight=(()=>{
 const {sin,cos,acos,PI}=Math,rad=PI/180;
 paths.daylight='M2 18h20M4 21h16M6 15a6 6 0 0 1 12 0M2 13h2m16 0h2M5 6l1.5 1.5M19 6l-1.5 1.5M12 2v4';
 function solar(date,point){
  if(!Rail.day(date)||!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))return null;
  const [lat,lon]=point,yr=+date.slice(0,4);
  if(yr<1901||yr>2099||Math.abs(lat)>72||Math.abs(lon)>180)return null;
  const start=Date.UTC(yr,0,1),days=(Date.UTC(yr+1,0,1)-start)/86400000;
  const g=2*PI*((Date.parse(date)-start)/86400000)/days;
  const eq=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g));
  const dec=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g);
  const q=(cos(90.833*rad)-sin(lat*rad)*sin(dec))/(cos(lat*rad)*cos(dec));
  if(Math.abs(q)>=1)return null;
  const noon=720+480-4*lon-eq,delta=4*acos(q)/rad;
  const rise=Math.round(noon-delta),set=Math.round(noon+delta);
  return rise>=0&&set<1440&&set-rise>=60?{rise,set}:null;
 }
 const pad=n=>String(n).padStart(2,'0');
 const format=n=>pad(Math.floor(n/60))+':'+pad(n%60);
 const mins=t=>+t.slice(0,2)*60+(+t.slice(3,5));
 function link(){
  const el=$('#daylight');
  if(!el)return;
  const d=solar($('#when').value,planPoint);
  el.hidden=!d;
  if(!d)return;
  el.innerHTML='<button data-act="sun:open">'+icon('daylight',19)+'<span>日出 '+format(d.rise)+'　日落 '+format(d.set)+'</span><small>看光线</small>'+icon('right',15)+'</button>';
 }
 function sky(){
  return '<svg class="sun-art" viewBox="0 0 360 184" role="img" aria-label="示意图，太阳沿弧线移动">'+
   '<defs><linearGradient id="sun-air" x2="0" y2="1"><stop class="sun-top"/><stop offset="1" class="sun-base"/></linearGradient>'+
   '<clipPath id="sun-sky"><rect width="360" height="136"/></clipPath></defs>'+
   '<rect width="360" height="184" fill="url(#sun-air)"/>'+
   '<path d="M58 85 Q180 -30 302 85" stroke="#fffad296" stroke-width="1.5" stroke-dasharray="3 5" fill="none"/>'+
   '<g clip-path="url(#sun-sky)"><g class="sun-orb"><circle r="28" fill="#fff8ce44"/><circle r="19" fill="#fff0ba"/></g></g>'+
   '<path fill="#46736e" d="M0 74L36 66L78 96L101 88L156 115L208 91L236 102L288 70L320 84L360 59V138H0Z"/>'+
   '<path fill="#285950" d="M0 86L62 112L87 106L165 129Q221 115 251 112L304 100L360 74V138H0Z"/>'+
   '<path fill="#163f38" d="M0 112Q50 105 104 126T204 132Q323 119 360 99V140H0Z"/>'+
   '<path d="M0 136H360V184H0Z" fill="#276059"/><path stroke="#8aaf92" d="M0 136H360M239 154h27m-52 9h22m-156-16h33m-20 13h12m-26 9h53m168 8h31" />'+
   '<path class="sun-glow" stroke="#ffe495" stroke-width="2" d="M-12 140h24m-21 5h15m-20 5h25m-15 6h11m-20 6h18m-10 7h9" />'+
   '<g fill="#113b35"><path d="M0 49l13 28H8l14 23h-8l17 24H0ZM22 80L9 105h6L2 128H45L29 105h6ZM338 66l12 29h-5l13 29h-40l14-29h-7ZM360 21v111h-31l16-31h-7l14-35h-8Z"/>'+
   '<path d="M0 112L84 134L0 146ZM360 111L280 134L360 150ZM91 49Q106 48 113 54Q124 40 142 42Q127 45 114 61Q105 54 91 49M132 68Q143 66 149 71Q158 61 170 63Q158 65 150 77Z"/></g>'+
   '<rect class="sun-veil" width="360" height="184" fill="#001424"/></svg>';
 }
 function update(f){
  const s=f.sun,t=s.t,{rise,set}=s.info;
  const fraction=Math.min(1,Math.max(0,(t-rise)/(set-rise)));
  const x=58+244*fraction,y=85-230*fraction*(1-fraction);
  const edge=Math.min(t-rise,set-t),k=Math.max(0,Math.min(1,(edge+20)/120));
  const dark=Math.max(0,Math.min(1,-edge/45));
  const get=sel=>f.body.querySelector(sel);
  const mix=(a,b,n)=>'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*n)).join(',')+')';
  get('.sun-top').setAttribute('stop-color',mix([94,75,108],[52,123,147],k));
  get('.sun-base').setAttribute('stop-color',mix([255,166,77],[245,231,180],k));
  get('.sun-orb').setAttribute('transform','translate('+x+' '+(y+Math.max(0,-edge)*2.3)+')');
  get('.sun-glow').setAttribute('transform','translate('+x+' 0)');
  get('.sun-glow').style.opacity=String(1-dark);
  get('.sun-veil').style.opacity=String(dark*.75);
  get('output').textContent=format(t);
  const words=edge<0?t<rise?'日出前 '+(rise-t)+' 分钟':'日落后 '+(t-set)+' 分钟':
   t===rise?'日出时分':t===set?'日落时分':fraction<.5?'日出后 '+(t-rise)+' 分钟':'距日落 '+(set-t)+' 分钟';
  get('.sun-clock b').textContent=words;
  const range=get('input[type="range"]');
  range.value=String(t);range.setAttribute('aria-valuetext',format(t)+'，'+words);
  for(const e of f.body.querySelectorAll('[data-minute]'))e.setAttribute('aria-pressed',String(+e.dataset.minute===t));
  get('.sun-apply span').textContent='用 '+format(t)+' 出发';
 }
 function open(){
  if(page!=='plan'||FieldPages.active())return;
  const p=planForm(),info=solar(p.date,p.point);
  if(!info)return;
  const f=FieldPages.push('观鸟光线','sun-plan');
  const {rise,set}=info;
  const t=p.time?mins(p.time):rise;
  const presets=[[rise,'日出'],[Math.min(rise+60,set),'晨间'],[Math.max(set-60,rise),'傍晚'],[set,'日落']];
  const s=f.sun={p,info,t};
  f.body.innerHTML='<div class="sun-heading"><h2>'+esc(p.where||'已选地点')+'</h2><small>'+esc(p.date)+' · 北京时间</small></div>'+
    '<div class="sun-stage">'+sky()+'<div class="sun-labels"><span>日出约 '+format(rise)+'</span><span>日落约 '+format(set)+'</span></div></div>'+
    '<div class="sun-tools"><div class="sun-clock"><output></output><b></b></div>'+
    '<input type="range" min="0" max="1439" step="1" aria-label="拖动预览出发时间">'+
    '<div class="sun-jumps">'+presets.map(([n,text])=>'<button data-act="sun:set,'+n+'" data-minute="'+n+'">'+text+'<small>'+format(n)+'</small></button>').join('')+'</div>'+
    '<div class="sun-fine">'+btn('sun:less','减 5 分钟','','subtract')+btn('sun:add','加 5 分钟','','plus')+'</div>'+
    btn('sun:apply','应用时间','primary sun-apply','check')+
    '<small class="sun-caption">清单按 '+(p.hours||2)+' 小时、'+(p.radius||10)+' km 安排，可在顾问中调整。按选点与日期在本机估算。示意图不代表太阳方位或实际天气。地形与大气会影响日出日落，时间仅供安排出行参考。应用后还需保存清单。</small></div>';
  const slider=f.body.querySelector('input');
  slider.oninput=()=>{s.t=+slider.value;update(f);};
  update(f);
 }
 function apply(f,confirm){
  const {p,t}=f.sun,now=planForm();
  if(JSON.stringify(now)!==JSON.stringify(p))return toast('清单条件已变化，请返回后重选时间');
  const time=format(t);
  if(now.time===time)return FieldPages.pop();
  if(now.route&&!confirm)return sheet('更换出发时间？','原顾问建议与旧时间对应，更换后会从当前编辑的清单移除。已保存的清单在下次保存前保持原样。',
   btn('sun:confirm','更换时间，移除这份建议','primary'));
  if(confirm)closeSheet();
  Itinerary.init({time,hours:p.hours||2,radius:p.radius||10});
  FieldPages.pop(true,true);Outing.hit(true);
  $('#plan-route').scrollIntoView({block:'center',behavior:Motion.less()?'instant':'smooth'});
  toast('出发时间已填入，保存清单后生效');
 }
 function act(arg){
  const [key,v]=arg.split(',');
  if(key==='open')return open();
  const f=FieldPages.current(),s=f?.sun;if(!s)return;
  if(key==='apply'||key==='confirm')return apply(f,key==='confirm');
  if(key==='set'||key==='add'||key==='less'){
   s.t=Math.max(0,Math.min(1439,key==='set'?+v:s.t+(key==='add'?5:-5)));
   update(f);Outing.hit();
  }
 }
 return {link,act,solar};
})();
