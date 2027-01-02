'use strict';
// Restore only missing IDs. Never import an untrusted archive into the rendering model.
const Shelf=(()=>{
 paths.toDevice='M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5';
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
  const stats=prior?'<div class="copy-stats">'+[['records','观察'],['books','手帐'],['memos','笔记']].map(([k,label])=>'<div><b>'+prior[k].length+'</b>'+label+'</div>').join('')+'</div>':'';
  sheet('本机备份',prior?'最近备份　'+prior.time:'尚未在本机创建备份',
   stats+'<div class="box">'+row('shelf:write',prior?'更新本机备份':'创建本机备份','观察、手帐、笔记、收藏与出行','storage')+
   (prior?row('shelf:merge','恢复缺少的内容','保留已有修改','rewind'):'')+'</div>'+
   '<div class="zip-actions">'+(prior?btn('shelf:export','导出 ZIP','secondary','share'):'')+
   btn('shelf:import','导入存档','secondary','toDevice')+'</div>'+
   '<p>不同版本若分开安装，本机资料互不相通。请在旧版创建或更新备份，导出 ZIP 后在这里导入。核对手帐和录音前，请保留旧版和所有原件。</p>'+
   (prior?btn('shelf:forget','移除本机备份','erase-copy'):''));
  $('.sheet').classList.add('local-copy');
 }
 function snapshot(){
  return {format:1,time:dateNow()+' '+new Date().toTimeString().slice(0,5),records:records(),books:data.books||[],memoFolders:data.memoFolders||[],memos:(data.memos||[]).filter(n=>!n.removed),stars:data.stars,plan:data.plan,trips:pastTrips(),places:data.places||[]};
 }
 function writeCopy(){
  const s=snapshot();
  if(!native.shelfWrite||!native.shelfWrite(JSON.stringify(s)))return toast('备份失败，检查空间和素材是否完整。');
  panel();toast('本机备份已更新');
 }
 function diff(source=prior){
  const change={};let count=0;
  for(const k of ['records','books','memos']){
   const present=data[k]||[],ids=new Set(present.map(n=>n.id));
   if(k==='books')for(const entry of Originals.bin())ids.add(entry.book.id);
   const add=source[k].filter(n=>!ids.has(n.id));
   change[k]=present.concat(add);count+=add.length;
  }
  if(Array.isArray(source.memoFolders)){
   const local=data.memoFolders||[];
   change.memoFolders=Array.from(new Set([...local,...source.memoFolders])).slice(0,32);
   count+=Math.max(0,change.memoFolders.length-local.length);
  }
  if(Array.isArray(source.places)){
   const local=data.places||[],merged=PrivateBooks.merge(local,source.places);
   change.places=merged.slice(0,150);count+=change.places.length-local.length;
  }
  change.stars=Array.from(new Set([...data.stars,...source.stars]));
  count+=change.stars.length-data.stars.length;
  if(!data.plan&&source.plan){change.plan=source.plan;count++;}
  if(Array.isArray(source.trips)){
   const previous=pastTrips(),unique=previous.slice();
   for(const t of source.trips)if(t&&typeof t.where==='string'&&typeof t.date==='string'&&unique.length<20&&
     !unique.some(p=>p.where===t.where&&p.date===t.date))unique.push(t);
   if(unique.length>previous.length){change.trips=unique;count+=unique.length-previous.length;}
  }
  return {change,count};
 }
 function result(type,value){
  if(type==='archiveReady')return Transfer.ready(value,diff);
  if(type==='shelfDone')return Volumes.done(value);
  if(!$('#scanning'))return;
  if(!value)return $('#scanning').textContent='检查未完成，请重试。';
  const {missing,photos}=JSON.parse(value);found=photos;
  const problems=[];
  lost=records().filter(r=>missing.includes(r.photo));choice=null;
  const absent=new Set(missing);
  for(const n of data.memos||[])if((n.attachments||[]).some(a=>[a.src,a.original,a.media&&a.media.poster].some(p=>absent.has(p))))
   problems.push((n.removed?'笔记回收站':'随手记')+' · '+(n.title||n.date||'未命名'));
  for(const r of records())if(r.clip&&absent.has(r.clip.src))problems.push('观察原件 · '+r.name);
  for(const r of records())if(r.sound&&absent.has(r.sound.src))problems.push('观察录音 · '+r.name);
  for(const b of data.books||[])if(PaperKit.journalMedia(b).some(e=>missing.includes(e.src)))problems.push('手帐 · '+b.title);
  for(const e of Originals.bin())if(PaperKit.journalMedia(e.book).some(m=>missing.includes(m.src)))problems.push('原稿回收站 · '+e.book.title);
  sheet('本机素材检查','缺少 '+missing.length+' 个文件。找到 '+found.length+' 张未关联照片，最多显示最近 24 张。'+(found.length?'可逐张恢复为草稿。未关联的照片可能在 24 小时后自动清理。':''),
   lost.map((r,i)=>found.length?row('shelf:match,'+i,r.name||'未命名观察',(r.date||'')+' · 选择照片补回','photo'):'<p>观察 · '+esc(r.name)+'</p>').join('')+
   problems.map(t=>'<p>'+esc(t)+'</p>').join('')+
   (data.draft&&photos.length?'<p>请先完成现有草稿。</p>':'')+photos.map((n,i)=>row('shelf:peek,'+i,'查看未关联照片',n.width+' × '+n.height+' · 恢复或稍后处理','',n.photo)+
    (data.draft?'':btn('shelf:recover,'+i,'恢复为观察草稿','secondary top'))).join(''));
 }
 function actLocal(token){
  const [k,id]=token.split(',');
  switch(k){
   case 'book':return Transfer.selectBook(Number(id));
   case 'select':return Transfer.toggle(id);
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
   case 'panel':Volumes.dismiss();return panel();
   case 'write':return prior?sheet('更新备份？','仅保留最新一份。之前备份中独有的内容将不再保留。',btn('shelf:replace','更新备份')):writeCopy();
   case 'replace':return writeCopy();
   case 'merge':{
    const n=diff().count;
    if(!n)return toast('没有缺少的内容');
    return sheet('恢复 '+n+' 项内容？','只补回缺少的项目。已有记录、相同编号的修改和回收站中的笔记会保留。',btn('shelf:restore','确认恢复'));
   }
   case 'restore':if(patch(diff().change)){closeSheet();render();toast('已恢复缺少的内容');}return;
   case 'export':return Volumes.start(prior,snapshot);
   case 'import':return sheet('从存档补回','支持安卓 ZIP 和小程序 BIRDBK01 备份。将先核对项目，再由你决定是否导入。单个文件上限 64 MB，存档与展开后内容各不超过 256 MB。',btn('shelf:pickZip','选择备份文件'));
   case 'pickZip':
    if(!native.archivePick)return toast('请使用支持导入的安卓版本');
    sheet('核对存档','正在检查文件与媒体。','<span id="await-zip"></span>');
    return native.archivePick();
   case 'adopt':return Transfer.accept();
   case 'zip':return Volumes.write(Number(id));
   case 'forget':return sheet('移除备份？','当前内容不变。备份独有的内容将无法恢复。',btn('shelf:erase','移除备份','danger'));
   case 'erase':if(native.shelfWrite('')){prior=null;closeSheet();toast('已移除本机备份');}else toast('移除失败');return;
   case 'scan':sheet('本机素材检查','检查手帐、观察、笔记及备份引用的本机文件。','<p id="scanning">检查中…</p>');return native.shelfScan?native.shelfScan():result('shelfScan','');
   case 'peek':{
    const f=found[id];if(!f)return;
    return sheet('确认要找的照片','仅凭文件无法确定来源。核对后可保留到本机识别工作台，稍后再辨认。',
     '<img class="repair-preview" src="'+esc(f.photo)+'" alt="未关联的照片">'+
     btn('shelf:defer,'+id,'稍后处理 · 放入识别工作台','primary top')+
     (data.draft?'':btn('shelf:recover,'+id,'恢复为观察草稿','secondary top'))+btn('shelf:scan','返回检查结果','secondary top'));
   }
   case 'defer':{
    const f=found[id];if(!f)return;
    if(FieldSession.defer({photo:f.photo,width:f.width,height:f.height,date:'',recovered:true})){
     found=[];closeSheet();FieldSession.act('tray');
    }
    return;
   }
   case 'recover':{
    if(data.draft)return toast('请先完成现有草稿');
    const n=found[id];if(!n)return;
    if(patch({draft:{...fresh(),date:'',photo:n.photo,width:n.width,height:n.height}})){closeSheet();go('edit');}
   }
  }
 }
 return {act:actLocal,result,snapshot,diff};
})();
