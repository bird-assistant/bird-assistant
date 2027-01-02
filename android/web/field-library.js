'use strict';
// Preserve the mini-program taxonomy, including the order of bookmarks and visits.
// The rail follows the visible section. A family change anchors the tapped row.
const GuideLibrary=(()=>{
 let shelf='catalogue',family='',cloud=null,grouped=null,frame=0,batch=0;
 const titles={catalogue:'分类名录',saved:'我的书签',recent:'最近看过'};
 const local=()=>BirdIndex.all();
 const other={Sphenisciformes:'企鹅目',Procellariiformes:'鹱形目',Struthioniformes:'鸵鸟目',Otidiformes:'鸨形目',Opisthocomiformes:'麝雉目',Cathartiformes:'美洲鹫目',Phaethontiformes:'鹲形目',Nyctibiiformes:'林鸱目'};
 let offline,layout,resizeObserver,run=0,signal=0,jump=-1,dirty=true;
 const orderLabel=g=>other[g.id]||g.label;
 const cap=()=>40+pageOffset;
 function speciesRows(rows,more){
  return rows.map(rowFor).join('')+(more?btn('moreBirds','继续查看鸟种','secondary'):'');
 }
 function familyRows(id){
  const items=index().filter(b=>(b.family||'unknown')===id);
  return speciesRows(items.slice(0,cap()),items.length>cap());
 }
 function familyLabel(k){
  const latin=k.id!=='unknown'&&k.label!==k.id?'<i>'+esc(k.id)+'</i>':'';
  return '<span><b>'+esc(k.label)+'</b>'+latin+'<small>'+esc(k.sample)+'</small></span>'+
   '<span class="gl-n"><small>'+k.genera+' 属</small><small>'+k.count+' 种</small></span>'+icon('right',15);
 }
 function prioritize(rows){
  const weight=b=>(/[一-龥]/.test(b.name)?4:0)+(birdPhoto(b.scientific)?2:0)+(b.records?1:0);
  return rows.slice().sort((a,b)=>weight(b)-weight(a)||Number(b.records||0)-Number(a.records||0)||(a.i||0)-(b.i||0));
 }
 const ids=()=>shelf==='saved'?[...data.stars.map(i=>local()[i]).filter(Boolean).map(b=>b.id),...data.taxonStars||[]]:data.lastSpecies||[];
 function index(){
  if(!cloud||!online)return offline||(offline=prioritize(local()));
  if(!grouped){
   const pool=new Map(local().map(b=>[b.id,b]));
   cloud.forEach(b=>pool.set(b.id,b));
   grouped=prioritize(Array.from(pool.values()));
  }
  return grouped;
 }
 function rowFor(b){
  const picture=birdPhoto(b.scientific);
  return `<button class="gl-species" data-act="${Number.isInteger(b.i)?'bird:'+b.i:'gl:remote,'+esc(b.id)}">
    <i>${picture?'<img loading="lazy" alt="" src="'+esc(picture)+'">':icon('leaf',20)}</i>
    <span><b>${esc(b.name)}</b>${b.english&&b.english!==b.name?'<small>'+esc(b.english)+'</small>':''}<em>${esc(b.scientific)}</em></span>
    ${Number.isSafeInteger(b.records)&&b.records?'<small>'+Number(b.records)+' 条</small>':icon('right',16)}</button>`;
 }
 function results(){
  const v=FieldKit.atlasView(index(),shelf,ids(),search,family,40+pageOffset);
  const summary=$('#gl-count');if(summary)summary.textContent=v.total+' 种 · '+v.familyCount+' 科';
  const sections=v.groups.map((g,i)=>{
   const title=v.flat?(search?'搜索结果':titles[shelf]):orderLabel(g);
   const latin=!v.flat&&g.id!=='unknown'&&title!==g.id?'<i>'+esc(g.id)+'</i>':'';
   return '<section class="gl-group"><header><b>'+esc(title)+'</b>'+latin+'<small>'+g.count+' 种</small></header><div>'+
    g.families.map(k=>'<article>'+(v.flat?'':'<button class="gl-family" data-act="gl:family,'+esc(k.id)+'" aria-expanded="'+k.open+'">'+familyLabel(k)+'</button>')+
      (k.open?'<div class="gl-members">'+speciesRows(k.rows,k.more)+'</div>':'')+'</article>').join('')+'</div></section>';
  }).join('');
  const rail=v.flat?'':`<aside data-track="orders" aria-label="跳转到目">${v.index.map((k,i)=>`<button data-act="gl:order,${i}" aria-current="${i===0}">${esc(orderLabel(k))}</button>`).join('')}</aside>`;
  stopJump();dirty=true;layout=null;
  if(resizeObserver){resizeObserver.disconnect();resizeObserver.targetNode=null;}
  schedule();
  return (!v.flat?`<div class="gl-explore">${btn('gl:external','外部鸟讯','','pin')+btn('lib:sparrows','树麻雀和家麻雀怎么分？','','compare')}</div>`:'')+
    (v.matches?`<div class="gl-layout"><div>${sections}</div>${rail}</div>`:
     FieldPages.status(search?'没有匹配的鸟种，试试英文名或学名。':shelf==='saved'?'打开鸟种详情，轻点书签即可收藏。':'看过的鸟种会出现在这里。')+(search?btn('clearSearch','清空搜索','secondary top'):''))+
    '<p class="gl-credit">分类来源 · AviList v2026 · CC BY 4.0</p>';
 }
 function view(){
  const pic=birdPhoto('Alcedo atthis')||birdPhoto('Aix galericulata');
  return `<div class="gl-cover"><button data-act="quiz:open" class="quiz-tag">林间五问</button><img alt="" src="${esc(pic)}">${circle('back','back','返回')}<div><h1>鸟类图鉴</h1><span id="gl-count">${index().length} 种 · ${new Set(index().map(b=>b.family).filter(Boolean)).size} 科</span></div></div>
  <div class="gl-tools"><label>${icon('search',18)}<input type="search" aria-label="搜索鸟种" placeholder="中文名、英文名或学名" id="search" value="${esc(search)}"></label><button class="clue-button" data-act="clue:open" aria-label="按生境和习性筛选">按线索</button>
  <div>${Object.keys(titles).map(k=>`<button aria-pressed="${k===shelf}" data-act="gl:tab,${k}">${titles[k]}</button>`).join('')}</div></div>
  <div id="results">${results()}</div>`;
 }
 function bind(){
  const id=++batch;
  if(online&&native.fieldRead&&!cloud)BirdIndex.library().then(rows=>{
   cloud=rows;grouped=null;
   if(page==='guide'&&id===batch)$('#gl-count').textContent=index().length+' 种 · '+new Set(index().map(b=>b.family).filter(Boolean)).size+' 科';
   if(page==='guide'&&id===batch&&window.scrollY<8&&!family&&!search)$('#results').innerHTML=results();
  }).catch(()=>{});
  schedule();
 }
 // An entering #results uses a transform and can temporarily become
 // offsetParent. Accumulate layout coordinates, excluding motion offsets.
 function documentY(el){
  let y=0;
  for(let node=el;node;node=node.offsetParent)y+=node.offsetTop;
  return y;
 }
 function measure(){
  dirty=false;
  const rail=$('.gl-layout aside');
  if(!rail){layout=null;return;}
  const anchors=Array.from(document.querySelectorAll('.gl-group'),(el,i)=>({id:String(i),top:documentY(el)}));
  const buttons=Array.from(rail.querySelectorAll('button'));
  layout={rail,anchors,buttons,header:$('.gl-tools').offsetHeight,index:buttons.findIndex(el=>el.getAttribute('aria-current')==='true')};
  if(window.ResizeObserver&&!resizeObserver){
   resizeObserver=new ResizeObserver(()=>{dirty=true;schedule();});
  }
  if(resizeObserver&&rail!==resizeObserver.targetNode){
   resizeObserver.disconnect();resizeObserver.targetNode=rail;
   resizeObserver.observe(rail.previousElementSibling);resizeObserver.observe($('.gl-tools'));
  }
 }
 function mark(i){
  const {rail,buttons,index}=layout;
  if(!buttons[i])return;
  if(index!==i){
   if(buttons[index])buttons[index].setAttribute('aria-current','false');
   buttons[i].setAttribute('aria-current','true');layout.index=i;
  }else if(rail.querySelector('.rail'))return;
  Motion.segment(rail,index!==i);
  const y=FieldKit.atlasRailScroll(i,rail.scrollTop,rail.clientHeight,buttons.length);
  if(y!==rail.scrollTop)rail.scrollTop=y;
 }
 function schedule(){
  if(frame||page!=='guide')return;
  frame=requestAnimationFrame(()=>{
   frame=0;
   if(page!=='guide')return;
   if(dirty||!layout||!layout.rail.isConnected)measure();
   if(!layout||jump!==-1)return;
   const {anchors,header}=layout;
   const end=window.scrollY+innerHeight>=document.documentElement.scrollHeight-2;
   mark(end?anchors.length-1:Number(FieldKit.activeAtlasOrder(anchors,window.scrollY,header)));
  });
 }
 function stopJump(){
  if(run)cancelAnimationFrame(run);
  run=0;signal++;jump=-1;
 }
 function moveTo(i){
  stopJump();
  if(dirty||!layout)measure();
  if(!layout||!layout.anchors[i])return;
  jump=i;mark(i);
  const start=window.scrollY,top=layout.anchors[i].top-layout.header-4;
  const travel=Math.max(0,Math.min(top,document.documentElement.scrollHeight-innerHeight))-start;
  const duration=Motion.less()?0:Math.min(420,170+Math.sqrt(Math.abs(travel))*3);
  const begun=performance.now(),ticket=signal;
  function tick(){
   if(ticket!==signal||page!=='guide'||!layout||!layout.rail.isConnected){stopJump();return;}
   const t=duration?Math.min(1,(performance.now()-begun)/duration):1;
   window.scrollTo(0,start+travel*(1-(1-t)**3));
   if(t<1)run=requestAnimationFrame(tick);
   else{stopJump();schedule();}
  }
  tick();
 }
 // Keep native independent rail scrolling. A swipe or wheel gesture immediately
 // returns the list to finger control, including during long-distance jumps.
 window.addEventListener('scroll',schedule,{passive:true});
 for(const type of ['touchstart','wheel','pointerdown','keydown'])window.addEventListener(type,()=>{
  if(jump!==-1){stopJump();schedule();}
 },{capture:true,passive:true});
 window.addEventListener('resize',()=>{dirty=true;stopJump();schedule();});
 function expand(id){
  const el=Array.from(document.querySelectorAll('.gl-family')).find(k=>k.dataset.act==='gl:family,'+id);
  if(!el)return;
  const before=el.getBoundingClientRect().top;
  const prior=$('.gl-family[aria-expanded=true]');
  if(prior){
   prior.setAttribute('aria-expanded','false');
   if(prior.nextElementSibling)prior.nextElementSibling.remove();
  }
  family=family===id?'':id;pageOffset=0;
  if(family){
   el.setAttribute('aria-expanded','true');
   el.insertAdjacentHTML('afterend','<div class="gl-members">'+familyRows(id)+'</div>');
   if(!Motion.less()&&el.animate)Motion.playEffect(el.nextElementSibling,[
    {transform:'translateY(-6px)',opacity:.45},{transform:'none',opacity:1}
   ],{duration:190,easing:'ease-out'});
  }
  const target=Math.max($('.gl-tools').offsetHeight+4,Math.min(before,innerHeight*.57));
  window.scrollBy(0,el.getBoundingClientRect().top-target);
  dirty=true;schedule();
 }
 function more(){
  pageOffset+=40;
  const expanded=$('.gl-family[aria-expanded=true]');
  if(expanded&&family){
   const panel=expanded.nextElementSibling;
   panel.innerHTML=familyRows(family);dirty=true;schedule();
  }else $('#results').innerHTML=results();
 }
 function act(arg){
  const [what,id]=arg.split(',');
  if(what==='tab'){
   if(id===shelf)return;
   const y=Math.min(window.scrollY,$('.gl-cover').offsetHeight);
   shelf=id;pageOffset=0;search='';render(y);return;
  }
  if(what==='external')return ExternalFeed.enter();
  if(what==='order')return moveTo(Number(id));
  if(what==='remote')return FieldPages.bird(BirdIndex.find(id));
  if(what==='appear')return FieldPages.bird(local()[chosen],1);
  if(what==='seek'){const b=local()[chosen];Atlas.enter();return BirdFinder.open(b);}
  if(what==='family')return expand(id);
 }
 function leave(){
  stopJump();
  if(resizeObserver)resizeObserver.disconnect();
  resizeObserver=null;layout=null;dirty=true;
 }
 return {view,results,bind,act,more,leave,reset(){shelf='catalogue';family='';}};
})();
