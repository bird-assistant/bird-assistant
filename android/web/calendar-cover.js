'use strict';
// This is a selection from the installed field guide. Keep its attribution,
// focal point and species link together. The first two IDs are saved by 0.5.8.
const HomeCover=(()=>{
 const selection=[
  ['Aix galericulata','50% 44%'],['Alcedo atthis','50% 38%'],
  ['Chroicocephalus ridibundus','50% 43%'],['Phylloscopus proregulus','57% 47%'],
  ['Anser cygnoides','52% 46%'],['Phoenicurus auroreus','48% 47%'],
  ['Leiothrix lutea','45% 42%'],['Lonchura punctulata','62% 43%']
 ];
 const titles={return:'回来时换',daily:'每天一只',fixed:'固定封面'};
 const period=15*60*1000;
 let cards=[],last=null,visible=0,serial=0;
 function mode(){return data.coverMode==='daily'||data.coverMode==='return'?data.coverMode:'fixed';}
 function start(){
  cards=selection.map(([latin,position])=>{
   const i=birds.findIndex(row=>row[1]===latin),src=birdPhoto(latin);
   return i<0||!src?null:{index:i,name:birds[i][0],latin,position,src};
  });
  // Never reassign an old cover ID when the catalogue changes.
  try{
   const state=JSON.parse(native.coverClock());
   if(state&&cards[state.id]&&Number.isInteger(state.id)&&Number.isFinite(state.at)&&state.at>0)last=state;
  }catch(e){last=null;}
 }
 function remember(id,at){
  last={id,at};
  // Auto rotation never serializes the journal or changes its modification date.
  if(native.rememberCover)native.rememberCover(id,at);
 }
 function next(id,step){
  for(let n=1;n<=cards.length;n++){
   const to=(id+step*n+cards.length)%cards.length;
   if(cards[to])return to;
  }
  return 0;
 }
 const pin=()=>Number.isInteger(data.cover)&&cards[data.cover]?data.cover:0;
 function arrival(){
  const now=Date.now(),m=mode();
  if(m==='fixed')return pin();
  if(!last)return 0;
  if(last.at>now)return last.id;
  const due=m==='daily'?new Date(last.at).toDateString()!==new Date(now).toDateString():now-last.at>=period;
  return due?next(last.id,1):last.id;
 }
 function accept(id){
  visible=id;
  if(mode()!=='fixed'&&(!last||last.id!==id||last.at>Date.now()))remember(id,Date.now());
 }
 function current(){return cards[mode()==='fixed'?pin():visible]||cards[0];}
 function label(){return mode()==='fixed'?current().name:titles[mode()];}
 function picker(){
  const choice=(k,n)=>'<button data-act="cycle:'+k+'" aria-pressed="'+(k===mode())+'">'+titles[k]+'<small>'+n+'</small></button>';
  document.body.classList.add('hasSheet');
  overlay.innerHTML='<div class="shade"><div class="sheet calendar-settings" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">'+
    '<div class="between"><h2 id="sheetTitle">首页封面</h2>'+circle('close','cross','关闭封面设置')+'</div>'+
    '<p>左右滑动翻看，点选照片固定封面。</p>'+
    '<div class="cover-modes">'+choice('return','间隔 15 分钟')+choice('daily','按本地日期')+'</div>'+
    '<div class="covers cover-grid">'+cards.map((c,id)=>{
     if(!c)return '';
     const on=mode()==='fixed'&&pin()===id;
     return '<button aria-pressed="'+on+'" data-act="cover:'+id+'"><img src="'+c.src+'" alt="" style="object-position:'+c.position+'"><span>'+esc(c.name)+'</span>'+(on?icon('check',17):'')+'</button>';
    }).join('')+'</div></div></div>';
  const pinned=$('.cover-grid [aria-pressed=true]');
  if(pinned)pinned.scrollIntoView({block:'nearest'});
 }
 function change(m,id){
  if(m==='fixed'&&(!Number.isInteger(id)||!cards[id]))return;
  if(!Object.prototype.hasOwnProperty.call(titles,m))return;
  const chosen=m==='fixed'?id:(page==='home'?visible:cards.indexOf(current()));
  if(!patch({cover:chosen,coverMode:m}))return;
  serial++;visible=chosen;remember(chosen,Date.now());
  render(window.scrollY);
 }
 const stamp=()=>'观鸟日历　'+dateNow().slice(5).replace('-',' / ');
 const number=id=>(id+1)+' / '+cards.length;
 function html(entering){
  if(entering)accept(arrival());
  const c=cards[visible];
  return '<section class="hero" aria-label="观鸟日历">'+
    '<img alt="" src="'+c.src+'" style="object-position:'+c.position+'"><div class="cover"></div>'+
    '<button class="eyebrow" data-act="switch" aria-label="选择首页封面" data-hint="选择首页封面">'+stamp()+'</button>'+
    '<button class="change-bird" data-act="another" aria-label="换一只鸟" data-hint="换一只鸟"><span>'+icon('cycleBird',16)+'<i>'+number(visible)+'</i></span></button>'+
    '<div class="bird-label" aria-live="polite" aria-atomic="true"><h1>'+esc(c.name)+'</h1><div class="latin">'+esc(c.latin)+'</div></div>'+
    circle('bird:'+c.index,'forward','查看'+esc(c.name)+'资料')+'</section>';
 }
 function show(id){
  const hero=$('.hero'),request=++serial;
  if(!hero||page!=='home'||overlay.firstChild)return;
  hero.querySelector('.eyebrow').textContent=stamp();
  if(id===visible)return;
  const c=cards[id],image=new Image();
  image.alt='';image.style.objectPosition=c.position;
  image.onerror=()=>{if(request===serial&&hero.isConnected)toast('这张封面暂时无法打开');};
  image.onload=()=>{
   if(request!==serial||!hero.isConnected||document.hidden||overlay.firstChild)return;
   const old=hero.querySelector('img'),details=hero.querySelector('.round');
   // Install a decoded image and its link together. Never rebuild Home, move
   // scroll, or replace a focused control just to advance the calendar.
   accept(id);
   hero.insertBefore(image,old);
   old.remove();
   hero.querySelector('h1').textContent=c.name;
   hero.querySelector('.latin').textContent=c.latin;
   hero.querySelector('.change-bird i').textContent=number(id);
   details.dataset.act='bird:'+c.index;
   details.setAttribute('aria-label','查看'+c.name+'资料');
   if(!Motion.less()&&image.animate)Motion.playEffect(image,[{opacity:.76},{opacity:1}],{duration:200,easing:'ease-out'});
  };
  image.src=c.src;
 }
 function bind(){
  const hero=$('.hero');
  if(!hero)return;
  let track=null;
  // Stay out of Android system back edges. Let vertical scrolling, pinch
  // gestures and cancellation pass through without changing the selection.
  hero.addEventListener('touchstart',e=>{
   const t=e.touches[0];
   track=e.touches.length===1&&!e.target.closest('button')&&t.clientX>26&&t.clientX<innerWidth-26?
    {id:t.identifier,x:t.clientX,y:t.clientY}:null;
  },{passive:true});
  hero.addEventListener('touchmove',e=>{
   if(track&&(e.touches.length!==1||Math.abs(e.touches[0].clientY-track.y)>32))track=null;
  },{passive:true});
  hero.addEventListener('touchcancel',()=>{track=null;});
  hero.addEventListener('touchend',e=>{
   const s=track,t=e.changedTouches[0];track=null;
   if(!s||t.identifier!==s.id||e.touches.length)return;
   const dx=t.clientX-s.x,dy=t.clientY-s.y;
   if(Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.6)show(next(visible,dx>0?-1:1));
  },{passive:true});
  hero.addEventListener('keydown',e=>{
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();show(next(visible,e.key==='ArrowRight'?1:-1));
   }
  });
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)serial++;
  else if(page==='home'&&!busy&&!overlay.firstChild)show(arrival());
 });
 paths.cycleBird='M20 11a8 8 0 0 0-14-4L3 10m0-6v6h6m-5 3a8 8 0 0 0 14 4l3-3m0 6v-6h-6';
 return {start,bind,html,picker,change,label,current,advance:()=>show(next(visible,1)),reset:()=>{last=null;visible=0;serial++;}};
})();
