'use strict';
const Migration=(()=>{
 function open(){
  const signed=!!SocialUI.memberId();
  const choice=(op,glyph,title,note)=>'<button class="move-choice" data-act="move:'+op+'"><i>'+icon(glyph,21)+'</i><span><b>'+title+'</b><small>'+note+'</small></span><em aria-hidden="true">›</em></button>';
  sheet('从微信迁移','',
   '<div class="move-cover"><small>羽迹　/　微信迁移</small><b>把手帐带到新设备</b><span>原件留在微信，本机已有资料保留。</span></div>'+
   '<div class="move-guide"><b>从电脑或微信导入</b><ol class="move-steps"><li>在小程序「我的 → 迁移到安卓」选资料，扫码传到电脑或生成文件。</li><li>把核验好的 .birdbackup 复制到手机「下载」。分批文件请按序逐份选择。</li><li>核对手帐和观察数量，确认后导入。</li></ol>'+
   btn('move:file','选择备份文件','primary','toDevice')+
   '<small>导入手帐无需登录。导入微信存稿请先登录，再单独勾选。保留电脑副本，到「手帐」逐本核对。</small></div>'+
   choice('cloud','lock','取回私人备份',signed?'查看当前鸟友号的云端副本':'用私人同步码连接，查看云端副本')+
   (signed?choice('account','chat','当前鸟友号','查看账号或切换连接'):
    choice('pair','chat','临时连接鸟友号','一小时 · 用于讨论和消息')+
    choice('adopt','edit','为原鸟友号设置密码','仅首次设置 · 绑定码与临时码不可混用'))+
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
