'use strict';
// The fixed title and composer remain outside the scrolling evidence stream.
// A new condition set starts a new conversation. Repeating a failed request
// reuses its request ID so a dropped callback cannot incur two server calls.
const Advisor=(()=>{
 const prompts=['规划一条适合步行的路线','哪一站最有机会看到目标鸟？','天气变化时怎么调整？','沿途有哪些容易混淆的鸟种？','只走平缓的短路线，尽量少折返。'];
 const follow=['缩短一半时间，该保留哪些站点？','到站后先看哪里，怎样从远处观察？','如果遇到降雨或大风，哪些站点可以省略？','哪些判断缺少近期鸟讯支持？'];
 const suggestions=s=>s.turns.length?follow:prompts;
 const me=()=>SocialUI.memberId();
 const sessions=()=>me()?(data.fieldTrips||[]).filter(r=>r.owner===me()):[];
 const excerpt=v=>Array.from(v||'').slice(0,80).join('');
 const description=s=>[s.date,s.time,s.hours+' 小时',s.radius+' km'].join(' · ');
 const picture=t=>FieldKit.departureScene(+t.slice(0,2));
 const list=v=>Array.isArray(v)?v:[];
 const note=FieldPages.status;
 function open(opts){
  const base=FieldForm.defaults(),f=FieldPages.push('出行顾问','trip-reader',circle('ad:history','list','本机咨询记录'));
  const s=f.s={...base,hours:2,where:opts.where||'当前地图中心',point:opts.point,goal:opts.goal||'',birds:opts.birds||[],turns:[],id:'',ticket:0,cond:true};
  if(opts.date&&FieldKit.finderDate(opts.date))s.date=opts.date;
  if(opts.time)s.time=opts.time;
  if(opts.hours)s.hours=opts.hours;
  if(opts.radius)s.radius=opts.radius;
  if(!s.birds.length)s.birds=s.goal.split(/[、,，\s和]+/).map(v=>BirdIndex.find(v)).filter(Boolean).slice(0,5);
  s.goal=excerpt(s.goal||s.birds.map(b=>b.name).join('、'));
  f.body.innerHTML='<div class="ad-hero"></div><div class="ad-form ft-form"></div><div class="ad-stream"></div><div class="ad-state" role="status" aria-live="polite"></div>';
  f.body.insertAdjacentHTML('afterend',`<div class="ad-compose"><div class="ad-prompts"></div><div class="ad-input"><textarea rows="1" maxlength="240" aria-label="向出行顾问提问" placeholder="想问什么？"></textarea>${circle('ad:ask','plane','发送问题')}</div></div>`);
  f.get=sel=>f.el.querySelector(sel);
  f.input=f.get('.ad-input textarea');
  f.input.oninput=()=>{f.input.style.height='auto';f.input.style.height=Math.min(f.input.scrollHeight+2,100)+'px';};
  f.input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&(e.ctrlKey||e.metaKey)){e.preventDefault();ask(f);}};
  f.nearTicket=f.addressTicket=0;
  f.leave=()=>{s.ticket++;f.nearTicket++;f.addressTicket++;};
  f.resume=()=>{if(s.owner&&s.owner!==me())FieldPages.pop(true);};
  f.back=()=>{if(s.cond&&s.turns.length){toggle(f);return true;}return false;};
  header(f);form(f);paint(f);
 }
 function header(f){
  const s=f.s;
  f.get('.ad-hero').innerHTML=`<button class="${s.cond?'':'compact'}" data-act="ad:toggle" aria-expanded="${s.cond}" style="background-image:linear-gradient(90deg,#08241fd9,#06271b44),url('trip-${picture(s.time)}.jpg')">
   <span><b>${esc(s.where)}</b><small>${esc(description(s))}</small>${s.goal?'<small>'+esc(s.goal)+'</small>':''}</span>${icon('list',20)}</button>`;
  f.get('.ad-form').hidden=!s.cond;
 }
 function form(f){
  f.nearTicket++;
  const s=f.s,pl=data.places||[];
  const locations=pl.map((k,i)=>[i,k.name]);
  if(page==='map'){
   locations.unshift(['map','当前地图中心']);
   if(Atlas.origin().here)locations.unshift(['gps','我的位置']);
  }
  f.get('.ad-form').innerHTML=`<fieldset><div class="ft-two">
   <label>出发点<select id="ad-start">${FieldForm.options([['current',s.where],...locations],'current')}</select></label>
   <label>检索半径<select id="ad-radius">${FieldForm.options(FieldForm.ranges,s.radius)}</select></label></div>
   ${FieldForm.timeFields(s)}
   <div class="ft-two"><label>停留时长<select id="ad-hours">${FieldForm.options([1,2,3,4].map(x=>[x,x+' 小时']),s.hours)}</select></label>
   <label>目标鸟种<button data-act="ad:pick" class="ad-pick">${esc(s.birds.length?'已选 '+s.birds.length+' 种':'选择鸟种')} ${icon('plus',15)}</button></label></div>
   <label>观察目标<input id="ad-goal" type="text" maxlength="100" placeholder="不限鸟种，也可描述偏好" value="${esc(s.goal)}"></label>
   <div class="ad-actions">${btn('ad:address','查找出发点','','search')+btn('ad:nearby','附近鸟讯','','pin')}</div>
   <div class="ad-near"></div>
   <p class="ad-disclose">查附近鸟讯或发送时仅提供约略位置（经纬度各保留一位小数）、行程条件、目标和问题。${s.turns.length?'更改条件会开启新咨询。':''}</p>
   <div class="pairs">${btn('ad:save','转到出行清单','secondary','list')+btn('ad:toggle','收起条件','secondary','check')}</div></fieldset>`;
  f.get('.ad-form').onchange=e=>{
   const k=e.target,v=k.value;
   if(k.id==='ad-start'&&v!=='current'){
    const pl=v==='map'?{p:Atlas.origin().p,name:'当前地图中心'}:v==='gps'?{p:Atlas.origin().here,name:'我的位置'}:data.places[+v];
    if(pl){s.where=pl.name;s.point=pl.p;k.options[0].textContent=pl.name;k.value='current';}
   }
   if(k.id==='ad-goal'&&s.goal!==v){s.birds=[];f.get('.ad-pick').textContent='选择鸟种';}
   if(['ad-goal','ad-start','ad-radius'].includes(k.id)){f.nearTicket++;f.get('.ad-near').innerHTML='';}
   sync(f);header(f);
  };
 }
 function sync(f){
  const s=f.s;
  s.date=f.get('#ft-date').value;s.time=f.get('#ft-time').value;
  s.hours=+f.get('#ad-hours').value;s.radius=+f.get('#ad-radius').value;s.goal=f.get('#ad-goal').value.trim();
 }
 function toggle(f){
  if(f.s.busy)return;
  sync(f);f.s.cond=!f.s.cond;header(f);f.body.scrollTop=0;
  if(f.s.cond)FieldPages.motion(f.get('.ad-form'),-1);
 }
 function routePoint(v){
  const point=v.point||v.displayLocation;
  return Array.isArray(point)&&point.length===2&&Number.isFinite(point[0])&&Math.abs(point[0])<=85&&Number.isFinite(point[1])&&Math.abs(point[1])<=180?Atlas.inverse(point):FieldPages.coord(point);
 }
 function forecast(w){
  const hours=list(w.hours);
  return `<div class="ad-forecast"><b>${esc(w.area||w.source||'天气预报')}</b>
    ${!w.available||!hours.length?note('该时段暂无天气预报'):`<div class="desk-hours scroller">${hours.map(h=>`<div><small>${esc(h.hour||h.time)}</small><strong>${esc(h.temperature||h.temp+' °C')}</strong><small>风 ${esc(h.wind)}${typeof h.wind==='number'?' m/s':''}</small>${h.rain!=null?'<small>'+esc(h.rain)+(typeof h.rain==='number'?' mm':'')+'</small>':''}</div>`).join('')}</div>`}
    <small>${esc(w.caption||w.updated||'')}</small></div>`;
 }
 // As in travel/trip, this is a separate public search. It must not start a
 // model turn or mutate the birds being compared on the underlying map.
 async function nearby(f){
  const s=f.s,slot=f.get('.ad-near');
  sync(f);
  if(!s.point)return toast('请先选择出发点');
  if(!s.birds.length)return act('pick');
  if(!online||!native.fieldRead)return toast('请先开启地图联网');
  const ticket=++f.nearTicket,birds=s.birds.slice(),radius=s.radius;
  const origin=FieldForm.point(s.point,1);
  slot.innerHTML=note('正在查询附近鸟讯…');
  const groups=await Promise.all(birds.map(async b=>{
   try{
    if(!BirdIndex.remote(b.id))return {b,error:'仅有本机资料'};
    const r=await Atlas.read('occurrences',{...origin,id:b.id});
    return {b,rows:FieldKit.nearbyEvidence(list(r.items),radius),limited:r.placeCount>r.items.length};
   }catch{return {b,error:'读取失败，点上方按钮重试'};}
  }));
  if(ticket!==f.nearTicket||!slot.isConnected)return;
  f.nearPoints=[];
  slot.innerHTML=groups.map(({b,rows,error,limited})=>`<details class="ad-near-group" ${groups.length===1?'open':''}><summary>${esc(b.name)} · ${error||rows.length+' 处'}</summary>
   ${error?'':rows.map(area=>{const p=routePoint(area);return p?row('ad:nearPoint,'+(f.nearPoints.push({p,b,name:area.placeName})-1),
    area.placeName,[area.distance,area.latest,area.records+' 条'].join(' · '),'pin'):'';}).join('')||note('范围内暂未查到公开记录')}
   ${limited?note('仅核对最近的 50 个公开地点'):''}</details>`).join('')+
   btn('ad:compare','在找鸟中比较','secondary top','compare');
 }
 function searchOrigin(f){
  sync(f);
  sheet('查找出发点','仅将输入的地名发送至腾讯地图服务，可加上城市名。',
   '<label class="ad-search">地名<input id="ad-place" maxlength="56" placeholder="例如 北京奥林匹克森林公园"></label>'+
   btn('ad:lookup','搜索地点','primary top','search')+'<div id="ad-hits" role="status"></div>');
  const input=$('#ad-place');
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)lookup(f);};
  input.oninput=()=>{f.addressTicket++;$('#ad-hits').textContent='';};
 }
 async function lookup(f){
  const input=$('#ad-place'),node=$('#ad-hits'),name=input.value.trim(),ticket=++f.addressTicket;
  if(name.length<2)return toast('请填写完整地名');
  if(!online||!native.mapRequest)return toast('请先开启地图联网');
  input.blur();node.innerHTML=note('正在查询…');
  try{
   const r=await Atlas.read('place',{name});
   if(ticket!==f.addressTicket||!node.isConnected)return;
   const items=r.available?(list(r.items).length?r.items:[r]):[];
   f.hits=items.map(v=>({p:FieldPages.coord(v),name:v.title||name,area:v.areaLabel||v.address})).filter(v=>v.p).slice(0,5);
   node.innerHTML=f.hits.map((v,j)=>row('ad:origin,'+j,v.name,v.area||'腾讯地图','pin')).join('')||note('没有找到地点，试试补上城市名。');
  }catch{if(node.isConnected&&ticket===f.addressTicket)node.innerHTML=note('地点暂不可用，请稍后再试');}
 }
 function nav(f,site){
  if(!site||!site.p)return;
  f.externalPoint=site;
  sheet('用其他地图打开？',site.name+' · 此处为参考位置。所选应用将收到名称和 WGS84 坐标，请核对入口和通行条件。',
   btn('ad:external','选择地图应用','primary','navigate')+btn('close','取消','secondary top'));
 }
 function stopBird(f,b){
  const actions=btn('ad:guide,'+(f.guides.push(b)-1),'图鉴','','leaf')+
   (b.record?btn('ad:record,'+(f.records.push(b.record)-1),'鸟讯','','pin'):'');
  return `<div class="ad-stop-bird"><span><b>${esc(b.name)}</b><small>${esc([b.latest,b.count?b.count+' 条':''].filter(Boolean).join(' · '))}</small></span>${actions}</div>`;
 }
 function stopInfo(f,k){
  const label=[k.relation,k.count?k.count+' 条记录':'',k.seasonal?'同期 '+k.seasonal+' 条':'',k.latest?'最近 '+k.latest:''].filter(Boolean);
  const birds=list(k.birds);
  const park=k.park,p=park&&routePoint(park);
  return (label.length?'<small>'+esc(label.join(' · '))+'</small>':'')+
   (birds.length?`<details><summary>曾记录的鸟种 · ${birds.length}</summary>${birds.map(b=>stopBird(f,b)).join('')}</details>`:'')+
   (p?row('ad:map,'+(f.sites.push({p,name:park.name})-1),park.name,'附近公园 · 参考点','pin'):'');
 }
 function targets(f,r){
  const items=list(r.targetCoverage);
  return items.length?'<details class="ad-targets"><summary>目标鸟种 · '+items.filter(k=>k.hasRecords).length+' / '+items.length+' 种有公开记录</summary>'+
   items.map(k=>row('ad:guide,'+(f.guides.push(k)-1),k.name,k.hasRecords?'检索范围内有记录':'范围内暂无记录','leaf')).join('')+'</details>':'';
 }
 async function showRecord(f,id){
  if(!id)return;
  if(/^post_[a-f0-9]{32}$/.test(id))return FieldPages.presentPost(id);
  if(f.fetching)return;
  f.fetching=true;
  try{
   const r=await Atlas.read('sighting',{id});
   if(FieldPages.current()!==f)return;
   if(!r||r.id!==id||r.visibility!=='public'||r.status!=='approved'||r.channel!=='map')throw Error();
   const v=Atlas.asRow(r);
   if(!v)throw Error();
   FieldPages.record(v,Atlas.photo(v),true,true);
  }catch{if(FieldPages.current()===f)toast('这条鸟讯已不可用');}
  finally{f.fetching=false;}
 }
 function answer(f,t,index){
  const raw=t.answer;
  const r=FieldKit.presentTrip({...raw,answer:String(raw.answer||'')},t.origin||null);
  const brief=r.brief,heading=FieldKit.adviceHeading(brief&&brief.headline);
  const sections=FieldKit.adviceSections(brief);
  const body=sections.length?sections.map(a=>`<h4>${esc(a.title)}</h4><ul>${list(a.lines).map(x=>'<li>'+esc(x)+'</li>').join('')}</ul>`).join(''):
   FieldKit.adviceParagraphs(String(r.answer||'')).map(k=>'<p>'+esc(k)+'</p>').join('');
  // A1/P1 are explicit server references, never array positions.
  const points=list(r.referenceMap),sites=points.map(p=>({...p}));
  for(const stop of list(r.stops).concat(list(r.parks))){
   const match=stop.id&&sites.find(k=>k.id===stop.id);
   if(match)Object.assign(match,stop);else sites.push(stop);
  }
  const stages=list(r.stages),sources=list(r.sources);
  return `<article class="ad-turn"><div class="ad-question">${esc(t.question)}</div>
   <small>${esc(r.engine==='public-records'?'公开鸟讯检索':r.model||'在线顾问')} · ${esc(t.condition)}</small>
   ${r.reasonLabel?note(r.reasonLabel):''}${r.legacyWarning?note(r.legacyWarning):''}
   <h3>${esc(heading.title)}</h3>${heading.lead?'<p>'+esc(heading.lead)+'</p>':''}${body}
   ${stages.length?`<div class="ad-stages">${stages.map(k=>`<div><time>${esc(k.time)}</time><span>${esc(k.action)}</span></div>`).join('')}</div>`:''}
   ${targets(f,r)}
   ${sites.map(k=>{
    const p=routePoint(k),visit=list(r.visits).find(v=>v.destination===k.id)||{};
    const info=[visit.why,visit.timing,list(visit.habitats).join('、'),list(visit.watchFor).join('、'),visit.uncertainty].filter(Boolean);
    return `<div class="ad-stop"><b>${esc(k.name)}</b><small>${esc([k.km!=null?k.km+' km':'',k.precisionLabel].filter(Boolean).join(' · '))}</small>
     ${info.map(v=>'<p>'+esc(v)+'</p>').join('')}
     ${stopInfo(f,k)}
     ${p?'<div class="ad-actions">'+btn('ad:map,'+(f.sites.push({p,name:k.name})-1),'羽迹地图','','pin')+
      (native.openPoint?btn('ad:nav,'+(f.sites.length-1),'其他地图','','navigate'):'')+'</div>':''}</div>`;
   }).join('')}
   ${list(r.weatherCards).map(forecast).join('')}
   ${list(r.communityCards).map(k=>row('ad:record,'+(f.records.push(k.record)-1),k.title||'社区经验',k.excerpt||k.observed||'','chat')).join('')}
   ${list(r.guideCards).map(k=>row('ad:guide,'+(f.guides.push(k)-1),k.name,'打开鸟种资料','leaf')).join('')}
   ${sources.length?`<details><summary>依据与来源 · ${sources.length}</summary>${sources.map(k=>'<div>'+esc(k.label)+FieldPages.link(f,k.url)+'</div>').join('')}</details>`:''}
   ${sections.length&&r.answer?'<details><summary>展开完整回答</summary><p class="wrap">'+esc(r.answer)+'</p></details>':''}
   ${r.stageLabel?'<small>'+esc(r.stageLabel)+'</small>':''}
   ${btn('ad:keep,'+index,'将这次建议带入清单','secondary ad-keep','list')}
   </article>`;
 }
 function paint(f){
  const s=f.s;
  f.links=[];f.sites=[];f.guides=[];f.records=[];
  f.get('.ad-stream').innerHTML=s.turns.map((t,i)=>answer(f,t,i)).join('');
  f.get('.ad-prompts').innerHTML=suggestions(s).map((q,i)=>btn('ad:prompt,'+i,q,'')).join('');
  f.get('.ad-state').innerHTML=SocialUI.own()?'':note('登录后可咨询。未登录时也能制定本机出行清单。')+btn('ad:signin','登录羽迹','secondary');
  f.input.placeholder=s.turns.length?'继续追问这条路线…':'输入问题或点选上方示例';
  busy(f,false);
 }
 function busy(f,on){
  const s=f.s;s.busy=on;
  f.get('fieldset').disabled=on;f.input.disabled=on;
  const send=f.get('.ad-input button');
  send.dataset.act=on?'ad:stop':'ad:ask';send.innerHTML=icon(on?'cross':'plane',22);
  send.setAttribute('aria-label',on?'停止等待':'发送问题');
  f.get('.ad-prompts').hidden=on;
  if(on)f.get('.ad-state').innerHTML='<div class="ad-question">'+esc(f.input.value)+'</div>'+
   '<div class="ad-wait">'+icon('leaf')+'<div>正在查询鸟讯和天气<small>可点右下角停止等待，问题会保留。</small></div></div>';
  if(on)waitingTime(f.get('.ad-wait small'));
 }
 function save(f){
  const s=f.s;if(!me()||s.owner!==me())return;
  const item={owner:s.owner,id:s.id,where:s.where,goal:s.goal,birds:s.birds.map(b=>({id:b.id,name:b.name})),hours:s.hours,time:s.time,date:s.date,radius:s.radius,
   // The exact origin is needed only to restore a live turn to the local form.
   point:FieldForm.point(s.point,1),turns:s.turns.slice(-6).map(({conditions,...rest})=>rest),signature:s.signature};
  const keep=[item,...(data.fieldTrips||[]).filter(r=>r.id!==s.id)].slice(0,20);
  // Bound this optional device history independently of journal and media data.
  let size=0;
  const retained=keep.filter(r=>(size+=JSON.stringify(r).length)<340000);
  if(retained.length)patch({fieldTrips:retained});
 }
 async function ask(f){
  const s=f.s;if(s.busy)return;
  if(!SocialUI.own())return SocialUI.act('account');
  sync(f);
  if(!FieldForm.timeValue(f.body)){s.cond=true;header(f);f.body.scrollTop=0;return;}
  const question=f.input.value.trim();
  if(!question)return f.input.focus();
  if(!s.point)return toast('请先在地图选择出发点');
  if(Date.parse(s.date+'T'+s.time+':00+08:00')<Date.now()-60000)return toast('请选择尚未出发的时段');
  const ids=s.birds.map(b=>b.id).filter(BirdIndex.remote);
  // The trip endpoint accepts stable IDs only. Free text belongs in the
  // question, never in species (which would fail the taxonomy lookup).
  const free=s.goal&&(!ids.length||ids.length!==s.birds.length||s.goal!==s.birds.map(b=>b.name).join('、'));
  const prompt=free?'观察目标：'+s.goal+'。'+question:question;
  if(Array.from(prompt).length>240)return toast('观察目标与问题合计过长，请缩短 '+(Array.from(prompt).length-240)+' 字');
  const spec={...FieldForm.point(s.point,1),...FieldForm.dateTime(s),radius:s.radius,hours:s.hours,
   species:ids.length===1?ids[0]:'',speciesIds:ids};
  const signature=JSON.stringify([spec,s.goal]);
  if(s.owner!==me()||s.signature!==signature){
   s.owner=me();s.turns=[];s.id=SocialUI.ref();s.signature=signature;paint(f);
  }
  const prior=s.turns[s.turns.length-1];
  const parent=prior&&(!prior.saved||Date.now()-prior.saved<3600000)?prior.answer.turn:'';
  const retry=JSON.stringify([signature,question,parent,s.owner]);
  if(s.retry!==retry){s.requestId=SocialUI.ref();s.retry=retry;}
  const ticket=++s.ticket;
  const args={...spec,question:prompt,requestId:s.requestId};
  if(parent)args.parentTurn=parent;
  f.input.blur();s.cond=false;header(f);busy(f,true);f.body.scrollTop=f.body.scrollHeight;
  try{
   const r=await SocialUI.call('tripPlan',args);
   if(ticket!==s.ticket||!f.el.isConnected||me()!==s.owner)return;
   if(!r||!r.turn||!r.answer&&!r.brief)throw Error();
   if(r.start&&r.start.slice(11,16)!==s.time)throw 422;
   s.applied={where:s.where,goal:s.goal,point:s.point.slice(),date:s.date,time:s.time,radius:s.radius,hours:s.hours};
   s.turns.push({question,answer:r,conditions:s.applied,origin:FieldForm.point(s.point,1),saved:Date.now(),condition:description(s)});s.turns=s.turns.slice(-6);
   s.retry='';f.input.value='';f.input.oninput();save(f);paint(f);
   const last=f.get('.ad-turn:last-child');
   if(last){f.body.scrollTop+=last.getBoundingClientRect().top-f.body.getBoundingClientRect().top-8;FieldPages.motion(last,1);}
  }catch(e){
   if(ticket!==s.ticket||!f.el.isConnected)return;
   busy(f,false);
   f.get('.ad-state').innerHTML=note(e===410?'这段在线咨询已过期，可以按原条件重新提问。':e===429?'本小时咨询次数已用完，请稍后重试。':e===503?'出行服务暂不可用，问题已保留。':SocialUI.errorText(e))+
    btn(e===410?'ad:new':'ad:ask',e===410?'重新咨询':'重试','secondary');
   f.body.scrollTop=f.body.scrollHeight;
  }
 }
 function history(){
  const items=sessions();
  sheet('本机咨询记录',items.length?'选择记录继续阅读，最多保留最近 20 次咨询。':'这个账号还没有本机咨询记录。',
    items.map((r,i)=>`<div class="ad-history">${row('ad:load,'+i,r.where,description(r),'calendar')+circle('ad:delete,'+i,'bin','删除本机咨询记录')}</div>`).join(''));
 }
 function act(arg){
  const f=FieldPages.current(),s=f&&f.s;if(!s)return;
  const [cmd,v]=arg.split(','),i=+v;
  if(s.busy&&cmd!=='stop')return;
  switch(cmd){
   case 'address':return searchOrigin(f);
   case 'lookup':return lookup(f);
   case 'origin':{
    const hit=f.hits[i];if(!hit)return;
    closeSheet();s.where=hit.name;s.point=hit.p;form(f);header(f);f.body.scrollTop=0;return;
   }
   case 'nearby':return nearby(f);
   case 'compare':{
    sync(f);
    FieldPages.pop(true);if(page!=='map')Atlas.enter('',s.point);
    return BirdFinder.compareFrom(s);
   }
   case 'nearPoint':{
    const hit=f.nearPoints[i];if(!hit)return;
    FieldPages.pop(true);return Atlas.browse(hit.p,hit.b);
   }
   case 'record':return showRecord(f,f.records[i]);
   case 'nav':return nav(f,f.sites[i]);
   case 'external':{
    const a=f.externalPoint;if(!a||!native.openPoint)return;
    closeSheet();native.openPoint(a.p[0],a.p[1],a.name||'公开区域');f.externalPoint=null;return;
   }
   case 'history':return history();
   case 'delete':{
    const item=sessions()[i];if(!item)return;
    return sheet('移除本机记录？','仅从这部手机的咨询历史中移除。',btn('ad:remove,'+item.id,'移除','danger'));
   }
   case 'remove':patch({fieldTrips:(data.fieldTrips||[]).filter(t=>t.owner!==me()||t.id!==v)});return history();
   case 'load':{
    const r=sessions()[i];if(!r)return;
    closeSheet();Object.assign(s,r,{point:FieldPages.coord(r.point),cond:false,turns:r.turns.slice()});
    s.applied={...Itinerary.options(r),where:r.where,goal:r.goal,point:s.point,date:r.date};
    f.input.value='';f.input.oninput();header(f);form(f);paint(f);f.body.scrollTop=0;return;
   }
   case 'pick':sync(f);return FieldForm.pick(s.birds,items=>{
    s.birds=items;s.goal=excerpt(items.map(b=>b.name).join('、'));header(f);form(f);
   });
   case 'prompt':{
    const text=suggestions(s)[i],previous=f.input.value.trim();
    if(!text||s.busy)return;
    const next=previous.endsWith(text)?previous:[previous,text].filter(Boolean).join(' ');
    if(next.length>f.input.maxLength)return toast('请先缩短问题，已有文字已保留。');
    f.input.value=next;f.input.oninput();return f.input.focus();
   }
   case 'toggle':return toggle(f);
   case 'ask':return ask(f);
   case 'new':s.signature='';return ask(f);
   case 'stop':s.ticket++;busy(f,false);f.get('.ad-state').innerHTML=note('已停止等待。问题仍保留，服务端可能已处理。');return;
   case 'signin':return SocialUI.act('account');
   case 'map':{
    const site=f.sites[i];FieldPages.pop(true);return Atlas.browse(site.p,null);
   }
   case 'guide':return FieldPages.bird(BirdIndex.find(f.guides[i].id)||f.guides[i]);
   case 'keep':case 'save':{
    sync(f);
    if(cmd==='save'&&!FieldForm.timeValue(f.body)){s.cond=true;header(f);f.body.scrollTop=0;return;}
    const turn=cmd==='keep'&&s.turns[i];
    if(cmd==='keep'&&(!turn||s.owner!==me()))return;
    // Conditions can be edited while an older answer is still on screen.
    // A route belongs to the conditions under which it was requested.
    const o=turn?turn.conditions||s.applied:s;
    if(!o)return toast('请按当前条件重新咨询后再带入清单');
    const route=turn?Itinerary.project(FieldKit.presentTrip(turn.answer,turn.origin)):null;
    FieldPages.pop(true);
    Atlas.mapPlan({...Itinerary.options({...o,route}),p:o.point,place:o.where,name:o.goal,date:o.date});
    return toast(turn?'已带入行程，请核对后保存清单':'已带入出行条件，请核对后保存');
   }
  }
 }
 return {open,act,forecast};
})();

