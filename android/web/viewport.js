// Android usually resizes the WebView. Only compensate for the part still covered.
const Typing=(()=>{
 const vv=window.visualViewport,mirror=document.createElement('div');
 mirror.className='measure-text';mirror.setAttribute('aria-hidden','true');document.body.appendChild(mirror);
 let width=innerWidth,tall=innerHeight,frame=0,field=null;
 const accepts=el=>el&&el.matches&&el.matches('textarea,input:not([type=range]):not([type=checkbox]):not([type=date]):not([type=file])');
 const height=()=>Math.min(innerHeight,vv&&vv.scale===1?Math.round(vv.height):innerHeight);
 function fit(el){
  if(!el||el.tagName!=='TEXTAREA'||!el.clientWidth)return;
  const s=getComputedStyle(el),compact=el.id==='replyText'||el.id==='compose';
  for(const prop of ['fontFamily','fontSize','fontWeight','letterSpacing','lineHeight','wordSpacing','padding','wordBreak','textIndent','direction'])mirror.style[prop]=s[prop];
  mirror.style.width=el.clientWidth+'px';
  mirror.textContent=el.value+'\u200b';
  const line=parseFloat(s.lineHeight)||24,pad=parseFloat(s.paddingTop)+parseFloat(s.paddingBottom)+2;
  const maxH=compact?Math.min(el.id==='replyText'?96:92,height()*.255):Math.min(el.closest('.obs-copy')?190:line*10+pad,height()*.44);
  const minH=compact?44:Math.min(maxH,pad+line*Math.min(el.rows,el.id==='discussionText'?5:3));
  const h=Math.ceil(Math.max(44,minH,Math.min(maxH,mirror.offsetHeight+2)));
  if(el.style.height!==h+'px'){
   const top=el.scrollTop;
   el.style.height=h+'px';
   if(el===document.activeElement&&el.selectionEnd===el.value.length)el.scrollTop=el.scrollHeight;
   else el.scrollTop=top;
  }
 }
 function reveal(){
  const el=document.activeElement;
  if(!accepts(el)||!el.isConnected)return;
  const rect=el.getBoundingClientRect();
  let box=el.closest('.writing-content,.plan-options,.sheet,.memo-content,.send-box,.reply-dock,.field-scroll');
  if(box&&box.matches('.writing-content,.plan-options')&&getComputedStyle(box).overflowY==='visible')box=box.closest('.writing,.sheet');
  const head=document.querySelector('#root>header,#root>.bar'),sticky=head&&getComputedStyle(head).position==='sticky';
  const limit=box?box.getBoundingClientRect():null,offset=vv?vv.offsetTop:0;
  const heading=box&&box.querySelector('.account-panel>#sheetTitle');
  const fixed=heading&&getComputedStyle(heading).position==='sticky'?heading:box&&box.querySelector('.tool-heading,.writing-top');
  const y0=Math.max(offset,fixed?fixed.getBoundingClientRect().bottom:limit?limit.top:sticky?head.getBoundingClientRect().bottom:0)+9;
  const y1=Math.min(height()+offset,limit?limit.bottom:innerHeight)-9;
  if(rect.top>=y0-1&&rect.bottom<=y1+1||rect.height>y1-y0)return;
  const d=rect.top<y0?rect.top-y0:rect.bottom-y1;
  if(box)box.scrollTop+=d;
  else window.scrollBy(0,d);
 }
 // The IME, quoted messages and attachment strips all change the top edge
 // of the composer. Follow its actual bounds while a status message is visible.
 const feedback=document.getElementById('toast');
 function clearComposer(){
  const dock=feedback.textContent&&document.querySelector('.reply-dock,.send-box');
  const y=dock&&dock.getBoundingClientRect().top;
  if(y>0&&y<innerHeight)feedback.style.setProperty('--clear-composer',Math.ceil(innerHeight-y+8)+'px');
  else feedback.style.removeProperty('--clear-composer');
 }
 new MutationObserver(clearComposer).observe(feedback,{childList:true});
 let observed=null;
 const watch=window.ResizeObserver?new ResizeObserver(clearComposer):null;
 function settle(){
  frame=0;
  if(Math.abs(innerWidth-width)>35){width=innerWidth;tall=innerHeight;}
  tall=Math.max(tall,innerHeight);
  const shrink=tall-height(),active=accepts(document.activeElement);
  const typing=shrink>90&&(active||document.body.classList.contains('typing'));
  const residual=typing?Math.max(0,innerHeight-height()-(vv?vv.offsetTop:0)):0;
  document.body.classList.toggle('typing',typing);
  if(document.body.style.getPropertyValue('--covered')!==residual+'px')document.body.style.setProperty('--covered',residual+'px');
  document.querySelectorAll('textarea').forEach(fit);
  const dock=document.querySelector('.reply-dock');
  if(dock)root.style.setProperty('--dock-height',dock.classList.contains('guest')?'0px':dock.offsetHeight+residual+'px');
  const next=dock||document.querySelector('.send-box');
  if(watch&&next!==observed){
   watch.disconnect();observed=next;
   if(next)watch.observe(next);
  }
  if(active)reveal();
  if(feedback.textContent)clearComposer();
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(settle);}
 // Android 9 may keep the text field active after Back dismisses the
 // keyboard. A following range drag can bring it back over the control.
 let lastVisible=height();
 addEventListener('resize',()=>{
  const h=height(),el=document.activeElement;
  if(h>lastVisible+100&&document.body.classList.contains('typing')&&el&&el.id==='cue-title'&&
     Math.abs(innerWidth-width)<20&&!field)el.blur();
  lastVisible=h;
 });
 document.addEventListener('focusin',e=>{if(accepts(e.target))schedule();});
 document.addEventListener('input',e=>{
  if(e.target.id==='memoBody'||!watch&&feedback.textContent)schedule();
  else if(e.target.tagName==='TEXTAREA'&&!['replyText','compose'].includes(e.target.id)){
   // The IME can finish resizing before a paste or composition grows the box.
   // Reveal the final bounds once per frame without changing focus or selection.
   const before=e.target.style.height;
   fit(e.target);
   if(before!==e.target.style.height&&e.target===document.activeElement)schedule();
  }
 },true);
 document.addEventListener('compositionstart',e=>field=e.target,true);
 document.addEventListener('compositionend',()=>{field=null;schedule();},true);
 document.addEventListener('focusout',()=>{field=null;});
 addEventListener('resize',schedule);
 if(vv){vv.addEventListener('resize',schedule);vv.addEventListener('scroll',schedule);}
 return {fit,schedule,composing:()=>!!field};
})();

