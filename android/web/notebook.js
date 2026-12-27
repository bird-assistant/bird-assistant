'use strict';
// Free notes live beside the observation index. Sharing starts with a local preview.
const Notebook=(()=>{
 const rows=()=>data.memos||[],byKey=id=>rows().find(r=>r.id===id);
 const clamp=(v,a,b)=>Math.min(Math.max(v,a),Math.max(a,b));
 const title=n=>n.title.trim()||Array.from(n.body.trim().split('\n')[0]).slice(0,24).join('')||'无标题';
 let mapNote=null;
 let tag='',folder='',query='',tab='all',edit=null,changed=false,timer=0,drag=null,pose={},preferred={},anchor={},ignore=false,raf;
 const badge=document.createElement('button');
 badge.id='warbler';badge.hidden=true;badge.setAttribute('aria-label','打开随手记');
 badge.innerHTML='<img alt="" src="warbler.png" draggable="false">';
 document.body.appendChild(badge);
 const qmatch=(...values)=>values.join(' ').toLowerCase().includes(query.trim().toLowerCase());
 function folders(){
  return Array.from(new Set(rows().filter(n=>!n.removed&&n.folder).map(n=>n.folder))).sort((a,b)=>a.localeCompare(b,'zh'));
 }
 const tags=n=>(n.tags||'').split(/[\s,，、#＃;；]+/).filter(Boolean);
 function available(){
  const all=new Set();
  rows().filter(n=>!n.removed&&(!folder||folder===n.folder)&&(tab!=='fav'||n.pin)).forEach(n=>tags(n).forEach(t=>all.add(t)));
  return Array.from(all);
 }
 function groups(){
  if(tab==='bin')return '';
  const names=folders();
  if(!names.includes(folder))folder='';
  const list=available();
  if(!list.includes(tag))tag='';
  if(!names.length&&!list.length)return '';
  return '<div class="memo-folders">'+['',...names].map((name,i)=>
   '<button data-act="memo:folder,'+i+'" aria-pressed="'+(!tag&&folder===name)+'">'+esc(name||(names.length?'全部文件夹':'全部标签'))+'</button>').join('')+
   list.map((t,i)=>'<button data-act="memo:tag,'+i+'" aria-pressed="'+(tag===t)+'"># '+esc(t)+'</button>').join('')+'</div>';
 }
 function refresh(){
  if(!$('#memoResults'))return;
  $('#memoGroups').innerHTML=groups();
  $('#memoResults').innerHTML=contents();
 }
 function contents(){
  const free=rows().filter(n=>!!n.removed===(tab==='bin')&&(tab!=='fav'||n.pin)&&(!folder||tab==='bin'||folder===n.folder)&&(!tag||tags(n).includes(tag))&&qmatch(n.folder,n.title,n.body,n.tags,(byId(n.link)||{}).name,n.location&&n.location.name))
   .sort((a,b)=>Number(!!b.pin)-Number(!!a.pin)||b.time-a.time);
  let html=free.map(n=>{
   const link=n.link&&((byId(n.link)||{}).name||'记录已移除');
   return '<div class="memo-entry"><button class="field-note memo-card'+(n.pin?' pinned':'')+'" data-act="memo:'+(n.removed?'trash,':'open,')+n.id+'">'+
    '<small>'+(n.pin?'置顶 · ':'')+esc(n.date)+(n.folder?' · '+esc(n.folder):'')+(link?'　'+esc(link):'')+(n.location?' · 有地点':'')+'</small><b>'+esc(title(n))+'</b>'+
    '<span>'+esc((n.title.trim()?n.body:n.body.trim().split('\n').slice(1).join('\n')).slice(0,140))+'</span>'+(n.tags?'<em>'+esc(n.tags)+'</em>':'')+'</button>'+
    (n.removed?'':circle('memo:share,'+n.id,'share','分享随手记'))+'</div>';
  }).join('');
  if(!folder&&!tag&&(tab==='all'||tab==='fav'))html+=records().filter(r=>(r.note||'').trim()&&(tab!=='fav'||r.fav)&&qmatch(r.name,r.place,r.note)).map(r=>
   '<button class="field-note" data-act="open:'+esc(r.id)+'"><small>观察 · '+esc([r.date,r.place].filter(Boolean).join(' · '))+'</small>'+
   '<b>'+esc(r.name)+'</b><span>'+esc(r.note)+'</span></button>').join('');
  return html||empty('edit',query?'没有匹配的笔记':tab==='bin'?'回收站为空':tab==='fav'?'暂无珍藏':'写下第一次相遇',
   query?'试试鸟名、标签或笔记中的词。':tab==='bin'?'移入这里的笔记可以恢复。':'随手记录，也可以关联一条观察。',tab==='bin'?'':btn('memo:new','新建笔记'));
 }
 function screen(){
  return bar('随手记',circle('memo:new','plus','新建笔记'))+
   '<input type="search" id="memoFind" autocomplete="off" placeholder="搜索鸟种、地点或笔记" aria-label="搜索笔记" value="'+esc(query)+'">'+
   '<div class="note-filter">'+[['all','全部'],['free','笔记'],['fav','已珍藏'],['bin','回收站']].map(([k,t])=>btn('lib:'+k,t,k===tab?'on':'')).join('')+'</div>'+
   '<button class="cell memo-pref" data-act="memo:toggle" role="switch" aria-checked="'+!!data.floatMemo+'"><img src="warbler.png" alt=""><span class="body">悬浮随手记</span><span class="toggle"><i></i></span></button>'+
   '<div id="memoGroups">'+groups()+'</div><div id="memoResults">'+contents()+'</div>';
 }
 function save(){
  clearTimeout(timer);
  if(!edit||!changed)return true;
  const n=edit,found=byKey(n.id);
  if(n.rev&&(!found||found.rev!==n.rev)){
   // Never overwrite the newer revision or revive a deleted note under its old id.
   const copy={...n,id:'n'+PaperKit.uid(),title:('冲突副本 · '+title(n)).slice(0,64),rev:1,time:Date.now(),date:dateNow()};
   if(!patch({memos:[copy,...rows()],activeNote:copy.id})){toast('无法另存冲突副本，请先保留当前文字');return false;}
   edit=copy;changed=false;$('#memoTitle').value=copy.title;$('#memoStatus').textContent='已另存副本';toast('原笔记已有变化，已另存当前文字');return true;
  }
  if(!found&&!n.title.trim()&&!n.body.trim()&&!n.tags.trim()&&!n.link){changed=false;return true;}
  const next={...n,time:Date.now(),date:dateNow(),rev:n.rev+1};
  const ok=patch({memos:[next,...rows().filter(m=>m.id!==n.id)],activeNote:n.id});
  if(ok){edit={...next};changed=false;}
  if($('#memoStatus'))$('#memoStatus').textContent=ok?'已保存':'保存失败 · 点此重试';
  return ok;
 }
 function dismiss(){
  if(!save())return false;
  edit=null;drag=null;closeSheet();
  refresh();
  place();return true;
 }
 function bounds(){
  const top=document.querySelector('#root>.bar,#root>header');
  return [innerWidth,Math.min(innerHeight,(window.visualViewport||{}).height||innerHeight),top?Math.max(0,Math.min(74,top.getBoundingClientRect().bottom)):0,nav.hidden?0:nav.offsetHeight];
 }
 function place(){
  if(!data||drag)return;
  const [w,h,head,tail]=bounds(),g=data.memoPosition||{},edge=g.edge||'';
  const visible=data.floatMemo===true&&!edit&&!['studio','notes','identify','thread','readBook','post','map','composePost','export'].includes(page)&&!document.body.classList.contains('typing');
  badge.hidden=!visible;
  if(visible){
   anchor={x:edge==='l'?-8:edge==='r'?w-42:clamp(g.x==null?w-61:g.x*w,4,w-54),
           y:clamp(g.y==null?h*.65:g.y*h,head,h-tail-57)};
   badge.dataset.edge=edge;
   badge.style.transform='translate('+anchor.x+'px,'+anchor.y+'px)';
  }
  const box=$('.memo-pad');
  if(!box)return;
  // Fit the user's chosen rectangle to the available viewport. The keyboard
  // can change that viewport repeatedly without becoming a resize gesture.
  const wide=clamp(preferred.w||g.w||Math.min(394,w-26),Math.min(284,w-12),w-12);
  const high=clamp(preferred.h||g.h||Math.min(475,h*.76),Math.min(250,h-14),h-14);
  pose={w:wide,h:high,x:clamp(preferred.x==null?(w-wide)/2:preferred.x,6,w-wide-6),y:clamp(preferred.y==null?(h-high)/2:preferred.y,6,h-high-6)};
  applyBox(box,pose);
 }
 function applyBox(box,p){
  box.style.width=p.w+'px';box.style.height=p.h+'px';box.style.transform='translate('+p.x+'px,'+p.y+'px)';
 }
 function grab(el,kind){
  el.onpointerdown=e=>{
   if(e.button!==0||drag||e.target.closest('[data-act]'))return;
   if(kind!=='badge')e.preventDefault();el.setPointerCapture(e.pointerId);
   const [w,h,head,tail]=bounds();
   drag={...(kind==='badge'?anchor:pose),w0:w,h0:h,head,tail,dx:e.clientX,dy:e.clientY,id:e.pointerId,box:$('.memo-pad')};
   el.classList.add('dragging');ignore=false;
  };
  el.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const d=drag,dx=e.clientX-d.dx,dy=e.clientY-d.dy;
   if(!ignore&&Math.hypot(dx,dy)<5)return;
   ignore=true;
   const ww=kind==='badge'?50:d.w,hh=kind==='badge'?50:d.h;
   d.now={w:ww,h:hh,x:clamp(d.x+dx,-ww/2,d.w0-ww/2),y:clamp(d.y+dy,Math.min(d.head,d.h0-hh),d.h0-hh-d.tail)};
   if(kind==='size'){
    d.now.w=clamp(ww-dx,Math.min(284,d.w0-12),d.x+ww-6);
    d.now.x=d.x+ww-d.now.w;d.now.y=d.y;
    d.now.h=clamp(hh+dy,Math.min(250,d.h0-12),d.h0-d.y-6);
   }
   cancelAnimationFrame(raf);
   raf=requestAnimationFrame(()=>{
    if(d!==drag)return;
    if(d.box)applyBox(d.box,d.now);
    else el.style.transform='translate('+d.now.x+'px,'+d.now.y+'px)';
   });
  };
  el.onpointercancel=()=>{drag=null;el.classList.remove('dragging');place();};
  el.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const d=drag,p=d.now;drag=null;el.classList.remove('dragging');
   if(!p){
    if(kind==='badge')ignore=false;
    return;
   }
   const edge=kind==='size'?'':p.x<=-p.w/4?'l':p.x+p.w*.75>=d.w0?'r':'';
   if(kind==='badge'||edge&&data.floatMemo){
    patch({memoPosition:{...data.memoPosition,x:p.x/d.w0,y:p.y/d.h0,edge}});
    if(d.box)dismiss();
   }else{
    preferred=kind==='size'?p:{...preferred,x:p.x,y:p.y};
    if(kind==='size')patch({memoPosition:{...data.memoPosition,w:p.w,h:p.h}});
   }
   place();Typing.schedule();
  };
 }
 badge.onclick=e=>{if((!ignore||e.detail===0)&&!edit)open(byKey(data.activeNote));};
 grab(badge,'badge');
 // A point belongs only to the note. The linked observation is never modified.
 function placeField(n){
  if(page!=='notes')return '';
  return '<div class="memo-location">'+btn('memo:point',n.location?n.location.name:'在地图上标记 · 可选','','pin')+
   (n.location?circle('memo:unpin','cross','移除笔记地点'):'')+'</div>';
 }
 function pickPoint(){
  if(!edit||page!=='notes'||!save())return;
  if(!edit.rev)return toast('请先写下笔记');
  const n=edit;
  if(!dismiss())return;
  mapNote={id:n.id,rev:n.rev};
  Atlas.enter('memo',n.location?n.location.point:(byId(n.link)||{}).point);
 }
 function setPoint(point,name){
  const n=mapNote&&byKey(mapNote.id);
  if(!n||n.removed||n.rev!==mapNote.rev){
   toast('笔记已有变化，请返回后重新选点');return false;
  }
  const next={...n,location:{point,name},rev:n.rev+1,time:Date.now(),date:dateNow()};
  return patch({memos:rows().map(r=>r.id===n.id?next:r)});
 }
 function returnFromMap(){
  const target=mapNote;mapNote=null;
  if(!target||page!=='notes')return;
  const n=byKey(target.id);
  if(n&&!n.removed)open(n);
 }
 function open(note){
  if(edit&&!save())return;
  edit=note&&!note.removed?{...note}:{id:'n'+Date.now().toString(36),title:'',body:'',tags:'',folder,pin:false,link:'',rev:0};
  if(note&&!note.removed&&data.activeNote!==note.id)patch({activeNote:note.id});
  preferred={};pose={};const n=edit;
  document.body.classList.add('hasSheet');
  overlay.innerHTML='<div class="memo-scrim"></div><section role="dialog" aria-label="随手记" class="memo-pad">'+
   '<div class="memo-top"><div class="memo-grip">随手记</div>'+circle('memo:new','plus','新建笔记')+
   circle('memo:pin','mark','珍藏并置顶',n.pin)+circle('memo:close','cross','收起笔记')+'</div>'+
   '<div class="memo-content"><input id="memoTitle" maxlength="64" placeholder="标题 · 默认使用首行" aria-label="标题" value="'+esc(n.title)+'">'+
   '<textarea id="memoBody" rows="4" maxlength="8000" placeholder="记下此刻…" aria-label="笔记正文">'+esc(n.body)+'</textarea>'+
   '<small id="memoCount">'+n.body.length+' / 8000</small><input id="memoTags"  placeholder="标签 · 例 水鸟、越冬" aria-label="标签" maxlength="80" value="'+esc(n.tags)+'">'+
   '<input id="memoFolder" maxlength="24" list="known-folders" placeholder="文件夹 · 输入名称或留空移出" aria-label="文件夹" value="'+esc(n.folder||'')+'">'+
   '<datalist id="known-folders">'+folders().map(f=>'<option value="'+esc(f)+'"></option>').join('')+'</datalist>'+
   '<select aria-label="关联观察" id="memoLink"><option value="">关联观察 · 可选</option>'+records().map(r=>'<option value="'+esc(r.id)+'" '+(n.link===r.id?'selected':'')+'>'+esc(r.name+' · '+r.date)+'</option>').join('')+'</select>'+placeField(n)+'</div>'+
   '<div class="memo-bottom"><div class="memo-size" aria-label="调整大小"></div><button id="memoStatus" data-act="memo:save">'+(n.rev?'已保存':'自动保存到本机')+'</button>'+
   btn('memo:list','切换','')+btn('memo:remove','回收','warn')+'</div></section>';
  const box=$('.memo-pad');
  const update=()=>{
   edit.title=$('#memoTitle').value;edit.body=$('#memoBody').value;$('#memoCount').textContent=edit.body.length+' / 8000';edit.folder=$('#memoFolder').value.trim();edit.tags=$('#memoTags').value;edit.link=$('#memoLink').value;
   changed=true;$('#memoStatus').textContent='保存中…';clearTimeout(timer);
   if(!Typing.composing())timer=setTimeout(save,400);
  };
  box.oninput=update;box.oncompositionend=()=>setTimeout(()=>{if(box.isConnected)update();},0);$('#memoLink').onchange=update;
  $('.memo-scrim').onclick=dismiss;
  grab($('.memo-grip'),'move');grab($('.memo-size'),'size');place();Typing.schedule();
 }
 function mutate(n,mode){
  if(!n)return;
  const list=rows().filter(m=>m.id!==n.id);
  if(mode!=='purge')list.push({...n,removed:mode==='remove',rev:n.rev+1});
  if(!patch({memos:list,activeNote:data.activeNote===n.id?'':data.activeNote}))return;
  if(edit)dismiss();else closeSheet();
  refresh();
 }
 // No linked records, folders or tags are carried into an export.
 function shareNote(n,at=0){
  if(!n||n.removed)return;
  const words=[n.title.trim(),n.body.trim()].filter(Boolean).join('\n');
  if(!words)return toast('先写下笔记标题或正文');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const body='42px serif',heading='bold 55px serif';
  function wrap(t,font,width){
   ctx.font=font;
   const lines=[];
   for(const part of t.split('\n')){
    let line='';
    for(const ch of Array.from(part)){
     if(line&&ctx.measureText(line+ch).width>width){lines.push(line);line='';}
     line+=ch;
    }
    lines.push(line);
   }
   return lines;
  }
  const titles=wrap(n.title.trim()||'野外小记',heading,888);
  const lines=wrap(n.body.trim(),body,888);
  const per=Math.max(6,14-titles.length),pages=Math.ceil(lines.length/per);
  const visible=lines.slice(at*per,(at+1)*per);
  const height=225+titles.length*78+visible.length*68;
  canvas.width=1040;canvas.height=Math.max(680,height+200);
  const multi=pages>1;
  const nav=multi?'<div class="memo-pages">'+(at?btn('memo:prev,'+n.id+','+(at-1),'上一页',''):'<i></i>')+
   '<span>第 '+(at+1)+' / '+pages+' 张</span>'+(at+1<pages?btn('memo:next,'+n.id+','+(at+1),'下一页',''):'<i></i>')+'</div>':'';
  sheet('分享随手记','只含标题和正文。请检查文字里的敏感信息。'+(multi?'图片按张保存，复制会包含全文。':''),
   '<div id="memoPrint"></div>'+nav+'<div class="pairs">'+btn('memo:output',multi?'保存此页':'保存图片','primary','image')+btn('memo:send',multi?'分享此页':'分享图片','secondary','share')+
   btn('memo:post,'+n.id,'发帖草稿','secondary','edit')+btn('memo:message,'+n.id,'消息草稿','secondary','chat')+'</div>'+btn('memo:copy,'+n.id,'复制完整文字','secondary top'));
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',titles.concat(visible).join('\n'));
  const holder=$('#memoPrint');holder.appendChild(canvas);
  ctx.fillStyle='#faf6ec';ctx.fillRect(0,0,1040,canvas.height);
  ctx.fillStyle='#53725b';ctx.font='bold 32px sans-serif';ctx.fillText('羽 迹   /   随 手 记',76,88);
  if(multi){ctx.textAlign='right';ctx.fillText((at+1)+' / '+pages,964,88);ctx.textAlign='left';}
  ctx.fillStyle='#c9bc98';ctx.fillRect(76,124,888,2);
  ctx.fillStyle='#173f36';ctx.font=heading;
  titles.forEach((v,i)=>ctx.fillText(v,76,215+i*78));
  ctx.font=body;
  visible.forEach((v,i)=>ctx.fillText(v,76,236+titles.length*78+i*68));
  // The bundled lake is decorative. The text is complete even offline.
  function show(){
   if(!canvas.isConnected)return;
   const image=new Image();image.alt=canvas.getAttribute('aria-label');
   image.src=paperJpeg(canvas,.94);
   holder.replaceChild(image,canvas);
   holder.dataset.ready='yes';
  }
  const art=new Image();
  art.onload=()=>{
   const y=canvas.height-257;
   ctx.drawImage(art,0,y,1040,257);
   const mist=ctx.createLinearGradient(0,y,0,y+142);
   mist.addColorStop(0,'#faf6ec');mist.addColorStop(1,'rgba(250,246,236,0)');
   ctx.fillStyle=mist;ctx.fillRect(0,y,1040,142);
   show();
  };
  art.onerror=show;art.src='reeds.jpg';
 }
 function sendText(n,target){
  if(!n||n.removed)return;
  const title=n.title.trim(),body=n.body.trim(),text=[title,body].filter(Boolean).join('\n');
  if(target==='copy')return native.copyText(text);
  if((target==='post'?body:text).length>2000)return toast('超过 2000 字，可以复制全文或分享图片');
  SocialUI.fromNote(target,title,body);
 }
 function actLocal(arg){
  const [key,id,index]=arg.split(','),n=byKey(id);
  switch(key){
   case 'share':case 'next':case 'prev':return shareNote(n,Number(index)||0);
   case 'copy':case 'post':case 'message':return sendText(n,key);
   case 'output':case 'send':{
    const pic=$('#memoPrint img');
    if(!pic)return toast('正在生成图片');
    try{native.send(pic.src.split(',')[1],key==='send');}catch(e){toast('图片导出失败');}
    return;
   }
   case 'tag':{
    const t=available()[+id];tag=t&&t!==tag?t:'';refresh();return;
   }
   case 'point':return pickPoint();
   case 'unpin':
    if(edit&&edit.location){delete edit.location;changed=true;$('.memo-location').outerHTML=placeField(edit);save();}
    return;
   case 'folder':tag='';folder=folders()[+id-1]||'';refresh();return;
   case 'toggle':if(patch({floatMemo:!data.floatMemo}))render(scrollY);return;
   case 'new':return open();
   case 'open':return open(n);
   case 'list':if(dismiss()){tab='free';query='';go('notes');}return;
   case 'close':return dismiss();
   case 'pin':edit.pin=!edit.pin;changed=true;$('[data-act="memo:pin"]').innerHTML=icon('mark',23,edit.pin);return save();
   case 'save':return save();
   case 'remove':if(save()){if(edit.rev)mutate(edit,'remove');else dismiss();}return;
   case 'trash':if(n&&n.removed)sheet('回收站',title(n),btn('memo:restore,'+id,'恢复笔记')+btn('memo:forget,'+id,'永久删除','danger top'));return;
   case 'forget':if(n&&n.removed)sheet('永久删除？','删除后无法恢复。',btn('memo:purge,'+id,'永久删除','danger'));return;
   case 'restore':case 'purge':if(n&&n.removed)mutate(n,key);return;
  }
 }
 function bind(){
  const search=$('#memoFind');
  if(search)search.oninput=()=>{query=search.value;$('#memoResults').innerHTML=contents();};
  place();
 }
 function filter(k){tag='';tab=k||'all';folder='';if(!k)query='';}
 let placeFrame;
 function reposition(){
  cancelAnimationFrame(placeFrame);
  placeFrame=requestAnimationFrame(()=>{place();if(edit)Typing.schedule();});
 }
 addEventListener('resize',reposition);
 if(window.visualViewport)window.visualViewport.addEventListener('resize',reposition);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save();});
 return {screen,bind,filter,setPoint,returnFromMap,act:actLocal,dismiss,active:()=>!!edit};
})();
