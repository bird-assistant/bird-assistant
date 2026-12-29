'use strict';
// The DOM preview and the saved JPEG use the same oriented source rectangle.
// Plain journal crops keep their editable PaperKit transform and original file.
const Framing=(()=>{
 let dismiss=null;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), colors=['#f8f3e6','#173e34','#202322'];
 const validLocal=p=>/^local\/[a-f0-9-]{36}\.jpg$/.test(p);
 const staged=p=>/^[a-f0-9-]{36}$/.test(p);
 const defaults={angle:0,zoom:1,cropX:50,cropY:50,mode:'cover',rim:0,paint:0};
 function open(options){
  if(dismiss)return;
  const prior=document.activeElement,body=document.body;
  const curtain=document.createElement('div');
  curtain.id='framer';
  curtain.setAttribute('role','dialog');curtain.setAttribute('aria-modal','true');curtain.setAttribute('aria-labelledby','frame-heading');
  const button=(k,label)=>{
   const a='data-frame="'+k+'"',glyph={cancel:'dismiss',ok:'accept',reset:'rewind',turn:'turnRight',center:'centrePhoto',mode0:'cropPhoto',mode1:'keepPhoto'}[k];
   if(glyph)return EditorUI.command(a,glyph,label,({mode0:'填满',mode1:'完整',reset:'重置',turn:'旋转',center:'居中'})[k]);
   if(k.startsWith('rim')){
    const i=Number(k.slice(3))-1;
    return '<button '+a+EditorUI.hint(label)+'>'+(i<0?icon('noRim',18):'<i style="background:'+colors[i]+'"></i>')+'</button>';
   }
   const r=ratios[Number(k.slice(5))]||1.45;
   return '<button '+a+EditorUI.hint('画面比例 · '+label)+'><b style="width:'+Math.min(20,15*r)+'px;height:'+Math.min(15,20/r)+'px"></b><span>'+label+'</span></button>';
  };
  const line=(k,title,items)=>'<div class="frame-line" role="group" aria-label="'+title+'">'+items.map((t,i)=>button(k+i,t)).join('')+'</div>';
  const ratios=options.fixed?[options.fixed]:[0,1,4/3,3/4,16/9];
  const labels=['原图','1:1','4:3','3:4','16:9'];
  if(!options.fixed&&options.ratio){ratios.unshift(options.ratio);labels.unshift('当前');}
  const original=Object.assign({},defaults,options.initial);
  let spec=Object.assign({},original),frame=ratios[options.shape]!=null?options.shape:0,img,plane,layout,loaded=false,raf=0,gesture=null,painting=false;
  const points=new Map();
  let origin;
  curtain.innerHTML='<div class="frame-top tool-heading">'+button('cancel','取消')+'<h2 id="frame-heading">'+esc(options.title)+'</h2>'+button('ok','应用裁剪')+'</div>'+
   '<div class="frame-stage"><div class="frame-aperture" tabindex="0" role="group" aria-label="拖动照片或使用方向键移位，双指或滑块缩放">'+
   '<div class="frame-picture"><img draggable="false" alt="取景预览"></div><div class="frame-lines"></div></div><div class="frame-tip">正在读取照片…</div></div>'+
   '<div class="frame-tools">'+line('mode','构图',['铺满画框','保留全图'])+
   (options.fixed?'':line('shape','画面比例',labels))+
   '<label class="frame-zoom">缩放<input type="range" id="mag" step=".01" min="1" max="3"><output for="mag"></output></label>'+
   '<div class="frame-line edges" role="group" aria-label="照片外边距"><span>加边</span>'+button('rim0','不加边')+colors.map((c,i)=>button('rim'+(i+1),['米白','松绿','炭黑'][i]+'色边')).join('')+'</div>'+
   '<div class="frame-line adjust">'+button('reset','重置')+button('turn','向右旋转')+button('center','居中')+'</div></div>';
  const get=s=>curtain.querySelector(s),aperture=get('.frame-aperture'),stage=get('.frame-stage'),tip=get('.frame-tip');
  const slider=get('#mag'),done=get('[data-frame="ok"]');
  done.disabled=true;
  plane=get('.frame-picture');img=get('img');
  if(options.circle)aperture.classList.add('circle-crop');
  const other=Array.from(document.querySelectorAll('main,body>nav,#overlay')).map(el=>[el,el.getAttribute('aria-hidden')]);
  const pageBefore=page;
  if(prior)prior.blur();
  body.appendChild(curtain);body.classList.add('framing');
  get('[data-frame="cancel"]').focus({preventScroll:true});
  for(const [el] of other)el.setAttribute('aria-hidden','true');
  function close(cancel){
   if(!curtain.isConnected)return;
   cancelAnimationFrame(raf);
   window.removeEventListener('resize',resize);
   document.removeEventListener('keydown',keyboard,true);
   window.removeEventListener('blur',clear);
   body.classList.remove('framing');curtain.remove();dismiss=null;
   for(const [el,attr] of other)if(attr==null)el.removeAttribute('aria-hidden');else el.setAttribute('aria-hidden',attr);
   if(prior&&prior.isConnected)prior.focus({preventScroll:true});
   if(cancel&&options.abort)options.abort();
  }
  dismiss=()=>{if(!painting)close(true);return true;};
  function dims(){
   return spec.angle%180?[img.naturalHeight,img.naturalWidth]:[img.naturalWidth,img.naturalHeight];
  }
  function box(w,h){
   const [iw,ih]=dims(),inset=spec.rim?Math.min(w,h)*.037:0;
   const width=w-2*inset,height=h-2*inset,fit=spec.mode==='contain';
   const k=(fit?Math.min:Math.max)(width/iw,height/ih)*spec.zoom;
   const bw=iw*k,bh=ih*k,dx=width-bw,dy=height-bh;
   const x=dx*spec.cropX/100,y=dy*spec.cropY/100;
   return {inset,width,height,dx,dy,x,y,bw,bh,k};
  }
  function draw(resizeFrame=false){
   if(!loaded)return;
   if(resizeFrame){
    const [iw,ih]=dims(),r=ratios[frame]||iw/ih;
    const width=Math.max(1,Math.min(stage.clientWidth-36,(stage.clientHeight-54)*r,760));
    layout={w:width,h:width/r,r};
    aperture.style.width=width+'px';aperture.style.height=width/r+'px';
   }
   const {w,h}=layout;
   const b=box(w,h);
   aperture.style.background=colors[spec.paint];
   Object.assign(plane.style,{left:b.inset+'px',top:b.inset+'px',width:b.width+'px',height:b.height+'px'});
   const iw=img.naturalWidth*b.k,ih=img.naturalHeight*b.k;
   img.style.width=iw+'px';img.style.height=ih+'px';
   img.style.transform='translate3d('+(b.x+(b.bw-iw)/2)+'px,'+(b.y+(b.bh-ih)/2)+'px,0) rotate('+spec.angle+'deg)';
   slider.min=spec.mode==='contain'?.5:1;slider.max=spec.mode==='contain'?1:3;slider.value=spec.zoom;
   get('output').textContent=spec.zoom.toFixed(2)+'×';
   if(!resizeFrame)return;
   for(const el of curtain.querySelectorAll('[data-frame]')){
    const m=/^(shape|mode|rim)(\d+)$/.exec(el.dataset.frame);
    if(m)el.setAttribute('aria-pressed',String(+m[2]===({shape:frame,mode:spec.mode==='contain'?1:0,rim:spec.rim})[m[1]]));
   }
   const hint=spec.mode==='contain'?'保留完整画面 · 拖动调整留白':'拖动取景 · 双指缩放';
   const guide=spec.rim?['米白','松绿','炭黑'][spec.rim-1]+'色边 · '+hint:hint;
   if(tip.textContent!==guide)tip.textContent=guide;
  }
  function clear(){points.clear();gesture=null;aperture.classList.remove('lining');}
  function resize(){clear();cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>draw(true));}
  function locate(b,x,y){
   spec.cropX=Math.abs(b.dx)<.01?50:clamp(x/b.dx*100,0,100);
   spec.cropY=Math.abs(b.dy)<.01?50:clamp(y/b.dy*100,0,100);
  }
  function track(){
   const [p,q]=Array.from(points.values());
   const r=origin,i=gesture?gesture.b.inset:box(layout.w,layout.h).inset;
   return {x:(q?(p.x+q.x)/2:p.x)-r.left-i,y:(q?(p.y+q.y)/2:p.y)-r.top-i,
    span:q?Math.max(3,Math.hypot(p.x-q.x,p.y-q.y)):1};
  }
  function begin(){origin=aperture.getBoundingClientRect();gesture={p:track(),z:spec.zoom,b:box(layout.w,layout.h)};}
  function move(p){
   const g=gesture;
   spec.zoom=clamp(g.z*p.span/g.p.span,+slider.min,+slider.max);
   const k=spec.zoom/g.z;
   locate(box(layout.w,layout.h),p.x-(g.p.x-g.b.x)*k,p.y-(g.p.y-g.b.y)*k);
   draw();
  }
  aperture.onpointerdown=e=>{
   if(painting||!loaded||points.size>=2||e.button!==0)return;
   e.preventDefault();
   try{aperture.setPointerCapture(e.pointerId);}catch(_){return;}
   points.set(e.pointerId,e);begin();aperture.classList.add('lining');
  };
  aperture.onpointermove=e=>{
   if(!points.has(e.pointerId))return;
   points.set(e.pointerId,e);move(track());
  };
  aperture.onpointerup=aperture.onpointercancel=aperture.onlostpointercapture=e=>{
   if(!points.delete(e.pointerId))return;
   if(points.size)begin();else clear();
  };
  slider.oninput=()=>{if(loaded&&!painting){clear();spec.zoom=Number(slider.value);draw();}};
  function keyboard(e){
   if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismiss();return;}
   if(e.key==='Tab'){
    const list=Array.from(curtain.querySelectorAll('button:enabled,[tabindex="0"],input')),i=list.indexOf(document.activeElement);
    e.preventDefault();list[(i+list.length+(e.shiftKey?-1:1))%list.length].focus();return;
   }
   if(loaded&&!painting&&document.activeElement===aperture&&e.key.startsWith('Arrow')){
    e.preventDefault();const b=box(layout.w,layout.h);
    locate(b,b.x+(e.key==='ArrowRight'?6:e.key==='ArrowLeft'?-6:0),b.y+(e.key==='ArrowDown'?6:e.key==='ArrowUp'?-6:0));draw();
   }
  }
  function bake(){
   const [iw,ih]=dims(),r=layout.r,side=Math.min(options.max||2048,Math.max(iw,ih));
   const canvas=document.createElement('canvas');
   const w=canvas.width=Math.max(1,Math.round(Math.min(side,side*r))),h=canvas.height=Math.max(1,Math.round(Math.min(side,side/r)));
   const b=box(w,h),ctx=canvas.getContext('2d');
   ctx.fillStyle=colors[spec.paint];ctx.fillRect(0,0,w,h);
   ctx.translate(b.inset,b.inset);ctx.beginPath();ctx.rect(0,0,b.width,b.height);ctx.clip();
   ctx.translate(b.x+b.bw/2,b.y+b.bh/2);ctx.rotate(spec.angle*Math.PI/180);
   ctx.scale(b.k,b.k);ctx.drawImage(img,-img.naturalWidth/2,-img.naturalHeight/2);
   const jpeg=canvas.toDataURL('image/jpeg',.92).split(',')[1];
   canvas.width=canvas.height=1;
   if(!jpeg||!native.saveFrame)throw Error();
   const path=native.saveFrame(options.key||'',jpeg);
   if(!(options.key?staged:validLocal)(path))throw Error();
   return {path,w,h};
  }
  function finish(){
   if(pageBefore!==page)return close(true);
   if(!loaded||painting)return;
   clear();painting=true;done.disabled=true;tip.textContent='正在应用…';
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    let result;
    try{
     if(pageBefore!==page||options.valid&&!options.valid()){close(true);return;}
     const simple=spec.mode==='cover'&&!spec.angle&&!spec.rim;
     const reuse=simple&&spec.zoom===1&&Math.abs(layout.r-img.naturalWidth/img.naturalHeight)<.00001;
     if(!(simple&&options.editable)&&!reuse)result=bake();
    }catch(e){
     painting=false;done.disabled=false;tip.textContent='处理失败，请检查剩余空间或减少草稿附件';return;
    }
    close(false);
    options.apply(result,spec,layout.r,frame);
   }));
  }
  curtain.onclick=e=>{
   const button=e.target.closest('[data-frame]');if(!button)return;
   const k=button.dataset.frame;
   if(k==='cancel')return dismiss();
   if(!loaded||painting)return;
   if(k==='ok')return finish();
   clear();
   if(k==='reset'){frame=0;spec=Object.assign({},defaults);}
   if(k==='center'){spec.cropX=spec.cropY=50;}
   if(k==='turn'){spec.angle=(spec.angle+90)%360;spec.cropX=spec.cropY=50;}
   if(k.startsWith('shape')){frame=+k.slice(5);spec.cropX=spec.cropY=50;}
   if(k.startsWith('rim')){spec.rim=+k.slice(3);spec.paint=Math.max(0,spec.rim-1);}
   if(k.startsWith('mode')){spec.mode=+k.slice(4)?'contain':'cover';spec.zoom=1;spec.cropX=spec.cropY=50;}
   draw(true);
  };
  window.addEventListener('resize',resize);window.addEventListener('blur',clear);
  document.addEventListener('keydown',keyboard,true);
  img.onload=()=>{if(curtain.isConnected){loaded=true;done.disabled=false;draw(true);}};
  img.onerror=()=>{tip.textContent='无法读取照片，请返回更换';};
  img.src=options.src;
 }
 return {open,cancel:()=>dismiss?dismiss():false,validLocal};
})();

