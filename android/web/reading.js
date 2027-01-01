'use strict';
// The received library has no write path into Studio or its undo history.
const Reading=(()=>{
 const P=PaperKit, shelf=()=>data.received||[], kind='bird-assistant-readonly-journal';
 let tab='local',filterText='',candidate=null,opened=null,source=null,stamp=0,zoom=false,task='';
 const cmd=(key,label,style='secondary',glyph)=>btn('bk:'+key,label,style,glyph);
 const command=(op,x='')=>native.book(op,typeof x==='string'?x:JSON.stringify(x));
 const validId=s=>/^[a-f0-9-]{36}$/.test(s);
 const check=ok=>{if(!ok)throw Error('这份手帐不完整，未收录。');};
 function pack(source,author,allowExport=false){
  const doc=P.portableJournal(P.copy(source)),paths=[],media=[];
  const clips=P.journalPages(doc).reduce((n,p)=>n+p.elements.filter(e=>e.media).length,0);
  if(clips>12)throw Error('音视频超过 12 段，请分册分享。');
  for(const asset of P.journalMedia(doc)){
   const path=asset.src;
   if(!/^(local\/[a-f0-9-]{36}\.(jpg|png|webp|mp4|mov|mp3|m4a|aac|wav|ogg)|[a-z0-9-]+\.(jpg|png)|\/journal\/assets\/papers\/[a-z-]+-(portrait|square|landscape)\.jpg)$/.test(path))throw Error('请先将手帐素材保存到本机。');
   let i=paths.indexOf(path);
   if(i<0){i=paths.push(path)-1;media.push({id:'media-'+i,extension:path.slice(path.lastIndexOf('.'))});}
   asset.src='bird-readonly:media-'+i;
  }
  if(paths.length>128)throw Error('单册素材不能超过 128 份。');
  const manifest={kind,version:doc.playback?3:clips?2:1,created:new Date().toISOString(),
   author:(author.trim()||'鸟友').replace(/[\x00-\x1f]/g,' ').slice(0,80),document:doc,media};
  if(new Blob([JSON.stringify(manifest)]).size>1048576)throw Error('整本目录超过 1 MB，请分册分享。');
  return {manifest,paths,allowExport};
 }
 function unpack(obj){
  const m=obj.manifest,id=obj.id;
  check(validId(id)&&m.kind===kind&&[1,2,3].includes(m.version)&&typeof m.author==='string'&&m.author.length<=80&&
   Number.isFinite(Date.parse(m.created))&&!m.document.editHistory&&P.validJournal(m.document)&&Array.isArray(m.media)&&m.media.length<=128);
  const doc=P.portableJournal(m.document),pages=P.journalPages(doc),used=new Set(),media=new Map();
  check(!doc.playback||m.version===3);
  check(Number.isInteger(doc.width)&&Number.isInteger(doc.height)&&doc.width*doc.height<=12000000);
  for(const a of m.media){
   check(/^media-[0-9]{1,3}$/.test(a.id)&&/^\.(jpg|png|webp|gif|bmp|heic|heif|mp4|mov|mp3|m4a|aac|wav|ogg)$/.test(a.extension));
   media.set('bird-readonly:'+a.id,a.id+a.extension);
  }
  let clips=0;
  for(const p of pages)for(const e of p.elements)if(e.media){
   check(m.version>=2&&media.has(e.src)&&media.get(e.src).endsWith('.'+e.media.format));clips++;
  }
  for(const a of P.journalMedia(doc)){
   check(media.has(a.src));
   used.add(a.src);a.src='reader/'+id+'/'+media.get(a.src);
  }
  check(clips<=12&&used.size===m.media.length);
  return {id,author:m.author,title:doc.title||'鸟友手帐',doc,pages:P.journalPages(doc),at:0,marks:[]};
 }
 function send(d){
  if(!d)return;
  source=d;
  sheet('分享整本',d.title+' · '+P.journalPages(d).length+' 页',
   '<div class="book-options">'+row('bk:file','发送整本文件','离线阅读，保留排版、绘画和音视频','share')+
   row('bk:prepare','在线共享','指定鸟友或群聊，可以停止共享','linkbook')+
   row('bk:discussion','发布到讨论','整本通过公开审核后才可附到帖子','chat')+'</div>');
 }
 function prepare(web){
  sheet(web?'准备在线版本':'整本文件 · 只读','请检查隐私。原始素材可能包含拍摄位置。音视频会分享完整原文件，包括静音或范围外的内容。'+(web?'上传后先仅自己可见，发给谁由你决定。':'对方能保存和转发，送达后不能撤回。'),
   '<label for="signature">文件署名</label><input id="signature" maxlength="80" value="'+esc(data.nick||'鸟友')+'">'+
   (web?'<label class="allow-file"><input type="checkbox" id="allowFile">允许对方保存独立副本</label><small>已存副本无法撤回。仅在线阅读也无法防止截图。</small>'+cmd('upload','确认上传','primary top','share'):
    '<div class="pairs top">'+cmd('save','另存文件','secondary','storage')+cmd('send','发送文件','primary','share')+'</div>')+
    '<p>在「手帐 → 鸟友手帐」可导入 .birdjournal 文件。</p>');
 }
 // Only accept fully verified local files. Existing copies keep their reading position.
 let batch=null,mode='all',paused=false;
 function abandonBatch(){
  if(batch)batch.fresh.forEach(b=>command('drop',b.id));
  batch=null;
 }
 function previewBatch(items){
  abandonBatch();
  const fresh=[],updates=new Map(),seen=new Map(shelf().filter(s=>s.digest).map(s=>[s.digest,s]));
  try{
   check(Array.isArray(items)&&items.length&&items.length<=60);
   for(const o of items){
    const b=unpack(o);
    check(/^[0-9a-f]{64}$/.test(o.digest)&&Number.isInteger(o.at)&&o.at>=0&&o.at<b.pages.length&&
     Array.isArray(o.marks)&&o.marks.every(i=>Number.isInteger(i)&&i>=0&&i<b.pages.length));
    let row=seen.get(o.digest);
    if(row){
     const old=updates.get(row.id)||row;
     const merged={...old,marks:[...new Set([...old.marks,...o.marks])],started:old.started||o.started,at:old.started?old.at:o.at};
     if(fresh.includes(row))Object.assign(row,merged);else updates.set(old.id,merged);
     command('drop',o.id);continue;
    }
    const cover=P.journalPageDocument(b.doc,b.doc.coverPageId);
    const art=(cover.elements.find(e=>e.type==='photo')||cover.backgroundImage||{}).src;
    row={id:o.id,title:b.title,author:b.author,total:b.pages.length,cover:art||'',at:o.at,marks:o.marks,
     started:o.started,trash:o.trash,digest:o.digest,date:dateNow()};
    fresh.push(row);seen.set(o.digest,row);
   }
   if(shelf().length+fresh.length>60)throw Error('合并后将超过 60 册。请先整理收到的副本。');
   sheet('恢复阅读资料','新增 '+fresh.length+' 册，合并 '+updates.size+' 册的书签。保留本机已有阅读位置，不改动手帐原稿。',
    '<div id="batch-review">'+items.map(o=>'<p>'+esc(o.manifest.document.title)+' · '+((o.manifest.document.pages||[]).length||1)+' 页'+(o.trash?' · 归档副本':'')+' · '+o.marks.length+' 个书签</p>').join('')+'</div>'+cmd('adoptBatch','确认合并','primary'));
   batch={fresh,updates};
  }catch(e){
   if(Array.isArray(items))items.forEach(o=>{if(o&&validId(o.id))command('drop',o.id);});
   toast(e.message||'阅读资料无效，没有添加任何副本。');
  }
 }
 function archiveForm(){
  if(!shelf().length)return toast('还没有离线收录的副本');
  sheet('备份阅读资料','导出选中的只读整本，合计最多 64 MiB。包含原始素材，请保管好文件。回收站需要单独勾选。',
   '<label class="allow-file"><input id="keep-progress" type="checkbox" checked>包含阅读位置和书签</label>'+
   '<div class="reed-books">'+shelf().map((b,i)=>'<label class="allow-file"><input type="checkbox" data-copy="'+i+'" '+(b.trash?'':'checked')+'><span>'+esc(b.title)+'<small>'+esc(b.author)+' · '+b.total+' 页'+(b.trash?' · 回收站':'')+'</small></span></label>').join('')+
   '</div>'+cmd('saveReading','保存 .birdreading 文件','primary top'));
 }
 function transfer(op,arg){
  if(task)return;
  task=op;paused=false;closeSheet();
  if(['read','download','upload','syncUp','syncDown'].includes(op)){
   sheet(op==='syncUp'?'上传私人原稿':op==='syncDown'?'恢复为新手帐':op==='upload'?'上传整本':'正在接收整本','正在确认权限并校验文件…','<progress id="bookProgress" max="100" value="0"></progress>'+cmd('pause','暂停传输','secondary top')+'<small>当前分块完成后暂停，最多两分钟。关闭将取消传输。</small>');
   $('#overlay [data-act="close"]').dataset.act='bk:cancel';
  }else if(op!=='pick'){busy=true;toast(op==='open'?'正在打开手帐…':'正在整理整本素材…');}
  try{command(op,arg);}catch{task='';busy=false;closeSheet();toast('此版本不支持整本手帐。');}
 }
 function cancel(){
  if(!['read','download','upload','syncUp','syncDown'].includes(task))return false;
  command('cancel');task='';closeSheet();toast('已停止传输');return true;
 }
 function result(type,value){
  if(type!=='bookProgress')$('#toast').textContent='';
  if(type==='bookProgress'){const p=$('#bookProgress');if(p)p.value=Number(value);return;}
  if(type==='bookError'){abandonBatch();candidate=null;if($('#bookProgress'))closeSheet();task='';busy=false;if(value)toast(value);return;}
  const previous=task;task='';busy=false;
  if($('#bookProgress'))closeSheet();
  if(type==='bookBatch'&&previous==='pick')return previewBatch(JSON.parse(value));
  if(type==='bookBatchStored'&&previous==='commitBatch'&&batch){
   const {fresh,updates}=batch;batch=null;
   if(!patch({received:[...fresh,...shelf().map(s=>updates.get(s.id)||s)]})){
    fresh.forEach(b=>command('delete',b.id));return;
   }
   tab='local';mode='all';filterText='';render();toast('已合并阅读资料 · 新增 '+fresh.length+' 册');return;
  }
  if(type==='bookSynced'||type==='bookRestored')return PrivateBooks.result(type,JSON.parse(value),previous);
  if(type==='bookStored'){
   if(!candidate||candidate.id!==value)return;
   const b=candidate;candidate=null;
   if(page==='receivedRead'){leave();historyStack=historyStack.filter(([p])=>p!=='received');page='received';}
   if(!patch({received:[b,...shelf()]})){command('delete',b.id);return;}
   tab='local';mode='all';filterText='';
   if(page==='received')render();else go('received');
   toast('已收录到鸟友手帐');return;
  }
  let id;
  try{
   const obj=JSON.parse(value);id=obj.id;
   if(type==='bookUploaded'){if(previous==='upload')OnlineBooks.manage(obj);return;}
   if((type==='bookOnline'||obj.remote)&&(!SocialUI.own()||!['read','download'].includes(previous))){if(validId(id))command('drop',id);return;}
   const b=unpack(obj);
   if(type==='bookImport'){
    if(shelf().length>=60)throw Error('本机收录已达 60 册，请先整理。');
    const cover=P.journalPageDocument(b.doc,b.doc.coverPageId);
    const art=(cover.elements.find(e=>e.type==='photo')||cover.backgroundImage||{}).src;
    candidate={id,title:b.title,author:b.author,total:b.pages.length,cover:art||'',at:0,marks:[],date:dateNow()};
    task='commit';busy=true;command('commit',id);return;
   }
   const row=shelf().find(s=>s.id===id);
   if(type==='bookOpened')check(row);
   if(row){b.at=Math.max(0,Math.min(row.at,b.pages.length-1));b.marks=row.marks||[];}
   else b.remote=obj.remote;
   opened=b;zoom=false;go('receivedRead');if(b.remote)OnlineBooks.watch(b.remote);
  }catch(e){
   if(validId(id)&&type!=='bookOpened')command('drop',id);
   toast('无法读取此文件，请确认格式、素材和本机空间。');
  }
 }
 function save(id,change){
  return patch({received:shelf().map(s=>s.id===id?{...s,...change}:s)});
 }
 function rows(){
  if(tab==='online')return OnlineBooks.list();
  const items=shelf().filter(s=>!!s.trash===(tab==='trash')&&(mode==='all'||mode==='marks'&&s.marks.length||mode==='started'&&s.started&&s.at+1<s.total||mode==='new'&&!s.started)&&(s.title+s.author).toLowerCase().includes(filterText.toLowerCase()));
  return items.length?items.map(s=>
   '<div class="received-row"><button data-act="bk:open,'+s.id+'"><span class="received-cover">'+
    (s.cover?'<img loading="lazy" decoding="async" src="'+esc(s.cover)+'" alt="">':icon('leaf',30))+'</span><span class="read-info"><b>'+esc(s.title)+'</b><small>'+
    esc(s.author||'未署名')+' · '+esc(s.date)+'</small><small>'+ (s.started?'已读 '+(s.at+1)+' / ':'共 ')+s.total+' 页'+(s.marks.length?' · 书签 '+s.marks.length:'')+'</small>'+
    '<progress max="'+s.total+'" value="'+(s.started?s.at+1:0)+'"></progress></span></button>'+circle('bk:options,'+s.id,'dots','管理手帐')+'</div>').join(''):
    empty('journal',filterText||mode!=='all'?'没有匹配的手帐':tab==='trash'?'回收站为空':'还没有收到的手帐',mode!=='all'?'试试其他筛选条件。':tab==='local'&&!filterText?'选择鸟友发来的 .birdjournal 或 .birdreading 文件，随时离线阅读。':'',tab==='local'&&!filterText?cmd('pick','导入鸟友文件','primary','inbook'):'');
 }
 function screen(){
  return bar('鸟友手帐',circle('bk:pick','inbook','导入鸟友文件')+(tab==='online'?circle('netbook:refresh','refresh','刷新'):circle('bk:search','search','查找手帐')))+
   '<div class="received-scene"></div><div class="received-tabs">'+[['local','收到的'],['online','在线'],['trash','回收站']].map(([t,label])=>cmd(t,label,t===tab?'current':'')).join('')+
   '</div>'+(tab==='online'?'':'<div class="reed-chips">'+[['all','全部'],['started','在读'],['marks','有书签'],['new','未读']].map(([k,v])=>cmd('filter,'+k,v,mode===k?'current':'')).join('')+cmd('backup','备份','','storage')+'</div>')+'<div id="read-query"></div><div id="reading-list">'+rows()+'</div>';
 }
 function reader(){
  const b=opened,i=b.at,p=b.pages[i],on=b.marks.includes(i);
  return bar('只读手帐',circle('bk:mark','mark',on?'取消书签':'添加书签',on)+cmd('contents','目录',''))+
   '<h1 class="received-title">'+esc(b.title)+'</h1><small class="received-by">'+esc(b.author)+' · '+(b.remote?'在线共享':'离线副本')+'</small>'+
   '<div class="read-frame'+(zoom?' large':'')+'"><div style="width:'+Math.round(100*b.doc.width/b.doc.height)+'px;--ratio:'+b.doc.width/b.doc.height+'">'+
   paperFace('reading-paper',b.doc.width,b.doc.height)+'</div></div><div id="read-error" role="status"></div>'+
   '<div class="page-turn">'+circle('bk:prev','back','上一页')+cmd('contents',(i+1)+' / '+b.pages.length,'')+circle('bk:next','right','下一页')+'</div>'+
   '<div class="read-tools">'+cmd('zoom',zoom?'全页':'放大','','expand')+(b.remote?cmd('control','在线权限','','lock'):'')+'</div>'+
   BookMix.entry(b.doc,i,'reader-'+b.id)+
   p.elements.map((e,j)=>e.media?row('bk:play,'+j,'播放'+P.clipLabel(e.type,e.media),partTitle(e.media),'forward'):'').join('');
 }
 function leave(){
  if(opened)BookMix.reset();
  root.classList.remove('book-blocked');
  stamp++;
  if(opened&&opened.remote){command('drop',opened.id);OnlineBooks.unwatch();}
  opened=null;zoom=false;P.clearImages();
 }
 async function paint(){
  const face=$('#reading-paper'),b=opened;if(!face||!b)return;
  const ticket=++stamp,i=b.at;
  const arrows=$('.page-turn').querySelectorAll('.round');
  arrows[0].disabled=!i;arrows[1].disabled=i+1===b.pages.length;
  let start;
  face.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null;};
  face.ontouchcancel=()=>{start=null;};
  face.ontouchend=e=>{
   if(zoom||!start)return;
   const end=e.changedTouches[0],dx=end.clientX-start.clientX;
   if(Math.abs(dx)>Math.max(36,face.clientWidth*.13)&&Math.abs(dx)>1.4*Math.abs(end.clientY-start.clientY))turn(i+(dx>0?-1:1));
  };
  const buf=document.createElement('canvas');buf.width=b.doc.width;buf.height=b.doc.height;
  try{
   await P.renderJournal(buf,P.journalPageDocument(b.doc,b.pages[i].id));
   if(ticket!==stamp||!face.isConnected)return;
   await showPaper(face,buf);
   face.dataset.ready='yes';
   if(!b.remote&&ticket===stamp)save(b.id,{at:i,started:true});
  }catch{if(ticket===stamp)$('#read-error').textContent='未能完整绘制，请检查文件素材。';}
  finally{buf.width=1;}
 }
 function turn(i){
  if(i<0||i>=opened.pages.length||i===opened.at)return;
  const delta=i-opened.at;
  zoom=false;opened.at=i;glidePaper('#reading-paper',delta);
 }
 function contents(){
  sheet('目录与书签',opened.pages.length+' 页','<input id="book-find" type="search" placeholder="查找文字或标题"><div id="toc"></div>');
  const find=$('#book-find');
  const update=()=>$('#toc').innerHTML=opened.pages.map((p,i)=>{
   const label=p.elements.map(e=>[e.title,e.text].filter(Boolean).join(' ')).join(' ').trim();
   if(!label.includes(find.value.trim()))return '';
   return row('bk:jump,'+i,'第 '+(i+1)+' 页'+(opened.marks.includes(i)?' · 已标记':''),label.slice(0,50)||'图画页',opened.marks.includes(i)?'mark':'paper');
  }).join('')||'<p>未找到相关内容</p>';
  find.oninput=update;update();
 }
 function act(arg){
  const [op,id]=arg.split(','),s=shelf().find(o=>o.id===id);
  if(op==='cancel')return cancel();
  if(op==='pause'&&$('#bookProgress')){
   paused=!paused;command(paused?'pause':'resume');
   $('[data-act="bk:pause"]').textContent=paused?'继续传输':'暂停传输';return;
  }
  if(op==='filter'){mode=id;filterText='';render();return;}
  if(op==='backup')return archiveForm();
  if(op==='saveReading'){
   const books=Array.from(document.querySelectorAll('[data-copy]:checked'),el=>shelf()[Number(el.dataset.copy)]);
   if(!books.length)return toast('请至少选择一本手帐');
   return transfer('readingSave',{books,progress:$('#keep-progress').checked});
  }
  if(op==='adoptBatch'&&batch){
   $('#batch-review').removeAttribute('id');
   return transfer('commitBatch',batch.fresh.map(b=>b.id));
  }
  if(op==='save'||op==='send'||op==='upload'){
   try{return transfer(op,pack(source,$('#signature').value,!!$('#allowFile')&&$('#allowFile').checked));}
   catch(e){return toast(e.message);}
  }
  closeSheet();
  switch(op){
   case 'share':return send(Deck.current());
   case 'file':return prepare(false);
   case 'discussion':return OnlineBooks.discuss(()=>prepare(true));
   case 'prepare':return OnlineBooks.connected(()=>prepare(true));
   case 'shelf':mode='all';filterText='';tab='local';return go('received');
   case 'local':case 'trash':case 'online':mode='all';filterText='';tab=op;render();if(op==='online')OnlineBooks.refresh();return;
   case 'pick':return transfer('pick');
   case 'search':{
    const host=$('#read-query');
    if(host.firstChild){host.innerHTML='';filterText='';$('#reading-list').innerHTML=rows();return;}
    host.innerHTML='<input type="search" placeholder="搜索标题、署名" aria-label="搜索鸟友手帐">';
    const input=host.firstChild;input.focus();
    input.oninput=()=>{filterText=input.value.trim();$('#reading-list').innerHTML=rows();};return;
   }
   case 'open':if(s)return transfer('open',id);return;
   case 'options':if(s)return sheet(s.title,'只管理收到的副本，不影响作者原稿。',s.trash?
    cmd('restore,'+id,'移回收录','primary')+cmd('forget,'+id,'永久删除','danger top'):cmd('trashIt,'+id,'移到回收站','danger'));return;
   case 'restore':case 'trashIt':if(s&&save(id,{trash:op==='trashIt'}))render();return;
   case 'forget':if(s)return sheet('永久删除这份副本？',s.title,cmd('erase,'+id,'确认删除','danger'));return;
   case 'erase':if(s&&s.trash&&patch({received:shelf().filter(o=>o.id!==id)})){command('delete',id);render();}return;
   case 'contents':return contents();
   case 'control':return OnlineBooks.manage(opened.remote);
   case 'prev':case 'next':return turn(opened.at+(op==='next'?1:-1));
   case 'jump':return turn(Number(id));
   case 'mark':{
    const b=opened,i=b.at,marks=b.marks.includes(i)?b.marks.filter(j=>j!==i):b.marks.concat(i);
    if(b.remote||save(b.id,{marks})){b.marks=marks;render(scrollY);if(b.remote)toast('在线书签仅本次阅读有效');}return;
   }
   case 'zoom':zoom=!zoom;$('.read-frame').classList.toggle('large',zoom);$('.read-tools span').textContent=zoom?'全页':'放大';return;
   case 'play':{
    const e=opened.pages[opened.at].elements[Number(id)];if(e&&e.media)BookMix.direct(e);return;
   }
  }
 }
 function reset(){
  if(opened&&opened.remote)leave();
  if(['read','download','upload','syncUp','syncDown'].includes(task))cancel();
  source=null;OnlineBooks.reset();PrivateBooks.reset();
 }
 function done(){if(['send','save','readingSave'].includes(task))task='';}
 Object.assign(paths,{inbook:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',linkbook:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2'});
 return {abandonBatch,act,screen,reader,paint,pack,unpack,send,transfer,leave,reset,result,cancel,done,online:()=>tab==='online'};
})();
