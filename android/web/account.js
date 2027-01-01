'use strict';
// All identity comes from the current session. No passwords or account data
// are stored in the offline notebook.
const AccountDesk=(()=>{
 const send=(op,values={})=>SocialUI.call(op,{...values,owner:SocialUI.memberId()});
 const option=(v,key,label)=>'<option value="'+key+'"'+(v===key?' selected':'')+'>'+label+'</option>';
 function panel(title,hint,body){
  sheet(title,hint,'<div class="account-panel">'+body+'<small role="status" aria-live="polite"></small></div>');
  const target=overlay.querySelector('.account-panel');
  target.closest('.sheet').classList.add('account-dialog');
  return target;
 }
 function links(canEdit,remembered){
  return '<div class="box account-links">'+
   (canEdit?row('ac:edit','公开资料与隐私','昵称、鸟友号、私信与收藏','edit'):'')+
   row('ac:days','观鸟足迹',canEdit?'签到与成就徽章':'每日签到','calendar')+
   (canEdit&&native.reminderState?row('ac:alerts','后台消息提醒',remembered?({on:'已开启',blocked:'系统已限制',paused:'已暂停'})[native.reminderState()]||'未开启':'需保持登录','chat'):'')+
   (canEdit?row('ac:security','账号安全','修改密码与退出设备','lock'):'')+'</div>';
 }
 function hint(target,msg,field){
  const text=target.querySelector('[role=status]');
  text.textContent=msg;
  if(field)field.focus();
  else text.scrollIntoView({block:'nearest'});
 }
 function bind(target,job){
  const button=target.querySelector('[data-save]');
  button.onclick=async()=>{
   if(button.disabled)return;
   const label=button.textContent;
   button.disabled=true;button.textContent='请稍候…';
   target.querySelector('[role=status]').textContent='';
   try{await job();}
   catch(e){if(target.isConnected)hint(target,SocialUI.errorText(e));}
   finally{button.disabled=false;button.textContent=label;}
  };
 }
 const save=label=>'<button class="primary top" data-save>'+label+'</button>';
 function alerts(){
  const state=native.reminderState(),enabled=state!=='off',ready=native.savedLogin();
  const t=panel('后台消息提醒',ready?'系统每隔约 30 分钟检查一次新私信和群聊。省电或弱网时可能延后。':'仅对保持登录的独立账号开放。请在登录时勾选保持登录。',
   (ready?'<p>只核对未读时间，通知不显示姓名或内容。已读、免打扰或屏蔽的会话不会提醒。</p>'+
    '<p>退出账号即关闭。后台凭证过期后会暂停，重新打开羽迹可恢复。</p>'+
    (state==='blocked'?'<p>请在系统设置中允许通知。</p>':'')+
    save(enabled?'关闭提醒':'允许后台提醒')+btn('ac:system','系统通知设置','secondary top','right'):''));
  t.id='message-alerts';
  if(!ready)return;
  bind(t,async()=>{
   const owner=SocialUI.memberId();
   let latest='';
   if(!enabled){
    try{latest=(await send('unreadStamp')).latest;}
    catch(code){if(code===404&&t.isConnected)return hint(t,'当前服务尚未开放后台提醒，应用内消息照常更新。');throw code;}
    if(typeof latest!=='string')throw 422;
   }
   if(t.isConnected&&owner===SocialUI.memberId())native.setReminder(owner,!enabled,latest);
  });
 }
 function reminderResult(state){
  const t=document.getElementById('message-alerts');
  if(!t)return;
  if(state==='on'||state==='off'){closeSheet();return toast(state==='on'?'后台消息提醒已开启':'已关闭后台提醒');}
  hint(t,state==='blocked'?'系统未允许通知，请检查系统通知设置。':state==='stale'?'登录状态已改变，请重新打开账号页。':'当前设备暂时无法开启通知。');
 }
 function edit(p){
  const t=panel('公开资料与隐私','鸟友号公开显示，与登录用户名分开。匿名帖仍然匿名。',
   '<label>昵称<input id="birdNick" value="'+esc(p.nickname)+'" maxlength="48"></label>'+
   '<label>鸟友号<input id="birdHandle" value="'+esc(p.handle)+'" maxlength="24" autocapitalize="none" spellcheck="false"></label>'+
   '<label>简介<textarea rows="2" id="birdBio" maxlength="320">'+esc(p.bio)+'</textarea></label>'+
   '<label class="account-pref">允许被搜索<select id="birdSearch">'+option(String(!!p.discoverable),'false','关闭')+
    option(String(!!p.discoverable),'true','开启')+'</select></label>'+
   '<label class="account-pref">可私信我<select id="birdDm">'+option(p.dm,'friends','仅好友')+option(p.dm,'everyone','所有人')+'</select></label>'+
   '<label class="account-pref">收藏可见<select id="birdMarks">'+option(p.bookmarks,'private','仅自己')+option(p.bookmarks,'friends','仅好友')+option(p.bookmarks,'public','公开')+'</select></label>'+
   save('保存资料'));
  bind(t,async()=>{
   const nickname=$('#birdNick').value.trim(),handle=$('#birdHandle').value.trim(),bio=$('#birdBio').value.trim();
   if(!nickname||Array.from(nickname).length>24)return hint(t,'昵称需为 1–24 个字',$('#birdNick'));
   if(Array.from(bio).length>160)return hint(t,'简介最多 160 个字',$('#birdBio'));
   const edits={nickname,bio,dm:$('#birdDm').value,bookmarks:$('#birdMarks').value,discoverable:$('#birdSearch').value==='true'};
   if(handle!==p.handle){
    if(!/^(?=.*[0-9])[a-z][a-z0-9]{2,23}$/i.test(handle))return hint(t,'鸟友号需为 3–24 位字母和数字，以字母开头，至少含一位数字。',$('#birdHandle'));
    edits.handle=handle;
   }
   try{await send('editProfile',edits);}
   catch(n){if(n===409&&t.isConnected)return hint(t,'该鸟友号已被使用，换一个试试。',$('#birdHandle'));throw n;}
   await SocialUI.updated(t,'已保存公开资料');
  });
 }
 function security(){
  panel('账号安全','修改密码会退出其他独立登录的设备。微信配对需单独断开。',
   '<div class="box">'+row('ac:password','修改密码','保留本机登录','lock')+
    row('ac:all','退出所有设备','包括当前设备','user')+row('policy','在线隐私政策','使用浏览器打开','journal')+'</div>');
 }
 function password(){
  const t=panel('修改密码','新密码需为 8–128 位。请勿与当前密码相同。',
   ['当前密码','新密码','确认新密码'].map((s,i)=>'<label>'+s+'<input id="pass'+i+'" type="password" autocomplete="'+
    (i?'new':'current')+'-password" maxlength="256" enterkeyhint="'+(i===2?'done':'next')+'"></label>').join('')+save('确认修改'));
  bind(t,async()=>{
   const [currentPassword,newPassword,repeat]=Array.from(t.querySelectorAll('input'),f=>f.value);
   if(!currentPassword)return hint(t,'请输入当前密码',$('#pass0'));
   if(Array.from(newPassword).length<8||Array.from(newPassword).length>128||currentPassword===newPassword||newPassword.trim()!==newPassword)
    return hint(t,'请使用 8–128 位不同的新密码，首尾不能有空格',$('#pass1'));
   if(newPassword!==repeat)return hint(t,'两次新密码不一致',$('#pass2'));
   t.querySelectorAll('input').forEach(f=>f.value='');
   try{await send('changePass',{currentPassword,newPassword});}
   catch(n){if(n===400&&t.isConnected)return hint(t,'当前密码不正确，请重新输入。',$('#pass0'));throw n;}
   if(t.isConnected)closeSheet();
   toast('密码已修改，其他独立登录已退出');
  });
 }
 function week(t,d){
  Creek.stamps(d);
  const today=Date.parse(d.today+'T00:00:00Z');
  if(!Number.isFinite(today))throw 422;
  const dates=Array.from({length:7},(_,i)=>new Date(today-(6-i)*86400000).toISOString().slice(0,10));
  t.innerHTML='<div class="day-count"><strong>'+Number(d.streak)+'</strong> 天连续签到<small>累计 '+Number(d.total)+' 天 · 最长 '+Number(d.best)+' 天</small></div>'+
   '<div class="day-week">'+dates.map(day=>{
    const yes=d.days.includes(day),name=day===d.today?'今天':day.slice(-2);
    return '<span aria-label="'+day+(yes?'已签到':'未签到')+'"><i class="'+(yes?'present':'')+'">'+
     (yes?icon('check',17):'·')+'</i>'+name+'</span>';
   }).join('')+'</div>'+(d.checkedIn?'<p class="signed">'+icon('check',18)+'今天已签到</p>':save('今日签到'))+
   '<small role="status" aria-live="polite"></small>';
  if(!d.checkedIn)bind(t,async()=>{
   const receipt=await send('checkIn');
   if(t.isConnected)week(t,receipt);
  });
 }
 async function days(full){
  const t=panel('观鸟足迹','按北京时间记录最近七天的签到。','<section id="checkDays">正在读取签到…</section><div class="box account-links">'+
   row('so:quiz','每日一题','每天可答一次','help')+
   (full?row('ac:badges','成就徽章','选择主页展示的徽章','mark'):'')+'</div>');
  try{const d=await send('checkins');if(t.isConnected)week(t.querySelector('#checkDays'),d);}
  catch(n){if(t.isConnected)t.querySelector('#checkDays').innerHTML=btn('ac:days','签到读取失败，重试','secondary');}
 }
 function badgeImage(b,g){
  const c=document.createElement('canvas');c.width=1080;c.height=1350;
  const ctx=c.getContext('2d');
  const wash=ctx.createLinearGradient(0,0,260,1350);
  wash.addColorStop(0,'#133e38');wash.addColorStop(1,'#081f24');
  ctx.fillStyle=wash;ctx.fillRect(0,0,c.width,c.height);
  const mist=ctx.createRadialGradient(540,440,10,540,440,525);
  mist.addColorStop(0,'#bad89883');mist.addColorStop(1,'#3a847300');ctx.fillStyle=mist;ctx.fillRect(0,0,1080,1100);
  ctx.strokeStyle='#f6da9b88';ctx.lineWidth=2;ctx.strokeRect(45,45,990,1260);
  const arc=(r,fill)=>{ctx.beginPath();ctx.arc(540,461,r,0,2*Math.PI);if(fill){ctx.fillStyle=fill;ctx.fill();}else ctx.stroke();};
  arc(247);arc(232);arc(208,'#e5cb83');arc(190,'#13493d');
  // Feather with a curved quill and barbs, drawn independently of the screen scale.
  ctx.save();ctx.translate(540,461);ctx.rotate(.63);ctx.beginPath();ctx.moveTo(-11,117);
  ctx.bezierCurveTo(-118,35,-67,-112,5,-154);ctx.bezierCurveTo(99,-90,80,61,-11,117);
  ctx.fillStyle='#f6e5ad';ctx.fill();ctx.lineWidth=7;ctx.strokeStyle='#13493d';ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-15,123);ctx.quadraticCurveTo(6,40,0,-119);
  for(let y=-60;y<=78;y+=34){ctx.moveTo(-2,y);ctx.lineTo(66,y-49);ctx.moveTo(-3,y+8);ctx.lineTo(-78,y-34);}
  ctx.stroke();ctx.beginPath();ctx.moveTo(-20,150);ctx.lineTo(-11,99);ctx.strokeStyle='#f6e5ad';ctx.stroke();ctx.restore();
  ctx.textAlign='center';
  const label=(t,size,y,color='#faf3d8')=>{ctx.font='600 '+size+'px sans-serif';ctx.fillStyle=color;ctx.fillText(t,540,y,855);};
  label('羽 迹   /   观 鸟 足 迹',34,140,'#dcc98e');label(b.name,86,864);
  const lines=Array.from(b.description||'').slice(0,60);
  for(let i=0;i<lines.length;i+=20)label(lines.slice(i,i+20).join(''),36,956+i*2.6,'#c8ded5');
  label('Lv.'+Number(g.level)+'   ·   '+Number(g.xp)+' 经验',38,1184,'#ebd28e');
  label('已 获 得 成 就',25,1244,'#c8ded5');
  return paperJpeg(c,.94);
 }
 function badgePreview(b,g){
  if(!b.earned)return;
  const image=badgeImage(b,g),owner=SocialUI.memberId();
  const t=panel('成就卡片','只显示徽章、等级和经验，不包含账号或地点。',
   '<img class="reed-print" alt="成就卡片预览" src="'+image+'"><div class="pairs top"><button class="secondary" id="badgeSave">保存图片</button><button class="primary" id="badgeShare">系统分享</button></div>'+
   (owner&&native.stageCard?'<button class="secondary top" id="badgePost">放入匿名讨论草稿</button>':'')+btn('ac:badges','返回成就','secondary top'));
  const post=t.querySelector('#badgePost');
  if(post)post.onclick=()=>SocialUI.cardDraft(owner,image,'观鸟足迹 · '+b.name);
  for(const key of ['Save','Share'])t.querySelector('#badge'+key).onclick=()=>native.send(image.split(',')[1],key==='Share');
 }
 async function badges(){
  const t=panel('成就徽章','选择最多三枚已获得的徽章，展示在鸟友主页。','<div id="pins">正在读取…</div>');
  let g;
  try{g=await send('growth');}catch(n){if(t.isConnected)$('#pins').innerHTML=btn('ac:badges','读取失败，重试','secondary');return;}
  if(!t.isConnected)return;
  const pins=$('#pins'),selected=new Set(g.featured),list=g.catalog;
  pins.innerHTML='<div class="badge-head"><b>Lv.'+Number(g.level)+' · '+esc(g.levelName)+'</b><small>'+Number(g.xp)+' 经验</small></div>'+
   list.map((b,i)=>'<button data-pin="'+i+'" aria-pressed="'+selected.has(b.name)+'" '+(b.earned?'':'disabled')+'><span><b>'+esc(b.name)+
    '</b><small>'+esc(b.description)+'</small></span>'+(b.earned?icon('check',20):'<small>'+Number(b.current)+' / '+Number(b.goal)+'</small>')+'</button>'+(b.earned?'<button class="secondary" data-badge="'+i+'">制作「'+esc(b.name)+'」成就卡</button>':'')).join('')+save('保存展示');
  pins.onclick=e=>{
   const link=e.target.closest('[data-badge]');
   if(link)return badgePreview(list[+link.dataset.badge],g);
   const item=e.target.closest('[data-pin]');
   if(!item||item.disabled||t.querySelector('[data-save]').disabled)return;
   const key=list[Number(item.dataset.pin)].name;
   if(!selected.delete(key)){
    if(selected.size>=3)return toast('最多选择三枚徽章');
    selected.add(key);
   }
   item.setAttribute('aria-pressed',selected.has(key));
  };
  bind(t,async()=>{
   await send('badges',{labels:Array.from(selected)});
   await SocialUI.updated(t,'已更新展示徽章');
  });
 }
 function act(cmd,p,full){
  if(cmd==='days')return days(full);
  if(!full)return toast('请使用独立账号登录');
  if(cmd==='edit')return edit(p);
  if(cmd==='alerts')return alerts();
  if(cmd==='system'&&document.getElementById('message-alerts'))return native.reminderSettings();
  if(cmd==='security')return security();
  if(cmd==='password')return password();
  if(cmd==='badges')return badges();
  if(cmd==='all'){
   const t=panel('退出所有设备？','本机与其他设备都需重新登录。当前私信缓存及未发出的草稿会被清除。',save('确认退出所有设备'));
   bind(t,async()=>{await send('endSessions');SocialUI.endAll();});
  }
 }
 return {links,act,reminderResult};
})();

