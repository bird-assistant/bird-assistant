'use strict';
// Work exclusively on a detached page. A book may have other pages, layers
// and source media that must never enter the suggestion request.
const Layout=(()=>{
 const P=PaperKit;
 let current;
 function release(){current=null;}
 const button=(id,label,css='secondary')=>btn('sd:plan.'+id,label,css);
 function open(book,commit,ratios){
  const leaf=P.journalPageDocument(book),photos=leaf.elements.filter(e=>e.type==='photo');
  const state={book,leaf,photos,commit,pending:0,choice:null,answer:null,ratios,ratio:book.ratio};
  current=state;
  const options=['原稿','主图','错落','对照'].map((t,i)=>'<button data-act="sd:plan.v'+i+'" aria-pressed="'+(i===0)+'"><i></i>'+t+'</button>').join('');
  sheet('页面排版','', '<section id="plan"><div class="plan-stage"><div class="plan-preview">'+paperFace('proof',leaf.width,leaf.height)+'</div>'+
   '<div class="plan-variants">'+options+'</div></div>'+
   '<div class="plan-options"><div class="plan-line"><b>整册画幅</b><div class="kit-grid">'+ratios.map((r,i)=>button('r'+i,r,'ratio')).join('')+'</div></div>'+
   '<div class="plan-line"><b>AI 排版</b><small>通义千问 · 最多选四张</small></div>'+
   (photos.length?'<div class="plan-photos">'+photos.map((e,i)=>'<button data-act="sd:plan.p'+i+'" aria-label="照片 '+(i+1)+'" aria-pressed="'+(i<4)+'"><img src="'+esc(e.src)+'" alt=""></button>').join('')+'</div>':'')+
   '<textarea id="planWords" rows="1" maxlength="400" placeholder="'+(photos.length>1?'第二张作主图，写两句水面的细节':photos.length?'突出主图，写两句观察细节':'写下观察细节，整理成一段手记')+'" aria-label="给千问的要求"></textarea>'+
   '<small id="planNote" role="status">生成时仅发送勾选照片的缩图、排版参数和输入的要求。原稿留在本机。</small>'+
   '<div id="planAnswer"></div><details><summary>更多排版操作</summary>'+btn('sd:arrange','直接切换本页排版','secondary top')+'</details></div>'+
   '<div class="pairs plan-actions">'+button('ask',SocialUI.own()?'生成建议':'连接鸟友号')+button('apply','应用本页','primary')+'</div></section>');
  state.root=$('#plan');
  const sheetNode=state.root.parentNode;
  sheetNode.classList.add('plan-sheet');
  const dismiss=sheetNode.querySelector('[data-act=close]');
  dismiss.className='plan-close';
  sheetNode.querySelector('h2').after(dismiss);
  const anchor=document.createElement('button');
  anchor.className='assist-open';
  anchor.dataset.act='sd:plan.assist';
  anchor.innerHTML=icon('quill',17)+'页面助手';
  dismiss.after(anchor);
  state.options=state.root.querySelector('.plan-options');
  $('#planWords').oninput=Typing.schedule;

  preview(state,leaf);
 }
 const live=s=>current===s&&s.root.isConnected;
 const note=t=>$('#planNote').textContent=t;
 function local(s,i,design){
  const copy=P.copy(s.leaf);
  if(!s.photos.length||s.photos.length>6)throw Error('照片排版适用于一至六张照片。');
  copy.variant=i;
  if(design)copy.style=design.style;
  if(P.managedPage(copy)){
   const plan={...design};
   if(copy.backgroundImage)delete plan.paper;
   if(!P.composePage(copy,plan))throw Error('这版放不下，试试另一种布局。');
  }else{
   // Freeform pages keep their media, ink and hand-positioned layers.
   copy.style=s.leaf.style;
   P.reflowJournalPhotos(copy);
  }
  return copy;
 }
 async function preview(s,leaf){
  const n=++s.pending,apply=$('[data-act="sd:plan.apply"]');
  apply.disabled=true;s.choice=null;
  s.composition=leaf;
  const resizing=s.ratio!==s.book.ratio;
  s.root.querySelectorAll('.ratio').forEach((b,i)=>b.setAttribute('aria-pressed',s.ratios[i]===s.ratio));
  apply.querySelector('span').textContent=resizing?'确认整册画幅':'应用本页';
  const buf=document.createElement('canvas');
  try{
   const next=P.copy(s.book);
   for(const key of ['style','background','variant','elements','strokes','headingId','paper','backgroundImage']){
    if(leaf[key]===undefined)delete next[key];else next[key]=P.copy(leaf[key]);
   }
   P.syncJournalPages(next);
   if(!P.validJournal(next))throw Error('版面超出限制，保留原稿。');
   if(resizing){
    P.changeJournalRatio(next,s.ratio);
    for(const p of [next,...(next.pages||[])]){
     const bg=p.backgroundImage;
     if(!bg)continue;
     const preset=P.journalPresets.find(o=>Object.values(o.variants).some(v=>bg.src.endsWith('/'+v.file)));
     if(preset)Object.assign(bg,{src:'/journal/assets/papers/'+preset.variants[s.ratio].file,iw:next.width,ih:next.height});
    }
    P.syncJournalPages(next);
    if(!P.validJournal(next))throw Error('当前画幅放不下，请保留原画幅。');
   }
   const proof=resizing?P.journalPageDocument(next):leaf;
   buf.width=proof.width;buf.height=proof.height;
   await P.renderJournal(buf,proof);
   if(!live(s)||n!==s.pending)return;
   const old=$('#proof'),face=old.cloneNode(false);
   face.width=buf.width;face.height=buf.height;
   await showPaper(face,buf);
   if(!live(s)||n!==s.pending)return;
   old.replaceWith(face);face.dataset.ready='yes';
   if(leaf!==s.leaf||resizing){s.choice=next;apply.disabled=false;}
  }catch(e){if(live(s)&&n===s.pending)note(e.message||'预览失败，请换一种版式。');}
 }
 async function thumb(src){
  const image=new Image();
  await new Promise((ok,no)=>{image.onload=ok;image.onerror=()=>no(Error('照片暂不可读，请重新选择。'));image.src=src;});
  const c=document.createElement('canvas'),k=Math.min(1,960/Math.max(image.naturalWidth,image.naturalHeight));
  c.width=Math.max(1,Math.round(image.naturalWidth*k));c.height=Math.max(1,Math.round(image.naturalHeight*k));
  c.getContext('2d').drawImage(image,0,0,c.width,c.height);
  const url=c.toDataURL('image/jpeg',.78);
  if(!url.startsWith('data:image/jpeg;')||url.length>1398100)throw Error('无法生成缩图，请换一张照片。');
  return url;
 }
 function offer(s,words){
  const {result,ids,directions}=s.answer;
  s.choice=null;$('[data-act="sd:plan.apply"]').disabled=true;
  let leaf;
  if(words){
   const context={docId:s.leaf.id,before:P.journalFingerprint(s.leaf),destination:'overview',placement:0,
    includeTitle:!!result.title,includeCaptions:true,photoIds:ids,purpose:'照片手帐',directions};
   leaf=P.applyJournalWriting(s.leaf,context,result,!!s.photos.length).document;
  }else leaf=local(s,result.design.variant,{...result.design,...directions});
  s.root.querySelectorAll('.plan-variants button').forEach(el=>el.setAttribute('aria-pressed',false));
  s.root.querySelectorAll('#planAnswer button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.act.endsWith(words?'words':'design')));
  note(words?'应用后替换本页概述和返回的图注，手帐名称不变。':P.managedPage(leaf)?'仅应用版式，保留原文。':'自由画布保留手动图层，按建议的版式编号重排照片。');
  preview(s,leaf);
 }
 async function ask(s){
  if(!SocialUI.own()){
   if(!online){online=true;native.permission(true);}
   release();
   return SocialUI.act('account');
  }
  const ask=$('[data-act="sd:plan.ask"]'),prompt=$('#planWords').value.trim();
  const picks=s.photos.filter((_,i)=>$('[data-act="sd:plan.p'+i+'"]').getAttribute('aria-pressed')==='true');
  if(!picks.length&&!prompt)return note('请选择照片或填写要求。');
  const ids=picks.map(p=>p.id),images=[];
  const payload={version:1,requestId:'journal-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),
   purpose:'照片手帐',maxChars:100,images,prompt:JSON.stringify({
    instructions:prompt||'结合主体和照片方向，选择主图与各张的大小、位置、倾角。用两句简短的话写下可见细节。',
    layoutPlan:{ratio:s.ratio,style:s.leaf.style,photos:picks.map((p,i)=>({id:'p'+i,shape:p.iw>p.ih?'landscape':'portrait'})),captionMaxChars:16,titleMaxChars:14},
    rules:['只描述看得见的细节，不猜地点、鸟种或经历。标题不超过14字，图注不超过16字。']})};
  s.options.classList.remove('suggested');
  ask.disabled=true;s.root.querySelectorAll('.plan-photos button,textarea,.plan-variants button,.ratio,#planAnswer button').forEach(b=>b.disabled=true);
  note('正在整理画面和图注…');s.root.classList.add('thinking');
  s.root.parentNode.querySelector('.assist-open').disabled=true;
  $('[data-act="sd:plan.apply"]').disabled=true;
  try{
   for(let i=0;i<picks.length;i++){
    images.push({id:'p'+i,label:'照片 '+(i+1),dataUrl:await thumb(picks[i].src)});
    if(!live(s))return;
   }
   const raw=await SocialUI.call('journalAI',payload);
   if(!live(s))return;
   const result=P.parseJournalSuggestion(raw,payload),map=id=>ids[images.findIndex(row=>row.id===id)];
   if(result.design.lead)result.design.lead=map(result.design.lead);
   for(const item of [...(result.design.prints||[]),...(result.captions||[])])item.id=map(item.id);
   const directions=P.photoDirections(prompt,ids);
   if(directions.tilt===0)for(const item of result.design.prints||[])item.rotation=0;
   s.answer={result,ids,directions};
   $('#planAnswer').innerHTML='<div class="pairs">'+(s.photos.length?button('design','只排版'):'')+button('words','采用图文')+'</div><b>'+esc(result.title)+'</b> '+esc(result.body);
   ask.querySelector('span').textContent='重新生成';
   offer(s,!s.photos.length);
   s.options.classList.add('suggested');
   s.options.scrollTop=0;
  }catch(e){
   if(live(s))note(e.message||({403:'请用已授权手帐的连接码重新连接。',429:'生成次数已达上限，稍后再试。',503:'千问服务尚未启用，可先用本机排版。',404:'服务端需要升级。'})[e]||'生成失败，可以重试或使用本机排版。');
  }finally{if(live(s)){ask.disabled=false;s.root.classList.remove('thinking');
   s.root.parentNode.querySelector('.assist-open').disabled=false;
   if(s.choice)$('[data-act="sd:plan.apply"]').disabled=false;s.root.querySelectorAll('.plan-photos button,textarea,.plan-variants button,.ratio,#planAnswer button').forEach(b=>b.disabled=false);}}
 }
 function act(arg){
  const s=current;
  if(!s||!live(s))return;
  const i=+arg.slice(1);
  try{
   if(arg[0]==='r'&&s.ratios[i]){
    s.ratio=s.ratios[i];
    note(s.ratio===s.book.ratio?'已恢复原画幅。':'确认后将调整整册画幅，其他页面的内容保留。');
    return preview(s,s.composition);
   }
   if(arg==='apply'){if(s.choice)s.commit(s.choice);return;}
   if(arg==='assist'){
    if(!SocialUI.own()){
     if(!online){online=true;native.permission(true);}
     release();return SocialUI.act('account');
    }
    if(s.root.classList.contains('thinking'))return;
    if(s.choice)return note('请先应用当前预览，或恢复原稿和原画幅后再打开页面助手。');
    return PageAssistant.open(s.book,s.commit,()=>live(s)&&page==='studio');
   }
   if(arg==='ask')return ask(s);
   if(arg==='words'||arg==='design')return offer(s,arg==='words');
   if(arg[0]==='p'){
    const el=$('[data-act="sd:plan.'+arg+'"]'),picked=el.getAttribute('aria-pressed')==='true';
    if(!picked&&s.root.querySelectorAll('.plan-photos [aria-pressed=true]').length>=4)return note('每次最多选四张。');
    el.setAttribute('aria-pressed',!picked);return;
   }
   if(arg[0]==='v'){
    const leaf=i?local(s,i):s.leaf;
    s.root.querySelectorAll('.plan-variants button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    s.root.querySelectorAll('#planAnswer button').forEach(b=>b.setAttribute('aria-pressed',false));
    note(i?'本机预览 · 仅调整当前页。生成建议会发送所选缩图、要求和排版参数。':'正在查看原稿。生成建议会发送所选缩图、要求和排版参数。');
    preview(s,leaf);
   }
  }catch(e){note(e.message);}
 }
 return {open,act,release,thumb};
})();
