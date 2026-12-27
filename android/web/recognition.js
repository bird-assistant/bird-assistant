'use strict';
// One local observation draft. A manual crop and each detector box have independent choices.
const Recognition=(()=>{
 let resize, cropRequest=null, ticket=0;
 const active=d=>d.target||0;
 const choice=(d,i)=>d.confirmedTargets&&d.confirmedTargets[i];
 const selected=d=>Object.values(d.confirmedTargets||{}).filter(Boolean);
 const ranks=t=>Array.isArray(t.ranks)?t.ranks.slice(0,3).filter(r=>Array.isArray(r)&&birds[r[0]]):[];
 function marker(t,i,d){
  return `<button data-act="target:${i}" aria-label="选择第 ${i+1} 只鸟" aria-pressed="${i===active(d)}"
   style="left:${100*t.x}%;top:${100*t.y}%;width:${100*t.w}%;height:${100*t.h}%"><span style="${t.x>.85?'right:-2px;left:auto;':''}${t.y>.82?'bottom:-2px;top:auto;':''}">${i+1}</span></button>`;
 }
 function plane(d){
  return `<div class="target-frame"><img alt="所选照片" src="${esc(d.photo)}" draggable="false">
   ${(d.targets||[]).map((t,i)=>marker(t,i,d)).join('')}</div>`;
 }
 function source(d){
  const target=(d.targets||[])[active(d)];
  const what=target?(target.manual?'手动选框':target.center?'画面中央 · 未自动定位':'框内特写'):d.located===false?'定位模型不可用 · 仅参考画面中央':'未定位到鸟 · 仅参考画面中央';
  return (d.videoFrame?'视频 '+(d.videoFrame.timeUs/1e6).toFixed(3)+' 秒 · ':'')+what;
 }
 function screen(){
  const d=data.draft, list=ranks(d), targets=d.targets||[], picked=choice(d,active(d));
  const heading=picked?'已选 · '+picked.name:list.length?'可能是…':'待辨认';
  const note=!list.length?(d.ranks===null?'此设备暂时无法运行分类模型，可手动选择鸟种。':'没有可靠候选。试试手动选框，或先记下来。'):
   (list[0][1]<128?'把握较低，请核对。':'')+'分值表示模型偏好，不代表准确率。';
  const chips=targets.length>1?'<div class="targets scroller">'+targets.map((t,i)=>
    btn('target:'+i,(t.manual?'手选 ':t.center?'中央 ':'目标 ')+(i+1)+(choice(d,i)?' ✓':''),'chip'+(active(d)===i?' on':''))).join('')+'</div>':'';
  const candidates=list.map(([i,s])=>birdRow(i,'pick',birds[i][1]+' · '+(s/256*100).toFixed(1)+' 分')).join('');
  return bar('确认鸟种',circle('discard','cross','放弃草稿'))+
   `<div class="rec-layout"><section class="rec-visual">
    <div class="rec-stage">${plane(d)}</div>
    <div class="rec-tools">${circle('rec:zoom','expand','放大查看')+btn('rec:crop','手动选框','','focus')+circle('aud:open','mic','添加或对照鸟鸣')}</div>
    ${chips}</section>
   <section class="rec-info"><div class="rec-scroll">
    <small>${esc(source(d))}</small>
    <div class="rec-heading"><h2>${esc(heading)}</h2>${list.length>1?btn('lib:shortlist','对比','','compare'):''}</div>
    <small>${note}</small>${candidates}
    ${picked?btn('rec:undo','撤回本目标选择','secondary top'):''}
    ${d.sound?SoundEvidence.summary(d):''}
    ${targets[active(d)]&&targets[active(d)].manual?btn('rec:remove','移除手选框','danger top'):''}
    </div><div class="rec-actions">${btn('guide','自己查找','secondary','search')}${selected(d).length?
      btn('rec:finish','记录已选 '+selected(d).length+' 只','primary','check'):btn('unknown','待辨认','secondary')}</div></section></div>`;
 }
 function fit(stage,scale=1){
  const frame=stage.querySelector('.target-frame'),img=frame.querySelector('img');
  const w=img.naturalWidth||data.draft.width,h=img.naturalHeight||data.draft.height;
  if(!w||!h)return;
  const k=Math.min(stage.clientWidth/w,stage.clientHeight/h)*scale;
  frame.style.width=(k*w)+'px';frame.style.height=(k*h)+'px';
 }
 function mount(){
  if(resize)resize.disconnect();
  if(page!=='identify')return;
  const stage=$('.rec-stage'),image=stage.querySelector('img');
  const adjust=()=>{if(stage.isConnected)fit(stage);};
  image.onload=adjust;image.onerror=()=>toast('照片不可读，仍可手动记录');
  if(window.ResizeObserver){resize=new ResizeObserver(adjust);resize.observe(stage);}
  if(image.complete)adjust();
 }
 window.addEventListener('resize',()=>{if(page==='identify')mount();});
 function target(i){
  const t=(data.draft.targets||[])[i];
  if(t&&draft({target:i,ranks:t.ranks}))render();
 }
 function confirm(i){
  const d=data.draft;
  if(!d||!('ranks' in d)||!(page==='identify'||historyStack.some(r=>r[0]==='identify')))return false;
  const b=birds[i], choices=Object.assign({},d.confirmedTargets);
  if(b)choices[active(d)]={name:b[0],latin:b[1],box:bounds(d)};
  else delete choices[active(d)];
  if(!draft({confirmedTargets:choices}))return true;
  if(!d.sound||!b)finish();
  else{
   while(historyStack.length&&['bird','guide','identify','compare'].includes(historyStack[historyStack.length-1][0]))historyStack.pop();
   page='identify';render();SoundEvidence.act('open');
  }
  return true;
 }
 function bounds(d){
  const t=(d.targets||[])[active(d)];
  return t?{x:t.x,y:t.y,w:t.w,h:t.h,manual:!!t.manual,center:!!t.center}:null;
 }
 function finish(){
  const d=data.draft, names=Array.from(new Set(selected(d).map(x=>x.name)));
  const name=names.join('、')||'待辨认', latin=names.length===1?selected(d)[0].latin:'';
  if(!draft({name,latin,adoptedSound:false}))return;
  edit();
 }
 function edit(){
  while(historyStack.length&&['bird','guide','identify','compare','edit'].includes(historyStack[historyStack.length-1][0]))historyStack.pop();
  page='edit';render();
 }
 function enlarge(crop){
  const d=data.draft;
  if(crop&&(d.targets||[]).length>=6)return toast('已达到 6 个目标，请先移除手选框。');
  overlay.innerHTML=`<div class="rec-viewer" role="dialog" aria-modal="true" aria-label="核对原图">
   <div>${btn('close','返回','','back')}<b>${crop?'拖框选中一只鸟':'放大查看'}</b>
   ${crop?btn('rec:apply','识别',''):btn('rec:scale','放大','')}</div>
   <div class="rec-detail${crop?' rec-crop':''}">${plane(d)}</div></div>`;
  const stage=$('.rec-detail'),frame=stage.querySelector('.target-frame'),img=frame.querySelector('img');
  const redraw=()=>{if(stage.isConnected)fit(stage,Number(stage.dataset.scale)||1);};
  if(window.ResizeObserver){const observer=new ResizeObserver(()=>{if(!stage.isConnected)observer.disconnect();else redraw();});observer.observe(stage);}
  img.onload=redraw;redraw();
  if(!crop)return;
  const apply=$('[data-act="rec:apply"]');
  apply.disabled=true;
  const rect=document.createElement('i');
  frame.appendChild(rect);
  const point=e=>{
   const r=frame.getBoundingClientRect(),unit=v=>Math.min(1,Math.max(0,v));
   return [unit((e.clientX-r.left)/r.width),unit((e.clientY-r.top)/r.height)];
  };
  let origin=null;
  frame.onpointerdown=e=>{
   if(!e.isPrimary)return;
   frame.setPointerCapture(e.pointerId);origin=point(e);apply.disabled=true;rect.hidden=true;
  };
  frame.onpointermove=e=>{
   if(!origin||!e.isPrimary)return;
   const [a,b]=origin,[x,y]=point(e);
   const box={x:Math.min(a,x),y:Math.min(b,y),w:Math.abs(a-x),h:Math.abs(b-y)};
   rect.hidden=false;
   rect.style.cssText=`left:${100*box.x}%;top:${100*box.y}%;width:${100*box.w}%;height:${100*box.h}%`;
   rect.dataset.box=JSON.stringify(box);
  };
  frame.onpointerup=e=>{
   if(!origin||!e.isPrimary)return;
   frame.onpointermove(e);origin=null;
   apply.disabled=rect.offsetWidth<10||rect.offsetHeight<10;
   if(apply.disabled)toast('选框太小，请重新框选');
  };
  frame.onpointercancel=()=>{origin=null;rect.hidden=true;apply.disabled=true;};
 }
 function apply(){
  const rect=$('.rec-crop i');
  if(!rect||!rect.dataset.box||!native.classifyRegion)return toast('此版本不支持选框识别');
  closeSheet();
  cropRequest={ticket:++ticket,photo:data.draft.photo};
  busy=true;toast('正在本机识别选框…');
  native.classifyRegion(cropRequest.photo,rect.dataset.box,ticket);
 }
 function region(value){
  const r=JSON.parse(value);
  if(!cropRequest||r.ticket!==cropRequest.ticket)return;
  busy=false;
  const photo=cropRequest.photo;
  cropRequest=null;
  if(page!=='identify'||!data.draft||photo!==data.draft.photo)return;
  if(!r.target)return toast('无法读取选框，请重试');
  const d=data.draft,targets=(d.targets||[]).slice();
  // A previously confirmed centre crop must not be reassigned to the first hand-drawn box.
  if(!targets.length&&choice(d,0)){
   const w=d.width||$('.rec-stage img').naturalWidth,h=d.height||$('.rec-stage img').naturalHeight;
   const side=Math.min(w,h);
   if(!side)return toast('无法核对原图尺寸，已保留旧选择');
   targets.push({center:true,x:(w-side)/(2*w),y:(h-side)/(2*h),w:side/w,h:side/h,ranks:d.ranks});
  }
  targets.push(r.target);
  if(draft({targets,target:targets.length-1,ranks:r.target.ranks,centerRanks:targets.length===1?data.draft.ranks:data.draft.centerRanks})){toast('已添加手动选框');render();}
 }
 function act(action){
  const d=data.draft;
  if(action==='scale'){
   const stage=$('.rec-detail'),scale=stage.dataset.scale==='3'?1:3;
   stage.dataset.scale=scale;fit(stage,scale);
   const b=bounds(d)||{x:0,y:0,w:1,h:1};
   stage.scrollLeft=stage.scrollWidth*(b.x+b.w/2)-stage.clientWidth/2;
   stage.scrollTop=stage.scrollHeight*(b.y+b.h/2)-stage.clientHeight/2;
   $('[data-act="rec:scale"] span').textContent=scale===1?'放大':'还原';return;
  }
  if(action==='apply')return apply();
  closeSheet();
  if(action==='review'){
   if(saveForm()){page='identify';render();}return;
  }
  if(action==='zoom'||action==='crop')return enlarge(action==='crop');
  if(action==='finish')return finish();
  if(action==='undo'){
   const choices=Object.assign({},d.confirmedTargets);
   delete choices[active(d)];
   if(draft(Object.assign({confirmedTargets:choices},d.adoptedSound?{}:{name:'',latin:''})))render();return;
  }
  if(action==='remove'){
   const i=active(d),targets=d.targets.slice(),choices={};
   if(!targets[i].manual)return;
   targets.splice(i,1);
   targets.forEach((t,j)=>{const v=choice(d,j<i?j:j+1);if(v)choices[j]=v;});
   const change={targets,confirmedTargets:choices,target:0,ranks:targets.length?targets[0].ranks:d.centerRanks};
   if(!d.adoptedSound&&choice(d,i))Object.assign(change,{name:'',latin:''});
   if(draft(change))render();
  }
 }
 return {screen,mount,target,confirm,act,region,finish,edit};
})();