// Keep forecasts, public occurrence evidence and candidate place advice distinct.
// Never turn a search hit for a place name into a bird observation.
const Insights=(()=>{
 const note=FieldPages.status;
 function open(state,birds){
  const f=FieldPages.push('找鸟线索','insight-reader'),s=state;
  f.ins={s,birds,ticket:0,owner:SocialUI.memberId()};
  f.leave=()=>{f.ins.ticket++;};
  f.body.innerHTML=`<div class="ai-intro"><small>${esc(s.label)} · ${s.radius} km</small><h3>${esc(birds.map(b=>b.name).join('、'))}</h3></div>
    <div class="ft-form">${FieldForm.timeFields(s)}
    <label>资料范围<select id="ai-window">${FieldForm.options([['all','综合公开资料'],['recent30','近 30 天发布的网页']],s.sourceWindow)}</select></label>
    <p class="ad-disclose">查询会发送选定鸟种、约略中心（经纬度各三位小数）、范围和时间。网页日期不代表目击日期。</p>
    <div class="pairs ai-actions">${btn('ins:context','查生境','secondary','leaf')+btn('ins:advice','找 AI 线索','primary','search')}</div></div>
    <div class="ai-state" role="status"></div><div class="ai-output"></div>${btn('ins:trip','带入出行顾问','secondary top','calendar')}`;
  f.notice=f.body.querySelector('.ai-state');f.out=f.body.querySelector('.ai-output');
  f.el.querySelector('.ft-form').onchange=()=>{
   f.out.innerHTML='';f.notice.innerHTML='';f.ins.ticket++;f.ins.busy=false;
   f.ins.answer=null;
  };
  if(!SocialUI.own())f.notice.innerHTML=note('登录后可查询线上资料。公开出现地点无需登录。')+btn('ins:account','登录羽迹','secondary');
  else if(s.cache&&s.cache.owner===SocialUI.memberId()&&s.cache.key===keyFor(s,birds)){
   f.ins.answer=s.cache.answer;f.ins.spec=s.cache.spec;render(f);
  }
 }
 const keyFor=(s,birds)=>JSON.stringify([s.p,s.radius,s.date,s.time,s.sourceWindow,birds.map(b=>b.id)]);
 function resultLink(f,r){
  return `<div class="ai-source"><small>${esc([r.id,r.title||r.label,r.date||r.publishedAt,r.duplicateLabel].filter(Boolean).join(' · '))}</small>${FieldPages.link(f,r.url)}</div>`;
 }
 function render(f){
  const a=f.ins.answer;
  f.links=[];
  if(a.species){
   f.out.innerHTML=a.species.map(b=>{
    const max=Math.max(1,...b.months.map(m=>m.count));
    return `<article class="ai-block"><h3>${esc(b.name)}</h3><p>${esc([b.habitat,b.diet,b.lifestyle].filter(Boolean).join(' · '))}</p>
     <small>${esc(b.historyLabel)}</small>
     ${b.months.length?`<div class="ai-months">${b.months.map(m=>`<div aria-label="${esc(m.label)}"><i style="height:${m.count*48/max}px"></i><small>${m.month}</small></div>`).join('')}</div>
     <details><summary>查看每月条数</summary>${b.months.map(m=>esc(m.label)).join('，')}</details>`:''}
     <small>${esc((b.inferred?'推断资料 · ':'')+b.source)}</small>${FieldPages.link(f,b.sourceUrl)}</article>`;
   }).join('')+a.places.map(p=>`<article class="ai-block"><b>${esc(p.name)}</b><p>${esc(p.landscape)}</p>${FieldPages.link(f,p.source)}${p.sources.map(r=>resultLink(f,r)).join('')}</article>`).join('')+
    a.limits.map(note).join('');
   return;
  }
  f.out.innerHTML=`<div class="ai-block"><small>${esc(a.generatedLabel)}</small><p>${esc(a.adviceSummary)}</p><small>${esc(a.sourceWindowLabel)}</small></div>
    ${a.weatherDetails.available?Advisor.forecast(a.weatherDetails)+FieldPages.link(f,a.weatherDetails.sourceUrl,'天气来源'):note(a.weatherLabel)}
    ${a.advice.map((p,i)=>`<article class="ai-block"><small>候选 ${i+1} · ${esc(p.birdLabel)}</small><h3>${esc(p.name)}</h3>
      <p>${esc(p.reason)}</p><b>${esc(p.timing)}</b><p>${esc(p.uncertainty)}</p>
      <small>${esc(p.mappingLabel)}</small>
      ${btn('ins:place,'+i,p.mapped?'查看候选位置':'核对公开地名','secondary top','pin')}
      <details><summary>证据与来源 · ${p.sourceCount}</summary>
       ${p.evidence.map(v=>`<p><small>${esc(v.kindLabel)} · ${esc(v.birdLabel)}</small>${esc(v.text)}</p>`).join('')}
       ${p.sources.map(r=>resultLink(f,r)).join('')}</details></article>`).join('')}
    ${a.adviceSources.length?`<details class="ai-block"><summary>全部资料来源</summary>${a.adviceSources.map(r=>resultLink(f,r)).join('')}</details>`:''}
    ${btn('ins:refresh','重新检索资料','secondary top','refresh')}`;
 }
 function conditions(f){
  const {s,birds}=f.ins,time=FieldForm.timeValue(f.body);
  if(!time)return;
  Object.assign(s,time,{sourceWindow:$('#ai-window').value});
  if(!birds.every(b=>BirdIndex.remote(b.id)))return toast('部分鸟种尚未匹配在线名录，请更换鸟种');
  return {version:1,...FieldForm.point(s.p),...FieldForm.dateTime(s),radius:s.radius,speciesIds:birds.map(b=>b.id),sourceWindow:s.sourceWindow};
 }
 async function read(f,cmd){
  const t=f.ins;
  if(t.busy)return;
  if(!SocialUI.own())return SocialUI.act('account');
  const spec=conditions(f);if(!spec)return;
  spec.forceRefresh=cmd==='refresh';
  const id=++t.ticket,owner=SocialUI.memberId();
  t.owner=owner;t.busy=true;t.spec=spec;
  f.notice.innerHTML=note(cmd==='context'?'正在整理生境与季节记录…':'正在核对公开资料、地点与天气…')+btn('ins:stop','停止等待','secondary');
  try{
   const raw=await SocialUI.call(cmd==='context'?'findContext':'findAdvice',spec);
   if(!f.el.isConnected||id!==t.ticket||SocialUI.memberId()!==owner)return;
   const answer=cmd==='context'?FieldKit.finderKnowledge(raw,t.birds):FieldKit.finderAnswer(raw,t.birds,spec);
   t.answer=answer;
   t.s.cache={owner,key:keyFor(t.s,t.birds),answer,spec};
   render(f);f.notice.innerHTML='';
   f.body.scrollTop+=f.out.getBoundingClientRect().top-f.body.getBoundingClientRect().top-8;FieldPages.motion(f.out,1);
  }catch(e){
   if(!f.el.isConnected||id!==t.ticket)return;
   f.notice.innerHTML=note(e instanceof Error?'资料与查询条件不符，请重新查询。':e===503?'在线线索服务暂不可用，请稍后重试。':SocialUI.errorText(e))+btn('ins:'+cmd,'重试','secondary');
  }finally{if(id===t.ticket)t.busy=false;}
 }
 async function locate(f,i){
  const t=f.ins,place=t.answer.advice[i];if(!place||t.busy)return;
  if(place.mapped)return mark(place,place.name);
  if(!SocialUI.own()||SocialUI.memberId()!==t.owner)return toast('请先重新登录');
  const id=++t.ticket;t.busy=true;
  const btnHere=f.el.querySelector('[data-act="ins:place,'+i+'"]');
  btnHere.disabled=true;
  try{
   const result=await SocialUI.call('findPlace',{...t.spec,name:place.name});
   if(!f.el.isConnected||id!==t.ticket||t.owner!==SocialUI.memberId())return;
   if(result.version!==1||result.queryName!==place.name||result.available!==true||result.pointSource!=='geocoded'||
    result.spatialMeaning!=='name-location-not-bird-presence'||!FieldKit.finderPoint(result)||
    FieldKit.finderDistance(result,t.spec)>t.spec.radius||!result.source||!FieldKit.finderUrl(result.source.url))throw Error();
   t.verified=result;
   sheet(result.title||place.name,'仅为地名匹配，不能证明这里有目标鸟。'+(result.areaLabel||''),FieldPages.link(f,result.source.url,'复制地名来源')+btn('ins:accept','在地图查看','primary top','pin'));
  }catch{if(id===t.ticket)toast('地名或范围未能核验，未添加标记');}
  finally{btnHere.disabled=false;if(id===t.ticket)t.busy=false;}
 }
 function mark(p,label){
  const point=FieldPages.coord(p);if(!point)return;
  closeSheet();FieldPages.pop();BirdFinder.candidate(point,label);
 }
 function act(arg){
  const f=FieldPages.current();if(!f||!f.ins)return;
  const [cmd,i]=arg.split(','),t=f.ins,s=t.s;
  if(cmd==='account')return SocialUI.act('account');
  if(cmd==='stop'){t.ticket++;t.busy=false;f.notice.innerHTML=note('已停止等待。');return;}
  if(cmd==='place')return locate(f,+i);
  if(cmd==='accept'&&t.verified)return mark(t.verified,t.verified.title);
  if(cmd==='trip'){
   const dt=FieldForm.timeValue(f.body);if(!dt)return;
   Object.assign(s,dt);return Advisor.open({...dt,point:s.p,where:s.label,birds:t.birds,radius:s.radius});
  }
  if(['advice','context','refresh'].includes(cmd))return read(f,cmd);
 }
 return {open,act};
})();
