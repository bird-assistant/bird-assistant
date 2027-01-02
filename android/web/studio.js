'use strict';
// PaperKit is built from the mini program. A saved observation and a book may
// reference the same photo. Reclaim a file only after its last owner is gone.
// Share the original asset. Only playback preferences travel in the document.
function playJournalPart(e,m=e.media){
 if(native.playSegment)native.playSegment(e.src,e.type==='video',Math.round(m.start*1000),Math.round(m.end*1000),!!m.loop,!!m.muted);
 else native.play(e.src,e.type==='video');
}
function partTitle(m){
 return [m.title,m.loop?'循环':'',m.muted?'静音':''].filter(Boolean).join(' · ');
}
const Studio=(()=>{
 const P=PaperKit, clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
 const books=()=>data.books||[];
 const sel=()=>doc.elements.find(e=>e.id===selected);
 let pendingPage='',stripOffset=0;
 let doc,selected='',past=[],future=[],touched=new Set(),tool='',color='#214b40',weight=7,softness=.5;
 let ticket=0,working=false,queued=false,assetJob='',albumSelection=[],startForm;
 const ratioList=['3:4','1:1','4:3'],styleList=['nature','magazine','minimal'];
 const b=(action,label,css='secondary',ico)=>btn('sd:'+action,label,css,ico);
 const chip=(action,label,on=false)=>b(action,label,'chip'+(on?' on':''));
 const grid=s=>'<div class="kit-grid">'+s+'</div>';
 const pair=s=>'<div class="pairs top">'+s+'</div>';
 const photoAssets=()=>records().filter(r=>r.photo);
 const mediaFiles=d=>P.journalMedia(d).map(e=>e.src).filter(Boolean);
 function files(){
  return new Set(records().reduce((a,r)=>{a.push(...RecordPhoto.sources(r));if(r.sound)a.push(r.sound.src);return a;},[]).concat((data.reviewQueue||[]).map(x=>x.photo),Notebook.files(),...(data.wechatPosts||[]).map(p=>p.images.map(img=>img.src)),RecordPhoto.sources(data.draft),data.draft&&data.draft.sound&&data.draft.sound.src,...Look.files(data.look),...books().map(mediaFiles),...Originals.bin().map(e=>mediaFiles(e.book))).filter(Boolean));
 }
 function release(paths){
  const keep=files();
  for(const path of new Set(paths))if(path&&path.startsWith('local/')&&!keep.has(path))native.remove(path);
 }
 function finish(){
  pendingPage='';stripOffset=0;resetView();ticket++;release(touched);touched.clear();P.clearImages();past=[];future=[];selected='';tool='';assetJob='';doc=null;
 }
 function updateBook(){
  P.syncJournalPages(doc);
  doc.updatedAt=new Date().toISOString();
  if(!P.validJournal(doc)){toast('这次调整超出页面限制，已保留上一版。');return false;}
  const copy=P.copy(doc);
  if(!patch({books:[copy,...books().filter(d=>d.id!==doc.id)]}))return false;
  mediaFiles(doc).forEach(p=>touched.add(p));
  return true;
 }
 const snapshot=()=>P.snapshot(doc,selected);
 function restore(s){doc=s.document;selected=s.selected;}
 function commit(before){
  if(P.journalFingerprint(before.document)===P.journalFingerprint(doc))return true;
  if(!updateBook()){restore(before);return false;}
  past.push(before);future=[];
  if(past.length>30)past.shift();
  return true;
 }
 function change(fn){
  const old=snapshot();
  try{fn();commit(old);}catch(e){restore(old);toast(e.message);}
  if(!tool&&sel())inspector='item';
  if(page==='studio'&&$('#artboard')&&old.document.ratio===doc.ratio&&old.document.coverPageId===doc.coverPageId&&
     old.document.activePageId===doc.activePageId&&old.document.title===doc.title&&(old.document.pages||[old.document]).length===count()){
   context();draw();
  }else render();
 }
 function replay(from,to){
  if(!from.length)return;
  const old=snapshot();restore(from.pop());
  if(updateBook())to.push(old);
  else{from.push(snapshot());restore(old);}
  if(!tool)inspector=sel()?'item':'page';
  render();
 }
 function adopt(book){
  if(!P.validJournal(book)||books().some(x=>x.id===book.id))return toast('无法建立副本，请重新生成');
  if(!patch({books:[P.copy(book),...books()]}))return false;
  FieldPages.pop(true,true);launch(book,'studio');return true;
 }
 function launch(book,mode){
  pendingPage='';stripOffset=0;
  finish();Deck.select(book.id);doc=P.copy(book);
  if(mode==='readBook'&&doc.version===2)doc=P.switchJournalPage(doc,doc.coverPageId);
  mediaFiles(doc).forEach(p=>touched.add(p));
  go(mode);
 }
 let picks=[];
 function cancelPicks(){
  if(!$('#bookTitle'))return;
  release(picks.map(r=>r.photo));picks=[];albumSelection=[];startForm=null;
  if(assetJob==='start')assetJob='';
 }
 function newBook(record,story=false,smart=false){
  albumSelection=record&&record.photo?[record.id]:[];
  startForm={story,smart,title:record?record.name:'',style:0,ratio:0};
  createForm();
 }
 function fromPeriod(rows,period){
  if(!rows.length)return toast('该日期暂无照片');
  // Choose one per species first, then fill with other moments. Never duplicate a file.
  const paths=new Set(),names=new Set(),chosen=[];
  for(const distinct of [true,false])for(const r of rows){
   if(chosen.length===6)break;
   if(paths.has(r.photo)||distinct&&names.has(r.name))continue;
   names.add(r.name);paths.add(r.photo);chosen.push(r);
  }
  chosen.reverse().sort((a,b)=>a.date.localeCompare(b.date));
  albumSelection=chosen.map(r=>r.id);
  const aspects=chosen.filter(r=>r.width>0&&r.height>0).map(r=>r.width/r.height).sort((a,b)=>a-b);
  const ratio=aspects[Math.floor(aspects.length/2)]||.75;
  startForm={story:false,title:period+' · 观鸟手记',style:0,ratio:ratio>1.18?2:ratio>.87?1:0,separate:chosen.length>1,period};
  createForm();
 }
 function sequence(rows){
  const strip=$('#book-sequence');
  if(!strip)return;
  const selected=albumSelection.map(id=>rows.find(r=>r.id===id)).filter(Boolean);
  strip.innerHTML=selected.length<2?'':section('照片顺序','<button type="button" class="sequence-sort">按时间排</button>')+
   '<small class="sequence-tip">拖动缩图排序，或用右侧箭头</small>'+selected.map((r,i)=>
   '<div class="sequence-row"><div class="sequence-grip" aria-hidden="true"><b>'+(i+1)+'</b><img alt="" draggable="false" decoding="async" src="'+esc(tileSource(r.photo))+'"></div>'+
   '<span>'+esc(r.name||'照片')+(r.date?'<small>'+esc([r.date,r.observedTime].filter(Boolean).join(' '))+'</small>':'')+'</span>'+
   (i?circle('sd:earlierPhoto.'+i,'back','第 '+(i+1)+' 张前移'):'<i></i>')+
   (i<selected.length-1?circle('sd:laterPhoto.'+i,'right','第 '+(i+1)+' 张后移'):'<i></i>')+'</div>').join('');
  Sequence.mount(strip,selected,(order,message)=>{
   if(!strip.isConnected||!selected.every((r,i)=>r.id===albumSelection[i]))return;
   const old=selected.map(r=>r.id);
   albumSelection=order.map(i=>old[i]);
   pageHint(rows);
   const undo=document.createElement('button');undo.className='sequence-undo';undo.textContent='撤回排序';
   undo.onclick=()=>{albumSelection=old;pageHint(rows);toast('已恢复照片顺序');};
   strip.querySelector('.sequence-tip').appendChild(undo);
   toast(message);
  });
 }
 function remember(){
  startForm={...preferences(),smart:startForm.smart,filters:startForm.filters,period:startForm.period,story:startForm.story,separate:!!$('#bookSeparate')&&$('#bookSeparate').checked,title:$('#bookTitle').value,style:+$('#bookStyle').value,ratio:+$('#bookRatio').value};
 }
 const pickLimit=()=>startForm&&startForm.story?4:6;
 // Bound the number of thumbnail requests and DOM nodes even with years of records.
 function picker(rows){
  const box=$('#grove-selection');
  if(!box)return;
  let limit=16;
  const filters=startForm.filters||(startForm.filters={});
  const from=$('#pick-from'),to=$('#pick-to'),fav=$('#pick-fav'),unknown=$('#pick-unknown');
  from.value=filters.from||'';to.value=filters.to||'';fav.checked=!!filters.fav;unknown.checked=filters.unknown!==false;
  for(const el of [from,to,fav,unknown])el.onchange=()=>{
   Object.assign(filters,{from:from.value,to:to.value,fav:fav.checked,unknown:unknown.checked});
   limit=16;paint();
  };
  const field=$('#grove-filter'),more=$('#grove-more');
  function paint(){
   if(!box.isConnected)return;
   const term=field?field.value.trim().toLowerCase():'';
   let shown=0,next=false,html='';
   if(from.value&&to.value&&from.value>to.value){box.innerHTML='<small>开始日期不能晚于结束日期。</small>';more.hidden=true;return;}
   for(const [i,r] of rows.entries()){
    if(fav.checked&&!r.fav)continue;
    if(!r.date?!unknown.checked:((from.value&&r.date<from.value)||(to.value&&r.date>to.value)))continue;
    if(term&&![r.name,r.date,r.place].some(v=>v&&String(v).toLowerCase().includes(term)))continue;
    if(shown===limit){next=true;break;}
    shown++;
    const pos=albumSelection.indexOf(r.id);
    html+='<button data-act="sd:check.'+i+'" aria-pressed="'+(pos>=0)+'" '+(pos>=0?'data-order="'+(pos+1)+'"':'')+'>'+
     '<img loading="lazy" decoding="async" alt="" src="'+esc(tileSource(r.photo))+'"><span>'+esc(r.name||'照片')+'</span></button>';
   }
   box.innerHTML=html||'<small>没有找到照片，试试日期或鸟名。</small>';
   more.hidden=!next;
  }
  if(field){
   let handle;
   field.oninput=()=>{clearTimeout(handle);handle=setTimeout(()=>{limit=16;paint();},110);};
  }
  more.onclick=()=>{limit+=24;paint();};
  paint();
 }
 function preferences(){
  return {sub:$('#bookSub').value.trim(),font:+$('#bookFont').value,ink:+$('#bookInk').value,
   dates:$('#bookDates').checked,notes:$('#bookNotes').checked};
 }
 function treatment(p){
  const look={};
  if(p.ink)look.ink=['','#19473e','#753926','#1e3652'][p.ink];
  if(p.font)look.font=P.journalSelectableFonts[p.font-1].id;
  return look;
 }
 function brief(r,p){
  const parts=[p.dates?[r.date,r.observedTime].filter(Boolean).join(' '):'',p.notes?r.note:''];
  return Array.from(parts.filter(Boolean).join(' · ')).slice(0,120).join('');
 }
 function designOptions(){
  const f=startForm;
  return '<details class="creek-filter"><summary>副标题、字色与观察摘录</summary>'+
   '<input class="top" id="bookSub" aria-label="副标题" maxlength="80" placeholder="封面副标题（选填）" value="'+esc(f.sub||'')+'">'+
   '<div class="kit-pair">'+select('bookFont','标题字体',['跟随风格',...P.journalSelectableFonts.map(f=>f.name)],f.font||0)+
   select('bookInk','文字颜色',['跟随风格','松绿','赭石','靛蓝'],f.ink||0)+'</div>'+
   '<label class="book-split"><input type="checkbox" id="bookDates" '+(f.dates?'checked':'')+'>内页带入观察日期和时间</label>'+
   '<label class="book-split"><input type="checkbox" id="bookNotes" '+(f.notes?'checked':'')+'>内页摘录观察笔记</label>'+
   '<small>每张照片最多 120 字。仅带入本机内页，分享前请核对隐私。选「开始创作」时请勾选独立内页。</small></details>';
 }
 function addMetadata(){
  const rows=doc.elements.filter(e=>e.type==='photo').map(e=>({e,r:records().find(r=>r.photo===e.src)||{}}));
  if(!rows.length)return toast('请先在这一页放入照片');
  sheet('插入照片信息','从这一页的照片中选择。像素为手帐素材尺寸，观察时间和地点来自你的记录。',
   '<div class="reed-photos">'+rows.map(({e},i)=>'<button data-meta="'+i+'" aria-label="照片 '+(i+1)+'"><img alt="" src="'+esc(e.src)+'"></button>').join('')+'</div>'+
   '<div id="reed-fields"></div><textarea rows="3" maxlength="500" aria-label="照片信息" id="reed-caption"></textarea>'+
   '<button id="reed-insert" class="primary top">作为文字加入本页</button>');
  const choose=i=>{
   const {e,r}=rows[i],parts=[r.name,[r.date,r.observedTime].filter(Boolean).join(' '),e.iw&&e.ih?e.iw+' × '+e.ih+' px':'',r.place,r.note];
   const fields=$('#reed-fields'),input=$('#reed-caption');
   overlay.querySelectorAll('[data-meta]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.meta===i));
   fields.innerHTML=parts.map((v,k)=>v?'<label class="book-split"><input type="checkbox" data-field="'+k+'" '+(k<3?'checked':'')+'>'+['观察鸟种','观察日期与时间','素材尺寸','地点（私密）','笔记（私密）'][k]+'</label>':'').join('');
   fields.onchange=()=>{input.value=Array.from(fields.querySelectorAll('input:checked'),el=>parts[+el.dataset.field]).join(' · ').slice(0,500);};
   fields.onchange();
  };
  overlay.querySelectorAll('[data-meta]').forEach(el=>el.onclick=()=>choose(+el.dataset.meta));
  choose(0);
  $('#reed-insert').onclick=()=>{
   const text=$('#reed-caption').value.trim();
   if(!text)return toast('请选择信息或填写文字');
   const e=P.element('text',{text,font:'sans',fontSize:26,w:Math.min(doc.width-80,660)});
   if(P.fullTextHeight(e,doc)>doc.height-60)return toast('文字放不下，请缩短内容。');
   closeSheet();change(()=>insert(e));
  };
 }
 function createForm(){
  const rows=[...picks,...photoAssets()];
  const story=startForm.story;
  sheet(startForm.smart?'智能成册':story?'逐图成页':'制作手帐',startForm.smart?'选 1 至 6 张照片，先在本机生成封面和内页。预览里可用千问写作或自行编辑。':story?'按内页顺序选 1 至 4 张照片，先保存本机封面。点「生成建议」时才发送缩图。':'从相册或观察记录中选 1 至 6 张照片，也可以留空。地点和私人笔记不会自动带入。',
   '<input id="bookTitle" aria-label="手帐名" maxlength="45" placeholder="给这一册起个名字" value="'+esc(startForm.title)+'">'+
   '<div class="kit-pair">'+select('bookStyle','风格',['自然手记','摄影杂志','简约图鉴'],startForm.style)+select('bookRatio','画幅',ratioList,startForm.ratio)+'</div>'+
   designOptions()+(startForm.period?'<p>已从所选日期优先挑选不同鸟种，最多 6 张。下方还可添加其他日期的照片。</p>':'')+
   b('gallery','从相册添加','secondary top','image')+
   (rows.length?section('选择照片','<small id="kit-count">'+albumSelection.length+' / '+pickLimit()+'</small>')+
    '<details class="creek-filter"><summary>筛选照片 · 日期与珍藏</summary><div class="creek-pair"><label>开始日期<input id="pick-from" type="date"></label><label>结束日期<input id="pick-to" type="date"></label></div>'+
    '<div class="creek-pair"><label><input id="pick-fav" type="checkbox">只看珍藏</label><label><input id="pick-unknown" type="checkbox" checked>含日期未知</label></div><small>筛选仅改变显示，已选照片保留在下方。</small></details>'+
    (rows.length>16?'<input id="grove-filter" type="search" aria-label="查找照片" placeholder="搜鸟名、日期或地点 · 仅本机">':'')+
    '<div class="kit-picks" id="grove-selection"></div><button class="secondary top" id="grove-more" hidden>查看更多照片</button>':'')+
   '<div id="book-sequence"></div>'+
   b('proof',startForm.smart?'预览整册 · 千问创作':'智能成册 · 先看整本',(startForm.smart?'primary':'secondary')+' top edition-start','journal')+
   (startForm.smart?'':
   (story?b('create','建立封面，预览排版','primary top','edit'):
   '<label class="book-split"><input type="checkbox" id="bookSeparate" '+(startForm.separate?'checked':'')+'><span>封面后每张照片单独一页<small id="bookPages"></small></span></label>'+
   '<div class="pairs top">'+b('create','开始创作','primary','edit')+b('composeAI','预览 AI 排版','secondary','quill')+'</div>')));
  picker(rows);
  if($('#bookSeparate'))$('#bookSeparate').onchange=pageHint;
  pageHint(rows);
 }
 function pageHint(items){
  const n=albumSelection.length;
  if($('#bookPages'))$('#bookPages').textContent=n?($('#bookSeparate').checked?'共 '+(n+1)+' 页 · 每张照片有独立内页':'单页手帐 · 已选 '+n+' 张照片'):'选择照片后按点选顺序排版';
  const rows=Array.isArray(items)?items:[...picks,...photoAssets()];
  sequence(rows);
  document.querySelectorAll('[data-act^="sd:check."]').forEach((el,i)=>{
   const pos=albumSelection.indexOf(rows[Number(el.dataset.act.split('.')[1])].id);
   if(pos<0)delete el.dataset.order;else el.dataset.order=pos+1;
   el.setAttribute('aria-pressed',pos>=0);
  });
 }
 function create(plan=false){
  const items=albumSelection.map(id=>picks.find(r=>r.id===id)||byId(id)).filter(Boolean);
  const story=startForm.story;
  if(story&&(!items.length||items.length>4))return toast('请先选择 1 至 4 张照片');
  const title=$('#bookTitle').value.trim()||items.filter(r=>!r.gallery).map(r=>r.name).slice(0,2).join('与')||'观鸟手记';
  const prefs=preferences(),look=treatment(prefs);
  const assets=items.map(r=>({body:brief(r,prefs),label:r.gallery?'':r.name,src:r.photo,width:r.width,height:r.height,persisted:true}));
  const d=P.makeJournal(assets,title,ratioList[+$('#bookRatio').value],styleList[+$('#bookStyle').value]);
  if(assets.length){
   const composed=P.copy(d);
   if(P.composePage(composed,look,true)){
    if(prefs.sub){
     P.journalHeading(composed).text=prefs.sub;
     if(!P.composePage(composed,{...look,creation:true}))return toast('请缩短副标题或使用整册预览。');
    }
    Object.assign(d,composed);
   }else if(prefs.sub||prefs.ink||prefs.font)return toast('此画幅放不下这些内容，请使用整册预览。');
  }
  else{
   d.elements=d.elements.filter(e=>e.id===d.headingId);
   const h=d.elements[0];h.text=prefs.sub;h.titleSize=56;delete h.maxLines;
   if(look.ink)P.applyTextStyle(h,{color:look.ink},'both');
   if(look.font)P.applyTextStyle(h,{font:look.font},'title');
   P.fit(d);
  }
  const separate=!!$('#bookSeparate')&&$('#bookSeparate').checked&&!!items.length;
  if(!separate&&assets.some(a=>a.body))return toast('带入观察摘录需要独立内页，请选整册预览或勾选独立内页。');
  try{doc=separate?StoryBook.build(d,assets,title,d.ratio,d.style,look):d;}
  catch(e){toast(e.message);return;}
  if(updateBook()){
   closeSheet();launch(doc,'studio');
   if(story||plan)editorActions('layout',0,story||separate?'story':'');
  }
 }
 function portal(){return Deck.html();}
 function sample(){
  const d=P.copy(Deck.current());
  d.id=P.uid();d.createdAt=new Date().toISOString();
  doc=d;
  if(updateBook())launch(doc,'studio');
  else doc=null;
 }
 let pendingRemoval;
 function discard(){
  const d=Deck.current();
  pendingRemoval=d.id;
  sheet('移到原稿回收站？','保留原稿和素材，可在本机存储中恢复。',
   '<div class="send-leaf"><img id="send-preview" alt=""><div><b>'+esc(d.title)+'</b><small>'+P.journalPages(d).length+' 页 · '+esc(d.ratio)+' · 本机原稿</small></div></div>'+b('dropBook','移入回收站','danger remove-book','bin'));
  const cover=$('.leaf-card.front > :first-child');
  if(cover)$('#send-preview').src=paperJpeg(cover);
 }
 // Do not pass an editable book, file paths, or metadata to another app.
 // Render only the pages selected in the confirmation sheet.
 let sharing=null;
 function offer(i){
  const d=page==='journal'?Deck.current():doc,pages=P.journalPages(d);
  if(i==null)i=Math.max(0,pages.findIndex(p=>p.id===d.coverPageId));
  sharing={id:d.id,index:i};
  sheet('分享手帐','图片与 PDF 仅含画面，请检查隐私。可编辑的整本可保留绘画和音视频。',
   '<div class="send-leaf">'+paperFace('send-preview',360,Math.round(360*d.height/d.width))+'<div><b>'+esc(d.title)+'</b>'+
   '<div class="folio-links">'+(i?circle('sd:offer.'+(i-1),'back','上一页'):'')+'<small>第 '+(i+1)+' / '+pages.length+' 页</small>'+
   (i+1<pages.length?circle('sd:offer.'+(i+1),'right','下一页'):'')+'</div></div></div>'+
   '<div class="pairs book-exports">'+btn(page==='journal'?'bk:share':'sd:whole','分享整本','primary','journal')+
   (pages.length>1?b('deliver.all','全部图片 · '+pages.length,'secondary','image'):'')+
   b('deliver.pdf','保存整本 PDF','secondary','paper')+b('deliver.page','分享此页','secondary','share')+b('deliver.save','保存此页','secondary','image')+'</div>');
  const face=$('#send-preview'),c=paperBuffer(face);
  face.closest('.sheet').classList.add('book-actions');
  c.height=Math.round(c.width*d.height/d.width);
  c.getContext('2d').scale(c.width/d.width,c.width/d.width);
  P.renderJournal(c,P.journalPageDocument(d,pages[i].id)).then(()=>showPaper(face,c)).then(()=>face.dataset.ready='yes').catch(()=>{
   if(face.isConnected){face.hidden=true;toast('本页预览加载失败，请检查手帐素材。');}
  });
 }
 async function deliver(mode){
  const origin=page,d=origin==='journal'?Deck.current():doc,request=sharing;
  if(!request||request.id!==d.id||!books().some(b=>b.id===d.id))return;
  const pages=P.journalPages(d),all=mode==='all'||mode==='pdf',targets=all?pages:[pages[request.index]];
  const canvas=document.createElement('canvas');
  canvas.width=d.width;canvas.height=d.height;
  busy=true;
  try{
   for(let i=0;i<targets.length;i++){
    toast('正在绘制第 '+(i+1)+' / '+targets.length+' 页');
    const leaf=P.journalPageDocument(d,targets[i].id);
    await P.renderJournal(canvas,leaf);
    if(document.hidden||request!==sharing||page!==origin)throw Error();
    const jpeg=canvas.toDataURL('image/jpeg',.95).split(',')[1];
    if(!jpeg)throw Error();
    if(all){
     if(!native.stagePage(i,jpeg))throw Error();
    }else native.send(jpeg,mode==='page');
   }
   if(mode==='pdf')native.saveBookPdf(targets.length);else if(all)native.sendBook(targets.length);
  }catch(err){
   if(all&&native.cancelBook)native.cancelBook();
   busy=false;toast('没有发送。请检查手帐素材和本机空间。');
  }finally{canvas.width=1;sharing=null;}
 }
 function num(){return doc.version===1?0:doc.pages.findIndex(p=>p.id===doc.activePageId);}
 function count(){return doc.version===1?1:doc.pages.length;}
 function sheetPage(){
  return '<div class="kit-paper" style="--wide:'+Math.round(doc.width/doc.height*67)+'vh;--page-fit:'+Math.round(doc.width/doc.height*(page==='studio'?42:56))+'vh;max-width:'+Math.round(doc.width/doc.height*(page==='studio'?51:62))+'vh">'+
   paperFace('artboard',doc.width,doc.height)+'<div id="bounds" hidden></div></div>'+
   '<div id="kit-status" role="status"></div>';
 }
 function paginate(){
  return '<div class="kit-pagination">'+(num()?circle('sd:prev','back','上一页'):'')+
    b('pages','第 '+(num()+1)+' / '+count()+' 页','')+
    (num()+1<count()?circle('sd:next','right','下一页'):'')+'</div>';
 }
 function clips(){
  return doc.elements.filter(e=>e.media).map(e=>row('sd:play.'+e.id,'播放'+P.clipLabel(e.type,e.media),partTitle(e.media),'forward',e.media.poster)).join('');
 }
 function reader(){
  return bar('阅读手帐',b('more','管理','save'))+'<h2 class="kit-heading">'+esc(doc.title)+'</h2>'+
   '<div class="kit-work"><div>'+sheetPage()+paginate()+'</div><div>'+BookMix.entry(doc,num(),'local')+clips()+
   pair(b('edit','继续创作','primary','edit')+b('whole','分享整本','secondary','share'))+
   pair(b('send','导出本页','','image')+b('film','手帐影片','','film')) +b('pdf','保存整本 PDF','secondary top','paper')+'<p class="kit-help">左右滑动翻页 · 有声画面可轻点播放</p></div></div>';
 }
 Object.assign(paths,{
  type:'M4 7V4h16v3M12 4v16m-4 0h8',leaf:'M20 3C11 3 2 6 5 16c10 5 16-3 15-13ZM3 21l11-11',
  pen:'M4 20l2-7L17 2l5 5L11 18zM6 13l5 5m-7 2h16',
  dots:'M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  grid:'M3 3h18v18H3zM11 3v18m0-9h10',paper:'M5 2h10l4 4v16H5zM15 2v5h4M9 12h6m-6 4h4',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  film:'M3 5h13v14H3zM16 10l6-4v12l-6-4z',undo:'M4 11l5-5M4 11l5 5M4 11h10a6 6 0 016 6',
  redo:'M20 11l-5-5m5 5l-5 5m5-5H10a6 6 0 00-6 6'
 });
 let zoomed=false,pan=false,panX=0,panY=0,inspector='page';
 function resetView(){zoomed=false;pan=false;panX=panY=0;inspector='page';}
 function overview(){
  if(!zoomed)return false;
  zoomed=pan=false;panX=panY=0;viewport();context();return true;
 }
 function editor(demo=false){
  const book=demo?Deck.example():doc;
  const pages=demo?1:count();
  return '<div class="kit-bar">'+circle('back','back','返回')+b('rename',book.title,'kit-title','edit')+
   '<button id="stick" hidden aria-label="摇杆，点击切换平移或拖动查看画布" aria-pressed="false">'+
   '<svg width="36" height="36" viewBox="0 0 36 36" fill="none" stroke="currentColor"><circle cx="18" cy="18" r="16"/><path d="M5 18h26M18 5v26"/><circle id="knob" cx="18" cy="18" r="7" fill="currentColor"/></svg></button>'+
   circle('sd:zoom','focus','放大画布')+circle('sd:offer.'+(demo?0:num()),'share','分享当前页或整本')+circle('sd:more','dots','更多手帐操作')+'</div>'+
   '<div class="kit-work"><div class="stage"><div class="studio-bar">'+circle('sd:undo','undo','撤销')+circle('sd:redo','redo','重做')+
   '<small id="saved">'+(demo?'示例':'已自动保存')+' · '+esc(book.ratio)+'</small>'+b('layout','排版 · AI','layout-pick')+b('save','保存','save-paper')+'</div>'+
   '<div id="viewport">'+(demo?'<canvas class="walk-paper"></canvas>':sheetPage())+'</div><div id="caption"></div></div>'+
   '<div class="kit-dock"><div class="tabs">'+b('panel.page','页面','')+b('panel.item','元素','')+
   b('ornament','装饰','')+b('ink','画笔','')+'</div><div class="inspector">'+
   '<div id="kit-context"></div><div class="kit-tools">'+
   [['photo','照片','image'],['text','文字','type'],['paper','纸张','paper'],['clips','音视频','film']].map(([k,t,i])=>b(k,t,'',i)).join('')+
   '</div><div class="page-actions">'+b('pages','页面管理','')+(pages<P.JOURNAL_PAGE_LIMIT?b('quick.duplicate','复制此页',''):'')+
   b('quick.layers','图层','')+b('done','阅读手帐','','right')+'</div></div></div></div>';
 }
 const toggle=(key,title,active)=>'<button data-act="sd:'+key+'" aria-pressed="'+active+'"><span>'+esc(title)+'</span></button>';
 function itemControls(e){
  const photo=e.type==='photo',text=e.type==='text';
  const name=text?'文字':photo?'图片':e.media?'片段':'装饰';
  const first=text?b('type','编辑',''):photo?b('crop','裁剪',''):e.media?b('play.'+e.id,'播放',''):b('copy','复制','');
  let html='<div class="item-line"><b>'+name+'设置</b>'+first+b('adjust','调整','')+b('layers','图层','')+b('remove','移除','kit-red')+'</div>';
  if(photo){
   html+='<div class="mode-row lock-row" role="group" aria-label="画框比例">'+P.ratioLocks.map(r=>EditorUI.lock(r,P.ratioLock(e)===r.id)).join('')+'</div>'+
    '<div class="dimensions">'+b('dimensions.w','宽度　'+Math.round(e.w)+' px','','edit')+b('dimensions.h','高度　'+Math.round(e.h)+' px','','edit')+'</div>'+
    '<div class="mode-row two">'+toggle('fit.cover','裁剪填充',e.photoFit!=='stretch')+toggle('fit.stretch','拉伸画面',e.photoFit==='stretch')+'</div>';
  }else if(text){
   const part=e.title?'title':'body',style=P.textStyle(e,part);
   html+='<div class="mode-row">'+['bold','italic','underline'].map((k,i)=>toggle('format.'+k,['粗体','斜体','下划线'][i],!!style[k])).join('')+'</div>'+
    '<div class="font-row"><small>'+(e.title?'标题':'正文')+'字号</small>'+b('font.smaller','A−','')+b('type',style.fontSize+' px','')+b('font.larger','A＋','')+'</div>';
  }else if(e.media){
   html+='<div class="cue-strip">'+b('segment','设置片段','')+'<small>'+esc(P.clipLabel(e.type,e.media)+' '+partTitle(e.media))+'</small></div>';
  }else{
   html+='<div class="mode-row">'+b('lower','下移一层','')+b('raise','上移一层','')+b('straight','旋转归零','')+'</div>';
  }
  return html;
 }
 function pageStrip(){
  const pages=doc.version===1?[doc]:doc.pages,current=num();
  const tiles=pages.map((p,i)=>{
   const role=p.id===doc.coverPageId||pages.length===1?'封面':'内页',label='第 '+(i+1)+' 页';
   return '<div class="page-slot"><button class="page-ticket" data-act="sd:page.'+i+'" aria-label="'+label+' · '+role+'"'+
    (current===i?' aria-current="page"':'')+'><b>'+(i+1)+'</b><small>'+role+'</small></button>'+
    (pages.length>1?'<button class="page-x" aria-label="删除'+label+'" data-act="sd:removePage.'+i+'">'+icon('cross',12)+'</button>':'')+'</div>';
  });
  if(pages.length<P.JOURNAL_PAGE_LIMIT)tiles.push('<div class="page-slot"><button data-act="sd:quickPage" class="page-blank" aria-label="插入空白页">'+icon('plus',19)+'<small>加页</small></button></div>');
  return '<div class="kit-pages" role="group" aria-label="手帐页面，共 '+pages.length+' 页">'+tiles.join('')+'</div>';
 }
 function revealPage(strip){
  const here=strip.querySelector('[aria-current=page]');
  if(!here)return;
  // Only pan the strip. scrollIntoView can also move the inspector or the entire WebView.
  // The editor dock can become a narrow side panel even on a wide screen.
  // Reserve at least 64 px per page so its center is clear of the corner action.
  const slots=clamp(Math.floor((strip.clientWidth-2)/78),2,8);
  strip.style.setProperty('--slots',slots);
  const slot=here.parentElement,add=strip.querySelector('.page-blank');
  const last=add&&slot.nextElementSibling===add.parentElement?add.parentElement:slot;
  const left=slot.offsetLeft-2,right=last.offsetLeft+last.offsetWidth+14;
  strip.scrollLeft=Math.min(left,Math.max(stripOffset,right-strip.clientWidth));
  stripOffset=strip.scrollLeft;
  strip.onscroll=()=>{if(strip.isConnected)stripOffset=strip.scrollLeft;};
 }
 function context(){
  const box=$('#kit-context');if(!box)return;
  const e=sel(),tab=tool?'ink':inspector;
  const names={pen:'钢笔',marker:'荧光笔',erase:'整笔擦',rub:'局部擦'};
  const location=e?P.elementLabel(e,doc):'';
  $('#caption').textContent=pan?'平移中 · 轻点摇杆恢复编辑':tool?'在纸上画 · 可撤销上一笔':e?
    location+' · 拖动位置，双指缩放或旋转':'点选纸上的元素，拖动或双指缩放旋转';
  root.querySelectorAll('.tabs button').forEach((button,i)=>button.setAttribute('aria-pressed',['page','item','ornament','ink'][i]===tab));
  Motion.reflow();
  const reading=b('done','阅读手帐','','forward');
  const navPages='<div class="page-turn">'+(num()?circle('sd:prev','back','上一页'):'')+
   b('pages',count()===1?'第 1 / 1 页':(num()+1)+' / '+count(),'','journal')+
   (num()+1<count()?circle('sd:next','right','下一页'):'')+'</div>';
  const pageLine=tab==='page'?pageStrip():'<div class="page-line">'+navPages+reading+'</div>';
  let content='';
  if(tool){
   content='<div class="ink-line"><b>'+names[tool]+'</b><span class="ink-swatch" style="background:'+color+'"></span><small>'+weight+' px</small>'+b('ink','笔触','')+b('stop','完成','')+'</div>';
  }else if(tab==='item'){
   content=e?itemControls(e):'<div class="page-line"><small>点选纸上的元素</small>'+b('layers','打开图层','','layers')+'</div>';
  }
  box.innerHTML=content+pageLine;
  if(tab==='page')revealPage(box.firstElementChild);
  const pane=box.parentNode,view=tab+':'+(e?e.id:'');
  if(pane.dataset.view!==view)pane.scrollTop=0;
  pane.dataset.view=view;
  $('[data-act="sd:undo"]').disabled=!past.length;
  $('[data-act="sd:redo"]').disabled=!future.length;
 }
 function viewport(dx=0,dy=0){
  const space=$('#viewport');if(!space)return;
  const frame=space.querySelector('.kit-paper'),w=space.clientWidth,h=space.clientHeight;
  const width=Math.max(1,Math.min(w-28,(h-24)*doc.width/doc.height))*(zoomed?2:1),height=width*doc.height/doc.width;
  const mx=Math.max(0,(width-w)/2+14),my=Math.max(0,(height-h)/2+12);
  panX=clamp(panX+dx,-mx,mx);panY=clamp(panY+dy,-my,my);
  Object.assign(frame.style,{width:width+'px',left:(w-width)/2+'px',top:(h-height)/2+'px',transform:'translate('+panX+'px,'+panY+'px)'});
  const zoom=$('[data-act="sd:zoom"]'),stick=$('#stick');
  zoom.setAttribute('aria-label',zoomed?'查看全页':'放大画布');
  zoom.setAttribute('aria-pressed',zoomed);stick.hidden=!zoomed;
  stick.setAttribute('aria-pressed',pan);
  bounds();
 }
 function stick(){
  const pad=$('#stick'),knob=$('#knob');
  let drag=null;
  pad.onpointerdown=ev=>{
   if(!ev.isPrimary)return;
   drag={x:ev.clientX,y:ev.clientY,held:false};
   capturePaper(pad,ev);
  };
  pad.onpointermove=ev=>{
   if(!drag||!ev.isPrimary)return;
   const x=ev.clientX-drag.x,y=ev.clientY-drag.y;
   if(!drag.held&&Math.hypot(x,y)<4)return;
   drag.held=true;
   viewport(-x*3,-y*3);
   drag.x=ev.clientX;drag.y=ev.clientY;
   knob.setAttribute('transform','translate('+clamp(x,-7,7)+' '+clamp(y,-7,7)+')');
  };
  function release(){drag=null;knob.removeAttribute('transform');}
  function toggle(){pan=!pan;viewport();context();}
  pad.onpointerup=ev=>{if(drag&&ev.isPrimary&&!drag.held)toggle();release();};
  pad.onpointercancel=release;
  paperTouches(pad);
  pad.onclick=ev=>{if(!ev.detail)toggle();};
 }
 window.addEventListener('resize',()=>{
  viewport();
  const strip=$('#kit-context .kit-pages');if(strip)revealPage(strip);
 });

 function bounds(){
  const e=sel(),box=$('#bounds');if(!box)return;
  box.hidden=page!=='studio'||!e||!!tool||pan;
  if(!box.hidden)Object.assign(box.style,{left:e.x/doc.width*100+'%',top:e.y/doc.height*100+'%',width:e.w/doc.width*100+'%',height:e.h/doc.height*100+'%',transform:'rotate('+e.rotation+'deg)'});
 }
 // One in-flight painter and one coalesced request. Never publish a stale frame.
 const scratch=document.createElement('canvas');
 function draw(){
  const c=$('#artboard');if(!c)return;
  bounds();delete c.dataset.ready;ticket++;
  if(working||queued)return;
  queued=true;requestAnimationFrame(paint);
 }
 async function paint(){
  queued=false;const id=ticket,c=$('#artboard');if(!c)return;
  working=true;
  try{
   const d=P.copy(doc);
   if(scratch.width!==d.width||scratch.height!==d.height){scratch.width=d.width;scratch.height=d.height;}
   await P.renderJournal(scratch,d);
   if(id===ticket&&c.isConnected){
    await showPaper(c,scratch);
    if(id!==ticket||!c.isConnected)return;
    c.dataset.ready='yes';
    $('#kit-status').textContent=d.elements.some(e=>e.type==='text'&&P.textLayout(e,d).overflow)?'有文字未显示完整，请调整位置或字号':'';
   }
  }catch(e){
   scratch.width=1;
   if(id===ticket&&c.isConnected)$('#kit-status').textContent='这页未能完整绘制，请检查图片或撤销本次修改。';
  }finally{
   working=false;
   if(ticket!==id&&$('#artboard')&&!queued){queued=true;requestAnimationFrame(paint);}
  }
 }
 function hit([x,y]){
  return doc.elements.slice().reverse().find(e=>{
   const a=e.rotation*Math.PI/180,u=x-e.x-e.w/2,v=y-e.y-e.h/2;
   return Math.abs(u*Math.cos(a)+v*Math.sin(a))<=e.w/2+5&&Math.abs(v*Math.cos(a)-u*Math.sin(a))<=e.h/2+5;
  });
 }
 function place(e,cx,cy){
  if(e.type==='text')e.h=Math.min(doc.height,P.fullTextHeight(e,doc));
  e.x=clamp(cx-e.w/2,0,doc.width-e.w);e.y=clamp(cy-e.h/2,0,doc.height-e.h);
 }
 function scale(e,base,factor){
  const max=Math.min(doc.width/base.w,e.type==='text'?10:doc.height/base.h);
  const k=clamp(factor,Math.min(max,50/base.w),max);
  e.w=base.w*k;e.h=base.h*k;
  if(e.type==='text')for(const part of ['title','body'])P.applyTextStyle(e,{fontSize:clamp(Math.round(P.textStyle(base,part).fontSize*k),12,128)},part);
 }
 function resizeLayer(){
  const grip=$('#grip');
  let start;
  function measure(ev,mid){
   const r=$('#artboard').getBoundingClientRect();
   return [(ev.clientX-r.left)*doc.width/r.width-mid.x,(ev.clientY-r.top)*doc.height/r.height-mid.y];
  }
  grip.onpointerdown=ev=>{
   if(!ev.isPrimary||!sel())return;
   capturePaper(grip,ev);
   const e=sel(),mid={x:e.x+e.w/2,y:e.y+e.h/2},[x,y]=measure(ev,mid);
   start={mid,old:snapshot(),base:P.copy(e),angle:Math.atan2(y,x),radius:Math.max(1,Math.hypot(x,y))};
  };
  grip.onpointermove=ev=>{
   if(!ev.isPrimary||!start)return;
   const {mid,base,angle,radius}=start,[x,y]=measure(ev,mid),e=sel();
   scale(e,base,Math.hypot(x,y)/radius);
   e.rotation=base.rotation+(Math.atan2(y,x)-angle)*180/Math.PI;
   place(e,mid.x,mid.y);draw();
  };
  grip.onpointerup=ev=>{if(start&&ev.isPrimary){commit(start.old);start=null;context();draw();}};
  grip.onpointercancel=()=>{if(start){restore(start.old);start=null;context();draw();}};
  paperTouches(grip);
 }
 function gestures(c){
  let drag=null;

  let points=new Map(),before,base,origin,stroke,swipe,lastInk;
  function point(e){
   const r=c.getBoundingClientRect();
   return [clamp((e.clientX-r.left)*doc.width/r.width,0,doc.width),clamp((e.clientY-r.top)*doc.height/r.height,0,doc.height)];
  }
  const measure=()=>{
   const [a,b]=[...points.values()];
   return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])),Math.atan2(b[1]-a[1],b[0]-a[0])]:[...a,1,0];
  };
  function baseline(){base=sel()&&P.copy(sel());origin=measure();}
  function ink(p){
   if(tool==='erase')doc.strokes=(doc.strokes||[]).filter(s=>!P.inkHit(s,p,20));
   else if(tool==='rub'){
    const parts=P.erasePart(doc.strokes||[],lastInk||p,p,Math.max(5,weight));
    if(parts)doc.strokes=parts;
    else toast('笔迹已达上限，请先整笔擦除。');
    lastInk=p;
   }else P.appendInkPoint(stroke.points,p);
   draw();
  }
  c.onpointerdown=ev=>{
   if(points.size>=2||tool&&points.size)return;
   if(pan){
    if(ev.isPrimary){capturePaper(c,ev);drag=[ev.clientX,ev.clientY];}
    return;
   }
   const p=point(ev);capturePaper(c,ev);
   if(page==='readBook'){swipe=ev.isPrimary?ev:null;return;}
   if(!points.size){
    if(tool&&tool!=='erase'&&tool!=='rub'&&(doc.strokes||[]).length>=P.INK_STROKE_LIMIT)return toast('这一页已有 64 笔，请先擦除部分笔迹。');
    if(!tool){const e=hit(p);selected=e?e.id:'';inspector=e?'item':'page';context();bounds();}
    before=snapshot();
    if(tool){
     lastInk=null;
     if(tool!=='erase'&&tool!=='rub'){
      stroke={id:P.uid(),tool,color,width:weight,softness,points:[]};
      (doc.strokes||(doc.strokes=[])).push(stroke);
     }
     ink(p);
    }
   }
   points.set(ev.pointerId,p);baseline();
  };
  c.onpointermove=ev=>{
   if(drag&&ev.isPrimary){
    viewport(ev.clientX-drag[0],ev.clientY-drag[1]);drag=[ev.clientX,ev.clientY];return;
   }
   if(!points.has(ev.pointerId))return;
   const p=point(ev);points.set(ev.pointerId,p);
   if(tool)return ink(p);
   if(!base)return;
   const m=measure(),e=sel();
   if(points.size===2){
    scale(e,base,m[2]/origin[2]);
    e.rotation=base.rotation+180*(m[3]-origin[3])/Math.PI;
   }
   place(e,base.x+base.w/2+m[0]-origin[0],base.y+base.h/2+m[1]-origin[1]);draw();
  };
  c.onpointerup=ev=>{
   if(drag&&ev.isPrimary){drag=null;return;}
   if(page==='readBook'){
    if(!swipe||swipe.pointerId!==ev.pointerId)return;
    const dx=ev.clientX-swipe.clientX,dy=ev.clientY-swipe.clientY;swipe=null;
    if(Math.abs(dx)>44&&Math.abs(dx)>Math.abs(dy)*1.4)return act(dx<0?'next':'prev');
    if(Math.hypot(dx,dy)>12)return;
    const e=hit(point(ev));if(e&&e.media)act('play.'+e.id);
    return;
   }
   if(!points.delete(ev.pointerId))return;
   if(points.size)return baseline();
   if(before){commit(before);before=null;context();draw();}
  };
  c.onpointercancel=()=>{swipe=null;drag=null;if(before){restore(before);before=null;points.clear();draw();context();}};
 }
 function mount(){
  Deck.mount();
  const c=$('#artboard');
  if(c){
   if(page==='studio'){
    $('#bounds').innerHTML='<div id="grip" aria-label="拖动缩放和旋转"></div>';
    $('#viewport').after($('#kit-status'));
    viewport();stick();resizeLayer();
   }
   context();draw();gestures(c);paperTouches(c,page==='readBook');
  }
 }
 function select(id,label,options,value){
  return '<label>'+label+'<select id="'+id+'">'+options.map((o,i)=>'<option value="'+i+'" '+(i===value?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select></label>';
 }
 function range(id,label,min,max,step,value){
  return '<label class="kit-slider">'+label+'<input type="range" min="'+min+'" max="'+max+'" step="'+step+'" id="'+id+'" value="'+value+'"><output>'+Number(value).toFixed(step<1?2:0)+'</output></label>';
 }
 function colorField(id,label,v){
  return '<label class="kit-color">'+label+'<input type="color" id="'+id+'" value="'+v+'"></label>';
 }
 const val=id=>$('#'+id).value, n=id=>Number(val(id));
 function textContext(){
  if(!doc||page!=='studio'||!$('#kitBody'))return;
  const pages=P.journalPages(doc).map((p,i)=>{
   if(p.id===doc.activePageId||!doc.activePageId)return null;
   const source=p.elements.filter(e=>e.type==='text'&&e.id!==p.headingId&&e.text!==doc.title).map(e=>[e.title,e.text].filter(Boolean).join(' ')).join('\n').trim();
   return source?{id:'page-'+(i+1),number:i+1,text:Array.from(source).slice(0,1200).join('')}:null;
  }).filter(Boolean);
  const font=part=>{const s=styleFor(part);return {font:s.font,fontSize:s.fontSize};};
  const pageParams={style:doc.style||'nature',ratio:doc.ratio||'3:4',variant:clamp(+doc.variant||1,1,3),
    paper:doc.paper||'plain',background:doc.background||'#ffffff'};
  return {page:pageParams,pages,titleStyle:font('title'),bodyStyle:font('body')};
 }
 function textForm(e){
  const part=(k,label,open)=>{
   const s=P.textStyle(e,k);
   return '<details class="kit-style" '+(open?'open':'')+'><summary>'+label+'</summary>'+
    '<div class="kit-pair">'+select(k+'Font','字体',P.journalSelectableFonts.map(f=>f.name),P.journalSelectableFonts.findIndex(f=>f.id===s.font))+
    select(k+'Align','对齐',['左对齐','居中','右对齐'],['left','center','right'].indexOf(s.textAlign))+'</div>'+
    range(k+'Size','字号',12,128,1,s.fontSize)+'<div class="kit-flags">'+colorField(k+'Color','墨色',s.color)+
    ['粗体','斜体','下划线'].map((l,i)=>'<label><input type="checkbox" id="'+k+i+'" '+(s[['bold','italic','underline'][i]]?'checked':'')+'>'+l+'</label>').join('')+'</div></details>';
  };
  sheet('编辑文字','标题和正文可以单独设置。',
   '<input id="kitTitle" aria-label="标题" placeholder="标题（可选）" maxlength="90" value="'+esc(e.title)+'">'+
   '<textarea class="top" id="kitBody" aria-label="正文" placeholder="记下此刻…" maxlength="800" rows="3">'+esc(e.text)+'</textarea>'+
   (SocialUI.own()?'<div class="writing-tools">'+(native.speech?btn('writeCloud:kitBody','听写','','mic'):'')+btn('writeCloud:polish','AI 改写','','edit')+'</div>':'')+
   '<label class="book-split"><input id="kitLinked" type="checkbox" '+(e.textStyleLinked===true?'checked':'')+'>标题与正文联动 · 沿用正文字体、颜色、对齐和修饰，字号独立</label>'+
   part('title','标题样式',!!e.title)+part('body','正文样式',!e.title)+b('write','应用文字','primary top'));
  const link=$('#kitLinked');
  link.onchange=()=>overlay.querySelectorAll('.kit-style:first-of-type input,.kit-style:first-of-type select').forEach(n=>{if(n.id!=='titleSize')n.disabled=link.checked;});
  link.onchange();
  if(SocialUI.own()&&doc.elements.some(el=>el.type==='photo')){
   const host=$('#kitBody').parentNode.querySelector('.writing-tools');
   host.classList.add('with-caption');
   const anchor=document.createElement('button'),origin=doc;
   anchor.id='captionHelp';anchor.innerHTML=icon('image',17)+'写图注';
   anchor.onclick=()=>CaptionWriter.open(origin,e,styleFor('body'),()=>page==='studio'&&origin===doc);
   host.appendChild(anchor);
  }
 }
 function styleFor(part){
  return {font:P.journalSelectableFonts[n(part+'Font')].id,fontSize:n(part+'Size'),color:val(part+'Color'),
   textAlign:['left','center','right'][n(part+'Align')],bold:$('#'+part+0).checked,italic:$('#'+part+1).checked,underline:$('#'+part+2).checked};
 }
 // Find a clear resting place for newly inserted content. Never reposition the user's other layers.
 function openSpace(e){
  if(!doc.elements.length||!['text','photo'].includes(e.type))return;
  const W=doc.width,H=doc.height,pad=Math.min(W,H)*.045,gap=20;
  const bounds=doc.elements.filter(o=>(o.opacity==null?1:o.opacity)>0).map(o=>{
   const r=o.rotation*Math.PI/180,c=Math.abs(Math.cos(r)),s=Math.abs(Math.sin(r));
   const w=c*o.w+s*o.h,h=c*o.h+s*o.w,margin=o.type==='photo'?gap+12:gap;
   const x=o.x+(o.w-w)/2,y=o.y+(o.h-h)/2;
   return {l:x-margin,r:x+w+margin,t:y-margin,b:y+h+margin,area:w*h};
  });
  let best;
  for(const ratio of (e.type==='text'?[1]:[1,.85,.7,.55])){
   const w=e.w*ratio,h=e.h*ratio;
   const left=Math.max(0,Math.min(pad,(W-w)/2)),top=Math.max(0,Math.min(pad,(H-h)/2));
   const xs=[(W-w)/2,left,W-w-left],ys=[(H-h)/2,top,H-h-top];
   for(const o of bounds){xs.push(o.r,o.l-w);ys.push(o.b,o.t-h);}
   for(const y of ys){
    if(y<top||y+h>H-top+.01)continue;
    for(const x of xs){
     if(x<left||x+w>W-left+.01)continue;
     let cost=(1-ratio)*2+Math.abs(x+w/2-W/2)/W+Math.abs(y+h/2-H*.53)/H;
     for(const o of bounds){
      const dx=Math.min(x+w,o.r)-Math.max(x,o.l),dy=Math.min(y+h,o.b)-Math.max(y,o.t);
      if(dx>0&&dy>0)cost+=3+dx*dy/Math.max(1,Math.min(w*h,o.area))*20;
      if(best&&cost>=best.cost)break;
     }
     if(!best||cost<best.cost)best={x,y,w,h,cost};
    }
   }
  }
  if(best)Object.assign(e,{x:best.x,y:best.y,w:best.w,h:best.h});
 }
 function insert(e){
  if(doc.elements.length>=80)throw Error('本页素材较多，请新建一页。');
  place(e,doc.width/2,doc.height/2);
  openSpace(e);
  doc.elements.push(e);selected=e.id;tool='';inspector='item';
 }
 function addAsset(item){
  const video=item.type==='video',photo=item.type==='photo',w=photo||video?480:128;
  if(assetJob==='bg'&&photo){
   doc.backgroundImage=P.newJournalBackground(item.src,item.width,item.height,true);doc.paper='plain';return;
  }
  const h=video?270:photo?Math.min(540,w*item.height/item.width):128;
  const e=P.element(item.type,{src:item.src,persisted:true,w,h,media:item.media});
  if(photo)Object.assign(e,{iw:item.width,ih:item.height,photoDimensionsKnown:true,photoNumber:doc.elements.filter(o=>o.type==='photo').length+1,ratioLock:'current'});
  insert(e);
  // Give a clip its own place on the page. Prefer an open corner to the main photo.
  if(e.media){
   let best=null;
   const ratio=w/h;
   for(const k of video?[1,.8,.6,.48]:[1,.8]){
    const width=w*k,height=width/ratio;
    for(let x=36;x+width<=doc.width-20;x+=32)for(let y=doc.height-height-36;y>=20;y-=32){
     let score=1-k;
     for(const o of doc.elements){
      if(o===e)continue;
      const dx=Math.min(x+width,o.x+o.w+12)-Math.max(x,o.x-12);
      const dy=Math.min(y+height,o.y+o.h+12)-Math.max(y,o.y-12);
      if(dx>0&&dy>0)score+=dx*dy/Math.min(width*height,o.w*o.h)*9;
     }
     if(!best||score<best.score)best={score,x,y,width,height};
    }
   }
   if(best)Object.assign(e,{x:best.x,y:best.y,w:best.width,h:best.height});
  }
 }
 function imported(item){
  const paths=[item.src,item.media&&item.media.poster].filter(Boolean);
  if(assetJob==='start'&&$('#bookTitle')&&item.type==='photo'){
   assetJob='';
   const id=P.uid();
   picks.unshift({id,photo:item.src,name:'相册照片 '+(picks.length+1),gallery:true,width:item.width,height:item.height});
   albumSelection.push(id);createForm();return;
  }
  if(page!=='studio'||!assetJob){release(paths);return toast('手帐已关闭，请重新选择素材。');}
  change(()=>addAsset(item));assetJob='';release(paths);
 }
 // Render from a synced snapshot, including edits made since the last page turn.
 // One small face at a time keeps the sheet interactive on large photo books.
 async function paintIndex(root,book,pages){
  for(const [i,tile] of root.querySelectorAll('.index-leaf').entries()){
   await new Promise(requestAnimationFrame);
   if(!root.isConnected||book!==doc)return;
   try{
    const face=tile.querySelector('canvas,img'),c=paperBuffer(face);
    const leaf=P.journalPageDocument(book,pages[i].id);
    c.getContext('2d').scale(c.width/leaf.width,c.height/leaf.height);
    await P.renderJournal(c,leaf);
    if(!root.isConnected||book!==doc)return;
    await showPaper(face,c);
    tile.dataset.ready='yes';
   }catch{
    tile.dataset.ready='error';tile.querySelector('i').textContent='无预览';
   }
  }
 }
 function pageIndex(){
  const pages=P.journalPages(doc),n=pages.length,active=num(),editing=page==='studio';
  const space=n<P.JOURNAL_PAGE_LIMIT,cols=n>6?4:3;
  const leaves=pages.map((p,i)=>{
   const cover=n===1||p.id===doc.coverPageId,here=i===active,empty=!p.elements.length;
   return '<button class="index-leaf" data-act="sd:page.'+i+'" aria-label="第 '+(i+1)+' 页'+
    (cover?'，封面':'')+(empty?'，空白页':'')+'"'+(here?' aria-current="page"':'')+'>'+
    '<span class="index-paper">'+paperFace('',224,Math.round(224*doc.height/doc.width))+
    '<i>'+(empty?'空白':'')+'</i></span><span class="index-label">'+
    (here?icon('check',15):'')+(i+1)+(cover?'<em>封面</em>':'')+'</span></button>';
  }).join('');
  const move=(key,label,dir,blocked)=>'<button data-act="sd:'+key+'"'+(blocked?' disabled':'')+'>'+
    (key==='earlier'?icon(dir,16)+label:label+icon(dir,16))+'</button>';
  const tools=editing?'<div class="index-current"><strong>第 '+(active+1)+' 页</strong>'+
   (n>1?move('earlier','前移','back',active===0)+move('later','后移','right',active===n-1):'')+
   '</div><div class="index-actions">'+
   (space?b('add','加空白页','index-tool','plus')+b('duplicate','复制','index-tool','copy'):'')+
   b('quick.arrange','照片排版','index-tool','grid')+
   (n>1?(doc.activePageId===doc.coverPageId?'':b('cover','设为封面','index-tool','mark'))+
    b('removePage','删除','index-tool index-delete','discard'):'')+'</div>':'';
  sheet('手帐页面',doc.title,'<div class="index-grid" style="--cols:'+cols+'">'+leaves+'</div>'+tools);
  const root=overlay.querySelector('.sheet');
  root.classList.add('book-index');
  root.querySelector('#sheetTitle').insertAdjacentHTML('beforeend','<small>共 '+n+' 页</small>');
  root.querySelector('.sheet-dismiss').outerHTML=circle('close','cross','关闭页面管理');
  paintIndex(root,doc,pages);
 }
 function turn(i){
  if(i<0||i>=count()||i===num())return;
  const old=doc,delta=i-num();
  resetView();doc=P.switchJournalPage(doc,doc.pages[i].id);selected='';tool='';
  if(page==='studio'&&!updateBook())doc=old;
  if(page==='readBook')glidePaper('#artboard',delta);else render();
 }
 function pickPaper(){
  const presets=P.journalPresets.map((p,i)=>'<button data-act="sd:preset.'+i+'"><img loading="lazy" src="art-'+p.variants[doc.ratio].file+'"><span>'+esc(p.name)+'</span></button>').join('');
  const bg=doc.backgroundImage;
  sheet('选择纸张','可将自己的照片设为底图，或选一张画纸。'+(bg?'当前有底图。':''),
   pair(b('import.bg','照片底图')+(bg?b('clearbg','移除底图'):b('tint','自选底色')))+
   (bg?pair(b('bgcrop','裁剪底图')+b('backdrop','明暗与纸纹')):'')+
   section('画纸')+'<div class="kit-picks papers">'+presets+'</div>'+section('纸纹')+grid(P.papers.map((p,i)=>chip('texture.'+i,p.name,p.id===doc.paper)).join('')));
 }
 // Reframing must not silently grow a photo over a caption. Remember the
 // available slot across consecutive crops until the author resizes the element.
 const frameSlots=new WeakMap();
 function composePhoto(e,background){
  if(!e||!e.src)return;
  const current=doc;
  Framing.open({
   title:background?'裁剪底图':'裁剪照片',editable:true,
   src:e.src.startsWith('/journal/assets/')?'art-'+e.src.split('/').pop():e.src,
   fixed:background?doc.width/doc.height:0,ratio:background?0:e.w/e.h,
   initial:{zoom:e.zoom,cropX:e.cropX,cropY:e.cropY},
   valid:()=>doc===current&&(background?doc.backgroundImage===e:sel()===e),
   apply:(result,spec,ratio,index)=>{
    if(result)touched.add(result.path);
    change(()=>{
     if(result)Object.assign(e,{src:result.path,iw:result.w,ih:result.h,persisted:true,zoom:1,cropX:50,cropY:50});
     else Object.assign(e,{zoom:spec.zoom,cropX:spec.cropX,cropY:spec.cropY});
     if(background)return;
     const cx=e.x+e.w/2,cy=e.y+e.h/2;
     if(index){
      e.ratioLock=index===1?'original':'current';e.lockedRatio=ratio;
      const slot=frameSlots.get(e);
      const pool=slot&&slot.w===e.w&&slot.h===e.h?slot:{maxW:e.w,maxH:e.h};
      e.h=Math.min(pool.maxH,pool.maxW/ratio);e.w=e.h*ratio;
      frameSlots.set(e,{maxW:pool.maxW,maxH:pool.maxH,w:e.w,h:e.h});
     }
     e.photoFit='cover';
     if(result&&spec.rim)e.borderWidth=0;
     place(e,cx,cy);
    });
   }
  });
 }
 function brushPanel(){
  const palette=['#214b40','#508e77','#42748f','#d39438','#b75043','#473c4b'];
  const tools=[['pen','fountain','钢笔'],['marker','markerPen','荧光笔'],['rub','rubber','局部擦'],['erase','wholeInk','整笔擦']];
  let choice=tool||'pen';
  sheet('画笔','','');
  const panel=$('.sheet');
  panel.id='ink-panel';
  panel.innerHTML=EditorUI.header('画笔','ink-save')+
   '<div class="ink-grid"><div><div class="ink-proof"><canvas id="ink-sample" width="700" height="176" role="img" aria-label="试笔效果"></canvas></div>'+
   '<div class="pigments" role="group" aria-label="墨色">'+palette.map((v,i)=>'<button data-color="'+v+'" '+EditorUI.hint(['松绿','青竹','湖蓝','秋黄','朱红','墨灰'][i])+'><i style="background:'+v+'"></i></button>').join('')+
   '<label class="rainbow"><input id="pigment" aria-label="自定义墨色" type="color" value="'+color+'"></label></div></div>'+
   '<div>'+range('weight','笔宽',1,48,1,weight)+range('soft','柔边',0,100,1,Math.round(softness*100))+
   '<div class="brushes" role="group" aria-label="笔刷">'+tools.map(([key,g,label])=>EditorUI.command('data-act="sd:brush.'+key+'"',g,label,label)).join('')+'</div></div></div>';
  const canvas=$('#ink-sample'),ctx=canvas.getContext('2d'),tone=$('#pigment');
  const points=[[50,117],[202,19],[112,145],[338,32],[211,141],[392,79],[457,120],[534,56],[566,107],[649,80]];
  function show(){
   const rub=choice==='rub',erase=choice==='erase';
   for(const el of panel.querySelectorAll('[data-color]'))el.setAttribute('aria-pressed',tone.value===el.dataset.color);
   for(const el of panel.querySelectorAll('.brushes button'))el.setAttribute('aria-pressed',el.dataset.act==='sd:brush.'+choice);
   $('#soft').disabled=rub||erase;$('#weight').disabled=erase;
   $('.pigments').classList.toggle('muted',rub||erase);
   for(const el of panel.querySelectorAll('.pigments button,#pigment'))el.disabled=rub||erase;
   ctx.clearRect(0,0,700,176);
   const stroke={tool:rub||erase?'pen':choice,color:tone.value,width:rub||erase?14:n('weight')*1.6,softness:rub||erase?.3:n('soft')/100,points};
   P.drawJournalInk(ctx,[stroke]);
   if(rub||erase){
    ctx.save();ctx.lineWidth=3;ctx.strokeStyle='#6d735f';ctx.setLineDash([8,6]);
    ctx.beginPath();
    if(rub)ctx.arc(353,92,Math.max(5,n('weight'))*1.6,0,2*Math.PI);
    else ctx.rect(24,22,652,132);
    ctx.clip();ctx.clearRect(0,0,700,176);ctx.stroke();ctx.restore();
    ctx.fillStyle='#315a48';ctx.font='30px sans-serif';ctx.textAlign='center';
    if(erase)ctx.fillText('轻点笔迹，擦除整笔',350,99);
   }
  }
  for(const el of panel.querySelectorAll('[data-color]'))el.onclick=()=>{tone.value=el.dataset.color;show();};
  for(const el of panel.querySelectorAll('.brushes button'))el.onclick=ev=>{
   ev.stopPropagation();choice=el.dataset.act.split('.')[1];show();
  };
  panel.oninput=show;
  $('#ink-save').onclick=()=>{
   pan=false;viewport();
   color=tone.value;weight=n('weight');softness=n('soft')/100;
   selected='';tool=choice;closeSheet();bounds();context();
  };
  show();
 }

 function segment(e){
  if(!e||!e.media)return;
  const m=Object.assign({},e.media),video=e.type==='video',duration=Math.round(m.duration*1000);
  const label=video?'视频片段':'音频片段',cmd=EditorUI.command;
  const control=(key,title)=>'<div class="cue-time">'+cmd('data-edge="'+key+'" data-ms="-100"','minusClip',title+'提前 0.1 秒')+
   '<label>'+title+'<input aria-label="'+title+'" type="range" id="cue-'+key+'" min="0" max="'+duration+'" step="1"><output></output></label>'+
   cmd('data-edge="'+key+'" data-ms="100"','plusClip',title+'推后 0.1 秒')+'</div>';
  sheet(label,'','');
  const panel=$('.sheet');panel.id='cue-panel';
  panel.innerHTML=EditorUI.header(label,'cue-save')+
   '<div class="cue-grid"><div><div class="cue-view">'+(m.poster?'<img src="'+esc(m.poster)+'" alt="视频封面">':icon(video?'video':'mic',42))+
   cmd('id="cue-audition"','playClip','预览所选片段')+'<output id="cue-span"></output></div><input id="cue-title" aria-label="片段名称" maxlength="120" placeholder="片段名称" value="'+esc(m.title)+'"></div>'+
   '<div><div class="cue-timeline" aria-hidden="true"><div class="cue-ruler"><i></i></div></div>'+
   '<div class="cue-times">'+control('start','起点')+control('end','终点')+'</div>'+
   '<div class="cue-modes">'+cmd('id="cue-loop"','repeatClip','循环播放','循环')+(video?cmd('id="cue-mute"','muteClip','静音播放','静音'):'')+cmd('id="cue-all"','rewind','恢复完整片段','全段')+'</div>'+
   '<div class="cue-warning">仅调整播放范围。分享整本手帐时，会附带完整原文件和声音。</div></div></div>';
  const start=$('#cue-start'),end=$('#cue-end'),audition=$('#cue-audition'),bar=$('.cue-ruler i');
  const clock=ms=>Math.floor(ms/60000)+':'+(Math.floor(ms%60000/10)/100).toFixed(2).padStart(5,'0');
  const ms=()=>[+start.value,+end.value];
  function refresh(a,b){
   m.start=a/1000;m.end=b/1000;
   if(m.end-m.start<.25)m.start=Math.max(0,m.end-.251);
   for(const [input,t] of [[start,a],[end,b]]){
    input.value=t;input.nextElementSibling.textContent=clock(t);
    input.setAttribute('aria-valuetext',t/1000+' 秒');
   }
   for(const btn of panel.querySelectorAll('[data-edge]')){
    const first=btn.dataset.edge==='start';
    btn.disabled=+btn.dataset.ms<0?(first?a===0:b-a<=250):(first?b-a<=250:b===duration);
   }
   bar.style.left=a/duration*100+'%';bar.style.width=(b-a)/duration*100+'%';
   $('#cue-loop').setAttribute('aria-pressed',m.loop);
   if(video)$('#cue-mute').setAttribute('aria-pressed',m.muted);
   $('#cue-span').textContent='选段  '+clock(b-a);
  }
  function adjust(first,time){
   const [a,b]=ms();
   if(first)refresh(clamp(time,0,b-250),b);
   else refresh(a,clamp(time,a+250,duration));
  }
  start.oninput=()=>adjust(true,+start.value);
  end.oninput=()=>adjust(false,+end.value);
  for(const btn of panel.querySelectorAll('[data-edge]'))btn.onclick=()=>{
   const first=btn.dataset.edge==='start';
   adjust(first,ms()[first?0:1]+Number(btn.dataset.ms));
  };
  // When the two positions nearly coincide each grip extends OUTSIDE its
  // endpoint. A stationary touch anywhere else takes the nearer endpoint.
  const track=$('.cue-timeline'),ruler=$('.cue-ruler');
  let drag;
  track.onpointerdown=ev=>{
   if(drag||ev.button!==0)return;
   const box=ruler.getBoundingClientRect(),x=ev.clientX-box.left,[a,b]=ms(),u=box.width/duration;
   const first=x<=(a+b)*u/2,delta=x-(first?a:b)*u;
   drag={id:ev.pointerId,first,u,left:box.left,offset:Math.abs(delta)<=18?delta:0};
   track.setPointerCapture(ev.pointerId);
   track.onpointermove(ev);
  };
  track.onpointermove=ev=>{
   if(!drag||drag.id!==ev.pointerId)return;
   adjust(drag.first,Math.round((ev.clientX-drag.left-drag.offset)/drag.u));
  };
  track.onpointercancel=track.onlostpointercapture=track.onpointerup=ev=>{
   if(drag&&drag.id===ev.pointerId)drag=null;
  };
  $('#cue-all').onclick=()=>refresh(0,duration);
  $('#cue-loop').onclick=()=>{m.loop=!m.loop;refresh(...ms());};
  if(video)$('#cue-mute').onclick=()=>{m.muted=!m.muted;refresh(...ms());};
  audition.onclick=()=>playJournalPart(e,m);
  $('#cue-save').onclick=()=>{
   if(sel()!==e)return closeSheet();
   m.title=$('#cue-title').value.trim();
   closeSheet();change(()=>{e.media=m;});
  };
  refresh(Math.min(Math.round(m.start*1000),duration-250),Math.min(duration,Math.round(m.end*1000)));
  Typing.schedule();
 }

 function editorActions(key,i,arg,e){
  switch(key){
   case 'segment':return segment(e);
   case 'lock':return change(()=>{
    if(P.ratioLocks.some(r=>r.id===arg))P.setRatioLock(e,arg,doc);
   });
   case 'fit':return change(()=>{e.photoFit=arg;});
   case 'dimensions':{
    const w=arg==='w',label=w?'宽度':'高度',max=Math.floor(w?doc.width-e.x:doc.height-e.y);
    return sheet('图片'+label,P.ratioLock(e)==='free'?'只调整这一边，保持另一边不变。':'保持比例，另一边会随之调整，最大不超过画纸。',
     '<label>原稿像素<input type="number" inputmode="numeric" id="edgeSize" min="1" max="'+max+'" value="'+Math.round(e[arg])+'"></label>'+
     b('resized.'+arg,'应用'+label,'primary top'));
   }
   case 'straight':return change(()=>{e.rotation=0;});
   case 'format':case 'font':return change(()=>{
    const part=e.title?'title':'body',style=P.textStyle(e,part),cy=e.y+e.h/2;
    const patch=key==='format'?{[arg]:!style[arg]}:{fontSize:clamp(style.fontSize+(arg==='larger'?2:-2),12,128)};
    P.applyTextStyle(e,patch,e.textStyleLinked===true&&key==='format'?'both':part);place(e,e.x+e.w/2,cy);
   });
   case 'panel':
    tool='';inspector=arg;
    if(arg==='page')selected='';
    context();bounds();return;
   case 'save':if(updateBook())toast('已保存到我的手帐');return;
   case 'zoom':
    if(!overview()){zoomed=true;viewport();context();}
    return;
   case 'undo':return replay(past,future);
   case 'redo':return replay(future,past);
   case 'stop':selected='';tool='';inspector='page';context();bounds();return;
   case 'rename':return sheet('手帐名','封面下的名字与画布内的文字分别保存。','<input id="bookName" maxlength="45" value="'+esc(doc.title)+'">'+b('named','保存名称','primary top'));
   case 'photo':return sheet('添加照片','从本机照片或观察记录添加一张。',b('import.photo','从相册选图','primary','image')+row('asset:photo','我的素材','从手帐和笔记复用照片','image')+
    '<div class="box top">'+photoAssets().map((r,j)=>row('sd:observation.'+j,r.name,r.date,'image',r.photo)).join('')+'</div>');
   case 'observation':{
    const r=photoAssets()[i];
    return change(()=>addAsset({type:'photo',src:r.photo,width:r.width||600,height:r.height||450}));
   }
   case 'metadata':return addMetadata();
   case 'clips':return sheet('让这一页动起来','从系统文件中选择一段录音或视频。原文件的副本仅存本机，单个文件不超过 48 MB。音视频请在阅读页点按播放。',
    (BookMix.has(doc)?row('sd:mix','配乐与播放','整本配乐、循环与多轨叠播','mic'):'')+
    row('sd:import.narrate','录制本页旁白','1–60 秒 · 先试听，再加入这一页','mic')+row('asset:clips','我的素材','已有录音与视频','storage')+row('sd:import.audio','导入录音','最长 5 分钟 · M4A、MP3、AAC、WAV、OGG','mic')+
    row('sd:import.video','导入视频','最长 1 分钟 · MP4、MOV','film'));
   case 'import':
    if(!native.insert)return toast('请更新安卓客户端。');
    busy=true;assetJob=arg;native.insert(arg==='bg'?'photo':arg);return;
   case 'text':
    selected='';bounds();context();textForm(P.element('text',{font:'hand',fontSize:36,w:620}));
    if(doc.elements.some(e=>e.type==='photo'))$('#kitTitle').insertAdjacentHTML('beforebegin',row('sd:metadata','从照片插入信息','选择本页照片与字段','image'));
    return;
   case 'type':return textForm(e);
   case 'adjust':{
    const p=P.photoAppearance(e,doc);
    return sheet('调整素材','在画布上也可以双指旋转、缩放。',
     range('rotate','旋转',-180,180,1,((Math.round(e.rotation)%360+540)%360)-180)+range('size','大小 %',20,230,1,100)+
     range('opacity','不透明度',.1,1,.01,e.opacity==null?1:e.opacity)+
     (e.type==='photo'?range('corner','圆角',0,5,1,e.cornerRadius||0)+range('border','白边',0,12,1,p.border)+
      '<div class="kit-pair">'+colorField('edge','边框颜色',p.color)+select('shade','阴影',['无','柔和','浮起'],['none','soft','lift'].indexOf(p.shadow))+'</div>':'')+
     b('adjusted','应用调整','primary top'));
   }
   case 'crop':return composePhoto(e,false);
   case 'bgcrop':return composePhoto(doc.backgroundImage,true);
   case 'layers':return sheet('图层','从上到下排列，笔迹始终位于最上层。',
    (e?pair(b('raise','上移一层')+b('lower','下移一层'))+pair(b('copy','复制素材')+b('remove','移除素材','danger')):'')+
    '<div class="box top">'+(doc.elements.slice().reverse().map(o=>row('sd:select.'+o.id,P.elementLabel(o,doc),o===e?'已选中':'',o.type==='text'?'type':'layers',o.type==='photo'?o.src:'')).join('')||'<p>从照片或文字开始吧。</p>')+'</div>');
   case 'select':selected=arg;tool='';inspector='item';context();bounds();return;
   case 'copy':return change(()=>{const c=P.copy(e);c.id=P.uid();delete c.photoId;insert(c);place(c,e.x+e.w/2+24,e.y+e.h/2+24);});
   case 'raise':case 'lower':return change(()=>{
    const at=doc.elements.indexOf(e);
    doc.elements.splice(at,1);doc.elements.splice(clamp(at+(key==='raise'?1:-1),0,doc.elements.length),0,e);
   });
   case 'remove':return change(()=>{
    doc.elements=doc.elements.filter(o=>o!==e);if(doc.headingId===selected)delete doc.headingId;
    for(const o of doc.elements)if(o.photoId===selected)delete o.photoId;
    selected='';
   });
   case 'ornament':return sheet('添加装饰','轻点添加，再拖到合适的位置。','<div class="kit-picks ornaments">'+P.journalDecorations.map((o,j)=>
    '<button data-act="sd:deco.'+j+'"><img loading="lazy" src="art-'+o.id+'.png"><span>'+esc(o.name)+'</span></button>').join('')+'</div>');
   case 'deco':return change(()=>{
    const o=P.journalDecorations[i],r=o.width/o.height;
    insert(P.element(o.id,{w:160,h:160/r,ornamentOriginalRatio:r,ornamentRatioLocked:true}));
   });
   case 'ink':return brushPanel();
   case 'paper':return pickPaper();
   case 'preset':return change(()=>{
    const name=P.journalPresets[i].variants[doc.ratio].file;
    doc.backgroundImage=P.newJournalBackground('/journal/assets/papers/'+name,doc.width,doc.height,true);doc.paper='plain';
   });
   case 'clearbg':return change(()=>{delete doc.backgroundImage;});
   case 'texture':return change(()=>{doc.paper=P.papers[i].id;});
   case 'tint':return sheet('自选底色','选择素纸可直接呈现底色。',colorField('tint','纸色',doc.background)+b('tinted','应用底色','primary top'));
   case 'backdrop':{
    const bg=doc.backgroundImage;
    return sheet('调整底图','调亮可让深色文字更清晰。',range('light','提亮',0,1,.01,bg.lighten)+range('dim','压暗',0,1,.01,bg.darken)+range('grain','纸纹',0,1,.01,bg.textureOpacity)+b('bgset','应用底图','primary top'));
   }
   case 'layout':return Layout.open(doc,next=>{
    if(!doc||page!=='studio'||next.id!==doc.id||P.journalPageId(next)!==P.journalPageId(doc))return;
    closeSheet();
    change(()=>{doc=next;selected='';tool='';inspector='page';});
   },ratioList,arg==='story');
   case 'arrange':return change(()=>{
    const photos=doc.elements.filter(o=>o.type==='photo');
    if(!photos.length||photos.length>6)throw Error('自动排版适用于 1 至 6 张照片。');
    doc.variant=doc.variant%3+1;
    const composed=P.copy(doc);
    if(P.composePage(composed))doc=composed;
    else P.reflowJournalPhotos(doc);
   });
   case 'quick':return editorActions(arg,0,null,e);
   case 'quickPage':return editorActions('add');
   case 'add':case 'duplicate':case 'erasePage':case 'earlier':case 'later':case 'cover':
    return change(()=>{
     if(key==='add'||key==='duplicate')doc=P.addJournalPage(doc,key==='duplicate');
     if(key==='erasePage'){
      const id=pendingPage;pendingPage='';
      if(!id||count()<2)return;
      doc=P.removeJournalPage(doc,id);
     }
     if(key==='earlier'||key==='later')doc=P.moveJournalPage(doc,key==='earlier'?-1:1);
     if(key==='cover')doc=P.setJournalCoverPage(doc);
     selected='';tool='';inspector='page';
    });
   case 'removePage':{
    const n=Number.isInteger(i)?i:num(),p=doc.pages&&doc.pages[n];
    if(!p||count()<2||page!=='studio')return;
    pendingPage=p.id;
    return sheet('删除第 '+(n+1)+' 页？',(p.id===doc.coverPageId?'保留的第一页将成为封面。':'')+'离开编辑器前可撤销。',b('erasePage','删除这一页','danger'));
   }
  }
 }
 function apply(key,arg,e){
  if(key==='gallery'){
   if(albumSelection.length>=pickLimit()||picks.length>=12){
    toast(picks.length>=12?'请先开始创作，还能在画布中添加照片':'已选 '+pickLimit()+' 张，取消一张后可以继续添加');
    return true;
   }
   remember();busy=true;assetJob='start';native.insert('photo');return true;
  }
  if(key==='proof'){
   const items=albumSelection.map(id=>picks.find(r=>r.id===id)||byId(id)).filter(Boolean);
   const prefs=preferences();
   Edition.open(items,{sub:prefs.sub,look:treatment(prefs),extracts:items.map(r=>brief(r,prefs)),title:$('#bookTitle').value.trim()||'观鸟手记',ratio:ratioList[+$('#bookRatio').value],
    style:styleList[+$('#bookStyle').value]},book=>{
     if(books().some(b=>b.id===book.id))return toast('手帐编号重复，请重新排版。');
     const prev=doc;doc=book;
     if(!updateBook()){doc=prev;return;}
     closeSheet();launch(book,'studio');
   });
   return true;
  }
  if(key==='earlierPhoto'||key==='laterPhoto'){
   const i=Number(arg),j=i+(key==='earlierPhoto'?-1:1);
   if(albumSelection[i]&&albumSelection[j]){
    [albumSelection[i],albumSelection[j]]=[albumSelection[j],albumSelection[i]];
    pageHint();toast('已移至第 '+(j+1)+' 张');
   }
   return true;
  }
  if(key==='check'){
   const r=[...picks,...photoAssets()][+arg],id=r.id;
   if(albumSelection.includes(id))albumSelection=albumSelection.filter(k=>k!==id);
   else if(albumSelection.length<pickLimit())albumSelection.push(id);
   else return toast('最多选择 '+pickLimit()+' 张照片');
   $('[data-act="sd:check.'+arg+'"]').setAttribute('aria-pressed',albumSelection.includes(id));
   $('#kit-count').textContent=albumSelection.length+' / '+pickLimit();pageHint();return true;
  }
  if(key==='create'||key==='composeAI'){create(key==='composeAI');return true;}
  if(key==='resized'){
   const input=$('#edgeSize'),value=n('edgeSize');
   if(!Number.isInteger(value)||value<1||value>Number(input.max)){
    toast('请输入 1 到 '+input.max+' 之间的整数');return true;
   }
   const before=snapshot();
   P.resizePhoto(e,arg,value,doc);
   if(commit(before)){closeSheet();context();draw();}
   return true;
  }
  const actions={
   named:()=>{doc.title=val('bookName').trim()||doc.title;},
   write:()=>{
    const title=val('kitTitle'),text=val('kitBody');
    const layer=e||P.element('text',{w:620});
    const linked=$('#kitLinked').checked,body=styleFor('body'),head=styleFor('title');
    Object.assign(layer,{title,text,maxLines:0,textStyleLinked:linked});
    P.applyTextStyle(layer,linked?{...body,fontSize:head.fontSize}:head,'title');
    P.applyTextStyle(layer,body,'body');
    if(!e)insert(layer);
    else place(e,e.x+e.w/2,e.y+P.fullTextHeight(e,doc)/2);
   },
   adjusted:()=>{
    const base=P.copy(e);
    scale(e,base,n('size')/100);
    e.rotation=n('rotate');e.opacity=n('opacity');
    if(e.type==='photo')Object.assign(e,{cornerRadius:n('corner'),borderWidth:n('border'),borderColor:val('edge'),photoShadow:['none','soft','lift'][n('shade')]});
    place(e,base.x+base.w/2,base.y+base.h/2);
   },
   tinted:()=>{doc.background=val('tint');doc.paper='plain';},
   bgset:()=>Object.assign(doc.backgroundImage,{lighten:n('light'),darken:n('dim'),textureOpacity:n('grain')})
  };
  if(Object.hasOwnProperty.call(actions,key)){
   if(key==='write'&&!(val('kitTitle').trim()||val('kitBody').trim())){toast('请先写一点文字');return true;}
   const before=snapshot();actions[key]();
   if(commit(before)){closeSheet();render();}
   return true;
  }
  return false;
 }
 function act(action){
  const [key,arg]=action.split('.'),i=Number(arg),e=doc&&sel();
  if(key==='plan')return Layout.act(arg);
  if(apply(key,arg,e))return;
  const caught=key==='dropBook'&&overlay.querySelector('.catcher.perched');
  closeSheet();
  switch(key){
   case 'at':return Deck.step(i);
   case 'library':return Deck.library();
   case 'choose':Deck.select(books()[i].id);return render();
   case 'records':window.scrollTo(0,Math.max(0,$('#logbook').getBoundingClientRect().top+scrollY-$('header').offsetHeight));return;
   case 'samples':case 'mine':return Deck.demo(key==='samples');
   case 'copySample':return sheet('以此为底稿？','会在我的手帐中创建一份可自由编辑的副本。',b('sample','创建副本','primary'));
   case 'sample':return sample();
   case 'resumeBook':return launch(books()[0],'studio');
   case 'revise':return launch(books()[i],'studio');
   case 'offer':return offer(arg==null?null:i);
   case 'deliver':return deliver(arg);
   case 'discard':return discard();
   case 'dropBook':{
    const d=Deck.current(),j=books().indexOf(d);
    if(j<0||d.id!==pendingRemoval)return;
    pendingRemoval=null;
    const entry=Originals.move(d);
    if(entry){
     const next=books()[Math.min(j,books().length-1)];
     const delay=Pelican.swallow(caught);
     Deck.select(next?next.id:'');P.clearImages();render();Originals.undo(entry,delay);
    }
    return;
   }
   case 'new':return newBook(undefined,arg==='story',arg==='smart');
   case 'record':return newBook(byId(current));
   case 'read':return launch(books()[i],'readBook');
   case 'edit':inspector='page';page='studio';tool='';render();return;
   case 'done':resetView();page='readBook';tool='';selected='';render();return;
   case 'more':return sheet('管理手帐',doc.title,b('rename','修改手帐名')+b('offer.'+num(),'分享与导出','secondary top','share')+(page==='studio'?b('layers','图层','secondary top')+b('done','阅读手帐','primary top'):'')+b('delete','删除这本手帐','danger top'));
   case 'delete':return sheet('移到原稿回收站？','保留手帐及其素材，不影响原始观察。',b('deleted','移入回收站','danger'));
   case 'deleted':{
    const entry=Originals.move(books().find(b=>b.id===doc.id));
    if(entry){finish();go('journal',true);Originals.undo(entry);}
    return;
   }
   case 'whole':return Reading.send(doc);
   case 'pdf':sharing={id:doc.id,index:num()};return sheet('保存整本 PDF','共 '+count()+' 页。仅导出画面，音视频保留静态封面。请确认画面中没有需要隐藏的信息。',b('deliver.pdf','选择保存位置','primary','paper'));
   case 'send':return sheet('导出当前页','将导出画面上的全部文字和图片，请先确认没有隐私信息。音视频只显示静态封面。',b('export','保存为图片','primary')+b('share','分享给其他应用','secondary top','share'));
   case 'export':case 'share':{
    const c=$('#artboard');
    if(c.dataset.ready!=='yes')return toast('请等待页面绘制完成');
    try{native.send(paperJpeg(c,.95).split(',')[1],key==='share');}catch(err){toast('请稍后再试');}
    return;
   }
   case 'film':return Film.open(doc);
   case 'mix':return BookMix.edit(doc,num(),settings=>change(()=>{doc.playback=settings;}));
   case 'play':{
    const clip=doc.elements.find(o=>o.id===arg);
    if(clip&&clip.media){
     if(page==='readBook')BookMix.direct(clip);else playJournalPart(clip);
    }
    return;
   }
   case 'prev':case 'next':return turn(num()+(key==='next'?1:-1));
   case 'page':return turn(i);
   case 'pages':return pageIndex();
   default:return editorActions(key,i,arg,e);
  }
 }
 document.addEventListener('input',ev=>{
  if(ev.target.matches('.kit-slider input'))ev.target.nextElementSibling.textContent=ev.target.value;
 });
 function reuse(item){
  if(!doc||page!=='studio')return;
  assetJob='';change(()=>addAsset(item));
 }
 return {adopt,fromPeriod,textContext,reuse,act,overview,editor,reader,portal,mount,finish,imported,files,release,cancelPicks};
})();
