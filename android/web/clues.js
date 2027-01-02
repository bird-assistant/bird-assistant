'use strict';
// Search the bundled table. A trait is a species summary, not a rule about
// every individual, and a filtered match is never an identification.
const Clues=(()=>{
 const facets=[['habitat','生境'],['lifestyle','活动方式'],['diet','食性'],['mass','平均体重']];
 const massBands=['小于 25 g','25 至不足 100 g','100 至不足 500 g','500 g 及以上'];
 function mass(value){
  if(!Number.isFinite(value)||value<=0)return '';
  return massBands[value<25?0:value<100?1:value<500?2:3];
 }
 let cache;
 function entries(){
  if(!cache)cache=birds.map((b,i)=>{
   const info=b[4]||{};
   return {i,term:b.slice(0,4).join(' ').toLowerCase(),picture:birdPhoto(b[1]),
    habitat:info.habitat,lifestyle:info.lifestyle,diet:info.diet,mass:mass(info.mass)};
  });
  return cache;
 }
 function open(){
  if(FieldPages.active()||overlay.firstChild||!['guide','plan'].includes(page))return;
  const f=FieldPages.push('按线索找鸟','clue-page',btn('clue:clear','重置',''));
  const plan=page==='plan';
  const local=entries(),list=local.slice();
  const weight=e=>Number(star(e.i))*4+Number(!!e.picture)*2+Number(/[一-龥]/.test(birds[e.i][0]));
  list.sort((a,b)=>weight(b)-weight(a)||a.i-b.i);
  const s=f.clues={list,plan,selected:[],limit:20};
  const menus=facets.map(([k,name])=>{
   const options=k==='mass'?massBands:[...new Set(local.map(e=>e[k]).filter(Boolean))];
   return '<label>'+name+'<select data-trait="'+k+'"><option value="">不限</option>'+
    options.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label>';
  }).join('');
  f.body.innerHTML='<div class="clue-input">'+icon('search',19)+'<input id="clue-text" aria-label="查本机图鉴" type="search" maxlength="80" placeholder="鸟名、学名或科名可不填"></div>'+
   '<div class="clue-fields">'+menus+'</div>'+
   '<div class="clue-quick">'+btn('clue:picture','有配图','','image')+btn('clue:stars','书签','','mark')+btn('clue:seen','见过','','check')+'</div>'+
   '<div class="clue-status"><b role="status"></b><small>本机图鉴</small></div>'+
   '<small class="clue-legend">AVONET 物种概况，含部分推定值。筛选只供参考，缺少相应资料的鸟种会被略过。</small>'+
   '<div class="clue-list"></div>';
  f.body.insertAdjacentHTML('afterend','<div class="clue-dock"></div>');
  f.body.querySelectorAll('select').forEach(n=>n.onchange=()=>refresh(f));
  const input=$('#clue-text');
  input.value=plan?'':search||'';
  const known=records().filter(r=>r.name&&r.name!=='待辨认');
  s.seen=new Set(known.map(r=>r.name));s.latin=new Set(known.map(r=>r.latin).filter(Boolean));
  input.oninput=e=>{if(!e.isComposing)refresh(f);};
  input.oncompositionend=()=>refresh(f);
  refresh(f);
 }
 function refresh(f,more=false){
  const s=f.clues;
  if(!more){
   const term=$('#clue-text').value.trim().toLowerCase();
   const traits=[...f.body.querySelectorAll('select')].filter(e=>e.value).map(e=>[e.dataset.trait,e.value]);
   s.filtered=s.list.filter(e=>{
    const b=birds[e.i];
    return (!term||e.term.includes(term))&&(!s.picture||e.picture)&&(!s.stars||star(e.i))&&
     (!s.seenOnly||s.latin.has(b[1])||s.seen.has(b[0]))&&traits.every(([k,value])=>e[k]===value);
   });
   s.limit=20;
  }
  for(const [key,on] of [['picture',s.picture],['stars',s.stars],['seen',s.seenOnly]]){
   f.body.querySelector('[data-act="clue:'+key+'"]').setAttribute('aria-pressed',!!on);
  }
  f.body.querySelector('.clue-status b').textContent='符合 '+s.filtered.length+' 种';
  const box=f.body.querySelector('.clue-list');
  const start=more?s.limit:0;
  if(more){s.limit+=20;box.querySelector('[data-act="clue:more"]')?.remove();}else box.innerHTML='';
  box.insertAdjacentHTML('beforeend',s.filtered.slice(start,s.limit).map(e=>{
   const i=e.i,b=birds[i],info=b[4]||{},on=s.selected.includes(i);
   const label=[e.habitat,e.lifestyle,info.mass?info.mass+' g':''].filter(Boolean).join(' · ');
   return '<div class="clue-item">'+row('clue:info,'+i,b[0],label||b[1],'leaf',e.picture)+
    '<button data-act="clue:add,'+i+'" aria-label="选择'+esc(b[0])+'" aria-pressed="'+on+'">'+icon(on?'check':'plus',19)+'</button></div>';
  }).join('')+(s.limit<s.filtered.length?btn('clue:more','更多鸟种','secondary top'):
   !s.filtered.length?'<p>没有同时匹配的鸟种，试试放宽一项条件。</p>'+btn('clue:clear','重置条件','secondary'):''));
  dock(f);
 }
 function dock(f){
  const s=f.clues,box=f.el.querySelector('.clue-dock');
  const n=s.selected.length;
  box.innerHTML='<div class="scroller">'+s.selected.map(i=>btn('clue:add,'+i,birds[i][0],'','cross')).join('')+'</div>'+
   (n?btn('clue:use',s.plan?'加入清单 · '+n:n===1?'查看鸟种':'对比 '+n+' 种','primary',s.plan?'list':n===1?'leaf':'compare'):
   '<small>'+ (s.plan?'点加号选择清单目标，最多 6 种':'点名称查看资料，点加号可选 2–3 种对比')+'</small>');
 }
 function info(f,i){
  const b=birds[i],image=Plumage.image(b);
  if(!b)return;
  const g=FieldPages.push(b[0],'clue-info',circle('clue:star,'+i,'mark','切换书签',star(i)));
  g.context=f;
  const facts={...(b[4]||{})};delete facts.image;
  g.body.innerHTML=(image?'<img alt="'+esc(b[0])+'" class="clue-picture" src="'+esc(image.src)+'">'+
    '<details><summary>'+esc(Plumage.credit(image))+'</summary><p>'+esc(image.sourceUrl+' · '+image.licenseUrl)+'</p></details>':'')+
   '<h2>'+esc(b[0])+'</h2><p>'+esc(b[1]+' · '+b[2])+'</p>'+guideFields(facts)+
   (Plumage.clue(b)?'<p class="clue-callout">这张图里 · '+esc(Plumage.clue(b)[1])+'</p>':'')+
   btn('clue:choose,'+i,f.clues.selected.includes(i)?'移出所选':f.clues.plan?'选入目标':'选入对比','primary top','check');
 }
 function act(arg){
  const [key,v]=arg.split(','),i=Number(v);
  if(key==='open')return open();
  const f=FieldPages.current(),s=f?.clues;
  if(key==='star'&&f?.context&&birds[i]){
   if(BirdIndex.toggle(BirdIndex.all()[i])){
    f.el.querySelector('.field-title [data-act^="clue:star"]').outerHTML=circle('clue:star,'+i,'mark','切换书签',star(i));
    toast(star(i)?'已加书签':'已取消书签');
    if(f.context.clues.stars)refresh(f.context);
   }
   return;
  }
  if(key==='choose'&&f?.context&&birds[i]){FieldPages.pop();return act('add,'+i);}
  if(!s)return;
  if(key==='info'&&birds[i])return info(f,i);
  if(key==='more')return refresh(f,true);
  if(key==='clear'){
   for(const el of f.body.querySelectorAll('select,input'))el.value='';
   s.picture=s.stars=s.seenOnly=false;f.body.scrollTop=0;return refresh(f);
  }
  if(['picture','stars','seen'].includes(key)){
   const field=key==='seen'?'seenOnly':key;
   s[field]=!s[field];return refresh(f);
  }
  if(key==='add'&&birds[i]){
   const on=s.selected.includes(i),max=s.plan?6:3;
   if(!on&&s.selected.length>=max)return toast('最多选 '+max+' 种，点下方鸟名可以移出');
   s.selected=on?s.selected.filter(v=>v!==i):[...s.selected,i];
   const el=f.body.querySelector('[data-act="clue:add,'+i+'"]');
   if(el){el.setAttribute('aria-pressed',!on);el.innerHTML=icon(on?'plus':'check',19);}
   dock(f);Outing.hit();return;
  }
  if(key!=='use'||!s.selected.length)return;
  if(s.plan&&page==='plan'){
   const names=[...new Set([...planTargets(),...s.selected.map(i=>birds[i][0])])].join('、');
   if(names.length>80)return toast('目标超出 80 字，请减少鸟种');
   FieldPages.pop(true,true);
   $('#goal').value=names;targets();toast('已加入出行清单，记得保存');return;
  }
  if(s.selected.length===1)return info(f,s.selected[0]);
  FieldPages.pop(true,true);Library.comparePicked(s.selected);
 }
 return {act};
})();
