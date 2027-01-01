'use strict';
// User chooses a destination separately for each part. Only a native success
// callback changes a row to saved. Never retain paths or upload archives.
const Volumes=(()=>{
 let seq=0,current=null;
 const live=s=>s&&s===current&&!!document.getElementById('shelf-volumes');
 function release(s){
  if(s?.token&&native.shelfRelease)native.shelfRelease(s.token);
 }
 function dismiss(){
  if(!current)return;
  if(current.busy!==null)current.dismissed=true;
  else {release(current);current=null;}
 }
 function start(prior,snapshot){
  if(current?.busy!=null)return toast('正在保存上一卷，请稍后再试。');
  if(!prior||!native.shelfPlan||!native.shelfPart)return toast('请先更新本机备份和安卓版本');
  dismiss();
  const s=current={id:++seq,busy:null,saved:new Set(),stamp:prior.time,changed:false};
  sheet('导出到文件','备份未经加密，可能包含地点、原图、录音和文字。请只保存在可信位置。','<section id="shelf-volumes" aria-live="polite">正在核对备份目录与素材…</section>');
  try{
   const latest=snapshot();
   s.changed=Object.keys(latest).some(k=>k!=='time'&&JSON.stringify(latest[k])!==JSON.stringify(prior[k]));
   Transfer.validateCopy(prior);
   native.shelfPlan(s.id);
  }catch{error('备份内容无法通过本版导入检查。请保留原件，检查素材和已保存的内容。');}
 }
 function error(message){
  const el=$('#shelf-volumes');
  if(el)el.innerHTML='<div class="zip-note">'+esc(message)+'</div>'+btn('shelf:panel','返回本机备份','secondary top');
 }
 function result(value){
  const split=value.indexOf('|'),s=current;
  let info;
  try{info=JSON.parse(value.slice(split+1));}catch{info={};}
  if(!live(s)||+value.slice(0,split)!==s.id){release(info);return;}
  if(!info?.token||!Array.isArray(info.parts)||!info.parts.length)
   return error(info?.error||'未能核对目录和素材，请稍后重试。');
  s.token=info.token;s.parts=info.parts;
  draw(s);
 }
 function draw(s){
  const all=s.saved.size===s.parts.length,many=s.parts.length>1;
  const box=$('#shelf-volumes');
  box.innerHTML='<small>备份时间 · '+esc(s.stamp||'未注明')+'</small>'+
   (s.changed?'<div class="zip-note">本机内容已变化。这里导出上次备份，需要新内容请返回更新。'+btn('shelf:panel','返回本机备份','secondary top')+'</div>':'')+
   '<strong>'+(all?'已保存全部 '+s.parts.length+' 卷':many?'分卷保存 · '+s.saved.size+' / '+s.parts.length:'可保存为一份 ZIP')+'</strong>'+
   (many?'<small>每卷是独立的 ZIP。请逐份保存，再在新设备按序导入。每本手帐都在同一卷内。收藏与计划随第 1 卷保存。退出后保存进度会重置。</small>':'')+
   s.parts.map((a,i)=>{
    const state=s.busy===i?'正在保存…':s.saved.has(i)?'已保存 · 再存':many?'保存本卷':'选择保存位置';
    return '<div class="volume-row"><div><b>'+(many?'第 '+(i+1)+' 卷 · ':'')+a.books+' 本手帐 · '+a.records+' 条观察 · '+a.memos+' 篇笔记</b>'+
     '<small>'+a.files+' 份素材 · '+(a.bytes/1048576).toFixed(2)+' MiB</small></div>'+
     '<button data-act="shelf:zip,'+i+'" '+(s.busy!==null?'disabled':'')+' class="'+(s.saved.has(i)?'secondary':'primary')+'">'+state+'</button></div>';
   }).join('')+
   (s.problem?'<div role="alert" class="zip-note">'+esc(s.problem)+'</div>':'')+
   '<small>'+(all?'请在新设备导入并逐本检查，再处理旧副本。':'空间按未压缩素材估算。同卷内重复文件只存一次。')+
   ' 不含进行中的点数、帖子草稿、回收站或收到的整本。</small>';
  const cancel=box.parentNode.querySelector('[data-act="close"] span');
  if(cancel)cancel.textContent=s.saved.size?'完成并返回':'取消';
 }
 function write(i){
  const s=current;
  if(!live(s)||s.busy!==null||!s.parts?.[i])return;
  s.busy=i;s.problem='';draw(s);
  try{native.shelfPart(s.token,i);}catch{done('failed');}
 }
 function done(status){
  const s=current;
  if(!s||s.busy===null)return toast(status==='saved'?'ZIP 存档已导出':status==='cancel'?'已取消导出':'导出未完成，请重试。');
  const i=s.busy;s.busy=null;
  if(!live(s)||s.dismissed){
   release(s);current=null;
   return toast(status==='saved'?'第 '+(i+1)+' 卷已保存':status==='cancel'?'已取消保存':'保存失败，请重新导出');
  }
  if(status==='saved'){s.saved.add(i);Outing.hit(true);}
  else s.problem=status==='cancel'?'已取消，请重新选择保存位置。':'保存失败。请保留原件，不要使用未写完的文件。检查空间和素材后重试。';
  draw(s);
 }
 return {start,dismiss,result,done,write};
})();
