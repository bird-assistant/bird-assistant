'use strict';
// Parse a shelf as content. Account state, preferences, history, permissions
// and file paths outside this specific archive cannot be supplied by a ZIP.
const Transfer=(()=>{
 const check=ok=>{if(!ok)throw Error('archive');};
 const P=PaperKit;
 const safeId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(x)&&!(x in Object.prototype);
 const text=v=>{check(v==null||typeof v==='string'&&v.length<=60000);return v||'';};
 const point=p=>{
  if(!p)return null;
  check(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180);
  return p;
 };
 function read(token){
  const raw=JSON.parse(native.archiveRead(token,false)),names=JSON.parse(native.archiveRead(token,true));
  return project(raw,names);
 }
 // Rehearse the same schema checks before file creation, without mutating
 // the snapshot, accepting a ZIP or reading a single file into JavaScript.
 function validateCopy(value){
  const raw=JSON.parse(JSON.stringify(value)),names={};
  function index(v){
   if(v&&typeof v==='object')Object.values(v).forEach(index);
   else if(typeof v==='string'&&v.startsWith('local/'))names[v]=v;
  }
  index(raw);project(raw,names);
 }
 function project(raw,names){
  const bird=raw.kind==='bird-assistant-local-backup';
  const incoming=bird?BackupFormat.project(raw,names):raw;
  const media=/^local\/[a-f0-9-]{36}\.(jpg|png|webp|mp4|mov|mp3|m4a|aac|wav|ogg)$/;
  function path(v,kind='photo'){
   if(!v)return '';
   if(kind==='photo'&&/^(?:\/journal\/assets\/papers\/[a-z0-9-]+|mandarin-water|common-kingfisher|honghu-lotus|summer-palace)\.jpg$/.test(v))return v;
   check(typeof v==='string'&&(bird?/^bird-backup:media-[0-9]{1,5}$/.test(v):media.test(v))&&Object.prototype.hasOwnProperty.call(names,v));
   const fresh=names[v];check(typeof fresh==='string'&&media.test(fresh)&&(bird||v.slice(v.lastIndexOf('.'))===fresh.slice(fresh.lastIndexOf('.'))));
   check((kind==='photo'?/\.(jpg|png|webp)$/:kind==='video'?/\.(mp4|mov)$/:/\.(mp4|mp3|m4a|aac|wav|ogg)$/).test(fresh));
   return fresh;
  }
  // Keep the mini-program's score scale and provenance separate from local 8-bit ranks.
  function wechatResult(a){
   const label=x=>text(x).slice(0,200);
   const candidates=rows=>{
    check(Array.isArray(rows)&&rows.length<=50);
    return rows.map(c=>{
     check(['relative_similarity','dongniao_confidence','birdnet_confidence','mock'].includes(c.scoreType));
     check(Number.isFinite(c.score)&&c.score>=0&&c.score<=1);
     return {name:label(c.name),scientificName:label(c.scientificName),score:c.score,scoreType:c.scoreType};
    });
   };
   check(['photo','audio'].includes(a.kind)&&Array.isArray(a.subjects)&&a.subjects.length<=32);
   return {kind:a.kind,example:!!a.example,model:{name:label(a.model.name),revision:label(a.model.revision)},
    candidates:candidates(a.candidates),subjects:a.subjects.map(s=>({candidates:candidates(s.candidates)}))};
  }
  function record(r){
   const n={id:r.id,name:text(r.name)||'待辨认',latin:text(r.latin),date:text(r.date),place:text(r.place),
    note:text(r.note),fav:!!r.fav,photo:path(r.photo),point:point(r.point),theme:[0,1,2].includes(r.theme)?r.theme:0};
   if(Outing.valid(r.quantity))n.quantity=r.quantity;
   if(n.date&&typeof r.observedTime==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(r.observedTime))n.observedTime=r.observedTime;
   if(r.sourcePhoto)n.sourcePhoto=path(r.sourcePhoto);
   if(r.clip){
    check(['audio','video'].includes(r.clip.type)&&r.clip.src);
    n.clip={type:r.clip.type,src:path(r.clip.src,r.clip.type)};
   }
   if(r.wechatResult)n.wechatResult=wechatResult(r.wechatResult);
   for(const key of ['width','height','sourceWidth','sourceHeight'])if(Number.isInteger(r[key])&&r[key]>0&&r[key]<=50000)n[key]=r[key];
   if(r.identification){
    const ev=r.identification;
    check(Array.isArray(ev.groups)&&ev.groups.length<=16);
    n.identification={model:text(ev.model).slice(0,96),groups:ev.groups.map(g=>{
     check(['自动定位','手动选框','画面中央'].includes(g.kind)&&Array.isArray(g.results)&&g.results.length<=3);
     return {kind:g.kind,name:text(g.name).slice(0,100),results:g.results.map(x=>{
      check(Number.isInteger(x.score)&&x.score>=0&&x.score<=255);
      return {name:text(x.name).slice(0,100),latin:text(x.latin).slice(0,120),score:x.score};
     })};
    })};
   }
   if(r.sound){
    const {src,startMs,endMs,durationMs,bird}=r.sound;
    check(src&&[startMs,endMs,durationMs].every(Number.isSafeInteger)&&startMs>=0&&endMs>startMs&&endMs<=durationMs);
    n.sound={src:path(src,'audio'),startMs,endMs,durationMs};
    if(bird)n.sound.bird={name:text(bird.name),latin:text(bird.latin),source:bird.source==='birdnet'?'birdnet':''};
    n.adoptedSound=!!r.adoptedSound;
   }
   return n;
  }
  function book(value){
   const d=P.portableJournal(value);
   check([d.width,d.height].every(Number.isSafeInteger)&&d.width*d.height<=12000000);
   check(['1:1','4:3','3:4'].includes(d.ratio));
   for(const page of [d,...(d.pages||[])]){
    check(safeId(page.id));
    for(const e of page.elements)check(safeId(e.id));
   }
   for(const a of P.journalMedia(d)){
    check(a.src);
    a.src=path(a.src,a.media?a.type:'photo');
    if(a.media)check(a.src.endsWith('.'+a.media.format));
   }
   check(P.validJournal(d));return d;
  }
  function attachment(a){
   check(a&&['photo','audio','video'].includes(a.type)&&a.src);
   const item={type:a.type,src:path(a.src,a.type)};
   // Preserve the baked image AND its editable original. Import only
   // the numeric crop settings consumed by Framing, never arbitrary fields.
   if(a.type==='photo'){
    if(a.original)item.original=path(a.original);
    if(Number.isInteger(a.shape)&&a.shape>=0&&a.shape<=4)item.shape=a.shape;
    for(const key of ['width','height'])if(Number.isInteger(a[key])&&a[key]>0&&a[key]<=50000)item[key]=a[key];
    if(a.crop){
     const {angle,zoom,cropX,cropY,mode,rim,paint}=a.crop;
     check([0,90,180,270].includes(angle)&&['cover','contain'].includes(mode)&&
      Number.isFinite(zoom)&&zoom>=.5&&zoom<=3&&[cropX,cropY].every(n=>Number.isFinite(n)&&n>=0&&n<=100)&&
      [0,1,2,3].includes(rim)&&[0,1,2].includes(paint));
     item.crop={angle,zoom,cropX,cropY,mode,rim,paint};
    }
   }else{
    const m=a.media;
    check(P.validJournalClip(a.type,m)&&item.src.endsWith('.'+m.format));
    const {version,duration,start,end,loop,muted,title,format}=m;
    item.media={version,duration,start,end,loop,muted,title,format};
    if(m.poster){item.media.poster=path(m.poster);item.media.posterPersisted=true;}
   }
   return item;
  }
  function memo(n){
   const row={id:n.id,body:text(n.body),title:text(n.title),date:text(n.date),tags:text(n.tags),folder:text(n.folder),
    pin:!!n.pin,link:safeId(n.link)?n.link:'',time:Number.isSafeInteger(n.time)?n.time:0,rev:Number.isSafeInteger(n.rev)&&n.rev>0?n.rev:1};
   if(n.removed===true)row.removed=true;
   if(n.attachments!=null){
    check(Array.isArray(n.attachments)&&n.attachments.length<=6);
    row.attachments=n.attachments.map(attachment);
   }
   if(n.location&&n.location.point)row.location={name:text(n.location.name),point:point(n.location.point)};
   return row;
  }
  function trip(t){
   check(t&&Array.isArray(t.done)&&t.done.length<100&&t.done.every(x=>typeof x==='boolean'));
   return {...Itinerary.options(t),where:text(t.where),date:text(t.date),point:point(t.point),goal:text(t.goal),done:t.done};
  }
  check(incoming.format===1&&Array.isArray(incoming.stars));
  const out={format:1,stars:incoming.stars.filter(i=>Number.isInteger(i)&&i>=0&&i<birds.length),
   trips:(incoming.trips||[]).map(trip),plan:incoming.plan?trip(incoming.plan):null,
   places:PrivateBooks.merge([],(incoming.places||[]).slice(0,150))};
  for(const [key,project] of [['records',record],['books',book],['memos',memo]]){
   const ids=new Set(),list=incoming[key];
   check(Array.isArray(list)&&list.length<=10000);
   out[key]=list.map(n=>{check(safeId(n.id)&&!ids.has(n.id));ids.add(n.id);return project(n);});
  }
  out.memoFolders=Array.isArray(incoming.memoFolders)?incoming.memoFolders.filter(s=>typeof s==='string'&&s.trim()&&s.length<=24).slice(0,32):[];
  out.wechatPosts=bird&&!raw.android?(incoming.wechatPosts||[]).map(p=>({...p,images:p.images.map(a=>({...a,src:path(a.src)}))})):[];
  out.warning=bird?incoming.warning:'';
  out.converted=bird&&!raw.android?incoming.converted:0;
  out.excluded=bird&&!raw.android?incoming.excluded||[]:[];
  out.wechat=bird&&!raw.android;
  if(out.wechat&&incoming.places.length>out.places.length)
   out.warning+=(out.warning?'、':'')+(incoming.places.length-out.places.length)+' 个重复、无效或超出容量的地点';
  return out;
 }

 let current=null;
 function cancel(){
  if(current)native.archiveCancel(current.token);
  current=null;
 }
 function ready(token,compare,owner=null){
  const waiting=$('#await-zip');
  if(!waiting||page!=='storage'){if(token)native.archiveCancel(token);return;}
  closeSheet();
  if(token==='cancel')return;
  try{
   current={token,snapshot:data,owner,postOwner:SocialUI.memberId(),skip:new Set(["wechatPosts"])};
   const book=read(token);
   current.book=book;current.compare=compare;
   const known=new Set([...(data.books||[]).map(d=>d.id),...Originals.bin().map(e=>e.book.id)]);
   current.entries=book.books.map(b=>({existing:known.has(b.id),include:!known.has(b.id),
    assets:new Set(P.journalMedia(b).map(m=>m.src)).size,copy:null}));
   const local=new Map((data.memos||[]).map(n=>[n.id,n]));
   current.conflicts=book.memos.filter(m=>{
    const existing=local.get(m.id);
    return existing&&!existing.removed&&['body','title','folder','tags','link','pin','time','location'].some(k=>JSON.stringify(existing[k]||'')!==JSON.stringify(m[k]||''));
   });
   review(false);
  }catch(err){
   cancel();
   sheet('未导入','文件不完整、内容不受支持或超过容量限制。本机资料保持不变。','');
  }
 }
 function valid(){
  return current&&data===current.snapshot&&page==='storage'&&(!current.owner||current.owner===SocialUI.memberId());
 }
 function toggle(k){
  if(!valid()||!current.book.wechat||!['books','records','memos','places','wechatPosts','memoFolders'].includes(k))return;
  const {skip}=current;
  if(skip.has(k))skip.delete(k);else skip.add(k);
  review(current.copies);
  const button=overlay.querySelector('[data-act="shelf:select,'+k+'"]');
  if(button)button.focus({preventScroll:true});
 }
 function selectBook(i){
  if(!valid()||!Number.isInteger(i)||!current.entries[i]||current.skip.has('books'))return;
  const entry=current.entries[i];
  entry.include=!entry.include;
  if(entry.include&&entry.existing&&!entry.copy){
   const original=current.book.books[i];
   entry.copy={...original,id:'restored-'+P.uid(),title:Array.from(original.title||'手帐').slice(0,990).join('')+'（恢复副本）'};
  }
  const pos=$('.move-books').closest('.sheet').scrollTop;
  review(current.copies);
  const details=$('.move-books');
  if(details){
   details.open=true;
   details.closest('.sheet').scrollTop=pos;
   const el=details.querySelector('[data-act="shelf:book,'+i+'"]');
   if(el)el.focus({preventScroll:true});
  }
 }
 function review(copies){
   if(!valid())return closeSheet();
   const {book,compare,skip}=current;
   const conflicts=skip.has('memos')?[]:current.conflicts;
   current.copies=copies;
   const selected={...book};
   for(const k of skip)selected[k]=[];
   selected.books=selected.books.map((b,i)=>{
    const v=current.entries[i];
    return v.include?(v.copy||b):null;
   }).filter(Boolean);
   if(!P.validJournalCollection(selected.books))return toast('本次手帐编号重复，请重新选择文件。');
   if(copies&&conflicts.length)selected.memos=book.memos.concat(conflicts.map(m=>({...m,id:'n'+P.uid(),title:('恢复副本 · '+m.title).slice(0,64),rev:1})));
   let detached=0;
   if(book.wechat){
    if(skip.has('memoFolders'))selected.memos=selected.memos.map(n=>({...n,folder:''}));
    const known=new Set([...(data.records||[]),...selected.records].map(r=>r.id));
    selected.memos=selected.memos.map(m=>{
     if(!m.link||known.has(m.link))return m;
     detached++;return {...m,link:''};
    });
   }
   let {change,count}=compare(selected);
   if(book.wechat&&selected.wechatPosts.length&&current.postOwner&&current.postOwner===SocialUI.memberId()){
    const existing=data.wechatPosts||[],known=new Set(existing.filter(p=>p.owner===current.postOwner).map(p=>p.id));
    const add=selected.wechatPosts.filter(p=>!known.has(p.id)).map(p=>({...p,owner:current.postOwner}));
    change.wechatPosts=existing.concat(add);count+=add.length;
   }
   current.count=count;
   const report=[['records','观察','focus'],['books','手帐','journal'],['memos','笔记','edit'],['memoFolders','文件夹','fileMove'],['wechatPosts','微信存稿','draftPages'],['stars','收藏鸟种','mark'],['places','收藏地点','pin'],['trips','出行清单','calendar']];
   current.next=Object.assign({},data,change);
   let rows='';
   for(const [k,label,ico] of report){
    if(!book[k].length)continue;
    const n=(change[k]||[]).length-(k==='trips'&&change[k]?pastTrips().length:(data[k]||[]).length);
    const added=Math.max(0,n);
    if(book.wechat){
     if(k==='wechatPosts'&&!current.postOwner){
      rows+='<p>有 '+book[k].length+' 份帖子存稿。请先登录鸟友号，再次选择文件即可单独导入。</p>';continue;
     }
     const on=!skip.has(k);
     rows+='<button data-act="shelf:select,'+k+'" aria-pressed="'+on+'">'+icon(on?'check':'plus',18)+
      '<b>'+label+' · '+book[k].length+'</b><small>'+(on?'跳过 '+(book[k].length-added)+'　新增 '+added:'暂不导入')+'</small></button>';
     continue;
    }
    rows+='<div>'+icon(ico)+'<b>'+label+'</b><small>跳过 '+(book[k].length-added)+'</small><strong>新增 '+added+'</strong></div>';
   }
   if(change.plan)rows+='<div>'+icon('calendar')+'<b>当前出行计划</b><strong>新增 1</strong></div>';
   const books=book.books.length?'<details class="move-books"><summary>逐本核对 · 已选 '+selected.books.length+' / '+book.books.length+' 本</summary>'+
    '<small>同编号默认跳过。选择另存副本会保留两份，原稿和回收站均不更改。</small>'+
    book.books.map((b,i)=>{
     const v=current.entries[i],off=skip.has('books'),on=!off&&v.include;
     const label=off?'未选':v.existing?(on?'另存副本':'同编号'):on?'已选':'跳过';
     return '<div><i>'+String(i+1).padStart(2,'0')+'</i><span>'+esc(b.title||'未命名手帐')+
      '<small>'+((b.pages||[]).length||1)+' 页 · '+v.assets+' 份素材 · '+esc(String(b.updatedAt||'').slice(0,10))+'</small></span>'+
      '<button data-act="shelf:book,'+i+'" aria-label="第 '+(i+1)+' 本，'+label+(v.existing&&!on?'，点按另存副本':'')+'" aria-pressed="'+on+'" '+(off?'disabled':'')+'>'+label+'</button></div>';
    }).join('')+'</details>':'';
   sheet(book.wechat?'核对微信备份':count?'确认导入':books?'核对手帐':'无需导入',
    book.wechat?'点选要导入的类别。同编号手帐保留本机版本。分批文件请逐份核对。'+(count?'':'当前选择没有新增内容。'):
     count?'只补回本机缺少的内容。同编号的修改和回收站中的笔记都会保留。':books?'当前没有选择新增项目。展开下方列表可逐本核对。':'这份存档里没有可补回的项目。',
    (book.wechatPosts.length&&current.postOwner?'<p class="creek-warning">微信存稿默认不导入。选中后，文字和图片保留给当前鸟友号，位于「发讨论 → 草稿 → 微信存稿」。不含写作指令和相机参数，不会自动发布或云备份。</p>':'')+
    (book.memos.some(n=>n.removed)?'<p>已删除的笔记将进入本机回收站。</p>':'')+
    (book.converted?'<p class="creek-warning">'+book.converted+' 份特殊格式图片已生成本机 PNG 副本。原文件仍在备份中，请保留原备份和微信原件。</p>':'')+
    (book.excluded.length?'<div class="creek-warning" role="alert"><b>有 '+book.excluded.length+' 本无法导入，请保留微信原件</b><p>备份共 '+(book.books.length+book.excluded.length)+' 本，格式兼容 '+book.books.length+' 本。下列整本已排除，未更改原件。</p>'+book.excluded.map(x=>'<div>'+esc(x)+'</div>').join('')+(count?'<label><input type="checkbox" id="partial-ack">我已核对，仅导入可用的资料</label>':'')+'</div>':'')+
    '<div class="'+(book.wechat?'move-select':'import-list')+'">'+rows+'</div>'+books+
    (detached?'<p>'+detached+' 篇笔记缺少对应观察，保留文字并移除失效链接。</p>':'')+(book.warning?'<p>本次跳过'+esc(book.warning)+'。</p>':'')+
    (conflicts.length?'<button class="cell cloud-copy" aria-pressed="'+copies+'" data-act="backup:copies,'+(copies?0:1)+'">'+icon(copies?'check':'plus')+'<span>'+conflicts.length+' 篇同编号笔记有差异<small>'+(copies?'将另存副本，点击改为跳过':'默认跳过，点击另存副本')+'</small></span></button>':'')+(count?'<p class="zip-note">存档可能包含照片、声音和精确地点。仅导入自己保存的可信文件。</p>'+
     '<div class="zip-actions">'+btn('close','取消','secondary')+btn('shelf:adopt','导入 '+count+' 项')+'</div>':''));
   const ack=$('#partial-ack'),adopt=$('[data-act="shelf:adopt"]');
   if(ack&&adopt){adopt.disabled=true;ack.onchange=()=>{adopt.disabled=!ack.checked;};}
   if(book.wechat)overlay.querySelector('.sheet').classList.add('move-review');
   if(count)overlay.querySelector('.sheet>button:last-child').remove();
   else if(!conflicts.length&&!book.wechat&&!books)cancel();
 }
 function accept(){
  if(current&&current.book&&current.book.excluded.length&&(!$('#partial-ack')||!$('#partial-ack').checked))return toast('请先核对无法导入的手帐');
  if(!valid()||!current.count||(!current.skip.has('wechatPosts')&&current.postOwner!==SocialUI.memberId())){
   closeSheet();toast('本机内容已变化，请重新选择文件。');return;
  }
  const {token,next}=current;
  const added=(next.books||[]).length-(data.books||[]).length;
  const message=current.book.wechat?'新增 '+added+' 份手帐 · 本机共 '+(next.books||[]).length+' 份':'已补回缺少的内容';
  const incoming=(next.books||[]).slice((data.books||[]).length);
  const checklist=!incoming.length||BookCheck.attach(next,incoming);
  if(!native.archiveCommit(token,JSON.stringify(next))){
   closeSheet();toast('导入失败，本机资料未变。请检查剩余空间。');return;
  }
  current=null;data=next;closeSheet();render();toast(message);
  if(!checklist)toast('手帐已导入，核对单空间不足，请到书架逐本检查。');
 }
 return {ready,cancel,accept,review,toggle,selectBook,validateCopy};
})();
