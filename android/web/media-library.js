'use strict';
// Build a lightweight index of references, not a second copy of private files.
// Recycled items, received journals, live drafts and account media stay out.
const LocalMedia=(()=>{
 const labels={all:'全部',photo:'照片',video:'视频',audio:'录音'};
 const icons={photo:'image',video:'video',audio:'mic'};
 const local=/^local\/[a-f0-9-]{36}\.(jpg|png|webp|mp4|mov|m4a|aac|mp3|ogg|wav)$/;
 let view=null;
 function scan(){
  const seen=new Map();
  function collect(elem,source,title){
   if(!elem||!local.test(elem.src))return;
   const type=elem.type||'photo';
   if(type==='photo'?!/\.(jpg|png|webp)$/.test(elem.src):!PaperKit.validJournalClip(type,elem.media))return;
   const key=elem.src;
   if(!seen.has(key))seen.set(key,{type,src:key,media:elem.media,title:title||labels[type],owners:[]});
   const dest=seen.get(key),owner=source+' · '+(title||'未命名');
   if(!dest.owners.includes(owner))dest.owners.push(owner);
  }
  for(const r of records()){
   collect({src:r.photo},'观察',r.name);
   if(r.sound){
    const s=r.sound,format=s.src.split('.').pop();
    collect({src:s.src,type:'audio',media:{version:1,title:'现场录音',format,duration:s.durationMs/1000,
     start:s.startMs/1000,end:s.endMs/1000,muted:false,loop:false}},'观察',r.name);
   }
  }
  for(const n of data.memos||[])if(!n.removed){
   for(const a of n.attachments||[])collect(a,'笔记',n.title||String(n.body||'').slice(0,25));
  }
  for(const book of data.books||[]){
   // Stored books are synced by Studio.updateBook. No need to clone every
   // page and brush stroke just to index the source paths.
   for(const p of book.version===2?book.pages:[book]){
    for(const item of p.elements)if(['photo','audio','video'].includes(item.type))collect(item,'手帐',book.title);
    if(p.backgroundImage)collect({src:p.backgroundImage.src},'手帐',book.title);
   }
  }
  return [...seen.values()];
 }
 function duration(m){
  const n=Math.ceil(m.duration);
  return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
 }
 const init=(target,types)=>({target,types,items:scan().filter(x=>types.includes(x.type)),tab:'all',q:'',size:24,selected:-1});
 const available=()=>['photo','video','audio'];
 function tabs(){
  return view.types.length===1?'':'<div class="asset-tabs">'+['all',...view.types].map(t=>'<button data-act="asset:filter,'+t+'" aria-pressed="'+(t===view.tab)+'">'+(icons[t]?icon(icons[t],16):'')+'<span>'+labels[t]+'</span></button>').join('')+'</div>';
 }
 function content(){
  const s=view,match=s.q.trim().toLocaleLowerCase();
  const list=s.items.map((x,i)=>[x,i]).filter(([x])=>(s.tab==='all'||x.type===s.tab)&&x.owners.join(' ').toLocaleLowerCase().includes(match));
  if(!list.length)return hint(match?'没有找到相关素材':'暂无'+(s.tab==='all'?'可复用的素材':labels[s.tab]),'已保存的观察、手帐和随手记中的素材会出现在这里。');
  return '<div class="asset-grid">'+list.slice(0,s.size).map(([x,i])=>{
   const poster=x.media&&x.media.poster,src=x.type==='photo'?x.src:local.test(poster)?poster:'';
   return '<button data-act="asset:select,'+i+'" aria-pressed="'+(s.selected===i)+'"><span class="asset-art">'+
    (src?'<img loading="lazy" decoding="async" alt="" src="'+tileSource(src)+'">':icon(icons[x.type],32))+
    '<small>'+esc(x.media?duration(x.media):'照片')+'</small></span><span class="asset-title">'+icon(icons[x.type],17)+'<b>'+esc(x.title)+'</b></span></button>';
  }).join('')+'</div>'+(list.length>s.size?btn('asset:more','再看 '+Math.min(24,list.length-s.size)+' 份','secondary top'):'');
 }
 const hint=(t,d)=>'<div class="fl-hint"><h3>'+t+'</h3><p>'+d+'</p></div>';
 function panel(){
  return '<div class="asset-filter">'+tabs()+'<div class="room-search">'+icon('search',18)+
    '<input type="search" aria-label="搜索素材来源" id="asset-q" maxlength="60" placeholder="搜索鸟种、手帐或笔记" value="'+esc(view.q)+'"></div></div><div id="asset-results">'+content()+'</div>';
 }
 function screen(){
  if(!view||view.target!=='browse')view=init('browse',available());
  else view.items=scan();
  return bar('我的素材')+SentMedia.entry()+panel();
 }
 function launch(target,types=available()){
  if(target==='browse'){view=null;return go('media');}
  view=init(target,types);
  sheet('复用本机素材',target==='send'?'只加入草稿。确认发送或发布时才上传。':'仅引用本机文件，不重复占用存储空间。',panel());
  $('.sheet').classList.add('asset-picker');bind();
 }
 function refresh(){
  const s=$('#asset-results');
  if(!s)return;
  s.innerHTML=content();
 }
 function bind(){
  const input=$('#asset-q');
  if(!input)return;
  input.oninput=()=>{view.q=input.value;view.size=24;refresh();};
 }
 function details(i){
  const s=view,x=s.items[i];if(!x)return;
  s.selected=i;
  const photo=x.type==='photo',m=x.media,poster=m&&local.test(m.poster)?m.poster:'';
  const src=photo?x.src:poster;
  const action={photo:'添加到手帐',clips:'添加到手帐',send:'放入草稿'}[s.target];
  const canSend=s.target!=='send'||photo||(x.type==='video'?m.duration<=10:m.duration<=60);
  const inner='<div class="asset-preview">'+(src?'<img src="'+src+'" alt="'+labels[x.type]+'预览">':icon(icons[x.type],38))+
    (m?btn('asset:play','播放 · '+duration(m),'',icons[x.type]):'')+'</div>'+
    (s.target==='send'&&m?'<p class="asset-warning">'+(canSend?'将添加完整原文件，包含原声及所选片段以外的内容。':'超出发送限制，视频最长 10 秒，音频最长 60 秒。')+'</p>':'')+
    '<p class="asset-owners">'+x.owners.map(esc).join('<br>')+'</p>'+
    (action?(canSend?btn('asset:use',action):''):btn('asset:note','用它写随手记','primary','edit')+
     (photo?btn('asset:observe',data.draft?'已有观察草稿':'用它记录观察', 'secondary top','focus'):'')+btn('asset:export','另存原文件','secondary top','toDevice'));
  if(s.target==='browse')sheet(x.title,labels[x.type]+' · 仅本机',inner);
  else{
   s.scroll=$('.sheet').scrollTop;
   $('#asset-results').hidden=true;$('.asset-filter').hidden=true;
   $('.asset-picker').insertAdjacentHTML('afterbegin','<div id="asset-single">'+btn('asset:return','返回选择','','back')+inner+'</div>');
   $('#sheetTitle').hidden=true;$('#sheetTitle+p').hidden=true;
   $('.asset-picker').scrollTop=0;
  }
  const img=$('.asset-preview img');
  if(img&&photo){
   const fail=()=>{
    if(!img.isConnected)return;
    for(const b of overlay.querySelectorAll('[data-act="asset:use"],[data-act="asset:note"],[data-act="asset:observe"]'))b.disabled=true;
    img.parentElement.textContent='照片无法读取，请到本机存储检查素材。';
   };
   img.onerror=fail;if(img.complete&&!img.naturalWidth)fail();
  }
 }
 function back(){
  if(!$('#asset-single'))return false;
  $('#asset-single').remove();$('#asset-results').hidden=false;$('.asset-filter').hidden=false;
  $('#sheetTitle').hidden=false;$('#sheetTitle+p').hidden=false;
  $('.asset-picker').scrollTop=view.scroll;return true;
 }
 function act(arg){
  const [k,a]=arg.split(',');
  if(k==='open')return launch('browse');
  if(k==='send')return launch('send',$('.media-menu [data-act="so:pick,video"]')?available():['photo']);
  if(k==='photo'||k==='clips')return launch(k,k==='photo'?['photo']:['video','audio']);
  if(!view)return;
  const s=view;
  if(k==='filter'){
   s.tab=a;s.size=24;$('.asset-tabs').outerHTML=tabs();refresh();return;
  }
  if(k==='more'){s.size+=24;return refresh();}
  if(k==='select')return details(+a);
  if(k==='return')return back();
  const x=s.items[s.selected];if(!x)return;
  if(k==='export'&&s.target==='browse'){
   return sheet('另存原文件？',x.type==='photo'?'将保存本机素材原件，可能包含拍摄时间与位置。':'将保存完整文件，包括原声和剪辑区间以外的内容。',
    btn('asset:confirmExport','选择保存位置','primary','toDevice'));
  }
  if(k==='confirmExport'&&s.target==='browse'&&overlay.querySelector('[data-act="asset:confirmExport"]')){
   closeSheet();return SentMedia.saveLocal(x.src);
  }
  if(k==='play')return native.play(x.src,x.type==='video');
  const item={src:x.src,type:x.type};
  if(x.type==='photo'){
   const image=$('.asset-preview img');
   if(!image||!image.naturalWidth)return toast('照片尚未加载');
   item.width=image.naturalWidth;item.height=image.naturalHeight;
  }else item.media=Object.assign({},x.media);
  if(k==='note'){closeSheet();return Notebook.withMedia(item);}
  if(k==='observe'&&item.type==='photo'){
   if(data.draft)return toast('请先完成已有观察草稿');
   if(patch({draft:{...fresh(),photo:item.src,width:item.width,height:item.height}})){closeSheet();go('edit');}
   return;
  }
  if(k==='use'){
   closeSheet();
   if(s.target==='send')return SocialUI.reuse(item);
   if(page==='studio')return Studio.reuse(item);
  }
 }
 return {screen,act,bind,back};
})();
