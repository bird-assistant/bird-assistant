'use strict';
// Keep the complete upright image visible. A normalized square tracks the
// pointer and is also the exact selection passed to the manual region tool.
const Loupe=(()=>{
 paths.lens='M19 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0M16.8 15.8 22 21M11 6v8M7 10h8';
 const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
 function bounds(w,h,x,y,power){
  const side=Math.min(w,h)/power,dx=side/w,dy=side/h;
  return {x:clamp(x-dx/2,0,1-dx),y:clamp(y-dy/2,0,1-dy),w:dx,h:dy};
 }
 function open(){
  const d=data.draft;
  if(page!=='identify'||!d?.photo||FieldPages.active())return;
  const image=$('.rec-stage img');
  if(!image?.naturalWidth)return toast('请等照片读取完成');
  const target=d.targets?.[d.target||0];
  const x=target?target.x+target.w/2:.5,y=target?target.y+target.h/2:.5;
  const refs=(d.ranks||[]).map(r=>birds[r[0]]).filter(b=>b?.[4]?.image).slice(0,3);
  const f=FieldPages.push('观羽镜','lens-screen',circle('lens:reset','centrePhoto','回到原目标'));
  const side=target?Math.max(target.w*image.naturalWidth,target.h*image.naturalHeight):Infinity;
  const ratio=Math.min(image.naturalWidth,image.naturalHeight)/side;
  const power=ratio>6?8:ratio>3?4:2;
  const s=f.lens={d,x,y,initial:{x,y,power},power,image,refs,index:0,raf:0};
  const cap=(d.targets||[]).length>=6;
  const buttons=refs.map((b,i)=>'<button data-act="lens:ref,'+i+'" aria-pressed="'+(i===0)+'">'+esc(b[0])+'</button>').join('');
  f.body.innerHTML='<div class="lens-overview"><div tabindex="0" role="group" aria-label="在照片上拖动或用方向键移动取景框">'+
   '<img alt="原图" draggable="false" src="'+esc(d.photo)+'"><i></i></div></div>'+
   '<div class="lens-strip"><span>拖动看细节</span><div>'+[2,4,8].map(k=>'<button aria-label="放大 '+k+' 倍" data-act="lens:z,'+k+'">'+k+'×</button>').join('')+'</div></div>'+
   '<section class="lens-bottom"><div class="lens-pair"><div class="lens-own">'+paperFace('lens-patch',480,480)+
    '<span>框内细节</span></div>'+(refs.length?'<div class="lens-sample"><img draggable="false" alt=""><span>图鉴参考</span></div>':'')+'</div>'+
   (refs.length?'<div class="lens-choices scroller">'+buttons+'</div><button class="lens-credit" data-act="lens:source"></button>':
     '<small>这里没有候选的本机参考照片，可调整选框再识别。</small>')+'</section>'+
   '<div class="lens-foot">'+(cap?'<small>已有 6 个目标，移除手选框后可继续添加</small>':
    native.classifyRegion?btn('lens:run','将此框作为新目标识别','primary','focus'):'<small>仅预览 · 当前设备无法识别选框</small>')+'</div>';
  const stage=f.body.querySelector('.lens-overview'),plane=stage.firstChild,marker=plane.querySelector('i');
  const face=$('#lens-patch'),buffer=paperBuffer(face);
  const ctx=buffer.getContext('2d');
  s.marker=marker;
  function paint(){
   s.raf=0;if(!f.el.isConnected)return;
   const w=image.naturalWidth,h=image.naturalHeight;
   const b=bounds(w,h,s.x,s.y,s.power);
   s.box=b;
   marker.style.cssText='width:'+b.w*100+'%;height:'+b.h*100+'%;left:'+b.x*100+'%;top:'+b.y*100+'%';
   ctx.drawImage(image,w*b.x,h*b.y,w*b.w,h*b.h,0,0,buffer.width,buffer.height);
   if(face!==buffer)face.src=buffer.toDataURL('image/jpeg',.9);
  }
  const ask=()=>{if(!s.raf)s.raf=requestAnimationFrame(paint);};
  s.draw=()=>{cancelAnimationFrame(s.raf);paint();};
  const fit=()=>{
   const scale=Math.min(stage.clientWidth/image.naturalWidth,stage.clientHeight/image.naturalHeight);
   plane.style.width=image.naturalWidth*scale+'px';plane.style.height=image.naturalHeight*scale+'px';
  };
  const move=e=>{
   const r=plane.getBoundingClientRect();
   if(r.width<1||r.height<1)return;
   s.x=clamp((e.clientX-r.left)/r.width,0,1);s.y=clamp((e.clientY-r.top)/r.height,0,1);
   ask();
  };
  let drag=null;
  plane.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   capturePaper(plane,e);drag=e.pointerId;move(e);
  };
  plane.onpointermove=e=>{if(e.pointerId===drag)move(e);};
  plane.onpointerup=e=>{if(e.pointerId===drag){move(e);drag=null;}};
  plane.onlostpointercapture=plane.onpointercancel=e=>{if(e.pointerId===drag)drag=null;};
  paperTouches(plane);
  plane.onkeydown=e=>{
   const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!delta)return;
   e.preventDefault();
   s.x=clamp(s.x+delta[0]*s.box.w/5,0,1);s.y=clamp(s.y+delta[1]*s.box.h/5,0,1);ask();
  };
  const observer=window.ResizeObserver?new ResizeObserver(fit):null;
  if(observer)observer.observe(stage);else window.addEventListener('resize',fit);
  f.leave=()=>{
   if(observer)observer.disconnect();else window.removeEventListener('resize',fit);
   cancelAnimationFrame(s.raf);buffer.width=1;
  };
  fit();setPower(f,power);reference(f,0);
 }
 function setPower(f,power){
  const s=f.lens;s.power=power;
  for(const b of f.body.querySelectorAll('.lens-strip button'))b.setAttribute('aria-pressed',b.dataset.act==='lens:z,'+power);
  s.draw();
 }
 function reference(f,i){
  const s=f.lens,b=s.refs[i];if(!b)return;
  const credit=Plumage.image(b);s.index=i;
  const img=f.body.querySelector('.lens-sample img');
  img.src=credit.src;img.alt=b[0]+' 参考照片';
  const line=f.body.querySelector('.lens-credit');
  line.textContent=Plumage.credit(credit);
  line.setAttribute('aria-label','查看参考照片来源与许可');
  for(const btn of f.body.querySelectorAll('.lens-choices button'))btn.setAttribute('aria-pressed',btn.dataset.act==='lens:ref,'+i);
 }
 function act(arg){
  const [k,v]=arg.split(',');
  if(k==='open')return open();
  const f=FieldPages.current(),s=f?.lens;if(!s)return;
  if(k==='z'&&[2,4,8].includes(+v))return setPower(f,+v);
  if(k==='reset'){Object.assign(s,s.initial);return setPower(f,s.power);}
  if(k==='ref')return reference(f,+v);
  if(k==='source'){
   const b=s.refs[s.index];
   if(b)Plumage.source(Plumage.image(b),b[0]);
   return;
  }
  if(k==='run'){
   if(s.d.photo!==data.draft?.photo||page!=='identify')return toast('原照片已变化，请返回重新打开');
   s.draw();
   if(!native.classifyRegion||(data.draft.targets||[]).length>=6)return toast('暂时不能再添加目标');
   const box=JSON.stringify(s.box);
   FieldPages.pop(true,true);
   Recognition.requestBox(box);
  }
 }
 return {act,bounds};
})();
