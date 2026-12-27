'use strict';
// Restore only missing IDs. Never import an untrusted archive into the rendering model.
const Shelf=(()=>{
 let found=[],prior,lost=[],choice=null;
 function read(){
  const text=native.shelfRead&&native.shelfRead();
  if(!text||text==='null')return null;
  const s=JSON.parse(text);
  if(s.format!==1||!Array.isArray(s.records)||!PaperKit.validJournalCollection(s.books)||!Array.isArray(s.memos))throw Error();
  return s;
 }
 function panel(){
  try{prior=read();}catch{return toast('备份无法读取，已保留原文件。');}
  const counts=prior?prior.time+' · '+prior.records.length+' 条观察 · '+prior.books.length+' 册手帐 · '+prior.memos.length+' 条笔记':'尚无备份';
  sheet('本机备份','备份保留观察、手帐、随手记、收藏鸟种、收藏地点和出行清单。与原件共用本机素材，清除应用数据或卸载会同时移除备份。',
   '<section class="panel summary-card"><b>'+esc(counts)+'</b></section>'+
   btn('shelf:write',prior?'更新本机备份':'创建本机备份','primary top','storage')+
   (prior?btn('shelf:merge','恢复缺少的内容','secondary top')+btn('shelf:export','导出 ZIP 存档','secondary top','share')+btn('shelf:forget','移除本机备份','danger top'):''));
 }
 function writeCopy(){
  const s={format:1,time:dateNow()+' '+new Date().toTimeString().slice(0,5),records:records(),books:data.books||[],memos:(data.memos||[]).filter(n=>!n.removed),stars:data.stars,plan:data.plan,trips:pastTrips(),places:data.places||[]};
  if(!native.shelfWrite||!native.shelfWrite(JSON.stringify(s)))return toast('备份失败，检查空间和素材是否完整。');
  panel();toast('本机备份已更新');
 }
 function diff(){
  const change={};let count=0;
  for(const k of ['records','books','memos']){
   const present=data[k]||[],ids=new Set(present.map(n=>n.id));
   const add=prior[k].filter(n=>!ids.has(n.id));
   change[k]=present.concat(add);count+=add.length;
  }
  if(Array.isArray(prior.places)){
   const local=data.places||[],merged=PrivateBooks.merge(local,prior.places);
   change.places=merged.slice(0,150);count+=change.places.length-local.length;
  }
  change.stars=Array.from(new Set([...data.stars,...prior.stars]));
  count+=change.stars.length-data.stars.length;
  if(!data.plan&&prior.plan){change.plan=prior.plan;count++;}
  if(Array.isArray(prior.trips)){
   const previous=pastTrips(),unique=previous.slice();
   for(const t of prior.trips)if(t&&typeof t.where==='string'&&typeof t.date==='string'&&unique.length<20&&
     !unique.some(p=>p.where===t.where&&p.date===t.date))unique.push(t);
   if(unique.length>previous.length){change.trips=unique;count+=unique.length-previous.length;}
  }
  return {change,count};
 }
 function result(type,value){
  if(type==='shelfDone')return toast(value==='saved'?'ZIP 存档已导出':value==='cancel'?'已取消导出':'导出失败，请检查素材和保存位置');
  if(!$('#scanning'))return;
  if(!value)return $('#scanning').textContent='检查未完成，请重试。';
  const {missing,photos}=JSON.parse(value);found=photos;
  const problems=[];
  lost=records().filter(r=>missing.includes(r.photo));choice=null;
  for(const b of data.books||[])if(PaperKit.journalMedia(b).some(e=>missing.includes(e.src)))problems.push('手帐 · '+b.title);
  sheet('本机素材检查','缺少 '+missing.length+' 个文件。找到 '+found.length+' 张未关联照片，最多显示最近 24 张。'+(found.length?'可逐张恢复为草稿。未关联的照片可能在 24 小时后自动清理。':''),
   lost.map((r,i)=>found.length?row('shelf:match,'+i,r.name||'未命名观察',(r.date||'')+' · 选择照片补回','photo'):'<p>观察 · '+esc(r.name)+'</p>').join('')+
   problems.map(t=>'<p>'+esc(t)+'</p>').join('')+
   (data.draft&&photos.length?'<p>请先完成现有草稿。</p>':'')+photos.map((n,i)=>row('shelf:recover,'+i,'恢复为观察草稿',n.width+' × '+n.height,'',n.photo)).join(''));
 }
 function actLocal(token){
  const [k,id]=token.split(',');
  switch(k){
   case 'forum':case 'prune':{
    const audit=SocialUI.inspectDrafts(k==='prune');
    if(!audit)return toast('暂时无法读取附件状态。');
    const {rows,bytes,missing,removed}=audit;
    sheet('讨论附件检查','仅检查本次连接中的草稿，断开连接后不保留附件。不会改动已发送的内容。',
     '<div class="vault-summary"><div><small>可用附件</small><strong>'+rows.reduce((s,r)=>s+r.count-r.lost,0)+' 份</strong></div><div><small>临时空间</small><strong>'+(bytes/1048576).toFixed(1)+' MB</strong></div></div>'+
     (rows.length?'<div class="box">'+rows.map(r=>'<div class="usage-row"><b>'+r.label+'草稿</b><span>'+r.count+' 份 · '+(r.lost?'缺少 '+r.lost+' 份':'完整')+'</span></div>').join('')+'</div>':'<p>当前没有带附件的草稿。</p>')+
     (missing?btn('shelf:askPrune','处理 '+missing+' 份失效附件','secondary top'):''));
    if(removed)toast('已移除 '+removed+' 处失效引用，正文已保留');return;
   }
   case 'askPrune':return sheet('移除失效引用？','保留有效素材和文字。正在发送的草稿会跳过。',btn('shelf:prune','只移除失效引用','danger'));
   case 'match':{
    const r=lost[id];if(!r)return;
    choice={r};
    return sheet('补回「'+(r.name||'观察')+'」的照片','根据预览选择原照片。只修改这一条观察。', '<div class="repair-grid">'+found.map((f,i)=>'<button data-act="shelf:attach,'+i+'"><img src="'+esc(f.photo)+'" alt=""><small>'+f.width+' × '+f.height+'</small></button>').join('')+'</div>');
   }
   case 'attach':{
    const f=found[id];if(!choice||!f)return;choice.f=f;
    return sheet('确认关联这张照片？','「'+(choice.r.name||'观察')+'」的文字、日期和位置会保留。','<img class="repair-preview" src="'+esc(f.photo)+'" alt="">'+btn('shelf:link','补回观察照片','primary top'));
   }
   case 'link':{
    if(!choice||!choice.f||!records().includes(choice.r))return;
    const {r,f}=choice;
    if(patch({records:records().map(v=>v===r?{...v,photo:f.photo,width:f.width,height:f.height}:v)})){
     choice=null;closeSheet();render();toast('照片已补回');
    }return;
   }
   case 'panel':return panel();
   case 'write':return prior?sheet('更新备份？','仅保留最新一份。之前备份中独有的内容将不再保留。',btn('shelf:replace','更新备份')):writeCopy();
   case 'replace':return writeCopy();
   case 'merge':{
    const n=diff().count;
    if(!n)return toast('没有缺少的内容');
    return sheet('恢复 '+n+' 项内容？','只补回缺少的项目。已有记录、相同编号的修改和回收站中的笔记会保留。',btn('shelf:restore','确认恢复'));
   }
   case 'restore':if(patch(diff().change)){closeSheet();render();toast('已恢复缺少的内容');}return;
   case 'export':return sheet('导出到文件','存档包含本机照片、媒体、文字和地点，未加密。请保存在可信位置。ZIP 供留存，不支持直接导入应用。',btn('shelf:zip','选择保存位置'));
   case 'zip':closeSheet();return native.shelfExport();
   case 'forget':return sheet('移除备份？','当前内容不变。备份独有的内容将无法恢复。',btn('shelf:erase','移除备份','danger'));
   case 'erase':if(native.shelfWrite('')){prior=null;closeSheet();toast('已移除本机备份');}else toast('移除失败');return;
   case 'scan':sheet('本机素材检查','检查手帐、观察和备份引用的本机文件。','<p id="scanning">检查中…</p>');return native.shelfScan?native.shelfScan():result('shelfScan','');
   case 'recover':{
    if(data.draft)return toast('请先完成现有草稿');
    const n=found[id];if(!n)return;
    if(patch({draft:{...fresh(),photo:n.photo,width:n.width,height:n.height}})){closeSheet();go('edit');}
   }
  }
 }
 return {act:actLocal,result};
})();
