'use strict';
// Private views live only for the current paired session. A discarded view
// can never receive a search response from the previous account.
const Flock=(()=>{
 const idOK=id=>/^bird_[a-f0-9]{32}$/.test(id);
 const groupOK=id=>/^group_[a-f0-9]{32}$/.test(id);
 const call=(op,p)=>SocialUI.call(op,p);
 const member=()=>SocialUI.memberId();
 let v=null,trail=[],requests=0,parents=[];
 const dmOpen=()=>historyStack.some(([p])=>p==='thread');
 function clear(){v=null;trail=[];parents=[];requests=0;}
 function count(f,g){requests=f.filter(x=>x.relationship==='incoming').length+g.filter(x=>x.state==='invited').length;}
 function links(){
  return '<div class="fl-links">'+btn('fl:contacts','通讯录'+(requests?' · '+requests:''),'','group')+
   btn('fl:events','互动','','chat')+btn('fl:me','主页','','user')+'</div>';
 }
 function byline(d,html){
  return !d.anonymous&&member()&&idOK(d.memberId)&&!historyStack.some(([p])=>p==='flock')?
   '<button class="fl-author" data-act="fl:info,'+d.memberId+'" aria-label="查看鸟友主页">'+html+'</button>':html;
 }
 function enter(kind,id='',tab='people',replace=false){
  if(!member())return;
  if(page==='flock'&&!replace){v.y=scrollY;trail.push(v);}
  else if(page!=='flock'){
   if(v&&historyStack.some(([p])=>p==='flock'))parents.push({v,trail});
   trail=[];
  }
  v={kind,id,tab,query:'',y:0,token:0,waiting:true};
  go('flock');load();
 }
 function back(){
  if(v&&v.saving){toast('正在保存，请稍候');return true;}
  if(trail.length){
   v=trail.pop();
   if(v.dirty)load();else render(v.y);
   return true;
  }
  const parent=parents.pop();
  v=parent?parent.v:null;trail=parent?parent.trail:[];
  return false;
 }
 function mark(){
  for(const p of trail)p.dirty=true;
  for(const parent of parents){parent.v.dirty=true;for(const p of parent.trail)p.dirty=true;}
 }
 async function load(){
  const s=v,seq=++s.token;
  s.error='';s.dirty=false;s.waiting=true;
  render();
  try{
   if(s.kind==='contacts'){
    const [f,g]=await Promise.all([call('friends'),call('groups')]);
    s.people=f.items;s.groups=g.items;
   }else if(s.kind==='member'){
    s.card=await call('member',{id:s.id});
    if(s.card.profile.id!==s.id)throw 404;
   }else if(s.kind==='group'){
    const [g,f]=await Promise.all([call('thread',{id:s.id}),call('friends')]);
    if(g.id!==s.id)throw 404;
    s.room=g;s.people=f.items.filter(r=>r.relationship==='friends'&&!g.members.some(p=>r.id===p.id));
   }else s.list=await call(s.kind);
  }catch(n){s.error=SocialUI.errorText(n);}
  if(s!==v||s.token!==seq||page!=='flock')return;
  if(!s.error){
   if(s.groups)count(s.people,s.groups);
   for(const item of s.card?[s.card.profile]:s.room?s.room.members:s.people||[])Portraits.remember(item,item.id);
  }
  s.waiting=false;render(s.y);
 }
 function tabs(items,active){
  return '<div class="fl-tabs">'+items.map(([key,title])=>'<button aria-pressed="'+(key===active)+'" data-act="fl:tab,'+key+'">'+esc(title)+'</button>').join('')+'</div>';
 }
 const hint=t=>'<p class="fl-hint">'+esc(t)+'</p>';
 function person(r,detail='',actions='',goTo='info'){
  const id=r.id,name=alias(id)||r.name||r.nickname;
  const inner=Portraits.face(r,name,groupOK(id))+'<span class="fl-text"><b>'+esc(name)+'</b><small>'+esc(detail||(r.handle?'@'+r.handle:r.bio))+'</small></span>';
  return '<div class="fl-row">'+(goTo?'<button data-act="fl:'+goTo+','+esc(id)+'">'+inner+(actions?'':icon('right',16))+'</button>':'<div>'+inner+'</div>')+actions+'</div>';
 }
 function pair(x,kind){
  return circle('fl:ask,'+kind+','+x.id+',decline','cross','婉拒'+esc(x.nickname||x.name))+
   circle('fl:do,'+kind+','+x.id+',accept','check','接受'+esc(x.nickname||x.name));
 }
 function collection(title,html,focus=false){
  return html?section(title)+'<div class="fl-box'+(focus?' fl-focus':'')+'">'+html+'</div>':'';
 }
 function directory(){
  const f=v.people,g=v.groups,people=v.tab==='people';
  const incoming=people?f.filter(r=>r.relationship==='incoming').map(x=>person(x,'申请加为鸟友',pair(x,'friend'))):
   g.filter(r=>r.state==='invited').map(x=>person(x,'邀请你加入',pair(x,'membership'),null));
  const joined=g.filter(r=>r.state==='joined'),friends=f.filter(r=>r.relationship==='friends').sort((a,b)=>a.nickname.localeCompare(b.nickname,'zh-CN'));
  const out=f.filter(r=>r.relationship==='outgoing');
  return tabs([['people','鸟友'],['rooms','群聊']],v.tab)+
   (people?'<form class="room-search" id="fl-find">'+icon('search',19)+'<input type="search" aria-label="搜索鸟友昵称或鸟友号" placeholder="搜索昵称或 @鸟友号" maxlength="64" enterkeyhint="search" value="'+esc(v.query)+'"><button type="submit">查找</button></form><div id="fl-results" aria-live="polite">'+results()+'</div>':'')+
   collection(people?'新的请求':'群聊邀请',incoming.join(''),true)+
   (people?collection('我的鸟友 · '+friends.length,friends.map(x=>person(x)).join('')||hint('搜索鸟友昵称或鸟友号，发出第一个申请。'))+
    collection('等待回应',out.map(x=>person(x,'申请已发出')).join(''))+row('fl:blocks','屏蔽名单','','lock'):
    collection('已加入 · '+joined.length,joined.map(x=>person(x,x.memberCount+' 位成员'+(x.muted?' · 已免打扰':''))).join('')||hint('点右上角的加号，和鸟友创建一个群聊。')));
 }
 function results(){
  if(v.finding)return hint('正在查找…');
  if(v.findError)return hint(v.findError);
  return v.found?collection('查找结果',v.found.map(x=>person(x)).join('')||hint('未找到可搜索的鸟友。')):'';
 }
 function bind(){
  if(page!=='flock'||!v)return;
  if(v.dirty){v.dirty=false;load();return;}
  const form=$('#fl-find');if(!form)return;
  const input=form.querySelector('input'),s=v;
  input.oninput=()=>{s.query=input.value;s.token++;s.found=null;s.finding=false;s.findError='';$('#fl-results').innerHTML='';};
  form.onsubmit=async e=>{
   e.preventDefault();
   const q=input.value.trim();
   if(!q||s.finding)return;
   const seq=++s.token;s.finding=true;input.blur();
   $('#fl-results').innerHTML=results();
   try{
    const answer=await call('findPeople',{q});
    if(s.token!==seq)return;
    s.found=answer.items;s.findError='';
   }catch(n){if(s.token===seq)s.findError=SocialUI.errorText(n);}
   if(v===s&&seq===s.token&&$('#fl-results')){s.finding=false;$('#fl-results').innerHTML=results();}
  };
 }
 const pathImage=path=>/^\/api\/v1\/community\/(members\/bird_[a-f0-9]{32}\/cover\/[a-f0-9]{64}|publications\/profile-covers\/[a-z-]+\/(cover|thumb)\.jpg)$/.test(path)?'api'+path:preview(path);
 function post(p){
  return row('fl:post,'+(p.post||p.id),p.title||p.body||'鸟友分享',[p.nickname,SocialUI.time(p.created)].filter(Boolean).join(' · '),'chat',preview(p.image));
 }
 function profile(){
  const c=v.card,p=c.profile,own=p.id===member(),b=c.showcase||{},l=b.layout||{};
  const cover=pathImage(b.coverImage)||(l.landscape==='waterside'?'art-wetland-mist-landscape.jpg':'reeds.jpg');
  const tags=[p.level?'Lv.'+p.level+' '+(p.levelName||''):'',...(p.featured||[]),...(l.tags||[]),l.status].filter(Boolean);
  let action='';
  if(own)action=btn('fl:edit','布置','','palette');
  else if(c.relationship==='incoming')action=pair(p,'friend');
  else if(c.relationship==='none'&&c.registered)action=btn('fl:ask,friend,'+p.id+',request','加鸟友','','plus');
  else if(c.relationship==='outgoing')action='<small>已申请</small>';
  if(c.canMessage&&!dmOpen())action+=circle('fl:chat','chat','发私信');
  const items=v.tab==='saved'&&c.showBookmarks?c.bookmarks:c.posts;
  return '<div class="fl-banner"><img src="'+cover+'" alt="" style="object-position:50% '+(Number(l.focus)||0)+'%"></div>'+
   '<div class="fl-id">'+Portraits.face(p,p.nickname)+'<div class="fl-text"><b>'+esc(p.nickname)+'</b><small>'+esc(p.handle?'@'+p.handle:'')+'</small></div>'+action+'</div>'+
   '<div class="fl-tags">'+tags.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>'+(p.bio?'<p class="fl-bio">'+esc(p.bio)+'</p>':'')+
   collection('精选作品',(b.items||[]).map(post).join(''))+
   (c.showBookmarks?tabs([['posts','发布'],['saved','收藏']],v.tab):section('公开发布'))+
   '<div class="fl-box">'+(items.map(post).join('')||hint('这里还没有可查看的内容。'))+'</div>';
 }
 function group(){
  const r=v.room,owner=r.owner===member();
  return '<div class="fl-box">'+person(r,r.members.length+' 位成员',dmOpen()?'':circle('fl:chat','chat','进入群聊'),null)+'</div>'+
   collection('群成员',r.members.map(x=>person(x,x.id===r.owner?'群主':'')).join(''))+
   (owner?collection('邀请鸟友',v.people.map(x=>person(x,'',v.invited&&v.invited.includes(x.id)?'<small>已邀请</small>':circle('fl:ask,invite,'+x.id,'plus','邀请'+esc(x.nickname)))).join('')||hint('暂无其他可邀请的鸟友。')):'');
 }
 function screen(){
  const titles={contacts:'鸟友通讯录',member:'鸟友主页',group:'群资料',activity:'与我相关',blocks:'屏蔽名单'};
  let extra=circle('fl:reload','refresh','刷新');
  if(v.kind==='contacts'&&v.tab==='rooms')extra=circle('fl:new','plus','创建群聊');
  if(!v.waiting&&!v.error&&(v.kind==='group'||v.kind==='member'&&v.id!==member()))extra=circle('fl:settings','list','更多设置');
  const title=bar(titles[v.kind],extra);
  if(v.waiting)return title+hint('正在读取…');
  if(v.error)return title+empty('refresh','暂时无法读取',v.error,btn('fl:reload','重新加载','secondary'));
  if(v.kind==='contacts')return title+directory();
  if(v.kind==='member')return title+profile();
  if(v.kind==='group')return title+group();
  if(v.kind==='blocks')return title+(v.list.items.map(r=>person(r,'',btn('fl:ask,unblock,'+r.id,'解除',''),null)).join('')||hint('暂无屏蔽的鸟友'));
  return title+collection('收到的回复',v.list.items.map(post).join('')||hint('暂无回复'))+collection('鸟种鉴定',(v.list.identifications||[]).map(post).join(''));
 }
 function alias(id){
  const current=member();
  return current&&id?(data.roomLabels||[]).find(row=>row.owner===current&&row.id===id)?.name||'':'';
 }
 function labelRoom(){
  const s=v,id=s.id,owner=member();
  if(!idOK(id)&&!groupOK(id))return;
  sheet(s.room?'本机群聊备注':'鸟友备注','只在本机当前鸟友号的会话和联系人列表中显示。留空恢复原名。',
   '<input id="reed-label" maxlength="30" aria-label="本机备注" value="'+esc(alias(id))+'"><button class="primary top" id="reed-name">保存备注</button>');
  $('#reed-name').onclick=()=>{
   if(v!==s||member()!==owner)return closeSheet();
   const name=$('#reed-label').value.trim(),roomLabels=(data.roomLabels||[]).filter(row=>row.id!==id||row.owner!==owner);
   if(name&&roomLabels.length>=500)return toast('本机备注已满，请先移除其他备注。');
   if(name)roomLabels.push({owner,id,name});
   if(patch({roomLabels})){closeSheet();render(scrollY);toast(name?'已保存本机备注':'已恢复原名');}
  };
 }
 function settings(){
  const s=v,g=s.room,own=g&&g.owner===member();
  sheet(g?g.name:s.card.profile.nickname,'',
   row('fl:label',g?'本机群聊备注':'鸟友备注',alias(s.id)||'仅当前账号和设备可见','edit')+
   (native.copyText?row('fl:copyId',g?'复制群聊编号':'复制鸟友编号',s.id,'user'):'')+
   (g?(own?row('fl:rename','修改群名','','edit')+row('fl:avatar','更换群头像','裁剪后同步给群成员','image'):row('fl:ask,membership,'+s.id+',leave','退出群聊','','group')):
    (s.card.relationship==='friends'?row('fl:ask,friend,'+s.id+',remove','解除鸟友关系','','user'):'')+row('fl:ask,block,'+s.id,'屏蔽这位鸟友','','lock'))+
    '<div id="fl-mute"></div>');
  const slot=$('#fl-mute');
  call('reminders',{id:s.id}).then(x=>{
   if(slot.isConnected)slot.innerHTML=row('fl:do,mute,'+s.id+','+(x.muted?'off':'on'),x.muted?'关闭免打扰':'开启免打扰','同步该会话的服务提醒','moon');
  }).catch(()=>{if(slot.isConnected)slot.innerHTML=hint('暂时无法读取提醒设置');});
 }
 function ask(kind,id,action){
  const label={remove:'解除鸟友关系',request:'发送鸟友申请',leave:'退出群聊',decline:'婉拒邀请或申请',block:'屏蔽鸟友',unblock:'解除屏蔽',invite:'发送群聊邀请'}[action||kind];
  const p=[...(v.people||[]),...(v.groups||[]),...(v.list?v.list.items:[]),v.room,v.card&&v.card.profile].find(r=>r&&r.id===id);
  if(!label||!p)return;
  const desc={block:'同时解除鸟友关系并清除待处理的群邀请。',unblock:'不会自动恢复鸟友关系。',leave:'退出后将无法访问群聊记录。',invite:'邀请加入「'+(v.room||{}).name+'」。'}[action||kind];
  sheet(label+'？',(p.nickname||p.name)+(desc?' · '+desc:''),btn('fl:do,'+kind+','+id+','+(action||''),label,kind==='block'||action==='leave'||action==='remove'?'danger':'primary'));
 }
 function nameRoom(rename){
  sheet(rename?'修改群名':'创建群聊',rename?'新群名将对所有成员可见。':'创建后可以邀请已添加的鸟友。',
    '<input id="fl-name" aria-label="群聊名称" maxlength="40" placeholder="群聊名称" value="'+esc(rename?v.room.name:'')+'">'+
    btn('fl:do,'+(rename?'renameRoom':'newRoom'),rename?'保存群名':'创建群聊','primary top'));
 }
 function edit(){
  const c=v.card,b=c.showcase,l=b.layout;
  const opt=(key,on,text)=>'<option value="'+esc(key)+'"'+(on?' selected':'')+'>'+esc(text)+'</option>';
  const candidates=c.posts.concat(b.items.filter(x=>!c.posts.some(y=>y.id===x.id)));
  const choices=(name,all,checked)=>'<div class="fl-choices">'+all.map(([id,text])=>'<label><input type="checkbox" name="'+name+'" value="'+esc(id)+'"'+(checked.includes(id)?' checked':'')+'><span>'+esc(text)+'</span></label>').join('')+'</div>';
  sheet('布置鸟友主页','保存后公开显示。可选预设、署名作品或从相册裁剪。',
   '<img class="fl-preview" alt="当前封面">'+btn('fl:cover','从相册裁剪封面','secondary','image')+'<label>主页封面<select id="fl-cover">'+opt('',true,'保留当前封面')+
    (c.coverPresets||[]).map(x=>opt(x.id,false,x.name)).join('')+candidates.filter(x=>preview(x.image)).map(x=>opt(x.id,false,x.title||'照片作品')).join('')+
   '</select></label><label>当前状态 · 24 小时<select id="fl-status">'+['','正在观鸟','整理手帐','等待鉴定'].map(x=>opt(x,l.status===x,x||'不显示')).join('')+'</select></label>'+
    '<p>兴趣标签 · 最多 3 项</p>'+choices('tag',['湿地观鸟','林间漫步','城市观鸟','鸟类摄影','手帐记录','观鸟新手'].map(x=>[x,x]),l.tags)+
    (candidates.length?'<p>精选作品 · 最多 3 篇</p>'+choices('work',candidates.map(x=>[x.id,x.title||'鸟友作品']),l.works):'')+btn('fl:do,showcase','保存并公开','primary top'));
  const el=$('#fl-cover');
  const work=Array.from(overlay.querySelectorAll('input[name=work]'));
  if(work.length){
   const sort=document.createElement('div');sort.id='reed-order';
   work[0].closest('.fl-choices').after(sort);
   let order=l.works.filter(id=>work.some(n=>n.value===id));
   function show(){
    sort.innerHTML=order.map((id,i)=>'<div class="reed-order"><span>'+(i+1)+' · '+esc(candidates.find(c=>c.id===id).title||'鸟友作品')+'</span>'+
     (i?'<button data-up="'+i+'">上移</button>':'')+(i+1<order.length?'<button data-down="'+i+'">下移</button>':'')+'</div>').join('');
    sort.keys=order.slice();
   }
   sort.onclick=e=>{
    const button=e.target.closest('button');if(!button)return;
    const i=Number(button.dataset.up||button.dataset.down),j=i+(button.dataset.up?-1:1);
    [order[i],order[j]]=[order[j],order[i]];show();
   };
   work.forEach(n=>n.onchange=()=>{
    order=order.filter(id=>id!==n.value);
    if(n.checked&&order.length===3){n.checked=false;return toast('最多选择 3 篇作品');}
    if(n.checked)order.push(n.value);show();
   });
   show();
  }
  el.onchange=()=>{
   const item=[...(c.coverPresets||[]),...candidates].find(x=>x.id===el.value);
   $('.fl-preview').src=pathImage(item?item.image:b.coverImage)||$('.fl-banner img').src;
  };
  el.onchange();
  for(const cb of overlay.querySelectorAll('.fl-choices input'))cb.onchange=()=>{
   if(cb.checked&&cb.parentElement.parentElement.querySelectorAll(':checked').length>3){cb.checked=false;toast('最多选择三项');}
  };
 }
 function design(s){
  const payload=Object.assign({},s.card.showcase.layout);
  delete payload.frame;
  const key=$('#fl-cover').value;
  if(key){
   payload.coverPhoto=null;
   payload.cover=key.startsWith('post_')?key:null;
   if(!payload.cover)payload.landscape=key;
  }
  payload.status=$('#fl-status').value;
  const selected=name=>Array.from(overlay.querySelectorAll('input[name="'+name+'"]:checked'),n=>n.value);
  payload.tags=selected('tag');payload.works=$('#reed-order')?$('#reed-order').keys.slice():selected('work');
  return payload;
 }
 async function submit(kind,id,action){
  const s=v,dlg=overlay.firstChild;
  if(!s||s.saving)return;
  let body={id,action},op=kind;
  if(kind==='newRoom'||kind==='renameRoom'){
   const name=$('#fl-name').value.trim();
   if(!name)return toast('请填写群名');
   if(!s.creation||s.creation.name!==name)s.creation={name,reference:SocialUI.ref()};
   body=kind==='newRoom'?s.creation:{id:s.id,name,expectedName:s.room.name};
  }
  if(kind==='invite')body={id:s.id,peer:id};
  if(kind==='block'||kind==='unblock'){op='block';body={id,on:kind==='block'};}
  if(kind==='mute')body={id,muted:action==='on'};
  if(kind==='showcase')body=design(s);
  s.saving=true;
  try{
   const result=await call(op,body);
   if(s!==v||page!=='flock')return;
   if(dlg&&overlay.firstChild===dlg)closeSheet();
   mark();
   if(kind==='newRoom'){
    if(!groupOK(result.id))throw 409;
    s.creation=null;return enter('group',result.id);
   }
   if(kind==='invite'){s.invited=(s.invited||[]).concat(id);render(scrollY);return toast('邀请已发送');}
   if(kind==='mute')return toast(result.muted?'已开启免打扰':'已关闭免打扰');
   if(kind==='block'||action==='leave'){
    // Discard stale member and message surfaces after a loss of access.
    clear();SocialUI.revoke(id);historyStack=historyStack.filter(([p])=>!['post','thread','inbox','flock'].includes(p));
    page='inbox';return SocialUI.loadRooms();
   }
   if(kind==='showcase'){s.card.showcase=result;render();return toast('已更新鸟友主页');}
   if(kind==='renameRoom')SocialUI.rename(s.id,result.name);
   if(kind==='friend'&&s.card){s.card.relationship=result.relationship;toast(result.relationship==='outgoing'?'申请已发送':'关系已更新');}
   s.y=scrollY;await load();
  }catch(n){if(s===v)toast(SocialUI.errorText(n));}
  finally{s.saving=false;}
 }
 function act(arg){
  const [k,a,b,c]=arg.split(',');
  if(!member()||v&&v.saving)return;
  if(k==='me'){closeSheet();return enter('member',member(),'posts');}
  if(k==='info'){
   if(idOK(a))return enter('member',a,'posts');
   if(groupOK(a))return enter('group',a);
  }
  if(k==='contacts'||k==='blocks'||k==='events')return enter(k==='events'?'activity':k);
  if(!v)return;
  if(k==='reload')return load();
  if(k==='tab'){v.tab=a;v.token++;v.finding=false;return render();}
  if(k==='chat')return SocialUI.visit(v.room?{id:v.id,name:v.room.name,group:true}:{id:v.id,name:v.card.profile.nickname,group:false});
  if(k==='label'&&v)return labelRoom();
  if(k==='copyId'&&v&&native.copyText)return native.copyText(v.id);
  if(k==='settings')return settings();
  if(k==='new'||k==='rename')return nameRoom(k==='rename');
  if(k==='edit')return edit();
  if(k==='cover'&&v.card&&v.id===member()){
   const s=v,owner=member(),layout={...design(s),cover:null,coverPhoto:null,focus:50};
   if(layout.tags.length>3||layout.works.length>3)return toast('标签与精选作品各限三项');
   return IdentityPhoto.pick('cover',async(key,valid)=>{
    const result=await call('coverPhoto',{owner,layout,key});
    if(v!==s)return;
    s.card.showcase=result;mark();
    if(valid())closeSheet();
    if(page==='flock')render();
    toast('已更新主页封面与布置');
   });
  }
  if(k==='avatar'&&v.room&&v.room.owner===member()){
   const s=v,room=v.id,owner=member(),expectedVersion=v.room.avatarVersion||'';
   return IdentityPhoto.pick('group',async(key,valid)=>{
    const upload=await call('upload',{key});
    if(!valid()||v!==s)return;
    const result=await call('groupPhoto',{owner,room,media:upload.id,expectedVersion});
    if(v!==s)return;
    s.room.avatarVersion=result.avatarVersion;SocialUI.groupFace(room,result.avatarVersion);mark();
    if(valid())closeSheet();
    if(page==='flock')render();
    toast('已更新群头像');
   });
  }
  if(k==='ask')return ask(a,b,c);
  if(k==='do')return submit(a,b,c);
  if(k==='post'&&/^post_[a-f0-9]{32}$/.test(a))return SocialUI.visitPost(a);
  if(k==='post')toast('请先返回讨论列表再打开其他帖子');
 }
 return {alias,screen,act,clear,links,count,byline,back,bind};
})();
