'use strict';
// A deliberately small, editable offline copy. Never save a model transcript,
// account identifier, request ticket, map link or question in the checklist.
const Itinerary=(()=>{
 const clean=(v,n)=>typeof v==='string'?Array.from(v.trim()).slice(0,n).join(''):'';
 const rows=a=>Array.isArray(a)?a:[];
 const validTime=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
 function options(o){
  if(!o||!validTime(o.time)||![1,2,3,4].includes(o.hours)||![10,30,50,80].includes(o.radius))return {};
  const schedule={time:o.time,hours:o.hours,radius:o.radius};
  const r=o.route;
  if(!r)return schedule;
  const steps=rows(r.steps).slice(0,12).map(k=>({
   time:clean(k&&k.time,24),action:clean(k&&k.action,200),done:!!k&&k.done===true
  })).filter(k=>k.action);
  const cautions=rows(r.cautions).slice(0,4).map(k=>clean(k,180)).filter(Boolean);
  const stops=rows(r.stops).slice(0,10).map(v=>({name:clean(v&&v.name,80),why:clean(v&&v.why,200)})).filter(v=>v.name);
  const sources=rows(r.sources).slice(0,10).map(v=>clean(v,120)).filter(Boolean);
  if(steps.length)schedule.route={steps,cautions,...(stops.length?{stops}:{}),...(sources.length?{sources}:{}),source:r.source==='records'?'records':'advisor'};
  return schedule;
 }
 function project(r){
  const brief=r.brief||{}, steps=rows(r.stages).slice();
  if(!steps.length){
   for(const stop of rows(r.visits)){
    const ref=rows(r.referenceMap).find(x=>x.id&&x.id===stop.destination);
    if(ref&&ref.name)steps.push({time:stop.timing,action:[ref.name,stop.why].filter(Boolean).join(' · ')});
   }
  }
  if(!steps.length)for(const action of rows(brief.watchFor))steps.push({time:'留意',action});
  for(const action of rows(brief.preparation))steps.push({time:'准备',action});
  if(!steps.length&&r.answer)steps.push({time:'建议',action:r.answer});
  const stops=rows(r.referenceMap).map(p=>({name:p.name,why:(rows(r.visits).find(v=>v.destination===p.id)||{}).why}));
  return {stops,sources:rows(r.sources).map(v=>v.label),source:r.engine==='public-records'?'records':'advisor',steps,cautions:rows(brief.uncertainty)};
 }
 let active={},original='';
 function signature(){
  return JSON.stringify([planPoint,$('#where').value,$('#when').value,$('#goal').value]);
 }
 function init(p){
  active=options(p);original=signature();refresh();
 }
 function values(){
  if(!active.time)return {};
  const {time,hours,radius}=active;
  if(!active.route||signature()!==original)return {time,hours,radius};
  return options(active);
 }
 function refresh(){
  Daylight.link();
  const box=$('#plan-route');
  if(!box)return;
  if(!active.time){box.innerHTML='';return;}
  const {route:r,time,hours,radius}=values();
  const warning=active.route&&!r?'<p class="trip-change">条件已更改，保存会保留时段并移除旧建议。恢复原条件即可重新查看。</p>':'';
  const done=r?r.steps.filter(k=>k.done).length:0;
  box.innerHTML=warning+'<section class="route-paper"><div class="route-title"><div><small>北京时间 · '+hours+' 小时 · '+radius+' km</small><h3>'+time+' 出发</h3></div>'+
    (r?'<b role="status">'+done+' / '+r.steps.length+'</b>':'')+'</div>'+
    (r?'<small>'+(r.source==='records'?'公开鸟讯检索':'出行顾问建议')+' · 请核实开放时间与实际路况</small>'+
    r.steps.map((k,i)=>'<label><input class="route-step" type="checkbox" data-index="'+i+'" '+(k.done?'checked':'')+'><span>'+
    (k.time?'<time>'+esc(k.time)+'</time>':'')+esc(k.action)+'</span></label>').join('')+
    (r.stops?.length?'<details><summary>建议地点 · '+r.stops.length+'</summary>'+r.stops.map(t=>'<p><b>'+esc(t.name)+'</b> '+esc(t.why)+'</p>').join('')+'</details>':'')+
    (r.sources?.length?'<details><summary>建议依据 · '+r.sources.length+'</summary>'+r.sources.map(t=>'<p>'+esc(t)+'</p>').join('')+'</details>':'')+
    r.cautions.map(t=>'<p>'+esc(t)+'</p>').join(''):'')+'</section>';
 }
 document.addEventListener('change',e=>{
  const el=e.target;
  if(!el.matches('.route-step')||!active.route)return;
  active.route.steps[+el.dataset.index].done=el.checked;
  $('#plan-route [role=status]').textContent=active.route.steps.filter(k=>k.done).length+' / '+active.route.steps.length;
 });
 return {project,options,values,init,refresh};
})();
