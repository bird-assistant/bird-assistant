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
 // Share public species metadata across calendar, map, library and comparison.
 // Location queries and account activity never enter this cache.
 const cards=new Map(),loads=new Map();
 function forgetGuides(){cards.clear();loads.clear();}
 function cached(id){
  const entry=cards.get(id);
  if(!entry||!canRead())return;
  if(entry.until<=Date.now()){cards.delete(id);return;}
  cards.delete(id);cards.set(id,entry);
  return entry.value;
 }
 function readGuide(id){
  if(loads.has(id))return loads.get(id);
  const task=Atlas.read('bird',{id}).then(card=>{
   if(!canRead()||loads.get(id)!==task||card.id!==id)throw Error();
   // Keep only the names in the persistent taxonomy index.
   const {guide,...meta}=card;
   const value={...BirdIndex.add([meta])[0],guide};
   if(guide){
    cards.set(id,{value,until:Date.now()+300000});
    if(cards.size>8)cards.delete(cards.keys().next().value);
   }
   return value;
  }).finally(()=>{if(loads.get(id)===task)loads.delete(id);});
  loads.set(id,task);
  return task;
 }
 const status=t=>'<p class="field-status" role="status">'+esc(t)+'</p>';
 const current=()=>pages[pages.length-1];
 const active=()=>!!pages.length;
 const guard=(f,owner)=>()=>pages.includes(f)&&(!owner||owner.isConnected);
 let opener=null;
 function motion(node,dir){
  if(node.travel)node.travel.cancel();
  if(!node.animate||Motion.less())return;
  const pane=node.classList.contains('field-pane');
  const from=pane&&!node.parentElement.classList.contains('species-page')?'translateY('+(dir*42)+'px)':'translateX('+(dir*24)+'px)';
  node.travel=Motion.playEffect(node,[{opacity:pane ? .66 : .47,transform:from},{opacity:1,transform:'none'}],
   {duration:pane?285:238,easing:'cubic-bezier(.16,.78,.24,1)'});
 }
 let departing;
 function removeDeparture(){
  if(departing)departing.remove();
  departing=null;
 }
 function depart(f){
  // Only a read-only inspector can coast out. Forms, media, maps and
  // route changes always release their native state immediately.
  const el=f.el,pane=el.firstChild;
  if(Motion.less()||!pane.animate||!el.matches('.inspector')||el.querySelector('canvas,input,textarea,video,audio'))return el.remove();
  removeDeparture();
  el.classList.remove('field-screen');
  el.classList.add('field-departing');
  el.removeAttribute('role');el.removeAttribute('aria-modal');
  el.setAttribute('inert','');el.setAttribute('aria-hidden','true');
  el.querySelectorAll('[id],[data-act],button,[tabindex]').forEach(n=>{
   n.removeAttribute('id');n.removeAttribute('data-act');n.tabIndex=-1;
  });
  if(pane.travel)pane.travel.cancel();
  departing=el;
  const done=()=>{if(departing===el)removeDeparture();};
  const exit=el.animate([{opacity:1},{opacity:0}],{duration:170,easing:'ease-in',fill:'forwards'});
  pane.animate([{transform:'translateY(0)'},{transform:'translateY(58px)'}],{duration:182,easing:'ease-in'});
  exit.onfinish=exit.oncancel=done;setTimeout(done,270);
 }
 function push(title,cls='',extra=''){
  removeDeparture();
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
   if(immediate||all||active())f.el.remove();else depart(f);
  }while(all&&active());
  const f=current();
  if(f){
   f.el.hidden=false;motion(f.el.firstChild,-1);PhotoLayout.mount();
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
  return btn((f.inline?'fp:albumCredit,':'fp:link,')+(f.links.push(url)-1),title,'source-link','copy');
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
 // Browse a snapshot of the rows the user opened. A late map response must
 // never reorder the inspector or resurrect the previous record's details.
 function sequence(rows,v){
  const index=rows.findIndex(r=>r.key===v.key);
  if(index<0||rows.length<2)return null;
  return {rows:rows.slice(),index};
 }
 function pager(f,seq){
  const node=f.el.querySelector('.field-title b');
  const last=seq.rows.length-1;
  node.className='record-pager';
  node.innerHTML='<button aria-label="上一条鸟讯" data-act="fp:step,-1"'+(!seq.index?' disabled':'')+'>'+icon('back',17)+'</button>'+
   '<span aria-live="polite">观察详情<small>'+(seq.index+1)+' / '+seq.rows.length+'</small></span>'+
   '<button aria-label="下一条鸟讯" data-act="fp:step,1"'+(seq.index===last?' disabled':'')+'>'+icon('right',17)+'</button>';
  f.step=dir=>{
   const index=seq.index+dir,next=seq.rows[index];
   if(!next||current()!==f||overlay.firstChild||next.cloud&&!SocialUI.own())return;
   const keyboard=f.el.querySelector('.record-pager').contains(document.activeElement);
   // Replace only the inspector. Keep the map, list, focus origin and stack.
   const old=f.el;
   pages.pop();
   const nextPage={el:old,body:f.body,title:f.title,links:[],tab:0};
   pages.push(nextPage);
   record(next,Atlas.photo(next),f.independent,false,{...seq,index},nextPage);
   nextPage.body.scrollTop=0;
   motion(nextPage.body,dir);
   const key=nextPage.el.querySelector('[data-act="fp:step,'+dir+'"]');
   (keyboard&&!key.disabled?key:nextPage.body).focus({preventScroll:true});
  };
  if(f.body._pager)return;
  f.body._pager=true;
  let start=null;
  f.body.addEventListener('touchstart',e=>{
   start=e.touches.length===1&&!e.target.closest('button,input,a,textarea,video,audio,.plate,select')?e.touches[0]:null;
  },{passive:true});
  f.body.addEventListener('touchmove',e=>{
   if(start&&(e.touches.length!==1||Math.abs(e.touches[0].clientY-start.clientY)>36))start=null;
  },{passive:true});
  f.body.addEventListener('touchcancel',()=>{start=null;});
  f.body.addEventListener('touchend',e=>{
   const g=current(),a=start;start=null;
   if(!a||!g||g.body!==e.currentTarget||!g.step||!e.changedTouches.length||String(window.getSelection()))return;
   const b=e.changedTouches[0],dx=b.clientX-a.clientX;
   if(Math.abs(dx)<54||Math.abs(dx)<2*Math.abs(b.clientY-a.clientY))return;
   if(e.cancelable)e.preventDefault();
   g.step(dx<0?1:-1);
  },{passive:false});
 }
 function record(v,photo,independent=false,complete=false,seq=null,reuse=null){
  if(!v)return;
  const f=reuse||push('观察详情','inspector');Object.assign(f,{v,photo,independent});
  if(seq)pager(f,seq);
  f.body.innerHTML='<div class="sighting-body"></div><div class="record-state"></div>';
  const body=f.body.firstElementChild,notice=f.body.lastElementChild;
  function paint(){
   f.links=[];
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
    '<div class="field-rowbox field-lines">'+(r.related&&r.related.channel==='post'?row('fp:related','查看关联讨论',r.related.title||'','chat'):'')+
    (v.mine?row('fp:local','打开完整观察记录','查看笔记、照片及编辑操作','journal'):'')+
    CloudRecords.sighting(v)+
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
    const updated=body.querySelector('.plate');
    // Keep the image compositor layer when the detail response merely fills
    // text or EXIF. Never overwrite the face the user is currently reading.
    if(old&&updated){
     const a=old.querySelector('.front-photo img'),next=updated.querySelector('.front-photo img');
     if(wasFlipped)updated.replaceWith(old);
     else if(a&&next&&a.naturalWidth&&a.src===next.src){
      next.replaceWith(a);PhotoLayout.restore(a);
     }
    }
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
  const pics=(!online?[]:Array.isArray(g.photos)&&g.photos.length?g.photos:g.photo?[g.photo]:[]).filter(p=>p&&(!p.id||BirdIndex.remote(p.id))).map(p=>({
   ...p,url:'api/api/v1/species/'+b.id+(p.id?'/photos/'+p.id:'/photo')
  }));
  // Match credits to actual pixels. The two calendar photos and AVONET
  // photographs of the same species are different works.
  const installed=birds[b.i]&&birds[b.i][4].image;
  const local=[];
  const calendar=photos.find(x=>x.id+'.jpg'===src);
  if(calendar)local.push({url:src,sourceUrl:calendar.source,credit:calendar.credit,licenseUrl:calendar.license});
  if(installed)local.push({...installed,url:installed.src});
  if(!pics.length||f.localFirst){
   // Keep a decoded local cover while adding the network album. A matching
   // source is the same photo even if the server uses a different size.
   for(const p of local){
    const i=pics.findIndex(r=>r.sourceUrl&&r.sourceUrl===p.sourceUrl);
    if(i>=0)pics.splice(i,1);
   }
   pics.unshift(...local);
  }
  const external=/^https:\/\/search\.macaulaylibrary\.org\/catalog\?/.test(g.externalGallery||'')?
   link(f,g.externalGallery,'复制康奈尔鸟种图库链接'):'';
  if(!pics.length)return external;
  const previews=pics.length<2?'':'<div class="guide-choices" role="group" aria-label="选择参考照片">'+pics.map((p,i)=>
   '<button data-act="pc:choose" aria-label="查看第 '+(i+1)+' 张参考照片" aria-pressed="'+(!i)+'">'+
   '<span>'+(i+1)+'</span><img loading="lazy" decoding="async" alt="" src="'+esc(p.url)+'"></button>'
  ).join('')+'</div>';
  const credits=pics.map((p,i)=>{
   let by=p.credit||'';
   // Attribute the author without printing a whole Flickr URL in the caption.
   const match=String(by).match(/^https?:\/\/(?:www\.)?flickr\.com\/photos\/([^/?#]+)/i);
   if(match)by='Flickr · '+match[1];
   const licence=String(p.license||'');
   const normal=v=>v.toLowerCase().replace(/[\s-]/g,'');
   const shownLicence=licence&&normal(by).endsWith(normal(licence))?'':licence;
   return '<div class="photo-by"'+(i?' hidden':'')+'><small>'+esc([by,shownLicence].filter(Boolean).join(' · '))+
    '</small>'+link(f,p.sourceUrl||(/^https?:/.test(p.credit)?p.credit:''),'照片来源')+link(f,p.licenseUrl,'许可')+'</div>';
  });
  return '<div class="photo-run"><div class="guide-film" aria-label="参考照片">'+pics.map((p,i)=>
   '<div><button class="reply-pic guide-frame" data-act="pc:zoom" aria-label="放大第 '+(i+1)+' 张参考照片"><img alt="'+esc(b.name)+'" src="'+esc(p.url)+'" decoding="async" loading="'+(i<2?'eager':'lazy')+'"></button></div>'
  ).join('')+'</div>'+previews+'<div class="picture-footer">'+credits.join('')+PhotoLayout.controls(pics.length)+'</div>'+external+'</div>';
 }
 // Both the detail page and the identification picker keep the current
 // slide and its decoded pixels while the rest of the gallery arrives.
 function fillAlbum(f,node,index=0,after=''){
  const prior=node.querySelector('.guide-film'),decoded=new Map();
  if(prior){
   prior.querySelectorAll('img').forEach(img=>{if(img.naturalWidth)decoded.set(img.src,img);});
   if(prior.index!=null)index=prior.index;
  }
  f.links=[];
  node.innerHTML=images(f)+after;
  node.querySelectorAll('.guide-film img').forEach(img=>{
   const old=decoded.get(img.src);
   if(f.inline)img.classList.add('scene');
   if(old)img.replaceWith(old);
  });
  node.querySelectorAll('.guide-choices img').forEach(img=>{
   img.onerror=()=>{img.hidden=true;};
   if(img.complete&&!img.naturalWidth)img.hidden=true;
  });
  return index;
 }
 function mountAlbum(i){
  const node=$('.species-album'),notice=$('.album-status'),local=BirdIndex.all()[i];
  if(!node||!local)return;
  const previous=cached(local.id);
  const f={inline:true,localFirst:true,b:previous||local};
  node.album=f;
  function paint(){
   const index=fillAlbum(f,node);
   const film=node.querySelector('.guide-film');
   if(film)PhotoLayout.film(film,index);
  }
  paint();
  if(previous||!native.fieldRead||!BirdIndex.remote(local.id))return;
  f.refresh=async()=>{
   if(!canRead()||f.busy||!node.isConnected)return;
   f.busy=true;
   notice.innerHTML=status('正在加载参考照片…');
   try{
    const card=await readGuide(local.id);
    if(!node.isConnected||!canRead())return;
    f.b={...local,...card};
    paint();notice.textContent='';
   }catch{
    if(node.isConnected&&canRead())notice.innerHTML=btn('fp:albumRetry','在线照片未载入，重试','album-link','refresh');
   }finally{f.busy=false;}
  };
  if(canRead())f.refresh();
  else notice.innerHTML=btn('fp:albumAsk','联网查看更多参考照片','album-link','image');
 }
 function bird(b,initial=0){
  if(!b)return toast('这条记录尚未确定鸟种');
  const priorCard=cached(b.id);
  if(priorCard)b=priorCard;
  const f=push('鸟种资料','species-page');
  f.localFirst=!b.guide||canRead()||!online;f.b=b;f.places=[];f.related=[];f.links=[];f.offset=0;
  BirdIndex.visit(b.id);
  f.body.innerHTML='<section class="species-heading"></section><div class="species-status"></div><div class="field-segments"></div><section class="species-tab"></section>';
  const heading=f.body.firstChild,notice=f.body.children[1],tabs=f.body.children[2],info=f.body.lastChild;
  function paint(){
   const b=f.b;
   photoIndex=fillAlbum(f,heading,photoIndex,'<div class="field-owner"><div><h2>'+esc(b.name)+'</h2><i>'+esc(b.scientific)+'</i><small>'+esc([b.english,FieldKit.familyName(b.family)].filter(Boolean).join(' · '))+'</small></div>'+circle('fp:star','mark',BirdIndex.saved(b)?'取消收藏':'收藏鸟种',BirdIndex.saved(b))+'</div>');
   if(!f.tab){
    const film=heading.querySelector('.guide-film');
    if(film)PhotoLayout.film(film,photoIndex);
   }else thumbnail();
  }
  function thumbnail(){
   const imgs=heading.querySelectorAll('.guide-film img');
   if(!imgs.length)return;
   const current=imgs[photoIndex]||imgs[0];
   let thumb=heading.querySelector('.tiny-bird');
   if(!thumb){
    thumb=document.createElement('button');
    thumb.className='tiny-bird';thumb.dataset.act='fp:tab,0';
    thumb.setAttribute('aria-label','回到参考照片');
    heading.querySelector('.field-owner').prepend(thumb);
   }
   const prior=thumb.firstChild;
   if(prior&&prior.src===current.src)return;
   const img=current.cloneNode();
   img.onerror=()=>{if(img===thumb.firstChild)thumb.remove();};
   if(prior)thumb.removeChild(prior);
   thumb.appendChild(img);
  }
  const scrolls=[0,0,0],originNames={all:'全部来源',local:'羽迹社区',external:'外部鸟讯'};
  const center=page==='map'&&document.querySelector('.atlas')?Atlas.gcj(Atlas.origin().p):null;
  const loc={sort:'recent',origin:'all',ticket:0},posts={rows:[],offset:0};
  let shown=false,photoIndex=0;
  function present(){
   heading.classList.toggle('compact-bird',f.tab!==0);
   if(f.tab)thumbnail();
   if(f.tab===0){
    const film=heading.querySelector('.guide-film');
    if(film)PhotoLayout.film(film,photoIndex);
   }
  }
  function switchTab(t,quiet=false){
   if(shown&&!quiet){
    scrolls[f.tab]=f.body.scrollTop;
    const film=heading.querySelector('.guide-film');
    if(!f.tab&&film)photoIndex=film.index||0;
   }
   const dir=shown?Math.sign(t-f.tab):1;
   shown=true;f.tab=t;
   tabs.innerHTML=['认识它','出现地点','相关记录'].map((v,i)=>'<button aria-pressed="'+(i===t)+'" data-act="fp:tab,'+i+'">'+v+'</button>').join('');
   Motion.segment(tabs,!quiet&&!!tabs.dataset.bound);tabs.dataset.bound='yes';
   if(t===0)info.innerHTML=(Number.isInteger(f.b.i)?Creek.audio(f.b.i)+row('fp:full','记录与对比','添加观察、对比鸟种或查看历史','journal'):'')+
    identity(f.b,f.b.guide||{})+link(f,(f.b.guide||{}).markUrl,'识别资料')+link(f,(f.b.guide||{}).sourceUrl,'性状来源')+
    '<div class="field-pair">'+btn('fp:where','地图鸟讯','secondary','pin')+btn('fp:find','去找鸟','primary','search')+'</div>';
   else if(t===1){
    if(!loc.loaded&&!loc.busy&&!loc.error)loadPlaces();
    else places();
   }else{
    if(f.b.features&&f.b.features.speciesPosts&&!posts.loaded&&!posts.busy&&!posts.error)loadPosts();
    else related();
   }
   // The detail pane fits its content. Measure the photo against this
   // tab's available height, after replacing the previous (often shorter) list.
   present();
   if(!quiet){
    f.body.scrollTop=scrolls[t];if(dir)motion(info,dir);
   }
  }
  function related(){
   if(f.tab!==2)return;
   const base=(Array.isArray(f.b.records)?f.b.records:[]).filter(v=>v&&v.status==='approved'&&v.visibility==='public'&&['map','post'].includes(v.channel));
   const indexed=new Map(posts.rows.map(v=>[v.id,v]));
   const notes=base.filter(v=>v.channel==='map');
   for(const v of base)if(v.channel==='post'&&!indexed.has(v.id))indexed.set(v.id,v);
   f.related=[...indexed.values(),...notes];
   const more=posts.busy?status('正在读取讨论…'):posts.error?
     status('讨论暂未更新。')+btn('fp:posts','重试','secondary','refresh'):
     posts.more?btn('fp:posts','更多相关讨论','secondary top'):'';
   const linkRow=(v,i)=>row('fp:publication,'+i,v.title||v.speciesName||v.body&&v.body.slice(0,50)||'鸟友讨论',
    [v.date,v.placeName,v.source||v.publicName].filter(Boolean).join(' · '),v.channel==='map'?'pin':'chat');
   info.innerHTML=(indexed.size?section('相关讨论')+'<div class="field-rowbox field-lines">'+f.related.slice(0,indexed.size).map(linkRow).join('')+'</div>':'')+
    more+(notes.length?section('近期鸟讯',btn('fp:where','地图','bird-map-link','pin'))+'<div class="field-rowbox field-lines">'+notes.map((v,i)=>linkRow(v,i+indexed.size)).join('')+'</div>':'')||
    status(f.busy?'正在读取相关记录…':'暂无关联的公开鸟讯和讨论');
   if(SocialUI.nativeAccount()&&BirdIndex.remote(f.b.id))info.insertAdjacentHTML('afterbegin',btn('obs:topic','发起鸟种讨论','secondary top','edit'));
  }
  async function loadPosts(){
   if(!canRead()||!BirdIndex.remote(b.id)||posts.busy)return related();
   posts.busy=true;posts.error=false;related();
   try{
    const result=await Atlas.read('speciesPosts',{id:b.id,offset:posts.offset});
    if(!pages.includes(f))return;
    const valid=result.items.filter(v=>v&&v.status==='approved'&&v.visibility==='public'&&v.channel==='post'&&/^post_[0-9a-f]{32}$/.test(v.id));
    posts.rows.push(...valid);posts.offset+=result.items.length;
    posts.more=!!(result.items.length&&result.hasMore);posts.loaded=true;
   }catch{posts.error=true;}
   finally{posts.busy=false;if(pages.includes(f))related();}
  }
  function places(){
   if(f.tab!==1)return;
   const opts=loc.pending||loc;
   const label=loc.loaded?loc.total+' 个区域 · '+loc.count+' 条记录':'出现区域';
   const filters=canRead()&&BirdIndex.remote(b.id);
   const names=new Map(),seen=new Map();
   for(const v of f.places)names.set(v.label,(names.get(v.label)||0)+1);
   const repeated=[...names.values()].some(n=>n>1);
   info.innerHTML='<div class="place-total"><strong>'+esc(label)+'</strong>'+btn('fp:where','查看地图','bird-map-link','pin')+'</div>'+
    (filters?'<div class="place-controls">'+(center?['recent','distance'].map((s,i)=>'<button data-act="fp:sort,'+s+'" aria-pressed="'+(opts.sort===s)+'">'+(i?'距离优先':'最近记录')+'</button>').join(''):'<small>按最近记录排序</small>')+
     '<select aria-label="出现地点来源">'+Object.keys(originNames).map(k=>'<option value="'+k+'"'+(opts.origin===k?' selected':'')+'>'+originNames[k]+'</option>').join('')+'</select></div>':'')+
    (!filters?status('离线时仅显示本机观察位置。'):opts.sort==='distance'?'<small class="place-tip">距打开资料时的地图中心，按公开位置估算。</small>':'')+
    (repeated?'<small class="place-tip">同名地点按不同位置分区，点选可在地图中查看。</small>':'')+
    (loc.busy?status(loc.loaded?'正在更新…':'正在读取观测区域…'):'')+
    (loc.error?'<div class="place-total">'+status(loc.loaded?'更新失败，保留原列表。':'地点未能加载。')+btn('fp:retryPlaces','重试','secondary','refresh')+'</div>':'')+
    (f.places.length?'<div class="field-rowbox field-lines">'+f.places.map((v,i)=>{
     const nth=(seen.get(v.label)||0)+1;seen.set(v.label,nth);
     const nearby=(v.placeNames||[]).find(name=>name&&name!==v.label);
     const suffix=nearby?' · '+nearby:names.get(v.label)>1?' · 区域 '+nth:'';
     const detail=[Number.isFinite(v.km)&&center?'距中心 '+v.km.toFixed(1)+' 公里':'',v.latest,(v.records||v.count||1)+' 条'].filter(Boolean).join(' · ');
     return row('fp:place,'+i,v.label+suffix,detail,'pin');
    }).join('')+'</div>':!loc.error&&!loc.busy?status('这个来源暂无可显示的地点。'):'')+
    (loc.more&&!loc.busy&&!loc.error?btn('fp:more','加载更多地点','secondary top'):'');
   const select=info.querySelector('select');
   if(select)select.onchange=()=>loadPlaces(opts.sort,select.value);
  }
  async function loadPlaces(sort=loc.sort,origin=loc.origin,append=false){
   if(!originNames[origin]||!['recent','distance'].includes(sort)||sort==='distance'&&!center)return;
   if(append&&(!loc.more||loc.busy))return;
   const ticket=++loc.ticket;
   const local=!canRead()||!BirdIndex.remote(b.id);
   loc.pending={sort,origin};loc.busy=true;loc.error=null;places();
   try{
    const spec={id:b.id,offset:append?f.offset:0,origin};
    if(sort==='distance')Object.assign(spec,{latitude:center[0],longitude:center[1]});
    const result=local?{items:records().filter(r=>r.name===b.name&&r.point).map(r=>({id:r.id,placeName:r.place||'我的观察',p:r.point,latest:r.date})).sort((a,b)=>(b.latest||'').localeCompare(a.latest||''))}:await Atlas.read('occurrences',spec);
    if(!pages.includes(f)||ticket!==loc.ticket)return;
    const ordered=new Map(append?f.places.map(v=>[v.id,v]):[]);
    for(const v of result.items){
     const p=v.p||coord(v.displayLocation);
     if(!p)continue;
     const id=v.id||p.join(',');
     const label=v.placeName||(v.placeNames||[]).find(Boolean)||'公开观测区域';
     const km=Number.isFinite(v.km)?v.km:center?Atlas.distance(Atlas.inverse(center),p):null;
     ordered.set(id,{...v,id,km,label});
    }
    f.offset=spec.offset+result.items.length;
    f.places=[...ordered.values()];
    const total=Number.isInteger(result.placeCount)?result.placeCount:f.places.length;
    const count=Number.isInteger(result.recordCount)?result.recordCount:f.places.reduce((n,v)=>n+(v.records||v.count||1),0);
    Object.assign(loc,{loaded:true,more:result.items.length>0&&f.offset<total,total,count,sort,origin});
   }catch{
    if(ticket===loc.ticket)loc.error={sort,origin,append};
   }finally{
    if(ticket===loc.ticket&&pages.includes(f)){
     loc.busy=false;loc.pending=null;places();
    }
   }
  }
  f.sortPlaces=s=>loadPlaces(s,(loc.pending||loc).origin);
  f.retryPlaces=()=>{if(loc.error)loadPlaces(loc.error.sort,loc.error.origin,loc.error.append);};
  f.morePlaces=()=>loadPlaces(loc.sort,loc.origin,true);
  f.onlinePlaces=()=>{loc.loaded=false;loc.error=null;if(f.tab===1)loadPlaces();};
  f.placeSource=()=>loc.origin==='local'?'community':loc.origin;
  f.posts=loadPosts;
  f.load=async()=>{
   if(!canRead()||!BirdIndex.remote(b.id)){
    if(!online&&native.fieldRead&&BirdIndex.remote(b.id))notice.innerHTML=btn('fp:connect','联网查看更多照片和鸟讯','secondary','refresh');
    return;
   }
   f.busy=true;notice.innerHTML=status('正在加载参考资料…');
   try{
    const card=await readGuide(b.id);
    if(!pages.includes(f)||!canRead())return;
    f.b={...b,...card};f.busy=false;paint();
    if(f.tab!==1)switchTab(f.tab,true);
    notice.innerHTML='';
   }catch{if(pages.includes(f))notice.innerHTML=status('在线资料未能加载')+btn('fp:retry','重试','secondary');}
   finally{f.busy=false;}
  };
  f.switchTab=switchTab;f.paint=()=>{paint();present();if(!f.tab)switchTab(0,true);};
  paint();switchTab(initial);if(!priorCard)f.load();
 }
 function act(arg){
  const [cmd,value]=arg.split(','),i=+value,f=current();
  if(cmd.startsWith('album')){
   const node=$('.species-album'),album=node&&node.album;
   if(!album||page!=='bird'||f)return;
   if(cmd==='albumCredit')return copy(album.links[i]);
   if(cmd==='albumAsk')return sheet('读取参考照片','羽迹服务将收到鸟种编号，不会上传本机的照片和观察记录。',btn('fp:albumOnline','联网读取'));
   if(cmd==='albumOnline'){closeSheet();native.permission(true);online=true;}
   if((cmd==='albumOnline'||cmd==='albumRetry')&&album.refresh)return album.refresh();
   return;
  }
  if(!f)return;
  const v=f.v,b=f.b;
  switch(cmd){
   case 'back':return back();
   case 'step':if(f.step)f.step(i);return;
   case 'exit':return pop(true);
   case 'connect':return sheet('读取公开鸟种资料','羽迹服务将收到鸟种编号，返回图鉴、公开出现区域和相关记录。不会上传本机观察。',btn('fp:online','联网读取'));
   case 'online':{
    if(!b)return;closeSheet();native.permission(true);online=true;
    f.places=[];f.offset=0;f.placesLoaded=false;
    f.onlinePlaces();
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
    if(film)PhotoLayout.goTo(film,i);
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
   case 'sort':return f.sortPlaces(value);
   case 'retryPlaces':return f.retryPlaces();
   case 'posts':return f.posts();
   case 'place':{
    const d=f.places[i],p=d.p||coord(d.displayLocation);
    if(!p)return toast('该地点没有可用坐标');
    pop(true);return Atlas.browse(p,b,d.p?'mine':f.placeSource());
   }
   case 'where':pop(true);return Atlas.browse(null,b,f.tab===1?f.placeSource():'all');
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
  if(f.step&&['ArrowLeft','ArrowRight'].includes(e.key)&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.target.closest('input,textarea,select,video,audio')){
   e.preventDefault();f.step(e.key==='ArrowLeft'?-1:1);return;
  }
  if(e.key!=='Tab')return;
  const enabled=[...f.el.querySelectorAll('input,textarea,select,button,summary,[tabindex="0"]')].filter(x=>!x.disabled&&x.offsetWidth);
  if(!enabled.length)return;
  const first=enabled[0],last=enabled[enabled.length-1],focus=document.activeElement;
  if(e.shiftKey&&focus===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&focus===last){e.preventDefault();first.focus();}
 });
 return {push,back,pop,active,current,sequence,record,bird,mountAlbum,act,link,status,motion,coord,presentPost,copy,forgetGuides};
})();
