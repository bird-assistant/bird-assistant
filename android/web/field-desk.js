'use strict';
// Optional server-backed enrichment. Never substitute a local catalogue index
// for a taxon id, or start a location request merely by opening a plan.
const FieldDesk=(()=>{
 const api=(op,args)=>SocialUI.call(op,args);
 const keyOK=id=>/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,79}$/.test(id);
 const birdName=r=>r.name||r.english||r.scientific;
 let tripState=null,choices=[],pollPost=null;
 function clear(){tripState=null;choices=[];pollPost=null;}
 const hint=t=>'<p role="status">'+esc(t)+'</p>';
 const guideLink=i=>SocialUI.own()?btn('desk:guide,'+i,'在线图鉴','secondary top','image'):'';
 function image(id,p){
  if(!p||!keyOK(id)||p.id&&!keyOK(p.id))return '';
  const url='api/api/v1/species/'+id+(p.id?'/photos/'+p.id:'/photo');
  return '<figure><img loading="lazy" src="'+url+'" alt="参考照片"><figcaption>'+
    esc([p.credit,p.license,p.provider].filter(Boolean).join(' · '))+'</figcaption></figure>';
 }
 async function guide(i){
  const r=birds[i];if(!r||!SocialUI.own())return;
  sheet(r[0],r[1],'<div id="online-guide">'+hint('正在查找同一学名的鸟种…')+'</div>');
  const node=$('#online-guide');
  try{
   const list=await api('speciesList',{q:r[1]});
   if(!node.isConnected)return;
   const exact=list.items.find(x=>x.scientific&&x.scientific.toLowerCase()===r[1].toLowerCase());
   if(!exact||!keyOK(exact.id))return node.innerHTML=hint('在线名录没有匹配的学名，保留本机资料。');
   const card=await api('speciesGuide',{id:exact.id});
   if(!node.isConnected)return;
   if(card.id!==exact.id)throw 409;
   const g=card.guide||{},photos=(g.photos||[]).map(p=>image(card.id,p)).filter(Boolean);
   const fields=Array.isArray(g.fields)?g.fields.filter(x=>x&&x.label&&x.value!=null):[];
   const marks=String(g.markUrl||'').startsWith('https://www.rspb.org.uk/')?'<small>RSPB</small>':'';
   const source=[g.source,g.inferred?'含推定值':'',list.source].filter(Boolean).join(' · ');
   node.innerHTML=(g.mark?'<div class="desk-mark"><b>识别要点</b>'+hint(g.mark)+marks+'</div>':'')+
    (photos.length?'<div class="guide-roll">'+photos.join('')+'</div>':hint('暂无联网参考照片'))+
    (fields.length?'<div class="box">'+fields.map(x=>'<div class="between"><span>'+esc(x.label)+'</span><b>'+esc(x.value)+'</b></div>').join('')+'</div>':'')+
    (source?'<small>'+esc(source)+'</small>':'');
   for(const img of node.querySelectorAll('img'))img.onerror=()=>{img.alt='照片加载失败';};
  }catch(e){if(node.isConnected)node.innerHTML=hint(SocialUI.errorText(e))+btn('desk:guide,'+i,'重试','secondary');}
 }
 function poll(post){
  const p=post.poll;
  if(!p||!post.identificationHelp||!Array.isArray(p.candidates))return '';
  return '<section class="bird-ballot"><div class="between"><b>'+(p.result?'楼主已采纳 · '+esc(p.result.name):'请帮忙认鸟')+'</b><small>'+Number(p.total)+' 票</small></div>'+
   p.candidates.map((r,j)=>{
    const chosen=p.mine===r.id,pct=Math.round(100*r.votes/Math.max(1,p.total));
    const label=esc(r.name)+(chosen?' · 我投的':'');
    return '<div class="vote-pair"><button data-act="desk:candidate,'+j+'" aria-pressed="'+chosen+'" '+(p.result?'disabled':'')+'><i style="width:'+pct+'%"></i><b>'+label+'</b><span>'+r.votes+' 票</span></button>'+
     (!p.result&&p.owner?btn('desk:resolve,'+j,'采纳',''):'')+'</div>';
   }).join('')+(!p.result?'<div class="between">'+btn('desk:species','提名鸟种','','search')+(p.mine?btn('desk:retract','撤回我的票',''):'')+'</div>':'')+'</section>';
 }
 function nominate(){
  if(!SocialUI.own())return SocialUI.act('account');
  sheet('提名鸟种','使用中英文名或学名搜索在线名录。','<form id="ballot-form" class="room-search"><input aria-label="鸟种名称" maxlength="100" placeholder="搜索鸟种" type="search"><button>搜索</button></form><div id="ballot-results"></div>');
  const form=$('#ballot-form'),out=$('#ballot-results');
  let seq=0;
  form.oninput=()=>{seq++;out.innerHTML='';};
  form.onsubmit=async e=>{
   e.preventDefault();const q=form.querySelector('input').value.trim();if(!q)return;
   const ticket=++seq;out.innerHTML=hint('正在查询…');
   try{
    const list=await api('speciesList',{q});
    if(!out.isConnected||ticket!==seq)return;
    choices=list.items.filter(x=>keyOK(x.id));
    out.innerHTML=choices.map((x,i)=>row('desk:nominate,'+i,birdName(x),x.scientific,'search')).join('')||hint('未找到鸟种');
   }catch(n){if(ticket===seq)out.innerHTML=hint(SocialUI.errorText(n));}
  };
 }
 function confirm(k,i){
  if(!SocialUI.own())return SocialUI.act('account');
  const post=network[netPage],p=post.poll;
  if(!p||p.result)return;
  const r=k==='nominate'?choices[i]:p.candidates[i],undo=k==='retract'||k==='candidate'&&r.id===p.mine;
  const action=undo?'retract':k==='resolve'?'resolve':'vote';
  const title=undo?'撤回我的票':(k==='resolve'?'采纳':'投给')+'「'+birdName(r)+'」';
  pollPost={post,body:{id:post.id,action,species:undo?'':r.id}};
  sheet(title+'？',k==='resolve'?'采纳后结束投票，不能再更改。':undo?'可以再次投票。':'每人一票，再次投票会替换上次选择。',btn('desk:submit',title));
 }
 async function vote(){
  const state=pollPost,node=$('.bird-ballot'),dlg=overlay.firstChild;
  if(!state||!node||network[netPage]!==state.post)return;
  const result=await api('birdChoice',state.body);
  if(!node.isConnected||network[netPage]!==state.post)return;
  state.post.poll=result;node.outerHTML=poll(state.post);
  if(dlg===overlay.firstChild)closeSheet();
  toast(result.result?'已采纳鉴定结果':'投票已更新');
 }
 function options(list,suffix,selected){
  return list.map(i=>'<option value="'+i+'"'+(selected===i?' selected':'')+'>'+i+suffix+'</option>').join('');
 }
 function trip(){
  const plan=planForm(),near=nearbyEvidence();
  const pos=plan.point&&Atlas.gcj(plan.point).map(x=>Math.round(x*10)/10);
  const stamp=new Date(Date.now()+8*3600000);
  const today=stamp.toISOString().slice(0,10),late=stamp.getUTCHours();
  const hour=plan.date===today?Math.min(23,late+1):7;
  tripState={pos,plan};
  const block=near.slice(0,5).map(x=>'<div class="between"><b>'+esc(x.name)+'</b><small>'+esc(x.date||'日期未记')+' · '+x.count+' 次</small></div>').join('');
  const intro=block?'<div class="desk-mark"><small>本机记录 · '+evidenceLabel(near)+'</small>'+block+'</div>':'';
  const conditions='<div class="desk-grid"><label>出发时间<input type="time" id="ask-time" value="'+(plan.time||String(hour).padStart(2,'0')+':00')+'"></label>'+
    '<label>时长<select id="ask-duration">'+options([2,1,3,4],' 小时',plan.hours)+'</select></label>'+
    '<label>范围<select id="ask-radius">'+options([10,30,50,80],' 公里',plan.radius)+'</select></label></div>';
  const question='<label for="ask-trip">想问什么</label><textarea id="ask-trip" rows="2" maxlength="240">请结合近期鸟讯和天气，建议一条适合步行的观鸟路线。</textarea>';
  const why=!pos?row('trip:consult','选择地点，打开出行顾问','从收藏地点选择或在地图上选点','pin'):!SocialUI.own()?hint('保存清单后，在「我的」连接鸟友号即可在线咨询。'):!plan.date?hint('请先填写出发日期。'):'';
  sheet('出行建议',[plan.where,plan.date,plan.goal].filter(Boolean).join(' · '),intro+(pos?btn('desk:advisor','打开出行顾问','secondary top','calendar'):'')+(why||
   conditions+question+'<p>按北京时间规划未来七天。仅发送约略中心 '+pos.join('，')+'、日期时段、范围、目标鸟种和提问。具体地名和本机记录不发送。</p>'+
   '<div id="ask-result" aria-live="polite"></div>'+btn('desk:ask','确认联网咨询','primary top','plane')));
 }
 function forecast(w){
  return '<b>'+esc(w.area)+'</b>'+(w.available&&w.hours&&w.hours.length?
   '<div class="desk-hours scroller">'+w.hours.map(h=>'<div><small>'+esc(h.hour)+'</small><strong>'+esc(h.temp)+'°C</strong><small>风 '+esc(h.wind)+' m/s</small><small>'+(h.rain==null?'降水未知':esc(h.rain)+' mm')+'</small></div>').join('')+'</div>':hint('暂无天气数据'));
 }
 async function ask(){
  const s=tripState,node=$('#ask-result'),button=$('[data-act="desk:ask"]');
  if(!s||!node||!s.pos||!SocialUI.own()||s.pending)return;
  const time=$('#ask-time').value,question=$('#ask-trip').value.trim();
  if(!time||!question)return toast('请选择时间并填写问题');
  const [startHour,startMinute]=time.split(':').map(Number);
  // A free-text goal such as 鸳鸯 is not a server taxonomy identifier.
  const goal=(s.plan.goal||'').trim(),prompt=goal?'观察目标：'+goal+'。'+question:question;
  if(Array.from(prompt).length>240)return toast('观察目标和问题合计最多 240 字，请缩短问题');
  const owner=SocialUI.memberId();
  const args={latitude:s.pos[0],longitude:s.pos[1],date:s.plan.date,startHour,startMinute,
   hours:+$('#ask-duration').value,radius:+$('#ask-radius').value,species:'',question:prompt};
  const config=[time,args.hours,args.radius].join(',');
  if(s.turn&&s.config===config)args.parentTurn=s.turn;
  const signature=JSON.stringify(args);
  if(s.previous!==signature){s.previous=signature;s.key=SocialUI.ref();}
  s.pending=true;node.setAttribute('aria-busy','true');const controls=overlay.querySelectorAll('input,textarea,select,[data-act="desk:ask"]');
  controls.forEach(c=>c.disabled=true);
  node.innerHTML=hint('正在查询近期鸟讯和天气，可关闭后继续编辑。');
  try{
   const r=await api('tripPlan',{...args,requestId:s.key});
   if(!node.isConnected||s!==tripState||owner!==SocialUI.memberId())return;
   s.turn=r.turn;s.config=config;
   node.innerHTML='<div class="desk-mark"><small>'+esc(r.engine==='public-records'?'公开鸟讯检索':r.model||'出行建议')+'</small><p class="wrap">'+esc(r.answer)+'</p></div>'+
    (r.weatherCards||[]).map(forecast).join('')+
    (r.visits||[]).map(v=>'<b>'+esc(v.name)+'</b>'+hint(v.why)).join('')+
    (r.referenceMap||[]).map(x=>'<p>'+esc(x.name)+' · '+esc(x.km)+' 公里<small>'+esc(x.precisionLabel)+'</small></p>').join('')+
    ((r.sources||[]).length?'<details><summary>参考来源</summary>'+r.sources.map(x=>hint(x.label)).join('')+'</details>':'');
   // Clearing a disabled textarea can leave the WebView editor unable to
   // accept another composition, even after the disabled flag is removed.
   const followUp=$('#ask-trip');
   followUp.disabled=false;
   followUp.value='';
   followUp.placeholder='继续追问，或调整条件后重新咨询';
   button.querySelector('span').textContent='继续咨询';
   node.scrollIntoView({block:'start'});
  }catch(e){if(node.isConnected)node.innerHTML=hint(e===422?'请检查出发日期和时间，选择未来七天内的时段。':SocialUI.errorText(e));}
  finally{s.pending=false;node.removeAttribute('aria-busy');controls.forEach(c=>c.disabled=false);}
 }
 function act(arg){
  const [k,i]=arg.split(',');
  if(k==='guide')return guide(+i);
  if(k==='trip')return trip();
  if(k==='advisor'){const p=planForm();closeSheet();return Advisor.open(p);}
  if(k==='pick'){closeSheet();return Atlas.act('pickPlan');}
  if(k==='ask')return ask();
  if(k==='species')return nominate();
  if(k==='submit')return SocialUI.once('id-vote',vote);
  return confirm(k,+i);
 }
 return {poll,act,guideLink,clear};
})();
