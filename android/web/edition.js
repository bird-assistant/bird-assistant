'use strict';
// Creation works on detached pages. The only persistent write is the final acceptance.
const Edition=(()=>{
 const P=PaperKit,frame=()=>new Promise(ok=>requestAnimationFrame(ok));
 const photos=d=>d.elements.filter(e=>e.type==='photo');
 const cap=(s,n)=>Array.from(s||'').slice(0,n).join('');
 const box=(r,i)=>'<button data-act="edition:lead,'+i+'" aria-label="将第 '+(i+1)+' 张设为封面" aria-pressed="false"><img alt="" decoding="async" src="'+esc(tileSource(r.photo))+'"><span>'+(i+1)+'</span></button>';
 const valid=s=>s===session&&s.root.isConnected;
 let session=null;
 function release(){session=null;}
 function status(s,t){
  if(valid(s))for(const el of s.root.querySelectorAll('.edition-status,.edition-live'))el.textContent=t;
 }
 function renderable(d){
  return d.elements.every(e=>e.type!=='text'||!P.textLayout(e,d).overflow);
 }
 // Optimize the area visible after aspect fitting. Compare columns, stacked and side compositions.
 // Interior order is independent of the hero. Stable tie breaking keeps repeated previews identical.
 function cover(s){
  const first=s.items[s.lead],rest=s.items.filter((_,i)=>i!==s.lead);
  const items=[first,...rest].slice(0,s.spread?3:1);
  const asset=r=>({src:r.photo,label:'',width:r.width,height:r.height,persisted:true});
  const a=s.reply,plan=a?a.design:{};
  const title=cap($('#edition-title').value.trim()||'观鸟手记',45);
  const body=$('#edition-copy').value.trim();
  const d=P.makeJournal(items.map(asset),title,s.ratio,s.style,plan.variant||1);
  const ids=photos(d).map(p=>p.id),directions={lead:ids[0]};
  for(const k of ['font','ink','paper','tilt'])if(plan[k]!=null)directions[k]=plan[k];
  // A model may use only p0...p3 within its own batch. Never accept arbitrary element IDs.
  directions.prints=(plan.prints||[]).map(p=>{
   const i=items.indexOf(s.items[Number(p.id.slice(1))]);
   return i>=0?{...p,id:ids[i]}:null;
  }).filter(Boolean);
  let best=null,score=-Infinity;
  for(const layout of [...new Set([plan.layout,undefined,'side','columns','stack'])]){
   const doc=P.copy(d);
   if(!P.composePage(doc,{...directions,layout},true))continue;
   if(body){
    P.journalHeading(doc).text=body;
    if(!P.composePage(doc,{...directions,layout,creation:true}))continue;
   }
   if(!renderable(doc)||!P.validJournal(doc))continue;
   let fit=0;
   photos(doc).forEach((p,i)=>{
    const r=p.iw>0&&p.ih>0?(p.iw/p.ih)/(p.w/p.h):1;
    fit+=p.w*p.h*Math.min(r,1/r)*(i?1:1.35);
   });
   if(plan.layout&&layout===plan.layout)fit*=1.18;
   if(fit>score){best=doc;score=fit;}
  }
  if(!best)throw Error('封面文字或照片放不下。请缩短文字，或切换为单图封面。');
  const pages=P.journalPages(best);
  for(const [i,r] of s.items.entries()){
   const label=s.captions[i];
   try{
    const leaf=StoryBook.page(asset(r),label.title||'观察手记 '+(i+1),label.body,s.ratio,s.style);
    pages.push(leaf);
   }catch(e){throw Error('第 '+(i+1)+' 张的说明放不下，请缩短图注或正文。');}
  }
  const book={...best,version:2,pages,activePageId:pages[0].id,coverPageId:pages[0].id};
  if(pages.length>P.JOURNAL_PAGE_LIMIT||!P.validJournal(book))throw Error('暂时无法排入整本，原记录已保留。');
  return book;
 }
 function selectVisible(container,action){
  let target;
  for(const button of container.querySelectorAll('button')){
   const selected=button.dataset.act===action;
   button.setAttribute('aria-pressed',selected);
   if(selected)target=button;
  }
  if(!target)return;
  // Move this strip only. scrollIntoView would also reposition the whole editor.
  const frame=container.getBoundingClientRect(),r=target.getBoundingClientRect();
  if(r.left<frame.left||r.right>frame.right)
   container.scrollLeft+=r.left-frame.left-(frame.width-r.width)/2;
 }
 function dirty(s){
  s.render++;s.book=null;$('#edition-save').disabled=true;
  const proof=s.root.querySelector('.edition-proof');proof.classList.remove('loading');proof.classList.add('dirty');
  status(s,'文字已修改，请重新排版后保存。');
 }
 async function draw(s,pos){
  if(!valid(s)||!s.book)return;
  const stamp=++s.render,pg=s.book.pages[pos];
  const leaf=P.journalPageDocument(s.book,pg.id);
  const proof=s.root.querySelector('.edition-proof');
  $('#edition-save').disabled=true;
  proof.classList.add('loading');
  try{
   const buffer=document.createElement('canvas'),k=Math.min(680/leaf.width,820/leaf.height);
   buffer.width=Math.round(leaf.width*k);buffer.height=Math.round(leaf.height*k);
   buffer.getContext('2d').scale(k,k);
   await P.renderJournal(buffer,leaf);
   if(stamp!==s.render||!valid(s))return;
   const img=new Image();img.alt=pos?'内页 '+pos:'手帐封面';
   img.src=await encodePaper(buffer,.91);
   if(img.decode)await img.decode();
   if(stamp!==s.render||!valid(s))return;
   proof.textContent='';proof.appendChild(img);proof.classList.remove('dirty','loading');
   selectVisible(s.root.querySelector('.edition-nav'),'edition:page,'+pos);
   $('#edition-save').disabled=false;
   status(s,s.note||'共 '+s.book.pages.length+' 页 · 保存后可继续编辑。');
  }catch(e){
   if(valid(s)&&stamp===s.render){
    proof.classList.remove('loading');status(s,'预览失败，请检查素材并重新排版。');
   }
  }
 }
 async function compose(s){
  if(!valid(s)||s.running)return;
  dirty(s);const n=s.render;
  status(s,'正在比较照片比例与可用版面…');
  await frame();
  if(!valid(s)||s.render!==n||s.running)return;
  try{
   s.book=cover(s);
   selectVisible(s.root.querySelector('.edition-strip'),'edition:lead,'+s.lead);
   $('#edition-spread').textContent=s.spread?'改用单图封面':'改用多图封面';
   await draw(s,0);
  }catch(e){status(s,e.message||'排版未完成，请调整照片或文字。');}
 }
 function inputs(s){
  const holder=$('#edition-lines');
  holder.innerHTML=s.captions.map((c,i)=>'<label>内页 '+(i+1)+'<input maxlength="40" aria-label="图注 '+(i+1)+'" value="'+esc(c.title)+'">'+
    '<textarea rows="2" maxlength="200" aria-label="正文 '+(i+1)+'" placeholder="写下这张照片里的细节">'+esc(c.body)+'</textarea></label>').join('');
  Array.from(holder.children).forEach((el,i)=>{
   el.querySelector('input').oninput=e=>{s.captions[i].title=e.target.value;dirty(s);};
   el.querySelector('textarea').oninput=e=>{s.captions[i].body=e.target.value;dirty(s);};
  });
 }
 function lock(s,on){
  s.running=on;
  s.root.querySelectorAll('button,input,textarea').forEach(b=>b.disabled=on);
  $('#edition-stop').hidden=!on;$('#edition-stop').disabled=false;
  $('#edition-save').disabled=on||!s.book||s.root.querySelector('.edition-proof').matches('.dirty,.loading');
 }
 function choice(s){
  const withPhotos=$('#edition-photos').checked;
  $('#edition-scope').textContent=withPhotos?'将发送上方 '+s.items.length+' 张缩图和输入的要求。共 '+(s.items.length>4?2:1)+' 次图文请求，含可见背景。'+(s.items.length>4?'封面建议参考前 3 张。':''):'仅发送下方输入的文字要求。不会上传照片、图注、地点或已有笔记。';
  $('#edition-ask').textContent=withPhotos?'发送缩图，生成逐页建议':'仅用文字生成封面短文';
 }
 function setPrompt(s){
  s.proposal=null;$('#edition-answer').innerHTML='';
 }
 async function generate(s){
  if(!SocialUI.memberId()||!online)return status(s,'请先用「我的」登录并允许联网。现在可继续离线排版。');
  const prompt=$('#edition-prompt').value.trim(),visual=$('#edition-photos').checked;
  if(!visual&&!prompt)return status(s,'仅文字模式需要你提供想写的内容。');
  const run=++s.run,owner=SocialUI.memberId(),tag=()=>valid(s)&&s.run===run;
  const ready=()=>tag()&&online&&owner===SocialUI.memberId();
  setPrompt(s);lock(s,true);
  const captions=[];
  try{
   const groups=visual?(s.items.length<=4?[s.items]:[s.items.slice(0,3),s.items.slice(3)]):[[]];
   let first;
   for(const [index,group] of groups.entries()){
    if(!ready())return;
    const images=[];
    for(const [i,r] of group.entries()){
     status(s,'正在准备第 '+(index+1)+' 组缩图 · '+(i+1)+' / '+group.length);
     images.push({id:'p'+i,label:'照片 '+(i+1),dataUrl:await Layout.thumb(r.photo)});
     if(!ready())return;
    }
    status(s,'千问正在生成 '+(index+1)+' / '+groups.length+' 组建议…');
    waitingTime(s.root.querySelector('.edition-live'));
    const result=await FieldAI.suggest(images,prompt,visual,owner,s.ratio);
    if(!ready())return;
    if(!first)first=result;
    for(const image of images){
     const c=(result.captions||[]).find(c=>c.id===image.id);
     if(!c)throw Error('图注没有覆盖所选照片，请重试。');
     captions.push({title:c.text,body:c.note||''});
    }
   }
   if(!ready())return;
   s.proposal={first,captions,owner};
   $('#edition-answer').innerHTML='<div class="ea-review"><b>'+esc(first.title)+'</b><p>'+esc(first.body)+'</p>'+
    captions.map((t,i)=>'<b>'+(i+1)+' · '+esc(t.title)+'</b><p>'+esc(t.body)+'</p>').join('')+
    '<small>请核对物种与描述。采用将替换预览中的文字和风格，可以撤回。保存前不会写入手帐。</small>'+
    btn('edition:apply','采用并重新排版','primary top','check')+'</div>';
   status(s,'建议已就绪，请先核对。');
   $('#edition-answer').scrollIntoView({block:'nearest'});
  }catch(e){if(ready())status(s,FieldAI.error(e));}
  finally{if(tag()){lock(s,false);if(!ready())status(s,'账号或联网状态已变化，未采用本次建议。');}}
 }
 function open(items,options,save){
  if(!items.length)return toast('请先选择 1 至 6 张照片。');
  const parent=$('#bookTitle').closest('.sheet');
  const root=document.createElement('section');root.className='edition';
  const s=session={...options,items,save,root,lead:0,render:0,run:0,spread:items.length>1,
   captions:items.map((r,i)=>({title:cap(r.gallery||!r.name||r.name==='待辨认'?'观察手记 '+(i+1):r.name,40),body:''}))};
  root.innerHTML='<div class="between">'+btn('edition:back','选图','','back')+'<h2>整册预览</h2><button id="edition-save" class="primary" disabled data-act="edition:save">保存</button></div>'+
   '<div class="edition-proof"></div><div class="edition-nav scroller">'+['封面',...items.map((_,i)=>''+(i+1))].map((name,i)=>btn('edition:page,'+i,name,'chip')).join('')+'</div>'+
   '<p class="edition-status" role="status"></p><div class="between"><b>选一张主图</b><button id="edition-spread" data-act="edition:spread" '+(items.length===1?'hidden':'')+'>改用单图封面</button></div>'+
   '<div class="edition-strip scroller">'+items.map(box).join('')+'</div>'+
   '<label>手帐标题<input id="edition-title" maxlength="45" value="'+esc(options.title)+'"></label>'+
   '<textarea id="edition-copy" rows="2" maxlength="100" aria-label="封面短文" placeholder="封面短文（选填）"></textarea>'+
   '<details><summary>逐页编辑图注与正文</summary><div id="edition-lines"></div></details>'+
   '<button class="secondary top" id="edition-undo" data-act="edition:undo" hidden>撤回千问建议，恢复上次文字和版式</button>'+
   btn('edition:compose','重新排版','secondary top','refresh')+
   '<div class="ea-card"><h3>'+icon('quill')+' 千问创作</h3><label class="book-split"><input type="checkbox" id="edition-photos">允许本次发送所选照片的缩图</label>'+
   '<small id="edition-scope"></small><textarea id="edition-prompt" maxlength="400" rows="3" aria-label="给千问的要求" placeholder="只输入愿意分享的内容，如：一只鸟停在枝头，种类不确定。请写一句观察。"></textarea>'+
   '<button id="edition-ask" class="primary top" data-act="edition:ask">生成建议</button><button id="edition-stop" data-act="edition:stop" class="secondary top" hidden>停止等待</button>'+
   '<p class="edition-live" role="status"></p><div id="edition-answer"></div></div>';
  parent.appendChild(root);parent.classList.add('making');parent.scrollTop=0;
  $('#edition-photos').onchange=()=>{setPrompt(s);choice(s);};choice(s);
  $('#edition-prompt').oninput=()=>setPrompt(s);
  $('#edition-title').oninput=$('#edition-copy').oninput=()=>dirty(s);
  inputs(s);compose(s);
 }
 function act(arg){
  const s=session;if(!s||!valid(s))return;
  const [op,v]=arg.split(','),i=Number(v);
  if(op==='stop'){s.run++;lock(s,false);status(s,'已停止等待，已发送的请求可能计入额度。');return;}
  if(s.running)return;
  if(op==='back'){
   const p=s.root.parentNode;p.classList.remove('making');s.root.remove();p.scrollTop=0;release();return;
  }
  if(op==='ask')return generate(s);
  if(op==='apply'&&s.proposal){
   const {owner,first,captions}=s.proposal;
   if(owner!==SocialUI.memberId()||!online){setPrompt(s);return status(s,'账号已变化，请重新生成。');}
   s.rollback={title:$('#edition-title').value,body:$('#edition-copy').value,captions:P.copy(s.captions),reply:s.reply,lead:s.lead,style:s.style,spread:s.spread};
   $('#edition-undo').hidden=false;
   s.reply=first;
   s.style=first.design.style;
   if(first.title)$('#edition-title').value=first.title;
   $('#edition-copy').value=first.body;
   if(captions.length){s.captions=captions;inputs(s);}
   if(first.design.lead)s.lead=Number(first.design.lead.slice(1));
   setPrompt(s);s.root.parentNode.scrollTop=0;return compose(s);
  }
  if(op==='undo'&&s.rollback){
   const {title,body,...prior}=s.rollback;
   Object.assign(s,prior);s.rollback=null;
   $('#edition-undo').hidden=true;$('#edition-title').value=title;$('#edition-copy').value=body;
   inputs(s);setPrompt(s);s.root.parentNode.scrollTop=0;return compose(s);
  }
  if(op==='page')return draw(s,i);
  if(op==='lead')s.lead=i;
  if(op==='spread')s.spread=!s.spread;
  if(['lead','spread','compose'].includes(op)){s.root.parentNode.scrollTop=0;return compose(s);}
  if(op==='save'&&s.book&&!$('#edition-save').disabled)s.save(s.book);
 }
 return {act,open,release};
})();
