'use strict';
// A trailing edge catches up after the leading edge, like elastic-tabs.ts on WeChat.
const Motion=(()=>{
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 let hold,hide,point,swallow,frame,previous=new Map();
 const less=()=>reduced.matches||!!(data&&data.quiet);
 // Some old WebViews keep the first compositor frame alive after a page
 // switch. These effects only decorate an already committed destination.
 // Release the specific effect (never a replacement) if the clock stalls.
 function release(animation,duration){
  if(!legacyPaper)return;
  clearTimeout(animation.releaseTimer);
  animation.releaseTimer=setTimeout(()=>animation.cancel(),Math.ceil(duration)+96);
 }
 function playEffect(node,frames,timing){
  const animation=node.animate(frames,timing);
  release(animation,timing.duration);
  return animation;
 }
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
  // Let spring feedback finish inside the hit box. Positioned buttons
  // (markers, knobs, handles) keep their own transforms at every frame.
  const simple=b.matches('.round,.primary,.secondary,.danger,.site-jump,.source-link,.post-actions button,.feedTools button,.picture-step button,.sheet button')&&
   !b.closest('.pivot,.atlas-pins,.frame-stage,.card-tray,.tabs,.elastic,.gl-tools,.received-tabs')&&
   getComputedStyle(b).position!=='absolute'&&!b.matches('.sheet-grab,.dock-grip');
  if(simple){
   if(b.spring)b.spring.cancel();
   const factor=b.offsetWidth<100 ? .91 : .965;
   b.spring=playEffect(b,[{transform:'scale('+factor+')'},{transform:'scale(1.023)',offset:.47},{transform:'scale(.995)',offset:.77},{transform:'none'}],
    {duration:285,easing:'ease-out'});
  }else playEffect(b,[{opacity:.72},{opacity:1}],{duration:200,easing:'ease-out'});
 },true);
 document.addEventListener('keydown',e=>{
  if(e.key==='F1'&&e.target.closest('button')){e.preventDefault();hint(e.target.closest('button'));}
 });
 addEventListener('resize',()=>{dismiss();reflow(false);});
 addEventListener('scroll',dismiss,true);
 // Keep the two visible edges rather than a timer attached to a button.
 // Rebuilding a view for a network response can replace every DOM node.
 const rails='.elastic,.kit-dock .tabs,.gl-tools>div,.received-tabs,.fl-tabs,.field-segments,.look-tabs,.gl-layout aside';
 const pill='.fl-tabs,.field-segments,.look-tabs';
 // Use the exact 16 mini-program samples. The two edges travel together on
 // long jumps and retarget from the currently rendered span on interruption.
 function orderSegment(track,buttons,index,play){
  track.classList.add('with-rail');
  let mark=track.querySelector('.rail');
  if(!mark){
   mark=document.createElement('i');mark.className='rail';mark.setAttribute('aria-hidden','true');track.prepend(mark);
  }
  const from=Number(mark.dataset.index),height=buttons[index].offsetHeight,count=buttons.length;
  if(play&&from===index&&mark.rowHeight===height)return;
  if(mark.flight)mark.flight.cancel();
  mark.dataset.index=index;mark.rowHeight=height;
  mark.style.height=height+'px';mark.style.top=buttons[index].offsetTop+'px';
  if(!play||less()||!mark.animate||!Number.isFinite(from)){mark.path=null;return;}
  const path=mark.path=FieldKit.libraryJelly(from,index,count,performance.now(),mark.path);
  const duration=FieldKit.LIBRARY_JELLY_MS;
  const frames=[];
  for(let i=0;i<=16;i++){
   const v=FieldKit.sampleLibraryJelly(path,path.at+duration*i/16);
   frames.push({transform:'translate3d(0,'+((v.position-index)*height)+'px,0) scaleY('+v.span+')'});
  }
  mark.flight=playEffect(mark,frames,{duration,easing:'linear'});
 }
 function segment(track,play=true){
  if(!track||!track.clientWidth)return;
  const buttons=Array.from(track.querySelectorAll('button'));
  const active=buttons.findIndex(b=>b.matches('[aria-pressed=true],[aria-current=true],.current'));
  if(active<0)return;
  if(track.matches('.gl-layout aside'))return orderSegment(track,buttons,active,play);
  const filled=track.matches(pill),tools=track.matches('.kit-dock .tabs');
  const key=track.dataset.track||(tools?'tools':track.matches('.gl-tools>div')?'guide':track.className.split(' ')[0]);
  const id=page+'_'+key,old=previous.get(id);
  // Use offsets in layout coordinates, independent of the sheet entrance scale.
  track.classList.add('with-rail');
  let rail=track.querySelector('.rail');
  if(!rail){
   rail=document.createElement('i');rail.className='rail';rail.setAttribute('aria-hidden','true');track.prepend(rail);
  }
  const b=buttons[active],half=filled?b.offsetWidth/2:tools?18:Math.min(b.offsetWidth*.38,32);
  const center=b.offsetLeft+b.offsetWidth/2,goal=[center-half,center+half];
  const width=track.clientWidth,now=performance.now();
  if(play&&old&&rail.dataset.index===String(active)&&old.width===width&&old.goal[0]===goal[0]&&!less())return;
  if(rail.flight)rail.flight.cancel();
  rail.style.left=goal[0]+'px';
  rail.style.width=(2*half)+'px';rail.dataset.index=active;
  const moving=play&&!less()&&rail.animate&&old&&old.width===width&&old.count===buttons.length;
  let trip=null;
  if(moving&&old.i!==active){
   const from=old.trip?sample(old.trip,now):old.goal;
   const lag=old.trip&&now-old.trip.at<280?25:Math.abs(active-old.i)>1?108:88;
   trip={from,to:goal,at:now,lag,ms:lag===25?180:240};
  }else if(moving&&old.trip&&old.i===active&&now<old.trip.at+old.trip.ms+old.trip.lag)trip=old.trip;
  previous.set(id,{i:active,width,count:buttons.length,goal,trip});
  if(!trip)return;
  const remaining=trip.at+trip.ms+trip.lag-now,frames=[],axis='X';
  for(let i=0;i<=22;i++){
   const [l,r]=sample(trip,now+remaining*i/22);
   frames.push({transform:'translate'+axis+'('+(l-goal[0])+'px) scale'+axis+'('+((r-l)/(2*half))+')'});
  }
  rail.flight=playEffect(rail,frames,{duration:remaining,easing:'linear'});
 }
 function sample(trip,now){
  const {from,to,ms,lag,at}=trip;
  const rear=to[0]>from[0]?0:1;
  const edge=i=>{
   const t=Math.min(1,Math.max(0,(now-at-(i===rear?lag:0))/ms));
   return from[i]+(to[i]-from[i])*(1-(1-t)**3);
  };
  // A reversal can begin with the destination inside an already stretched pill.
  const l=edge(0),r=edge(1);
  return [l,Math.max(r,l+Math.min(to[1]-to[0],from[1]-from[0]))];
 }
 function reflow(play=true){
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>document.querySelectorAll(rails).forEach(t=>segment(t,play)));
 }
 let leaving=null;
 function clearExit(){
  if(leaving){leaving.remove();leaving=null;}
 }
 function exit(){
  clearExit();
  const shade=overlay.firstElementChild;
  if(!shade||!shade.matches('.shade')||less()||!shade.animate)return;
  const box=shade.firstElementChild;
  if(!box||!box.matches('.sheet')||box.querySelector('canvas,video,audio,iframe')||
     shade.contains(document.activeElement)&&document.activeElement.matches('input,textarea'))return;
  // Detach immediately so Android Back still consumes exactly one level.
  // Never duplicate form values or leave the retiring controls actionable.
  shade.querySelectorAll('input,textarea').forEach(el=>{el.value='';});
  shade.querySelectorAll('[id],[data-act],[role],[tabindex],button,input,textarea,a,select').forEach(el=>{
   for(const key of ['id','data-act','role'])el.removeAttribute(key);
   el.tabIndex=-1;
  });
  shade.classList.add('retiring');shade.setAttribute('aria-hidden','true');
  shade.setAttribute('inert','');
  document.body.appendChild(shade);leaving=shade;
  const finish=()=>{if(leaving===shade)clearExit();};
  const done=shade.animate([{opacity:1},{opacity:0}],{duration:148,easing:'ease-in',fill:'forwards'});
  done.onfinish=done.oncancel=finish;
  box.animate([{transform:'translateY(0)'},{transform:'translateY(32px)'}],{duration:150,easing:'cubic-bezier(.4,0,1,1)'});
  setTimeout(finish,240);
 }
 const ease='cubic-bezier(.2,.78,.25,1)';
 function enter(old,returning){
  const tabs=Object.keys(menu),from=tabs.indexOf(old),to=tabs.indexOf(page);
  const switching=from>=0&&to>=0,sign=switching?Math.sign(to-from):returning?-1:1;
  // The root owns fixed controls, map tiles, camera surfaces and the IME dock.
  // Animate only the visible flow content, in the destination scroll position.
  if(!legacyPaper)root.animate([{opacity:switching ? .87 : .72},{opacity:1}],{duration:180,easing:ease});
  if(switching&&nav.children[to]){
   const glyph=nav.children[to].querySelector('svg');
   if(glyph)playEffect(glyph,[{transform:'scale(.86)'},{transform:'scale(1.09)',offset:.57},{transform:'scale(1)'}],{duration:270,easing:ease});
  }
  if(['studio','map','encounter','thread','readBook','receivedRead'].includes(page))return;
  const controls='header,.bar,.app-header,.reply-dock,.studio-bar,.studio-dock,.kit-dock,.atlas,.avatar-toolbar,.gl-tools,.field-title,script,style';
  const y=sign*Math.round(Math.max(26,Math.min(innerHeight*.064,54)));
  let count=0;
  for(const el of root.children){
   if(count===14)break;
   if(el.hidden||el.matches(controls)||el.querySelector('canvas,video,iframe,.reply-dock'))continue;
   const box=el.getBoundingClientRect();
   if(!box.height||box.bottom<=0||box.top>=innerHeight||getComputedStyle(el).position!=='static'&&getComputedStyle(el).position!=='relative')continue;
   if(getComputedStyle(el).transform!=='none')continue;
   const room=sign>0?innerWidth-box.right:box.left;
   const x=switching?sign*Math.max(0,Math.min(15,Math.floor(room)-1)):0;
   if(!x&&switching)continue;
   playEffect(el,[{transform:'translate3d('+x+'px,'+(switching?0:y)+'px,0)'},{transform:'translate3d(0,0,0)'}],
    {duration:switching?234:308,easing:'cubic-bezier(.16,.78,.24,1)'});
   count++;
  }
 }
 function ready(old,returning=false){
  document.body.classList.toggle('quiet',!!data.quiet);
  if(old!==page){
   clearExit();dismiss();previous.clear();
   if(!less()&&root.animate&&old)enter(old,returning);
  }
  nav.querySelectorAll('button').forEach(b=>{
   b.dataset.hint={home:'首页 · 今日鸟种和观察记录',journal:'手帐 · 左右切换，长按上滑分享',focus:'识别 · 拍照或从相册选图',chat:'鸟友 · 讨论、收藏与消息',user:'我的 · 偏好和隐私'}[b.dataset.act];
   if(b.dataset.act==='focus'){b.dataset.hold='trail:open';b.dataset.hint='长按打开野外点数';b.setAttribute('aria-description',b.dataset.hint);}
   if(b.dataset.act===page)b.setAttribute('aria-current','page');
  });
  reflow(old===page);
 }
 return {playEffect,release,reflow,segment,ready,less,dismiss,exit,clearExit};
})();
