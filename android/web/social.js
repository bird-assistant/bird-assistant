'use strict';
// Account data, drafts and conversation pages are deliberately session-only.
const SocialUI=(()=>{
 let me=null,epoch=0,serial=0,view='latest',scope='all',rooms=[],active=null,lines=[],more=false,
     cache={},drafts={},jobs=new Map(),busyKeys=new Set(),waiting=false,problem='',searchText='',seq=0;
 let noteText='';
 let deadline=0,expiry,polling=false,returnScroll=null,postDraft={title:'',body:''};
 const authenticating=op=>['pair','login','register','adopt'].includes(op);
 let loginMethod='',authJob=null,remembered=false,renewable=false,restoring='',renewal=null;
 let connected=false,dirty=false,coalescing=0,quietRefresh=false;
 function live(value){
  let item;
  try{item=JSON.parse(value);}catch{return;}
  if(!me||item.owner!==me.id)return;
  if(item.type==='down'){connected=false;return;}
  if(item.type==='ready')connected=true;
  else if(item.type!=='changed')return;
  if(page==='inbox'||(page==='thread'&&active&&(!item.room||item.room===active.id))){
   dirty=true;schedule();
  }
 }
 function schedule(wait=130){
  if(!coalescing)coalescing=setTimeout(flush,wait);
 }
 async function flush(){
  coalescing=0;
  if(!dirty||!me||document.hidden||!['inbox','thread'].includes(page))return;
  if(polling||waiting||busyKeys.size||overlay.firstChild||quietRefresh){schedule(800);return;}
  if(page==='thread'){
   const stream=$('.stream');
   if(!stream||problem)return;
   if(!atTail(stream)){
    const stamp=$('.stamp');
    if(stamp)stamp.textContent='有新消息，滑到底部查看';
    return;
   }
   dirty=false;await receiveNew();
  }else{
   dirty=false;quietRefresh=true;
   try{await loadRooms(true);}finally{quietRefresh=false;}
  }
 }
 document.addEventListener('scroll',e=>{
  if(dirty&&page==='thread'&&e.target.classList&&e.target.classList.contains('stream')&&atTail(e.target))schedule();
 },true);
 function arm(result){
  if(native.liveChat)native.liveChat(!document.hidden);
  clearTimeout(expiry);
  renewable=result.renewable===true;remembered=result.remembered===true;
  const life=Math.max(1,Math.min(loginMethod==='pair'?3600:86400,Number(result.sessionSeconds)||3600));
  deadline=Date.now()+Math.max(1,life-10)*1000;
  expiry=setTimeout(checkSession,Math.max(1000,deadline-Date.now()-(renewable?90000:0)));
 }
 function checkSession(){
  if(!me||document.hidden)return;
  if(renewable&&deadline-Date.now()<=91000)return renew().catch(()=>{});
  if(Date.now()>=deadline)expire();
 }
 function renew(){
  if(renewal)return renewal;
  const stamp=epoch;
  renewal=call('renew').then(result=>{
   if(stamp===epoch)arm(result);
  }).catch(code=>{
   if(stamp===epoch){
    clearTimeout(expiry);
    expiry=setTimeout(checkSession,30000);
   }
   throw code;
  }).finally(()=>{if(stamp===epoch)renewal=null;});
  return renewal;
 }
 function restorePanel(){
  const busy=restoring==='loading';
  sheet(busy?'正在恢复登录':'暂时无法恢复登录',busy?'正在核对上次登录的账号。可先浏览本机内容。':'请检查网络后重试。切换账号会清除此设备上的登录信息。',
   '<div class="restore-state">'+(busy?'':btn('so:retryLogin','重试','primary'))+
   btn('so:switchLogin','切换账号','secondary top')+'</div>');
 }
 async function restore(){
  if(!native.savedLogin||me||authJob||restoring==='loading')return;
  if(!native.savedLogin()){
   if(restoring){restoring='';native.logout();if($('.restore-state')){closeSheet();connect();}}
   return;
  }
  const stamp=epoch;
  restoring='loading';
  if(!online){online=true;native.permission(true);}
  if($('.restore-state'))restorePanel();
  try{
   const result=await call('resume');
   if(stamp!==epoch)return;
   restoring='';me=result;loginMethod='login';arm(result);
   Portraits.remember(me.profile,me.id);
   if($('.restore-state')){closeSheet();connect();}
   if(page==='user'||page==='privacy')render(window.scrollY);
   if(['chat','post'].includes(page)&&!overlay.firstChild&&!document.querySelector('textarea:focus,input:focus')){
    fetchPublic(page==='chat'?'posts':netPage);render(window.scrollY);
   }
  }catch(code){
   if(stamp!==epoch)return;
   if(code===401||!native.savedLogin()){
    native.logout();restoring='';
    if($('.restore-state')){closeSheet();connect();}
    toast('登录已失效，请重新登录');
   }else{
    restoring='retry';
    if($('.restore-state'))restorePanel();
   }
  }
 }
 function reconnect(){
  if(document.hidden)return;
  if(restoring==='retry')restore();
  else if(me)checkSession();
 }
 window.addEventListener('online',reconnect);
 const expire=()=>signOut('会话已过期，已清除本次消息');
 function leave(){
  dirty=false;
  noteText='';
  ++seq;waiting=false;problem='';
  if(page==='thread'){returnScroll=null;lines=[];more=false;active=null;}
 }
 document.addEventListener('visibilitychange',()=>{
  if(me&&native.liveChat)native.liveChat(!document.hidden);
  if(document.hidden)connected=false;
  if(!document.hidden&&restoring==='retry')restore();
  if(!document.hidden&&me){
   if(deadline-Date.now()<=(renewable?91000:0))checkSession();
   else if(!selection&&!busyKeys.has('saveFace'))syncProfile(false).catch(()=>{});
  }
 });
 const icons={like:'👍',love:'❤️',laugh:'😄',wow:'😮',sad:'😢',bird:'🐦'};
 const names={like:'赞',love:'喜爱',laugh:'开心',wow:'惊讶',sad:'难过',bird:'小鸟'};
 const own=()=>!!me;
 const publicID=id=>/^post_[0-9a-f]{32}$/.test(id);
 const bookmarks=()=>Array.isArray(data.savedPosts)?data.savedPosts.filter(p=>p&&publicID(p.id)):[];
 const activeList=()=>view==='latest'?network.posts:view==='local'?{items:bookmarks()}:cache[view];
 const ref=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>('0'+n.toString(16)).slice(-2)).join('');
 const words=(s,n)=>Array.from(String(s||'')).slice(0,n).join('');
 const snippet=m=>m.card?(m.card.title||'分享内容'):m.body||'';
 function time(s){
  const d=new Date(s);
  return !s||isNaN(d.getTime())?'':d.toDateString()===new Date().toDateString()?d.toTimeString().slice(0,5):[d.getMonth()+1,d.getDate()].join('月')+'日';
 }
 const errorText=n=>({401:'连接已失效，请重新连接',403:'当前没有操作权限',404:'内容不可用或服务尚未更新',409:'内容有变化，请刷新',410:'请重新选择图片',413:'附件过大，请换一个文件',422:'请检查输入内容',429:'操作频繁，稍后再试',503:'服务器尚未开启安卓连接'}[n]||'网络暂不可用，请稍后重试');
 function reset(){
  CloudShelf.reset();
  Writing.close();
  Film.close();
  if(native.liveChat)native.liveChat(false);
  clearTimeout(coalescing);coalescing=0;connected=dirty=quietRefresh=false;
  if(FieldPages.active())FieldPages.pop(true,true);Atlas.clearPrivate();FieldDesk.clear();Flock.clear();Revision.clear();Reading.reset();parent=null;selection=null;profileJob++;Portraits.clear();Threads.clear();
  clearTimeout(expiry);renewal=null;restoring='';remembered=renewable=false;deadline=0;loginMethod='';authJob=null;noteText='';parked=[];deleting=null;postDraft={title:'',body:''};jumpReplies=false;epoch++;seq++;jobs.forEach(v=>clearTimeout(v.timer));jobs.clear();busyKeys.clear();
  polling=false;returnScroll=null;active=me=null;view='latest';scope='all';rooms=[];lines=[];drafts={};cache={};searchText=problem='';waiting=false;more=false;
 }
 function signOut(msg){
  if(native.logout)native.logout();
  reset();closeSheet();requestID++;pending=failed=false;network={};netPage='posts';
  if(online)fetchPublic('posts');
  go('chat',true);toast(msg);
 }
 function beforeRequest(){
  if(me&&renewable&&(renewal||Date.now()>=deadline))return renew();
  return null;
 }
 function call(op,args={},issued){
  const ready=op==='renew'?null:beforeRequest();
  if(ready)return ready.then(()=>call(op,args,issued));
  return new Promise((resolve,reject)=>{
   if(me&&!renewable&&Date.now()>=deadline){expire();reject(401);return;}
   if(!native.social||!online){reject(503);return;}
   const id=++serial,timer=setTimeout(()=>{jobs.delete(id);if(issued&&native.stopArchive)native.stopArchive(id);if(authenticating(op))native.logout();reject(0);},issued?600000:(op==='pageAssist'||op==='forumWriting'||op==='prose'||op==='noteAnswer'||op==='journalAI'||op==='tripPlan'||['findContext','findAdvice','findPlace'].includes(op))?80000:['upload','observationPhoto','coverPhoto'].includes(op)?75000:(op==='resume'||authenticating(op))?45000:26000);
   jobs.set(id,{timer,resolve,reject,op});
   try{
    if(issued&&!issued(id,()=>{clearTimeout(timer);jobs.delete(id);if(native.stopArchive)native.stopArchive(id);reject(499);})){
     clearTimeout(timer);jobs.delete(id);reject(499);return;
    }
    native.social(op,JSON.stringify(args),id);
   }catch{clearTimeout(timer);jobs.delete(id);reject(0);}
  });
 }
 function receive(type,value){
  const id=Number(type.slice(7)),task=jobs.get(id);
  if(!task)return;
  jobs.delete(id);clearTimeout(task.timer);
  // A reply racing a lost connection must not leave its form busy until timeout.
  if(!online)return task.reject(499);
  let result;
  try{result=JSON.parse(value);}catch{}
  if(result&&result.result)return task.resolve(result.result);
  if(result&&result.error===401&&!authenticating(task.op)&&task.op!=='resume'){
   task.reject(401);signOut('会话已过期，已清除本次消息');return;
  }
  task.reject(result&&result.error||0);
 }
 async function once(key,fn){
  if(busyKeys.has(key))return;
  const stamp=epoch;
  busyKeys.add(key);
  try{await fn();}catch(code){if(stamp===epoch)toast(errorText(code));}
  finally{if(stamp===epoch)busyKeys.delete(key);}
 }
 const keepLabel=keep=>keep?'下次打开自动联网登录，不保存密码。':'仅本次登录，退出应用后需重新登录。';
 function connect(mode='login',keep=true,destination=''){
  if(!me&&restoring)return restorePanel();
  if(me){
   sheet(me.profile&&me.profile.nickname||'已连接鸟友号',(loginMethod==='pair'?'微信连接最长一小时。':remembered?'已开启保持登录，长期未使用时需重新登录。':'仅本次登录。')+'退出后清除本次私信、草稿和账号缓存。',(me.profile?row('fl:me','我的鸟友主页','公开作品与标签','user'):'')+(me.profile?profileRow().replace('so:account','so:appearance'):'')+
    AccountDesk.links(loginMethod!=='pair',remembered)+btn('so:sync','刷新账号资料','secondary top','refresh')+btn('so:logout',loginMethod==='pair'?'断开连接':'退出登录','danger top'));
   return;
  }
  const create=mode==='register'||mode==='adopt',link=mode==='adopt',wechat=mode==='pair';
  const code='<label for="pairCode">'+(link?'独立登录绑定码':'一次性连接码')+'</label><input id="pairCode" placeholder="XXXX XXXX XXXX" autocomplete="off" maxlength="16" autocapitalize="characters" spellcheck="false" enterkeyhint="done">';
  const fields='<label for="loginID">'+(create?'用户名':'用户名或邮箱')+'</label><input id="loginID" type="text" maxlength="'+(create?32:254)+'" placeholder="'+(create?'3–32 位字母、数字或 . _ -':'输入用户名或邮箱')+'" autocomplete="username" enterkeyhint="next" autocapitalize="none" spellcheck="false">'+
   (create?'<label for="loginEmail">邮箱（选填）</label><input id="loginEmail" type="email" autocomplete="email" maxlength="254" placeholder="可用于登录" enterkeyhint="next">':'')+
   '<label for="loginPass">密码</label><div class="secret-field"><input id="loginPass" type="password" placeholder="'+(create?'8–128 位':'输入密码')+'" autocomplete="'+(create?'new-password':'current-password')+'" enterkeyhint="'+(link?'next':'done')+'"><button aria-label="显示密码" aria-pressed="false" data-act="so:reveal"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12 Q12 -3 22 12 Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M4 4 L20 20"/></svg></button></div>';
  const help='<div class="code-help"><b>微信小程序 · 我的 → 迁移到安卓</b><span>'+
   (link?'点「为原鸟友号设置独立登录」，两分钟内输入绑定码。只用于首次设置密码。若提示绑定服务不可用，请先选「微信连接」，无需另注册。':
    '两分钟内输入临时连接码。要取回云端备份，请选择「连接安卓并允许私人同步」。')+'</span></div>';
  sheet(wechat?'微信小程序连接':create?(link?'绑定鸟友号':'注册羽迹'):'登录羽迹','', '<div class="sign-in" data-mode="'+mode+'">'+
   '<div class="auth-modes">'+[['login','登录'],['register','注册'],['pair','微信连接']].map(([key,label])=>'<button data-act="so:auth,'+key+'" aria-pressed="'+(key===(link?'register':mode))+'">'+label+'</button>').join('')+'</div>'+
   (wechat?help+code:(create?'<button class="bind-id" data-act="so:auth,'+(link?'register':'adopt')+'" role="switch" aria-checked="'+link+'"><span>沿用微信小程序的鸟友号</span><span class="toggle"><i></i></span></button>':'')+fields+(link?help+code:''))+
   (wechat?'':'<button class="bind-id keep-login" data-act="so:keepLogin" role="switch" aria-checked="'+keep+'"><span>保持登录</span><span class="toggle"><i></i></span></button>')+
   '<small class="pair-note" role="status"></small>'+btn('so:pair',wechat?'连接一小时':link?'绑定并登录':create?'创建新账号':'登录','primary')+
   '<small class="signin-policy">'+(wechat?'临时连接一小时，不会设置密码。本机照片与手帐另用备份迁移。':
    (link?'为原鸟友号添加密码。微信本机资料仍需另行导入。':create?'新账号不含微信资料。':'')+
    '<span id="keepHint">'+keepLabel(keep)+'</span>')+'</small>'+btn('policy','在线隐私政策','policy-link')+'</div>');
  const panel=$('.sign-in'),box=panel.closest('.sheet');
  panel.dataset.keep=String(keep);
  if(destination){
   panel.dataset.destination=destination;
   const msg=document.createElement('p');
   msg.textContent=destination==='days'?'登录后继续签到。成就徽章需独立账号。':destination==='writeNew'?'登录后直接打开千问帮写，核对后再放入草稿。':'登录后继续写讨论。';
   panel.insertBefore(msg,panel.firstChild);
  }
  box.classList.add('account-panel');
  box.querySelector('p').remove();
  panel.addEventListener('keydown',e=>{
   if(e.key!=='Enter'||e.isComposing||e.target.tagName!=='INPUT')return;
   e.preventDefault();
   const inputs=Array.from(panel.querySelectorAll('input')),next=inputs[inputs.indexOf(e.target)+1];
   if(next)next.focus();else if(!e.repeat)panel.querySelector('[data-act="so:pair"]').click();
  });
 }
 function cancelAuth(){
  if(!authJob)return;
  authJob=null;native.logout();
  for(const [id,task] of jobs)if(authenticating(task.op)){
   clearTimeout(task.timer);jobs.delete(id);task.reject(0);
  }
 }
 async function pair(){
  const panel=$('.sign-in');
  if(!panel||authJob)return;
  const op=panel.dataset.mode,args={},status=panel.querySelector('.pair-note');
  function invalid(text,input){status.textContent=text;input.focus();Typing.schedule();}
  if(op!=='pair'){
   const id=$('#loginID'),pw=$('#loginPass'),name=id.value.trim(),mail=$('#loginEmail');
   if(name.length<3)return invalid('请输入用户名或邮箱',id);
   if(op==='login')args.account=name;
   else{
    if(!/^[A-Za-z0-9_.-]{3,32}$/.test(name))return invalid('用户名限 3–32 位字母、数字或 . _ -',id);
    if(!mail.validity.valid)return invalid('请检查邮箱地址',mail);
    args.username=name;if(mail.value.trim())args.email=mail.value.trim();
   }
   if(!pw.value||pw.value.trim()!==pw.value||Array.from(pw.value).length>128||(op!=='login'&&Array.from(pw.value).length<8))
    return invalid(op==='login'?'请输入密码，首尾不能有空格':'密码需 8–128 位，首尾不能有空格',pw);
   args.password=pw.value;args.remember=panel.querySelector('.keep-login').getAttribute('aria-checked')==='true';
  }
  if(op==='pair'||op==='adopt'){
   const input=$('#pairCode');args.code=input.value.replace(/[ -]/g,'').toUpperCase();
   if(!/^[2-9A-HJ-NP-Z]{12}$/.test(args.code))return invalid(op==='adopt'?'请输入 12 位独立登录绑定码，临时连接码不能用于设置密码':'请输入 12 位连接码',input);
  }
  const controls=panel.querySelectorAll('input,button');
  controls.forEach(b=>b.disabled=true);status.textContent='正在验证…';
  authJob=panel;
  try{
   if(!online){native.permission(true);online=true;}
   const result=await call(op,args);
   if(authJob!==panel)return;
   authJob=null;
   if(!panel.isConnected){native.logout();return;}

   closeSheet();reset();me=result;loginMethod=op;Portraits.remember(me.profile,me.id);
   arm(result);requestID++;network={};pending=failed=false;feedMode='list';
   if(panel.dataset.destination==='receive')Migration.act('cloud');
   else if(['compose','writeNew','days'].includes(panel.dataset.destination)){
    if(panel.dataset.destination==='days'){render(window.scrollY);AccountDesk.act('days',me.profile||{},op!=='pair');}
    else actLocal(panel.dataset.destination);
   }else if(page==='studio')Studio.act('layout');else if(page==='map')Atlas.act('tiles');
   else if(page==='user')render(window.scrollY);
   else if(page==='post'&&publicID(netPage)){jumpReplies=true;fetchPublic(netPage);render();}
   else{fetchPublic('posts');go('chat',true);}
   toast(op==='pair'?'已连接 · 私信仅保留在本次会话':args.remember&&!remembered?'已登录，本机暂时无法保持登录':'已登录羽迹');
  }catch(n){
   if(authJob!==panel)return;
   authJob=null;controls.forEach(b=>b.disabled=false);
   if($('#loginPass'))$('#loginPass').value='';
   if(panel.querySelector('#pairCode'))panel.querySelector('#pairCode').value='';
   if(op==='adopt'){
    const unavailable=[404,405,503].includes(n);
    status.textContent=unavailable?'绑定服务暂不可用。可以先临时连接原鸟友号。手帐迁移请在「我的」选择「从微信迁移」。':
     n===401?'独立登录绑定码无效或已过期。请回小程序重新生成绑定码，临时连接码不能用于设置密码。':
     n===409?'用户名或邮箱已被使用，或此鸟友号已设置过密码。已有密码请直接登录。':
     !n||n>=500?'未收到绑定确认。先用刚填的用户名和密码登录，避免重复绑定。':
     n===422?'请核对用户名、邮箱与密码，再使用新的独立登录绑定码。':errorText(n);
    if(unavailable||n===409||!n||n>=500){
     status.insertAdjacentHTML('beforeend',btn('so:auth,'+(unavailable?'pair':'login'),unavailable?'改用微信临时连接':'返回登录','secondary top'));
    }
   }else{
    status.textContent=n===401?(op==='login'?'账号或密码错误。':'临时连接码无效或已过期，请生成新码。'):
     n===409?'用户名、邮箱或鸟友号已绑定，请直接登录。':n===503?'服务暂未开启此登录方式。':
     !n&&op==='register'?'未收到确认，请先尝试用新账号登录。':errorText(n);
   }
   status.scrollIntoView({block:'nearest'});
  }
 }
 function tabs(id,options,index){
  return '<div class="elastic" data-track="'+id+'">'+options.map(([key,label])=>
    '<button data-act="so:'+key+'" aria-pressed="'+(key===index)+'">'+label+'</button>').join('')+'</div>';
 }
 function heading(){
  if(!online&&!Walk.preview())return head('鸟友讨论');
  return head('鸟友讨论',
   circle('map','pin','查看公开鸟讯')+circle('so:inbox','chat','私信与群聊')+(me&&me.profile&&!Walk.preview()?'<button class="round avatar-entry" aria-label="查看账号或退出" data-act="so:account">'+Portraits.face(me.profile,me.profile.nickname)+'</button>':circle('so:account',me?'user':'lock',me?'查看账号或退出':'连接鸟友号')))+'<div class="forum-shore"></div>'+
   tabs('forum',[['latest','最新讨论'],['mine','我的发布'],['bookmarks','我的收藏']],view==='local'?'bookmarks':view);
 }
 function tools(){
  const photos=feedMode==='photos';
  const description=view==='local'?'本机收藏':view==='mine'?'我的发布':view==='bookmarks'?'账号收藏':me?'已连接':'访客浏览';
  return '<div class="feedTools">'+(view==='latest'||view==='mine'?btn('so:compose',draftCount()?'继续写':'发帖','new-post','edit'):'<small>'+description+'</small>')+
   (view==='bookmarks'&&me?btn('so:local','本机收藏','','mark'):view==='local'&&me?btn('so:bookmarks','账号收藏','','mark'):'')+
   (view==='local'?'':btn(photos?'feed:list':'feed:photos',photos?'讨论列表':'本页图集','',photos?'list':'image'))+
   (view==='local'?'':circle(view==='latest'?'reload':'so:retry','refresh','刷新讨论'))+'</div>';
 }
 function alternate(){
  if(view==='latest')return '';
  if(!me&&view==='mine')return empty('user','登录后查看我的发布','查看讨论、鸟讯与审核进度。',btn('so:account','登录羽迹','primary','user'));
  if(waiting||problem)return status();
  const list=activeList();
  if(list&&list.items.length)return feed(list);
  if(view==='mine')return empty('edit','还没有发布帖子','写下观察，或向鸟友请教。',btn('so:compose',draftCount()?'继续写':'发讨论','primary','edit'));
  const local=view==='local';
  const target=local?btn('so:bookmarks','查看账号收藏','secondary'):btn('so:local','查看本机收藏','secondary');
  return empty('mark',local?'本机还没有收藏':'账号还没有收藏',
   local?'轻点帖子下方的书签，收藏到本机。':'登录同一账号，就能查看收藏。',
   '<div class="empty-actions">'+btn('so:latest','看看最新讨论')+(me?target:'')+'</div>');
 }
 function status(){
  return problem?empty('chat','暂时无法打开',problem,btn('so:retry','重新加载')):empty('chat','正在读取…','');
 }
 async function switchList(key,offset=0,refresh=false){
  if(key==='bookmarks'&&!me)key='local';
  view=key;if(!refresh)feedMode='list';problem='';waiting=false;
  const token=++seq;
  if(key==='latest'||key==='local'||!me){if(key==='latest'&&!network.posts&&!pending&&online)fetchPublic('posts');render();return;}
  waiting=true;if(!refresh)render();
  try{
   const rows=await call(key,{offset});
   if(token!==seq)return;
   Portraits.ingest(rows);cache[key]={items:rows.items.filter(p=>p.status!=='withdrawn'&&(p.channel==='post'&&publicID(p.id)||key==='mine'&&p.channel==='map'&&/^map_[0-9a-f]{32}$/.test(p.id))),offset,hasMore:key==='bookmarks'&&!!rows.hasMore};
  }catch(n){if(token===seq)problem=errorText(n);}
  if(token===seq){waiting=false;if(refresh&&Swans.finish(key,!!problem)){problem='';return;}if(page==='chat')render();}
 }
 function toggled(r,key){
  if((!me||view==='local')&&key==='bookmark')return bookmarks().some(p=>p.id===r.id);
  return !!me&&((r.reactions||[]).includes(key)||(key==='bookmark'&&!!r.bookmarked));
 }
 function mineTools(r,index){
  if(!me||view!=='mine'||page!=='chat'||index==='detail'||r.status==='withdrawn')return '';
  const edit=r.channel==='post'&&['approved','pending'].includes(r.status)?
   btn('so:revise,'+index,'编辑','','edit'):'';
  return '<div class="mine-tools">'+edit+btn('so:withdraw,'+index,'撤下发布','')+'</div>';
 }
 function withdraw(index){
  if(view!=='mine'||page!=='chat'||!me||waiting)return;
  const r=locate(index),owner=me.id;
  if(!r||r.status==='withdrawn')return;
  sheet(r.channel==='map'?'撤下地图鸟讯？':'撤下这条讨论？','“'+words(r.title||r.speciesName||r.body||'这条发布',38)+'” 将停止公开。关联的私人观察及手帐原稿会保留。','<button class="danger" id="withdrawNow">确认撤下</button>');
  const b=$('#withdrawNow');
  b.onclick=()=>once('withdraw',async()=>{
   b.disabled=true;
   try{
    await call('withdraw',{owner,id:r.id});
    if(!me||owner!==me.id)return;
    if(b.isConnected)closeSheet();
    delete network[r.id];
    for(const list of [network.posts,cache.mine,cache.bookmarks])
     if(list&&list.items)list.items=list.items.filter(item=>item.id!==r.id);
    let ok=true;
    if(bookmarks().some(item=>item.id===r.id))ok=patch({savedPosts:bookmarks().filter(item=>item.id!==r.id)});
    if(page==='chat')render(window.scrollY);
    toast(ok?'已撤下发布':'已撤下，本机收藏未能清除');
   }finally{b.disabled=false;}
  });
 }
 function actions(r,index){
  const edit=mineTools(r,index);
  if(r.status&&r.status!=='approved')return '<div class="post-actions pending-row"><small class="pending-label">'+
   (r.status==='pending'?'审核中':esc(r.reason||'未公开'))+'</small></div>'+edit;
  const liked=toggled(r,'like'),saved=toggled(r,'bookmark'),local=!me||view==='local';
  const button=(name,asset,pressed,label,count,hint)=>'<button data-act="so:'+name+','+index+'" data-hint="'+hint+'"'+(name!=='respond'?' aria-pressed="'+pressed+'"':'')+
    '><img alt="" src="mini-'+asset+(pressed?'-filled':'')+'.png"><span>'+label+(count>0?' '+count:'')+'</span></button>';
  return '<div class="post-actions">'+button('like','heart',liked,liked?'已赞':'赞',r.likes,'给这条讨论点赞')+
    button('respond','chat',false,'回复',r.replyCount,'查看回复或写回复')+
    button('bookmark','collection',saved,saved?'已收藏':'收藏',0,local?'收藏到本机':'同步到鸟友号')+'</div>'+edit;
 }
 function locate(index){return index==='detail'?network[netPage]:activeList().items[Number(index)];}
 function open(index,reply=false,pic=0){
  const p=locate(index);
  if(!p||!publicID(p.id))return toast('这条记录已不可用');
  if(p.status&&p.status!=='approved'){sheet(p.title||'未公开的帖子',p.body||'暂无正文','');return;}
  PhotoLayout.start(p.id,pic);parent=null;jumpReplies=reply;fetchPublic(p.id);go('post');
 }
 let jumpReplies=false;
 function after(){
  if(page==='thread'&&returnScroll!==null&&$('.stream')){
   $('.stream').scrollTop=returnScroll;returnScroll=null;
  }
  if(jumpReplies&&page==='post'&&$('.discussion')){
   jumpReplies=false;$('.discussion').scrollIntoView({block:'start'});
  }
 }
 async function toggle(key,index){
  const p=locate(index);
  if(!p||!publicID(p.id))return;
  if(key==='like'&&!me)return connect();
  const saved=toggled(p,key),local=key==='bookmark'&&(!me||view==='local');
  const name=key+','+index, origin=page;
  const element=root.querySelector('[data-act="so:'+name+'"]');
  if(local){
   if(!saved&&bookmarks().length>=300)return toast('本机收藏已满，请先整理');
   const ref={id:p.id,title:words(p.title||p.speciesName,100),publicName:p.anonymous?'匿名鸟友':words(p.publicName,40),date:words(p.date,16)};
   if(!patch({savedPosts:saved?bookmarks().filter(x=>x.id!==p.id):[ref,...bookmarks()]}))return;
   toast(saved?'已移出本机收藏':'已收藏到本机');
  }else{
   element.setAttribute('aria-busy','true');
   let res;
   try{res=await call(key,{id:p.id,on:!saved});}
   finally{element.removeAttribute('aria-busy');}
   for(const row of [p,network[p.id],...(network.posts||{}).items||[],...(cache.mine||{}).items||[],...(cache.bookmarks||{}).items||[]]){
    if(row&&row.id===p.id)Object.assign(row,res);
   }
   if(key==='bookmark'&&saved&&cache.bookmarks)cache.bookmarks.items=cache.bookmarks.items.filter(x=>x.id!==p.id);
   toast(key==='like'?(saved?'已取消赞':'已点赞'):(saved?'已取消收藏':'已同步收藏'));
  }
  if(!element||!element.isConnected||page!==origin)return;
  if(key==='bookmark'&&saved&&page==='chat'&&['bookmarks','local'].includes(view)){
   render(window.scrollY);return;
  }
  const temp=document.createElement('div');temp.innerHTML=actions(p,index);
  const next=temp.querySelector('[data-act="so:'+name+'"]');
  element.replaceWith(next);next.querySelector('img').classList.add('wiggle');
 }
 function replyLike(r,i){
  return '<button aria-label="给回复点赞" data-hint="给回复点赞" data-act="so:replyLike,'+i+'" aria-pressed="'+!!r.liked+'">'+
   '<img alt="" src="mini-heart'+(r.liked?'-filled':'')+'.png">'+(r.likes||'赞')+'</button>';
 }
 async function likeReply(i){
  if(!me)return connect();
  const post=network[netPage],r=post.replies.filter(x=>x&&x.status==='approved')[i],button=$('[data-act="so:replyLike,'+i+'"]');
  const res=await call('replyLike',{id:post.id,reply:r.id,on:!r.liked});
  Object.assign(r,res);
  if(button.isConnected){
   const div=document.createElement('div');div.innerHTML=replyLike(r,i);
   button.replaceWith(div.firstChild);$('[data-act="so:replyLike,'+i+'"] img').classList.add('wiggle');
  }
 }
 async function revise(i){
  if(!me||view!=='mine'||page!=='chat'||waiting)return;
  const r=locate(i),token=seq,source=$('[data-act="so:revise,'+i+'"]');
  if(!source||!r||!publicID(r.id))return;
  source.disabled=true;
  try{
   const p=await call('editPost',{id:r.id});
   if(token===seq&&source.isConnected&&page==='chat'&&!overlay.firstChild)Revision.start(r,p);
  }finally{source.disabled=false;}
 }
 function revised(id,status,name,title){
  requestID++;pending=failed=false;
  delete network[id];delete network.posts;delete cache.mine;delete cache.bookmarks;
  const saved=bookmarks();
  const ok=!saved.some(r=>r.id===id)||patch({savedPosts:saved.map(r=>r.id===id?
   {...r,title:status==='approved'?title:'审核中的讨论',publicName:status==='approved'?name:''}:r)});
  back();switchList('mine');
  if(ok)toast(status==='pending'?'修改已提交审核':'讨论已更新');
 }
 // The native staging directory is cleared on sign-out. Keep references
 // session-scoped with their title, byline and media edits, in MRU order.
 let parked=[],deleting=null;
 const hasPost=d=>!!(d.title||d.body||d.images&&d.images.length);
 const draftCount=()=>parked.length+Number(hasPost(postDraft));
 const draftTitle=d=>d.title.trim()||(d.body.trim()?'未命名讨论':'附件草稿');
 function updateCount(){
  const node=$('#postDraftCount');
  if(node)node.textContent=draftCount()||'';
 }
 function pickerAction(cmd,i){
  if(!me||page!=='composePost'||Revision.active())return;
  if(postDraft.sending||busyKeys.has('publish')||selection)return toast('请等当前操作结束再切换草稿');
  if(cmd==='drafts')return draftPicker();
  const drawing=$('.draft-picker');
  if(cmd==='discardDraft'){
   const d=deleting;
   if(!d||!$('.draft-confirm')||d.sending||d!==postDraft&&!parked.includes(d))return;
   const top=d===postDraft?0:window.scrollY;
   deleting=null;
   clearImages(d);
   if(d===postDraft)postDraft={title:'',body:''};
   else parked.splice(parked.indexOf(d),1);
   closeSheet();render(top);
   if(draftCount())draftPicker();
   else toast('已删除草稿');
   return;
  }
  if(!drawing)return;
  const d=drawing.entries[Number(i)];
  if(cmd==='dropDraft'&&d){
   deleting=d;
   sheet('删除这份草稿？','「'+words(draftTitle(d),45)+'」和其中的临时附件将被移除，原始素材不受影响。',
    btn('so:discardDraft','删除草稿','danger top draft-confirm'));
   return;
  }
  if((cmd==='newDraft'&&!hasPost(postDraft))||d===postDraft)return closeSheet(true);
  if(cmd==='resumeDraft'){
   if(!d||!parked.includes(d))return;
   parked.splice(parked.indexOf(d),1);
  }else if(cmd!=='newDraft')return;
  if(hasPost(postDraft))parked.unshift(postDraft);
  postDraft=d||{title:'',body:''};
  postDraft.preview=null;
  closeSheet(true);render();
 }
 // Copies are explicit. Never serialize preview tokens, remote attachment IDs or posters.
 function localCopy(op,args){
  return new Promise((resolve,reject)=>{
   if(!me||!native.postShelf)return reject(403);
   const id=++serial,timer=setTimeout(()=>{jobs.delete(id);reject(0);},30000);
   jobs.set(id,{timer,resolve,reject,op:'localCopy'});
   try{native.postShelf(op,JSON.stringify({...args,owner:me.id}),id);}
   catch(e){clearTimeout(timer);jobs.delete(id);reject(0);}
  });
 }
 const imports=()=>(data.wechatPosts||[]).filter(p=>me&&me.id===p.owner);
 function importList(){
  sheet('微信存稿','仅本机当前鸟友号可打开。发布前请检查文字、原图和隐私。手帐成品会作为图片加入。',
   '<div class="box">'+imports().map((p,i)=>row('so:wxView,'+i,p.title||'未命名讨论',p.images.length+' 张图片 · '+p.body.length+' 字','draftPages')).join('')+'</div>'+btn('so:drafts','返回草稿','secondary top'));
 }
 async function importedPost(cmd,i){
  if(!me||page!=='composePost'||postDraft.sending||selection)return;
  if(cmd==='wxList')return importList();
  const p=imports()[i];if(!p)return;
  if(cmd==='wxView'){
   const over=p.title.length>100||p.body.length>2000;
   sheet(p.title||'未命名讨论','在本机打开匿名草稿。原存稿仍会保留。'+(over?'文字超出讨论限制，编辑副本只取标题前 100 字、正文前 2000 字。':''),
    '<article id="reed-import"><p class="wrap">'+esc(p.body)+'</p><div class="reed-photos">'+p.images.map(a=>'<img loading="lazy" src="'+esc(tileSource(a.src))+'" alt="'+esc(a.label)+'">').join('')+'</div></article>'+
    btn('so:wxOpen,'+i,over?'用节选开始编辑':'打开编辑副本','primary top')+btn('so:wxDrop,'+i,'移除这份存稿','danger top')+btn('so:wxList','返回微信存稿','secondary top'));
   $('#reed-import').draft=p;return;
  }
  if($('#reed-import')?.draft!==p)return;
  if(cmd==='wxDrop'){
   sheet('移除微信存稿？','本机导入的这份存稿将被删除。微信原件和已打开的编辑副本不变。',
    '<div id="reed-import">'+btn('so:wxRemove,'+i,'确认移除','danger')+'</div>');
   $('#reed-import').draft=p;return;
  }
  if(cmd==='wxRemove'){
   if(patch({wechatPosts:data.wechatPosts.filter(o=>o!==p)})){closeSheet();draftPicker();}
   return;
  }
  const target=$('#reed-import'),stamp=epoch;
  try{
   const d=await localCopy('wechat',{id:p.id});
   if(!target.isConnected||stamp!==epoch||page!=='composePost'||postDraft.sending||!imports().includes(p)){clearImages(d);return;}
   if(hasPost(postDraft))parked.unshift(postDraft);
   postDraft={title:d.title.slice(0,100),body:d.body.slice(0,2000),signed:false,images:d.images};
   closeSheet();render();toast('已打开微信存稿 · 参数和署名请重新确认');
  }catch{if(target.isConnected)toast('附件无法载入，存稿仍保留。请检查本机素材或关闭其他草稿。');}
 }
 function copyList(result){
  const items=result.items.sort((a,b)=>b.created-a.created);
  const used=Math.ceil(result.used/104857.6)/10;
  const rows=items.map(item=>{
   const title=item.broken?'损坏的副本':item.title||'未命名讨论';
   const d=new Date(item.created),time=(d.getMonth()+1)+' 月 '+d.getDate()+' 日 '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
   return '<div class="copy-row">'+(item.broken?'<span>损坏的副本</span>':row('so:copyOpen,'+item.id,title,time+' · '+item.count+' 份附件','draftPages'))+
     circle('so:copyAsk,'+item.id,'discard','删除本机副本 '+esc(words(title,18)))+'</div>';
  }).join('');
  sheet('本机存稿',items.length+' / '+result.max+' 份 · '+used+' / '+result.limit/1048576+' MiB。打开后生成一份可编辑草稿，原副本仍保留。',
   '<div class="copy-list">'+(rows||'<p>还没有存稿。打开草稿，点「保存到本机」即可留一份副本。</p>')+'</div>'+btn('so:drafts','返回讨论草稿','secondary top','back'));
  $('.copy-list').items=items;
  $('#overlay [data-act=close]').textContent='完成';
 }
 async function copyAction(cmd,id){
  if(!native.postShelf||!me||page!=='composePost'||postDraft.sending||selection||Revision.active())return;
  const target=overlay.querySelector('.sheet'),stamp=epoch;
  if(!target)return;
  const live=()=>target.isConnected&&stamp===epoch&&page==='composePost';
  const item=$('.copy-list')&&$('.copy-list').items.find(x=>x.id===id);
  if(cmd==='copyAsk'&&item){
   sheet('删除本机副本？','将永久移除「'+(item.title||'未命名讨论')+'」的本机副本及其中的附件。不会删除正在编辑的草稿或原始素材。',
    btn('so:copyDelete,'+id,'删除副本','danger top copy-confirm'));
   return;
  }
  if(cmd==='copyPrompt'&&hasPost(postDraft)&&$('.draft-picker')){
   sheet('保存当前草稿？','保存文字、署名和附件副本，包括裁剪前照片及音视频原文件。仅限本机同一鸟友号读取。退出账号或发布后仍保留，卸载时清除。',
    btn('so:copySave','保存到本机','primary top save-copy','storage'));
   return;
  }
  try{
   if(cmd==='copySave'&&$('.save-copy')&&hasPost(postDraft)){
    const {title,body,signed,images=[]}=postDraft;
    const list=images.map(({kind,key,source,crop,shape,specs})=>({kind,key,source:source||'',crop,shape,specs}));
    await localCopy('save',{title,body,signed:!!signed,images:list});
    if(live()){closeSheet();toast('已保存副本 · 从草稿中的「本机存稿」打开');}
   }else if(cmd==='copyList'||(cmd==='copyDelete'&&$('.copy-confirm'))){
    const result=await localCopy(cmd==='copyList'?'list':'delete',{id});
    if(live())copyList(result);
   }else if(cmd==='copyOpen'&&item&&!item.broken){
    const d=await localCopy('open',{id});
    if(!live()){clearImages(d);return;}
    for(const m of d.images)clipDetails(m);
    if(hasPost(postDraft))parked.unshift(postDraft);
    postDraft={title:d.title,body:d.body,signed:!!(d.signed&&me.profile),images:d.images};
    closeSheet();render();toast('已打开副本 · 发布前请重新预览');
   }
  }catch(code){
   if(!live())return;
   toast(code===413?'本机存稿已满，请先删除不需要的副本':code===410?'有附件已失效，请检查后重试':
     code===404?'副本已不存在，请重新打开存稿列表':'操作未完成，请检查设备空间和临时附件数量');
  }
 }
 function draftPicker(){
  deleting=null;
  const entries=hasPost(postDraft)?[postDraft,...parked]:parked.slice();
  const items=entries.map((d,i)=>{
   const list=d.images||[],first=list[0],current=d===postDraft;
   const src=first&&(first.kind==='photo'?'staged/'+first.key+'.jpg':first.poster);
   const media=src?'<img src="'+esc(src)+'" loading="lazy" alt="">':icon(first?(first.kind==='audio'?'mic':'video'):'edit',21);
   const label=draftTitle(d);
   return '<div class="post-draft-row"><button data-act="so:resumeDraft,'+i+'" aria-current="'+current+'">'+
    '<span class="draft-cover">'+media+'</span><span class="draft-copy"><strong><b>'+esc(label)+'</b>'+(current?'<em>当前</em>':'')+'</strong>'+
    '<span>'+esc(d.body.trim()||'还没有正文')+'</span><small>'+(d.signed?'署名':'匿名')+(list.length?' · '+list.length+' 份附件':' · 纯文字')+'</small></span></button>'+
    circle('so:dropDraft,'+i,'discard','删除草稿 '+esc(words(label,20)))+'</div>';
  }).join('');
  Motion.clearExit();
  document.body.classList.add('hasSheet');
  overlay.innerHTML='<div class="shade"><div role="dialog" aria-modal="true" aria-labelledby="draftHeading" class="sheet draft-picker">'+
   '<div class="draft-heading"><div class="draft-grab" aria-hidden="true"></div><div class="between"><h2 id="draftHeading">讨论草稿</h2>'+
   (hasPost(postDraft)?btn('so:newDraft','新建','','plus'):circle('close','cross','关闭草稿列表'))+
   '</div><small>'+(native.postShelf?'临时草稿在退出后清空。需要保留时，请保存副本。':'暂存于本次使用，关闭应用或退出账号后清空。')+'</small>'+
   (native.postShelf?'<div class="copy-tools">'+btn('so:copyList','本机存稿','','storage')+(hasPost(postDraft)?btn('so:copyPrompt','保存到本机','','plus'):'')+'</div>':'')+'</div>'+
   (imports().length?btn('so:wxList','微信存稿 · '+imports().length,'secondary top','draftPages'):'')+
   '<div class="draft-roll">'+(items||'<p>还没有草稿，写下内容或添加附件后会在这里显示。</p>')+'</div>'+
   (hasPost(postDraft)?btn('close','返回编辑','resume-edit'):'')+'</div></div>';
  const box=overlay.querySelector('.draft-picker'),head=box.querySelector('.draft-heading');
  box.entries=entries;
  const drag=new FieldKit.SheetSnap();
  head.ontouchstart=e=>{if(!e.target.closest('button'))drag.begin(e);};
  head.ontouchmove=e=>{
   const y=drag.move(e);
   box.style.transform=y>0&&!Motion.less()?'translateY('+y+'px)':'';
   if(y>0&&e.cancelable)e.preventDefault();
  };
  head.ontouchcancel=()=>{drag.cancel();box.style.transform='';};
  head.ontouchend=e=>{
   const dy=box.getBoundingClientRect().top;
   if(drag.end(e)==='down'){
    if(e.cancelable)e.preventDefault();
    closeSheet(true);
   }else{
    box.style.transform='';
    const shift=dy-box.getBoundingClientRect().top;
    if(shift&&box.animate&&!Motion.less())Motion.playEffect(box,[{transform:'translateY('+shift+'px)'},{transform:'none'}],{duration:180,easing:'ease-out'});
   }
  };
  Typing.schedule();
 }
 function composer(){
  if(Revision.active())return Revision.screen();
  const list='<button class="open-drafts" data-act="so:drafts">'+icon('draftPages',18)+'草稿<span id="postDraftCount">'+(draftCount()||'')+'</span></button>';
  return bar('发讨论',list)+'<div class="post-form">'+
   (native.postShelf?'<div class="draft-life"><small>临时草稿 · 退出账号时清空</small>'+btn('so:keepCopy','保存到本机','','storage')+'</div>':'')+
   '<label for="discussionTitle">标题 <small>选填</small></label>'+
   '<input id="discussionTitle" maxlength="100" placeholder="在哪里遇见了它？" value="'+esc(postDraft.title)+'">'+
   '<div class="draft-body-head"><label for="discussionText">正文 <small id="limit">'+postDraft.body.length+' / 2000</small></label>'+
   btn('so:writePost','千问帮写','quill-link','quill')+'</div>'+
   '<textarea id="discussionText" rows="7" maxlength="2000" placeholder="分享你的观察，或向鸟友提问…">'+esc(postDraft.body)+'</textarea>'+
   '<div class="field-prompt">'+btn('so:scaffold','写作提纲','','list')+
   btn('so:proof','发布前检查','','check')+'</div>'+
   strip(postDraft)+
   (me.profile?'<button role="switch" class="post-mode" data-act="so:byline" aria-checked="'+!!postDraft.signed+'">'+icon(postDraft.signed?'user':'lock',17)+
     '<span>'+esc(postDraft.signed?'署名 · '+me.profile.nickname:'匿名发布')+'</span><span class="toggle"><i></i></span></button>':'<p>匿名发布</p>')+
   '<p>请隐去联系方式和敏感鸟点。'+((postDraft.images||[]).length?'预览时上传照片副本及所选音视频源文件。':'')+'提交后需审核。</p>'+
   '<div id="post-progress" aria-live="polite"></div>'+
   btn('so:preview',(postDraft.images||[]).length?'上传并预览':'预览讨论','primary top')+'</div>';
 }
 function composeHelp(kind){
  const body=$('#discussionText'),subject=$('#discussionTitle'),d=postDraft;
  if(page!=='composePost'||!body||!subject||d.sending||selection)return;
  const raw=[subject.value,body.value].join('\n');
  if(kind==='proof'){
   const warnings=[];
   if(!body.value.trim())warnings.push('正文还没有填写。');
   if(/https?:\/\/|[\w.+-]+@[\w.-]+\.[a-z]+|1[3-9]\d{9}|微信号|联系方式/i.test(raw))warnings.push('可能包含联系方式或外部链接。');
   if(/经度|纬度|坐标|\d{1,3}\.\d{4,}|鸟巢|巢址|繁殖地|GPS/i.test(raw))warnings.push('请核对是否暴露敏感鸟点或坐标。');
   const photos=(d.images||[]).filter(x=>x.kind==='photo').length,other=(d.images||[]).length-photos;
   sheet('发布前检查','本机只检查部分常见文字格式。请自行核对图片背景、原文件信息和鸟点。',
    '<div class="device-status"><div>身份<b>'+(d.signed?'署名':'匿名')+'</b></div><div>正文<b>'+body.value.length+' / 2000</b></div><div>附件<b>'+photos+' 张照片 · '+other+' 份音视频</b></div></div>'+
    (warnings.length?warnings.map(x=>'<p class="proof-warning">'+x+'</p>').join(''):'<p>没有发现常见的文字风险提示。</p>')+
    '<p>本次检查没有上传内容。点击预览时才提交讨论及附件。</p>');
   $('#overlay [data-act=close]').textContent='继续编辑';return;
  }
  const prompts=[
   ['观察小记','当时的环境：\n看到的行为：\n最难忘的一刻：'],
   ['请教鸟种','体型与羽色：\n喙、翅和尾部特征：\n叫声与行为：\n不确定的地方：'],
   ['出行回顾','行程与天气：\n沿途遇见的鸟：\n给下次出行的建议：']
  ];
  sheet('写作提纲','在正文末尾添加提纲，保留已经写好的文字。',prompts.map(([name,hint],i)=>
   '<button class="cell" data-outline="'+i+'"><span class="body">'+name+'<small>'+hint.replace(/：\n/g,' · ')+'</small></span>'+icon('plus',18)+'</button>').join(''));
  for(const el of overlay.querySelectorAll('[data-outline]'))el.onclick=()=>{
   if(!body.isConnected||d!==postDraft||d.sending)return;
   const suffix=(body.value?'\n\n':'')+prompts[Number(el.dataset.outline)][1];
   if(body.value.length+suffix.length>2000)return toast('剩余字数不足，已保留原文。');
   const start=body.value.length+suffix.indexOf('：')+1;
   body.value+=suffix;body.dispatchEvent(new Event('input',{bubbles:true}));
   closeSheet();body.focus();body.setSelectionRange(start,start);
  };
 }
 async function previewPost(){
  const d=postDraft,title=d.title.trim(),body=d.body.trim();
  if(!body)return toast('请先写下讨论内容');
  const el=$('#discussionText'),stamp=epoch,status=$('#post-progress');
  const progress=text=>{if(status&&status.isConnected)status.textContent=text;};
  const controls=root.querySelectorAll('.post-form button,.post-form input,.post-form textarea');
  controls.forEach(b=>b.disabled=true);d.sending=true;
  try{
   const media=await upload(d,(index,total)=>progress('正在准备附件 '+index+' / '+total+'…'));
   progress('正在生成预览…');
   if(!media||!el.isConnected||stamp!==epoch)return;
   const manual=(d.images||[]).filter(m=>m.kind==='photo').map(m=>m.specs||{});
   if(manual.some(row=>Object.keys(row).length))media.publication.manual=manual;
   const res=await call('preview',{title,body,anonymous:!d.signed,...media.publication});
   if(!el.isConnected||d!==postDraft)return;
   d.preview=res.id;
   const sample=res.display.post;
   sheet('确认发布？',(sample.anonymous===false?'署名 · '+sample.publicName:'匿名鸟友')+' · 审核通过后公开',
    '<div class="preview-post"><h3>'+esc(sample.title)+'</h3><div class="wrap">'+esc(sample.body)+'</div>'+strip(d,false)+specSummary(d)+'</div>'+btn('so:publish','提交审核','primary top'));
  }finally{
   progress('');d.sending=false;controls.forEach(b=>b.disabled=false);
   if(d===postDraft&&page==='composePost'&&!el.isConnected&&!Revision.active())render(window.scrollY);
  }
 }
 async function publishPost(){
  const draft=postDraft;
  if(!draft.preview)return;
  const el=overlay.querySelector('.primary'),stamp=epoch;
  el.disabled=draft.sending=true;
  const lock=value=>root.querySelectorAll('.post-form button,.post-form input,.post-form textarea').forEach(n=>n.disabled=value);
  lock(true);
  try{
   await call('publish',{preview:draft.preview});
   if(epoch!==stamp||postDraft!==draft)return;
   clearImages(draft);postDraft={title:'',body:''};
   if(el.isConnected){closeSheet();back();switchList('mine');}
   else if(page==='composePost'&&!Revision.active())render();
   toast('已提交审核，可在「我的发布」查看');
  }finally{
   el.disabled=draft.sending=false;
   if(postDraft===draft&&page==='composePost'&&!Revision.active())lock(false);
  }
 }
 function report(i){
  if(!me)return connect();
  sheet(i==='post'?'举报讨论':'举报这条消息','提交后，审核人员可以查看被举报的内容。',
   '<textarea id="reason" rows="3" aria-label="举报原因" placeholder="请说明原因" maxlength="500"></textarea>'+btn('so:flag,'+i,'提交举报','danger top'));
 }
 async function flag(i){
  const field=$('#reason'),reason=field.value.trim();
  if(!reason)return toast('请说明举报原因');
  const id=i==='post'?network[netPage].id:lines[i].id;
  await call('report',{id,reason});if(field.isConnected)closeSheet();toast('举报已提交');
 }
 // Per-post and per-parent drafts stay in session memory. Clips are scoped to the native session.
 let parent=null,selection=null,profileJob=0;
 const replyPost=()=>network[netPage];
 const parentFor=p=>parent&&parent.post===p.id?Threads.approved(p).find(r=>r.id===parent.id):null;
 function replyDraft(){
  const p=replyPost(),r=parentFor(p),key='post-'+p.id+(r?r.id:'');
  return drafts[key]||(drafts[key]={body:'',images:[],key});
 }
 function inspectDrafts(removeMissing=false){
  if(!native.draftInventory)return null;
  const files=JSON.parse(native.draftInventory());
  if(!files)return null;
  const rows=[];
  let bytes=0,missing=0,removed=0;
  for(const d of [postDraft,...parked,...Object.values(drafts)]){
   const media=d.images||[];
   if(!media.length)continue;
   const ok=m=>Object.prototype.hasOwnProperty.call(files,m.key)&&files[m.key]>0;
   const kept=media.filter(ok),lost=media.length-kept.length;
   bytes+=kept.reduce((n,item)=>n+files[item.key]+(files[item.source]||0),0);
   if(removeMissing&&!d.sending&&lost){
    for(const m of media)if(!ok(m))discardPhoto(m);
    d.images=kept;d.ref=d.preview=null;removed+=lost;
   }else missing+=lost;
   if(d.images.length)rows.push({label:d===postDraft||parked.includes(d)?'发帖':d.key?'回复':'消息',count:d.images.length,lost:removeMissing&&!d.sending?0:lost});
  }
  return {rows,bytes,missing,removed};
 }
 function discardPhoto(m){
  if(!native.dropPhoto)return;
  native.dropPhoto(m.key);
  if(m.source&&m.source!==m.key)native.dropPhoto(m.source);
 }
 function clearImages(d){
  for(const m of d.images||[])discardPhoto(m);
  d.images=[];
 }
 const settingFields={device:'机身',lens:'镜头',focal:'焦距',aperture:'光圈',exposure:'快门',iso:'ISO',focusMode:'对焦模式',lighting:'光线'};
 function editSpecs(i){
  const m=(postDraft.images||[])[i];
  if(page!=='composePost'||!m||m.kind!=='photo'||postDraft.sending)return;
  const fields=Object.entries(settingFields).map(([k,label])=>
   '<label>'+label+'<input id="spec-'+k+'" maxlength="48" value="'+esc((m.specs||{})[k]||'')+'"></label>').join('');
  sheet('拍摄参数 · 附件 '+(i+1),'选填。仅公开手填内容，请勿填写地点。留空保存可清除。',
   '<img alt="当前照片" class="setting-photo" src="staged/'+m.key+'.jpg"><div class="setting-fields">'+fields+'</div>'+btn('so:saveSpecs,'+i,'保存到照片','primary top'));
 }
 function saveSpecs(i){
  const m=(postDraft.images||[])[i];
  if(!m||m.kind!=='photo'||!$('.setting-fields'))return;
  m.specs={};
  for(const k of Object.keys(settingFields)){
   const value=$('#spec-'+k).value.trim();
   if(value)m.specs[k]=value;
  }
  postDraft.preview=null;
  closeSheet();updateStrip(postDraft);
 }
 function specSummary(d){
  return (d.images||[]).map((m,i)=>{
   const rows=Object.entries(m.specs||{}).map(([k,v])=>settingFields[k]+' '+esc(v));
   return rows.length?'<p class="wrap"><b>附件 '+(i+1)+' · 作者填写</b><br>'+rows.join(' · ')+'</p>':'';
  }).join('');
 }
 function strip(d,editable=true){
  const items=d.images||[],writing=editable&&d===postDraft;
  const add=writing&&items.length<(mixed(d)?3:9)?btn('so:attach','添加附件','attach-post',items.length?'plus':'image'):'';
  return '<div class="film'+(writing&&items.length?' compose-film':'')+'">'+items.map((m,i)=>
   '<div>'+(m.kind==='photo'?(editable?'<button class="staged-photo" data-act="so:inspect,'+i+'">':'')+'<img alt="已选图片 '+(i+1)+'" src="staged/'+m.key+'.jpg">'+(editable?'</button>':''):clipTile(m))+
   (editable&&d===postDraft&&m.kind==='photo'?btn('so:specs,'+i,Object.keys(m.specs||{}).length?'已填参数':'填参数','edit-specs'):'')+
   (editable?circle('so:remove,'+i,'cross','移除第 '+(i+1)+' 份附件'):'')+'</div>').join('')+
   add+(editable&&items.length>1&&mixed(d)?btn('so:inspect,0','排序','film-order'):'')+'</div>';
 }
 function dock(){
  if(!me)return '<div class="reply-dock guest"><button data-act="so:account">'+icon('edit',19)+' 登录后写回复</button></div>';
  const p=replyPost(),r=parentFor(p),d=replyDraft(),i=r?Threads.approved(p).indexOf(r):'';
  return '<div class="reply-dock">'+(r?'<div class="responding"><b>回复 '+esc(r.publicName||'鸟友')+'</b>'+circle('so:reply','cross','取消指定回复')+'</div>':'')+
   strip(d)+'<div class="write-line"><textarea id="replyText" rows="1" maxlength="2000" aria-label="回复内容" placeholder="写下回复…">'+esc(d.body)+'</textarea>'+
   circle('so:attach','image','添加照片、视频或音频')+circle('so:emoji','smile','插入表情')+
   '<button class="send-reply" aria-label="提交回复审核" data-act="so:submit,'+i+'">'+icon('plane',21)+'</button></div>'+
   '<small class="audit-note">审核后公开 · 请隐去敏感鸟点</small></div>';
 }
 function fitDock(){
  const dock=$('.reply-dock');
  if(dock)root.style.setProperty('--dock-height',dock.classList.contains('guest')?'0px':dock.offsetHeight+'px');
 }
 window.addEventListener('resize',fitDock);
 function bindDock(){
  const el=$('#replyText');
  if(!el){fitDock();return;}
  const d=replyDraft(),dock=$('.reply-dock');
  function fit(){
   Typing.fit(el);
   $('.send-reply').disabled=d.sending||(!d.body.trim()&&!d.images.length);
   dock.classList.toggle('filled',!!d.body||!!d.images.length);
   fitDock();
  }
  el.oninput=()=>{d.body=el.value;d.ref=null;fit();};
  el.disabled=!!d.sending;
  dock.querySelectorAll('button').forEach(b=>b.disabled=!!d.sending);
  fit();
 }
 function replaceDock(focus){
  const box=$('.reply-dock');
  if(!box)return;
  box.outerHTML=dock();bindDock();
  if(focus&&$('#replyText'))$('#replyText').focus({preventScroll:true});
 }
 function answer(i){
  if(!me)return connect();
  const p=replyPost(),r=i==null?null:Threads.approved(p)[Number(i)];
  parent=r?{post:p.id,id:r.id}:null;
  replaceDock(true);
 }
 const kinds={photo:'照片',video:'视频',audio:'音频'};
 const mixed=d=>(d.images||[]).some(m=>m.kind!=='photo');
 let pickType='photo';
 function currentDraft(){
  if(page==='composePost')return postDraft;
  if(page==='post'&&$('.reply-dock')&&me)return replyDraft();
  if(page==='thread'&&active&&me)return draftFor();
 }
 paths.assetFilm='M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4M11 9l3.5 3-3.5 3z';
 paths.assetWave='M2 10v4M6 6v12M10 3v18M14 7v10M18 5v14M22 10v4';
 function mediaChoices(){
  const d=currentDraft();
  if(!d||selection||d.sending)return;
  if(!native.pickMedia)return attach('photo');
  const count=(d.images||[]).length,many=count>=3,photoOnly=d===postDraft&&!mixed(d);
  if(many&&!photoOnly)return toast('最多添加三份附件');
  if(count>=9)return toast('最多添加九张照片');
  const slot=(k,title,ico,record)=>btn('so:'+(record?'take':'pick')+','+k,title,'',ico);
  const options=clips=>(native.captureMedia?slot('photo','拍照','camera',true)+
    (clips?slot('video','录像','video',true)+slot('audio','录音','mic',true):''):'')+
   slot('photo','照片','image')+(clips?slot('video','视频','assetFilm')+slot('audio','音频','assetWave'):'');
  const desc=many?'还可添加 '+(9-count)+' 张照片':photoOnly?'最多 9 张照片 · 含音视频时共 3 份':'还可添加 '+(3-count)+' 份 · 可只发附件';
  sheet('添加附件',desc,
   '<div class="media-menu"><div class="media-grid">'+options(false)+'</div><div class="media-links">'+
   (native.stageLocal?row('asset:send','我的素材','','storage'):'')+
   (native.speech?row('writeCloud:'+(page==='thread'?'compose':page==='post'?'replyText':'discussionText'),'语音听写','','mic'):'')+
   '</div><small role="status">'+(many?'当前草稿仅可继续添加照片':'正在检查音视频支持…')+'</small></div>');
  const area=$('.media-menu'),panel=area.closest('.sheet'),grid=area.querySelector('.media-grid');
  panel.classList.add('media-sheet');
  panel.querySelector('button[data-act="close"]').outerHTML=circle('close','cross','关闭附件选择');
  if(many)return;
  // Keep photo actions in their final cells while checking capability.
  grid.classList.toggle('pending',!!native.captureMedia);
  const hint=area.querySelector('small');
  call('capabilities').then(c=>{
   if(!area.isConnected||!me||d!==currentDraft())return;
   grid.classList.remove('pending');
   if(c.owner!==me.id||!c.clipsEnabled){hint.textContent='当前服务未开启音视频，仍可添加照片。';return;}
   // Do not move a photo button out from under a finger during a slow request.
   if(native.captureMedia){
    const photo=grid.lastElementChild;
    photo.insertAdjacentHTML('beforebegin',slot('video','录像','video',true)+slot('audio','录音','mic',true));
   }
   grid.insertAdjacentHTML('beforeend',slot('video','视频','assetFilm')+slot('audio','音频','assetWave'));
   grid.classList.add('all-media');
   hint.textContent='视频 10 秒 · 音频 60 秒 · 每份不超过 16 MiB';
  }).catch(()=>{if(area.isConnected){grid.classList.remove('pending');hint.textContent='无法确认音视频支持，请稍后重试。';}});
 }
 function attach(kind,capture=false){
  const d=currentDraft();
  if(!d||selection||d.sending||!kinds[kind])return;
  const max=d===postDraft&&!mixed(d)&&kind==='photo'?9:3;
  if((d.images||[]).length>=max)return toast('最多添加 '+max+' 份附件');
  closeSheet();selection=d;pickType=kind;
  if(capture&&native.captureMedia)native.captureMedia(kind);
  else if(native.pickMedia)native.pickMedia(kind);
  else if(kind==='photo'&&native.pickDiscussionPhoto)native.pickDiscussionPhoto();
  else{selection=null;toast('请更新安卓版本');}
 }
 function reuse(item){
  const d=currentDraft(),kind=item.type;
  if(!me||!d||selection||d.sending||!native.stageLocal)return;
  const max=d===postDraft&&!mixed(d)&&kind==='photo'?9:3;
  if((d.images||[]).length>=max)return toast('最多添加 '+max+' 份附件');
  selection=d;pickType=kind;
  try{native.stageLocal(kind,item.src);}
  catch{selection=null;toast('无法读取这份素材');}
 }
 function pickIdentity(handler){
  if(selection||!me||!online||!native.pickMedia||!native.saveFrame)return toast('暂时无法选择图片');
  pickType='photo';selection={identity:handler};
  try{native.pickMedia('photo');}catch{selection=null;toast('无法打开系统相册');}
 }
 function attached(key){
  const d=selection;selection=null;
  if(!key)return;
  if(key==='denied')return toast((pickType==='audio'?'未授权麦克风':'未授权相机')+'，可改从文件添加');
  if(key==='unavailable')return toast('无法打开拍摄或录音工具，请从文件添加');
  if(!/^[a-f0-9-]{36}$/.test(key))return toast(pickType==='photo'?'无法导入照片，请更换图片或移除部分草稿附件':'无法导入，请检查格式、时长和文件大小');
  if(d&&d.identity)return d.identity(key);
  if(!d||d!==currentDraft()||d.sending){native.dropPhoto(key);return;}
  if(!d.images)d.images=[];
  const item={key,kind:pickType};
  clipDetails(item);
  d.images.push(item);d.ref=d.preview=null;updateStrip(d);
 }
 function clipDetails(item){
  if(item.kind!=='photo'&&native.clipPreview){
   try{
    const info=JSON.parse(native.clipPreview(item.key));
    if(info&&info.ms>0&&info.ms<=60000)item.seconds=Math.ceil(info.ms/100)/10;
    if(info&&info.jpeg&&info.jpeg.length<=128000&&/^[a-z0-9+/]+=*$/i.test(info.jpeg))
     item.poster='data:image/jpeg;base64,'+info.jpeg;
   }catch(err){/* Playback stays available if Android cannot decode a cover. */}
  }
 }
 function updateStrip(d){
  if(d===postDraft)render(window.scrollY);
  else if(page==='thread')refreshThread(true);
  else replaceDock(false);
 }
 function framePhoto(i,revert){
  const d=currentDraft(),m=d&&d.images&&d.images[i];
  if(!m||m.kind!=='photo'||d.sending)return;
  const src=m.source||m.key;
  function apply(result,spec,shapeIndex){
   if(m.key!==src)native.dropPhoto(m.key);
   m.key=result?result.path:src;
   m.source=result?src:null;m.crop=result?spec:null;m.shape=result?shapeIndex:0;
   delete m.id;d.preview=d.ref=null;
   closeSheet();updateStrip(d);inspect(i);
  }
  if(revert)return apply(null);
  Framing.open({title:'裁剪附件',key:src,src:'staged/'+src+'.jpg',initial:m.crop,shape:m.shape,
   valid:()=>d===currentDraft()&&!d.sending&&d.images[i]===m,
   apply:(result,spec,ratio,shape)=>apply(result,spec,shape)});
 }
 function inspect(i,delta=0){
  const d=currentDraft();
  if(!d||d.sending||!d.images||!d.images[i])return;
  const items=d.images,m=items[i];
  if(delta){
   if(!items[i+delta])return;
   items.splice(i,1);i+=delta;items.splice(i,0,m);
   d.ref=d.preview=null;updateStrip(d);
  }
  const choice=(dir,text)=>items[i+dir]?btn('so:inspect,'+i+','+dir,text,'secondary'):'';
  sheet('附件 '+(i+1)+' / '+items.length,m.kind==='photo'?'按原始比例预览。调整顺序时一并移动拍摄参数。':(d===postDraft||page==='post'?'发布时照片和音视频会分组展示，组内按选择顺序排列。':'点按预览，移动可调整发送顺序。'),
   (m.kind==='photo'?'<img class="staged-original" alt="选中的照片" src="staged/'+m.key+'.jpg">':clipTile(m))+
   '<div class="order-list">'+items.map((a,j)=>'<button data-act="so:inspect,'+j+'" aria-pressed="'+(j===i)+'" aria-label="查看附件 '+(j+1)+'">'+(a.kind==='photo'?'<img alt="" src="staged/'+a.key+'.jpg">':a.poster?'<img alt="视频" src="'+a.poster+'">':esc(kinds[a.kind]))+'</button>').join('')+'</div>'+
   (m.kind==='photo'?'<div class="frame-item">'+btn('so:crop,'+i,'裁剪与留白','','image')+(m.source?btn('so:revert,'+i,'恢复原图',''):'')+'</div>':'')+
   '<div class="move-options">'+choice(-1,'前移')+choice(1,'后移')+btn('so:discardMedia,'+i,'移除','danger')+'</div>');
  $('#overlay .order-list [aria-pressed=true]').scrollIntoView({block:'nearest',inline:'center'});
  $('#overlay [data-act=close]').textContent='完成';
 }
 function remove(i){
  const d=currentDraft();
  if(!d||d.sending||!d.images[i])return;
  discardPhoto(d.images.splice(i,1)[0]);d.ref=d.preview=null;updateStrip(d);
 }
 async function upload(d,progress){
  const items=[],media=[],clips=[];
  for(const m of d.images||[]){
   if(progress)progress(items.length+1,d.images.length);
   if(!m.id)m.id=(await call('upload',{key:m.key})).id;
   const photo=m.kind==='photo';
   if(!(photo?/^[a-f0-9]{64}$/:/^clip_[a-f0-9]{32}$/).test(m.id))throw 422;
   if(items.some(x=>x.id===m.id)){toast('选中了重复附件，请移除其中一份');return;}
   items.push({kind:m.kind,id:m.id});(photo?media:clips).push(m.id);
  }
  return {items,publication:clips.length?{clips,clip_consent:true,media_owner:me.id,media}:{media}};
 }
 function clipTile(m){
  const label=m.seconds?m.seconds+' 秒':kinds[m.kind];
  return player(m.kind,m.key,label,m.poster);
 }
 function player(kind,path,title,poster){
  if(!['audio','video'].includes(kind)||!/^([0-9a-f-]{36}|\/api\/v1\/community\/[a-z0-9_/-]+)$/.test(path))return '';
  const preview=poster?'<img alt="" src="'+poster+'">':'';
  return '<button class="play-clip'+(poster?' with-frame':'')+'" aria-label="播放'+kinds[kind]+' '+esc(title)+'" data-act="so:play,'+kind+','+path+'">'+preview+icon(kind==='audio'?'mic':'video',19)+'<span>'+esc(title)+'</span></button>';
 }
 function players(d){
  return (d.clips&&d.clips.length?d.clips:d.clip?[d.clip]:[]).map(c=>
   player(c.kind,c.path,'播放'+kinds[c.kind]+' · '+Math.ceil(c.duration||0)+' 秒')).join('');
 }
 async function showAttachments(i){
  const line=lines[i],r=active;
  const info=await call('mediaInfo',{id:line.id});
  if(r!==active||page!=='thread')return;
  const content=info.items.map(m=>{
   if(m.kind!=='photo')return player(m.kind,m.path,'播放'+kinds[m.kind]+' · '+Math.ceil(m.duration||0)+' 秒');
   if(!/^\/api\/v1\/community\/media-studio\/messages\/g?msg_[a-f0-9]{32}\/items\/[0-2]\/media$/.test(m.path))return '';
   return '<button data-act="pc:zoom" class="reply-pic chat-pic" aria-label="放大照片"><img src="api'+m.path+'" alt="消息照片"></button>';
  }).join('');
  sheet('消息附件',line.body,content||'<p>附件已撤回或不可用</p>');
 }
 function confirmReply(){
  if(!me)return connect();
  const d=replyDraft();
  if(d.sending)return;
  if(!d.images.length)return once('submit',()=>submit(d));
  const r=parentFor(replyPost());
  sheet(r?'回复 '+r.publicName:'确认回复','将上传文字、照片副本及所选音视频源文件。审核通过后公开，请检查隐私与敏感鸟点。',
   '<div class="wrap">'+esc(d.body)+'</div>'+strip(d,false)+btn('so:uploadReply','上传并提交审核','primary top'));
 }
 async function submit(d){
  const p=replyPost(),r=parentFor(p),body=d.body.trim(),stamp=epoch;
  if(d.sending||d!==replyDraft()||(!body&&!d.images.length))return;
  closeSheet();d.sending=true;bindDock();
  try{
   const media=await upload(d);
   if(!media||stamp!==epoch)return;
   const args={id:p.id,body,reference:d.ref||(d.ref=ref())};
   if(media.items.length)Object.assign(args,media.publication);
   if(r)args.parentId=r.id;
   await call('reply',args);
   const visible=currentDraft()===d;
   clearImages(d);delete drafts[d.key];
   if(visible){parent=null;replaceDock(false);}
   toast('已提交，审核通过后可见');
  }finally{
   d.sending=false;
   if(currentDraft()===d)bindDock();
  }
 }
 function profileRow(){
  if(!me||!me.profile)return '';
  return '<button class="linked-profile" data-act="so:account">'+Portraits.face(me.profile,me.profile.nickname)+
   '<span>'+esc(me.profile.nickname)+'<small>已连接鸟友号 · 头像与头像框</small></span>'+icon('right',18)+'</button>';
 }
 function redrawFaces(){
  if(['user','chat','inbox'].includes(page)&&!overlay.firstChild&&!$('#roomFind:focus'))render(window.scrollY);
 }
 function manage(cmd){
  if(!me)return connect();
  return AccountDesk.act(cmd,me.profile||{},loginMethod!=='pair');
 }
 async function updated(target,message){
  try{await syncProfile(false);}
  catch(n){if(target&&target.isConnected)toast('已保存，请稍后刷新账号资料');return;}
  if(target&&target.isConnected)closeSheet();
  redrawFaces();toast(message);
 }
 async function syncProfile(show){
  if(!me)return;
  const job=++profileJob;
  const next=await call('account');
  if(!me||next.id!==me.id||job!==profileJob)return;
  const changed=JSON.stringify(me.profile)!==JSON.stringify(next.profile);
  me=next;Portraits.remember(next.profile,next.id);
  if(show){closeSheet();redrawFaces();connect();toast('已更新鸟友号资料');}
  else if(changed)redrawFaces();
 }
 async function saveFace(){
  const next=Portraits.changes(me.profile),el=overlay.querySelector('.primary');
  el.disabled=true;profileJob++;
  try{
   const card=await call('appearance',next);
   if(card.id!==me.id)throw 409;
   Object.assign(me.profile,card);Portraits.remember(card,me.id);
   if(el.isConnected)closeSheet();
   redrawFaces();toast('已同步头像与头像框');
  }finally{el.disabled=false;}
 }
 function roomRows(){
  const matches=rooms.map((r,i)=>[r,i]).filter(([r])=>(scope==='all'||(scope==='groups')===r.group)&&(r.name+' '+Flock.alias(r.id)).toLowerCase().includes(searchText.trim().toLowerCase()));
  return matches.map(([r,i])=>{
   const d=drafts[r.id];
   const preview=d&&d.body?'[草稿] '+d.body:r.last?snippet(r.last):'开始聊天';
   return '<button class="room-row" data-act="so:room,'+i+'">'+Portraits.face(r,r.name,r.group)+
    '<span class="room-info"><span class="room-title"><b>'+esc(Flock.alias(r.id)||r.name)+'</b><time>'+time(r.stamp)+'</time></span><span class="room-title">'+
    '<span class="brief">'+esc(preview)+'</span>'+(r.unread>0?'<span class="counter">'+Math.min(r.unread,99)+'</span>':'')+'</span></span></button>';
  }).join('')||empty('chat',searchText?'没有匹配的会话':'暂无会话','在这里查看私信和已加入的群聊。');
 }
 // Carry text into a draft only. Neither a note id nor linked location enters the payload.
 function cardDraft(owner,image,title){
  if(!online||!owner||me?.id!==owner)return toast('请登录后重新打开卡片。');
  if(selection||postDraft.sending||busyKeys.has('publish')||Revision.active())return toast('请先完成当前编辑或发送。');
  if(!image.startsWith('data:image/jpeg;base64,'))return toast('请重新生成卡片。');
  let key;
  try{key=native.stageCard(owner,image.split(',')[1]);}catch(e){}
  if(!key||!/^[a-f0-9-]{36}$/.test(key))return toast('卡片未能加入，请检查临时附件数量。原草稿已保留。');
  if(hasPost(postDraft))parked.unshift(postDraft);
  postDraft={title:title.slice(0,100),body:'',signed:false,images:[{key,kind:'photo'}]};
  closeSheet();go('composePost');toast('已加入匿名草稿。补充正文后可预览。');
 }
 function fromNote(target,title,body){
  if(!me)return connect();
  if(target==='post'){
   if(hasPost(postDraft)||postDraft.sending||postDraft.book){
    if(!parked.some(d=>d.title===title&&d.body===body&&!(d.images||[]).length))
     parked.unshift({title,body});
    closeSheet();return toast('已存入「讨论草稿」，正在写的内容保留不变');
   }
   postDraft={title,body};closeSheet();go('composePost');return;
  }
  noteText=[title,body].filter(Boolean).join('\n');
  closeSheet();scope='all';searchText='';go('inbox');return loadRooms();
 }
 function inbox(){
  return bar(noteText?'选择会话':'消息',circle('so:retry','refresh','刷新会话'))+
   (noteText?'<div class="note-forward"><small>只放入草稿，确认后再发送</small><b>'+esc(words(noteText,48))+'</b></div>':'')+
   (waiting||problem?status():'<div class="room-search">'+icon('search',19)+'<input type="search" id="roomFind" aria-label="搜索会话" placeholder="搜索鸟友或群聊" maxlength="60" value="'+esc(searchText)+'"></div>'+
    tabs('rooms',[['all','全部'],['direct','私信'],['groups','群聊']],scope)+(me.profile&&!noteText?Flock.links():'')+'<div id="roomRows">'+roomRows()+'</div>');
 }
 async function loadRooms(quiet=false){
  const job=++seq;
  if(!quiet){waiting=true;problem='';render();}
  try{
   const [dm,group,friends]=await Promise.all([call('inbox'),call('groups'),me.profile?call('friends'):{items:[]}]);
   if(seq!==job)return;
   Flock.count(friends.items,group.items);
   for(const m of dm.items)Portraits.remember(m.profile,m.peer);
   for(const p of friends.items)Portraits.remember(p,p.id);
   rooms=dm.items.map(m=>({id:m.peer,name:m.profile.nickname,last:m,unread:m.unread,stamp:m.created,group:false}));
   for(const r of group.items)if(r.state==='joined')rooms.push({id:r.id,name:r.name,avatarVersion:r.avatarVersion,group:true,unread:r.unread,last:r.lastMessage,stamp:(r.lastMessage||r).created});
   for(const p of friends.items)if(p.relationship==='friends'&&!rooms.some(r=>r.id===p.id))
    rooms.push({id:p.id,name:p.nickname,group:false,stamp:''});
   rooms.sort((a,b)=>String(b.stamp).localeCompare(String(a.stamp)));
  }catch(n){if(quiet)return;if(seq===job)problem=errorText(n);}
  if(seq===job&&quiet){
   const list=$('#roomRows');
   if(page==='inbox'&&list){problem='';list.innerHTML=roomRows();}
  }else if(seq===job){waiting=false;if(page==='inbox')render();}
 }
 const draftFor=()=>drafts[active.id]||(drafts[active.id]={body:''});
 function quote(q,cmd){
  return '<button class="reference" '+(cmd&&q.available!==false?'data-act="'+cmd+'"':'disabled')+'>'+
   '<b>'+esc(q.nickname||'引用')+'</b><span>'+esc(q.available===false?'原消息已不可见':q.body)+'</span></button>';
 }
 function bubble(m,i){
  if(m.system)return '<p class="stamp">'+esc(m.body)+'</p>';
  const mine=m.sender===me.id,nick=mine?'我':m.nickname||active.name;
  Portraits.remember(m,m.sender);
  const reactions=(m.reactions||[]).filter(r=>icons[r.emoji]).map(r=>
   '<button aria-label="'+names[r.emoji]+' '+r.count+'" aria-pressed="'+!!r.mine+'" data-act="so:react,'+i+','+r.emoji+'">'+icons[r.emoji]+' '+Number(r.count)+'</button>').join('');
  const leaf=m.card&&m.card.kind==='journal'&&m.card.hasPhoto;
  const book=m.card&&m.card.kind==='book'&&m.card.available!==false;
  const media=m.card&&m.card.kind==='media'&&m.card.available!==false;
  const post=m.card&&m.card.available!==false&&publicID(m.card.id);
  return '<div class="message-line'+(mine?' self':'')+'" id="line-'+i+'">'+Portraits.face(m,nick)+
   '<div class="bubble-group"><small>'+esc(nick)+'　'+time(m.created)+'</small>'+
   (m.reply?quote(m.reply,'so:jump,'+i):'')+
   '<button class="bubble" data-act="so:'+(leaf?'leaf':book?'book':media?'media':post?'read':'menu')+','+i+'" data-hold="so:menu,'+i+'">'+
   (media?icon('image',18)+' '+esc(m.body)+'<small>查看附件 · '+Number(m.card.count||0)+' 份</small>':m.card?icon('journal',18)+' '+esc(m.card.available===false?'此分享已不可用':snippet(m))+'<small>'+ (leaf?'阅读分享页':book?'阅读整本':post?'查看讨论':'其他分享类型请在小程序查看')+'</small>':esc(m.body))+
   '</button>'+(reactions?'<div class="emoji-chips">'+reactions+'</div>':'')+'</div></div>';
 }
 function chat(){
  const title=bar(Flock.alias(active.id)||active.name,'<span class="thread-tools">'+circle('look:chat','palette','聊天背景')+circle('so:retry','refresh','刷新消息')+'</span>');
  if(waiting||problem)return title+status();
  const d=draftFor();
  return title+'<div class="stream"><div class="stamp">'+(me.profile?btn('fl:info,'+active.id,active.group?'群资料':'鸟友主页','fl-room-detail',active.group?'group':'user'):(active.group?'群聊':'好友私信'))+' · 长按消息可回复、回应或转发</div>'+
   (more?btn('so:older','查看更早的消息','previous'):'')+(lines.map(bubble).join('')||'<p class="stamp">和鸟友打个招呼吧</p>')+
   '</div><div class="send-box">'+(d.quote?'<div class="reply-context">'+quote(d.quote,'so:find')+circle('so:clear','cross','取消引用')+'</div>':'')+
   strip(d)+'<div class="send-row">'+circle('so:attach','image','添加消息附件')+circle('so:emoji','smile','插入表情')+'<textarea rows="1" id="compose" aria-label="消息" maxlength="2000" placeholder="写消息…">'+esc(d.body)+'</textarea>'+
    '<button class="send-button" data-act="so:send" '+(d.body.trim()||(d.images||[]).length?'':'disabled')+'>发送</button></div></div>';
 }
 function refreshThread(shift){
  if(page!=='thread')return;
  const stream=$('.stream'),last=stream&&stream.scrollTop;
  render();
  const s=$('.stream');
  if(s)s.scrollTop=shift===true?s.scrollHeight:typeof shift==='number'?shift:last||0;
 }
 // Refresh the foreground thread without replacing its input or moving the cursor.
 // If the user scrolls up, pause until they return to the bottom or refresh explicitly.
 function atTail(stream){
  return stream&&stream.scrollHeight-stream.scrollTop-stream.clientHeight<44;
 }
 async function receiveNew(){
  const r=active,stream=$('.stream'),job=seq,tail=lines[lines.length-1];
  const current=()=>page==='thread'&&me&&active===r&&seq===job&&!document.hidden&&
    !waiting&&!problem&&!busyKeys.size&&!overlay.firstChild&&atTail(stream)&&stream.isConnected;
  if(polling||!current())return;
  polling=true;
  try{
   const result=await call('thread',{id:r.id});
   if(!current()||tail!==lines[lines.length-1])return;
   const last=tail?result.items.findIndex(m=>m.id===tail.id):-1;
   if(tail&&last<0){
    if(result.items.length) $('.stamp').textContent='消息有更新，点右上角刷新';
    return;
   }
   const added=result.items.slice(last+1).filter(m=>!lines.some(p=>p.id===m.id));
   if(!added.length)return;
   if(lines.length>320){$('.stamp').textContent='有新消息，点右上角刷新';return;}
   if(!lines.length){const empty=stream.querySelector('p.stamp');if(empty)empty.remove();}
   const start=lines.length;
   const html=added.map((m,i)=>bubble(m,start+i)).join('');
   lines.push(...added);
   stream.insertAdjacentHTML('beforeend',html);
   stream.scrollTop=stream.scrollHeight;
   const next=lines[lines.length-1];r.last=next;r.stamp=next.created;
   if(next.sender!==me.id)call('read',{id:r.id,message:next.id}).then(()=>{r.unread=0;}).catch(()=>{});
  }catch(n){
   if(current()&&$('.stamp'))$('.stamp').textContent='自动更新暂停 · 可手动刷新';
  }finally{polling=false;}
 }
 // A missed event is recovered on ready or via periodic reconciliation.
 function reconcile(up){
  if(connected===up&&me&&!document.hidden&&['thread','inbox'].includes(page)){
   dirty=true;schedule();
  }
 }
 setInterval(()=>reconcile(false),12000);
 setInterval(()=>reconcile(true),60000);
 async function loadThread(earlier=false){
  const task=++seq,r=active,args={id:r.id},s=$('.stream'),distance=s?s.scrollHeight-s.scrollTop:0;
  if(earlier&&lines.length){args.before=lines[0].created;args.before_id=lines[0].id;}
  else{waiting=true;problem='';render();}
  try{
   const thread=await call('thread',args);
   if(task!==seq||page!=='thread')return;
   more=!!thread.hasMore;
   lines=earlier?thread.items.concat(lines):thread.items;
   waiting=false;refreshThread(true);
   if(earlier)$('.stream').scrollTop=$('.stream').scrollHeight-distance;
   const m=lines[lines.length-1];
   if(m&&!earlier){
    r.last=m;r.stamp=m.created;
    if(m.sender!==me.id)call('read',{id:r.id,message:m.id}).then(()=>{r.unread=0;}).catch(()=>{});
   }
  }catch(n){
   if(task!==seq||page!=='thread')return;
   if(earlier)return toast(errorText(n));
   waiting=false;problem=errorText(n);render();
  }
 }
 function jump(id){
  const i=lines.findIndex(x=>x.id===id),row=$('#line-'+i);
  if(!row)return toast('原消息不在当前记录中，请加载更早的消息');
  row.scrollIntoView({block:'center',behavior:Motion.less()?'auto':'smooth'});
  row.classList.remove('flash');void row.offsetWidth;row.classList.add('flash');
 }
 window.addEventListener('resize',()=>{
  if(overlay.querySelector('.contextual'))closeSheet();
 });
 function menuFor(i){
  const m=lines[i];
  if(!m||m.system)return;
  const symbols=Object.keys(icons).map(key=>{
   const reacted=(m.reactions||[]).some(r=>r.emoji===key&&r.mine);
   return '<button aria-label="'+names[key]+'" aria-pressed="'+reacted+'" data-act="so:react,'+i+','+key+'">'+icons[key]+'</button>';
  }).join('');
  const allowed=!m.card||(publicID(m.card.id)&&m.card.available!==false);
  const b=$('#line-'+i+' .bubble'),rect=b.getBoundingClientRect();
  const options=btn('so:quote,'+i,'回复','','reply')+(!m.card?btn('so:copy,'+i,'复制','','copy'):'')+
   (allowed?btn('so:forward,'+i,'转发','','forward'):'')+(m.sender!==me.id?btn('so:report,'+i,'举报','warn','flag'):'');
  sheet('消息操作','', '<div class="reaction-picker">'+symbols+'</div><div class="msg-options">'+options+'</div>');
  const panel=overlay.querySelector('.sheet');panel.classList.add('contextual');
  panel.querySelector('.secondary').outerHTML=circle('close','cross','关闭消息菜单');
  panel.insertBefore(panel.querySelector('.round'),panel.querySelector('.reaction-picker'));
  const w=panel.offsetWidth,h=panel.offsetHeight;
  panel.style.left=Math.max(8,Math.min(rect.left,innerWidth-8-w))+'px';
  const top=rect.top-h-9;
  panel.style.top=Math.max(8,Math.min(top>=8?top:rect.bottom+9,innerHeight-h-8))+'px';
 }
 async function react(i,key){
  const m=lines[i],r=active;
  if(!m||!icons[key])return;
  closeSheet();
  const remove=(m.reactions||[]).some(a=>a.mine&&a.emoji===key);
  const result=await call('react',{id:m.id,emoji:remove?'':key});
  m.reactions=result.reactions;
  if(page==='thread'&&active===r&&lines[i]===m){
   const stream=$('.stream'),pos=stream.scrollTop,end=stream.scrollHeight-pos-stream.clientHeight<36;
   const node=document.createElement('div');node.innerHTML=bubble(m,i);
   $('#line-'+i).replaceWith(node.firstChild);
   stream.scrollTop=end?stream.scrollHeight:pos;
   $('#line-'+i).classList.add('flash');
  }
 }
 function forward(i){
  const m=lines[i];if(!m)return;
  const choices=rooms.map((r,k)=>r===active?'':row('so:confirm,'+i+','+k,r.name,r.group?'群聊':'私信',r.group?'group':'user')).join('');
  sheet('转发给…','只转发这条内容，不附带原会话、作者和引用。',choices?'<div class="box">'+choices+'</div>':'<p>暂无其他可用会话。</p>');
 }
 async function transmit(i,k){
  const m=lines[i],target=rooms[k];
  const keys=m.forwardRefs||(m.forwardRefs={});
  const args={id:target.id,body:snippet(m),reference:keys[target.id]||(keys[target.id]=ref())};
  if(m.card){
   if(!publicID(m.card.id)||m.card.available===false)return;
   args.post=m.card.id;
  }
  const button=overlay.querySelector('.primary');
  button.disabled=true;
  try{
   await call('send',args);delete keys[target.id];
   target.last={body:args.body};target.stamp=new Date().toISOString();
   if(button.isConnected)closeSheet();
   toast('已转发给'+target.name);
  }finally{button.disabled=false;}
 }
 function confirmSend(){
  const d=draftFor();
  if(d.sending)return;
  if(!(d.images||[]).length)return once('send'+active.id,send);
  sheet('发送给「'+active.name+'」？','将向该会话发送文字及附件。上传的音视频源文件将由服务器转码。',
    '<div class="wrap">'+esc(d.body)+'</div>'+strip(d,false)+btn('so:deliver','上传并发送','primary top'));
 }
 async function send(){
  const room=active,d=draftFor(),text=d.body.trim()||((d.images||[]).length?'媒体附件':'');
  if(!text||d.sending)return;
  const body=$('#compose');
  const args={id:room.id,body:text,reference:d.ref||(d.ref=ref())};
  if(d.quote)args.replyTo=d.quote.id;
  body.disabled=true;$('.send-button').disabled=true;$('.send-button').textContent='发送中';
  try{
   d.sending=true;
   const media=await upload(d);
   if(!media||!me||d!==drafts[room.id])return;
   if(media.items.length){args.owner=me.id;args.items=media.items;}
   const result=await call('send',args);
   clearImages(d);
   const next={...args,id:result.id,sender:me.id,created:new Date().toISOString(),reply:d.quote};
   if(media.items.length)next.card={kind:'media',title:'媒体附件',available:true,count:media.items.length};
   room.last=next;room.stamp=next.created;
   if(drafts[room.id]===d&&d.ref===args.reference)delete drafts[room.id];
   if(page==='thread'&&active===room&&!lines.some(m=>m.id===next.id)){
    lines.push(next);refreshThread(true);
   }
  }finally{
   d.sending=false;
   if(currentDraft()===d&&!body.isConnected)refreshThread(true);
   if(body.isConnected){body.disabled=false;$('.send-button').textContent='发送';$('.send-button').disabled=!body.value.trim()&&!(d.images||[]).length;}
  }
 }
 function bind(){
  bindDock();
  if(page==='composePost'){
   if(Revision.active())return Revision.bind();
   if(postDraft.sending)root.querySelectorAll('.post-form button,.post-form input,.post-form textarea').forEach(n=>n.disabled=true);
   const update=()=>{
    postDraft.title=$('#discussionTitle').value;postDraft.body=$('#discussionText').value;postDraft.preview=null;
    $('#limit').textContent=postDraft.body.length+' / 2000';updateCount();
   };
   $('#discussionTitle').oninput=update;$('#discussionText').oninput=update;
  }
  const field=$('#roomFind');
  if(field)field.oninput=()=>{searchText=field.value;$('#roomRows').innerHTML=roomRows();};
  const body=$('#compose');
  if(body){
   body.disabled=!!draftFor().sending;
   body.oninput=()=>{
    const d=draftFor();d.body=body.value;d.ref='';
    $('.send-button').disabled=!body.value.trim()&&!(d.images||[]).length;Typing.fit(body);
   };
   Typing.fit(body);
  }
 }
 // A practice answer is local. Never replay it as a graded account answer.
 const localDay=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
 function practice(){
  const day=localDay(),index=(Date.parse(day+'T00:00:00Z')/86400000+719163)%practiceBank.length;
  const [question,options,answer,explanation]=practiceBank[index];
  return {day,question,options,answer,explanation,choice:data.practice&&data.practice.day===day?data.practice.choice:null};
 }
 function daily(local=!me){
  closeSheet();document.body.classList.add('hasSheet');
  overlay.innerHTML='<section class="quiz-view" role="dialog" aria-label="每日一题"><div class="quiz-inner"><div class="quiz-land">'+
   circle('close','back','返回')+'<h2>每日一题</h2></div><div id="quizBody" aria-live="polite"></div></div></section>';
  const dest=$('#quizBody'),generation=epoch;
  let q=null,pick=null,busyQuiz=false;
  const active=()=>dest.isConnected&&(local||generation===epoch);
  function show(){
   const answered=q.choice!=null;
   dest.innerHTML='<small>'+esc(q.day)+'　·　'+(local?'本机练习 · 不计入账号':'鸟友号 · 每日一次')+'</small><h2>'+esc(q.question)+'</h2>'+
    q.options.map((label,i)=>'<button class="option'+(answered&&i===q.answer?' correct':answered&&i===q.choice?' wrong':'')+'" data-answer="'+i+'" aria-pressed="'+(i===pick)+'" '+(answered?'disabled':'')+'><i>'+String.fromCharCode(65+i)+'</i><span>'+esc(label)+'</span>'+(answered&&i===q.answer?icon('check',18):'')+'</button>').join('')+
    (answered?'<article class="explanation"><b>'+(q.choice===q.answer?'回答正确':'正确答案　'+String.fromCharCode(65+q.answer))+'</b><p>'+esc(q.explanation)+'</p></article>':
       '<button class="primary top" id="submitDay" '+(pick==null?'disabled':'')+'>提交答案</button>');
   if(local)dest.innerHTML+='<p>练习记录仅保留当天的答案。'+(me?'':'连接鸟友号后可参加每日答题。')+'</p>';
  }
  async function requestQuiz(send){
   if(busyQuiz)return;
   busyQuiz=true;
   if(!send)dest.textContent='正在读取题目…';
   else dest.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{
    if(local&&send&&q.day===localDay()&&!patch({practice:{day:q.day,choice:pick}})){show();return;}
    let value;
    if(local)value=practice();
    else if(send)value=await call('answerDay',{day:q.day,choice:pick});
    else if(loginMethod==='pair')value=await call('quiz');
    else{
     try{value=await call('dailyPrompt',{owner:me.id});}
     catch(n){if(![403,404,405].includes(n))throw n;value=await call('quiz');}
    }
    if(!active())return;
    if(!value.question||!Array.isArray(value.options)||value.options.length!==4)throw Error();
    q=value;pick=q.choice;show();
   }catch(n){
    if(active())dest.innerHTML='<p>'+(n===409?'题目已更新，请重新读取。':'暂时无法读取账号答题记录，请重试。')+'</p>'+btn('so:quiz','重新读取')+btn('so:practice','本机练习','secondary top');
   }finally{busyQuiz=false;}
  }
  dest.onclick=e=>{
   if(!q||busyQuiz||q.choice!=null)return;
   const b=e.target.closest('[data-answer]');
   if(b){pick=Number(b.dataset.answer);dest.querySelectorAll('.option').forEach(v=>v.setAttribute('aria-pressed',String(v===b)));$('#submitDay').disabled=false;}
   else if(e.target.closest('#submitDay')&&pick!=null)requestQuiz(true);
  };
  requestQuiz(false);
 }
 function actLocal(action){
  const [cmd,i,k]=action.split(',');
  if(page==='composePost'&&Revision.active())return Revision.act(cmd,revised);
  switch(cmd){
   case 'withdraw':return withdraw(i);
   case 'myMap':if(view==='mine'&&me)return CloudRecords.submission(locate(i));return;
   case 'revise':return once('revise',()=>revise(i));
   case 'days':return me?AccountDesk.act('days',me.profile||{},loginMethod!=='pair'):connect('login',true,'days');
   case 'writeNew':
   case 'compose':
    if(!me)return connect('login',true,cmd);
    go('composePost');
    if(cmd==='writeNew')return actLocal('writePost');
    if(!hasPost(postDraft)&&parked.length)draftPicker();
    return;
   case 'keepCopy':
    if(!hasPost(postDraft))return toast('先写下文字或添加附件。');
    if(!selection&&!postDraft.sending&&!Revision.active()&&page==='composePost'&&me&&native.postShelf){
     draftPicker();return copyAction('copyPrompt');
    }
    return;
   case 'wxList':case 'wxView':case 'wxOpen':case 'wxDrop':case 'wxRemove':
    return once('postShelf',()=>importedPost(cmd,i));
   case 'copyList':case 'copyPrompt':case 'copySave':case 'copyOpen':case 'copyAsk':case 'copyDelete':
    return once('postShelf',()=>copyAction(cmd,i));
   case 'drafts':case 'newDraft':case 'resumeDraft':case 'dropDraft':case 'discardDraft':return pickerAction(cmd,i);
   case 'scaffold':case 'proof':return composeHelp(cmd);
   case 'writePost':
    if(page==='composePost'&&me&&!postDraft.sending&&!selection){
     const draft=postDraft,stamp=epoch;
     return Coauthor.forum(draft,()=>draft===postDraft&&!draft.sending&&stamp===epoch&&page==='composePost');
    }
    return;
   case 'preview':return once('preview',previewPost);
   case 'publish':return once('publish',publishPost);
   case 'replyLike':return once('replyLike'+i,()=>likeReply(i));
   case 'report':return report(i);
   case 'flag':return once('report',()=>flag(i));
   case 'account':return connect();
   case 'quiz':return daily();
   case 'practice':return daily(true);
   case 'retryLogin':return restore();
   case 'switchLogin':{
    if(!restoring)return;
    native.logout();reset();closeSheet();connect();return;
   }
   case 'keepLogin':{
    const el=$('.keep-login'),on=el.getAttribute('aria-checked')!=='true';
    el.setAttribute('aria-checked',String(on));$('.sign-in').dataset.keep=String(on);$('#keepHint').textContent=keepLabel(on);return;
   }
   case 'auth':{
    if(!$('.sign-in')||authJob||$('.sign-in').dataset.mode===i)return;
    const prior=$('.sign-in').dataset.mode;
    const same=['register','adopt'].includes(i)&&['register','adopt'].includes(prior);
    const fields=same?['loginID','loginEmail','loginPass'].map(id=>[id,document.getElementById(id).value]):[];
    connect(i,$('.sign-in').dataset.keep!=='false',$('.sign-in').dataset.destination||'');fields.forEach(([id,v])=>document.getElementById(id).value=v);return;
   }
   case 'reveal':{
    const input=$('#loginPass'),button=$('.secret-field button'),show=input.type==='password';
    input.type=show?'text':'password';button.setAttribute('aria-pressed',String(show));
    button.setAttribute('aria-label',show?'隐藏密码':'显示密码');return;
   }
   case 'pair':return pair();
   case 'logout':return signOut('已在本机退出');
   case 'latest':case 'mine':case 'bookmarks':case 'local':return switchList(cmd);
   case 'next':return switchList(view,cache[view].offset+100);
   case 'prev':return switchList(view,Math.max(cache[view].offset-100,0));
   case 'like':case 'bookmark':return once(cmd+locate(i).id,()=>toggle(cmd,i));
   case 'respond':return page==='post'?answer():open(i,true);
   case 'reply':return answer(i);
   case 'submit':return confirmReply();
   case 'uploadReply':return once('submit',()=>submit(replyDraft()));
   case 'attach':return mediaChoices();
   case 'take':return attach(i,true);
   case 'pick':return attach(i);
   case 'play':
    if(native.playDiscussion){native.playDiscussion(k,i==='video');toast('正在打开'+kinds[i]+'…');}
    return;
   case 'leaf':returnScroll=$('.stream').scrollTop;return SharedPages.message(lines[i]);
   case 'book':returnScroll=$('.stream').scrollTop;return OnlineBooks.open(lines[i].card.id);
   case 'media':return once('mediaInfo',()=>showAttachments(Number(i)));
   case 'specs':return editSpecs(Number(i));
   case 'saveSpecs':return saveSpecs(Number(i));
   case 'crop':case 'revert':return framePhoto(Number(i),cmd==='revert');
   case 'inspect':return inspect(Number(i),Number(k)||0);
   case 'discardMedia':closeSheet();return remove(Number(i));
   case 'remove':return remove(Number(i));
   case 'byline':postDraft.signed=!postDraft.signed;postDraft.preview=null;return render(window.scrollY);
   case 'sync':return once('sync',()=>syncProfile(true));
   case 'appearance':return Portraits.chooser(me.profile,loginMethod!=='pair');
   case 'portraitPhoto':
    if(!me||loginMethod==='pair'||!me.profile)return;
    return IdentityPhoto.pick('portrait',async(key,valid)=>{
     const owner=me.id,expectedAvatar=me.profile.avatar;
     const upload=await call('upload',{key});
     if(!valid())return;
     const latest=await call('account');
     if(!valid())return;
     if(latest.id!==owner||latest.profile.avatar!==expectedAvatar)throw 409;
     await call('editProfile',{owner,nickname:latest.profile.nickname,bio:latest.profile.bio||'',avatarMedia:upload.id,expectedAvatar});
     await updated(overlay.querySelector('.identity-review'),'已同步公开头像');
    });
   case 'portrait':case 'rim':return Portraits.choose(cmd,Number(i));
   case 'saveFace':return once('saveFace',saveFace);
   case 'send':return confirmSend();
   case 'deliver':closeSheet();return once('send'+active.id,send);
   case 'inbox':
    if(!me)return connect();
    scope='all';searchText='';go('inbox');return loadRooms();
   case 'all':case 'direct':case 'groups':scope=cmd;return render();
   case 'room':
    if(!rooms[i])return;
    if(noteText){
     const d=drafts[rooms[i].id];
     if(d&&(d.body||d.quote||d.sending||(d.images||[]).length))return toast('此会话已有草稿，已保留原内容');
     drafts[rooms[i].id]={body:noteText};noteText='';
    }
    active=rooms[i];lines=[];more=false;go('thread');return loadThread();
   case 'retry':if(page==='chat')return Swans.begin()||switchList(view);return page==='thread'?loadThread():loadRooms();
   case 'older':return once('older',()=>loadThread(true));
   case 'menu':return menuFor(i);
   case 'quote':{
    const m=lines[i];closeSheet();
    draftFor().quote={id:m.id,body:words(snippet(m),160),nickname:m.sender===me.id?'我':m.nickname||active.name};
    draftFor().ref='';refreshThread(true);$('#compose').focus();return;
   }
   case 'find':return jump(draftFor().quote.id);
   case 'jump':return jump(lines[i].reply.id);
   case 'clear':delete draftFor().quote;draftFor().ref='';refreshThread();return;
   case 'react':return once('react'+i,()=>react(i,k));
   case 'emoji':if(currentDraft()&&currentDraft().sending)return;return sheet('插入表情','', '<div class="reaction-picker">'+
    ['🐦','🦆','🦢','🦉','🌿','📷','☀️','🌧️','❄️','👍','❤️','😄','😮','😢','🎉','👏','✨','🙏'].map((s,x)=>'<button data-act="so:insert,'+x+'">'+s+'</button>').join('')+'</div>');
   case 'insert':{
    const symbol=overlay.querySelectorAll('.reaction-picker button')[i].textContent;
    closeSheet();const t=$('#replyText')||$('#compose');
    if(t.value.length+symbol.length<=2000)t.setRangeText(symbol,t.selectionStart,t.selectionEnd,'end');
    t.oninput();t.focus();return;
   }
   case 'copy':{
    const text=lines[i].body;closeSheet();
    if(native.copyText){native.copyText(text);return;}
    const temp=document.createElement('textarea');temp.value=text;document.body.appendChild(temp);temp.select();
    const ok=document.execCommand('copy');temp.remove();toast(ok?'已复制':'无法复制');return;
   }
   case 'read':returnScroll=$('.stream').scrollTop;jumpReplies=false;fetchPublic(lines[i].card.id);return go('post');
   case 'forward':return forward(i);
   case 'confirm':return sheet('转发给「'+rooms[k].name+'」？',words(snippet(lines[i]),130),btn('so:transmit,'+i+','+k,'确认转发'));
   case 'transmit':return once('forward',()=>transmit(i,k));
  }
 }
 function visit(r){
  if(!me||page!=='flock'||historyStack.some(([p])=>p==='thread'))return;
  active=r;lines=[];more=false;go('thread');return loadThread();
 }
 function revoke(id){
  leave();delete drafts[id];rooms=rooms.filter(r=>r.id!==id);active=null;lines=[];
  requestID++;network={};netPage='posts';pending=failed=false;fetchPublic('posts');
 }
 function groupFace(id,avatarVersion){
  for(const entry of [...rooms,active])if(entry&&entry.id===id)entry.avatarVersion=avatarVersion;
 }
 function rename(id,name){if(active&&active.id===id)active.name=name;}
 function visitPost(id){parent=null;jumpReplies=false;fetchPublic(id);go('post');}
 return {migrationLogin(mode,receive){
  connect(mode);
  const form=$('.sign-in');
  if(receive&&form)form.dataset.destination='receive';
 },paired:()=>loginMethod==='pair',live,groupFace,pickIdentity,mineTools,manage,updated,endAll:()=>signOut('已退出全部独立登录设备'),nativeAccount:()=>!!me&&renewable,restore,beforeRequest,cancelAuth,reuse,visit,visitPost,revoke,rename,loadRooms,fromNote,cardDraft,refresh:key=>switchList(key,0,true),inspectDrafts,memberId:()=>me&&me.id,wallpaperKey:()=>page==='thread'&&me&&me.id&&active&&active.id?JSON.stringify([me.id,active.id]):'',call,once,ref,errorText,players,profileRow,time,dock,attached,reset,leave,expire,receiveNew,replyLike,composer,own,heading,alternate,actions,tools,view:()=>view,after,receive,open,inbox,chat,bind,act:actLocal};
})();
