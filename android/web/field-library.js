'use strict';
// Preserve the mini-program taxonomy, including the order of bookmarks and visits.
// The rail follows the visible section. A family change anchors the tapped row.
const GuideLibrary=(()=>{
 let shelf='catalogue',family='',cloud=null,grouped=null,frame=0,batch=0;
 const titles={catalogue:'分类名录',saved:'我的书签',recent:'最近看过'};
 const local=()=>BirdIndex.all();
 const other={Sphenisciformes:'企鹅目',Procellariiformes:'鹱形目',Struthioniformes:'鸵鸟目',Otidiformes:'鸨形目',Opisthocomiformes:'麝雉目',Cathartiformes:'美洲鹫目',Phaethontiformes:'鹲形目',Nyctibiiformes:'林鸱目'};
 let offline;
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
  const sections=v.groups.map((g,i)=>`<section class="gl-group">
    <header><b>${esc(v.flat?(search?'搜索结果':titles[shelf]):g.label)}</b><small>${g.count} 种</small></header>
    <div>${g.families.map((k,j)=>`<article>${v.flat?'':`<button class="gl-family" data-act="gl:family,${esc(k.id)}" aria-expanded="${k.open}">
      <span><b>${esc(k.label)}</b><small>${esc(k.sample)}</small></span><small>${k.genera} 属 · ${k.count} 种</small>${icon('right',16)}</button>`}
     ${k.rows.map(rowFor).join('')}${k.more?btn('moreBirds','继续查看鸟种','secondary'):''}</article>`).join('')}</div></section>`).join('');
  const rail=v.flat?'':`<aside data-track="orders" aria-label="跳转到目">${v.index.map((k,i)=>`<button data-act="gl:order,${i}" aria-current="${i===0}">${esc(other[k.id]||k.label)}</button>`).join('')}</aside>`;
  schedule();
  return (!v.flat?`<div class="gl-explore">${btn('gl:external','外部鸟讯','','pin')+btn('lib:sparrows','树麻雀和家麻雀怎么分？','','compare')}</div>`:'')+
    (v.matches?`<div class="gl-layout"><div>${sections}</div>${rail}</div>`:
     FieldPages.status(search?'没有匹配的鸟种，试试英文名或学名。':shelf==='saved'?'打开鸟种详情，轻点书签即可收藏。':'看过的鸟种会出现在这里。')+(search?btn('clearSearch','清空搜索','secondary top'):''))+
    '<p class="gl-credit">分类来源 · AviList v2026 · CC BY 4.0</p>';
 }
 function view(){
  const pic=birdPhoto('Alcedo atthis')||birdPhoto('Aix galericulata');
  return `<div class="gl-cover"><img alt="" src="${esc(pic)}">${circle('back','back','返回')}<div><h1>鸟类图鉴</h1><span id="gl-count">${index().length} 种 · ${new Set(index().map(b=>b.family).filter(Boolean)).size} 科</span></div></div>
  <div class="gl-tools"><label>${icon('search',18)}<input type="search" aria-label="搜索鸟种" placeholder="中文名、英文名、学名或科目" id="search" value="${esc(search)}"></label>
  <div>${Object.keys(titles).map(k=>`<button aria-pressed="${k===shelf}" data-act="gl:tab,${k}">${titles[k]}</button>`).join('')}</div></div>
  <div id="results">${results()}</div>`;
 }
 function bind(){
  const id=++batch;
  if(online&&native.fieldRead&&!cloud)BirdIndex.library().then(rows=>{
   cloud=rows;
   if(page==='guide'&&id===batch&&window.scrollY<8&&!family&&!search)$('#results').innerHTML=results();
  }).catch(()=>{});
  schedule();
 }
 function schedule(){
  if(frame||page!=='guide')return;
  frame=requestAnimationFrame(()=>{
   frame=0;
   const rail=$('.gl-layout aside');if(!rail)return;
   const top=$('.gl-tools').getBoundingClientRect().bottom+9;
   let n=0;
   for(const g of document.querySelectorAll('.gl-group')){
    if(g.getBoundingClientRect().top>top)break;
    n++;
   }
   const choices=rail.querySelectorAll('button'),isEnd=window.scrollY+innerHeight>=document.documentElement.scrollHeight-2;
   const current=choices[isEnd?choices.length-1:Math.max(0,n-1)];
   if(!current)return;
   const changed=current.getAttribute('aria-current')!=='true';
   if(changed){
    rail.querySelector('[aria-current=true]').setAttribute('aria-current','false');
    current.setAttribute('aria-current','true');
   }
   if(!changed&&rail.querySelector('.rail'))return;
   Motion.segment(rail,!!rail.querySelector('.rail'));
   const r=rail.getBoundingClientRect(),v=current.getBoundingClientRect();
   if(v.top<r.top||v.bottom>r.bottom)rail.scrollTop+=v.top-r.top-72;
  });
 }
 window.addEventListener('scroll',schedule,{passive:true});
 function act(arg){
  const [what,id]=arg.split(',');
  if(what==='tab'){
   if(id===shelf)return;
   const y=Math.min(window.scrollY,$('.gl-cover').offsetHeight);
   shelf=id;pageOffset=0;search='';render(y);return;
  }
  if(what==='external')return ExternalFeed.enter();
  if(what==='order'){
   const g=document.querySelectorAll('.gl-group')[Number(id)];
   if(g)window.scrollTo({top:g.offsetTop-$('.gl-tools').offsetHeight-4,behavior:!Motion.less()?'smooth':'auto'});
   return;
  }
  if(what==='remote')return FieldPages.bird(BirdIndex.find(id));
  if(what==='appear')return FieldPages.bird(local()[chosen],1);
  if(what==='seek'){const b=local()[chosen];Atlas.enter();return BirdFinder.open(b);}
  if(what==='family'){
   const el=()=>Array.from(document.querySelectorAll('.gl-family')).find(k=>k.dataset.act==='gl:'+arg);
   const before=el().getBoundingClientRect().top,offset=$('.gl-layout aside').scrollTop;
   family=family===id?'':id;pageOffset=0;$('#results').innerHTML=results();
   const selected=el();$('.gl-layout aside').scrollTop=offset;
   if(selected){
    window.scrollBy(0,selected.getBoundingClientRect().top-Math.min(before,innerHeight*.56));
    if(family&&selected.parentNode.animate&&!Motion.less())Motion.playEffect(selected.parentNode,[{opacity:.5},{opacity:1}],{duration:180});
   }
  }
 }
 return {view,results,bind,act,reset(){shelf='catalogue';family='';}};
})();
