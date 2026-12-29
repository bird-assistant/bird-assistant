'use strict';
// Work exclusively on a detached page. A book may have other pages, layers
// and source media that must never enter the suggestion request.
const Layout=(()=>{
 const P=PaperKit;
 let current;
 function release(){current=null;}
 const button=(id,label,css='secondary')=>btn('sd:plan.'+id,label,css);
 function open(book,commit,ratios,story=false){
  const leaf=P.journalPageDocument(book),photos=leaf.elements.filter(e=>e.type==='photo');
  const state={book,leaf,photos,commit,pending:0,run:0,choice:null,answer:null,ratios,ratio:book.ratio};
  current=state;
  const options=['原稿','主图','错落','对照'].map((t,i)=>'<button data-act="sd:plan.v'+i+'" aria-pressed="'+(i===0)+'"><i></i>'+t+'</button>').join('');
  sheet('页面排版','', '<section id="plan"><div class="plan-stage"><div class="plan-preview" tabindex="0" role="button" aria-label="放大预览" aria-expanded="false">'+paperFace('proof',leaf.width,leaf.height)+'<span aria-hidden="true">'+icon('expand',16)+'</span></div>'+
   '<div id="storyTabs" role="group" aria-label="预览手帐页" hidden></div>'+
   '<div class="plan-variants">'+options+'</div></div>'+
   '<div class="plan-options"><div class="plan-line"><b>整册画幅</b><div class="kit-grid">'+ratios.map((r,i)=>button('r'+i,r,'ratio')).join('')+'</div></div>'+
   '<div class="plan-line"><b id="planLabel">千问排版</b>'+
   (photos.length?'<button class="compare-styles" data-act="sd:plan.compare" aria-expanded="false">'+icon('compare',16)+'<span>本机对比</span></button>':'')+
   '</div><div id="planLocal" hidden></div><div class="plan-online">'+
   (photos.length?'<div class="plan-photos">'+photos.map((e,i)=>'<button data-act="sd:plan.p'+i+'" aria-label="照片 '+(i+1)+'" aria-pressed="'+(i<4)+'"><img src="'+esc(e.src)+'" alt=""></button>').join('')+'</div>':'')+
   (PhotoStory.canExpand(book,leaf,photos)?'<label class="expand-story"><input type="checkbox" id="expandStory">逐图成页<small>封面 + '+photos.length+' 个内页</small></label>':'')+
   '<textarea id="planWords" rows="1" maxlength="400" placeholder="'+(photos.length>1?'第二张作主图，写两句水面的细节':photos.length?'突出主图，写两句观察细节':'写下观察细节，整理成一段手记')+'" aria-label="给千问的要求"></textarea>'+
   '<small id="planNote" role="status">生成时仅发送勾选照片的缩图、排版参数和输入的要求。原稿留在本机。</small>'+
   '</div><div id="planAnswer"></div><details><summary>更多排版操作</summary>'+btn('sd:arrange','直接切换本页排版','secondary top')+'</details></div>'+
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
  const stage=state.root.querySelector('.plan-preview');
  stage.onclick=()=>{
   const big=state.root.classList.toggle('enlarged');
   stage.setAttribute('aria-expanded',String(big));
   stage.setAttribute('aria-label',big?'缩小预览':'放大预览');
  };
  stage.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();stage.click();}};
  state.stamp=P.journalFingerprint(book);

  if($('#expandStory'))$('#expandStory').onchange=e=>{
   if(e.target.checked){
    state.root.querySelectorAll('.plan-photos button').forEach(b=>b.setAttribute('aria-pressed',true));
    note('发送封面全部缩图和要求。每张照片各写一页，应用前可预览。');
   }else note('仅生成当前页面的建议，发送所选缩图与要求。');
  };
  if(story&&$('#expandStory')){
   $('#expandStory').checked=true;
   $('#expandStory').dispatchEvent(new Event('change'));
  }
  preview(state,leaf);
 }
 const live=s=>current===s&&s.root.isConnected;
 const note=t=>{
  const el=$('#planNote');el.textContent=t;
  if(el.getBoundingClientRect().bottom>el.parentElement.getBoundingClientRect().bottom&&
    !el.parentElement.classList.contains('suggested'))el.scrollIntoView({block:'nearest'});
 };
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
 async function preview(s,leaf,index=0){
  const n=++s.pending,apply=$('[data-act="sd:plan.apply"]');
  apply.disabled=true;s.choice=null;
  s.composition=leaf;
  const album=leaf.version===2;
  paintTabs(s,album?leaf:null,index);
  const resizing=s.ratio!==s.book.ratio;
  s.root.querySelectorAll('.ratio').forEach((b,i)=>b.setAttribute('aria-pressed',s.ratios[i]===s.ratio));
  apply.querySelector('span').textContent=album?'应用 '+leaf.pages.length+' 页':resizing?'确认整册画幅':'应用本页';
  const buf=document.createElement('canvas');
  try{
   const next=P.copy(album?leaf:s.book);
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
   const proof=album?P.journalPageDocument(next,next.pages[index].id):resizing?P.journalPageDocument(next):leaf;
   buf.width=proof.width;buf.height=proof.height;
   await P.renderJournal(buf,proof);
   if(!live(s)||n!==s.pending)return;
   const old=$('#proof'),face=old.cloneNode(false);
   face.width=buf.width;face.height=buf.height;
   await showPaper(face,buf);
   if(!live(s)||n!==s.pending)return;
   old.replaceWith(face);face.dataset.ready='yes';
   if(leaf!==s.leaf||resizing){s.choice=next;apply.disabled=s.root.classList.contains('thinking');}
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
 function paintTabs(s,book,index){
  const nav=$('#storyTabs');
  if(!book){nav.hidden=true;nav.textContent='';return;}
  nav.hidden=false;
  updateExcerpt(s,index);
  nav.innerHTML=book.pages.map((_,i)=>'<button data-act="sd:plan.jump'+i+'" aria-pressed="'+(i===index)+'">'+(i?'第 '+(i+1)+' 页':'封面')+'</button>').join('');
 }
 function updateExcerpt(s,index){
  const panel=$('#storyExcerpt');
  if(!panel||!s.answer)return;
  const r=s.answer.result,cap=index&&r.captions&&r.captions[index-1];
  const head=cap?cap.text:r.title,body=cap?cap.note||cap.text:r.body;
  panel.innerHTML='<b>'+esc(head)+'</b>'+esc(body);
 }
 function offer(s,mode,index=0){
  const {result,directions}=s.answer;
  s.pending++;s.choice=null;s.dirty=true;$('[data-act="sd:plan.apply"]').disabled=true;
  const expand=mode==='album',words=mode!=='design';
  if(words&&(Array.from(result.body).length>s.answer.limit||
    (result.captions||[]).some(c=>!c.text.trim()||Array.from(c.text).length>80||Array.from(c.note||'').length>200)))
   throw Error('请核对文字长度，图注不能为空。');
  s.lastMode=mode;s.lastIndex=index;
  updateExcerpt(s,index);
  const leaf=words?PhotoStory.project(s,expand):local(s,result.design.variant,{...result.design,...directions});
  s.root.querySelectorAll('.plan-variants button').forEach(el=>el.setAttribute('aria-pressed',false));
  s.root.querySelectorAll('.story-mode button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.act==='sd:plan.'+mode));
  note(expand?'新建 '+s.photos.length+' 个内页。可切换预览，应用后可一步撤销。':words?'仅替换本页概述和返回的图注，手帐名称不变。':P.managedPage(leaf)?'仅应用版式，保留原文。':'保留手动图层，按建议版式重排照片。');
  s.dirty=false;preview(s,leaf,index);
 }
 function review(s){
  const {expand,result,limit,ids}=s.answer;
  const fields=(result.captions||[]).map((c,i)=>{
   const photo=s.photos.find(p=>p.id===c.id);
   return '<div class="story-caption"><label><img alt="" src="'+esc(photo.src)+'">照片 '+(ids.indexOf(c.id)+1)+
    '<input data-cap="'+i+'" value="'+esc(c.text)+'" maxlength="80" aria-label="图注"></label>'+
    (expand?'<label>内页文字<textarea rows="3" data-note="'+i+'" maxlength="200" placeholder="留空则沿用图注">'+esc(c.note||'')+'</textarea></label>':'')+'</div>';
  }).join('');
  const output=$('#planAnswer');
  output.innerHTML='<div class="story-mode">'+(s.photos.length?button('design','只排版'):'')+button('words','采用图文')+
   (expand?button('album','逐图成页'):'')+'</div><div id="storyExcerpt"></div>'+
   '<div class="story-tools"><button type="button" id="editStory" aria-controls="storyDraft" aria-expanded="false">'+icon('edit',16)+'修改建议</button></div>'+
   '<div hidden id="storyDraft"><label>页首标题<input maxlength="40" value="'+esc(result.title)+'" id="storyTitle"></label>'+
   '<label>概述 · 最多 '+limit+' 字<textarea id="storyBody" rows="3" maxlength="'+limit+'">'+esc(result.body)+'</textarea></label>'+
   fields+button('proof','更新预览')+'</div>';
  AiTools.button(output.querySelector('.story-tools'),'手帐图文',()=>[result.title,[result.body,
   ...(result.captions||[]).map(c=>[c.text,c.note].filter(Boolean).join('\n'))].join('\n\n')]);
  const brief=$('#storyExcerpt');
  brief.innerHTML='<b>'+esc(result.title)+'</b>'+esc(result.body);
  const form=$('#storyDraft');
  const toggle=$('#editStory');
  toggle.onclick=()=>{
   form.hidden=!form.hidden;brief.hidden=!form.hidden;
   toggle.setAttribute('aria-expanded',String(!form.hidden));
   toggle.innerHTML=icon('edit',16)+(form.hidden?'修改建议':'收起编辑');
   if(!form.hidden){
    s.options.scrollTop=0;
    if(s.lastMode==='album'&&s.lastIndex>0){
     form.querySelector('[data-note="'+(s.lastIndex-1)+'"]').closest('.story-caption').scrollIntoView({block:'nearest'});
    }
   }
  };
  // Stage edits immediately, but paint only on demand. No race between a
  // keystroke, slow photo decoding and tapping the commit button.
  form.oninput=()=>{
   result.title=$('#storyTitle').value;
   result.body=$('#storyBody').value;
   form.querySelectorAll('[data-cap]').forEach(f=>result.captions[+f.dataset.cap].text=f.value);
   form.querySelectorAll('[data-note]').forEach(f=>result.captions[+f.dataset.note].note=f.value);
   updateExcerpt(s,s.lastIndex);
   s.dirty=true;
   s.pending++;s.choice=null;
   $('[data-act="sd:plan.apply"]').disabled=true;
   note('建议已修改，点「更新预览」核对效果。');
  };
  s.options.classList.add('suggested');
  s.options.scrollTop=0;
  offer(s,expand?'album':s.photos.length?'design':'words');
 }
 function busy(s,pending){
  s.root.classList.toggle('thinking',pending);
  s.root.parentNode.querySelector('.assist-open').disabled=pending;
  s.root.querySelectorAll('.compare-styles,.plan-photos button,textarea,.plan-variants button,.ratio,#planAnswer button,input,#storyTabs button,[data-act="sd:arrange"]').forEach(b=>b.disabled=pending);
  $('[data-act="sd:plan.apply"]').disabled=pending||!s.choice;
  $('[data-act="sd:plan.ask"] span').textContent=pending?'停止等待':s.answer?'重新生成':'生成建议';
 }
 async function ask(s){
  if(s.root.classList.contains('thinking')){
   ++s.run;busy(s,false);return note('已停止等待。已发送的请求可能计入额度。');
  }
  if(!SocialUI.own()){
   if(!online){online=true;native.permission(true);}
   release();return SocialUI.act('account');
  }
  const prompt=$('#planWords').value.trim();
  const picks=s.photos.filter((_,i)=>$('[data-act="sd:plan.p'+i+'"]').getAttribute('aria-pressed')==='true');
  if(!picks.length&&!prompt)return note('请选择照片或填写要求。');
  const expand=!!$('#expandStory')&&$('#expandStory').checked;
  const owner=SocialUI.memberId(),serial=++s.run;
  const waiting=()=>live(s)&&s.run===serial;
  const valid=()=>waiting()&&online&&owner===SocialUI.memberId();
  busy(s,true);
  note('正在根据页面空间计算字数…');
  try{
   await new Promise(ok=>requestAnimationFrame(ok));
   if(!valid())return;
   const payload=PhotoStory.brief(s,picks,prompt,expand);
   for(let i=0;i<picks.length;i++){
    note('正在准备缩图 '+(i+1)+' / '+picks.length);
    payload.images[i].dataUrl=await thumb(picks[i].src);
    if(!valid())return;
   }
   note(expand?'千问正在整理概述、图注和内页…':'千问正在整理建议…');
   waitingTime($('#planNote'));
   const raw=await SocialUI.call('journalAI',{...payload,owner});
   if(!valid())return;
   const answer=PhotoStory.parse(payload,raw,picks,prompt);
   s.answer=answer;s.dirty=false;
   review(s);
  }catch(e){
   if(valid()){note(Coauthor.explain(e));toast(Coauthor.explain(e));}
  }finally{
   if(waiting()){
    if(!valid())note('账号或联网状态已变化，未写入建议。');
    busy(s,false);
   }
  }
 }
 function act(arg){
  const s=current;
  if(!s||!live(s))return;
  const i=+arg.slice(1);
  try{
   if(arg==='apply'&&P.journalFingerprint(s.book)!==s.stamp)return note('原稿已变化，请重新打开排版。');
   if(arg[0]==='r'&&s.dirty)return note('请先更新建议预览。');
   if(arg[0]==='r'&&s.ratios[i]){
    s.ratio=s.ratios[i];
    note(s.ratio===s.book.ratio?'已恢复原画幅。':'确认后将调整整册画幅，其他页面的内容保留。');
    return preview(s,s.composition,s.composition.version===2?s.lastIndex:0);
   }
   if(arg==='apply'){if(s.choice)s.commit(s.choice);return;}
   if(arg==='assist'){
    if(!SocialUI.own()){
     if(!online){online=true;native.permission(true);}
     release();return SocialUI.act('account');
    }
    if(s.root.classList.contains('thinking'))return;
    if(s.choice)return toast('请先应用预览或恢复原稿、原画幅');
    return PageAssistant.open(s.book,s.commit,()=>live(s)&&page==='studio');
   }
   if(arg==='compare'){
    const area=$('#planLocal'),enabled=area.hidden;
    const toggle=$('.compare-styles');
    if(enabled){
     s.options.classList.remove('suggested');area.hidden=false;
     try{
      s.stopTrial=LocalLayouts.start(area,s.leaf,chosen=>preview(s,chosen));
     }catch(e){
      area.hidden=true;
      if(s.answer)s.options.classList.add('suggested');
      return toast(e.message);
     }
    }else{
     if(s.stopTrial)s.stopTrial();
     area.hidden=true;
     if(s.answer)s.options.classList.add('suggested');
     preview(s,s.leaf);
    }
    s.root.classList.toggle('comparing',enabled);
    s.root.querySelectorAll('.plan-variants button').forEach((v,j)=>v.setAttribute('aria-pressed',j===0));
    toggle.setAttribute('aria-expanded',String(enabled));
    toggle.querySelector('span').textContent=enabled?'返回千问':'本机对比';
    $('#planLabel').textContent=enabled?'本机对比':'千问排版';
    s.options.scrollTop=0;
    return;
   }
   if(arg==='ask')return ask(s);
   if(['words','album','design'].includes(arg))return offer(s,arg);
   if(arg.startsWith('jump')){
    const index=Number(arg.slice(4));
    if(s.dirty)return offer(s,'album',index);
    s.lastIndex=index;
    return preview(s,s.composition,index);
   }
   if(arg==='proof'){
    offer(s,s.lastMode==='album'?'album':'words',s.lastIndex||0);
    $('#editStory').click();s.options.scrollTop=0;return;
   }
   if(arg[0]==='p'){
    const el=$('[data-act="sd:plan.'+arg+'"]'),picked=el.getAttribute('aria-pressed')==='true';
    if(!picked&&s.root.querySelectorAll('.plan-photos [aria-pressed=true]').length>=4)return note('每次最多选四张。');
    el.setAttribute('aria-pressed',!picked);
    if(picked&&$('#expandStory')&&$('#expandStory').checked){
     $('#expandStory').checked=false;note('只选择了部分照片，已改为单页建议。');
    }
    return;
   }
   if(arg[0]==='v'){
    const leaf=i?local(s,i):s.leaf;
    s.root.querySelectorAll('.plan-variants button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    s.root.querySelectorAll('#planAnswer button').forEach(b=>b.setAttribute('aria-pressed',false));
    note(i?'本机预览 · 仅调整当前页。生成建议会发送所选缩图、要求和排版参数。':'正在查看原稿。生成建议会发送所选缩图、要求和排版参数。');
    s.dirty=false;preview(s,leaf);
   }
  }catch(e){note(e.message);toast(e.message);}
 }
 return {open,act,release,thumb};
})();