// Each page gets its own measured bounds. Remember the selected index rather
// than a pixel offset so resizing, late image loads and tab changes commute.
const PhotoLayout=(()=>{
 let lastW=0,lastH=0,post='',selection=0;
 function start(id,i=0){post=id;selection=i;}
 function controls(n){
  if(n<2)return '';
  return '<div class="picture-step">'+circle('pc:prev','back','上一张')+
   '<span aria-live="polite" aria-atomic="true">1 / '+n+'</span>'+circle('pc:next','right','下一张')+'</div>';
 }
 function meta(front){
  const plate=front.closest('.plate');
  if(!plate)return;
  const dimensions=plate.querySelector('.image-size');
  if(dimensions)dimensions.textContent='预览尺寸  '+front.naturalWidth+' × '+front.naturalHeight;
  plate.style.setProperty('--scene','url("'+front.src+'")');
 }
 function bounds(img,w,h){
  if(!img||!img.naturalWidth)return [w,Math.min(w*2/3,h)];
  const r=img.naturalWidth/img.naturalHeight;
  return [Math.min(w,h*r),Math.min(h,w/r)];
 }
 function size(el,w,h,room){
  if(el.classList.contains('plate')){
   // Move the actions off exceptionally narrow/short originals. The reverse
   // then has a legible full-width face, even for e.g. a 7:1 panorama.
   const outside=w<136||h<103;
   el.classList.toggle('separate-actions',outside);
   if(outside){
    el.style.setProperty('--photo-w',w+'px');
    el.style.setProperty('--photo-h',h+'px');
    w=room;h=Math.max(h+48,120);
   }
   el.classList.toggle('thin',w<194||h<129);
  }
  el.style.width=w+'px';el.style.height=h+'px';
  return h;
 }
 function record(img){
  const card=img.closest('.plate'),pane=card.parentNode,css=getComputedStyle(pane);
  const w=pane.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
  if(w>0)size(card,...bounds(img,w,Math.min(480,innerHeight*.46)),w);
 }
 function sync(strip){
  if(!strip.isConnected||!strip.clientWidth)return;
  const slides=strip.children,len=slides.length,g=strip.parentNode;
  const at=Math.min(len-1,Math.max(0,strip.scrollLeft/strip.clientWidth)),i=Math.round(at);
  if(!strip.sizes)return;
  // Interpolate during native horizontal scrolling, including reverse drags.
  const j=Math.floor(at),k=Math.ceil(at),h=strip.sizes[j]+(at-j)*(strip.sizes[k]-strip.sizes[j]);
  if(strip.style.height!==h+'px')strip.style.height=h+'px';
  if(strip.index===i)return;
  strip.index=i;
  // Warm the next and previous full frames. Leave distant slides lazy.
  for(const at of [i,(i+1)%len,(i+len-1)%len]){
   const img=slides[at].querySelector('img');
   if(img&&img.getAttribute('loading')==='lazy')img.setAttribute('loading','eager');
  }
  if(g.dataset.post)start(g.dataset.post,i);
  const counter=g.querySelector('.picture-step>span');
  if(counter)counter.textContent=(i+1)+' / '+len;
  g.querySelectorAll('.photo-by').forEach((node,n)=>node.hidden=n!==i);
  const choices=g.querySelector('.guide-choices');
  if(choices){
   Array.from(choices.children).forEach((node,n)=>node.setAttribute('aria-pressed',String(i===n)));
   const tile=choices.children[i],left=tile.offsetLeft,right=left+tile.offsetWidth;
   choices.scrollLeft=Math.min(left,Math.max(choices.scrollLeft,right-choices.clientWidth));
  }
  Array.from(slides).forEach((node,n)=>{
   node.setAttribute('aria-hidden',n!==i);
   node.querySelectorAll('button').forEach(b=>b.tabIndex=i===n?0:-1);
  });
 }
 function film(strip,index){
  const w=strip.clientWidth;
  if(!w)return;
  const guide=strip.classList.contains('guide-film'),g=strip.parentNode;
  const h=guide?Math.min(485,(strip.closest('.field-scroll')||document.documentElement).clientHeight*.43):Math.min(630,innerHeight*.61);
  const resized=strip.measuredWidth!==w;
  strip.measuredWidth=w;
  const oldSizes=strip.sizes||[];
  const fallback=strip.sizes&&!resized&&oldSizes[strip.index];
  strip.sizes=Array.from(strip.children,(node,n)=>{
   const item=node.firstElementChild,img=item.querySelector('img');
   const [x,y]=bounds(img,w,h);
   if(guide){
    item.classList.toggle('awaiting-photo',!img.complete&&!img.naturalWidth);
    if(!img.naturalWidth)return size(item,x,Math.min(h,fallback||oldSizes[n]||y),w);
   }
   const height=size(item,x,y,w);
   if(!guide&&img.naturalWidth)meta(img);
   return height;
  });
  if(!strip.onscroll){
   let task;
   // A direct gesture always takes precedence over a pending arrow step.
   for(const kind of ['touchstart','pointerdown','wheel'])
    strip.addEventListener(kind,()=>cancelPending(strip),{passive:true});
   strip.onscroll=()=>{
    if(!task)task=requestAnimationFrame(()=>{task=0;sync(strip);});
   };
   strip.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
     e.preventDefault();
     step(g,e.key==='ArrowLeft'?-1:1);
    }
   });
  }
  if(index==null&&strip.index==null)index=g.dataset.post===post?selection:0;
  if(index!=null||resized)strip.scrollLeft=w*Math.min(index==null?strip.index:index,strip.sizes.length-1);
  sync(strip);
 }
 function cancelPending(strip){
  const job=strip.pendingImage;
  if(!job)return;
  strip.pendingImage=null;
  job.image.removeEventListener('load',job.done);
  job.image.removeEventListener('error',job.done);
  strip.removeAttribute('aria-busy');
  job.counter.textContent=(strip.index+1)+' / '+strip.children.length;
 }
 function step(g,by,index){
  const strip=g.querySelector('.guide-film,.album-strip');
  const n=strip.children.length,base=strip.pendingImage?strip.pendingImage.index:strip.index;
  const i=index==null?(base+n+by)%n:index;
  cancelPending(strip);
  if(i===strip.index)return;
  const image=strip.children[i].querySelector('.guide-frame img,.front-photo img');
  const counter=g.querySelector('.picture-step>span');
  if(!image||image.complete||!counter)return goTo(strip,i);
  // Keep the displayed image and credit together until the next frame
  // can actually paint. Failed frames still expose their own retry control.
  const job={index:i,counter,image};
  strip.pendingImage=job;
  strip.setAttribute('aria-busy','true');
  counter.textContent='载入 '+(i+1);
  job.done=async()=>{
   if(image.naturalWidth&&image.decode)try{await image.decode();}catch(e){}
   if(job!==strip.pendingImage||!strip.isConnected)return;
   cancelPending(strip);
   film(strip);
   goTo(strip,i);
  };
  image.addEventListener('load',job.done);
  image.addEventListener('error',job.done);
  image.setAttribute('loading','eager');
 }
 function goTo(strip,i,instant=false){
  cancelPending(strip);
  const target=strip.children[i];
  if(!target)return;
  const img=target.querySelector('img');
  if(img)img.setAttribute('loading','eager');
  const x=strip.clientWidth*i;
  if(instant||Motion.less()||Math.abs(i-strip.index)>1){strip.scrollLeft=x;sync(strip);}
  else strip.scrollTo({left:x,behavior:'smooth'});
 }
 function mount(){
  lastW=innerWidth;lastH=innerHeight;
  document.querySelectorAll('.guide-film,.album-strip').forEach(s=>film(s));
  document.querySelectorAll('.feed-entry .front-photo>img,.inspector .front-photo>img').forEach(img=>{
   if(img.naturalWidth){meta(img);if(img.closest('.inspector'))record(img);}
  });
 }
 function restore(img){
  if(!img.matches||!img.matches('.front-photo>img,.guide-film img'))return;
  const strip=img.closest('.album-strip,.guide-film');
  if(strip){
   if(!strip.paintTask)strip.paintTask=requestAnimationFrame(()=>{strip.paintTask=0;film(strip);});
  }else{meta(img);if(img.closest('.inspector'))record(img);}
 }
 document.addEventListener('load',e=>restore(e.target),true);
 document.addEventListener('error',e=>{
  const img=e.target;
  if(img.matches&&img.matches('.guide-frame img'))img.closest('.guide-frame').classList.remove('awaiting-photo');
 },true);
 window.addEventListener('resize',()=>{
  if(innerWidth!==lastW||Math.abs(innerHeight-lastH)>80&&!document.activeElement.matches('textarea,input'))mount();
 });
 return {mount,start,controls,film,step,goTo,restore};
})();

