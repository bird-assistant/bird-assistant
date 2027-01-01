'use strict';
// One day, one place, many species. Keep provisional counts out of the
// observation archive. Finishing adds the rows and retires the draft in one write.
const Outing=(()=>{
 paths.tally='M5 5v14M10 5v14M15 5v14M20 5v14M2 17L22 7';
 paths.subtract='M4 12h16';
 const max=32, valid=n=>Number.isInteger(n)&&n>0&&n<=9999;
 const clock=()=>new Date(Date.now()+28800000).toISOString().slice(0,16);
 const clean=(s,n=42)=>String(s||'').trim().slice(0,n);
 const who=n=>BirdIndex.find(n);
 const listed=s=>s.rows.filter(r=>r.n>0);
 const total=s=>listed(s).reduce((sum,r)=>sum+r.n,0);
 const hit=(done=false)=>{
  if(data.noTicks||Motion.less())return;
  try{if(native.fieldTick)native.fieldTick(done);}catch{/* optional tactile response */}
 };
 function continueRow(){
  const s=data.outing;
  return s?'<div class="trail-resume">'+row('trail:open','继续野外点数',s.day+' · '+listed(s).length+' 项 · '+total(s)+' 只','tally')+'</div>':'';
 }
 function count(r){return valid(r?.quantity)?r.quantity+' 只':'';}
 function editor(d){
  return '<div class="qty-editor"><label for="qty">数量 <small>选填</small></label>'+
   '<button data-act="trail:less" aria-label="减少数量">'+icon('subtract',18)+'</button>'+
   '<input id="qty" type="text" inputmode="numeric" maxlength="4" placeholder="未记" value="'+(valid(d.quantity)?d.quantity:'')+'">'+
   '<button data-act="trail:more" aria-label="增加数量">'+icon('plus',18)+'</button></div>';
 }
 function number(){
  const el=$('#qty'),v=el?.value.trim()||'';
  if(!v)return null;
  if(!/^\d{1,4}$/.test(v)||!valid(+v)){toast('数量可留空，或填写 1 至 9999');return false;}
  return +v;
 }
 function editCount(increase){
  const el=$('#qty');if(!el)return;
  const n=number();
  if(n===false)return;
  el.value=increase?Math.min(9999,(n||0)+1):n>1?n-1:'';
  scheduleSave();hit();
 }
 function item(name,goal=false){
  const label=clean(name);
  const match=who(label);
  return {name:label,latin:match?.scientific||'',goal,n:0,at:'',note:''};
 }
 function starter(p){
  const rows=[];
  const add=(name,goal)=>{
   if(!name||rows.length>=max)return;
   const r=item(name,goal);
   if(r.name&&!rows.some(a=>a.name===r.name))rows.push(r);
  };
  if(p)for(const name of clean(p.goal,100).split(/[、,，\n]/))add(name,true);
  const initial=rows.length;
  const addFamiliar=name=>{if(rows.length<Math.max(6,initial)&&name!=='待辨认')add(name,false);};
  for(const i of data.stars.slice(0,6))addFamiliar(birds[i]?.[0]);
  for(const r of records().slice(0,14))addFamiliar(r.name);
  for(const n of ['麻雀 (树麻雀)','喜鹊','白头鹎','鸳鸯','珠颈斑鸠','普通翠鸟'])addFamiliar(n);
  return {day:Creek.today(),place:clean(p?.where,64),rows};
 }
 function newState(plan){
  return {s:data.outing||starter(plan),past:[],timer:0,dirty:false,mode:'count',search:[],baseline:data.outing?null:true};
 }
 function open(plan){
  if(FieldPages.active()||overlay.firstChild||Walk.preview())return;
  if(page==='plan'&&!plan)plan=planForm();
  const f=FieldPages.push('野外点数','trail-screen',circle('trail:discard','discard','放弃本次点数'));
  f.trail=newState(plan);
  f.back=()=>{
   if(f.trail.mode==='review'){board(f);return true;}
   if(f.trail.mode==='done')return false;
   if(!save(f))return true;
   return false;
  };
  f.leave=()=>{
   clearTimeout(f.trail.timer);
   if(page==='home'||page==='focus'||f.trail.mode==='done'&&page!=='plan')render(scrollY);
  };
  board(f);
  if(plan&&data.outing)toast('已恢复上次点数。结束或放弃后可带入新目标。');
 }
 function save(f){
  const t=f.trail;
  clearTimeout(t.timer);
  if(!t.dirty)return true;
  if(!patch({outing:t.baseline&&!t.past.length&&!listed(t.s).length?null:t.s})){
   const el=f.el.querySelector('.trail-hint');
   if(el)el.textContent='暂存失败，请释放空间后重试';
   return false;
  }
  t.dirty=false;
  const el=f.el.querySelector('.trail-hint');
  if(el)el.textContent=data.outing?'已暂存本机':'长按底栏「识别」可直达';
  return true;
 }
 function remember(f,s,undo=true){
  const t=f.trail;
  if(undo){t.past.push(t.s);if(t.past.length>40)t.past.shift();}
  t.s=s;t.dirty=true;
  clearTimeout(t.timer);
  // Rapid taps create one write per burst. Back, review and background flush immediately.
  t.timer=setTimeout(()=>{if(f.el.isConnected)save(f);},220);
  stats(f);
 }
 document.addEventListener('visibilitychange',()=>{
  const f=FieldPages.current();
  if(document.hidden&&f?.trail)save(f);
  if(!document.hidden&&f?.trail?.mode==='count')rollover(f);
 });
 function rollover(f){
  const notice=f.body.querySelector('.trail-next');
  if(!notice)return;
  const s=f.trail.s;
  notice.hidden=s.day===Creek.today();
  if(!notice.hidden){
   const counted=listed(s).length>0;
   notice.textContent=counted?'已跨日，先核对 '+s.day+' 的点数 ›':'沿用鸟名，开始今天的点数 ›';
   notice.dataset.act=counted?'trail:review':'trail:newDay';
  }
 }
 function startToday(f){
  const t=f.trail,s=t.s;
  if(s.day===Creek.today()||t.mode==='review'||(t.mode!=='done'&&listed(s).length))return;
  if(t.mode!=='done'){
   return sheet('开始今天的点数？','只沿用鸟名和目标。上一张表的地点和未计数的备注将被清除。已保存的观察会保留。',
       btn('trail:resetDay','沿用鸟名，开始今天','primary'));
  }
  moveToday(f);
 }
 function moveToday(f){
  const t=f.trail;
  if(t.mode==='review'||(t.mode!=='done'&&listed(t.s).length))return;
  const s={day:Creek.today(),place:'',rows:t.s.rows.map(r=>item(r.name,r.goal))};
  if(!patch({outing:s}))return;
  clearTimeout(t.timer);closeSheet();
  f.trail=newState();
  f.el.querySelector('[data-act="trail:discard"]').hidden=false;
  board(f);f.body.scrollTop=0;hit();
 }
 function stats(f){
  const t=f.trail,s=t.s;
  rollover(f);
  const badge=f.body.querySelector('.trail-total');if(!badge)return;
  badge.textContent=total(s);
  const groups=listed(s);
  const goals=s.rows.filter(r=>r.goal);
  f.body.querySelector('.trail-life').textContent=groups.length+' 项已记录'+(goals.length?' · 目标 '+goals.filter(r=>r.n).length+' / '+goals.length:'');
  f.el.querySelector('.trail-hint').textContent=t.dirty?'暂存中…':data.outing?'已暂存本机':'长按底栏「识别」可直达';
  f.el.querySelector('[data-act="trail:undo"]').disabled=!t.past.length;
  f.el.querySelector('[data-act="trail:review"]').disabled=!groups.length;
 }
 function face(r){
  const photo=birdPhoto(r.latin);
  return photo?'<img alt="" loading="lazy" decoding="async" src="'+esc(photo)+'">':'<i>'+icon('leaf',18)+'</i>';
 }
 function line(r,i){
  return '<div class="trail-line'+(r.n?' logged':'')+'" data-tally="'+i+'">'+
   '<button data-act="trail:note,'+i+'" class="trail-bird">'+face(r)+'<span><b>'+esc(r.name)+'</b><small>'+
   (r.goal?'目标 · ':'')+(r.note?'已写备注':r.at?r.at+' · 备注':'加备注')+'</small></span></button>'+
   '<button class="trail-minus" aria-label="减少 '+esc(r.name)+' 一只" data-act="trail:minus,'+i+'" '+(!r.n?'disabled':'')+'>'+icon('subtract',18)+'</button>'+
   '<button class="trail-n" data-act="trail:note,'+i+'" aria-label="'+esc(r.name)+' 数量 '+r.n+'，点按编辑">'+r.n+'</button>'+
   '<button class="trail-add" aria-label="增加 '+esc(r.name)+' 一只" data-act="trail:plus,'+i+'">'+icon('plus',21)+'</button></div>';
 }
 function board(f){
  const t=f.trail,s=t.s;t.mode='count';
  f.body.innerHTML='<section class="trail-sky"><div><small>本次共数到</small><div><b class="trail-total">0</b> 只</div><span class="trail-life"></span></div>'+
   '<button data-act="trail:where">'+icon('pin',17)+'<span>'+esc(s.place||'填写地点')+'</span></button></section>'+
   '<button class="trail-next" hidden></button><div class="trail-find"><div>'+icon('search',20)+'<input type="search" maxlength="42" id="trail-search" placeholder="找鸟种或输入临时名称" aria-label="添加点数鸟种"></div>'+
   '<section id="trail-results"></section></div>'+
   '<div class="trail-lines">'+s.rows.map(line).join('')+'</div>'+
   '<small class="trail-guide">点数字可直接填数量。每行合并为一条观察，请留意重复计数。参考小图来自本机图鉴。</small>';
  const footer=document.createElement('div');footer.className='trail-dock';
  footer.innerHTML='<div><strong>'+s.day+'</strong><small class="trail-hint" role="status"></small></div>'+
   btn('trail:undo','撤回','','undo')+btn('trail:review','核对','primary','check');
  f.el.querySelector('.trail-dock')?.remove();f.body.after(footer);
  const field=$('#trail-search');
  field.oninput=e=>{if(!e.isComposing)find(f,field.value);};
  field.oncompositionend=()=>find(f,field.value);
  stats(f);
 }
 function find(f,value){
  const name=clean(value),t=f.trail;
  const box=$('#trail-results');t.search=[];box.innerHTML='';
  if(!name)return;
  const list=BirdIndex.match(name,6).map(x=>x.name).filter(n=>n&&n.length<=42);
  if(!list.includes(name))list.unshift(name);
  t.search=Array.from(new Set(list)).slice(0,6);
  box.innerHTML=t.search.map((label,i)=>{
   const r=t.s.rows.find(k=>k.name===label);
   const guide=who(label);
   return row('trail:add,'+i,label,(r?'当前 '+r.n+' 只 · 再记一只':guide?'添加并记一只 · '+guide.scientific:'自填名称 · 添加并记一只'),'plus',guide&&birdPhoto(guide.scientific));
  }).join('');
 }
 function locate(f,i,focus=false){
  const row=f.body.querySelector('[data-tally="'+i+'"]');
  if(!row)return;
  if(focus)row.scrollIntoView({block:'nearest',behavior:Motion.less()?'instant':'smooth'});
  if(!Motion.less()&&row.animate)Motion.playEffect(row.querySelector('.trail-n'),[
   {transform:'translateY(5px)',opacity:.46},{transform:'translateY(-2px)',offset:.58},{transform:'none',opacity:1}],{duration:215,easing:'ease-out'});
 }
 function update(f,i,value,info,focus=false){
  const t=f.trail,s=t.s,rows=s.rows.slice(),before=rows[i]||info;
  if(!before||value<0||value>9999)return toast('请填写 0 至 9999');
  if(value>before.n&&s.day!==Creek.today()){
   rollover(f);f.body.scrollTop=0;
   return toast(listed(s).length?'已跨日，请先核对上一天的点数':'请点「沿用鸟名」开始今天的点数');
  }
  rows[i]={...before,...info,n:value,at:value?before.at||clock().slice(11):''};
  remember(f,{...s,rows});
  const el=f.body.querySelector('[data-tally="'+i+'"]');
  if(el&&!info){
   // Keep the + button mounted so fast taps stay on the same species.
   el.classList.toggle('logged',!!value);
   el.querySelector('.trail-minus').disabled=!value;
   el.querySelector('.trail-n').textContent=value;
   el.querySelector('.trail-n').setAttribute('aria-label',before.name+' 数量 '+value+'，点按编辑');
   el.querySelector('small').textContent=(before.goal?'目标 · ':'')+(before.note?'已写备注':rows[i].at?rows[i].at+' · 备注':'加备注');
  }else if(el)el.outerHTML=line(rows[i],i);
  else f.body.querySelector('.trail-lines').insertAdjacentHTML('beforeend',line(rows[i],i));
  if(!focus&&$('#trail-search')?.value)find(f,$('#trail-search').value);
  locate(f,i,focus);hit();
  return true;
 }
 function review(f){
  const t=f.trail;
  if(!listed(t.s).length||!save(f))return;
  t.mode='review';const s=t.s;
  f.el.querySelector('.trail-dock')?.remove();
  f.body.innerHTML='<section class="trail-summary"><small>核对本次记录　/　'+s.day+'</small>'+
   '<h2>'+listed(s).length+' 项 · '+total(s)+' 只</h2><span>'+esc(s.place||'未填地点')+'</span></section>'+
   '<p>仅保存有数量的鸟种。每项记录首次点数的北京时间，可在观察详情里编辑。</p>'+
   '<div class="box">'+listed(s).map(r=>row('trail:correct,'+s.rows.indexOf(r),r.name+' · '+r.n+' 只',r.at+(r.note?'　'+r.note:''),'edit',birdPhoto(r.latin))).join('')+'</div>'+
   '<small class="trail-guide">与当天已有的观察分开保存。暂存点数不会进入备份，保存后才会随观察备份。</small>'+
   btn('trail:finish','保存 '+listed(s).length+' 条观察到本机','primary top','check')+btn('trail:revise','继续点数','secondary top');
  f.body.scrollTop=0;
 }
 function finish(f){
  const t=f.trail,s=t.s;
  if(t.mode!=='review'||!listed(s).length||t.dirty||s!==data.outing)return;
  const prefix='walk-'+PaperKit.uid()+'-';
  const items=listed(s).map((r,i)=>({...fresh(),id:prefix+i,name:r.name,latin:r.latin,date:s.day,observedTime:r.at,place:s.place,note:r.note,quantity:r.n}));
  if(items.some(r=>byId(r.id)))return toast('编号冲突，请重试');
  if(items.length+records().length>10000)return toast('观察总数超过备份上限，请先整理记录');
  if(!patch({outing:null,records:items.concat(records())}))return;
  t.mode='done';hit(true);
  f.el.querySelector('[data-act="trail:discard"]').hidden=true;
  f.body.innerHTML='<section class="trail-summary trail-done">'+icon('check',40)+'<h2>已记下 '+total(s)+' 只鸟</h2>'+
   '<p>'+s.day+' · '+items.length+' 条观察已保存到本机</p></section>'+
   btn('trail:paper','将本次鸟单做成手帐','primary top','journal')+
   (s.day!==Creek.today()?btn('trail:newDay','只沿用鸟名和目标，开始今天','secondary top','tally'):'')+
   btn('trail:day','回到当天的观察','secondary top','calendar')+btn('fp:back','完成','secondary top');
  t.items=items;f.body.scrollTop=0;
 }
 function act(arg){
  const [key,v]=arg.split(','),i=+v;
  if(key==='open'||key==='plan')return open(key==='plan'&&page==='plan'?planForm():null);
  if(key==='more'||key==='less')return editCount(key==='more');
  const f=FieldPages.current(),t=f?.trail;if(!t)return;
  const s=t.s,r=s.rows[i];
  if(key==='newDay')return startToday(f);
  if(key==='resetDay'&&overlay.firstChild&&s.day!==Creek.today())return moveToday(f);
  if(t.mode==='done'){
   if(key==='planBack'){closeSheet();return FieldPages.pop();}
   if(key==='saveAndGo'){
    const v=planForm(),where=v.where.trim();
    if(!where||!v.date)return toast('请先返回清单补充地点和日期');
    const plan={...v,where},trips=[plan,...pastTrips().filter(p=>p.where!==where||p.date!==plan.date)].slice(0,20);
    if(!patch({plan,trips}))return;
    closeSheet();planBaseline=JSON.stringify(v);
    return act(t.afterPlan);
   }
   if(!['paper','day'].includes(key))return;
   if(page==='plan'&&changedPlan()){
    t.afterPlan=key;
    return sheet('保留清单的更改？','观察已经保存。继续前请先保存清单，或返回清单自行处理。',
     btn('trail:saveAndGo','保存清单并继续','primary')+btn('trail:planBack','返回出行清单','secondary top'));
   }
   const items=t.items;FieldPages.pop(true,true);
   if(key==='day')return Library.act('day,'+s.day);
   return Ledger.open(items,s.day);
  }
  if(key==='discard'){
   if(!data.outing&&!t.dirty)return FieldPages.pop();
   return sheet('放弃暂存的点数？','只清除此表，不影响已保存的观察、清单和识别草稿。',btn('trail:clear','放弃本次点数','danger'));
  }
  if(key==='clear'&&overlay.firstChild){
   if(!patch({outing:null}))return;
   t.dirty=false;closeSheet();return FieldPages.pop();
  }
  if(key==='revise')return board(f);
  if(key==='review')return review(f);
  if(key==='finish')return finish(f);
  if(key==='undo'&&t.past.length){
   remember(f,t.past.pop(),false);
   f.body.querySelector('.trail-lines').innerHTML=t.s.rows.map(line).join('');
   f.body.querySelector('.trail-sky button span').textContent=t.s.place||'填写地点';
   const field=$('#trail-search');
   if(field?.value)find(f,field.value);
   hit();return;
  }
  if(key==='where'){
   sheet('本次地点','只用文字，可留空。不会调用定位。','<input id="trail-place" maxlength="64" aria-label="地点">'+btn('trail:place','采用地点','primary top'));
   $('#trail-place').value=s.place;return;
  }
  if(key==='place'&&$('#trail-place')){
   const place=clean($('#trail-place').value,64);
   if(place!==s.place)remember(f,{...s,place});
   f.body.querySelector('.trail-sky button span').textContent=place||'填写地点';
   return closeSheet();
  }
  if(key==='add'){
   const name=t.search[i];if(!name)return;
   const found=s.rows.findIndex(a=>a.name===name),old=s.rows[found];
   if(!old&&s.rows.length>=max)return toast('每次最多 32 项，可先保存或移除不需要的行');
   const index=old?found:s.rows.length;
   if(!update(f,index,(old?.n||0)+1,old?null:item(name),true))return;
   const field=$('#trail-search');field.value='';field.blur();find(f,'');locate(f,index,true);return;
  }
  if(!r)return;
  if(key==='minus'||key==='plus')return update(f,i,r.n+(key==='plus'?1:-1));
  if(key==='note'||key==='correct'){
   sheet(r.name,'数量为 0 的行不会保存。','<label>本次共几只<input type="number" inputmode="numeric" id="trail-count" min="0" max="9999" value="'+r.n+'"></label>'+
    '<label>备注<textarea rows="2" id="trail-memo" maxlength="600" placeholder="觅食、停歇或飞行…"></textarea></label>'+
    btn('trail:change,'+i,'完成','primary top')+btn('trail:remove,'+i,'从表中移除','secondary top'));
   $('#trail-memo').value=r.note;$('#trail-count').select();return;
  }
  if(key==='remove'&&$('#trail-count')){
   remember(f,{...s,rows:s.rows.filter((_,j)=>j!==i)});
   closeSheet();board(f);toast('已移除，可点撤回');return;
  }
  if(key==='change'&&$('#trail-count')){
   const val=$('#trail-count').value,note=$('#trail-memo').value.trim();
   if(!/^\d{1,4}$/.test(val))return toast('请填写 0 至 9999');
   if(+val>r.n&&s.day!==Creek.today())return toast(listed(s).length?'请先核对并保存前一天的点数':'请返回，点「沿用鸟名」开始今天的点数');
   const reviewMode=t.mode==='review';
   if(reviewMode)board(f);
   const ok=update(f,i,+val,{note});
   closeSheet();
   if(ok&&reviewMode&&listed(t.s).length)review(f);
  }
 }
 return {act,continueRow,count,editor,number,valid,hit};
})();