// Keep the evidence sent to the recognizer unchanged while a record is a draft.
// The presentation image becomes the primary photo only when the user saves.
const RecordPhoto=(()=>{
 let picking=false;
 const sources=d=>d?[d.photo,d.sourcePhoto,d.composition&&d.composition.src,d.clip&&d.clip.src,d.sound&&d.sound.src].filter(Boolean):[];
 const source=d=>({src:d.sourcePhoto||d.photo,width:d.sourceWidth||d.width,height:d.sourceHeight||d.height});
 function view(d){
  const preview=d.composition&&d.composition.src||d.photo;
  return preview?'<div class="record-image"><img class="scene" src="'+esc(preview)+'" alt="本次观察照片">'+
    '<div>'+btn('frameRecord','裁剪','', 'edit')+
    (d.composition&&preview!==source(d).src||!d.composition&&d.sourcePhoto?btn('resetRecord','恢复原图',''):'')+'</div></div>':
    btn('addRecordPhoto','添加观察照片 · 选填','pick-record','image');
 }
 function accept(item,next){
  const old=sources(data.draft);
  const update={composition:next};
  if(!data.draft.photo)Object.assign(update,{photo:item.src,width:item.width,height:item.height});
  if(!draft(update)){Studio.release([item.src,next.src]);return;}
  Studio.release(old);render(scrollY);
 }
 function open(item,added){
  const d=data.draft;
  if(page!=='edit'||!d||!item.src){if(added)Studio.release([item.src]);return;}
  Framing.open({title:'观察照片',src:item.src,valid:()=>d===data.draft,
   abort:()=>{if(added)Studio.release([item.src]);},
   apply:result=>accept(item,result?{src:result.path,width:result.w,height:result.h}:item)});
 }
 function picked(type,value){
  if(!picking||!['insert','cancel','error'].includes(type))return false;
  picking=false;if(type!=='insert')return false;
  open(JSON.parse(value),true);return true;
 }
 function act(k){
  if(page!=='edit'||!data.draft||!saveForm())return;
  const item=source(data.draft);
  if(k==='resetRecord')return accept(item,item);
  if(k==='frameRecord')return open(item,false);
  if(!native.insert)return toast('请更新安卓客户端');
  busy=true;picking=true;native.insert('photo');
 }
 function commit(record){
  const selected=record.composition;
  if(!selected)return;
  const item=source(record);
  delete record.composition;
  if(item.src===selected.src){
   delete record.sourcePhoto;delete record.sourceWidth;delete record.sourceHeight;
  }else Object.assign(record,{sourcePhoto:item.src,sourceWidth:item.width,sourceHeight:item.height});
  Object.assign(record,{photo:selected.src,width:selected.width,height:selected.height});
 }
 return {act,picked,sources,view,commit};
})();