/* Keep hardware keyboard navigation inside the active sheet. Choosing a
 * field is explicit so an ordinary tap on a menu never opens the IME. */
(()=>{
 let opener=null,usingKeys=false;
 const dialog=()=>overlay.querySelector('[role=dialog]');
 const allowed=el=>el.getClientRects().length&&!el.closest('[hidden],[aria-hidden=true]')&&getComputedStyle(el).visibility!=='hidden';
 const buttons='button:enabled,input:enabled,textarea:enabled,select:enabled,summary,a[href],[tabindex="0"]';
 function focus(el){
  if(!el||!el.isConnected)return;
  el.focus({preventScroll:true});
  el.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey)return;
  if($('#framer')||document.body.classList.contains('writing-open'))return; // Nested editors own their tab order.
  const panel=dialog();
  if(e.key==='Tab')usingKeys=true;
  if(!panel)return;
  if(e.key==='Escape'){
   e.preventDefault();usingKeys=true;window.back();return;
  }
  if(e.key!=='Tab')return;
  const list=Array.from(panel.querySelectorAll(buttons)).filter(allowed);
  const i=list.indexOf(document.activeElement);
  if(i<0||i===(e.shiftKey?0:list.length-1)){
   e.preventDefault();focus(list[e.shiftKey?list.length-1:0]);
  }
 },true);
 for(const k of ['pointerdown','touchstart','mousedown'])document.addEventListener(k,()=>{usingKeys=false;},{passive:true,capture:true});
 new MutationObserver(()=>{
  const panel=dialog(),el=document.activeElement;
  if(panel){
   panel.setAttribute('aria-modal','true');
   if(el&&el.matches('button,summary')&&!overlay.contains(el)&&!$('#framer'))opener=el;
   if(usingKeys&&!panel.contains(el)&&!$('#framer')&&!document.body.classList.contains('writing-open')){
    panel.tabIndex=-1;panel.focus({preventScroll:true});
   }
  }else{
   if(usingKeys&&opener&&opener.isConnected&&!$('#framer')&&el===document.body)focus(opener);
   opener=null;
  }
 }).observe(overlay,{childList:true});
})();
