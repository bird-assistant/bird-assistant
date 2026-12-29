'use strict';
// Automatic copies are opt-in for one continuous signed-in session. They
// pause on deletion or a different cloud head. Restoring is always explicit.
const CloudShelf=(()=>{
 const owner=()=>SocialUI.memberId();
 const valid=v=>v&&/^arc_[0-9a-f]{32}$/.test(v.id)&&Number.isInteger(v.bytes)&&v.bytes>=16&&
  v.bytes<=73465856&&/^[0-9a-f]{64}$/.test(v.sha256)&&Number.isFinite(Date.parse(v.created));
 const action=(key,label,style='primary',glyph)=>btn('backup:'+key,label,style,glyph);
 let receiving=false,catalog=[],identity=null,job=null,proposed=null,auto=null,timer=0;
 const counts=s=>[s.records,s.books,s.memos,s.places].map(a=>a.length);
 const signature=s=>JSON.stringify({...s,time:''});
 function membership(s){
  return [s.records,s.books,s.memos,s.places,s.stars,s.trips].map((items,i)=>new Set(
   items.map(v=>i<3?v.id:i===3?JSON.stringify(v.p):i===4?v:JSON.stringify([v.where,v.date,v.point]))));
 }
 const panel=(title,desc,html)=>{
  sheet(title,desc,'<div class="cloud-shelf">'+html+'</div>');
  $('.sheet').classList.add('local-copy');
 };
 function closed(){
  proposed=null;
  if(!job||job.auto)return;
  const j=job;job=null;
  if(j.stop)j.stop();
 }
 function reset(){
  if(job&&job.stop)job.stop();
  job=identity=proposed=auto=null;catalog=[];clearInterval(timer);
 }
 const short=n=>n>=1048576?(n/1048576).toFixed(1)+' MiB':Math.ceil(n/1024)+' KiB';
 function date(row){
  const d=new Date(row.created),p=x=>String(x).padStart(2,'0');
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());
 }
 function list(message){
  if(receiving){
   const items=catalog.map((v,i)=>'<div class="cloud-row"><button data-act="backup:read,'+i+'">'+
    icon('toDevice',20)+'<span><b>'+(i?'上一版':'最新版')+' · '+short(v.bytes)+'</b><small>'+date(v)+'</small></span></button></div>').join('');
   return panel('取回私人备份','这里只读取当前鸟友号的备份。选一版核对内容，确认后才会写入本机。',
    (items||'<p>尚无备份。请在小程序「我的 → 迁移到安卓」中先创建私人备份，或用文件迁移。</p>')+
    action('receive','重新读取','secondary top','refresh'));
  }
  const s=Shelf.snapshot();
  const info=counts(s).map((n,i)=>'<div><b>'+n+'</b>'+['观察','手帐','笔记','地点'][i]+'</div>').join('');
  const rows=catalog.map((v,i)=>'<div class="cloud-row">'+
   '<button data-act="backup:read,'+i+'">'+icon('toDevice',20)+'<span><b>'+(i?'上一版':'最新版')+' · '+short(v.bytes)+'</b><small>'+date(v)+'</small></span></button>'+
   circle('backup:delete,'+i,'bin','删除'+(i?'上一版':'最新版'))+'</div>').join('');
  panel('账号备份',message||'备份到当前鸟友号。点云端版本查看恢复清单。',
   '<div class="copy-stats">'+info+'</div>'+
   '<div class="cloud-label">云端副本'+circle('backup:open','refresh','刷新备份列表')+'</div>'+
   (rows||'<p>还没有云端副本</p>')+
   '<div class="cloud-label">'+(auto?(auto.issue?'自动备份已暂停':'本次登录 · 自动备份中'):'仅手动备份')+
   action(auto?'disable':'auto',auto?'关闭':'开启自动备份','')+'</div>'+
   (auto&&auto.issue?'<p role="status">'+esc(auto.issue)+'</p>':'')+
   action('confirm','备份到当前账号','primary','storage'));
  $('.sheet > [data-act="close"]').textContent='完成';
 }
 function progress(value){
  const [id,done,total]=value.split(',').map(Number);
  if(!job||job.id!==id||job.auto||!(total>0))return;
  const label=$('#archive-progress');
  if(label){label.textContent=short(done)+' / '+short(total);$('#archive-meter').value=done/total;}
 }
 const message=n=>({403:'此账号未授权私人备份。请检查登录方式与权限。',404:'未找到副本或服务尚未更新。',409:'云端版本已变化，请刷新后重新检查。',413:'超出容量限制，请先导出本机 ZIP。',422:'未通过备份检查，原内容已保留。',429:'云端空间不足或操作过于频繁。'}[n]||'未收到完整结果。请检查网络，再刷新云端列表。');
 async function run(op,params,context={}){
  const background=!!context.background;
  if(job){if(!background)toast('备份任务正在进行');return;}
  if(!owner()||!online||identity!==owner())return;
  const task=job={auto:background,user:identity};
  const current=()=>job===task&&online&&owner()===task.user;
  const call=(key,payload)=>SocialUI.call('backup'+key,{owner:task.user,...payload},(id,stop)=>{
   if(!current())return false;
   task.id=id;task.stop=stop;return true;
  });
  if(!background)panel({List:'读取云端版本',Upload:'正在备份',Read:'下载并核对',Delete:'删除云端副本'}[op],
   op==='Read'?'确认前不会写入本机。':'请稍候…',
   ['Upload','Read'].includes(op)?'<progress id="archive-meter" max="1" value="0"></progress><small role="status" id="archive-progress">检查文件中</small>':'');
  try{
   const v=await call(op,params);
   if(!current()){if(v.stage)native.archiveCancel(v.stage);return;}
   if(op==='Read'){
    if(!v.stage)throw Error();
    job=null;auto=null;clearInterval(timer);
    $('.cloud-shelf').id='await-zip';
    return Transfer.ready(v.stage,Shelf.diff,task.user);
   }
   if(op==='Upload'){
    if(!valid(v))throw Error();
    if(context.enable){
     clearInterval(timer);
     auto={user:task.user};
     timer=setInterval(tick,900000);
    }
    proposed=null;
    if(auto){auto.head=v.id;auto.issue='';auto.signature=context.signature;auto.members=context.members;}
    if(background)return;
   }
   if(op==='Delete'){auto=null;clearInterval(timer);}
   const dir=op==='List'?v:await call('List',{});
   if(!current())return;
   if(dir.version!==1||dir.owner!==task.user||!Array.isArray(dir.items)||dir.items.length>2||!dir.items.every(valid))throw Error();
   catalog=dir.items;
   if(auto&&(!catalog.length||catalog[0].id!==auto.head))auto.issue='另一设备已更新或删除副本。请检查后手动备份。';
   list(op==='Upload'?'已备份，可在其他设备恢复。':op==='Delete'?'已移除云端版本，本机内容不变。':'');
  }catch(e){
   if(!current()||e===499)return;
   if(background){if(auto)auto.issue=message(e);return;}
   panel('未能完成',receiving&&e===403?'需要私人同步权限。请断开当前连接，使用小程序的私人同步码重新连接，或选择备份文件。':message(e),action(receiving?'receive':'open','重新读取','secondary','refresh'));
  }finally{if(job===task)job=null;}
 }
 function begin(s,enable,background){
  let payload;
  try{payload=BackupFormat.pack(s);}
  catch(err){if(background){if(auto)auto.issue='请检查本机内容再手动备份。';}else toast(err.message||'无法读取资料');return;}
  const base=background?auto.head:(catalog[0]||{}).id||'';
  return run('Upload',{base,...payload},{signature:signature(s),members:membership(s),enable,background});
 }
 function tick(){
  if(auto&&(!online||auto.user!==owner()))return reset();
  if(!auto||job||auto.issue||document.hidden||overlay.firstChild||busy||Walk.preview()||
      !['home','journal','user'].includes(page))return;
  const s=Shelf.snapshot();
  if(signature(s)===auto.signature)return;
  const now=membership(s);
  if(auto.members.some((before,i)=>Array.from(before).some(id=>!now[i].has(id)))){
   auto.issue='资料数量减少或已有内容被移除。请核对后手动备份。';return;
  }
  begin(s,false,true);
 }
 function act(arg){
  const [op,k]=arg.split(',');
  if(op==='copies')return Transfer.review(k==='1');
  if(job)return toast('备份任务正在进行');
  if(op==='open'||op==='receive'){
   receiving=op==='receive';
   if(!online||!owner())return panel('账号备份','登录后可在两台设备之间恢复资料。本机内容不会自动上传。',action('login','登录鸟友号','primary','lock'));
   identity=owner();catalog=[];return run('List',{});
  }
  if(op==='login'){closeSheet();return SocialUI.act('account');}
  if(!identity||owner()!==identity)return closeSheet();
  if(receiving&&op!=='read')return;
  const v=catalog[Number(k)];
  if(op==='confirm'||op==='auto'){
   const s=Shelf.snapshot();
   proposed={snapshot:data,enable:op==='auto',signature:signature(s)};
   return panel(proposed.enable?'开启本次自动备份？':'上传本机资料？',
    '包含观察、手帐、随手记、照片和录音原件、收藏与地点，可能含精确位置。请确认这些本机资料都属于你。',
    '<p>云端仅保留最近两版。'+(catalog.length===2?'本次成功后将移除最旧版。':'')+'不含账号凭证、消息、帖子草稿和回收站。安卓扩展内容需用安卓端恢复。</p>'+
    (proposed.enable?'<p>先备份一次。本次登录期间，每隔 15 分钟在首页、手帐或我的前台空闲时检查。移除内容或云端版本有变时暂停。退出或重启后关闭。</p>':'')+
    action('upload',proposed.enable?'备份并开启':'确认备份'));
  }
  if(op==='upload'&&proposed){
   const s=Shelf.snapshot();
   if(proposed.snapshot!==data||proposed.signature!==signature(s))return list('本机资料有变化，请重新检查。');
   return begin(s,proposed.enable,false);
  }
  if(op==='disable'){auto=null;clearInterval(timer);return list('已关闭自动备份');}
  if(!v)return;
  if(op==='read')return run('Read',{item:v});
  if(op==='delete')return panel('删除这份云端副本？',date(v)+' · '+short(v.bytes)+'。删除后无法恢复，本机内容不变。',action('erase,'+k,'确认删除','danger'));
  if(op==='erase')return run('Delete',{id:v.id});
 }
 return {act,progress,reset,closed};
})();
