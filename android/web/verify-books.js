'use strict';
// Manual sign-off is a local checklist. Only the book ID and, after explicit
// confirmation, revision time are retained. A file scan cannot mark a book read.
const BookCheck=(()=>{
 function pending(){
  const arr=data.reviewImported;
  return Array.isArray(arr)?arr.filter(r=>r&&typeof r.id==='string'):[];
 }
 function attach(next,incoming){
  const ids=new Set(incoming.map(b=>b.id));
  const rows=pending().filter(r=>!ids.has(r.id));
  for(const book of incoming)rows.push({id:book.id});
  const prior=next.reviewImported;
  next.reviewImported=rows;
  // Preserve the previous checklist if the optional new entries would block a restore.
  if(JSON.stringify(next).length<=4000000)return true;
  if(prior!==undefined)next.reviewImported=prior;
  else delete next.reviewImported;
  return false;
 }
 function list(){
  const current=new Map((data.books||[]).map((book,index)=>[book.id,{book,index}]));
  return pending().map((r,i)=>{
   const {book,index}=current.get(r.id)||{};
   const verified=book&&r.stamp!==undefined&&r.stamp===String(book.updatedAt||'');
   return {i,r,book,index,verified};
  });
 }
 const count=rows=>rows.reduce((n,row)=>row.verified?n+1:n,0);
 function card(){
  const rows=list();
  if(!rows.length)return '';
  return '<section class="grove-receipt"><b>导入手帐 · 已核对 '+count(rows)+' / '+rows.length+' 本</b>'+
    '<small>请逐本翻页、播放音视频，并在重启后复核。保留原设备与备份。</small>'+
    '<div class="check-actions">'+btn('verify:open','逐本核对','primary','journal')+btn('shelf:scan','检查素材','secondary','search')+'</div></section>';
 }
 let readingId='';
 function open(returnId){
  const rows=list();
  if(!rows.length)return toast('暂无待核对的手帐');
  const f=FieldPages.push('导入核对单','verify-books');
  const index=returnId?rows.findIndex(x=>x.r.id===returnId):-1;
  f.review={limit:Math.max(24,index+1)};
  fill(f);
  if(index>=0){
   const button=f.body.querySelector('[data-act="verify:toggle,'+index+'"]');
   if(button){button.scrollIntoView({block:'center'});button.focus({preventScroll:true});}
  }
 }
 function fill(f){
  const rows=list(),total=count(rows),scroll=f.body.scrollTop;
  f.body.innerHTML='<section class="check-top"><div><b>已核对 '+total+' / '+rows.length+' 本</b><button data-act="verify:clear">清空核对单</button></div>'+
   '<progress value="'+total+'" max="'+rows.length+'"></progress>'+
   '<small>先翻页查看照片，并播放音视频。返回后手动标记。按导入顺序编号，同名也分开。手帐修改后需要复核。</small></section>'+
   rows.slice(0,f.review.limit).map(({r,book,i,verified})=>{
    const num=String(i+1).padStart(2,'0');
    if(!book)return '<section class="check-missing">'+num+'　当前书架中找不到这本手帐，请检查回收站或备份。</section>';
    const files=new Set(PaperKit.journalMedia(book).map(e=>e.src).filter(src=>src?.startsWith('local/')));
    const details=((book.pages||[]).length||1)+' 页 · '+files.size+' 份本机素材';
    return '<div class="check-book"><button data-act="verify:read,'+i+'"><i>'+num+'</i><div><b>'+esc(book.title||'未命名手帐')+'</b><small>'+details+
     ' · '+esc(String(book.updatedAt||'').slice(0,10))+'</small></div>'+icon('right',15)+'</button>'+
     '<button data-act="verify:toggle,'+i+'" aria-label="第 '+num+' 本，'+(verified?'取消核对':'标为已核对')+'" aria-pressed="'+!!verified+'">'+
     (verified?icon('check',15)+'核对过':r.stamp!==undefined?'需复核':'标记')+'</button></div>';
   }).join('')+
   (rows.length>f.review.limit?btn('verify:more','再看 24 本','secondary top'):'');
  f.body.scrollTop=scroll;
 }
 function act(arg){
  const [key,val]=arg.split(',');
  if(key==='open')return open();
  const f=FieldPages.current();
  if(!f?.review)return;
  if(key==='clear')return sheet('清空核对单？','只移除本机核对标记与列表，书架、原件和备份都会保留。',btn('verify:confirm','仅清空核对单','primary'));
  if(key==='confirm'){
   if(patch({reviewImported:[]})){closeSheet();FieldPages.pop(true,true);render(window.scrollY);}
   return;
  }
  if(key==='more'){f.review.limit+=24;return fill(f);}
  const row=list()[+val];
  if(!row?.book)return;
  if(key==='read'){
   readingId=row.r.id;
   FieldPages.pop(true,true);
   Studio.act('read.'+row.index);
   return;
  }
  if(key==='toggle'){
   const next=pending();
   next[+val]=row.verified?{id:row.book.id}:{id:row.book.id,stamp:String(row.book.updatedAt||'')};
   if(!patch({reviewImported:next}))return;
   const block=root.querySelector('.grove-receipt');
   if(block)block.outerHTML=card();
   fill(f);Outing.hit();
   const active=f.body.querySelector('[data-act="verify:toggle,'+val+'"]');
   if(active)active.focus({preventScroll:true});
  }
 }
 function returned(){
  const id=readingId;readingId='';
  if(id&&page==='storage')open(id);
 }
 return {card,act,attach,returned};
})();
