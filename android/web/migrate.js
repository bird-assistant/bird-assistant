'use strict';
const Migration=(()=>{
 function open(){
  const signed=!!SocialUI.memberId();
  const choice=(op,glyph,title,note)=>'<button class="move-choice" data-act="move:'+op+'"><i>'+icon(glyph,21)+'</i><span><b>'+title+'</b><small>'+note+'</small></span><em aria-hidden="true">›</em></button>';
  sheet('从微信迁移','',
   '<div class="move-cover"><small>微信小程序　→　羽迹</small><b>把观察带到新设备</b><span>原件留在微信，核对后再导入。</span></div>'+
   '<div class="move-guide"><b>带走本机资料</b><p>小程序「我的 → 迁移到安卓」导出 .birdbackup，发给自己的文件传输助手，保存到「下载」。旧版可从「本机备份与恢复」导出，记得勾选私人观察。</p>'+
   btn('move:file','选择备份文件','primary','toDevice')+
   '<small>离线导入图文和音视频观察、手帐、笔记与收藏地点。</small></div>'+
   choice('cloud','lock','取回私人备份',signed?'查看当前鸟友号的云端副本':'用私人同步码连接，查看云端副本')+
   (signed?choice('account','chat','当前鸟友号','查看账号或切换连接'):
    choice('pair','chat','临时连接鸟友号','一小时 · 用于讨论和消息')+
    choice('adopt','edit','为原鸟友号设置密码','首次设置需独立登录绑定码'))+
   '<div class="move-foot">连接账号不会自动搬入本机文件。请保留原件，勿将备份或验证码发给他人。</div>');
  $('.sheet').classList.add('move-panel');
 }
 function act(op){
  if(op==='open')return open();
  closeSheet();
  if(op==='account')return SocialUI.act('account');
  if(op==='file'||(op==='cloud'&&SocialUI.memberId())){
   if(page!=='storage')go('storage');
   return op==='file'?Shelf.act('pickZip'):CloudShelf.act('receive');
  }
  if(['cloud','adopt','pair'].includes(op))SocialUI.migrationLogin(op==='adopt'?'adopt':'pair',op==='cloud');
 }
 return {act};
})();
