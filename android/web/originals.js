'use strict';
// Editable originals live in the same atomic snapshot as the active deck.
// Never expire a book or release its media on a timer. Only the undo shortcut expires.
const Originals=(()=>{
 const P=PaperKit,active=()=>data.books||[],bin=()=>data.bookBin||[];
 const day=stamp=>{
  const d=new Date(stamp);
  return isNaN(+d)?'':[d.getFullYear(),('0'+(1+d.getMonth())).slice(-2),('0'+d.getDate()).slice(-2)].join('-');
 };
 // Saved books mirror the active page at the root. Reading thumbnails and
 // search results must not deep-copy the whole document or its edit history.
 const pages=d=>d.version===2&&d.pages?d.pages:[d];
 const pageCount=d=>pages(d).length+' 页';
 function cover(d){
  const leaf=d.version===2&&d.coverPageId!==d.activePageId?pages(d).find(p=>p.id===d.coverPageId)||d:d;
  const p=leaf.elements.find(e=>e.type==='photo'&&e.src);
  const src=p&&p.src;
  const photo=src&&/^(?:local\/[a-zA-Z0-9_.-]+|(?:common-kingfisher|mandarin-water|honghu-lotus)\.jpg)$/.test(src);
  return '<span class="stock-icon">'+icon('journal',21)+(photo?'<img alt="" loading="lazy" decoding="async" src="'+esc(tileSource(src))+'">':'')+'</span>';
 }
 function valid(){
  const a=bin();
  return Array.isArray(a)&&a.every(e=>e&&typeof e.id==='string'&&/^[a-z0-9-]+$/i.test(e.id)&&P.validJournal(e.book))&&
    new Set(a.map(e=>e.id)).size===a.length;
 }
 function move(d){
  if(!valid()||!active().includes(d)){toast('手帐已变化，原稿仍在。请重新打开。');return;}
  if(bin().length>=40){toast('原稿回收站已满，请先整理其中的手帐。');return;}
  const entry={id:P.uid(),book:d,at:Date.now()};
  if(bin().some(a=>a.id===entry.id))return;
  if(!patch({books:active().filter(b=>b!==d),bookBin:[entry,...bin()]}))return;
  return entry;
 }
 function undo(e,delay=0){
  clearTimeout(timer);
  const toastBox=$('#toast');
  // Give undo its full lifetime after the bird has left. A newer status
  // message can still cancel this pending toast through the shared timer.
  if(delay){
   toastBox.textContent='';
   timer=setTimeout(()=>undo(e),delay);
   return;
  }
  toastBox.innerHTML='<span>已移入原稿回收站</span>'+btn('orig:restore,'+e.id,'撤销','undo-book');
  const button=toastBox.lastChild;
  timer=setTimeout(()=>{if(button.isConnected)toastBox.textContent='';},6500);
 }
 function binList(){
  if(!valid())return toast('无法读取回收站，已保留本机原稿。');
  const cards=bin().map(e=>{
   const d=e.book,copy=active().some(x=>x.id===d.id);
   return '<div class="recover-book">'+cover(d)+'<div><b>'+esc(d.title)+'</b><small>'+day(e.at)+' 移入 · '+pageCount(d)+'</small>'+
    btn('orig:'+(copy?'copy':'restore')+','+e.id,copy?'恢复为副本':'恢复','restore-copy','rewind')+'</div>'+
    circle('orig:ask,'+e.id,'bin','永久删除「'+esc(d.title)+'」')+'</div>';
  }).join('');
  sheet('原稿回收站','仅限本机原稿 · '+bin().length+' / 40 册',
    '<div class="book-list">'+(cards||empty('journal','没有已删除的原稿','收到的手帐请在「鸟友手帐」里管理。'))+'</div>'+
    '<p>原稿和素材保留在本机，直到你永久删除。导出备份前，请先恢复要保留的手帐。</p>');
  $('.sheet').classList.add('originals');
  $('.originals [data-act="close"] span').textContent='完成';
 }
 let pending;
 function act(arg){
  const [op,id]=arg.split(',');
  if(op==='bin')return binList();
  if(!valid())return toast('请重新检查本机回收站。');
  const e=bin().find(n=>n.id===id);
  if(!e)return toast('手帐已变化，请刷新。');
  const remain=bin().filter(n=>n!==e);
  if(op==='ask'){
   pending=e;
   return sheet('永久删除「'+e.book.title+'」？','将删除这份原稿和仅由它使用的素材。此操作无法撤销。',
    btn('orig:purge,'+e.id,'永久删除','danger top','bin'));
  }
  if(op==='purge'&&pending===e&&$('.sheet [data-act="orig:purge,'+id+'"]')){
   if(!patch({bookBin:remain}))return;
   pending=null;Studio.release(P.journalMedia(e.book).map(a=>a.src));P.clearImages();
   render(scrollY);binList();return;
  }
  if(op!=='restore'&&op!=='copy')return;
  let d=e.book;
  if(op==='copy'){
   d=P.copy(d);d.id='restored-'+P.uid();d.title=Array.from(d.title).slice(0,990).join('')+'（恢复副本）';
  }
  if(active().some(n=>n.id===d.id))return binList();
  if(!P.validJournal(d))return toast('原稿暂时无法恢复，已保留副本。');
  if(!patch({books:[d,...active()],bookBin:remain}))return;
  pending=null;closeSheet();Deck.select(d.id);
  if(page==='journal')render();else render(scrollY);
  toast('已恢复到「我的手帐」');
 }
 let grid=true;
 function library(){
  sheet('我的创作','',
   '<input type="search" id="lookup" aria-label="查找手帐" placeholder="搜索标题、正文或日期">'+
   '<div class="folio-links">'+['全部','3:4','1:1','4:3'].map((a,i)=>'<button class="chip" data-ratio="'+i+'">'+(i?'<i class="shape"></i>':'')+a+'</button>').join('')+'</div>'+
   '<div class="book-sort-tools"><select aria-label="排列方式" id="book-sort"><option value="updatedAt">最近修改</option><option value="createdAt">创建时间</option></select>'+
   btn('orig:bin','回收站 '+bin().length,'bin-count','bin')+'</div>'+
   '<details class="book-dates"><summary>按日期筛选</summary><div class="pairs"><label>从<input type="date" id="book-from"></label><label>至<input type="date" id="book-to"></label></div></details>'+
   '<div class="between"><b id="library-count"></b><button id="shelf-mode"></button></div>'+
   '<div id="matches" class="book-list"></div>');
  $('.sheet').classList.add('originals');
  let ratio=0;
  // Index text lazily once per sheet. Keep ink, audio, images and data URLs out of it.
  const searchable=new Map();
  function text(d){
   if(!searchable.has(d))searchable.set(d,[d.title,day(d.updatedAt),day(d.createdAt)].concat(
    pages(d).map(p=>(p.id===d.activePageId?d:p).elements.map(e=>[e.title,e.text,e.label].filter(v=>typeof v==='string').join(' ')).join(' '))).join(' ').toLowerCase());
   return searchable.get(d);
  }
  function mode(){
   $('#matches').classList.toggle('shelf-grid',grid);
   $('#shelf-mode').innerHTML=icon(grid?'list':'grid',18)+'<span>'+(grid?'列表':'封面')+'</span>';
  }
  $('#shelf-mode').onclick=()=>{grid=!grid;mode();};mode();
  function filter(){
   const q=$('#lookup').value.toLowerCase().trim(),key=$('#book-sort').value,from=$('#book-from').value,to=$('#book-to').value;
   const rows=active().map((d,i)=>({d,i,time:Date.parse(d[key]||d.updatedAt)||0})).filter(({d,time})=>
    (!q||text(d).includes(q))&&(!ratio||d.ratio===['','3:4','1:1','4:3'][ratio])&&
    (!from||time&&day(time)>=from)&&(!to||time&&day(time)<=to)).sort((a,b)=>b.time-a.time||a.i-b.i);
   const list=$('#matches');
   $('#library-count').textContent=rows.length+' 本手帐';
   const hits=rows.map(({d,i,time})=>'<button class="cell" data-act="sd:choose.'+i+'">'+cover(d)+'<div class="body"><b>'+esc(d.title)+'</b>'+
    '<small>'+(time?day(time)+' · ':'')+pageCount(d)+'</small><small>'+esc(d.ratio)+' · 第 '+(active().length-i)+' 册'+'</small></div>'+icon('right',16)+'</button>').join('');
   list.innerHTML=from&&to&&from>to?'<p>开始日期不能晚于结束日期。</p>':hits||'<p>没有符合条件的手帐。</p>';
   overlay.querySelectorAll('[data-ratio]').forEach((el,i)=>el.setAttribute('aria-pressed',i===ratio));
  }
  $('#lookup').oninput=filter;
  overlay.querySelectorAll('select,input[type=date]').forEach(el=>el.onchange=filter);
  overlay.querySelectorAll('[data-ratio]').forEach((el,i)=>el.onclick=()=>{ratio=i;filter();});
  filter();
 }
 return {move,undo,act,library,bin};
})();
