'use strict';
// Catalogue positions are local model indices. Public queries always use the
// stable AviList identifier, including when the local model cannot predict it.
const BirdIndex=(()=>{
 let local=null,byId=new Map(),names=new Map(),recorded=null,requested=null;
 const remote=id=>typeof id==='string'&&/^[a-zA-Z0-9_][\w.-]{0,79}$/.test(id)&&!id.startsWith('local-');
 function all(){
  if(!local){
   local=birds.map(([name,scientific,english,family,info],i)=>{
    const v={id:info.id||'local-'+i,name,scientific,english,family,order:info.order||'',i};
    byId.set(v.id,v);names.set(scientific.toLowerCase(),v);
    if(!names.has(name))names.set(name,v);
    return v;
   });
  }
  return local;
 }
 function add(entries){
  all();
  return entries.filter(b=>remote(b.id)).map(b=>{
   const localMatch=byId.get(b.id)||names.get((b.scientific||'').toLowerCase());
   const next={...localMatch,...b,i:localMatch&&localMatch.i};
   next.name=b.name||next.english||next.scientific||'待鉴定';
   byId.set(b.id,next);if(!names.has(next.name))names.set(next.name,next);
   return next;
  });
 }
 function find(name){all();return byId.get(name)||names.get(name)||names.get(String(name).toLowerCase());}
 function forRow(v){
  const id=v.r.speciesId||v.r.species;
  if(id&&remote(id))return find(id)||{name:v.name,id};
  return find(v.name);
 }
 function match(q,max=32){
  const term=q.trim().toLowerCase();
  all();
  const first=[],rest=[];
  for(const b of byId.values()){
   const text=[b.name,b.english,b.scientific].filter(Boolean).join(' ').toLowerCase();
   if(!text.includes(term))continue;
   if(b.name===term||text.startsWith(term))first.push(b);else rest.push(b);
  }
  return first.concat(rest).slice(0,max);
 }
 function library(force){
  if(!force&&recorded)return Promise.resolve(recorded);
  if(!requested){
   requested=Atlas.read('catalogue',{}).then(r=>{
    if(!Array.isArray(r.items))throw Error();
    recorded=add(r.items);return recorded;
   }).finally(()=>{requested=null;});
  }
  return requested;
 }
 function visit(id){
  if(id&&(data.lastSpecies||[])[0]!==id)patch({lastSpecies:[id,...(data.lastSpecies||[]).filter(x=>x!==id)].slice(0,50)});
 }
 function saved(b){
  return Number.isInteger(b.i)?star(b.i):(data.taxonStars||[]).includes(b.id);
 }
 function toggle(b){
  const k=Number.isInteger(b.i)?'stars':'taxonStars',id=k==='stars'?b.i:b.id;
  const values=data[k]||[];
  return patch({[k]:saved(b)?values.filter(x=>x!==id):[id,...values]});
 }
 return {all,remote,match,find,forRow,visit,add,library,saved,toggle};
})();