// The system picker, crop and final publication each belong to the sheet
// that launched them. Back, logout or cancellation releases temporary JPEGs.
const IdentityPhoto=(()=>{
 let preview=null;
 function clear(){
  if(preview){
   native.dropPhoto(preview.key);
   preview.block.remove();preview=null;
  }
 }
 function pick(kind,save){
  const dlg=overlay.querySelector('.sheet'),owner=SocialUI.memberId();
  if(!dlg||!owner||preview)return;
  const valid=()=>dlg.isConnected&&owner===SocialUI.memberId()&&online;
  const wide=kind==='cover',name=wide?'主页封面':kind==='portrait'?'公开头像':'群头像';
  SocialUI.pickIdentity(key=>{
   const drop=()=>native.dropPhoto(key);
   if(!valid()){drop();return;}
   Framing.open({title:'裁剪'+name,src:'staged/'+key+'.jpg',key,fixed:wide?2.6:1,max:wide?1600:768,circle:!wide,
    valid,abort:drop,apply:result=>{
     if(result&&result.path!==key)drop();
     const photo=result?result.path:key;
     if(!valid()){native.dropPhoto(photo);return;}
     const block=document.createElement('section');
     block.className='identity-review';
     block.innerHTML='<img alt="'+name+'预览" class="'+(wide?'wide':'round-photo')+'" src="staged/'+photo+'.jpg">'+
      '<p>'+(wide?'将公开封面，同时保存当前标签、状态与精选作品。':kind==='portrait'?'将作为公开头像，匿名帖仍然匿名。':'更新后，群成员会看到新头像。')+'</p>'+
      '<div class="pairs"><button class="secondary">放弃</button><button class="primary">'+(wide?'保存并公开':'确认更新')+'</button></div>'+
      '<small role="status"></small>';
     dlg.insertBefore(block,dlg.querySelector('h2').nextSibling);
     preview={key:photo,block};
     const [cancel,confirm]=block.querySelectorAll('button');
     dlg.scrollTop=0;
     cancel.onclick=clear;
     confirm.onclick=async()=>{
      const current=()=>valid()&&block.isConnected;
      if(!current()||confirm.disabled)return;
      cancel.disabled=confirm.disabled=true;confirm.textContent='上传中…';
      try{await save(photo,current);if(current())clear();}
      catch(n){
       if(!current())return;
       cancel.disabled=false;confirm.disabled=false;confirm.textContent='重试';
       block.querySelector('small').textContent=n===409?'图片已发生变化，请重新打开。':SocialUI.errorText(n);
      }
     };
    }});
  });
 }
 return {pick,clear};
})();
