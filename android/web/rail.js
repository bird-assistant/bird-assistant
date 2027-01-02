'use strict';
// The timetable is derived on demand. A station represents a day, never a GPS location.
const Rail=(()=>{
 const values=total=>[[total,'我的观察','lib:recordsHere'],[lifeList().length,'观察鸟种','seen'],[data.stars.length,'收藏鸟种','stars']];
 // A line is a view over local records. No separate collection or device tracking.
 const lines=[
  {name:'清溪号',label:'全部观察',sky:'#17483f',far:'#769b83',mid:'#467968',near:'#20544c',pine:'#113c38',sun:'#ffda8d'},
  {name:'金羽号',label:'首次遇见',sky:'#653c39',far:'#c5895b',mid:'#965943',near:'#653d37',pine:'#442d31',sun:'#ffde8e'},
  {name:'星野号',label:'珍藏观察',sky:'#192b4a',far:'#58678b',mid:'#344c72',near:'#203d57',pine:'#112939',sun:'#ffedbb'}
 ];
 const wheels=x=>'<path transform="translate('+x+' 0)" stroke="#092a2d" stroke-width="3.5" stroke-linecap="round" d="M4 51h.1M8 51h.1M20 51h.1M24 51h.1"/>';
 const carriage=(x,line)=>'<g transform="translate('+x+' 0)">'+wheels(0)+
  '<rect y="41.4" width="28" height="9" rx="1.3" fill="'+['#ffde9e','#ffcd7d','#4e7896'][line]+'"/><path stroke="'+(line===2?'#ffecaf':'#204642')+'" stroke-width="3.5" stroke-dasharray="3 1.8" d="M2 45.2h24"/>'+
  '<path stroke="'+['#bc6043','#9c4135','#f4b760'][line]+'" stroke-width="1.6" d="M0 49h28"/><path stroke="#cca96d" d="M0 41h28"/></g>';
 let lampId=0;
 function lamp(){
  // Separate gradients for each passing engine and for the stand-alone souvenir SVG.
  const id='lamp-'+(++lampId);
  return '<defs><radialGradient id="'+id+'" cx="0" cy=".5" r="1" gradientTransform="translate(0 .25) scale(1 .5)">'+
   '<stop stop-color="#fffbd5" stop-opacity=".9"/><stop offset=".52" stop-color="#ffe3a0" stop-opacity=".36"/>'+
   '<stop offset="1" stop-color="#ffd087" stop-opacity="0"/></radialGradient></defs>'+
   [1,.75,.48,.26].map(scale=>'<path transform="translate(231 45) scale(1 '+scale+')" fill="url(#'+id+')" opacity=".34" d="M0-1L58-11V11L0 1Z"/>').join('')+
   '<ellipse cx="231" cy="45" rx="6" ry="4" fill="#fff3ab" opacity=".12"/><circle cx="231" cy="45" r="1.6" fill="#fffbe4"/>';
 }
 function bird(x,y,k,i){
  return '<g transform="translate('+x+' '+y+') scale('+k+')"><g class="rail-bird bird-'+i+'">'+
   '<path class="pinion" d="M0 .4Q-3-3-10-2Q-4-1-1 2L1 2Q3-3 10-6Q3-5 0 .4Z"/>'+
   '<path d="M-5 3L-1 1Q.8-.6 2.2.6L4 .9 1.6 1.5Q0 3-2 2.5Z"/></g></g>';
 }
 function engine(line){
  return (
   '<g class="rail-engine" data-line="'+line+'">'+carriage(107,line)+carriage(137,line)+carriage(167,line)+wheels(200)+
   '<path fill="#ffd99b" d="M200 50V39h-1v-2h14v2h-1v4h10l-2-7h7l-2 7h3l4 7z"/><path stroke="#14413b" stroke-width="4" d="M202 42h7"/>'+
   '<path stroke="#b55837" stroke-width="2" d="M200 49h28"/><path fill="#fff1b5" d="M228 43l4 1-1 3h-2z"/>'+
   (line===2?lamp():'')+
   '<path class="rail-steam" fill="#fff5dc" opacity=".72" d="M223 34C211 25 196 37 181 27Q176 24 166 25Q177 21 190 23C203 25 205 20 217 28Z"/></g>');
 }
 function landscape(line=0){
  const l=lines[line];
  const pine=(x,y,h)=>'<path transform="translate('+x+' '+y+') scale('+h+')" d="M0 0l-4 9h2l-5 8h3l-6 9H10l-6-9h3L2 9h2Z"/>';
  const sparks='<path fill="#fff3c5" d="M94 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM313 3l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>'+
   '<path stroke="#fcf0c5" stroke-width="1.3" stroke-linecap="round" d="M122 14h.1m15-9h.1m14 14h.1m18-12h.1m9 6h.1m84-9h.1m34 4h.1M45 9h.1M67 18h.1"/>';
  return '<svg class="rail-scene" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 64" preserveAspectRatio="xMidYMax meet" aria-hidden="true">'+
   '<circle data-color="sun" cx="278" cy="28" r="18" fill="'+l.sun+'"/><g class="rail-stars" opacity="'+(line===2?1:0)+'">'+sparks+'</g>'+
   '<path data-color="far" fill="'+l.far+'" d="M0 31L47 16 64 25 90 21 139 41 205 18 228 25 247 17 288 37 344 16 360 21V64H0Z"/>'+
   '<path data-color="mid" fill="'+l.mid+'" d="M0 7L34 23 59 28 87 36 106 31 156 42 198 38 226 31 246 35 282 32 312 18 349 9 360 12V64H0Z"/>'+
   '<path data-color="near" fill="'+l.near+'" d="M0 29Q49 24 103 47T231 41Q323 36 360 17V64H0Z"/>'+
   '<g class="rail-wings" fill="#ffe9bb">'+bird(249,10,1,0)+bird(224,13,.78,1)+bird(261,19,.64,2)+'</g>'+
   '<g data-color="pine" fill="'+l.pine+'">'+[[6,4,2],[21,19,1.4],[35,30,1],[51,32,1],[303,32,1],[314,26,1.3],[325,11,2],[341,18,1.5],[356,3,2.3]].map(v=>pine(...v)).join('')+'</g>'+
   '<path data-color="pine" fill="'+l.pine+'" d="M0 54H360V64H0Z"/><path stroke="#e4bc7c" d="M0 53H360"/>'+
   '<path fill="#ffdfaa" opacity=".31" d="M226 57h72v.9h-72zm28 3h57v1h-57zm-15 2h25v.6h-25z"/>'+
   engine(line)+'</svg>';
 }
 // Positions are in viewBox units. Keep a headway even when a second tap
 // arrives between two frames. Coalesce only trains still wholly offstage.
 function dispatch(view,line,animate){
  const svg=view.querySelector('svg'),now=performance.now();
  const fleet=view.fleet||(view.fleet=[]),last=fleet[fleet.length-1];
  const moving=last&&last.x<0,fast=moving||now-view.changed<620;
  view.changed=now;
  const quiet=Motion.less()||!animate;
  view.style.setProperty('--ride-time',quiet?'0s':fast?'360ms':'760ms');
  view.style.backgroundColor=lines[line].sky;
  svg.querySelectorAll('[data-color]').forEach(el=>el.setAttribute('fill',lines[line][el.dataset.color]));
  svg.querySelector('.rail-stars').setAttribute('opacity',line===2?1:0);
  if(!fleet.length){
   svg.querySelector('.rail-engine').remove();
  }else if(quiet){
   for(const trip of fleet)trip.node.remove();
   fleet.length=0;
  }else{
   if(last.x<=(last.node.dataset.line==='2'?-290:-232)){last.node.remove();fleet.pop();}
   for(const trip of fleet){
    trip.leaving=true;
    if(fast)trip.express=true;
   }
  }
  const template=document.createElementNS('http://www.w3.org/2000/svg','svg');
  template.innerHTML=engine(line);
  const node=template.firstElementChild;
  const lead=fleet[fleet.length-1];
  const x=quiet?0:Math.min(line===2?-290:-238,lead?lead.x-174:0);
  const train={node,x,v:fast?880:510,brake:fast?5000:1950,leaving:false};
  fleet.push(train);
  node.setAttribute('transform','translate('+x+' 0)');svg.appendChild(node);
  if(quiet||view.frame)return;
  let tick=now;
  function step(time){
   view.frame=0;
   if(!view.isConnected)return;
   if(Motion.less())return dispatch(view,Number(fleet[fleet.length-1].node.dataset.line),false);
   const dt=Math.max(0,Math.min(.05,(time-tick)/1000));tick=time;
   let limit=Infinity;
   for(const car of fleet){
    if(car.leaving){
     car.v=Math.min(car.express?1320:620,car.v+dt*(car.express?4300:1330));
     car.x=Math.min(limit,car.x+dt*car.v);
    }else{
     // Brake continuously into the station. A new tap inherits this velocity.
     car.v=Math.min(car.v,Math.sqrt(-car.x*car.brake));
     car.x=Math.min(limit,0,car.x+dt*car.v);
     if(car.x===0)car.v=0;
    }
    limit=car.x-174;
    car.node.setAttribute('transform','translate('+car.x.toFixed(2)+' 0)');
   }
   while(fleet.length>1&&fleet[0].x>258)fleet.shift().node.remove();
   if(fleet.length>1||fleet[0].x<0)view.frame=requestAnimationFrame(step);
  }
  view.frame=requestAnimationFrame(step);
 }
 function ticket(total){
  return '<section class="rail-pass" aria-label="清溪号观鸟车票"><button data-act="rail:ride" class="rail-board" aria-label="乘清溪号，回顾观鸟旅程">'+
   '<b>观鸟足迹</b><i>清溪号</i><strong>检票上车 '+icon('right',14)+'</strong>'+landscape()+'</button>'+
   '<div class="metrics">'+values(total).map(([n,label,key])=>'<button class="metric" data-act="'+key+'"><b>'+n+'</b><small>'+label+'</small></button>').join('')+'</div></section>';
 }
 function day(value){
  if(typeof value!=='string'||!/^\d{4}-(0[1-9]|1[012])-(0[1-9]|[12]\d|3[01])$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value;
 }
 function timetable(){
  const days=new Map();
  for(const r of records()){
   if(!day(r.date))continue;
   if(!days.has(r.date))days.set(r.date,[]);
   days.get(r.date).push(r);
  }
  return days;
 }
 // Only a dated, confirmed name can have a first encounter. Include all
 // observations of that name on the same first day, irrespective of input order.
 function route(line){
  const all=timetable();
  if(!line)return all;
  const dates=[...all.keys()].sort(),first=new Map(),days=new Map();
  for(const d of dates){
   const rows=all.get(d).filter(r=>{
    if(line===2)return !!r.fav;
    const name=(r.name||'').trim();
    if(!name||name==='待辨认')return false;
    if(!first.has(name))first.set(name,d);
    return first.get(name)===d;
   });
   if(rows.length)days.set(d,rows);
  }
  return days;
 }
 const valid=v=>/^[012]$/.test(v)?Number(v):0;
 const suffix=line=>line?','+line:'';
 let lastMonth='',lastLine=0;
 // Stop-count changes must not make the line buttons jump during repeated taps.
 // Keep the current footprint briefly, then let the sheet fit the new list again.
 function holdPlatform(panel){
  const height=panel.getBoundingClientRect().height;
  clearTimeout(panel.releaseHeight);
  if(panel.settle)panel.settle.cancel();
  panel.style.height=height+'px';
  panel.releaseHeight=setTimeout(()=>{
   if(!panel.isConnected)return;
   const from=panel.offsetHeight;
   panel.style.height='';
   const to=panel.offsetHeight;
   if(from!==to&&panel.animate&&!Motion.less()){
    panel.settle=Motion.playEffect(panel,[{height:from+'px'},{height:to+'px'}],{duration:245,easing:'ease-out'});
   }
  },1250);
 }
 function ride(month,animate=false,line=0){
  const days=route(line),dates=[...days.keys()].sort().reverse(),months=[...new Set(dates.map(d=>d.slice(0,7)))];
  if(!months.includes(month))month=months[0];
  lastMonth=month||'';lastLine=line;
  const stops=dates.filter(d=>d.startsWith(month));
  const hasPhoto=stops.some(d=>days.get(d).some(r=>r.photo));
  const hidden=line?0:records().filter(r=>!day(r.date)).length;
  const hint=['有日期的观察会成为沿途的车站。','每个鸟名只停靠首次记录的那一天。','在观察详情点「珍藏」，沿途再看一次。'][line];
  const extra=suffix(line);
  const cards=lines.map((l,i)=>'<button data-act="rail:line,'+i+'" aria-pressed="'+(line===i)+'"><b>'+l.name+'</b><small>'+l.label+'</small></button>').join('');
  const title=lines[line].name+' · 观鸟列车',note=dates.length?(line===1?'同一鸟名只看首次记录日':'共停靠 '+dates.length+' 个观察日')+' · 点一站回到当天':hint;
  const annual=month?'<button class="annual-entry" data-act="rail:year,'+month+extra+'">四季羽笺 '+icon('right',14)+'</button>':'';
  const routeBody=
   (dates.length?'<label class="rail-month">选择月份<select aria-label="观鸟月份">'+months.map(m=>'<option '+(m===month?'selected':'')+'>'+m+'</option>').join('')+'</select></label>'+
    '<div class="trail-pair">'+(hasPhoto?btn('rail:book,'+month+extra,'旅行手帐','','journal'):'')+btn('rail:ledger,'+month+extra,'本月鸟单','','tally')+'</div>'+
    '<div class="rail-stops">'+stops.map(d=>{
     const rows=days.get(d),names=[...new Set(rows.map(r=>r.name).filter(n=>n&&n!=='待辨认'))];
     const pic=rows.find(r=>r.photo);
     return '<button data-act="rail:day,'+d+'"><span><small>'+d.slice(5).replace('-',' 月 ')+' 日 · '+rows.length+' 条'+(d===dates[dates.length-1]?' · 始发站':'')+'</small><b>'+esc(names.slice(0,2).join('、')||'待辨认')+(names.length>2?' 等 '+names.length+' 种':'')+'</b></span>'+
      (pic?'<img alt="" loading="lazy" decoding="async" src="'+esc(tileSource(pic.photo))+'">':'')+icon('right',16)+'</button>';
    }).join('')+'</div>':line&&records().length?btn('rail:all',line===1?'查看观察，补充鸟名或日期':'前往观察，珍藏一条记录','primary top','journal'):btn('rail:start','去识别，记录第一站','primary top','focus'))+
    (hidden?btn('rail:all',hidden+' 条日期缺失或无效 · 查看记录','secondary top'):'')+
    btn('rail:print','领取纪念车票',dates.length?'secondary top':'secondary top rail-extra','image');
  let trip=overlay.querySelector('.rail-trip');
  if(!trip){
   sheet(title,note,'<section class="rail-trip"><div class="rail-window">'+landscape(line)+'<b>已检票</b></div>'+
    '<div class="rail-lines" role="group" aria-label="切换车次">'+cards+'</div><div class="rail-route"></div></section>');
   trip=overlay.querySelector('.rail-trip');
   trip.parentNode.classList.add('rail-panel');
   if(animate&&!Motion.less())trip.classList.add('boarding');
  }else{
   if(animate)holdPlatform(trip.parentNode);
   $('#sheetTitle').textContent=title;
   $('#sheetTitle').nextElementSibling.textContent=note;
  }
  const view=trip.querySelector('.rail-window'),old=view.querySelector('.annual-entry');
  if(old)old.remove();
  if(annual)view.insertAdjacentHTML('beforeend',annual);
  lines.forEach((l,i)=>trip.classList.toggle('line-'+i,i===line));
  trip.style.setProperty('--rail-tint',lines[line].sky);
  trip.querySelectorAll('.rail-lines button').forEach((button,i)=>button.setAttribute('aria-pressed',line===i));
  trip.querySelector('.rail-route').innerHTML=routeBody;
  if(!view.fleet||animate)dispatch(view,line,animate);
  const select=$('.rail-month select');
  if(select)select.onchange=()=>{ride(select.value,false,line);$('.rail-month select').focus({preventScroll:true});};
 }
 // Draw a separate, anonymous souvenir. Never screenshot profile images, names or sightings.
 async function souvenir(line){
  const theme=lines[line];
  sheet(theme.name+'纪念票','车次只决定票面。仅印制今天的日期和全部观察的三项统计，不含地点、鸟名和个人资料。','<div class="rail-print" role="status">正在印制…</div>');
  const owner=SocialUI.memberId(),host=$('.rail-print'),counts=values(records().length),date=dateNow();
  try{
   const art=new Image();
   await new Promise((ok,no)=>{art.onload=ok;art.onerror=no;art.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(landscape(line).replace('viewBox','width="1440" height="256" viewBox'));});
   if(!host.isConnected)return;
   const c=document.createElement('canvas');c.width=1440;c.height=846;
   const g=c.getContext('2d');
   g.fillStyle='#f3ebd3';g.fillRect(0,0,1440,846);
   g.fillStyle=theme.sky;g.fillRect(36,36,1368,774);
   const label=(t,x,y,size,color='#fff4d4')=>{g.font='600 '+size+'px sans-serif';g.fillStyle=color;g.fillText(t,x,y,1110);};
   label('羽 迹   /   '+theme.name.split('').join(' '),100,138,48,'#f8d794');label('观鸟足迹',96,254,86);
   g.textAlign='right';label('纪 念 车 票',1330,138,41);label(date,1330,231,51);
   g.drawImage(art,36,256,1368,1368*64/360);g.strokeStyle='#daca94';g.setLineDash([12,11]);g.lineWidth=2;
   g.beginPath();g.moveTo(36,520);g.lineTo(1404,520);g.stroke();
   for(const x of [36,1404]){g.beginPath();g.arc(x,520,34,0,Math.PI*2);g.fillStyle='#f3ebd3';g.fill();}
   g.textAlign='center';
   counts.forEach(([n,t],i)=>{label(n,270+450*i,665,92);label(t,270+450*i,742,42,'#d2e3cb');});
   const url=await encodePaper(c,.94);c.width=1;
   if(!host.isConnected)return;
   host.innerHTML='<img alt="纪念票预览"><div class="creek-pair">'+btn('rail:save','保存图片','secondary')+btn('rail:share','分享车票','primary')+'</div>'+
    (owner&&native.stageCard?'<button id="rail-post" class="secondary top">放入匿名讨论草稿</button>':'')+btn('rail:ride','返回列车','secondary top');
   host.querySelector('img').src=url;
   const post=host.querySelector('#rail-post');
   if(post)post.onclick=()=>SocialUI.cardDraft(owner,url,'我的'+theme.name+'纪念票');
  }catch(e){if(host.isConnected)host.textContent='本机未能生成纪念票，观察记录不受影响。';}
 }
 function action(arg){
  const [op,v,n]=arg.split(','),line=valid(n);
  if(op==='ride')return $('.rail-print')?ride(lastMonth,false,lastLine):ride(null,true);
  if(op==='line'&&valid(v)!==lastLine)return ride(lastMonth,true,valid(v));
  if(op==='line')return;
  if(op==='print')return souvenir(lastLine);
  if(op==='save'||op==='share'){
   const img=$('.rail-print img');
   if(img&&img.naturalWidth)try{native.send(img.src.split(',')[1],op==='share');}catch(e){toast('图片未能导出，请重试');}
   return;
  }
  closeSheet();
  if(op==='year')return Almanac.open(route(line),v,next=>ride(next,false,line));
  if(op==='start')return go('focus');
  if(op==='all')return act('lib:recordsHere');
  if(op==='day')return act('lib:day,'+v);
  if(op==='ledger'||op==='book'){
   const rows=[];
   for(const [date,list] of route(line))if(date.slice(0,7)===v)rows.push(...list);
   if(op==='ledger')return Ledger.open(rows,v);
   return Studio.fromPeriod(rows.filter(r=>r.photo),v);
  }
 }
 return {ticket,day,act:action};
})();
