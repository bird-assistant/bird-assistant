'use strict';
// Keep the message list scoped to the live account. No recipient data, remote
// URLs, file bytes or "saved" markers are written into the shared notebook.
const SentMedia=(()=>{
 const names={photo:'照片',audio:'录音',video:'视频'};
 const validId=id=>/^g?msg_[a-f0-9]{32}$/.test(id);
 const current=FieldPages.current;
 const live=f=>f&&f.el.isConnected&&current()===f&&f.owner===SocialUI.memberId()&&SocialUI.nativeAccount();
 const button=(a,t,k,c='secondary')=>btn('sm:'+a,t,c,k);
 const status=f=>f.body.querySelector('[role="status"]');
 const message='<p class="obs-state" role="status"></p>';
 const call=(f,op,extra)=>SocialUI.call(op,{owner:f.owner,...extra});
 const amount=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
 const channel=id=>id.startsWith('g')?'群聊':'私信';
 function time(s){
  const d=new Date(s),n=a=>String(a).padStart(2,'0');
  return !s||!Number.isFinite(+d)?'':(d.getFullYear()===new Date().getFullYear()?'':d.getFullYear()+'/')+
    (d.getMonth()+1)+'月'+d.getDate()+'日 '+n(d.getHours())+':'+n(d.getMinutes());
 }
 let saving=null;
 function entry(){
  return SocialUI.nativeAccount()?'<div class="sent-entry">'+row('sm:list','已发送的附件','私信与群聊 · 保存或撤回','chat')+'</div>':'';
 }
 function page(title){
  const f=FieldPages.push(title,'obs-page sent-media');
  f.owner=SocialUI.memberId();
  f.back=()=>{
   if(f.revoking||saving&&saving.f===f){toast('正在处理，请稍候');return true;}
   return false;
  };
  return f;
 }
 function list(){
  if(!SocialUI.nativeAccount())return;
  const f=page('已发送的附件');
  f.rows=[];f.offset=0;
  f.body.innerHTML='<p>这里仅列出你发送的私信和群聊附件。撤回后，对方已保存的副本仍会保留。</p>'+
   '<div class="obs-list field-lines"></div>'+message+button('more','加载更多','refresh');
  load(f);
 }
 function summary(r,i){
  const key=channel(r.id),label=time(r.created)||'编号尾号 '+r.id.slice(-6);
  if(!r.available)return '<div class="sent-gone">'+icon('check',19)+'<span>'+key+' · 已撤回<small>'+label+'</small></span></div>';
  const parts=Array.isArray(r.kinds)?r.kinds.filter(k=>['photo','audio','video'].includes(k)).map(k=>names[k]):[];
  return row('sm:view,'+i,parts.join('、')||'媒体附件 · '+r.count+' 份',key+' · '+label,
   ({photo:'image',audio:'mic',video:'video'})[(r.kinds||[])[0]]||'chat');
 }
 async function load(f){
  if(!live(f)||!f.rows||f.busy||f.end)return;
  const b=f.body.querySelector('[data-act="sm:more"]'),box=f.body.querySelector('.obs-list');
  f.busy=true;b.disabled=true;status(f).textContent='正在读取…';
  try{
   const result=await call(f,'sentMedia',{offset:f.offset});
   if(!live(f))return;
   for(const item of result.items){
    if(validId(item.id)&&item.owned&&!f.rows.some(x=>x.id===item.id)){
     box.insertAdjacentHTML('beforeend',summary(item,f.rows.length));f.rows.push(item);
    }
   }
   f.offset+=result.items.length;
   f.end=!result.more||!result.items.length||f.offset>10000;
   b.hidden=f.end;status(f).textContent='';
   if(!f.rows.length)box.innerHTML=empty('chat','还没有发过附件','发送照片、录音或视频后，可在这里统一管理。');
  }catch(code){
   if(live(f)){status(f).textContent=SocialUI.errorText(code);b.querySelector('span').textContent='重新读取';}
  }finally{f.busy=false;b.disabled=false;}
 }
 function validPart(p,id){
  return ['photo','video','audio'].includes(p.kind)&&p.target===id&&Number.isInteger(p.position)&&
    p.position>=0&&p.position<=2&&p.path==='/api/v1/community/media-studio/messages/'+id+'/items/'+p.position+'/media'&&
    /^[a-f0-9]{64}$/.test(p.sha256)&&Number.isInteger(p.bytes)&&p.bytes>0&&p.bytes<=8388608;
 }
 function tile(p,i){
  const photo=p.kind==='photo';
  const el=photo?'<button class="sent-image" data-act="pc:zoom" aria-label="放大照片"><img alt="已发照片" src="api'+p.path+'"></button>':
    SocialUI.players({clips:[p]});
  return '<article class="obs-box sent-part">'+el+'<div><span>'+names[p.kind]+' · '+amount(p.bytes)+'</span>'+
   button('save,'+i,'另存为','toDevice')+'</div></article>';
 }
 function view(parent,i){
  const r=parent.rows&&parent.rows[i];
  if(!r||!r.available||parent.busy)return;
  const f=page(channel(r.id)+'附件');
  f.r=r;f.parent=parent;f.index=i;
  f.body.innerHTML='<p>'+esc(time(r.created)||'已发附件')+' · '+r.count+' 份</p><div class="sent-parts"></div>'+
   message+button('retry','重试','refresh')+button('ask','撤回这组附件','bin','obs-remove');
  detail(f);
 }
 async function detail(f){
  if(!f.r||f.busy)return;
  const retry=f.body.querySelector('[data-act="sm:retry"]');
  f.busy=true;retry.hidden=true;status(f).textContent='正在核对附件…';
  try{
   const info=await call(f,'mediaInfo',{id:f.r.id});
   if(!live(f))return;
   if(!info.owned||!info.items.length||info.items.length>3||!info.items.every(p=>validPart(p,f.r.id)))throw 404;
   f.parts=info.items;
   f.body.querySelector('.sent-parts').innerHTML=f.parts.map(tile).join('');
   status(f).textContent='';
  }catch(code){
   if(live(f)){
    status(f).textContent=code===404?'附件已撤回，或无法再访问这段对话。':SocialUI.errorText(code);
    retry.hidden=false;
   }
  }finally{f.busy=false;}
 }
 async function withdraw(f){
  if(f.busy||saving||!f.r||!f.confirm||!overlay.querySelector('[data-act="sm:withdraw"]'))return;
  closeSheet();f.busy=f.revoking=true;f.confirm=false;status(f).textContent='正在撤回…';
  try{
   const result=await call(f,'withdrawMedia',{id:f.r.id});
   if(!live(f))return;
   if(result.withdrawn!==true||result.id!==f.r.id)throw 409;
   f.r.available=false;
   const old=f.parent.body.querySelector('[data-act="sm:view,'+f.index+'"]');
   if(old)old.outerHTML=summary(f.r,f.index);
   FieldPages.pop();toast('这组附件已撤回');
  }catch(code){if(live(f))status(f).textContent=SocialUI.errorText(code);}
  finally{f.busy=f.revoking=false;}
 }
 function save(source,f,i){
  if(saving)return toast('请先完成上次保存');
  if(!native.saveMaterial)return toast('当前版本不支持保存');
  saving={f,i};
  if(f)status(f).textContent='正在下载并核对文件…';
  try{native.saveMaterial(source);}catch(e){result('无法打开保存窗口');}
 }
 function result(value){
  const task=saving;saving=null;
  if(!task)return;
  if(task.f){
   const f=task.f;
   if(!live(f))return;
   status(f).textContent='';
   if(value==='ok'){
    const b=f.body.querySelector('[data-act="sm:save,'+task.i+'"]');
    b.querySelector('span').textContent='再次保存';
   }
  }
  if(value)toast(value==='ok'?'已保存到所选位置':value);
 }
 async function act(arg){
  const [op,n]=arg.split(','),f=current(),i=Number(n);
  if(op==='list')return list();
  if(!live(f)||!f.el.classList.contains('sent-media')||f.busy||saving)return;
  if(op==='view')return view(f,i);
  if(op==='more')return load(f);
  if(op==='retry')return detail(f);
  if(!f.r)return;
  if(op==='ask'){
   f.confirm=true;
   return sheet('撤回这组附件？','将一次撤回这条消息中的 '+f.r.count+' 份附件。消息文字和已保存的副本会保留。此操作无法撤销。',
    button('withdraw','确认撤回','bin','danger'));
  }
  if(op==='withdraw')return withdraw(f);
  if(op==='save'&&f.parts&&f.parts[i]){
   const {kind,position,sha256}=f.parts[i];
   try{
    const renew=SocialUI.beforeRequest();if(renew)await renew;
    if(live(f)&&!f.busy)save(JSON.stringify({owner:f.owner,id:f.r.id,kind,position,sha256}),f,i);
   }catch(code){if(live(f))toast(SocialUI.errorText(code));}
  }
 }
 return {entry,act,result,saveLocal:src=>save(src,null,0)};
})();
