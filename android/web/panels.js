'use strict';
// Full editors, sheets and detail panes can be stacked. Keep native scrolling,
// text selection, sliders and canvas gestures inside the foremost layer.
// Older WebViews ignore inert. Capture only while there is something to cover.
(()=>{
 const body=document.body,html=document.documentElement;
 const events=['touchstart','touchmove','pointerdown','mousedown','click','wheel'];
 let active=null;
 function block(e){
  if(!active)return;
  if(active.contains(e.target)){
   // A backdrop tap may dismiss the sheet. Dragging it must not move the page.
   if((e.type==='touchmove'||e.type==='wheel')&&
      e.target.matches&&e.target.matches('.shade,.writing-shade,.memo-scrim,.field-screen')&&e.cancelable)e.preventDefault();
   return;
  }
  if(e.cancelable)e.preventDefault();
  e.stopImmediatePropagation();
 }
 function sync(){
  const current=body.querySelector('.walk-shade')||body.querySelector('.writing-shade')||
    document.getElementById('framer')||(overlay.firstElementChild?overlay:null)||
    body.querySelector('.field-screen:not([hidden])');
  if(!!current!==!!active){
   html.classList.toggle('panel-open',!!current);
   for(const type of events){
    if(current)document.addEventListener(type,block,{capture:true,passive:false});
    else document.removeEventListener(type,block,true);
   }
  }
  const focus=document.activeElement;
  if(current&&current!==active&&focus&&!current.contains(focus)&&focus.matches('input,textarea,select'))focus.blur();
  active=current;
 }
 const observer=new MutationObserver(sync);
 observer.observe(overlay,{childList:true});
 observer.observe(body,{childList:true});
 sync();
})();
