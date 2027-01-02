'use strict';
// Keep the published byline intact. Only the portrait follows profile changes.
const Portraits=(()=>{
 const birds='whiteeye snowtit kingfisher sparrow swallow owlet egret robin magpie bluetail mandarin barnowl greattit duckling crane hoopoe'.split(' ').map(k=>'bird-'+k);
 const presets=birds.concat(['owl','finch','leaf','mountain','water','letter']);
 const labels='绣眼 长尾山雀 翠鸟 麻雀 家燕 小角鸮 白鹭 知更鸟 蓝鹊 蓝尾鸲 鸳鸯 仓鸮 大山雀 小鸭 丹顶鹤 戴胜 夜枭 林雀 绿叶 山岚 湖光 首字'.split(' ');
 const frames=['','whiteeye','egret','robin','kingfisher','swallow','finch'];
 const decor=['无框','绣眼','白鹭','知更鸟','翠鸟','飞燕','金翅雀'];
 const known=new Map();
 function remember(row,id){
  if(!row||row.anonymous||!id||!/^bird_[a-f0-9]{32}$/.test(id)||!row.avatar)return;
  known.set(id,{avatar:row.avatar,frame:row.frame||''});
 }
 function ingest(d){
  for(const item of d.items||[d]){
   remember(item,item.memberId);
   for(const r of item.replies||[])remember(r,r.memberId);
  }
 }
 function face(item,name,group=false,override=false,localPhoto=''){
  const id=item.memberId||item.sender||item.id;
  const art=item.anonymous?{}:(!override&&known.get(id))||item;
  const a=art.avatar||'',f=frames.includes(art.frame)?art.frame:'';
  let path='';
  if(group&&/^group_[a-f0-9]{32}$/.test(id)&&/^[a-f0-9]{64}$/.test(item.avatarVersion)&&SocialUI.own())
   path='api/api/v1/community/groups/'+id+'/avatar/'+item.avatarVersion;
  else if(presets.includes(a)&&a!=='letter')path='avatar-'+a+(birds.includes(a)?'.jpg':'.png');
  else if(/^portrait:[a-f0-9]{32}$/.test(a)&&SocialUI.own())path='api/api/v1/community/portraits/'+a.slice(9);
  if(localPhoto)path=esc(localPhoto);
  return '<span aria-hidden="true" class="face plumage'+(group?' flock':'')+'">'+
   (group?icon('group',22):esc(Array.from(name||'鸟')[0]))+
   (path?'<img class="plume" alt="" src="'+path+'">':'')+(f?'<img class="rim" alt="" src="frame-'+f+'.png">':'')+'</span>';
 }
 document.addEventListener('error',e=>{
  if(e.target.classList&&e.target.classList.contains('plume'))e.target.remove();
 },true);
 let choice;
 function chooser(profile,customizable=false){
  choice={avatar:profile.avatar,frame:profile.frame||'',nickname:profile.nickname};
  const custom=String(profile.avatar).startsWith('portrait:');
  sheet('头像与头像框','更改会同步到鸟友号，匿名帖子仍然匿名。',
   (customizable?btn('so:portraitPhoto','从相册裁剪头像','secondary','image'):custom?'<p>配对账号可更换头像框。</p>':'')+
   (custom&&!customizable?'':'<div class="faces">'+presets.map((a,i)=>
    '<button aria-label="'+labels[i]+'" aria-pressed="'+(choice.avatar===a)+'" data-act="so:portrait,'+i+'">'+face({avatar:a},choice.nickname)+'</button>').join('')+'</div>')+
   '<h3>头像框</h3><div class="faces frames">'+frames.map((f,i)=>'<button aria-label="'+decor[i]+'" aria-pressed="'+(choice.frame===f)+'" data-act="so:rim,'+i+'">'+
    (i?face({...choice,frame:f},choice.nickname):'无框')+'</button>').join('')+'</div>'+btn('so:saveFace','同步到鸟友号','primary top'));
 }
 function choose(key,i){
  if(key==='portrait')choice.avatar=presets[i];else choice.frame=frames[i];
  overlay.querySelectorAll('.faces button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.act===(b.closest('.frames')?'so:rim,'+frames.indexOf(choice.frame):'so:portrait,'+presets.indexOf(choice.avatar))));
  overlay.querySelectorAll('.frames button').forEach((b,n)=>{if(n)b.innerHTML=face({...choice,frame:frames[n]},choice.nickname);});
 }
 function changes(profile){
  const result={expectedAvatar:profile.avatar,expectedFrame:profile.frame||'',frame:choice.frame};
  if(choice.avatar!==profile.avatar)result.avatar=choice.avatar;
  return result;
 }
 return {remember,ingest,face,chooser,choose,changes,clear:()=>{known.clear();choice=null;}};
})();

const PhotoCards=(()=>{
 const fields={device:'相机 / 机身',lens:'镜头',aperture:'光圈',exposure:'快门',iso:'ISO',focal:'焦距',resolution:'原图尺寸',
  focusMode:'对焦模式',whiteBalance:'白平衡',exposureBias:'曝光补偿',metering:'测光',lighting:'光线',flash:'闪光'};
 // Older clients stored whole, labelled lines at the end of the body. Leave malformed blocks untouched.
 function caption(d){
  let body=d.body||'';
  function parse(kind){
   const mark='\n\n── 摄影参数（'+kind+'） ──\n',at=body.lastIndexOf(mark),out={};
   if(at<0)return out;
   for(const line of body.slice(at+mark.length).split('\n')){
    const k=Object.keys(fields).find(key=>line.startsWith(fields[key]+'：'));
    if(!k||out[k])return {};
    const v=line.slice(fields[k].length+1);
    if(!v||v.length>80)return {};
    out[k]=v;
   }
   body=body.slice(0,at);return out;
  }
  const manual=parse('作者填写'),file=parse('照片文件');
  return {body,manual,file};
 }
 function specs(raw,label){
  const val=v=>['string','number'].includes(typeof v)?String(v).trim().slice(0,130):'';
  const c={...raw};
  c.device=val(c.device)||[val(c.make),val(c.model)].filter(Boolean).join(' ');
  const pairs=Object.keys(fields).map(k=>{
   let v=val(c[k]);
   if(!v)return '';
   if(/^\d+(\.\d+)?$/.test(v)){
    if(k==='focal')v+=' mm';
    if(k==='aperture')v='f/'+v;
    if(k==='exposure')v=(+v>0&&+v<1?'1/'+Math.round(1/+v):v)+' s';
   }
   return '<span><small>'+fields[k]+'</small><b>'+esc(v)+'</b></span>';
  }).join('');
  return pairs?'<span class="spec-label">'+icon('camera',17)+(hasSettings(c)?'拍摄参数':'照片信息')+' <em>'+label+'</em></span><span class="spec-grid">'+pairs+'</span>':'';
 }
 function hasSettings(c){
  return Object.keys(fields).concat(['make','model']).some(k=>k!=='resolution'&&['number','string'].includes(typeof c[k])&&String(c[k]).trim());
 }
 function card(item,i,d,info,total){
  // Attachment kind wins over a publication's legacy, cover-level metadata.
  const cover=Array.isArray(d.gallery)&&d.gallery.length?d.gallery[0]===item:i===0;
  const photo=item.kind?item.kind==='photo':!(d.book||d.clip||d.journal);
  const file={...(cover?info.file:{}),...(cover?d.camera:{}),...item.camera};
  const manual={...(cover?info.manual:{}),...(cover?d.manualCamera:{}),...item.manualCamera};
  const real=hasSettings(file)||hasSettings(manual),label=real?'拍摄参数':'照片信息';
  const details=photo?specs(file,'照片文件')+specs(manual,'作者填写')+(!real?
   '<span class="image-facts">'+(!file.resolution&&!manual.resolution?'<b class="image-size"></b>':'')+'这张照片没有公开拍摄参数</span>':''):'';
  const title=photo?'轻点查看'+label:'放大查看图片';
  const front='<span class="front-photo"><img src="'+preview(item.image)+'" loading="lazy" alt="'+(photo?'公开照片 ':item.kind==='journal'?'手帐预览 ':'附件图片 ')+(i+1)+'">'+
   (photo?'<span class="turn-label">'+icon('refresh',15)+label+'</span>':'')+'</span>';
  const reverse=photo?'<span class="spec-back photo-info" aria-hidden="true"><span class="spec-scroll">'+details+
   '</span><span class="scroll-hint" hidden>上滑查看更多</span><span class="turn-label">'+icon('refresh',15)+'返回照片</span></span>':'';
  return '<div class="plate"><button class="flip-target" aria-label="'+title+'" data-act="pc:'+(photo?'turn':'zoom')+'"'+
   (photo?' aria-pressed="false"':'')+'><span class="pivot">'+front+reverse+'</span></button>'+
   circle('pc:zoom','expand',photo?'放大查看照片':'放大查看图片')+'</div>';
 }
 function rotate(b,flipped){
  const pivot=b.querySelector('.pivot'),active=pivot.flight,plate=b.closest('.plate');
  if(!pivot.animate||Motion.less()){
   if(active)active.cancel();
   plate.classList.remove('turning');pivot.flight=null;return;
  }
  // A full cycle is photo (0°) → specs (180°) → photo (360°).
  // On another tap, continue from the rendered angle, including during easing.
  let start=flipped?0:180,end=start+180;
  const interrupted=active&&active.playState!=='finished'&&active.playState!=='idle';
  if(interrupted){
   const pose=new DOMMatrixReadOnly(getComputedStyle(pivot).transform);
   start=(Math.atan2(pose.m31,pose.m11)*180/Math.PI+360)%360;
   if(end<=start)end+=360;
   active.cancel();
  }
  // Retreat by at least the near edge's z displacement. The 1% overshoot
  // covers linear interpolation between samples. The album can still clip
  // neighbouring slides without ever clipping the face in the foreground.
  const depth=b.clientWidth*.505,steps=Math.ceil((end-start)/180*16),frames=[];
  for(let i=0;i<=steps;i++){
   const angle=start+(end-start)*i/steps;
   const z=-depth*Math.abs(Math.sin(angle*Math.PI/180));
   frames.push({transform:'translateZ('+z.toFixed(3)+'px) rotateY('+angle+'deg)'});
  }
  plate.classList.add('turning');
  const duration=interrupted?Math.max(120,Math.round((end-start)*1.4)):430;
  const easing=interrupted?'cubic-bezier(.25,.38,.3,1)':'cubic-bezier(.32,.08,.22,1)';
  const anim=pivot.flight=Motion.playEffect(pivot,frames,{duration,easing});
  anim.onfinish=anim.oncancel=()=>{if(pivot.flight===anim){pivot.flight=null;plate.classList.remove('turning');}};
 }
 function turn(b){
  if(b.dataset.act==='pc:choose'){
   const i=Array.prototype.indexOf.call(b.parentElement.children,b);
   return PhotoLayout.step(b.closest('.photo-run'),0,i);
  }
  if(b.dataset.act==='pc:prev'||b.dataset.act==='pc:next'){
   const view=b.closest('.photo-view'),by=b.dataset.act==='pc:next'?1:-1;
   return view?view.advance(by):PhotoLayout.step(b.closest('.photo-run'),by);
  }
  if(b.dataset.act==='pc:zoom')return zoom(b.closest('.plate,.reply-pic,.record-view').querySelector('img'));
  if(Date.now()<(b.ignoreUntil||0))return;
  const flipped=b.getAttribute('aria-pressed')!=='true';
  b.setAttribute('aria-pressed',flipped);
  rotate(b,flipped);
  b.setAttribute('aria-label',flipped?'轻点返回照片':'轻点查看'+b.querySelector('.front-photo .turn-label').textContent);
  b.querySelector('.spec-back').setAttribute('aria-hidden',!flipped);
  b.querySelector('.front-photo').setAttribute('aria-hidden',flipped);
  if(flipped){
   const area=b.querySelector('.spec-scroll');
   area.scrollTop=0;
   const hint=area.nextElementSibling;
   area.onscroll=()=>{hint.hidden=area.scrollTop+area.clientHeight>=area.scrollHeight-3;};
   area.onscroll();
  }
 }
 // Keep the original image in its slide. Deleting a failed element changes
 // both fullscreen numbering and the association between photo and credit.
 const retryable='.feed-list .post-photo>img,.feed-list .preview-grid img,.feed-entry .front-photo>img,.album-strip .front-photo>img,.reply-gallery img,.guide-film .guide-frame img';
 document.addEventListener('error',e=>{
  const img=e.target;
  if(!img.matches||!img.isConnected||!img.matches(retryable))return;
  const b=img.closest('button');
  if(!b)return;
  if(!b.failedFrame){
   const hint=document.createElement('i');
   hint.className='retry-frame';hint.setAttribute('aria-hidden','true');
   hint.innerHTML=icon('refresh',19)+'重试';
   b.appendChild(hint);
   b.failedFrame={hint,img,name:b.getAttribute('aria-label')};
   b.classList.add('image-failed');
  }
  b.removeAttribute('aria-busy');
  b.setAttribute('aria-label','图像未加载，轻点重试');
 },true);
 document.addEventListener('load',e=>{
  const img=e.target;
  if(!img.matches||!img.matches(retryable))return;
  const b=img.closest('button');
  if(!b||!b.failedFrame)return;
  const {hint,name}=b.failedFrame;
  hint.remove();b.failedFrame=null;b.removeAttribute('aria-busy');
  b.classList.remove('image-failed');
  if(name)b.setAttribute('aria-label',name);else b.removeAttribute('aria-label');
  if(!Motion.less()&&img.animate)Motion.playEffect(img,[{opacity:.3},{opacity:1}],{duration:200});
 },true);
 function retry(b){
  if(!b.failedFrame||b.hasAttribute('aria-busy'))return;
  const img=b.failedFrame.img;
  b.setAttribute('aria-busy','true');b.setAttribute('aria-label','正在重试');
  img.src=img.src;
 }
 function zoom(img){
  if(!img)return;
  const strip=img.closest('.guide-film,.album-strip'),context=strip||img.closest('.reply-gallery');
  const photos=context?Array.from(context.querySelectorAll('.front-photo img,.reply-pic img')):[img];
  let at=Math.max(0,photos.indexOf(img));
  document.body.classList.add('hasSheet');
  overlay.innerHTML='<div class="photo-view" role="dialog" aria-label="查看原图"><div class="lens"><img alt="放大照片" src="'+esc(img.src)+'"></div>'+
   circle('close','cross','关闭照片')+btn('pc:scale','放大','zoom-button','search')+PhotoLayout.controls(photos.length)+
   '<button hidden class="retry-photo">'+icon('refresh',18)+' 照片未加载，重试</button></div>';
  const lens=$('.lens'),photo=lens.firstChild,view=lens.parentNode;
  const caption=view.querySelector('.picture-step>span'),retry=view.querySelector('.retry-photo');
  let origin=null,level=1,swipe=null,ticket=0;
  function describe(){
   if(caption)caption.textContent=(at+1)+' / '+photos.length;
   photo.alt=photos[at].alt||'放大照片';
  }
  function scale(n,x,y){
   const before=level;
   level=Math.min(5,Math.max(1,n));
   const u=lens.scrollLeft+x,v=lens.scrollTop+y;
   photo.style.width=photo.style.height=level*100+'%';
   photo.style.touchAction=level>1?'pan-x pan-y':'none';
   lens.scrollLeft=u*level/before-x;lens.scrollTop=v*level/before-y;
   view.querySelector('.zoom-button span').textContent=level>1?'还原':'放大';
  }
  function advance(by){
   if(photos.length<2)return;
   at=(at+by+photos.length)%photos.length;
   origin=swipe=null;scale(1,0,0);
   describe();
   if(strip&&strip.isConnected){
    const slide=photos[at].closest('.album-page,.guide-film>div');
    PhotoLayout.goTo(strip,Array.prototype.indexOf.call(strip.children,slide),true);
   }
   commitFrame(by);
  }
  function commitFrame(direction){
   const target=photos[at],request=++ticket,candidate=new Image();
   // Keep the last good pixels during a slow download. Only the latest
   // request may change the full-screen image after a fast reverse swipe.
   retry.hidden=true;
   lens.setAttribute('aria-busy','true');
   candidate.onerror=()=>{
    if(ticket!==request||!view.isConnected)return;
    lens.removeAttribute('aria-busy');retry.hidden=false;
   };
   candidate.onload=async()=>{
    if(candidate.decode)try{await candidate.decode();}catch(e){if(!candidate.naturalWidth)return candidate.onerror();}
    if(ticket!==request||!view.isConnected||target!==photos[at])return;
    lens.removeAttribute('aria-busy');
    if(photo.src===candidate.src&&photo.naturalWidth)return;
    photo.src=candidate.src;
    if(!Motion.less()&&photo.animate)Motion.playEffect(photo,[
     {transform:'translateX('+(direction*16)+'px)'},{transform:'none'}
    ],{duration:180,easing:'cubic-bezier(.16,.73,.2,1)'});
   };
   candidate.src=target.src;
  }
  // Some WebViews deliver both touch events, then suppress the first click
  // after momentum scrolling. Consume a deliberate in-bounds close once.
  const close=view.querySelector('[data-act="close"]');
  let press=null;
  close.addEventListener('touchstart',e=>{
   press=e.touches.length===1?{t:e.touches[0],at:performance.now()}:null;
  },{passive:true});
  close.addEventListener('touchcancel',()=>{press=null;});
  close.addEventListener('touchend',e=>{
   const a=press,b=e.changedTouches[0];press=null;
   if(!a||!b||e.touches.length||!e.cancelable||performance.now()-a.at>=475)return;
   if(Math.hypot(b.clientX-a.t.clientX,b.clientY-a.t.clientY)>9||
      !close.contains(document.elementFromPoint(b.clientX,b.clientY)))return;
   e.preventDefault();Motion.dismiss();closeSheet(true);
  },{passive:false});
  view.advance=advance;
  describe();
  photo.onerror=()=>{if(photos[at].src===photo.src)retry.hidden=false;};
  photo.onload=()=>{
   if(photos[at].src!==photo.src)return;
   retry.hidden=true;
   const original=photos[at],button=original.closest('button');
   if(button&&button.failedFrame&&original.src===photo.src)original.src=photo.src;
  };
  retry.onclick=()=>commitFrame(0);
  photo.style.touchAction='none';
  view.onkeydown=e=>{
   if(level===1&&photos.length>1&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();advance(e.key==='ArrowRight'?1:-1);
   }
  };
  view.querySelector('.zoom-button').onclick=()=>scale(level>1?1:2.5,lens.clientWidth/2,lens.clientHeight/2);
  lens.ondblclick=e=>scale(level>1?1:2.5,e.clientX,e.clientY);
  lens.addEventListener('touchstart',e=>{
   swipe=level===1&&e.touches.length===1&&photos.length>1?e.touches[0]:null;
   if(e.touches.length===2){
    const [a,b]=e.touches;
    origin=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/level;
   }
  },{passive:true});
  lens.addEventListener('touchmove',e=>{
   if(e.touches.length!==2)return;
   swipe=null;
   if(e.cancelable)e.preventDefault();
   const [a,b]=e.touches,d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
   if(!origin)origin=d/level;
   if(origin)scale(d/origin,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
  },{passive:false});
  lens.ontouchcancel=()=>{origin=swipe=null;};
  lens.ontouchend=e=>{
   const a=swipe,b=e.changedTouches[0];origin=swipe=null;
   if(!a||!b||level!==1)return;
   const x=b.clientX-a.clientX;
   if(Math.abs(x)>Math.max(42,Math.min(76,lens.clientWidth*.12))&&Math.abs(x)>Math.abs(b.clientY-a.clientY)*1.55)advance(x<0?1:-1);
  };
 }
 let start;
 document.addEventListener('keydown',()=>document.body.classList.remove('finger'));
 document.addEventListener('touchstart',()=>document.body.classList.add('finger'),{passive:true});
 document.addEventListener('pointerdown',e=>{
  document.body.classList.toggle('finger',e.pointerType==='touch');
  const b=e.target.closest('.flip-target');
  start=b&&{b,x:e.clientX,y:e.clientY,id:e.pointerId};
 });
 document.addEventListener('pointermove',e=>{
  if(start&&start.id===e.pointerId&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>8)start.b.ignoreUntil=Date.now()+260;
 });
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,e=>{
  if(start&&start.id===e.pointerId)start=null;
 });
 document.addEventListener('scroll',e=>{
  if(e.target.classList&&e.target.classList.contains('spec-scroll'))e.target.closest('button').ignoreUntil=Date.now()+180;
 },true);
 return {caption,card,turn,retry};
})();

// Actions always carry the index in the approved server list, never a visual sort position.
const Threads=(()=>{
 let sort='latest',open=new Set(),current=null;
 const approved=d=>Array.isArray(d.replies)?d.replies.filter(r=>r&&r.status==='approved'):[];
 function prepare(d){
  if(d.pinnedReply&&d.pinnedReply.status==='approved'&&Array.isArray(d.replies)&&!d.replies.some(r=>r.id===d.pinnedReply.id))
   d.replies.push(d.pinnedReply);
  return d;
 }
 function groups(d){
  const list=approved(d).map((r,i)=>({r,i,children:[]}));
  const index=new Map(list.filter(x=>x.r.id).map(x=>[x.r.id,x]));
  const roots=[];
  for(const x of list){
   let node=x;
   const seen=new Set([x]);
   while(index.has(node.r.parentId)){
    node=index.get(node.r.parentId);
    if(seen.has(node)){node=x;break;}
    seen.add(node);
   }
   if(node===x)roots.push(x);else node.children.push(x);
  }
  const ascending=(a,b)=>String(a.r.created||'').localeCompare(String(b.r.created||''))||
   String(a.r.id||'').localeCompare(String(b.r.id||''));
  for(const x of roots){
   x.children.sort(ascending);
   x.pinned=!!x.r.pinned||x.children.some(n=>n.r.pinned);
  }
  roots.sort((a,b)=>Number(b.pinned)-Number(a.pinned)||
   (sort==='likes'?(Number(b.r.likes||0)-Number(a.r.likes||0)):0)||
   (sort==='oldest'?1:-1)*ascending(a,b));
  return {roots,index,list};
 }
 function single(x,d,index,child=false){
  const {r,i}=x,target=index.get(r.parentId),name=r.replyToName||(target&&target.r.publicName);
  const author=!d.anonymous&&d.memberId&&r.memberId===d.memberId;
  const who=esc(r.publicName||'鸟友'),media=publicPhotos(r);
  const targetTag=name?'<span class="to-name">回复 '+esc(name)+'　</span>':'';
  return '<div class="reply'+(child?' branch':'')+'" id="comment-'+i+'">'+Portraits.face(r,r.publicName)+
   '<div class="reply-copy"><div class="who"><b>'+who+'</b>'+(author?'<em>作者</em>':'')+
   (r.pinned?'<em>置顶</em>':'')+'<time>'+esc(SocialUI.time(r.created))+'</time></div>'+
   '<div class="wrap">'+targetTag+esc(r.body)+'</div>'+
   (media.length?'<div class="reply-gallery">'+media.map(m=>'<button class="reply-pic" aria-label="放大回复图片" data-act="pc:zoom"><img loading="lazy" src="'+preview(m.image)+'" alt="回复图片"></button>').join('')+'</div>':'')+
   SocialUI.players(r)+
   (r.id?'<div class="reply-tools">'+SocialUI.replyLike(r,i)+btn('so:reply,'+i,'回复','respond')+
   (d.canPinReplies&&SocialUI.own()?'<button class="reply-pin" aria-label="'+(r.pinned?'取消置顶':'置顶回复')+'" aria-pressed="'+!!r.pinned+'" data-act="th:pin,'+i+'">'+icon('pushpin',18)+'</button>':'')+
   (target?btn('th:jump,'+target.i,'原回复','trace'):'')+'</div>':'')+'</div></div>';
 }
 function body(d){
  if(current!==d.id){current=d.id;sort='latest';open.clear();}
  const {roots,index,list}=groups(d);
  const total=d.replyHasMore?Math.max(list.length,d.replyCount||0):list.length;
  const tabs=[['latest','最新'],['oldest','最早'],['likes','热门']].map(([v,t])=>
   '<button aria-pressed="'+(v===sort)+'" data-act="th:'+v+'" data-hint="'+(v==='likes'?'按主回复点赞数排序':'按主回复时间排序')+'">'+t+'</button>').join('');
  const html=roots.map(x=>{
   const kids=x.children,expanded=open.has(x.i);
   const shown=kids.filter((n,j)=>expanded||j<2||n.r.pinned);
   const hidden=kids.filter((n,j)=>j>=2&&!n.r.pinned).length;
   return '<section class="limb">'+single(x,d,index)+shown.map(n=>single(n,d,index,true)).join('')+
    (hidden?btn('th:expand,'+x.i,expanded?'收起回复':'展开其余 '+hidden+' 条回复','more-kids'):'')+'</section>';
  }).join('');
  return '<div class="thread-bar"><h2>回复 <span>'+total+'</span></h2>'+tabs+'</div>'+
   (d.replyHasMore?'<small>按已加载的 '+list.length+' 条回复排序</small>':'')+
   (html||'<p>还没有公开回复。</p>')+(d.replyHasMore?btn('th:more','加载更早的回复','secondary top'):'')+
   btn('so:report,post','举报此帖','report-post','flag');
 }
 function redraw(){
  const area=$('.discussion');
  if(area)area.innerHTML=body(network[netPage]);
 }
 function act(arg){
  const [cmd,s]=arg.split(','),i=Number(s);
  if(cmd==='pin'){
   const post=network[netPage],r=approved(post)[i],button=$('[data-act="th:pin,'+i+'"]');
   if(!post.canPinReplies||!r||!button||!SocialUI.own())return;
   return SocialUI.once('pin:'+post.id,async()=>{
    const result=await SocialUI.call('pinReply',{id:post.id,reply:r.id,on:!r.pinned});
    const pin=result.pinnedReply;
    if(!Object.prototype.hasOwnProperty.call(result,'pinnedReply'))throw 0;
    post.pinnedReply=pin;
    for(const item of approved(post))item.pinned=!!pin&&item.id===pin.id;
    prepare(post);
    if(page!=='post'||network[netPage]!==post)return;
    redraw();
    const next=$('[data-act="th:pin,'+i+'"]');
    if(next){next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});}
    toast(r.pinned?'已置顶这条回复':'已取消置顶');
   });
  }
  if(cmd==='more'){
   const b=$('[data-act="th:more"]'),offset=(network[netPage].replyOffset||0)+100;
   if(offset>10000)return toast('已到读取上限');
   b.disabled=true;b.textContent='正在读取…';native.query(netPage,offset,++requestID);return;
  }
  if(cmd==='jump'){
   const target=$('#comment-'+i);
   if(!target){
    const parent=groups(network[netPage]).roots.find(x=>x.children.some(y=>y.i===i));
    if(parent){open.add(parent.i);redraw();}
   }
   const node=$('#comment-'+i);
   if(!node)return;
   node.scrollIntoView({block:'center',behavior:Motion.less()?'auto':'smooth'});
   node.classList.remove('flash');void node.offsetWidth;node.classList.add('flash');return;
  }
  if(cmd==='expand'){
   const old=$('#comment-'+i).getBoundingClientRect().top;
   if(open.has(i))open.delete(i);else open.add(i);
   redraw();
   if(!open.has(i)&&old<0)$('#comment-'+i).scrollIntoView({block:'center'});
   return;
  }
  sort=cmd;redraw();
 }
 function merge(value){
  const d=network[netPage];
  try{
   const more=JSON.parse(value);
   if(more.id!==netPage||more.replyOffset!==(d.replyOffset||0)+100||!Array.isArray(more.replies))throw Error();
   const ids=new Set(d.replies.map(r=>r.id));
   d.replies.push(...more.replies.filter(r=>!ids.has(r.id)));
   d.replyHasMore=more.replyHasMore;d.replyOffset=more.replyOffset;Portraits.ingest(more);
  }catch{toast('加载失败，请重试');}
  redraw();
 }
 return {body,approved,prepare,act,merge,clear:()=>{open.clear();current=null;}};
})();