const FieldPages=(()=>{
 const pages=[];
 const canRead=()=>!!(online&&native.fieldRead);
 const status=t=>'<p class="field-status" role="status">'+esc(t)+'</p>';
 const current=()=>pages[pages.length-1];
 const active=()=>!!pages.length;
 const guard=(f,owner)=>()=>pages.includes(f)&&(!owner||owner.isConnected);
 let opener=null;
 function motion(node,dir){
  if(node.animate&&!Motion.less())node.animate([{opacity:.42,transform:'translate3d('+(dir*17)+'px,0,0)'},{opacity:1,transform:'none'}],{duration:198,easing:'cubic-bezier(.19,.76,.3,1)'});
 }
 function push(title,cls='',extra=''){
  const prior=current();
  if(!prior){
   opener=document.activeElement;document.body.classList.add('reading-field');
   for(const el of [root,nav]){el.setAttribute('aria-hidden','true');el.setAttribute('inert','');}
  }else {prior.focus=document.activeElement;prior.el.hidden=true;}
  const el=document.createElement('section');
  el.className='field-screen '+cls;
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label',title);
  el.innerHTML='<div class="field-pane"><div class="field-title">'+circle('fp:back','back','返回上一层')+'<b>'+esc(title)+'</b>'+
    (extra||circle('fp:exit','cross','关闭详情'))+'</div><div tabindex="-1" class="field-scroll"></div></div>';
  document.body.insertBefore(el,overlay);
  const f={el,body:el.querySelector('.field-scroll'),title,links:[],tab:0};
  pages.push(f);motion(el.firstChild,1);
  f.body.focus({preventScroll:true});return f;
 }
 function pop(all=false,immediate=false){
  if(!active())return false;
  do{
   const f=pages.pop();if(f.leave)f.leave();
   f.el.remove();
  }while(all&&active());
  const f=current();
  if(f){
   f.el.hidden=false;motion(f.el.firstChild,-1);
   (f.focus&&f.focus.isConnected?f.focus:f.body).focus({preventScroll:true});
   if(f.resume)f.resume();
  }else{
   document.body.classList.remove('reading-field');
   for(const el of [root,nav]){el.removeAttribute('aria-hidden');el.removeAttribute('inert');}
   if(!immediate&&opener&&opener.isConnected)opener.focus({preventScroll:true});
   opener=null;
  }
  return true;
 }
 function back(){
  const f=current();
  if(f&&f.back&&f.back())return true;
  return pop();
 }
 function copy(s){
  if(typeof s!=='string'||!/^https?:\/\/[^\s]{1,1900}$/.test(s))return toast('暂无有效来源链接');
  if(native.copyText){native.copyText(s);toast('已复制来源链接');}
  else sheet('来源链接','长按复制', '<textarea readonly>'+esc(s)+'</textarea>');
 }
 function link(f,url,title='复制来源'){
  if(typeof url!=='string'||!/^https?:\/\/[^\s]{1,1900}$/.test(url))return '';
  return btn('fp:link,'+(f.links.push(url)-1),title,'source-link','copy');
 }
 function presentPost(id){
  if(!/^post_[0-9a-f]{32}$/.test(id)||!online)return toast('讨论暂时不可用');
  pop(true);requestID++;pending=failed=false;netPage=id;fetchPublic(id);go('post');
 }
 function location(f){
  const v=f.v;
  pop(true);
  if(page==='map'&&!(typeof BirdFinder!=='undefined'&&BirdFinder.active())&&!f.independent)Atlas.locateRow(v);
  else Atlas.browse(v.p,null,v.cloud?'cloud':v.mine?'mine':'all');
 }
 function observed(r){
  if(r.mine||r.cloud)return '私人观察';
  return r.r.precisionLabel||'公开位置';
 }
 function record(v,photo,independent=false,complete=false){
  if(!v)return;
  const f=push('观察详情','inspector');Object.assign(f,{v,photo,independent});
  f.body.innerHTML='<div class="sighting-body"></div><div class="record-state"></div>';
  const body=f.body.firstElementChild,notice=f.body.lastElementChild;
  function paint(){
   const r=f.v.r,who=r.publicName||r.source||(v.mine||v.cloud?'我':'鸟友');
   const b=BirdIndex.forRow(f.v),title=r.title||v.name;
   const url=f.photo,media=typeof url==='string'&&url;
   let card='';
   if(media){
    const photoInfo=PhotoCards.caption(r);
    card=PhotoCards.card({kind:'photo',image:r.image},0,r,photoInfo,1);
   }
   const marked=Atlas.marks().includes(v.key);
   body.innerHTML='<div class="field-owner"><span class="wing">'+icon('leaf',23)+'</span><div><b>'+esc(who)+'</b><small>'+esc([v.date||'日期未注明',v.cloud?'账号私密观察':v.mine?'本机观察':r.source||'公开观察'].join(' · '))+'</small></div>'+
    (v.cloud?'':circle('fp:mark','mark',marked?'取消收藏':'收藏这条鸟讯',marked))+'</div>'+
    (media?card+'<div class="photo-fallback" hidden>'+status('照片暂时未能加载')+btn('fp:retryPic','重试照片','secondary')+'</div>':'')+
    (r.sourcePhoto?'<small class="photo-licence">'+esc([r.sourcePhoto.credit,r.sourcePhoto.license].filter(Boolean).join(' · '))+link(f,r.sourcePhoto.sourceUrl,'照片来源')+'</small>':'')+
    '<div class="field-words"><h2>'+esc(title)+'</h2>'+(r.body||r.note?'<div class="wrap">'+esc(photoCaption(r))+'</div>':'')+'</div>'+
    '<div class="field-info">'+[['鸟种',v.name],['观察日期',v.date],['出现地点',v.place],['位置说明',observed(v)]].filter(([,v])=>v).map(([l,x])=>'<div><small>'+l+'</small><b>'+esc(x)+'</b></div>').join('')+'</div>'+
    '<div class="field-pair">'+btn('fp:locate','在地图中定位','secondary','pin')+(b?btn('fp:guide','查看鸟种','primary','leaf'):'')+'</div>'+
    '<div class="field-rowbox">'+(r.related&&r.related.channel==='post'?row('fp:related','查看关联讨论',r.related.title||'','chat'):'')+
    (v.mine?row('fp:local','打开完整观察记录','查看笔记、照片及编辑操作','journal'):'')+
    row('fp:advisor','出行顾问','带入这一地点和鸟种','calendar')+
    row('fp:plan','加入出行清单',v.place||'使用观察地点','list')+'</div>'+
    '<section class="field-source"><small>'+esc([r.source,r.attribution,r.licence].filter(Boolean).join(' · '))+'</small>'+
     link(f,r.sourceUrl,'原始记录')+link(f,r.licenceUrl,'使用许可')+'</section>';
   const img=body.querySelector('.front-photo img');
   if(img){
    const plate=img.closest('.plate');
    img.onload=()=>{const label=plate.querySelector('.image-size');if(label)label.textContent=img.naturalWidth+' × '+img.naturalHeight+' px';};
    img.onerror=()=>{plate.hidden=true;body.querySelector('.photo-fallback').hidden=false;};
    img.src=media;
   }
  }
  function photoCaption(r){return PhotoCards.caption(r).body||r.note||'';}
  f.paint=paint;paint();
  f.load=async()=>{
   if(v.mine||!(v.cloud&&SocialUI.own()||canRead()&&/^(map_[a-f0-9]{32}|gbif_[0-9]{1,20})$/.test(v.key)))return;
   const token=f.job=(f.job||0)+1;
   notice.innerHTML=status('正在核对完整记录…');
   try{
    const r=await (v.cloud?SocialUI.call('ownSighting',{id:v.key}):Atlas.read('sighting',{id:v.key}));
    if(!pages.includes(f)||token!==f.job)return;
    if(r.id!==v.key||!(v.cloud?r.visibility==='private':r.status==='approved'&&r.channel==='map'&&r.visibility==='public'))throw Error();
    f.v={...v,r:{...v.r,...r}};
    f.photo=Atlas.photo(f.v)||photo;
    const old=body.querySelector('.plate'),wasFlipped=old&&old.querySelector('.flip-target').getAttribute('aria-pressed')==='true';
    const pos=f.body.scrollTop;
    paint();
    if(wasFlipped&&body.querySelector('.plate'))body.querySelector('.plate').replaceWith(old);
    f.body.scrollTop=pos;notice.innerHTML='';
   }catch{
    if(pages.includes(f)&&token===f.job)notice.innerHTML=status('完整记录暂不可用，以上为列表提供的信息。')+btn('fp:retry','重新加载','secondary');
   }
  };
  if(!complete)f.load();
 }
 function identity(b,g){
  const info=Number.isInteger(b.i)?birds[b.i][4]:null;
  const fields=Array.isArray(g.fields)?g.fields.filter(x=>x&&x.label&&x.value!=null):[];
  return (g.mark?'<div class="guide-mark"><small>识别要点</small>'+esc(g.mark)+'</div>':'')+
   (fields.length?'<div class="guide-facts">'+fields.map(x=>'<div><small>'+esc(x.label)+'</small><b>'+esc(x.value)+'</b></div>').join('')+'</div><small class="guide-source">'+esc([g.source,g.inferred?'含推定性状':''].filter(Boolean).join(' · '))+'</small>':
      guideFields(info)||status('暂缺性状与测量资料'));
 }
 function images(f){
  const b=f.b,g=b.guide||{},src=birdPhoto(b.scientific);
  const pics=(g.photos||[]).filter(p=>p&&(!p.id||BirdIndex.remote(p.id))).map(p=>({
   ...p,url:'api/api/v1/species/'+b.id+(p.id?'/photos/'+p.id:'/photo')
  }));
  if(!pics.length&&src)pics.push({...(birds[b.i]&&birds[b.i][4].image),url:src});
  if(!pics.length)return '';
  return '<div class="guide-film" aria-label="参考照片">'+pics.map((p,i)=>
   '<div><button class="reply-pic" data-act="pc:zoom" aria-label="放大第 '+(i+1)+' 张参考照片"><img alt="'+esc(b.name)+'" src="'+esc(p.url)+'" loading="lazy"></button>'+
   (pics.length>1?'<button class="field-next" data-act="fp:pic,'+((i+1)%pics.length)+'" aria-label="下一张参考照片，当前第 '+(i+1)+' 张">'+(i+1)+' / '+pics.length+icon('right',14)+'</button>':'')+
   '<small>'+esc([p.credit,p.license].filter(Boolean).join(' · '))+link(f,p.sourceUrl,'照片来源')+link(f,p.licenseUrl,'许可')+'</small></div>').join('')+'</div>';
 }
 function bird(b,initial=0){
  if(!b)return toast('这条记录尚未确定鸟种');
  const f=push('鸟种资料','inspector');
  f.b=b;f.places=[];f.related=[];f.links=[];f.offset=0;
  BirdIndex.visit(b.id);
  f.body.innerHTML='<section class="species-heading"></section><div class="field-segments"></div><section class="species-tab"></section><div class="species-status"></div>';
  const heading=f.body.firstChild,tabs=f.body.children[1],info=f.body.children[2],notice=f.body.lastChild;
  function paint(){
   const b=f.b;
   heading.innerHTML=images(f)+'<div class="field-owner"><div><h2>'+esc(b.name)+'</h2><i>'+esc(b.scientific)+'</i><small>'+esc([b.english,FieldKit.familyName(b.family)].filter(Boolean).join(' · '))+'</small></div>'+circle('fp:star','mark',BirdIndex.saved(b)?'取消收藏':'收藏鸟种',BirdIndex.saved(b))+'</div>';
   heading.querySelectorAll('img').forEach(img=>img.onerror=()=>{
    const host=img.closest('.reply-pic');
    host.dataset.act='fp:retryPic';host.setAttribute('aria-label','重新加载参考照片');
    host.innerHTML=icon('refresh',21)+' 照片未加载，点此重试';
   });
  }
  function switchTab(t){
   f.tab=t;
   const g=f.b.guide||{};
   tabs.innerHTML=['认识它','出现地点','相关记录'].map((v,i)=>'<button aria-pressed="'+(i===t)+'" data-act="fp:tab,'+i+'">'+v+'</button>').join('');
   if(t===0)info.innerHTML=(Number.isInteger(f.b.i)?row('fp:full','完整鸟种资料','对比、观察历史与记录','journal'):'')+
    identity(f.b,g)+link(f,g.markUrl,'识别资料')+link(f,g.sourceUrl,'性状来源')+
    '<div class="field-pair">'+btn('fp:where','地图鸟讯','secondary','pin')+btn('fp:find','去找鸟','primary','search')+'</div>';
   else if(t===1){
    info.innerHTML='<div class="place-list"></div>';
    if(!f.places.length&&!f.placesLoaded)loadPlaces();else places();
   }else{
    f.related=(Array.isArray(f.b.records)?f.b.records:[]).filter(v=>v&&v.status==='approved'&&v.visibility==='public'&&['map','post'].includes(v.channel));
    info.innerHTML=f.related.map((v,i)=>row('fp:publication,'+i,v.title||v.speciesName,[v.date,v.placeName,v.source].filter(Boolean).join(' · '),v.channel==='map'?'pin':'chat')).join('')||status(f.busy?'正在读取相关记录…':'暂无关联的公开鸟讯和讨论');
   }
   motion(info,1);
  }
  function places(){
   if(f.tab!==1)return;
   info.innerHTML=btn('fp:where','在地图查看这个鸟种','secondary','pin')+
    (f.places.length?'<div class="field-rowbox">'+f.places.map((v,i)=>row('fp:place,'+i,v.placeName||'公开观测区域',[v.latest,(v.records||v.count||1)+' 条'].filter(Boolean).join(' · '),'pin')).join('')+'</div>':status('尚无可显示的公开位置'))+
    (f.more?btn('fp:more','加载更多地点','secondary top'):'');
  }
  async function loadPlaces(){
   if(f.loading)return;
   if(!canRead()||!BirdIndex.remote(b.id)){
    const local=records().filter(r=>r.name===b.name&&r.point);
    f.places=local.map(r=>({placeName:r.place||'我的观察',p:r.point,latest:r.date}));
    places();info.insertAdjacentHTML('beforeend',status('离线时仅显示本机观察位置。'));return;
   }
   f.loading=true;
   if(!f.places.length)info.innerHTML=status('正在读取公开观测区域…');
   try{
    const result=await Atlas.read('occurrences',{id:b.id,offset:f.offset});
    if(!pages.includes(f))return;
    f.places.push(...result.items);f.offset+=result.items.length;f.placesLoaded=true;
    f.more=result.items.length>0&&f.offset<result.placeCount;places();
   }catch{
    if(f.tab===1)info.innerHTML=status('地点未能加载，已保留之前的结果。')+btn('fp:more','重新加载','secondary');
   }finally{f.loading=false;}
  }
  f.load=async()=>{
   if(!canRead()||!BirdIndex.remote(b.id)){
    if(!online&&native.fieldRead&&BirdIndex.remote(b.id))notice.innerHTML=btn('fp:connect','联网查看公开图鉴与鸟讯','secondary top','refresh');
    return;
   }
   f.busy=true;notice.innerHTML=status('正在加载参考资料…');
   try{
    const card=await Atlas.read('bird',{id:b.id});
    if(!pages.includes(f))return;
    if(card.id!==b.id)throw Error();
    f.b=BirdIndex.add([{...b,...card}])[0];f.busy=false;paint();
    if(f.tab!==1)switchTab(f.tab);
    notice.innerHTML='';
   }catch{if(pages.includes(f))notice.innerHTML=status('在线资料未能加载')+btn('fp:retry','重试','secondary');}
   finally{f.busy=false;}
  };
  f.switchTab=switchTab;f.morePlaces=loadPlaces;f.paint=paint;
  paint();switchTab(initial);f.load();
 }
 function act(arg){
  const [cmd,value]=arg.split(','),i=+value,f=current();if(!f)return;
  const v=f.v,b=f.b;
  switch(cmd){
   case 'back':return back();
   case 'exit':return pop(true);
   case 'connect':return sheet('读取公开鸟种资料','羽迹服务将收到鸟种编号，返回图鉴、公开出现区域和相关记录。不会上传本机观察。',btn('fp:online','联网读取'));
   case 'online':{
    if(!b)return;closeSheet();native.permission(true);online=true;
    f.places=[];f.offset=0;f.placesLoaded=false;
    if(f.tab===1)f.morePlaces();
    return f.load();
   }
   case 'retry':return f.load();
   case 'retryPic':return f.paint();
   case 'mark':if(Atlas.mark(v))f.paint();return;
   case 'locate':return location(f);
   case 'guide':return bird(BirdIndex.forRow(v));
   case 'local':pop(true);return window.act('open:'+v.r.id);
   case 'related':return presentPost(v.r.related.id);
   case 'link':return copy(f.links[i]);
   case 'plan':pop(true);return Atlas.mapPlan(v);
   case 'advisor':return Advisor.open({point:v.p,where:v.place,goal:v.name});
   case 'pic':{
    const film=f.el.querySelector('.guide-film');
    if(film)film.scrollTo({left:film.clientWidth*i,behavior:Motion.less()?'auto':'smooth'});
    return;
   }
   case 'star':{
    if(BirdIndex.toggle(b)){
     const icon=f.el.querySelector('[data-act="fp:star"]');
     icon.outerHTML=circle('fp:star','mark',BirdIndex.saved(b)?'取消收藏':'收藏鸟种',BirdIndex.saved(b));
     f.el.querySelector('[data-act="fp:star"]').focus({preventScroll:true});
    }
    return;
   }
   case 'tab':return f.switchTab(i);
   case 'more':return f.morePlaces();
   case 'place':{
    const d=f.places[i],p=d.p||coord(d.displayLocation);
    if(!p)return toast('该地点没有可用坐标');
    pop(true);return Atlas.browse(p,b,d.p?'mine':'all');
   }
   case 'where':pop(true);return Atlas.browse(null,b);
   case 'find':pop(true);if(page!=='map')Atlas.enter();return BirdFinder.open(b);
   case 'full':pop(true);chosen=b.i;return go('bird');
   case 'publication':{
    const r=f.related[i];if(r.channel==='post')return presentPost(r.id);
    const a=Atlas.asRow(r);
    if(!a)return toast('该公开记录未提供位置');
    return record(a,Atlas.photo(a),true);
   }
  }
 }
 function coord(p){return FieldKit.finderPoint(p)?Atlas.inverse([p.latitude,p.longitude]):null;}
 document.addEventListener('keydown',e=>{
  const f=current();
  if(!f||overlay.firstChild)return;
  if(e.key==='Escape'){e.preventDefault();back();}
  if(e.key!=='Tab')return;
  const enabled=[...f.el.querySelectorAll('input,textarea,select,button,summary,[tabindex="0"]')].filter(x=>!x.disabled&&x.offsetWidth);
  if(!enabled.length)return;
  const first=enabled[0],last=enabled[enabled.length-1],focus=document.activeElement;
  if(e.shiftKey&&focus===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&focus===last){e.preventDefault();first.focus();}
 });
 return {push,back,pop,active,current,record,bird,act,link,status,motion,coord,presentPost,copy};
})();
