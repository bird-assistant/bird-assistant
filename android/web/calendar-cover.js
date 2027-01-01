'use strict';
// This is a selection from the installed field guide. Keep its attribution,
// focal point and species link together. The first two IDs are saved by 0.5.8.
const HomeCover=(()=>{
 const selection=[
  ['Aix galericulata','50% 44%'],['Alcedo atthis','50% 38%'],
  ['Chroicocephalus ridibundus','50% 43%'],['Phylloscopus proregulus','57% 47%'],
  ['Anser cygnoides','52% 46%'],['Phoenicurus auroreus','48% 47%'],
  ['Leiothrix lutea','45% 42%'],['Lonchura punctulata','62% 43%'],
  // Append only. Stable saved IDs must survive model and taxonomy reorderings.
  ['Upupa epops','50% 49%'],['Anas crecca','61% 50%'],
  ['Pycnonotus jocosus','47% 39%'],['Carduelis carduelis','50% 49%'],
  ['Urocissa erythroryncha','50% 49%'],['Fringilla montifringilla','50% 49%'],
  ['Cygnus cygnus','50% 49%'],['Aegithalos concinnus','50% 49%'],
  ['Cuculus canorus','56% 41%'],['Corvus corone','50% 49%'],
  ['Sturnus vulgaris','50% 49%'],['Parus major','65% 49%'],
  ['Turdus merula','60% 54%'],['Poecile palustris','50% 46%'],
  ['Tachybaptus ruficollis','50% 49%'],['Dendrocopos leucotos','50% 49%'],
  ['Lanius cristatus','50% 49%'],['Anas zonorhyncha','50% 49%'],
  ['Pica pica','50% 49%'],['Pyrrhula pyrrhula','59% 60%'],
  ['Spodiopsar cineraceus','50% 40%'],['Dendrocitta formosae','50% 49%'],
  ['Zosterops simplex','51% 38%'],['Cyanistes caeruleus','50% 49%'],
  ['Eudynamys scolopaceus','30% 29%'],['Egretta garzetta','50% 49%'],
  ['Turdus eunomus','51% 53%'],['Ardea cinerea','50% 49%'],
  ['Cyanopica cyanus','40% 61%'],['Lanius bucephalus','50% 49%'],
  ['Streptopelia orientalis','50% 49%'],['Tarsiger cyanurus','60% 41%'],
  ['Tringa glareola','70% 59%'],['Copsychus saularis','56% 42%'],
  ['Motacilla cinerea','50% 49%'],['Zosterops japonicus','50% 49%'],
  ['Fringilla coelebs','52% 47%'],['Columba livia','50% 49%'],
  ['Hirundo rustica','50% 49%'],['Tringa ochropus','50% 60%'],
  ['Actitis hypoleucos','50% 49%'],['Podiceps cristatus','50% 49%'],
  ['Dendrocopos major','50% 49%'],['Phalacrocorax carbo','50% 49%'],
  ['Falco peregrinus','50% 49%'],['Gallinula chloropus','50% 49%'],
  ['Vanellus vanellus','50% 49%'],['Luscinia svecica','50% 49%'],
  ['Monticola solitarius','50% 49%'],['Nycticorax nycticorax','50% 49%'],
  ['Accipiter nisus','50% 49%'],['Ardea purpurea','52% 71%'],
  ['Himantopus himantopus','64% 56%'],['Ardea alba','50% 49%'],
  ['Motacilla alba','28% 53%'],['Periparus ater','50% 49%'],
  ['Passer montanus','50% 49%'],['Passer domesticus','50% 49%'],
  ['Falco tinnunculus','50% 49%'],['Fulica atra','50% 49%'],
  ['Anas platyrhynchos','50% 49%'],['Mergus merganser','50% 49%'],
  ['Aythya fuligula','50% 49%'],['Aegithalos caudatus','50% 49%'],
  ['Halcyon smyrnensis','55% 32%'],['Garrulus glandarius','50% 49%'],
  ['Spatula clypeata','50% 49%'],['Mareca falcata','50% 49%'],
  ['Anas poecilorhyncha','50% 49%'],['Arborophila gingica','40% 44%'],
  ['Spilopelia chinensis','50% 49%'],['Ardeola bacchus','50% 49%'],
  ['Pernis ptilorhynchus','62% 47%'],['Jynx torquilla','50% 49%'],
  ['Picumnus innominatus','50% 49%'],['Picus canus','50% 49%'],
  ['Lanius schach','52% 68%'],['Pica serica','50% 49%'],
  ['Corvus macrorhynchos','50% 49%'],['Periparus venustulus','50% 49%'],
  ['Orthotomus sutorius','50% 49%'],['Acrocephalus orientalis','50% 49%'],
  ['Phylloscopus inornatus','50% 49%'],['Phylloscopus borealis','50% 49%'],
  ['Pycnonotus sinensis','72% 43%'],['Garrulax canorus','44% 38%'],
  ['Acridotheres cristatellus','60% 56%'],['Turdus mandarinus','50% 49%'],
  ['Myophonus caeruleus','50% 49%'],['Ficedula zanthopygia','50% 49%'],
  ['Ficedula mugimaki','50% 49%'],['Eophona personata','50% 49%'],
  ['Eophona migratoria','50% 49%']
 ];
 const titles={return:'自动轮换',daily:'每天一只',fixed:'固定封面'};
 const dwell=90000,period=15*60*1000;
 let timer,observer,cards=[],last=null,visible=0,serial=0;
 function mode(){return data.coverMode==='daily'||data.coverMode==='return'?data.coverMode:'fixed';}
 function start(){
  const indices=new Map(birds.map((row,i)=>[row[1],i]));
  cards=selection.map(([latin,position])=>{
   const i=indices.get(latin),src=birdPhoto(latin);
   return i===undefined||!src?null:{index:i,name:birds[i][0],latin,position,src};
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
    '<p>在首页左右滑动换鸟，点照片看图鉴。</p>'+
    '<div class="cover-modes">'+choice('return','每 90 秒换一只')+choice('daily','按本地日期')+'</div>'+
    '<div class="cover-search"><input type="search" aria-label="搜索可用封面" placeholder="搜索 '+cards.filter(Boolean).length+' 种鸟的封面">'+btn('cover:'+(page==='home'?visible:cards.indexOf(current())),'固定当前','secondary')+'</div>'+
    '<div class="covers cover-grid">'+cards.map((c,id)=>{
     if(!c)return '';
     const on=mode()==='fixed'&&pin()===id;
     return '<button aria-pressed="'+on+'" data-act="cover:'+id+'"><img data-url="'+c.src+'" alt="" style="object-position:'+c.position+'"><span>'+esc(c.name)+'</span>'+(on?icon('check',17):'')+'</button>';
    }).join('')+'<small hidden>没有匹配的本机照片</small></div></div></div>';
  const grid=$('.cover-grid'),pinned=grid.querySelector('[aria-pressed=true]');
  if(observer)observer.disconnect();
  if(window.IntersectionObserver){
   // Overlay replacement can happen without calling a dismissal action,
   // e.g. when a new cover is saved. Do not keep 101 detached thumbnails.
   const lifetime=new MutationObserver(()=>{
    if(grid.isConnected)return;
    lifetime.disconnect();
    if(observer&&observer.root===grid){observer.disconnect();observer=null;}
   });
   lifetime.observe(overlay,{childList:true});
   observer=new IntersectionObserver((entries,self)=>{
    for(const item of entries)if(item.isIntersecting){
     const img=item.target;
     img.src=img.dataset.url;self.unobserve(img);
    }
   },{root:grid,rootMargin:'160px'});
  }
  const buttons=Array.from(grid.querySelectorAll('button'));
  for(const node of buttons){
   const img=node.querySelector('img');
   if(observer)observer.observe(img);else img.src=img.dataset.url;
  }
  $('.cover-search input').oninput=e=>{
   const term=e.target.value.trim().toLowerCase();
   let count=0;
   for(const node of buttons){
    const card=cards[+node.dataset.act.split(':')[1]];
    node.hidden=!birds[card.index].slice(0,3).join(' ').toLowerCase().includes(term);
    if(!node.hidden)count++;
   }
   grid.lastElementChild.hidden=count>0;
   grid.scrollTop=0;
  };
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
 function schedule(hero){
  clearTimeout(timer);
  if(mode()!=='return'||document.hidden||Motion.less())return;
  timer=setTimeout(()=>{
   if(!hero.isConnected||page!=='home'||document.hidden||Motion.less())return;
   if(!busy&&!FieldPages.active()&&!overlay.firstChild&&!(hero.keyboard&&hero.contains(document.activeElement))&&
      !hero.touching&&!document.querySelector('.walk-shade')&&hero.getBoundingClientRect().top>=-8){
    show(next(visible,1),true);
   }
   schedule(hero);
  },dwell);
 }
 function html(entering){
  if(entering)accept(arrival());
  const c=cards[visible];
  return '<section class="hero" aria-label="观鸟日历">'+
    '<img alt="" src="'+c.src+'" style="object-position:'+c.position+'"><div class="cover"></div>'+
    '<button class="eyebrow" data-act="switch" aria-label="选择首页封面" data-hint="选择首页封面">'+stamp()+'</button>'+
    '<button class="change-bird" data-act="another" aria-label="换一只鸟" data-hint="换一只鸟"><span>'+icon('cycleBird',16)+'<i>换一只</i></span></button>'+
    '<div class="bird-label" aria-live="polite" aria-atomic="true"><h1 class="'+(c.name.length>6?'long-name':'')+'">'+esc(c.name)+'</h1><div class="latin">'+esc(c.latin)+'</div></div>'+
    circle('bird:'+c.index,'forward','查看'+esc(c.name)+'资料')+'</section>';
 }
 function show(id,automatic=false){
  const hero=$('.hero'),request=++serial;
  if(!hero||page!=='home'||overlay.firstChild)return;
  hero.querySelector('.eyebrow').textContent=stamp();
  if(id===visible)return;
  const c=cards[id],image=new Image();
  image.alt='';image.style.objectPosition=c.position;
  image.onerror=()=>{if(request===serial&&hero.isConnected)toast('这张封面暂时无法打开');};
  image.onload=async()=>{
   if(image.decode)try{await image.decode();}catch(e){if(!image.naturalWidth)return;}
   if(request!==serial||!hero.isConnected||document.hidden||overlay.firstChild||FieldPages.active()||automatic&&hero.touching)return;
   const old=hero.querySelector('img'),details=hero.querySelector('.round');
   // Install a decoded image and its link together. Never rebuild Home, move
   // scroll, or replace a focused control just to advance the calendar.
   accept(id);
   hero.insertBefore(image,old);
   // Crossfade against a real decoded frame, never the flat hero background.
   hero.querySelectorAll('.leaving-cover').forEach(n=>n.remove());
   old.classList.add('leaving-cover');
   if(!Motion.less()&&old.animate){
    const animation=Motion.playEffect(old,[{opacity:1},{opacity:0}],{duration:245,easing:'ease-out',fill:'forwards'});
    animation.onfinish=animation.oncancel=()=>old.remove();
   }else old.remove();
   hero.querySelector('h1').textContent=c.name;
   hero.querySelector('.latin').textContent=c.latin;
   hero.querySelector('h1').classList.toggle('long-name',c.name.length>6);
   details.dataset.act='bird:'+c.index;
   details.setAttribute('aria-label','查看'+c.name+'资料');
   schedule(hero);
  };
  image.src=c.src;
 }
 function bind(){
  const hero=$('.hero');
  if(!hero)return;
  schedule(hero);
  let track=null,skipUntil=0;
  hero.addEventListener('click',e=>{
   if(!e.target.closest('button')&&Date.now()>=skipUntil)act('bird:'+cards[visible].index);
  });
  // Stay out of Android system back edges. Let vertical scrolling, pinch
  // gestures and cancellation pass through without changing the selection.
  hero.addEventListener('touchstart',e=>{
   hero.keyboard=false;hero.touching=true;
   const t=e.touches[0];
   track=e.touches.length===1&&!e.target.closest('button')&&t.clientX>26&&t.clientX<innerWidth-26?
    {id:t.identifier,x:t.clientX,y:t.clientY}:null;
  },{passive:true});
  hero.addEventListener('touchmove',e=>{
   if(track&&(e.touches.length!==1||Math.abs(e.touches[0].clientY-track.y)>32))track=null;
  },{passive:true});
  hero.addEventListener('touchcancel',()=>{track=null;hero.touching=false;});
  hero.addEventListener('touchend',e=>{
   hero.touching=e.touches.length>0;
   const s=track,t=e.changedTouches[0];track=null;
   if(!s||t.identifier!==s.id||e.touches.length)return;
   const dx=t.clientX-s.x,dy=t.clientY-s.y;
   if(Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.6){skipUntil=Date.now()+400;show(next(visible,dx>0?-1:1));}
  },{passive:true});
  hero.addEventListener('keydown',e=>{
   hero.keyboard=true;
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();show(next(visible,e.key==='ArrowRight'?1:-1));
   }
  });
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){serial++;clearTimeout(timer);}
  else if(page==='home'&&$('.hero')){
   if(!busy&&!overlay.firstChild&&!FieldPages.active())show(arrival());
   schedule($('.hero'));
  }
 });
 paths.cycleBird='M20 11a8 8 0 0 0-14-4L3 10m0-6v6h6m-5 3a8 8 0 0 0 14 4l3-3m0 6v-6h-6';
 return {cards:()=>cards.filter(Boolean),start,bind,html,picker,change,label,current,advance:()=>show(next(visible,1)),reset:()=>{last=null;visible=0;serial++;}};
})();
