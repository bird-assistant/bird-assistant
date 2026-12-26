'use strict';
// Account data, drafts and conversation pages are deliberately session-only.
const SocialUI=(()=>{
 let me=null,epoch=0,serial=0,view='latest',scope='all',rooms=[],active=null,lines=[],more=false,
     cache={},drafts={},jobs=new Map(),busyKeys=new Set(),waiting=false,problem='',searchText='',seq=0;
 let deadline=0,expiry,polling=false,returnScroll=null,postDraft={title:'',body:''};
 const expire=()=>signOut('会话已过期，已清除本次消息');
 function leave(){
  ++seq;waiting=false;problem='';
  if(page==='thread'){returnScroll=null;lines=[];more=false;active=null;}
 }
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&me){
   if(Date.now()>=deadline)expire();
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
 const errorText=n=>({401:'连接已失效，请重新连接',403:'当前没有操作权限',404:'内容不可用或服务尚未更新',409:'内容有变化，请刷新',410:'请重新选择图片',413:'图片过大，请换一张',422:'请检查输入内容',429:'操作频繁，稍后再试',503:'服务器尚未开启安卓连接'}[n]||'网络暂不可用，请稍后重试');
 function reset(){
  parent=null;selection=null;profileJob++;Portraits.clear();Threads.clear();
  clearTimeout(expiry);deadline=0;postDraft={title:'',body:''};jumpReplies=false;epoch++;seq++;jobs.forEach(v=>clearTimeout(v.timer));jobs.clear();busyKeys.clear();
  polling=false;returnScroll=null;active=me=null;view='latest';scope='all';rooms=[];lines=[];drafts={};cache={};searchText=problem='';waiting=false;more=false;
 }
 function signOut(msg){
  if(native.logout)native.logout();
  reset();closeSheet();requestID++;pending=failed=false;network={};netPage='posts';
  if(online)fetchPublic('posts');
  go('chat',true);toast(msg);
 }
 function call(op,args={}){
  return new Promise((resolve,reject)=>{
   if(me&&Date.now()>=deadline){expire();reject(401);return;}
   if(!native.social||!online){reject(503);return;}
   const id=++serial,timer=setTimeout(()=>{jobs.delete(id);if(op==='pair')native.logout();reject(0);},26000);
   jobs.set(id,{timer,resolve,reject,op});
   try{native.social(op,JSON.stringify(args),id);}catch{clearTimeout(timer);jobs.delete(id);reject(0);}
  });
 }
 function receive(type,value){
  const id=Number(type.slice(7)),task=jobs.get(id);
  if(!task||!online)return;
  jobs.delete(id);clearTimeout(task.timer);
  let result;
  try{result=JSON.parse(value);}catch{}
  if(result&&result.result)return task.resolve(result.result);
  if(result&&result.error===401&&task.op!=='pair'){signOut('会话已过期，已清除本次消息');return;}
  task.reject(result&&result.error||0);
 }
 async function once(key,fn){
  if(busyKeys.has(key))return;
  const stamp=epoch;
  busyKeys.add(key);
  try{await fn();}catch(code){if(stamp===epoch)toast(errorText(code));}
  finally{if(stamp===epoch)busyKeys.delete(key);}
 }
 function connect(){
  if(me){
   sheet(me.profile&&me.profile.nickname||'已连接鸟友号','本次连接最长一小时。退出会清除本次私信、草稿和账号缓存。',(me.profile?profileRow().replace('so:account','so:appearance'):'')+
    btn('so:sync','刷新账号资料','secondary top','refresh')+btn('so:logout','断开连接','danger top'));
   return;
  }
  sheet('连接鸟友号','在小程序「我的 → 设置与缓存 → 连接羽迹安卓端」生成连接码。仅在自己的手机上输入，有效期两分钟。连接后可收发消息、发帖、回复与收藏。无需上传手帐或位置。',
   '<label for="pairCode">一次性连接码</label><input id="pairCode" placeholder="XXXX XXXX XXXX" autocomplete="off" maxlength="16" autocapitalize="characters" spellcheck="false">'+
   '<small class="pair-note" role="status">需要支持安卓连接的服务和小程序版本。</small>'+btn('so:pair','连接一小时','primary top'));
 }
 async function pair(){
  const input=$('#pairCode'),code=input.value.replace(/[ -]/g,'').toUpperCase();
  if(!/^[2-9A-HJ-NP-Z]{12}$/.test(code))return toast('请输入 12 位连接码');
  input.disabled=true;$('.pair-note').textContent='正在验证…';
  try{
   const result=await call('pair',{code});
   if(!input.isConnected){native.logout();return;}
   closeSheet();reset();me=result;Portraits.remember(me.profile,me.id);deadline=Date.now()+3590*1000;expiry=setTimeout(expire,3590*1000);requestID++;network={};feedMode='list';fetchPublic('posts');go('chat',true);
   toast('已连接 · 私信仅保留在本次会话');
  }catch(n){
   if(input.isConnected){input.disabled=false;$('.pair-note').textContent=n===401?'连接码已失效，请生成新码。':errorText(n);}
  }
 }
 function tabs(id,options,index){
  return '<div class="elastic" data-track="'+id+'">'+options.map(([key,label])=>
    '<button data-act="so:'+key+'" aria-pressed="'+(key===index)+'">'+label+'</button>').join('')+'</div>';
 }
 function heading(){
  if(!online)return head()+'<h1>鸟友讨论</h1>';
  return '<header class="social-head"><div class="brand"><img src="yuji.png" alt="">鸟友讨论</div><div>'+
   circle('map','pin','查看公开鸟讯')+circle('so:inbox','chat','私信与群聊')+(me&&me.profile?'<button class="round avatar-entry" aria-label="查看账号或退出" data-act="so:account">'+Portraits.face(me.profile,me.profile.nickname)+'</button>':circle('so:account',me?'user':'lock',me?'查看账号或退出':'连接鸟友号'))+'</div></header>'+
   tabs('forum',[['latest','最新讨论'],['mine','我的发布'],['bookmarks','我的收藏']],view==='local'?'bookmarks':view);
 }
 function tools(){
  const photos=feedMode==='photos';
  const description=view==='local'?'本机收藏':view==='mine'?'我的发布':view==='bookmarks'?'账号收藏':me?'已连接':'访客浏览';
  return '<div class="feedTools">'+(view==='latest'||view==='mine'?btn('so:compose',postDraft.body||postDraft.title?'继续写':'发帖','new-post','edit'):'<small>'+description+'</small>')+
   (view==='bookmarks'&&me?btn('so:local','本机收藏','','mark'):view==='local'&&me?btn('so:bookmarks','账号收藏','','mark'):'')+
   (view==='local'?'':btn(photos?'feed:list':'feed:photos',photos?'讨论列表':'本页图集','',photos?'list':'image'))+
   (view==='local'?'':circle(view==='latest'?'reload':'so:retry','refresh','刷新讨论'))+'</div>';
 }
 function alternate(){
  if(view==='latest')return '';
  if(!me&&view==='mine')return empty('user','查看我的发布','连接已有的鸟友号后，可以查看自己的帖子与审核状态。',btn('so:account','连接鸟友号'));
  if(waiting||problem)return status();
  const list=activeList();
  return list&&list.items.length?feed(list):tools()+empty('mark',view==='mine'?'还没有发布帖子':'还没有收藏帖子',view==='mine'?'发一条讨论，和鸟友聊聊今天的发现。':'轻点帖子下方的书签，之后可以在这里找到它。',btn('so:latest','看看最新讨论'));
 }
 function status(){
  return problem?empty('chat','暂时无法打开',problem,btn('so:retry','重新加载')):empty('chat','正在读取…','');
 }
 async function switchList(key,offset=0){
  if(key==='bookmarks'&&!me)key='local';
  view=key;feedMode='list';problem='';waiting=false;
  const token=++seq;
  if(key==='latest'||key==='local'||!me){render();return;}
  waiting=true;render();
  try{
   const rows=await call(key,{offset});
   if(token!==seq)return;
   Portraits.ingest(rows);cache[key]={items:rows.items.filter(p=>p.channel==='post'&&publicID(p.id)),offset,hasMore:key==='bookmarks'&&!!rows.hasMore};
  }catch(n){if(token===seq)problem=errorText(n);}
  if(token===seq){waiting=false;if(page==='chat')render();}
 }
 function toggled(r,key){
  if((!me||view==='local')&&key==='bookmark')return bookmarks().some(p=>p.id===r.id);
  return !!me&&((r.reactions||[]).includes(key)||(key==='bookmark'&&!!r.bookmarked));
 }
 function actions(r,index){
  if(r.status&&r.status!=='approved')return '<small class="pending-label">'+(r.status==='pending'?'审核中':'未公开')+'</small>';
  const liked=toggled(r,'like'),saved=toggled(r,'bookmark'),local=!me||view==='local';
  const button=(name,asset,pressed,label,count,hint)=>'<button data-act="so:'+name+','+index+'" data-hint="'+hint+'"'+(name!=='respond'?' aria-pressed="'+pressed+'"':'')+
    '><img alt="" src="mini-'+asset+(pressed?'-filled':'')+'.png"><span>'+label+(count>0?' '+count:'')+'</span></button>';
  return '<div class="post-actions">'+button('like','heart',liked,liked?'已赞':'赞',r.likes,'给这条讨论点赞')+
    button('respond','chat',false,'回复',r.replyCount,'查看回复或写回复')+
    button('bookmark','collection',saved,saved?'已收藏':'收藏',0,local?'收藏到本机':'同步到鸟友号')+'</div>';
 }
 function locate(index){return index==='detail'?network[netPage]:activeList().items[Number(index)];}
 function open(index,reply=false){
  const p=locate(index);
  if(!p||!publicID(p.id))return toast('这条记录已不可用');
  if(p.status&&p.status!=='approved'){sheet(p.title||'未公开的帖子',p.body||'暂无正文','');return;}
  parent=null;jumpReplies=reply;fetchPublic(p.id);go('post');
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
 function composer(){
  return bar('发讨论')+'<div class="post-form"><label for="discussionTitle">标题 <small>选填</small></label>'+
   '<input id="discussionTitle" maxlength="100" placeholder="在哪里遇见了它？" value="'+esc(postDraft.title)+'">'+
   '<label for="discussionText">正文 <small id="limit">'+postDraft.body.length+' / 2000</small></label>'+
   '<textarea id="discussionText" rows="7" maxlength="2000" placeholder="分享你的观察，或向鸟友提问…">'+esc(postDraft.body)+'</textarea>'+
   strip(postDraft)+btn('so:attach','添加照片','attach-post','image')+
   (me.profile?'<button role="switch" class="post-mode" data-act="so:byline" aria-checked="'+!!postDraft.signed+'">'+icon(postDraft.signed?'user':'lock',17)+
     '<span>'+esc(postDraft.signed?'署名 · '+me.profile.nickname:'匿名发布')+'</span><span class="toggle"><i></i></span></button>':'<p>匿名发布</p>')+
   '<p>请隐去联系方式和敏感鸟点。'+((postDraft.images||[]).length?'预览时会上传照片副本，不带原文件的定位信息。':'')+'提交后需审核。</p>'+
   btn('so:preview',(postDraft.images||[]).length?'上传并预览':'预览讨论','primary top')+'</div>';
 }
 async function previewPost(){
  const d=postDraft,title=d.title.trim(),body=d.body.trim();
  if(!body)return toast('请先写下讨论内容');
  const el=$('#discussionText'),stamp=epoch;
  const controls=root.querySelectorAll('.post-form button,.post-form input,.post-form textarea');
  controls.forEach(b=>b.disabled=true);d.sending=true;
  try{
   const media=await upload(d);
   if(!media||!el.isConnected||stamp!==epoch)return;
   const res=await call('preview',{title,body,anonymous:!d.signed,media});
   if(!el.isConnected||d!==postDraft)return;
   d.preview=res.id;
   const sample=res.display.post;
   sheet('确认发布？',(sample.anonymous===false?'署名 · '+sample.publicName:'匿名鸟友')+' · 审核通过后公开',
    '<div class="preview-post"><h3>'+esc(sample.title)+'</h3><div class="wrap">'+esc(sample.body)+'</div>'+strip(d,false)+'</div>'+btn('so:publish','提交审核','primary top'));
  }finally{d.sending=false;controls.forEach(b=>b.disabled=false);}
 }
 async function publishPost(){
  const draft=postDraft;
  if(!draft.preview)return;
  const el=overlay.querySelector('.primary');el.disabled=true;
  try{
   await call('publish',{preview:draft.preview});
   if(postDraft===draft){clearImages(draft);postDraft={title:'',body:''};}
   if(el.isConnected){closeSheet();back();switchList('mine');}
   toast('已提交审核，可在「我的发布」查看');
  }finally{el.disabled=false;}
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
 // Per-post and per-parent drafts stay in session memory. Native holds only re-encoded images.
 let parent=null,selection=null,profileJob=0;
 const replyPost=()=>network[netPage];
 const parentFor=p=>parent&&parent.post===p.id?Threads.approved(p).find(r=>r.id===parent.id):null;
 function replyDraft(){
  const p=replyPost(),r=parentFor(p),key='post-'+p.id+(r?r.id:'');
  return drafts[key]||(drafts[key]={body:'',images:[],key});
 }
 function clearImages(d){
  for(const m of d.images||[])if(native.dropPhoto)native.dropPhoto(m.key);
  d.images=[];
 }
 function strip(d,editable=true){
  return '<div class="film">'+(d.images||[]).map((m,i)=>
   '<div><img alt="已选图片 '+(i+1)+'" src="staged/'+m.key+'.jpg">'+(editable?circle('so:remove,'+i,'cross','移除第 '+(i+1)+' 张图片'):'')+'</div>').join('')+'</div>';
 }
 function dock(){
  if(!me)return '<div class="reply-dock guest"><button data-act="so:account">'+icon('edit',19)+' 连接鸟友号后写回复</button></div>';
  const p=replyPost(),r=parentFor(p),d=replyDraft(),i=r?Threads.approved(p).indexOf(r):'';
  return '<div class="reply-dock">'+(r?'<div class="responding"><b>回复 '+esc(r.publicName||'鸟友')+'</b>'+circle('so:reply','cross','取消指定回复')+'</div>':'')+
   strip(d)+'<div class="write-line"><textarea id="replyText" rows="1" maxlength="2000" aria-label="回复内容" placeholder="写下回复…">'+esc(d.body)+'</textarea>'+
   circle('so:attach','image','添加照片，最多三张')+circle('so:emoji','smile','插入表情')+
   '<button class="send-reply" aria-label="提交回复审核" data-act="so:submit,'+i+'">'+icon('plane',21)+'</button></div>'+
   '<small class="audit-note">审核后公开 · 请隐去敏感鸟点</small></div>';
 }
 function fitDock(){
  const dock=$('.reply-dock');
  if(dock)root.style.setProperty('--dock-height',dock.offsetHeight+'px');
 }
 window.addEventListener('resize',fitDock);
 function bindDock(){
  const el=$('#replyText');
  if(!el){fitDock();return;}
  const d=replyDraft(),dock=$('.reply-dock');
  function fit(){
   el.style.height='44px';el.style.height=Math.min(96,Math.max(44,el.scrollHeight+2))+'px';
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
 function currentDraft(){
  if(page==='composePost')return postDraft;
  if(page==='post'&&$('.reply-dock')&&me)return replyDraft();
 }
 function attach(){
  const d=currentDraft();
  if(!d||selection||d.sending)return;
  const max=d===postDraft?9:3;
  if((d.images||[]).length>=max)return toast('最多添加 '+max+' 张照片');
  if(!native.pickDiscussionPhoto)return toast('请使用支持相册的安卓版本');
  selection=d;native.pickDiscussionPhoto();
 }
 function attached(key){
  const d=selection;selection=null;
  if(!key)return;
  if(!/^[a-f0-9-]{36}$/.test(key))return toast('无法导入图片，请删除部分草稿图片或换一张');
  if(!d||d!==currentDraft()||d.sending){native.dropPhoto(key);return;}
  if(!d.images)d.images=[];
  d.images.push({key});d.ref=d.preview=null;updateStrip(d);
 }
 function updateStrip(d){
  if(d===postDraft)render(window.scrollY);
  else replaceDock(false);
 }
 function remove(i){
  const d=currentDraft();
  if(!d||d.sending||!d.images[i])return;
  native.dropPhoto(d.images.splice(i,1)[0].key);d.ref=d.preview=null;updateStrip(d);
 }
 async function upload(d){
  const ids=[];
  for(const m of d.images||[]){
   if(!m.id)m.id=(await call('upload',{key:m.key})).id;
   if(!/^[a-f0-9]{64}$/.test(m.id))throw 422;
   if(ids.includes(m.id)){toast('选中了重复照片，请移除其中一张');return;}
   ids.push(m.id);
  }
  return ids;
 }
 function confirmReply(){
  if(!me)return connect();
  const d=replyDraft();
  if(d.sending)return;
  if(!d.images.length)return once('submit',()=>submit(d));
  const r=parentFor(replyPost());
  sheet(r?'回复 '+r.publicName:'确认回复','将上传所选照片和文字，审核通过后公开。请检查画面中的个人信息与鸟点。',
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
   if(media.length)args.media=media;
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
  const matches=rooms.map((r,i)=>[r,i]).filter(([r])=>(scope==='all'||(scope==='groups')===r.group)&&r.name.includes(searchText.trim()));
  return matches.map(([r,i])=>{
   const d=drafts[r.id];
   const preview=d&&d.body?'[草稿] '+d.body:r.last?snippet(r.last):'开始聊天';
   return '<button class="room-row" data-act="so:room,'+i+'">'+Portraits.face(r,r.name,r.group)+
    '<span class="room-info"><span class="room-title"><b>'+esc(r.name)+'</b><time>'+time(r.stamp)+'</time></span><span class="room-title">'+
    '<span class="brief">'+esc(preview)+'</span>'+(r.unread>0?'<span class="counter">'+Math.min(r.unread,99)+'</span>':'')+'</span></span></button>';
  }).join('')||empty('chat',searchText?'没有匹配的会话':'暂无会话','在这里查看私信和已加入的群聊。');
 }
 function inbox(){
  return bar('消息',circle('so:retry','refresh','刷新会话'))+
   (waiting||problem?status():'<div class="room-search">'+icon('search',19)+'<input type="search" id="roomFind" aria-label="搜索会话" placeholder="搜索鸟友或群聊" maxlength="60" value="'+esc(searchText)+'"></div>'+
    tabs('rooms',[['all','全部'],['direct','私信'],['groups','群聊']],scope)+'<div id="roomRows">'+roomRows()+'</div>');
 }
 async function loadRooms(){
  const job=++seq;waiting=true;problem='';render();
  try{
   const [dm,group,friends]=await Promise.all([call('inbox'),call('groups'),me.profile?call('friends'):{items:[]}]);
   if(seq!==job)return;
   for(const m of dm.items)Portraits.remember(m.profile,m.peer);
   for(const p of friends.items)Portraits.remember(p,p.id);
   rooms=dm.items.map(m=>({id:m.peer,name:m.profile.nickname,last:m,unread:m.unread,stamp:m.created,group:false}));
   for(const r of group.items)if(r.state==='joined')rooms.push({id:r.id,name:r.name,avatarVersion:r.avatarVersion,group:true,unread:r.unread,last:r.lastMessage,stamp:(r.lastMessage||r).created});
   for(const p of friends.items)if(p.relationship==='friends'&&!rooms.some(r=>r.id===p.id))
    rooms.push({id:p.id,name:p.nickname,group:false,stamp:''});
   rooms.sort((a,b)=>String(b.stamp).localeCompare(String(a.stamp)));
  }catch(n){if(seq===job)problem=errorText(n);}
  if(seq===job){waiting=false;if(page==='inbox')render();}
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
  const post=m.card&&m.card.available!==false&&publicID(m.card.id);
  return '<div class="message-line'+(mine?' self':'')+'" id="line-'+i+'">'+Portraits.face(m,nick)+
   '<div class="bubble-group"><small>'+esc(nick)+'　'+time(m.created)+'</small>'+
   (m.reply?quote(m.reply,'so:jump,'+i):'')+
   '<button class="bubble" data-act="so:'+(post?'read':'menu')+','+i+'" data-hold="so:menu,'+i+'">'+
   (m.card?icon('journal',18)+' '+esc(m.card.available===false?'此分享已不可用':snippet(m))+'<small>'+ (post?'查看讨论':'其他分享类型请在小程序查看')+'</small>':esc(m.body))+
   '</button>'+(reactions?'<div class="emoji-chips">'+reactions+'</div>':'')+'</div></div>';
 }
 function chat(){
  const title=bar(active.name,circle('so:retry','refresh','刷新消息'));
  if(waiting||problem)return title+status();
  const d=draftFor();
  return title+'<div class="stream"><div class="stamp">'+(active.group?'群聊':'好友私信')+' · 长按消息可回复、回应或转发</div>'+
   (more?btn('so:older','查看更早的消息','previous'):'')+(lines.map(bubble).join('')||'<p class="stamp">和鸟友打个招呼吧</p>')+
   '</div><div class="send-box">'+(d.quote?'<div class="reply-context">'+quote(d.quote,'so:find')+circle('so:clear','cross','取消引用')+'</div>':'')+
   '<div class="send-row">'+circle('so:emoji','smile','插入表情')+'<textarea rows="1" id="compose" aria-label="消息" maxlength="2000" placeholder="写消息…">'+esc(d.body)+'</textarea>'+
    '<button class="send-button" data-act="so:send" '+(d.body.trim()?'':'disabled')+'>发送</button></div></div>';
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
 setInterval(()=>{if(page==='thread'&&me)receiveNew();},12000);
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
 async function send(){
  const room=active,d=draftFor(),text=d.body.trim();
  if(!text)return;
  const body=$('#compose');
  const args={id:room.id,body:text,reference:d.ref||(d.ref=ref())};
  if(d.quote)args.replyTo=d.quote.id;
  body.disabled=true;$('.send-button').disabled=true;$('.send-button').textContent='发送中';
  try{
   const result=await call('send',args);
   const next={...args,id:result.id,sender:me.id,created:new Date().toISOString(),reply:d.quote};
   room.last=next;room.stamp=next.created;
   if(drafts[room.id]===d&&d.ref===args.reference)delete drafts[room.id];
   if(page==='thread'&&active===room&&!lines.some(m=>m.id===next.id)){
    lines.push(next);refreshThread(true);
   }
  }finally{
   if(body.isConnected){body.disabled=false;$('.send-button').textContent='发送';$('.send-button').disabled=!body.value.trim();}
  }
 }
 function bind(){
  bindDock();
  if(page==='composePost'){
   const update=()=>{
    postDraft.title=$('#discussionTitle').value;postDraft.body=$('#discussionText').value;postDraft.preview=null;
    $('#limit').textContent=postDraft.body.length+' / 2000';
   };
   $('#discussionTitle').oninput=update;$('#discussionText').oninput=update;
  }
  const field=$('#roomFind');
  if(field)field.oninput=()=>{searchText=field.value;$('#roomRows').innerHTML=roomRows();};
  const body=$('#compose');
  if(body){
   body.oninput=()=>{
    const d=draftFor();d.body=body.value;d.ref='';
    $('.send-button').disabled=!body.value.trim();body.style.height='44px';body.style.height=Math.max(44,Math.min(92,body.scrollHeight+2))+'px';
   };
   body.style.height=Math.max(44,Math.min(92,body.scrollHeight+2))+'px';
  }
 }
 function actLocal(action){
  const [cmd,i,k]=action.split(',');
  switch(cmd){
   case 'compose':if(!me)return connect();return go('composePost');
   case 'preview':return once('preview',previewPost);
   case 'publish':return once('publish',publishPost);
   case 'replyLike':return once('replyLike'+i,()=>likeReply(i));
   case 'report':return report(i);
   case 'flag':return once('report',()=>flag(i));
   case 'account':return connect();
   case 'pair':return once('pair',pair);
   case 'logout':return signOut('已在本机退出');
   case 'latest':case 'mine':case 'bookmarks':case 'local':return switchList(cmd);
   case 'next':return switchList(view,cache[view].offset+100);
   case 'prev':return switchList(view,Math.max(cache[view].offset-100,0));
   case 'like':case 'bookmark':return once(cmd+locate(i).id,()=>toggle(cmd,i));
   case 'respond':return page==='post'?answer():open(i,true);
   case 'reply':return answer(i);
   case 'submit':return confirmReply();
   case 'uploadReply':return once('submit',()=>submit(replyDraft()));
   case 'attach':return attach();
   case 'remove':return remove(Number(i));
   case 'byline':postDraft.signed=!postDraft.signed;postDraft.preview=null;return render(window.scrollY);
   case 'sync':return once('sync',()=>syncProfile(true));
   case 'appearance':return Portraits.chooser(me.profile);
   case 'portrait':case 'rim':return Portraits.choose(cmd,Number(i));
   case 'saveFace':return once('saveFace',saveFace);
   case 'send':return once('send'+active.id,send);
   case 'inbox':
    if(!me)return connect();
    scope='all';searchText='';go('inbox');return loadRooms();
   case 'all':case 'direct':case 'groups':scope=cmd;return render();
   case 'room':active=rooms[i];lines=[];more=false;go('thread');return loadThread();
   case 'retry':if(page==='chat')return switchList(view);return page==='thread'?loadThread():loadRooms();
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
   case 'emoji':return sheet('插入表情','', '<div class="reaction-picker">'+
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
 return {profileRow,time,dock,attached,reset,leave,expire,receiveNew,replyLike,composer,own,heading,alternate,actions,tools,view:()=>view,after,receive,open,inbox,chat,bind,act:actLocal};
})();
