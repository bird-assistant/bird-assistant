'use strict';
// A trailing edge catches up after the leading edge, like elastic-tabs.ts on WeChat.
const Motion=(()=>{
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 let hold,hide,point,swallow,frame,previous=new Map();
 const less=()=>reduced.matches||!!(data&&data.quiet);
 function dismiss(){
  clearTimeout(hold);point=null;
  const label=document.getElementById('hint');
  if(label)label.remove();
 }
 function hint(b){
  const msg=b.dataset.hint||b.getAttribute('aria-label');
  if(!msg)return;
  dismiss();clearTimeout(hide);
  const el=document.createElement('div');
  el.id='hint';el.setAttribute('role','status');el.textContent=msg;
  document.body.appendChild(el);
  const r=b.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight;
  el.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+(r.width-w)/2))+'px';
  el.style.top=Math.max(6,Math.min(innerHeight-h-6,r.top>h+12?r.top-h-7:r.bottom+7))+'px';
  hide=setTimeout(dismiss,2350);
 }
 function start(e){
  dismiss();swallow=null;
  if(e.touches&&e.touches.length!==1)return;
  const b=e.target.closest('[data-hold],button[data-hint],button.round[aria-label],nav button');
  if(!b||b.disabled||b.closest('#folio,.leaf-card,#viewport')||b.id==='stick')return;
  const t=e.touches?e.touches[0]:e;
  point={x:t.clientX,y:t.clientY};
  hold=setTimeout(()=>{
   if(!point||!b.isConnected)return;
   swallow={b,until:Date.now()+3000};
   point=null;
   if(b.dataset.hold)act(b.dataset.hold);
   else hint(b);
  },480);
 }
 function move(e){
  if(!point)return;
  const t=e.touches?e.touches[0]:e;
  if(!t||Math.abs(point.x-t.clientX)+Math.abs(point.y-t.clientY)>10)dismiss();
 }
 const touch=legacyPaper||!window.PointerEvent;
 document.addEventListener(touch?'touchstart':'pointerdown',start,{capture:true,passive:true});
 document.addEventListener(touch?'touchmove':'pointermove',move,{capture:true,passive:true});
 for(const k of touch?['touchend','touchcancel']:['pointercancel','pointerup'])document.addEventListener(k,()=>{clearTimeout(hold);point=null;},true);
 document.addEventListener('contextmenu',e=>{
  if(e.target.closest('[data-hold],[data-hint],button.round,nav button'))e.preventDefault();
 });
 document.addEventListener('click',e=>{
  if(swallow&&swallow.until>Date.now()&&swallow.b.contains(e.target)){
   swallow=null;e.stopImmediatePropagation();e.preventDefault();return;
  }
  const b=e.target.closest('button');
  if(!b||b.classList.contains('flip-target')||less()||!b.animate||b.closest('#folio')||b.id==='stick')return;
  b.animate([{opacity:.63},{opacity:1}],{duration:190,easing:'ease-out'});
 },true);
 document.addEventListener('keydown',e=>{
  if(e.key==='F1'&&e.target.closest('button')){e.preventDefault();hint(e.target.closest('button'));}
 });
 addEventListener('resize',()=>{dismiss();reflow(false);});
 addEventListener('scroll',dismiss,true);
 function reflow(play=true){
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{
   for(const track of document.querySelectorAll('.elastic,.kit-dock .tabs')){
    const buttons=Array.from(track.querySelectorAll('button'));
    const active=buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true');
    if(active<0)continue;
    const key=track.dataset.track||'tools',id=page+'_'+key;
    let rail=track.querySelector('.rail');
    if(!rail){rail=document.createElement('i');rail.className='rail';rail.setAttribute('aria-hidden','true');track.prepend(rail);}
    const rect=track.getBoundingClientRect();
    const positions=buttons.map(b=>{
     const t=b.getBoundingClientRect(),center=t.left-rect.left+t.width/2;
     const half=key==='tools'?18:Math.min(t.width*.45,34);
     return [center-half,rect.width-center-half];
    });
    const old=previous.get(id),now=performance.now(),last=old&&positions[old.i];
    if(old&&old.i===active&&rail.dataset.index===String(active)&&play&&old.width===rect.width)continue;
    const place=pair=>{rail.style.left=pair[0]+'px';rail.style.right=pair[1]+'px';};
    rail.style.transition='none';rail.dataset.index=active;
    if(play&&last&&old.i!==active&&!less()&&now-old.t>285){
     place(last);void rail.offsetWidth;
     const lag=Math.abs(active-old.i)>1?108:88;
     rail.style.transition='left 235ms cubic-bezier(.25,.82,.3,1) '+(active>old.i?lag:0)+'ms,right 235ms cubic-bezier(.25,.82,.3,1) '+(active<old.i?lag:0)+'ms';
    }
    place(positions[active]);
    previous.set(id,{i:active,width:rect.width,t:old&&old.i===active?old.t:now});
   }
  });
 }
 function ready(old){
  document.body.classList.toggle('quiet',!!data.quiet);
  if(old!==page){
   dismiss();previous.clear();
   if(!less()&&root.animate&&old&&page!=='post'&&page!=='studio'&&page!=='journal'&&page!=='map')
    root.animate([{opacity:.66,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:155,easing:'ease-out'});
  }
  nav.querySelectorAll('button').forEach(b=>{
   b.dataset.hint={home:'首页 · 今日鸟种和观察记录',journal:'手帐 · 左右切换，长按上滑分享',focus:'识别 · 拍照或从相册选图',chat:'鸟友 · 讨论、收藏与消息',user:'我的 · 偏好和隐私'}[b.dataset.act];
   if(b.dataset.act===page)b.setAttribute('aria-current','page');
  });
  reflow(old===page);
 }
 return {reflow,ready,less,dismiss};
})();
