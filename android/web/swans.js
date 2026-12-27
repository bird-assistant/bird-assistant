'use strict';
// Native pull gestures and toolbar refresh share the mini program's 12-frame swim.
const Swans=(()=>{
 let drag,strip,run;
 function enabled(){
  return page==='chat'&&online&&!pending&&!busy&&!overlay.firstChild&&SocialUI.view()!=='local'&&!!$('.feedTools');
 }
 function clear(){
  if(strip){strip.remove();document.body.classList.remove('pulling-posts');}
  drag=strip=run=null;
 }
 function show(h,swim){
  if(!strip){
   strip=document.createElement('div');document.body.classList.add('pulling-posts');
   strip.className='swim'+(Motion.less()?' still':'');strip.setAttribute('role','status');
   strip.innerHTML='<div class="swan-lane" aria-hidden="true"><div class="family">'+[data.dark?'ivory':'black','cygnet','cygnet'].map((key,i)=>{
    const frame='<img draggable="false" alt="" src="swan-'+key+'.png">';
    return '<i class="bird-'+i+'"><span>'+frame+'</span><span class="echo">'+frame+'</span></i>';
   }).join('')+'</div></div><small></small>';
   $('.forum-shore').appendChild(strip);
  }
  const fraction=Math.min(1,h/64);
  strip.style.height=Math.round(fraction*24)+'px';
  strip.style.opacity=String(fraction);
  const label=swim?'正在刷新讨论':h>=64?'松开刷新':'下拉看看新鸟讯';
  if(strip.lastChild.textContent!==label)strip.lastChild.textContent=label;
 }
 function begin(){
  if(run)return true;
  if(!enabled())return false;
  if(scrollY>0)window.scrollTo(0,0);
  drag=null;show(78,true);
  run={view:SocialUI.view(),since:Date.now(),ticket:requestID+1};
  if(run.view==='latest')fetchPublic('posts');
  else SocialUI.refresh(run.view);
  return true;
 }
 function finish(view,error,ticket){
  if(!run||view!==run.view||ticket!=null&&ticket!==run.ticket)return false;
  const batch=run;
  if(error&&view==='latest')failed=false;
  setTimeout(()=>{
   if(run!==batch||!strip||!strip.isConnected)return;
   const apply=()=>{
    if(run!==batch)return;
    clear();
    if(page!=='chat'||SocialUI.view()!==view)return;
    if(error)toast('刷新失败，已保留原来的内容');
    else render();
   };
   if(Motion.less())return apply();
   strip.style.transition='height .21s ease-out,opacity .17s';
   strip.style.height='0px';strip.style.opacity=0;
   setTimeout(apply,218);
  },Motion.less()?0:Math.max(0,780-(Date.now()-batch.since)));
  return true;
 }
 document.addEventListener('touchstart',e=>{
  if(run)return;
  if(drag)clear();
  if(e.touches.length!==1||scrollY>0||!enabled()||!root.contains(e.target)||e.target.closest('textarea,input,select,video'))return;
  const t=e.touches[0];drag={x:t.clientX,y:t.clientY,h:0};
 },{passive:true});
 document.addEventListener('touchmove',e=>{
  if(!drag)return;
  if(e.touches.length!==1||!enabled())return clear();
  const t=e.touches[0],dx=t.clientX-drag.x,dy=t.clientY-drag.y;
  if(!drag.h&&Math.hypot(dx,dy)<7)return;
  if(!drag.h&&(dy<0||dy<Math.abs(dx)*1.2||scrollY>0))return clear();
  if(e.cancelable)e.preventDefault();
  drag.h=Math.min(88,Math.max(0,dy*.57));show(drag.h,false);
 },{passive:false});
 document.addEventListener('touchend',e=>{
  if(!drag)return;
  if(e.cancelable&&drag.h)e.preventDefault();
  if(drag.h<64||!begin())clear();
 },{passive:false});
 document.addEventListener('touchcancel',()=>{if(drag)clear();});
 return {begin,finish,clear};
})();
