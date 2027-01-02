'use strict';
const Creek=(()=>{
 const beijing=()=>new Date(Date.now()+8*3600000).toISOString();
 const local=()=>Array.isArray(data.localStamps)?data.localStamps:[];
 function footprint(){
  const own=SocialUI.own(),today=local().includes(beijing().slice(0,10));
  return row('so:days','观鸟足迹',own?(SocialUI.paired()?'每日签到 · 微信连接':'签到与成就徽章'):'登录签到 · 查看成就','calendar')+
   (own?'':row('creek:stamp',today?'今天已盖章':'盖一枚今日印章','仅本机 · 北京时间 · 不计入账号签到',today?'check':'mark'));
 }
 function stamps(d){
  const own=SocialUI.own(),days=own?d&&d.days:local(),guide=$('#stamp-guide');
  if(!guide||!Array.isArray(days))return;
  guide.textContent='圆点代表观察 · 勾号代表'+(own?'近期账号签到':'本机印章');
  document.querySelectorAll('.month-grid [data-act^="lib:date,"]').forEach(el=>{
   const yes=days.includes(el.dataset.act.split(',')[1]);
   el.classList.toggle('creek-checked',yes);
   el.setAttribute('aria-label',el.dataset.hint+(yes?(own?' · 已签到':' · 已盖章'):''));
  });
 }
 function mount(){
  const guide=$('#stamp-guide'),owner=SocialUI.memberId();
  if(guide){
   if(!owner)stamps(null);
   else{
    guide.textContent='圆点代表观察 · 正在读取签到';
    SocialUI.call('checkins',{owner}).then(d=>{
     if(guide.isConnected&&owner===SocialUI.memberId())stamps(d);
    }).catch(()=>{if(guide.isConnected)guide.textContent='圆点代表观察 · 签到暂不可用';});
   }
  }
  const search=$('#creek-help');
  if(!search)return;
  let topic='全部';
  const terms={手帐:/手帐|成册|旁白|画纸|整本/,观察:/观察|识别|定位|鸟讯|图鉴|照片/,账号:/账号|鸟友号|登录|徽章|消息/,备份:/备份|存储|存稿|恢复|换机|导入/,千问:/千问|顾问|帮写/};
  $('#help-tabs').onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   topic=b.textContent;
   for(const t of $('#help-tabs').children){t.classList.toggle('current',t===b);t.setAttribute('aria-pressed',t===b);}
   search.oninput();
  };
  search.oninput=()=>{
   const q=search.value.trim().toLowerCase();let count=0;
   document.querySelectorAll('details.faq').forEach(item=>{
    item.hidden=!!terms[topic]&&!terms[topic].test(item.textContent)||!item.textContent.toLowerCase().includes(q);
    if(!item.hidden)count++;
   });
   $('#help-count').textContent=count?'找到 '+count+' 项':'换个关键词试试';
  };
 }
 let catalogue,active=0,serial=0,request=0;
 const species=i=>birds[i]&&birds[i][4]&&birds[i][4].id;
 function audio(i,small){
  const n=typeof callIndex!=='undefined'&&callIndex[species(i)];
  return n?btn('creek:calls,'+i,'听鸟鸣 · '+n+'\u00a0段',small?'secondary':'secondary top','mic'):'';
 }
 function stop(){
  request++;
  if(active&&native.stopGuide)native.stopGuide();
  active=0;
 }
 function sound(value){
  const [id,state]=value.split('|');
  if(!active||Number(id)!==active)return;
  const t=$('#call-state');
  if(t)t.textContent=state==='playing'?'正在播放，离开即停止':state==='done'?'播放结束':'暂时无法播放，可试试其他录音。';
  if(state!=='playing')active=0;
 }
 async function calls(i){
  stop();
  const id=species(i),req=request;
  let rows;
  try{
   if(!catalogue)catalogue=await (await fetch('calls.json')).json();
   if(req!==request)return;
   rows=catalogue[id];if(!rows||!rows.length)throw Error();
  }catch(e){if(req===request)toast('录音目录暂时不可用');return;}
  sheet(birds[i][0]+' · 鸟鸣','点播放后才会连接下列录音网站，网站会收到你的网络地址。请戴耳机，避免惊扰野鸟。',
   '<div class="creek-calls">'+rows.map((a,k)=>'<article><b>'+esc(a.s)+' · '+(k+1)+'</b><p>'+esc(a.c)+' · '+esc(a.l)+'<br>'+esc(new URL(a.u).hostname)+'</p><div class="creek-pair">'+
   btn('creek:play,'+i+','+k,'播放','secondary')+btn('creek:credit,'+i+','+k,'复制出处','secondary')+'</div></article>').join('')+
   '<p role="status" id="call-state">'+(online?'':'请先在讨论页允许本次联网')+'</p>'+btn('creek:stop','停止播放','secondary')+'</div>');
 }
 let clockSource='';
 function clock(value){
  const photo=clockSource;clockSource='';
  if(!photo||page!=='edit'||!$('#read-photo-clock')||data.draft?.photo!==photo)return;
  const time=value.slice(0,16);
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time))return toast('未读取到原始拍摄时间，请手动填写。');
  if(time>beijing().slice(0,16))return toast('拍摄时间晚于现在，请核对相机时钟。');
  sheet('采用拍摄时间？',value.endsWith('?')?'照片没有时区信息。请确认相机使用北京时间。':'已按照片时区换算为北京时间。',
   '<h3>'+esc(time.replace('T',' '))+'</h3><button id="use-clock" class="primary top">填入观察时间</button>');
  $('#use-clock').onclick=()=>{
   if(page!=='edit'||data.draft?.photo!==photo)return closeSheet();
   $('#day').value=time.slice(0,10);$('#sighting-time').value=time.slice(11);
   closeSheet();saveForm();
  };
 }
 function photoTime(d){
  if(!d.photo||!native.hasPhotoTime||!native.hasPhotoTime(d.photo))return '';
  return '<button id="read-photo-clock" class="secondary top" data-act="creek:clock">读取原图拍摄时间</button><small>仅本次选图可用。点按后在本机读取日期和时区，不读取 GPS。</small>';
 }
 function act(arg){
  if(arg==='clock'&&page==='edit'&&data.draft?.photo&&saveForm()){
   clockSource=data.draft.photo;return native.readPhotoTime(clockSource);
  }
  const [key,i,k]=arg.split(',');
  if(key==='stamp'&&!SocialUI.own()){
   const today=beijing().slice(0,10);
   if(local().includes(today))return toast('今天已盖章，明天再来');
   if(patch({localStamps:local().concat(today).slice(-366)})){
    render(scrollY);toast('已保存到本机日历');
   }
  }
  if(key==='trip'){Atlas.enter();return Atlas.act('advisor');}
  if((key==='now'||key==='noDate')&&page==='edit'&&$('#day')){
   const now=beijing();
   $('#day').value=key==='now'?now.slice(0,10):'';
   $('#sighting-time').value=key==='now'?now.slice(11,16):'';
   scheduleSave();
  }
  if(key==='calls')return calls(i);
  if(key==='stop'){stop();if($('#call-state'))$('#call-state').textContent='已停止';}
  if((key==='credit'||key==='play')&&$('#call-state')){
   const id=species(i),a=catalogue[id][k];
   if(key==='credit'){native.copyText([birds[i][0],a.s,a.c,a.l,a.p].join(' · '));return toast('已复制录音出处');}
   if(!online)return toast('请先在讨论页允许本次联网');
   if(!native.playGuide)return toast('此设备暂不支持播放');
   stop();active=++serial;$('#call-state').textContent='正在连接录音来源…';
   native.playGuide(id,Number(k),active);
  }
 }
 return {photoTime,clock,today:()=>beijing().slice(0,10),footprint,stamps,mount,act,leaving:stop,audio,sound,stop};
})();
