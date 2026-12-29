'use strict';
// All map state stays WGS84. Shared mini-program evidence and backend reads use
// GCJ-02, with rounded origin coordinates and dated, public observations only.
const FieldForm=(()=>{
 function point(p,digits=3){
  const [a,b]=Atlas.gcj(p);
  return {latitude:+a.toFixed(digits),longitude:+b.toFixed(digits)};
 }
 const options=(items,value)=>items.map(([k,t])=>`<option value="${esc(k)}" ${k===value?'selected':''}>${esc(t)}</option>`).join('');
 const ranges=[10,30,50,80].map(n=>[n,n+' 公里']);
 function defaults(){
  const dt=new Date(Date.now()+8*3600000),tomorrow=dt.getUTCHours()>=6;
  if(tomorrow)dt.setUTCDate(dt.getUTCDate()+1);
  return {date:dt.toISOString().slice(0,10),time:'06:30',radius:30};
 }
 function timeFields(s){
  const dates=FieldKit.finderDates();
  return `<div class="ft-two"><label>出发日期<input type="date" id="ft-date" min="${dates.today}" max="${dates.lastDay}" value="${esc(s.date)}"></label><label>北京时间<input id="ft-time" type="time" value="${esc(s.time)}"></label></div>`;
 }
 function timeValue(container){
  const date=container.querySelector('#ft-date').value,time=container.querySelector('#ft-time').value;
  if(!FieldKit.finderDate(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){
   toast('请选择北京时间今天起 7 天内的日期和有效时间');return null;
  }
  return {date,time};
 }
 // Reuse one picker for map targets and trip targets. A late lookup may only
 // patch this exact panel, never a newly opened picker or a changed query.
 function pick(current,confirm,available=[],required=false){
  const picked=current.slice(),known=new Map();
  let serial=0,timer;
  const remember=b=>{if(b&&b.id&&!known.has(b.id))known.set(b.id,b);};
  picked.forEach(remember);
  available.forEach(remember);
  (data.lastSpecies||[]).map(BirdIndex.find).forEach(remember);
  ['鸳鸯','苍鹭','普通翠鸟','白鹭','大山雀','树麻雀','绿头鸭','喜鹊'].map(BirdIndex.find).forEach(remember);
  sheet('选择目标鸟种','最多 5 种，可跨地点比较。',`<div class="ft-pick"><input type="search" id="find-bird" maxlength="64" placeholder="输入鸟名、英文名或学名" aria-label="搜索所有鸟种"><div class="ft-picked"></div><div class="ft-options"></div>
    <div class="pairs top"><button type="button" class="secondary" id="ft-clear">清空</button><button type="button" class="primary" id="ft-apply">确定</button></div></div>`);
  const input=$('#find-bird'),list=$('.ft-options'),chips=$('.ft-picked');
  let choices=[];
  function paint(items){
   choices=items;
   list.innerHTML=choices.map((b,i)=>`<button data-option="${i}" aria-pressed="${picked.some(k=>k.id===b.id)}"><span>${esc(b.name)}<small>${esc(b.scientific||'')}</small></span>${icon(picked.some(k=>k.id===b.id)?'check':'plus',16)}</button>`).join('')||FieldPages.status('没有找到这个名字');
   chips.innerHTML=picked.map((b,i)=>`<button data-remove="${i}" aria-label="移除${esc(b.name)}">${esc(b.name)} ${icon('cross',13)}</button>`).join('');
   $('#ft-apply').disabled=required&&!picked.length;
   $('#ft-apply').textContent='确定'+(picked.length?' · '+picked.length:'');
  }
  function search(){
   clearTimeout(timer);
   const q=input.value.trim(),ticket=++serial;
   const local=q?BirdIndex.match(q,45):Array.from(known.values()).slice(0,18);
   list.scrollTop=0;paint(local);
   if(online&&native.fieldRead&&q)timer=setTimeout(async()=>{
    try{
     const r=await Atlas.read('taxa',{q});
     if(ticket!==serial||!input.isConnected)return;
     const extra=BirdIndex.add(r.items||[]),seen=new Map();
     for(const b of local.concat(extra))if(!seen.has(b.id))seen.set(b.id,b);
     paint([...seen.values()]);
    }catch{}
   },260);
  }
  input.oninput=e=>{if(!e.isComposing)search();};
  input.oncompositionend=search;
  list.onclick=e=>{
   const t=e.target.closest('[data-option]');if(!t)return;
   const b=choices[+t.dataset.option],j=picked.findIndex(v=>v.id===b.id);
   if(j>=0)picked.splice(j,1);
   else if(picked.length<5)picked.push(b);
   else return toast('最多选择 5 种鸟');
   paint(choices);
  };
  chips.onclick=e=>{
   const t=e.target.closest('[data-remove]');if(!t)return;
   picked.splice(+t.dataset.remove,1);paint(choices);
  };
  $('#ft-clear').onclick=()=>{picked.length=0;input.value='';search();};
  $('#ft-apply').onclick=()=>{clearTimeout(timer);serial++;closeSheet();confirm(picked);};
  search();
 }
 const dateTime=s=>({date:s.date,startHour:+s.time.slice(0,2),startMinute:+s.time.slice(3,5)});
 return {options,point,ranges,defaults,timeFields,timeValue,pick,dateTime};
})();

const BirdFinder=(()=>{
 let state=null,epoch=0;
 const active=()=>!!state;
 function candidate(p,label){
  if(!state)return;
  state.candidate={p,label};state.fold=true;state.explored=false;
  paint();Atlas.focusPoint(p,14);
 }
 const days=[[7,'近一周'],[30,'近一月'],[90,'近一季'],[365,'近一年'],[0,'全部日期']];
 const tag=b=>b.name||b.english||b.scientific;
 const available=()=>[...new Map(Atlas.candidates().map(BirdIndex.forRow).filter(Boolean).map(b=>[b.id,b])).values()];
 const current=(s,id)=>s===state&&id===epoch&&page==='map';
 function compareFrom(s){
  if(active())close();
  open(null,{birds:s.birds.slice(),point:s.point,where:s.where,radius:s.radius,date:s.date,time:s.time});
 }
 function open(b,options){
  if(active())return picker();
  function start(birds){
   if(!birds.length)return;
   const origin=Atlas.origin();Atlas.saveCamera();
   state={...FieldForm.defaults(),p:origin.p,label:'地图中心',birds,period:30,rows:[],density:false,only:'',priorityBird:'',
    matchAll:false,nearFirst:false,compareLimit:12,chosen:'',fold:false,explored:false,sourceWindow:'all',loading:false};
   if(options)Object.assign(state,{p:options.point,label:options.where,radius:options.radius,date:options.date,time:options.time,period:0});
   remount();query();
  }
  if(options)start(options.birds);else if(b)start([b]);else FieldForm.pick([],start,available(),true);
 }
 function reset(){epoch++;state=null;}
 function close(){
  if(!active())return;
  reset();
  const el=$('.atlas');if(!el)return;
  el.classList.remove('seeking');
  if($('.bf-head'))$('.bf-head').remove();
  if($('.bf-here'))$('.bf-here').remove();
  const box=$('.atlas-dock');box.classList.remove('bf-dock');
  box.ontouchstart=box.ontouchmove=box.ontouchend=box.ontouchcancel=null;
  Atlas.restore();
 }
 function back(){
  if(state.chosen){state.chosen='';paint();return true;}
  close();return true;
 }
 function remount(){
  if(!active()||page!=='map')return;
  $('.atlas').classList.add('seeking');
  if(!$('.bf-head'))$('.atlas-head').insertAdjacentHTML('beforeend','<div class="bf-head"></div>');
  if(!$('.bf-here'))$('.atlas').insertAdjacentHTML('beforeend','<button hidden class="bf-here" data-act="bf:here">搜索这片区域</button>');
  $('.atlas-dock').classList.add('bf-dock');
  compare();paint();
 }
 function picker(){
  const s=state;
  FieldForm.pick(s.birds,birds=>{
   if(s!==state)return;
   if(!birds.length)return close();
   s.birds=birds;s.only=s.priorityBird='';s.matchAll=false;query();
  },available(),true);
 }
 function compare(){
  const s=state;
  const areas=FieldKit.occurrenceAreas(s.rows,s.radius,s.only);
  const comparison=FieldKit.comparePublicAreas(s,areas);
  s.areas=comparison.areas;s.comparison=comparison.comparison;
  s.cells=FieldKit.occurrenceDensity(s.areas,data.dark?'dark':'light',data.dark?'dark':'light',s.chosen);
 }
 function fallback(b,s){
  const {startDate,endDate}=FieldKit.occurrenceDates(s.period,FieldKit.finderDates().today);
  const points=new Map();
  for(const v of Atlas.candidates()){
   if(v.mine||v.cloud||v.name!==b.name||!v.p||v.r.date>endDate||startDate&&(!v.r.date||v.r.date<startDate))continue;
   const loc=FieldForm.point(v.p,5),id=loc.latitude+','+loc.longitude;
   const item=points.get(id)||{id,displayLocation:loc,placeName:v.place,records:0,latest:'',km:+Atlas.distance(v.p,s.p).toFixed(2)};
   item.records++;if(v.r.date>item.latest)item.latest=v.r.date;points.set(id,item);
  }
  return {...b,places:[...points.values()],limited:true,offline:true};
 }
 async function query(){
  const s=state,id=++epoch;s.candidate=null;
  s.rows=[];s.chosen='';s.compareLimit=12;s.fold=false;s.explored=false;s.loading=true;
  compare();paint();
  const spec={...FieldForm.point(s.p),...FieldKit.occurrenceDates(s.period,FieldKit.finderDates().today)};
  const rows=await Promise.all(s.birds.map(async b=>{
   let row;
   if(!online||!native.fieldRead||!BirdIndex.remote(b.id))row=fallback(b,s);
   else try{
    const r=await Atlas.read('occurrences',{...spec,id:b.id});
    if(!Array.isArray(r.items))throw Error();
    row={...b,places:r.items,limited:r.placeCount>r.items.length};
   }catch{row={...b,error:'读取失败',places:[]};}
   return row;
  }));
  if(!current(s,id))return;
  s.rows=rows;s.loading=false;compare();paint();
  if(!s.explored&&!s.chosen)recenter(s.p);
 }
 function recenter(p){
  const {width,height}=Atlas.origin(),size=Math.max(60,Math.min(width-105,height-80));
  const km=Math.max(1,...state.areas.map(a=>a.km));
  const level=Math.floor(Math.log2(size*Math.cos(p[0]*Math.PI/180)*40075/(km*2*256)));
  Atlas.focusPoint(p,Math.min(15,Math.max(4,level)));
 }
 function markers(xy,width,top,bottom,blocked){
  const s=state;
  let html='';
  const [ox,oy]=xy(s.p);
  if(ox>=8&&ox<width-8&&oy>top&&oy<bottom)html=`<span class="bf-origin" style="left:${ox}px;top:${oy}px"></span>`;
  if(s.candidate&&state.cache&&state.cache.owner===SocialUI.memberId()){
   const [x,y]=xy(s.candidate.p);
   if(x>20&&x<width-20&&y>top+20&&y<bottom-20){
    html+='<button class="bf-candidate" data-act="bf:insight" style="left:'+x+'px;top:'+y+'px" aria-label="候选地名 '+esc(s.candidate.label)+'">AI</button>';
   }
  }
  const used=[];
  const pins=s.density?s.cells.cells.map(c=>({a:s.areas.find(v=>c.areaIds.includes(v.id)&&v.id===s.chosen)||s.areas.find(v=>v.id===c.areaIds[0]),records:c.records,ids:c.areaIds})):
   s.areas.map(a=>({a,records:a.records,ids:[a.id]}));
  s.pins=pins;
  pins.forEach((pin,i)=>{
   const a=pin.a,[x,y]=xy(Atlas.inverse([a.latitude,a.longitude]));
   if(x<20||x>width-20||y<top+22||y>bottom-22||blocked(x,y))return;
   const overlaps=used.find(u=>Math.hypot(u.x-x,u.y-y)<37);
   if(overlaps){overlaps.ids.push(...pin.ids);overlaps.records+=pin.records;return;}
   used.push({...pin,x,y,i});
  });
  s.markers=used;
  return html+used.map(({x,y,records,ids},i)=>{
   const selected=ids.includes(s.chosen);
   return `<button class="map-dot bf-dot ${s.density?'heat heat-'+(records>=20?3:records>=5?2:records>=2?1:0):''} ${selected?'selected echo':''}" data-act="bf:pin,${i}" style="left:${x}px;top:${y}px" aria-label="${ids.length} 个区域，共 ${records} 条记录"><span><i></i><b>${records}</b></span></button>`;
  }).join('');
 }
 function explore(){
  if(state.explored)return;
  state.explored=true;
  if($('.bf-here'))$('.bf-here').hidden=false;
 }
 function settle(){
  if(state&&state.explored&&!state.fold){state.fold=true;paint();}
 }
 function summary(s){
  if(s.candidate)return '候选地 · '+s.candidate.label;
  if(s.loading)return '正在查找公开出现地点…';
  if(!s.areas.length&&s.rows.length){
   if(s.rows.every(r=>r.offline))return '尚无可比较的本机鸟讯';
   if(s.rows.every(r=>r.error))return '公开地点暂未载入';
  }
  const n=s.comparison.total;
  return n+' 个区域 · '+s.areas.reduce((t,a)=>t+a.records,0)+' 条记录';
 }
 function paint(){
  const s=state;if(!s||page!=='map'||!$('.bf-head'))return;
  const label=days.find(([id])=>id===s.period)[1];
  $('.bf-head').innerHTML=`<div>${circle('bf:exit','back','退出找鸟')}<button data-act="bf:select"><b>找鸟</b><span>${esc(s.birds.map(tag).join('、'))}</span>${icon('plus',17)}</button>${btn('bf:options','条件','','list')}</div>
   <div><button data-act="bf:origin">${icon('pin',16)}<span>${esc(s.label)} · ${s.radius} km · ${label}</span></button><button data-act="bf:heat" aria-pressed="${s.density}">${s.density?'密度图':'点位图'}</button></div>`;
  $('.bf-here').hidden=!s.explored;
  const box=$('.atlas-dock'),before=box.getBoundingClientRect().top;
  const busy=s.loading,failures=s.rows.filter(r=>r.error),offline=s.rows.some(r=>r.offline),limited=s.rows.some(r=>r.limited&&!r.offline);
  const a=s.areas.find(a=>a.id===s.chosen);
  const cards=s.comparison.sites.map((v,i)=>`<button class="bf-row" data-act="bf:site,${i}" aria-pressed="${v.id===s.chosen}">
   <span><b>${esc(v.name)}</b><small>${v.details.filter(x=>/\d{4}-\d{2}-\d{2}|日期未注明/.test(x)).map(x=>x.replace(/ · \d{4}-/,' ')).map(x=>'<span>'+esc(x)+'</span>').join('')}</small></span><strong>${s.comparison.targets===1?'1 种':v.count===s.comparison.targets?'全部 '+v.count+' 种':'命中 '+v.count+' 种'}<small>${esc(v.distance)}</small></strong></button>`).join('');
  const emptyLocal=!s.areas.length&&s.rows.length&&s.rows.every(r=>r.offline);
  const msg=emptyLocal?'联网后可按半径和日期查找公开地点。':failures.length===s.birds.length?'暂时无法比较，请重试。':s.comparison.partial?'没有找齐所有目标的区域，最多覆盖 '+s.comparison.best+' 种。':'此范围内暂无匹配区域，试试扩大半径或更换观察日期。';
  box.dataset.open=s.fold?'0':'2';
  box.innerHTML=`<div class="bf-bar"><button class="bf-grip" aria-expanded="${!s.fold}" data-act="bf:fold"><b>${a?esc(a.name):summary(s)}</b><small>${a?esc(a.distance):s.nearFirst?'距离优先':'覆盖优先'}</small></button>${circle('bf:legend','help','怎样看找鸟结果')+btn('bf:insight','AI 线索','','leaf')}</div>`+
   (s.fold?'':`<div class="bf-content">
    ${!online&&native.mapRequest?btn('geo:tiles','联网查看地图与公开出现地点','secondary','pin'):''}
    ${failures.length?btn('bf:retry',failures.map(tag).join('、')+' 未载入 · 重试','secondary'):''}
    ${a?`<div class="bf-detail"><button data-act="bf:all">${icon('back',16)}全部区域</button><b>${a.records} 条 · ${esc(a.latest)}</b></div>
     <p>${esc(a.birdLabel)}</p><div class="bf-evidence">${((s.comparison.sites.find(v=>v.id===a.id)||{}).details||[]).map(v=>'<small>'+esc(v)+'</small>').join('')}</div><div class="pairs">${btn('bf:related','查看鸟讯','secondary','journal')+btn('bf:trip','从这里规划','primary','pin')}</div>`:`
     <div class="bf-switches">${btn('bf:sort',s.nearFirst?'距离优先':'覆盖优先','')+btn('bf:allBirds',s.matchAll?'全部命中':'任一命中','')+btn('bf:trip','出行顾问','')}</div>
     ${busy?'':cards||FieldPages.status(msg)}
     ${s.comparison.total>s.compareLimit?btn('bf:more','继续查看','secondary'):''}`}
     <p class="bf-note">${emptyLocal?'':offline?'仅按已读取的公开鸟讯比较，结果可能不完整。':limited?'每种鸟最多比较距离最近的 50 处。':''}${s.density?'聚合网格约 '+s.cells.cellKm+' 公里。':''}公开记录反映历史观察，不代表遇见概率。</p></div>`);
  bindGrip(box);
  if(!Motion.less()&&box.animate&&Math.abs(before-box.getBoundingClientRect().top)>4)Motion.playEffect(box,[{transform:'translateY('+(before-box.getBoundingClientRect().top)+'px)'},{transform:'none'}],{duration:210,easing:'ease-out'});
  Atlas.finderRefresh();
 }
 function bindGrip(box){
  const handle=box.querySelector('.bf-grip');
  let y=0,delta=0;
  handle.ontouchstart=e=>{delta=0;y=e.touches[0].clientY;};
  handle.ontouchmove=e=>{delta=e.touches[0].clientY-y;if(Math.abs(delta)>6&&e.cancelable)e.preventDefault();};
  handle.ontouchend=e=>{
   if(Math.abs(delta)<21)return;
   if(e.cancelable)e.preventDefault();
   state.fold=delta>0;paint();
  };
 }
 function options(){
  const s=state,items=[['','全部鸟种'],...s.birds.map(b=>[b.id,b.name])];
  sheet('找鸟条件','以出发点为圆心，比较已公开的观察区域。',`<div class="ft-form">
   <div class="ft-two"><label>检索半径<select id="bf-km">${FieldForm.options(FieldForm.ranges,s.radius)}</select></label>
   <label>观察日期<select id="bf-days">${FieldForm.options(days,s.period)}</select></label></div>
   <div class="ft-two"><label>只看一种<select id="bf-only">${FieldForm.options(items,s.only)}</select></label>
   <label>优先鸟种<select id="bf-first">${FieldForm.options([['','不指定'],...items.slice(1)],s.priorityBird)}</select></label></div>
   <details class="bf-schedule"><summary>出行时间 · ${esc(s.date)} ${esc(s.time)}</summary>
    ${FieldForm.timeFields(s)}<small>用于 AI 线索和出行顾问，不改变公开记录的观察日期。</small></details>
   ${btn('bf:apply','查看结果','primary top')}</div>`);
  const schedule=$('.bf-schedule');
  schedule.onchange=()=>{
   schedule.dataset.edited='1';
   schedule.querySelector('summary').textContent='出行时间 · '+$('#ft-date').value+' '+$('#ft-time').value;
  };
 }
 function origin(){
  const s=state,loc=Atlas.origin();
  sheet('选择出发点','也可以拖动地图，再轻点「搜索这片区域」。',
   btn('bf:here','当前地图中心','secondary','pin')+
   btn('bf:locate',loc.here?'使用我的定位':'获取当前位置','secondary top','navigate')+
   loc.places.map((k,i)=>btn('bf:place,'+i,k.name,'secondary top','mark')).join(''));
 }
 function setOrigin(p,label){
  if(!active())return;
  state.p=p;state.label=label;Atlas.focusPoint(p);query();
 }
 function openPin(i){
  const s=state,pin=s.markers[i];if(!pin)return;
  const hits=s.areas.filter(a=>pin.ids.includes(a.id));
  if(hits.length===1)return select(hits[0]);
  sheet('这片区域',hits.length+' 个公开位置 · '+pin.records+' 条记录',hits.map(a=>btn('bf:area,'+s.areas.indexOf(a),a.name+' · '+a.records+' 条','secondary top')).join(''));
 }
 function select(a){
  if(!a)return;
  state.candidate=null;state.chosen=a.id;state.fold=false;state.explored=false;compare();paint();
  Atlas.focusPoint(Atlas.inverse([a.latitude,a.longitude]),Math.max(13,Atlas.origin().level));
 }
 function act(arg){
  const [cmd,x]=arg.split(','),i=+x,s=state;if(!s)return;
  const a=s.areas.find(v=>v.id===s.chosen);
  const point=a?Atlas.inverse([a.latitude,a.longitude]):s.p;
  const birds=s.birds.filter(b=>!s.only||s.only===b.id);
  switch(cmd){
   case 'exit':return close();
   case 'select':return picker();
   case 'options':return options();
   case 'legend':return sheet('怎样看找鸟结果',
    '地图上的数字是观察记录数。列表里的「命中」是该区域有记录的目标鸟种数。本次比较 '+s.comparison.targets+' 种。距离从'+s.label+'算起。',
    '<p>按覆盖排序会优先显示目标鸟种较多的区域。点位图显示公开区域，密度图把相邻记录合并。没有记录不代表没有这种鸟。</p>'+
    btn('bf:legendOptions','调整找鸟条件','secondary','tune'));
   case 'legendOptions':closeSheet();return options();
   case 'origin':return origin();
   case 'here':closeSheet();return setOrigin(Atlas.origin().p,'地图中心');
   case 'locate':closeSheet();if(Atlas.origin().here)return setOrigin(Atlas.origin().here,'我的位置');return Atlas.act('refreshFix');
   case 'place':{
    const place=Atlas.origin().places[i];closeSheet();if(place)return setOrigin(place.p,place.name);return;
   }
   case 'apply':{
    const block=$('.bf-schedule');
    if(block.open||block.dataset.edited){
     const schedule=FieldForm.timeValue(block);if(!schedule){block.open=true;return;}
     Object.assign(s,schedule);
    }
    const radius=+$('#bf-km').value,period=+$('#bf-days').value,only=$('#bf-only').value;
    const need=period!==s.period;
    Object.assign(s,{period,radius,only,priorityBird:only?'':$('#bf-first').value,chosen:'',fold:false,compareLimit:12});
    closeSheet();if(need)return query();
    compare();paint();recenter(s.p);return;
   }
   case 'fold':s.fold=!s.fold;break;
   case 'all':s.chosen='';s.explored=false;compare();paint();return recenter(s.p);
   case 'heat':s.density=!s.density;break;
   case 'allBirds':s.matchAll=!s.matchAll;break;
   case 'sort':s.nearFirst=!s.nearFirst;break;
   case 'more':{
    const y=$('.bf-content').scrollTop;s.compareLimit+=12;compare();paint();$('.bf-content').scrollTop=y;return;
   }
   case 'pin':return openPin(i);
   case 'site':return select(s.areas.find(a=>a.id===s.comparison.sites[i].id));
   case 'area':closeSheet();return select(s.areas[i]);
   case 'retry':return query();
   case 'related':return Atlas.browse(point,birds.length===1?birds[0]:null,'all',s.period);
   case 'insight':return Insights.open(s,birds);
   case 'trip':return Advisor.open({point,where:a?a.name:s.label,goal:birds.map(tag).join('、'),birds,date:s.date,time:s.time,radius:s.radius});
  }
  compare();paint();
 }
 return {compareFrom,open,active,back,close,reset,candidate,act,markers,explore,settle,remount,located:p=>setOrigin(p,'我的位置')};
})();
