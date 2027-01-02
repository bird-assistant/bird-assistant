'use strict';
// One local observation draft. A manual crop and each detector box have independent choices.
const Recognition=(()=>{
 let resize, cropRequest=null, ticket=0, onlineSeq=0, photoJob=null, photoError='';
 let expandedPhoto=null;
 const active=d=>d.target||0;
 const choice=(d,i)=>d.confirmedTargets&&d.confirmedTargets[i];
 const selected=d=>Object.values(d.confirmedTargets||{}).filter(Boolean);
 const ranks=t=>Array.isArray(t.ranks)?t.ranks.slice(0,3).filter(r=>Array.isArray(r)&&birds[r[0]]):[];
 const errorText=n=>({
  401:'鸟友号会话已失效，请重新连接',
  403:'当前账号或接口未开放在线照片复核',
  408:'照片上传或等待超时，请重试',
  413:'照片副本超过 6 MB 限制',
  422:'照片格式无法复核',
  429:'识别请求较忙，请稍后再试',
  503:'在线照片复核暂未就绪，可继续使用本机候选',
  504:'在线照片复核超时，请稍后重试'
 }[n]||'在线照片复核暂不可用，可继续使用本机候选');
 function hub(){
  return '<button class="rec-live" data-act="photo:live"><span><small>'+icon('focus',19)+' 本机取景</small>'+
   '<b>实时识别</b><em>跟踪 60 秒 · 可再次开启</em></span><i aria-hidden="true">'+icon('forward',24)+'</i></button>'+
   choices()+'<div class="rec-inputs" role="group" aria-label="视频、鸟鸣与手动记录">'+btn('photo:video','视频选帧','','video')+btn('photo:record','现场录音','','mic')+
   btn('photo:audio','导入录音','','storage')+btn('manual','手动记录','','edit')+'</div>'+
   FieldSession.entry()+'<div class="enc-entry-card trail-pair">'+btn('enc:open','相遇对照','','compare')+
   btn('trail:open',data.outing?'继续点数':'野外点数','','tally')+'</div>';
 }
 // Persist only the at-capture local observations. Keep the label next to the
 // numeric score so changing a later catalogue cannot silently rename evidence.
 function evidence(d){
  return {model:'MobileNet V2 · iNat Birds · 104342d2',
   groups:(d.targets&&d.targets.length?d.targets:[d]).slice(0,16).map((t,i)=>({
    kind:t.manual?'手动选框':t===d||t.center?'画面中央':'自动定位',
    name:(choice(d,i)||{}).name||'',
    results:ranks(t).map(([id,score])=>({name:birds[id][0],latin:birds[id][1],score}))
   }))};
 }
 function imported(a){
  if(!a)return '';
  const scales={relative_similarity:'相似度',dongniao_confidence:'懂鸟',birdnet_confidence:'BirdNET',mock:'示例'};
  const group=(title,rows)=>'<div><b>'+title+'</b>'+(rows.length?rows.map(c=>
   '<p><span>'+esc(c.name)+'<small>'+esc(c.scientificName)+'</small></span><b>'+scales[c.scoreType]+' '+(c.score*100).toFixed(1)+'%</b></p>').join(''):'<p>未提供候选</p>')+'</div>';
  return '<details class="rec-saved"><summary>微信识别记录 · '+(a.kind==='audio'?'鸟鸣':'照片')+(a.example?' · 示例':'')+'</summary>'+
   '<small>'+esc([a.model.name,a.model.revision].filter(Boolean).join(' · '))+'。保留当时的候选分值，不能视作识别准确率。</small>'+
   group('整条观察',a.candidates)+a.subjects.map((s,i)=>group('区域 '+(i+1),s.candidates)).join('')+'</details>';
 }
 function saved(record){
  const ev=record.identification,history=imported(record.wechatResult);
  if(!ev||!ev.groups)return history;
  return history+'<details class="rec-saved"><summary>回看本机识别 · '+ev.groups.length+' 个区域</summary>'+
   '<small>记录时的候选与当时选择。分值表示模型偏好，不代表准确率。手动修改鸟名不会更改这份记录。</small>'+
   ev.groups.map((g,i)=>'<div><b>'+(i+1)+' · '+esc(g.kind)+'</b><small>'+esc(g.name?'当时选择 · '+g.name:'当时未选择')+'</small>'+
   (g.results.length?g.results.map(x=>'<p><span>'+esc(x.name)+'<small>'+esc(x.latin)+'</small></span><b>'+(100*x.score/256).toFixed(1)+' 分</b></p>').join(''):'<p>没有可用候选</p>')+
   '</div>').join('')+'<small>'+esc(ev.model)+'</small></details>';
 }
 function candidate(i,score){
  const b=birds[i],name=b[0],image=birdPhoto(b[1]),meta=b[4]||{};
  const field=[meta.habitat,meta.diet].filter(Boolean).join(' · ');
  return '<div class="rec-option"><button class="cell" data-act="pick:'+i+'" aria-label="选择候选 '+esc(name)+'">'+
   (image?'<img decoding="async" loading="lazy" alt="" src="'+esc(image)+'">':'<span class="rec-plain">'+icon('leaf')+'</span>')+
   '<span class="body">'+esc(name)+'<small>'+esc(b[1])+'</small>'+(field?'<small>'+esc(field)+'</small>':'')+'</span>'+
   '<span class="rec-score">'+(score*100/256).toFixed(1)+' 分<i aria-hidden="true" style="--value:'+Math.max(0,Math.min(100,score*100/256))+'%"></i></span></button>'+
   '<button data-act="bird:'+i+'" aria-label="查看'+esc(name)+'的资料">图鉴</button></div>';
 }
 function cloudCandidates(res){
  if(!res)return [];
  const direct=Array.isArray(res.candidates)?res.candidates:[];
  if(direct.length)return direct.slice(0,3);
  const out=[], seen=new Set();
  for(const s of (Array.isArray(res.subjects)?res.subjects:[])){
   for(const c of (Array.isArray(s.candidates)?s.candidates:[])){
    const key=c.latin||c.name;
    if(!key||seen.has(key))continue;
    seen.add(key);out.push(c);
    if(out.length>=3)return out;
   }
  }
  return out;
 }
 function cloudScore(c){
  const scale=c.type==='dongniao_confidence'?'懂鸟':c.type==='relative_similarity'?'相似度':'云端';
  const pct=typeof c.score==='number'?' '+(c.score*100).toFixed(1)+'%':'';
  return [c.latin,scale+pct].filter(Boolean).join(' · ');
 }
 function cloudSection(d){
  if(photoJob&&photoJob.photo===d.photo){
   return '<div class="rec-cloud"><small>在线照片复核</small><p role="status" class="review-in-flight">正在上传去元数据副本复核…</p>'+
    btn('rec:stop','停止等待','secondary')+'</div>';
  }
  if(d.onlinePhoto){
   const list=cloudCandidates(d.onlinePhoto);
   const rows=list.length?list.map((c,idx)=>row('rec:cloudPick,'+idx,c.name,cloudScore(c))).join(''):
    '<small>云端未给出可靠候选，请结合本机结果或手动查找。</small>';
   const unsure=d.onlinePhoto.state!=='candidate'&&list.length;
   const group=unsure?'<details class="rec-weak"><summary>暂无可靠结果 · 人工复核</summary>'+rows+'</details>':rows;
   return `<div class="rec-cloud"><small>在线复核 · ${esc(d.onlinePhoto.model||'云端模型')}</small>${group}`+
    '<small>在线复核使用整张照片。请核对当前选框，轻点候选可设为当前目标。</small>'+
    (photoError?'<small class="rec-err">'+esc(photoError)+'</small>':'')+
    btn('rec:cloud','重新在线复核','secondary top')+'</div>';
  }
  return (photoError?'<small class="rec-err">'+esc(photoError)+'</small>':'')+
   btn('rec:cloud','在线照片复核（可选）','secondary top','image');
 }
 function marker(t,i,d){
  return `<button data-act="target:${i}" aria-label="选择第 ${i+1} 只鸟" aria-pressed="${i===active(d)}"
   style="left:${100*t.x}%;top:${100*t.y}%;width:${100*t.w}%;height:${100*t.h}%"><span hidden>${i+1}</span></button>`;
 }
 function plane(d){
  return `<div class="target-frame"><img decoding="async" fetchpriority="high" alt="所选照片" src="${esc(d.photo)}" draggable="false">
   ${(d.targets||[]).map((t,i)=>marker(t,i,d)).join('')}</div>`;
 }
 function source(d){
  const target=(d.targets||[])[active(d)];
  const what=target?(target.manual?'手动选框':target.center?'画面中央 · 未自动定位':'框内特写'):d.located===false?'定位模型不可用 · 仅参考画面中央':'未定位到鸟 · 仅参考画面中央';
  return (d.videoFrame?'视频 '+(d.videoFrame.timeUs/1e6).toFixed(3)+' 秒 · ':'')+what;
 }
 // Review every crop without repeatedly opening the observation form.
 // A select remains undecided until the user actively chooses a species.
 function board(){
  const d=data.draft,ts=d?.targets||[];
  if(page!=='identify'||!ts.length)return;
  sheet('同框核对','逐个检查目标。可以跳过看不清的鸟，再回照片手动选框。分值不是准确率。',
   '<div class="scope-grid">'+ts.map((t,i)=>{
    const pick=choice(d,i),low=t.center&&!(ranks(t)[0]?.[1]>=128);
    return '<section class="scope-row"><button data-act="rec:inspect,'+i+'" aria-label="回到目标 '+(i+1)+'"><canvas></canvas>'+
     '<span>目标 '+(i+1)+' · '+(t.center?'中央':t.manual?'手选':'自动')+' '+icon('right',14)+'</span></button>'+
     '<select aria-label="目标 '+(i+1)+' 的鸟种">'+(pick?'<option value="keep">已选 · '+esc(pick.name)+'</option>':'')+
     '<option value="">'+(pick?'撤回选择':low?'低把握 · 跳过':'待核对')+'</option>'+
     ranks(t).map(([j,r])=>'<option value="'+j+'">'+esc(birds[j][0])+' · '+(100*r/256).toFixed(1)+' 分</option>').join('')+'</select></section>';
   }).join('')+'</div><small class="scope-msg" role="status"></small>'+btn('rec:collect','确认选择，填写观察','primary top','check'));
  const host=$('.scope-grid'),msg=$('.scope-msg'),image=$('.rec-stage img'),save=$('[data-act="rec:collect"]');
  function choices(){
   const keep={};
   host.querySelectorAll('select').forEach((el,i)=>{
    const v=el.value;
    if(v==='keep')keep[i]=choice(d,i);
    else if(v!==''&&ranks(ts[i]).some(([id])=>String(id)===v)){
     const [name,latin]=birds[+v],{x,y,w,h,manual,center}=ts[i];
     keep[i]={name,latin,box:{x,y,w,h,manual:!!manual,center:!!center}};
    }
    el.closest('section').classList.toggle('chosen',!!keep[i]);
   });
   return keep;
  }
  function update(){
   const n=Object.keys(choices()).length;
   msg.textContent='已选 '+n+' / '+ts.length+' · 只记录已选目标。关闭将放弃这里的修改。';
   save.disabled=!n;
  }
  function paint(){
   if(!host.isConnected||!image?.naturalWidth)return;
   host.querySelectorAll('canvas').forEach((canvas,i)=>{
    const {x,y,w,h}=ts[i],width=image.naturalWidth,height=image.naturalHeight;
    const sw=w*width,sh=h*height,scale=Math.min(420/sw,320/sh);
    canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
    canvas.getContext('2d').drawImage(image,x*width,y*height,sw,sh,0,0,canvas.width,canvas.height);
   });
  }
  if(image?.complete)paint();else image?.addEventListener('load',paint,{once:true});
  host.onchange=update;update();
  // Store an explicit selection in a single draft write. Do not infer a name from a score.
  host.collect=()=>{
   if(d!==data.draft||page!=='identify'){closeSheet();return toast('照片已变化，请重新选择。');}
   const confirmedTargets=choices(),rows=Object.values(confirmedTargets);
   if(!rows.length)return;
   const kinds=[...new Set(rows.map(r=>r.name))];
   if(!draft({confirmedTargets,name:kinds.join('、'),latin:kinds.length===1?rows[0].latin:'',adoptedSound:false}))return;
   closeSheet();edit();
  };
 }
 // Search the very same ordered list used by the classifier and the field guide.
 // Keep names in this sheet only. Opening it never modifies the draft or starts a request.
 function coverage(){
  sheet('本机照片识别范围','离线模型支持 964 种鸟。其他鸟种也可以从图鉴手动记录。鸟鸣使用独立的在线模型。',
   '<div class="range-query"><input id="range-name" type="search" aria-label="查鸟名或学名" maxlength="80" placeholder="搜中文名、英文名或学名" autocomplete="off">'+
   '<small role="status"></small><div class="range-list"></div></div>');
  const field=$('#range-name'),box=$('.range-list'),status=$('.range-query small');
  const labels=birds.map(b=>b.slice(0,3).join(' ').toLowerCase());
  function show(){
   const q=field.value.trim().toLowerCase(),matches=[];
   if(q)labels.forEach((v,i)=>{if(v.includes(q))matches.push(i);});
   matches.sort((a,b)=>Number(birds[b].slice(0,3).some(s=>String(s).toLowerCase()===q))-
    Number(birds[a].slice(0,3).some(s=>String(s).toLowerCase()===q)));
   const ids=q?matches.slice(0,24):ranks(page==='identify'?data.draft||{}:{}).map(r=>r[0]);
   status.textContent=!q?(ids.length?'本次候选 · 点鸟名核对图鉴':'图鉴共 '+birds.length+' 种 · 仅在本机查询'):
    !ids.length?'图鉴中未找到，可换个名字或先记为待辨认。':'找到 '+matches.length+' 种'+(matches.length>24?' · 显示前 24 种，请补充关键词':' · 点鸟名核对图鉴');
   box.innerHTML=ids.map(i=>'<button data-act="rec:lookup,'+i+'"><span>'+esc(birds[i][0])+'<small>'+esc(birds[i][1])+
    '</small></span><b class="'+(i<964?'covered':'')+'">'+(i<964?'可离线比对':'仅手动记录')+'</b></button>').join('');
   box.scrollTop=0;
  }
  field.oninput=show;show();
 }
 function screen(){
  const d=data.draft, list=ranks(d), targets=d.targets||[], picked=choice(d,active(d));
  // The centre crop can return a large score for photos with no bird at all.
  const center=!targets.length||targets[active(d)]&&targets[active(d)].center;
  const weakCenter=!picked&&list.length&&center;
  const close=list.length>1&&list[0][1]-list[1][1]<26;
  const compare=list.length>1?btn('lib:shortlist','对比','','compare'):'';
  const heading=weakCenter?'待辨认':picked?'已选 · '+picked.name:list.length?'可能是…':'待辨认';
  const note=weakCenter?'未确认画面中有鸟。请手动框住鸟，或先保存为待辨认。':!list.length?(d.ranks===null?'此设备暂时无法运行分类模型，可手动选择鸟种。':'没有可靠候选。试试手动选框，或先记下来。'):
   (list[0][1]<128?'把握较低，请核对。':'')+(close?'前两种分值接近，建议对比。':'')+'分值表示模型偏好，不代表准确率。';
  const chips=targets.length>1?'<div class="targets scroller">'+targets.map((t,i)=>
    btn('target:'+i,(t.manual?'手选 ':t.center?'中央 ':'目标 ')+(i+1)+(choice(d,i)?' ✓':''),'chip'+(active(d)===i?' on':''))).join('')+'</div>':'';
  const candidates=list.map(([i,s])=>candidate(i,s)).join('');
  return bar('确认鸟种',circle('discard','cross','放弃草稿'))+
   `<div class="rec-layout"><section class="rec-visual">
    <div class="rec-stage">${plane(d)}</div>
    <div class="rec-tools">${circle('rec:zoom','expand','放大查看')+circle('lens:open','lens','观羽镜 · 拖动放大与图鉴对照')+btn('rec:crop','手动选框','','focus')+(targets.length>1?btn('rec:board','同框核对','','list'):'')+circle('aud:open','mic','添加或对照鸟鸣')}</div>
    ${chips}</section>
   <section class="rec-info">
    <div class="rec-heading"><h2>${esc(heading)}</h2>${weakCenter?'':compare}
     <button data-act="rec:results" aria-controls="rec-list" aria-pressed="false"><span>展开列表</span>${icon('right',16)}</button>
    </div>
    <div class="rec-scroll" id="rec-list">
    <small class="rec-source" role="status">${esc(source(d))}${targets.length>1?' · 已选 '+selected(d).length+' / '+targets.length:''}</small>
    <small>${note}</small>${weakCenter?'<details class="rec-weak"><summary>查看中央裁切候选</summary><small>仅参考画面中央，分值不代表准确率。</small>'+candidates+compare+'</details>':candidates}
    ${btn('rec:range','查本机识别范围','range-check','search')}
    ${picked?btn('rec:undo','撤回本目标选择','secondary top'):''}
    ${d.sound?SoundEvidence.summary(d):''}
    <div class="rec-checks" role="group" aria-label="更多识别工具">
     ${btn('fa:open','千问看图笔记 · 先预览','secondary top','quill')}
     <div class="cloud-slot" aria-live="polite">${cloudSection(d)}</div>
     ${btn('enc:fromIdentify','加入相遇对照（多图/图声复核）','secondary top','compare')}
    </div>
    ${targets[active(d)]&&targets[active(d)].manual?btn('rec:remove','移除手选框','danger top'):''}
    </div><div class="rec-actions">${btn('guide','自己查找','secondary','search')}${selected(d).length?
      btn('rec:finish','记录已选 '+selected(d).length+' 只','primary','check'):btn('unknown','暂记为待辨认','secondary')}</div></section></div>`;
 }
 function fit(stage,scale=1){
  const frame=stage.querySelector('.target-frame'),img=frame.querySelector('img');
  const w=img.naturalWidth||data.draft.width,h=img.naturalHeight||data.draft.height;
  if(!w||!h)return;
  // Keep the controls next to a wide photo. The flex limit still protects the results on tall photos.
  if(stage.classList.contains('rec-stage')&&stage.clientWidth){
   const column=stage.parentElement;
   const toolbar=column.querySelector('.rec-tools'),width=toolbar.clientWidth;
   toolbar.classList.toggle('compact',width<356);
   toolbar.classList.toggle('tight',width<260);
   const tools=Array.from(column.children).reduce((sum,node)=>sum+(node===stage?0:node.offsetHeight),0);
   column.style.setProperty('--photo-cap',Math.ceil(stage.clientWidth*h/w+tools)+'px');
   const floor=Math.min(106,innerHeight*.18,stage.clientWidth*h/w);
   column.style.setProperty('--photo-floor',Math.ceil(floor+tools)+'px');
  }
  const k=Math.min(stage.clientWidth/w,stage.clientHeight/h)*scale;
  frame.style.width=(k*w)+'px';frame.style.height=(k*h)+'px';
  if(!stage.classList.contains('rec-stage'))return;
  placeNumbers(frame,k*w,k*h);
 }
 // Use the normalized button bounds in both confirmation and multi-photo review.
 function placeNumbers(frame,fw=frame.clientWidth,fh=frame.clientHeight){
  if(!fw||!fh)return;
  const clamp=(v,max,size)=>Math.max(3,Math.min(v,max-size-3));
  const size=Math.min(19,Math.max(13,Math.floor(Math.min(fw,fh)/5))),gap=3;
  const boxes=Array.from(frame.querySelectorAll('button'),button=>{
   const s=button.style,x=parseFloat(s.left)*fw/100,y=parseFloat(s.top)*fh/100;
   return {x,y,r:x+parseFloat(s.width)*fw/100,b:y+parseFloat(s.height)*fh/100,badge:button.querySelector('span')};
  });
  const occupied=boxes.slice();
  for(const {x,y,r,b,badge} of boxes){
   const positions=[[x,y-size-gap],[x,b+gap],[r+gap,y],[x-size-gap,y],
     [r-size,y-size-gap],[r-size,b+gap],[r+gap,b-size],[x-size-gap,b-size]];
   badge.hidden=true;
   for(const [px,py] of positions){
    const left=clamp(px,fw,size),top=clamp(py,fh,size);
    if(fw<size+6||fh<size+6||occupied.some(t=>left<t.r+1&&left+size+1>t.x&&top<t.b+1&&top+size+1>t.y))continue;
    badge.style.setProperty('--badge-size',size+'px');
    badge.style.left=(left-x-1)+'px';badge.style.top=(top-y-1)+'px';
    occupied.push({x:left,y:top,r:left+size,b:top+size});
    badge.hidden=false;
    break;
   }
   // If there is no free margin, the numbered target picker remains available.
  }
 }
 function resultControl(){
  const toggle=$('[data-act="rec:results"]'),expanded=expandedPhoto===data.draft.photo;
  $('.rec-layout').classList.toggle('rec-more',expanded);
  toggle.setAttribute('aria-pressed',expanded);
  toggle.querySelector('span').textContent=expanded?'收起列表':'展开列表';
  // A short scroll on some WebViews still produces a synthetic click.
  let start,dragged=false;
  toggle.onpointerdown=e=>{start=[e.clientX,e.clientY];dragged=false;};
  const track=e=>{
   if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>7)dragged=true;
  };
  toggle.onpointermove=track;
  toggle.onpointerup=e=>{track(e);start=null;};
  toggle.onpointercancel=()=>{start=null;dragged=true;};
  toggle.onclick=e=>{if(e.detail&&dragged){e.preventDefault();e.stopPropagation();}};
 }
 function mount(){
  if(resize)resize.disconnect();
  if(page!=='identify'){expandedPhoto=null;return;}
  const stage=$('.rec-stage');
  if(!stage)return;
  if(expandedPhoto!==data.draft.photo)expandedPhoto=null;
  resultControl();
  for(const button of document.querySelectorAll('.rec-tools button:not(.round)')){
   button.setAttribute('aria-label',button.textContent.trim());
   button.title=button.textContent.trim();
  }
  const image=stage.querySelector('img');
  if(!image)return;
  const adjust=()=>{if(stage.isConnected)fit(stage);};
  image.onload=()=>{stage.classList.remove('rec-loading');adjust();};
  image.onerror=()=>{
   if(!stage.isConnected||stage.classList.contains('rec-failed'))return;
   stage.classList.remove('rec-loading');stage.classList.add('rec-failed');
   toast('照片不可读，仍可手动记录');
  };
  if(!image.complete)stage.classList.add('rec-loading');
  if(window.ResizeObserver){
   resize=new ResizeObserver(adjust);
   resize.observe(stage);resize.observe($('.rec-tools'));
  }
  if(image.complete){if(image.naturalWidth)adjust();else image.onerror();}
  for(const chip of document.querySelectorAll('.rec-visual .targets button'))chip.setAttribute('aria-pressed',chip.classList.contains('on'));
 }
 window.addEventListener('resize',()=>{if(page==='identify')mount();});
 function target(i){
  const t=(data.draft.targets||[])[i];
  if(!t||i===active(data.draft)||!draft({target:i,ranks:t.ranks}))return;
  // Preserve the decoded full-resolution image, the stage observer and chip scroll.
  const stage=$('.rec-stage');
  if(!stage)return render();
  const part=document.createElement('template');
  part.innerHTML=screen();
  $('.rec-info').replaceWith(part.content.querySelector('.rec-info'));
  resultControl();
  for(const el of stage.querySelectorAll('button'))el.setAttribute('aria-pressed',el.dataset.act==='target:'+i);
  for(const el of document.querySelectorAll('.rec-visual .targets button')){
   const on=el.dataset.act==='target:'+i;
   el.classList.toggle('on',on);el.setAttribute('aria-pressed',on);
   if(on)el.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  const panel=$('.rec-scroll');
  if(!Motion.less()&&panel.animate)Motion.playEffect(panel,[{opacity:.6,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:150,easing:'ease-out'});
 }
 function updateCloud(){
  const node=page==='identify'&&$('.cloud-slot');
  if(node&&data.draft)node.innerHTML=cloudSection(data.draft);
 }
 function pendingTarget(d){
  const list=d.targets||[];
  if(list.length<2)return -1;
  for(let k=1;k<=list.length;k++){
   const i=(active(d)+k)%list.length;
   if(!choice(d,i))return i;
  }
  return -1;
 }
 function reviewAction(d){
  const next=pendingTarget(d),n=(d.targets||[]).length;
  if(n<2)return btn('rec:review','回到照片核对','secondary top','focus');
  return '<div class="review-progress"><b>画面中的鸟 · 已选 '+selected(d).length+' / '+n+'</b>'+
   '<small>'+esc(selected(d).map(c=>c.name).join(' · ')||'只需核对想记录的目标')+'</small>'+
   '<div class="creek-pair">'+btn('rec:review','核对照片','secondary','focus')+
   (next<0?'<small>全部已选</small>':btn('rec:next','核对目标 '+(next+1),'primary','right'))+'</div></div>';
 }
 function confirmNamed(name,latin){
  const d=data.draft;
  if(!d||!('ranks' in d)||!(page==='identify'||historyStack.some(r=>r[0]==='identify')))return false;
  const choices=Object.assign({},d.confirmedTargets);
  if(name)choices[active(d)]={name,latin:latin||'',box:bounds(d)};
  else delete choices[active(d)];
  if(!draft({confirmedTargets:choices}))return true;
  if(!d.sound||!name)finish();
  else{
   while(historyStack.length&&['bird','guide','identify','compare'].includes(historyStack[historyStack.length-1][0]))historyStack.pop();
   page='identify';render();SoundEvidence.act('open');
  }
  return true;
 }
 function confirm(i){
  const b=birds[i];
  return confirmNamed(b?b[0]:'',b?b[1]:'');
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
 function askCloud(){
  const d=data.draft;
  if(!d||!d.photo)return;
  if(photoJob&&photoJob.photo===d.photo)return toast('正在等待在线复核返回…');
  if(!native.recognizeOnline)return toast('当前环境暂不支持在线复核');
  if(!online){
   return sheet('在线照片复核需先联网','本机识别可离线完成。如需调用服务端照片复核，请先允许本次联网并连接鸟友号。',
    btn('chat','前往联网设置','primary'));
  }
  if(!SocialUI.own()){
   return sheet('需要连接鸟友号','在线照片复核需使用已连接的鸟友号会话，仅上传当前观察照片的去元数据副本。连接后可通过「继续上次的记录」回到本草稿。',
    btn('so:account','连接鸟友号','primary'));
  }
  sheet('上传当前照片在线复核？',
   '仅上传当前这张已移除定位与相机元数据的照片副本至识别网关（可能调用懂鸟），不上传笔记、地点或其他照片。本机候选与已确认目标都会保留。',
   btn('rec:cloudGo','确认上传复核','primary'));
 }
 function startCloud(){
  const d=data.draft;
  if(!d||!d.photo||!online||!SocialUI.own()||!native.recognizeOnline)return;
  const id=++onlineSeq*2-1;
  photoJob={ticket:id,photo:d.photo,owner:SocialUI.memberId()};
  photoError='';
  toast('正在上传去元数据照片复核…');
  updateCloud();
  waitingTime($('.review-in-flight'));
  try{native.recognizeOnline('photo',JSON.stringify({photo:d.photo}),id);}
  catch{onlineResult('onlineRec'+id,'{}');}
 }
 function onlineResult(type,value){
  if(!photoJob||type!=='onlineRec'+photoJob.ticket)return false;
  const job=photoJob;
  photoJob=null;
  if(job.owner!==SocialUI.memberId()||!online){photoError='已停止在线复核，本机候选保留。';updateCloud();return true;}
  let res={};
  try{res=JSON.parse(value);}catch{}
  if(res.error===401){SocialUI.expire();return true;}
  const d=data.draft;
  if(!d||d.photo!==job.photo){
   toast('照片草稿已变化，已忽略本次在线结果');
   return true;
  }
  if(res.error||!res.result){
   photoError=res.message||errorText(res.error||0);
   toast(photoError);
   updateCloud();
   return true;
  }
  const r=res.result;
  const onlinePhoto={
   model:r.model||'云端模型',
   state:r.state==='candidate'?'candidate':'unknown',
   analysisId:r.analysisId||'',
   candidates:Array.isArray(r.candidates)?r.candidates.slice(0,3):[],
   subjects:Array.isArray(r.subjects)?r.subjects.slice(0,6):[]
  };
  photoError='';
  if(draft({onlinePhoto})){
   const list=cloudCandidates(onlinePhoto);
   toast(list.length&&onlinePhoto.state==='candidate'?'在线复核已返回候选，请核对':'云端未给出可靠候选');
   updateCloud();
  }
  return true;
 }
 function cancelOnline(){photoJob=null;photoError='';}
 function enlarge(crop){
  const d=data.draft;
  if(crop&&(d.targets||[]).length>=6)return toast('已达到 6 个目标，请先移除手选框。');
  document.body.classList.add('hasSheet');
  overlay.innerHTML=`<div class="rec-viewer" role="dialog" aria-modal="true" aria-label="核对原图">
   <div>${btn('close','返回','','back')}<b>${crop?'拖框选中一只鸟':'放大查看'}</b>
   ${crop?btn('rec:apply','识别',''):btn('rec:scale','放大','')}</div>
   <div class="rec-detail${crop?' rec-crop':''}">${plane(d)}</div></div>`;
  const stage=$('.rec-detail'),frame=stage.querySelector('.target-frame'),img=frame.querySelector('img');
  const redraw=()=>{if(stage.isConnected)fit(stage,Number(stage.dataset.scale)||1);};
  if(window.ResizeObserver){const observer=new ResizeObserver(()=>{if(!stage.isConnected)observer.disconnect();else redraw();});observer.observe(stage);}
  img.onload=redraw;redraw();
  if(!crop)return gestures(stage,frame);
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
 // Keep the same pixel under the fingers during a pinch, even in the letterbox.
 function gestures(stage,frame){
  let points=new Map(),last=null,tap=null,origin=null,moved=false;
  const scale=()=>+stage.dataset.scale||1;
  const mid=()=>{
   const [a,b]=Array.from(points.values());
   if(!a)return null;
   if(!b)return {...a,d:0};
   return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(b.x-a.x,b.y-a.y)};
  };
  function zoom(previous,next,z){
   const old=frame.getBoundingClientRect();
   if(!old.width||!old.height)return;
   const u=(previous.x-old.left)/old.width,v=(previous.y-old.top)/old.height;
   z=Math.max(1,Math.min(6,z));
   if(z!==scale()){
    stage.dataset.scale=z;fit(stage,z);
    $('[data-act="rec:scale"] span').textContent=z>1?'还原':'放大';
   }
   const r=frame.getBoundingClientRect();
   stage.scrollLeft+=r.left+u*r.width-next.x;
   stage.scrollTop+=r.top+v*r.height-next.y;
  }
  stage.onpointerdown=e=>{
   if(points.size>=2)return;
   stage.setPointerCapture(e.pointerId);
   points.set(e.pointerId,{x:e.clientX,y:e.clientY});last=mid();
   if(points.size===1){origin=last;moved=false;}
   else{moved=true;tap=null;}
  };
  stage.onpointermove=e=>{
   if(!points.has(e.pointerId))return;
   points.set(e.pointerId,{x:e.clientX,y:e.clientY});
   const m=mid();
   if(Math.hypot(m.x-origin.x,m.y-origin.y)>6)moved=true;
   if(moved)zoom(last,m,scale()*(last.d&&m.d?m.d/last.d:1));
   last=m;
  };
  stage.onpointerup=stage.onpointercancel=e=>{
   if(!points.delete(e.pointerId))return;
   if(!moved&&e.type==='pointerup'){
    const now=performance.now();
    if(tap&&now-tap.t<320&&Math.hypot(last.x-tap.x,last.y-tap.y)<34){
     zoom(last,last,scale()>1?1:3);tap=null;
    }else tap={...last,t:now};
   }
   last=mid();
  };
 }
 function apply(){
  const rect=$('.rec-crop i');
  if(!rect||!rect.dataset.box||!native.classifyRegion)return toast('此版本不支持选框识别');
  closeSheet();
  requestBox(rect.dataset.box);
 }
 function requestBox(box){
  if(page!=='identify'||!data.draft?.photo||busy||!native.classifyRegion||(data.draft.targets||[]).length>=6)return;
  cropRequest={ticket:++ticket,photo:data.draft.photo};
  busy=true;toast('正在本机识别选框…');
  try{native.classifyRegion(cropRequest.photo,box,ticket);}
  catch{busy=false;cropRequest=null;toast('未能识别选框，已保留原图与选择');}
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
  const [key,arg]=action.split(',');
  if(key==='range')return coverage();
  if(key==='lookup'){
   if(!$('.range-query')||!/^\d+$/.test(arg)||!birds[+arg])return;
   closeSheet();return window.act('bird:'+arg);
  }
  if(key==='board')return board();
  if(key==='collect')return $('.scope-grid')?.collect();
  if(key==='inspect'){closeSheet();return target(+arg);}
  if(key==='results'){
   expandedPhoto=expandedPhoto===d.photo?null:d.photo;
   resultControl();
   return;
  }
  if(key==='scale'){
   const stage=$('.rec-detail'),scale=Number(stage.dataset.scale)>1?1:3;
   stage.dataset.scale=scale;fit(stage,scale);
   const b=bounds(d)||{x:0,y:0,w:1,h:1};
   stage.scrollLeft=stage.scrollWidth*(b.x+b.w/2)-stage.clientWidth/2;
   stage.scrollTop=stage.scrollHeight*(b.y+b.h/2)-stage.clientHeight/2;
   $('[data-act="rec:scale"] span').textContent=scale===1?'放大':'还原';return;
  }
  if(key==='match'&&$('.scope-confirm')?.source!==d){closeSheet();return toast('照片已变化，请重新核对。');}
  if(key==='apply')return apply();
  closeSheet();
  if(key==='cloud')return askCloud();
  if(key==='cloudGo')return startCloud();
  if(key==='stop'){cancelOnline();updateCloud();return toast('已停止等待。已发送的复核可能仍会完成。');}
  if(key==='cloudPick'&&d.targets?.length>1){
   const candidate=cloudCandidates(d.onlinePhoto)[Number(arg)];
   if(!candidate)return;
   const panel=active(d);
   sheet('把整图候选用于目标 '+(panel+1)+'？','在线复核使用整张照片，候选可能来自另一只鸟。请检查下方选框再决定。',
    '<div class="scope-confirm"></div>'+btn('rec:match,'+arg,'确认是'+candidate.name,'primary top'));
   const copy=$('.scope-confirm');
   const img=$('.rec-stage img'),canvas=document.createElement('canvas');
   const {x,y,w,h}=d.targets[panel];
   if(!img?.naturalWidth)return closeSheet();
   const sw=img.naturalWidth*w,sh=img.naturalHeight*h,scale=Math.min(600/sw,400/sh);
   canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
   canvas.getContext('2d').drawImage(img,x*img.naturalWidth,y*img.naturalHeight,sw,sh,0,0,canvas.width,canvas.height);
   copy.appendChild(canvas);copy.source=d;
   return;
  }
  if(key==='cloudPick'||key==='match'){
   const c=cloudCandidates(d&&d.onlinePhoto)[Number(arg)];
   if(!c)return;
   const idx=birds.findIndex(b=>(c.latin&&b[1]===c.latin)||b[0]===c.name);
   if(idx>=0)confirm(idx);else confirmNamed(c.name,c.latin);
   return;
  }
  if(key==='next'&&page==='edit'){
   if(!saveForm())return;
   const item=data.draft,n=pendingTarget(item);
   if(n<0||!draft({target:n,ranks:item.targets[n].ranks}))return;
   page='identify';render();
   const chip=$('.rec-visual .targets .on');
   if(chip)chip.scrollIntoView({block:'nearest',inline:'nearest'});
   return;
  }
  if(key==='review'){
   if(saveForm()){page='identify';render();}return;
  }
  if(key==='zoom'||key==='crop')return enlarge(key==='crop');
  if(key==='finish')return finish();
  if(key==='undo'){
   const choices=Object.assign({},d.confirmedTargets);
   delete choices[active(d)];
   if(draft(Object.assign({confirmedTargets:choices},d.adoptedSound?{}:{name:'',latin:''})))render();return;
  }
  if(key==='remove'){
   const i=active(d),targets=d.targets.slice(),choices={};
   if(!targets[i].manual)return;
   targets.splice(i,1);
   targets.forEach((t,j)=>{const v=choice(d,j<i?j:j+1);if(v)choices[j]=v;});
   const change={targets,confirmedTargets:choices,target:0,ranks:targets.length?targets[0].ranks:d.centerRanks};
   if(!d.adoptedSound&&choice(d,i))Object.assign(change,{name:'',latin:''});
   if(draft(change))render();
  }
 }
 return {placeNumbers,requestBox,reviewAction,hub,evidence,saved,screen,mount,target,confirm,act,region,finish,edit,onlineResult,cancelOnline};
})();
