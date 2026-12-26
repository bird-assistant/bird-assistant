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
  const maxH=compact?Math.min(el.id==='replyText'?96:92,height()*.255):Math.min(line*10+pad,height()*.44);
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
  const rect=el.getBoundingClientRect(),box=el.closest('.plan-options,.sheet,.memo-content,.send-box,.reply-dock');
  const head=document.querySelector('#root>header,#root>.bar'),sticky=head&&getComputedStyle(head).position==='sticky';
  const limit=box?box.getBoundingClientRect():null,offset=vv?vv.offsetTop:0;
  const fixed=box&&box.querySelector('.cue-top');
  const y0=Math.max(offset,fixed?fixed.getBoundingClientRect().bottom:limit?limit.top:sticky?head.getBoundingClientRect().bottom:0)+9;
  const y1=Math.min(height()+offset,limit?limit.bottom:innerHeight)-9;
  if(rect.top>=y0-1&&rect.bottom<=y1+1||rect.height>y1-y0)return;
  const d=rect.top<y0?rect.top-y0:rect.bottom-y1;
  if(box)box.scrollTop+=d;
  else window.scrollBy(0,d);
 }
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
  if(active)reveal();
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
 document.addEventListener('input',e=>{if(e.target.tagName==='TEXTAREA'&&!['replyText','compose'].includes(e.target.id))fit(e.target);},true);
 document.addEventListener('compositionstart',e=>field=e.target,true);
 document.addEventListener('compositionend',()=>{field=null;schedule();},true);
 document.addEventListener('focusout',()=>{field=null;});
 addEventListener('resize',schedule);
 if(vv){vv.addEventListener('resize',schedule);vv.addEventListener('scroll',schedule);}
 return {fit,schedule,composing:()=>!!field};
})();

// The first photograph defines the gallery height. A swipe or flip never moves the text below it.
const PhotoLayout=(()=>{
 let lastW=0,lastH=0;
 function apply(front){
  if(!front.naturalWidth||!front.isConnected)return;
  const plate=front.closest('.plate'),url='url("'+front.src+'")';
  if(!plate)return;
  plate.style.setProperty('--scene',url);
  const story=plate.closest('.story');
  if(!story||story.querySelector('.plate')!==plate)return;
  const wide=innerWidth>=640&&innerHeight<490;
  const max=wide?Math.min(245,innerHeight*.63):Math.min(630,innerHeight*.61);
  const h=Math.round(Math.max(wide?172:193,Math.min(plate.clientWidth*front.naturalHeight/front.naturalWidth,max)));
  story.style.setProperty('--frame',h+'px');
 }
 function mount(){
  lastW=innerWidth;lastH=innerHeight;
  document.querySelectorAll('.front-photo>img').forEach(apply);
 }
 document.addEventListener('load',e=>{if(e.target.matches&&e.target.matches('.front-photo>img'))apply(e.target);},true);
 window.addEventListener('resize',()=>{
  if(innerWidth!==lastW||innerHeight>lastH+100&&!document.activeElement.matches('textarea,input'))mount();
 });
 return {mount};
})();
