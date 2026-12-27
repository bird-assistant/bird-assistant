'use strict';
// Editing an existing publication has its own session. It must never consume a
// pending composer's attachments or swap an approved byline to a newer nickname.
const Revision=(()=>{
 let draft=null;
 const count=s=>Array.from(s).length;
 const valid=p=>p&&/^post_[0-9a-f]{32}$/.test(p.id)&&/^[0-9a-f]{64}$/.test(p.version)&&
  typeof p.title==='string'&&typeof p.body==='string'&&typeof p.anonymous==='boolean';
 const limit=d=>2000-count(d.extra);
 const changedText=d=>d.title.trim()!==d.p.title||d.text.trim()+d.extra!==d.p.body;
 const changed=d=>changedText(d)||d.anon!==d.p.anonymous;
 function start(row,p,replace=false){
  if(!valid(p)||row.id!==p.id)return toast('无法读取这篇讨论的版本，请刷新。');
  const text=PhotoCards.caption(p).body;
  draft={row,p,text,title:p.title,anon:p.anonymous,extra:p.body.slice(text.length),sending:false};
  if(replace){closeSheet();render();}else go('composePost');
 }
 function name(d){return d.anon?'匿名鸟友':(d.p.anonymous?d.p.nickname:d.p.publishedName)||'署名鸟友';}
 function visibility(d){
  const lock=d.p.attributionLock;
  const label=d.anon?'匿名发布':'署名 · '+name(d);
  return lock?'<div class="post-mode locked">'+icon('lock',18)+'<span>'+esc(label)+'<small>'+esc(lock)+'</small></span></div>':
   '<button role="switch" class="post-mode" data-act="so:signature" aria-checked="'+!d.anon+'">'+
    icon(d.anon?'lock':'user',18)+'<span>'+esc(label)+'</span><span class="toggle"><i></i></span></button>';
 }
 function screen(){
  const d=draft,pics=publicPhotos(d.row),note=d.extra?'保留原附件与拍摄参数':'原附件保持不变';
  const strip=pics.length||d.extra||(d.row.clips||[]).length||d.row.book?
   '<div class="rev-media">'+(pics.length?'<img src="'+esc(preview(pics[0].image))+'" alt="">':icon('lock',19))+
   '<span>'+note+'</span></div>':'';
  return bar('编辑讨论')+'<div class="post-form revision"><label for="discussionTitle">标题 <small>选填</small></label>'+
   '<input id="discussionTitle" maxlength="200" value="'+esc(d.title)+'">'+
   '<label for="discussionText">正文 <small id="limit"></small></label>'+
   '<textarea id="discussionText" rows="6" maxlength="4000">'+esc(d.text)+'</textarea>'+
   strip+'<div id="signature">'+visibility(d)+'</div>'+
   '<p role="status" id="revisionInfo"></p><div class="rev-tools">'+
   btn('so:compareRevision','查看原文','rev-old')+btn('so:confirmRevision','确认修改','primary','edit')+'</div></div>';
 }
 function info(message){
  const d=draft;if(!d||!$('#revisionInfo'))return;
  const n=count(d.text),max=limit(d);
  $('#limit').textContent=n+' / '+max;
  const fault=count(d.title)>100?'标题最多 100 字':n>max?'正文超出 '+(n-max)+' 字':
   !d.text.trim()&&!d.p.canEmptyBody?'请填写正文':'';
  const hide=!changedText(d)&&!d.p.anonymous&&d.anon&&d.p.status==='approved';
  $('#revisionInfo').textContent=message||fault||(hide?'仅隐藏署名，帖子继续公开。':'修改后需重新审核，审核期间仅自己可见。');
  $('[data-act="so:confirmRevision"]').disabled=d.sending||!!fault||!changed(d);
  for(const el of document.querySelectorAll('.revision input,.revision textarea,.revision button:not(.primary)'))el.disabled=d.sending;
 }
 function bind(){
  const d=draft;
  for(const el of [$('#discussionText'),$('#discussionTitle')])el.oninput=()=>{
   d.title=$('#discussionTitle').value;d.text=$('#discussionText').value;info();
  };
  info();
 }
 function backGuard(){
  if(!draft)return false;
  if(draft.sending){toast('正在处理，请稍候');return true;}
  if(!changed(draft)){draft=null;return false;}
  sheet('放弃本次修改？','原帖不会改变。取消可继续编辑。',btn('so:discardRevision','放弃修改','danger'));
  return true;
 }
 function confirm(){
  const d=draft;if(!d||$('[data-act="so:confirmRevision"]').disabled)return;
  const reveal=d.p.anonymous&&!d.anon;
  sheet(reveal?'公开署名「'+name(d)+'」？':'确认修改讨论？',
   (reveal?'将显示你的头像和署名，读者可以访问你的主页。':'')+$('#revisionInfo').textContent,
   btn('so:saveRevision',reveal?'公开署名并提交':'确认提交'));
 }
 async function send(reload,done){
  const d=draft;
  if(!d||d.sending||!$('.sheet [data-act="so:'+(reload?'reloadRevision':'saveRevision')+'"]'))return;
  closeSheet();d.sending=true;info(reload?'正在读取新版本…':'正在提交…');
  try{
   const p=d.p;
   const result=await SocialUI.call(reload?'editPost':'revisePost',reload?{id:p.id}:
    {id:p.id,title:d.title.trim(),body:d.text.trim()+d.extra,anonymous:d.anon,version:p.version,
     confirm_attribution:p.anonymous&&!d.anon});
   if(d!==draft||page!=='composePost')return;
   if(!result||result.id!==p.id||(reload?!valid(result):!['approved','pending'].includes(result.status)))throw 0;
   if(reload)return start(d.row,result,true);
   draft=null;done(p.id,result.status,name(d),d.title.trim());
  }catch(code){
   if(d!==draft||page!=='composePost')return;
   d.sending=false;info(SocialUI.errorText(code)+'。本次修改仍在。');
   if(code===409)sheet('原帖或署名已变化','取消可保留并复制刚写的文字。重新读取将替换本次修改。',btn('so:reloadRevision','放弃修改并重新读取','danger'));
  }
 }
 function act(cmd,done){
  const d=draft;
  if(!d||page!=='composePost'||d.sending)return;
  switch(cmd){
   case 'signature':
    if(!d.p.attributionLock){d.anon=!d.anon;$('#signature').innerHTML=visibility(d);info();}return;
   case 'compareRevision':return sheet(d.p.title||'原文',PhotoCards.caption(d.p).body||'仅附件','');
   case 'discardRevision':draft=null;closeSheet();return back();
   case 'confirmRevision':return confirm();
   case 'saveRevision':case 'reloadRevision':return send(cmd==='reloadRevision',done);
  }
 }
 return {start,active:()=>!!draft,clear:()=>{draft=null;},backGuard,screen,bind,act};
})();
