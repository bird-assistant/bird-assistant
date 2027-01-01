'use strict';
const OnlineBooks=(()=>{
 let scope='collected',offset=0,items=[],more=false,state='',serial=0,selected=null,recipients=[],preview='',browser=null;
 let watched=null,clock,watching=false;
 const idOK=id=>/^book_[0-9a-f]{32}$/.test(id);
 const b=(op,label,css='secondary',ico)=>btn('netbook:'+op,label,css,ico);
 const entry=(op,label,hint,glyph)=>row('netbook:'+op,label,hint,glyph);
 const call=(action,item,extras={})=>SocialUI.call('bookAction',{action,id:item.id,...extras});
 const current=()=>page==='received'&&Reading.online();
 function connected(fn){
  if(!online)return sheet('在线手帐','联网并连接鸟友号后可使用在线共享。不会自动上传手帐。',b('enable','允许本次联网','primary'));
  if(!SocialUI.own())return SocialUI.act('account');
  return fn();
 }
 function discuss(f){
  connected(()=>sheet('整本发布到讨论','只有自己已通过公开审核的整本手帐才能附到署名帖子。先准备当前版本，再确认公开范围。',b('mine','选择已审核手帐','primary')+b('prepare','准备新的在线版本','secondary top')));
 }
 function list(){
  if(!online||!SocialUI.own())return empty('lock','在线手帐','每次打开都核对阅读权限。断开连接会清除临时副本。',b('enable','连接鸟友号','primary'));
  return '<div class="book-scopes">'+[['collected','已收录'],['owned','我共享的'],['public','公开整本'],['pages','分享页']].map(([t,label])=>b('scope,'+t,label,t===scope?'current':'')).join('')+'</div>'+
   (scope==='pages'?SharedPages.list():state?'<p class="read-msg">'+esc(state)+'</p>':(items.length?items.map((m,i)=>
    entry('select,'+i,m.title||'鸟友手帐',m.available?[m.ownerName,m.pages+' 页',m.allowExport?'可存副本':'仅在线'].join(' · '):m.owned?'准备未完成，可移除':'已不可访问',m.owned?'paper':'journal')).join(''):empty('journal','这里还没有手帐',scope==='owned'?'长按自己的手帐上滑，选择分享整本。':'可在公开整本或聊天中收录。'))+
   '<div class="read-tools">'+(offset?b('prev','上一页',''):'')+(more?b('more','下一页',''):'')+'</div>');
 }
 function update(){if(current())$('#reading-list').innerHTML=list();}
 async function refresh(){
  if(!current()||!SocialUI.own())return;
  if(scope==='pages'){serial++;update();return;}
  const t=++serial;state='正在确认访问权限…';update();
  try{
   const r=await SocialUI.call('bookList',{kind:scope,offset});
   if(t!==serial)return;
   items=r.items.filter(m=>idOK(m.id));more=r.more;state='';
  }catch(n){if(t===serial)state=n===403?'请在新版小程序重新授权手帐访问。':SocialUI.errorText(n);}
  if(t===serial)update();
 }
 function manage(m){
  if(!m||!idOK(m.id)||!SocialUI.own())return;
  selected=m;
  const here=page==='receivedRead',status=m.publication&&m.publication.status;
  const pub=status==='approved'||status==='pending';
  let actions='';
  if(m.available){
   if(!here)actions+=entry('read','打开整本',m.allowExport?'可保存独立副本':'仅在线阅读','journal');
   if(m.owned)actions+=entry('people','发送给鸟友或群聊','以当前鸟友号授权阅读','share');
   if(!m.owned)actions+=entry('collect',m.collected?'移出在线收录':'收录整本','保存阅读入口，访问权限随作者设置变化','mark');
   if(m.allowExport)actions+=entry('save','存到本机','保存独立只读副本','inbook');
   actions+=entry('web','网页阅读','浏览器配对与会话管理','linkbook');
   if(m.owned){
    if(status==='approved')actions+=entry('post','发布到讨论','附上已审核的整本版本','chat');
    actions+=entry(pub?'unlist':'review',pub?(status==='pending'?'取消公开申请':'取消公开'):'提交整本公开审核',pub?'不影响已有的指定分享':'审核通过后社区用户可以阅读','user');
   }
  }else if(m.collected)actions+=entry('collect','移出在线收录','删除失效的阅读入口','bin');
  if(m.owned)actions+=b('withdraw',m.available?'停止共享':'移除未完成的上传','danger top');
  sheet(m.title||'在线手帐',m.available?m.ownerName+' · '+m.pages+' 页 · '+(m.allowExport?'允许存副本':'仅在线阅读'):'此版本无法阅读。','<div class="book-options">'+actions+'</div>');
 }
 function card(book){
  if(!book||!idOK(book.id))return '';
  return book.available||book.loginRequired?entry('open,'+book.id,book.title||'整本手帐',book.pages?book.pages+' 页 · 在线阅读':'连接鸟友号确认权限','journal'):'<p>整本已停止公开分享</p>';
 }
 function open(id){
  if(!idOK(id))return;
  connected(()=>SocialUI.once('readBook',async()=>{const origin=page,m=await call('info',{id});if(page===origin)manage(m);}));
 }
 function unwatch(){clearInterval(clock);watched=null;watching=false;}
 async function check(){
  if(!watched||watching)return;
  const before=watched;watching=true;
  try{
   const r=await call('info',before);
   if(!r.available||r.sha256!==before.sha256)throw Error();
   if(watched===before){Object.assign(before,r);root.classList.remove('book-blocked');}
  }catch{
   if(watched!==before)return;
   closeSheet();Reading.cancel();back();toast('无法确认阅读权限，请重新打开。');
  }finally{if(watched===before)watching=false;}
 }
 function watch(m){unwatch();watched=m;clock=setInterval(check,30000);}
 document.addEventListener('visibilitychange',()=>{
  if(!watched)return;
  if(document.hidden)root.classList.add('book-blocked');else check();
 });
 function reset(){
  introductions.clear();
  serial++;unwatch();SharedPages.reset();items=[];selected=browser=null;preview='';recipients=[];offset=0;scope='collected';state='';
 }
 async function people(m){
  const [dm,groups,friends]=await Promise.all(['inbox','groups','friends'].map(op=>SocialUI.call(op)));
  if(m!==selected)return;
  recipients=dm.items.map(r=>({id:r.peer,name:r.profile.nickname}));
  for(const r of friends.items)if(r.relationship==='friends'&&!recipients.some(a=>a.id===r.id))recipients.push({id:r.id,name:r.nickname});
  for(const r of groups.items)if(r.state==='joined')recipients.push({id:r.id,name:r.name,group:true});
  sheet('选择收件人',m.title,recipients.map((r,i)=>entry('recipient,'+i,r.name,r.group?'群聊':'私信',r.group?'chat':'user')).join('')||'<p>还没有好友或会话。</p>');
 }
 // Drafts are keyed by both the account and exact published version.
 // No access tokens or publication tickets survive a session.
 const introductions=new Map();
 const copies=()=>Array.isArray(data.bookIntroductions)?data.bookIntroductions:[];
 function introKey(m){
  if(!SocialUI.memberId()||!m?.available||!m.owned||m.publication?.status!=='approved')return '';
  return JSON.stringify([SocialUI.memberId(),m.id,m.sha256||'']);
 }
 function introduce(m,source){
  const key=introKey(m);
  if(!key)return toast('请重新检查手帐审核状态。');
  preview='';
  const saved=copies().find(x=>x.key===key),draft=source||introductions.get(key)||saved||{title:m.title||'',body:''};
  sheet('发布到讨论','附上《'+m.title+'》的在线阅读入口。署名发布，预览时发送标题与介绍。',
   '<div class="book-intro"><input aria-label="讨论标题" id="book-subject" maxlength="100" value="'+esc(draft.title.slice(0,100))+'">'+
   '<textarea aria-label="手帐介绍" id="book-body" rows="5" maxlength="2000" placeholder="介绍这本手帐…">'+esc(draft.body.slice(0,2000))+'</textarea>'+
   '<small id="intro-status" role="status"></small><div class="creek-pair">'+b('keep','保存到本机')+
   (native.copyText?b('copyText','复制介绍'):'')+'</div>'+
   (saved?'<div class="creek-pair">'+b('restore','载入上次存稿')+b('forget','移除本机存稿','danger')+'</div>':'')+
   '<small>仅本机当前账号可打开。未保存的编辑在退出时清空。可在正文框长按粘贴。</small>'+b('preview','预览讨论','primary top')+'</div>');
  const target=$('.book-intro');
  target.key=key;
  target.read=()=>({title:$('#book-subject').value,body:$('#book-body').value});
  target.oninput=()=>{
   if(!target.isConnected||key!==introKey(m))return;
   introductions.set(key,target.read());
   $('#intro-status').textContent='临时编辑 · '+$('#book-body').value.length+' / 2000';
  };
  $('#intro-status').textContent=saved&&draft.title===saved.title&&draft.body===saved.body?'已载入本机存稿':'本次登录内保留编辑';
 }
 async function introduction(op,m){
  const key=introKey(m),host=$('.book-intro');
  if(!key||host?.key!==key)return;
  const raw=host.read(),title=raw.title.trim(),body=raw.body.trim();
  const others=copies().filter(c=>c.key!==key);
  if(op==='copyText'){
   if(body)native.copyText(body);else toast('请先填写介绍。');
   return;
  }
  if(op==='keep'){
   if(!body)return toast('请先填写介绍。');
   if(others.length>=30)return toast('本机已保存 30 份介绍，请先整理。');
   if(patch({bookIntroductions:[{key,...raw},...others]})){
    introductions.set(key,raw);introduce(m,raw);toast('已保存到本机');
   }
   return;
  }
  if(op==='forget'||op==='restore'){
   const saved=copies().find(c=>c.key===key);
   if(!saved)return;
   const remove=op==='forget';
   sheet(remove?'移除本机存稿？':'载入保存的介绍？',remove?'仅移除已保存的介绍，当前编辑和手帐仍保留。':'将替换当前标题与正文，手帐内容不会更改。',
    '<div class="creek-pair">'+b('post','返回编辑')+'<button id="intro-confirm" class="'+(remove?'danger':'primary')+'">确认</button></div>');
   introductions.set(key,raw);
   $('#intro-confirm').onclick=()=>{
    if(selected!==m||key!==introKey(m))return;
    if(remove&&!patch({bookIntroductions:copies().filter(c=>c.key!==key)}))return;
    const result=remove?raw:{title:saved.title,body:saved.body};
    introductions.set(key,result);introduce(m,result);
   };
   return;
  }
  if(!body)return toast('请填写讨论内容');
  introductions.set(key,raw);
  const r=await SocialUI.call('preview',{title,body,book:m.id,anonymous:false,media:[]});
  if(!host.isConnected||key!==introKey(m)||m!==selected)return;
  if(JSON.stringify(host.read())!==JSON.stringify(raw))return toast('介绍已修改，请重新预览。');
  if(!/^preview_[0-9a-f]{32}$/.test(r.id))return toast('预览未完成，请重试。');
  preview=r.id;
  sheet(title||'讨论预览',body,entry('post',m.title,'署名 · '+m.pages+' 页','journal')+
   b('post','返回编辑','secondary top')+'<div class="intro-publish">'+b('publish','确认提交审核','primary top')+'</div>');
  $('.intro-publish').key=key;
 }
 async function run(op,arg,m){
  const origin=page,valid=()=>m===selected&&page===origin;
  switch(op){
   case 'people':return people(m);
   case 'recipient':return sheet('发给「'+recipients[arg].name+'」？',m.title+' · '+(m.allowExport?'对方可以保存和转发独立副本。':'仅授予在线阅读权限。'),b('send,'+arg,'确认发送','primary'));
   case 'send':
    await SocialUI.call('send',{id:recipients[arg].id,book:m.id,body:'分享整本手帐',reference:SocialUI.ref()});
    if(valid()){closeSheet();toast('整本手帐已发送');}return;
   case 'collect':
    await call(m.collected?'remove':'collect',m);
    if(valid()){m.collected=!m.collected;closeSheet();refresh();toast(m.collected?'已收录':'已移出收录');}return;
   case 'web':{
    const w=await call('web',m);
    if(!valid()||w.id!==m.id||w.sha256!==m.sha256||!/^https:\/\/[^/\s]+\/reading\/book_[0-9a-f]{32}$/.test(w.url))return toast('暂时无法确认网页地址');
    browser=w;
    return sheet('网页阅读','复制地址到自己的浏览器，输入网页显示的八位阅读码。请勿确认别人发来的码。',b('url','复制阅读地址','secondary','linkbook')+
     '<input id="webcode" autocomplete="off" maxlength="10" placeholder="8 位阅读码">'+b('approve','授权此浏览器','primary top')+b('endWeb','结束我的网页会话','danger top'));
   }
   case 'url':return native.copyText(browser.url);
   case 'approve':{
    const code=$('#webcode').value.toUpperCase().replace(/[\s-]/g,'');
    if(!/^[2-9A-HJ-NP-Z]{8}$/.test(code))return toast('请输入网页显示的 8 位阅读码');
    const result=await call('webPair',m,{sha256:browser.sha256,code});if(valid()&&result.authorized){closeSheet();toast('浏览器已获授权');}return;
   }
   case 'post':return introduce(m);
   case 'preview':case 'keep':case 'forget':case 'restore':case 'copyText':return introduction(op,m);
   case 'publish':{
    const key=introKey(m),target=$('.intro-publish');
    if(!key||target?.key!==key||!preview)return;
    const token=preview;preview='';
    target.querySelector('button').disabled=true;
    try{
     await SocialUI.call('publish',{preview:token});
     if(key!==introKey(m))return;
     introductions.delete(key);
     if(target.isConnected&&valid()){closeSheet();toast('帖子已提交审核');}
    }catch(e){
     if(target.isConnected&&valid())target.innerHTML='<p>提交结果未确认。请先到「我的发布」核对，避免重复提交。介绍已暂存。</p>';
    }
    return;
   }
   case 'withdraw':case 'review':case 'unlist':case 'endWeb':{
    const label={withdraw:'停止共享',review:'提交公开审核',unlist:'取消公开',endWeb:'结束网页会话'}[op];
    return sheet(label+'？',op==='review'?'请确认整本所有页面和音视频可供社区阅读，原文件可能包含敏感位置、静音或范围外的内容。':op==='endWeb'?'所有已配对的浏览器需要重新授权。':'已保存的独立副本仍能离线阅读。',b('yes,'+op,'确认'+label,op==='review'?'primary':'danger'));
   }
   case 'yes':
    await call(arg,m,arg==='review'?{sha256:m.sha256}:{});
    if(!valid())return;
    closeSheet();if(arg==='withdraw'&&watched)back();refresh();toast('操作已完成');return;
   case 'save':return sheet('保存到收到的手帐？','此副本保留在本机，退出鸟友号后也能打开。',b('download','保存副本','primary'));
   case 'read':case 'download':
    if(watched&&op==='read'){closeSheet();return;}
    return Reading.transfer(op,{id:m.id});
  }
 }
 function act(arg){
  const [op,v]=arg.split(',');
  if(op==='enable'){closeSheet();if(!online){online=true;native.permission(true);}return connected(refresh);}
  if(op==='open')return open(v);
  if(op==='prepare')return Reading.act('prepare');
  if(op==='mine'){closeSheet();scope='owned';offset=0;Reading.act('shelf');return Reading.act('online');}
  if(['scope','prev','more','refresh'].includes(op)){
   if(op==='scope'){scope=v;offset=0;}else if(op!=='refresh')offset=Math.max(0,offset+(op==='more'?20:-20));
   return refresh();
  }
  if(op==='select'&&items[v])return manage(items[v]);
  if(selected)return SocialUI.once('wholeBook',()=>run(op,v,selected));
 }
 return {manage,card,open,connected,discuss,act,watch,unwatch,refresh,reset,list};
})();
