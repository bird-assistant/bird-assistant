'use strict';
// Reuse the same selection, explanations, collision detection and revision
// fingerprints as the mini-program. Only the explicitly chosen scope leaves.
const PageAssistant=(()=>{
 const P=PaperKit,C=Coauthor;
 function alias(brief){
  const wire=P.copy(brief),ids={};
  wire.elements.forEach((e,i)=>{ids['el'+i]=e.id;e.id='el'+i;});
  return {wire,decode(raw){
   const proposal=P.parseAssist(raw,wire);
   for(const item of proposal.changes)if(item.id)item.id=ids[item.id];
   for(const e of proposal.explanations||[]){
    e.sources=e.sources.map(key=>key.startsWith('element:')?'element:'+ids[key.slice(8)]:key);
   }
   return P.parseAssist(proposal,brief);
  }};
 }
 function open(book,commit,active){
  const items=P.assistElements(book),pages=P.assistReferencePages(book).filter(p=>p.available&&!p.current);
  if(!items.length)return toast('请先在本页添加文字、照片或片段');
  const stamp=P.journalFingerprint(book),id=P.journalPageId(book);
  const target=$('.assist-open');
  const d=C.editor(target,'手帐页面助手','page-help','',()=>active()&&id===P.journalPageId(book)&&stamp===P.journalFingerprint(book));
  const {q,actions,status}=d;
  let paint=0,base=null,next=null,old=false;
  const stage=document.createElement('div');
  stage.className='quill-stage';
  stage.innerHTML='<button aria-label="放大预览" aria-expanded="false"></button><small>原稿</small>';
  d.body.before(stage);
  stage.firstChild.onclick=()=>{
   const big=d.box.classList.toggle('quill-zoom');
   stage.firstChild.setAttribute('aria-expanded',big);
   stage.firstChild.setAttribute('aria-label',big?'缩小预览':'放大预览');
  };
  async function draw(source,original=false){
   const n=++paint;
   try{
    let face=original&&base;
    if(!face){
     const leaf=P.journalPageDocument(source);
     const wrap=document.createElement('div');
     wrap.innerHTML=paperFace('',leaf.width,leaf.height);
     face=wrap.firstChild;
     const canvas=paperBuffer(face);
     await P.renderJournal(canvas,leaf);
     if(!d.valid()||paint!==n)return;
     await showPaper(face,canvas);
    }
    if(!d.valid()||paint!==n)return;
    if(original)base=face;
    stage.firstChild.innerHTML='';stage.firstChild.appendChild(face);
    stage.lastChild.textContent=original?'原稿':'建议稿';
    stage.dataset.ready=original?'base':'new';
    return true;
   }catch(e){if(d.valid()&&paint===n)status('预览未能生成。原稿仍保留，请调整选择。');}
  }
  draw(book,true);
  const tick=(name,label,attrs='')=>'<label class="quill-check"><input type="checkbox" '+attrs+' name="'+name+'"><span>'+label+'</span></label>';
  const hasText=items.some(e=>e.type==='text');
  const menu=P.assistGoalChoices.filter(e=>hasText||e.id==='custom');
  const editable=items.length<=P.ASSIST_LIMIT;
  d.body.innerHTML='<div class="quill-settings"><label>写作目标<select id="editGoal">'+menu.map(t=>C.tag(t.label,t.id)).join('')+'</select></label>'+
   '<label id="editLimit">每段字数上限<select id="editLength">'+P.assistLengthChoices.map(n=>C.tag(n,n)).join('')+'</select></label></div>'+
   '<div id="editType">'+tick('keep','保留字体和字号','checked')+'</div>'+
   '<label>调整要求<textarea rows="2" maxlength="1200" id="editRequest" placeholder="例如，照片加细边框，正文按先后顺序整理"></textarea></label>'+
   '<div class="quill-heading"><b>选择范围</b><button id="checkAll">全选</button></div>'+
   '<div class="quill-items">'+items.map((e,i)=>{
    const src=book.elements.find(el=>el.id===e.id).src;
    const image=e.type==='photo'?'<img alt="" src="'+esc(src)+'">':'';
    return tick('item',image+'<span>'+esc(e.label)+(e.excerpt?'<small>'+esc(e.excerpt)+'</small>':'')+'</span>','value="'+i+'" '+((!hasText||e.type==='text')&&i<P.ASSIST_LIMIT?'checked':''));
   }).join('')+'</div>'+
   (hasText?tick('words','允许发送所选文字'):'')+
   (editable?tick('layout','允许调整整页布局'):'<p>每次最多选择 24 项，整页布局暂不可用。</p>')+
   '<details class="quill-context"><summary>参考页与补充说明</summary>'+
   (pages.length?'<p>最多 3 页。仅参考已选页面的文字，每页最多 1200 字。</p>':'')+
   pages.map(p=>'<details><summary>第 '+p.number+' 页'+(p.truncated?' · 已截取':'')+'</summary><p class="quill-old">'+esc(p.text)+'</p>'+
    tick('ref','引用第 '+p.number+' 页','value="'+p.id+'"')+'</details>').join('')+
   '<textarea maxlength="1000" rows="2" id="editNotes" aria-label="补充说明" placeholder="只作为参考的文字，例如上一段的观察背景"></textarea></details>'+
   '<p id="scopeNote"></p><details class="quill-manifest"><summary>核对将发送的内容</summary><div></div></details>';
  const selected=()=>C.checked('input[name=item]',d.body).map(i=>items[+i].id);
  const references=()=>C.checked('input[name=ref]',d.body);
  const goal=q('#editGoal'),size=q('#editLength'),prompt=q('#editRequest'),words=q('[name=words]'),layout=q('[name=layout]');
  function prepare(){
   const task=goal.value;
   const g=task==='custom'?undefined:{task,maxBodyChars:+size.value,keepTypography:q('[name=keep]').checked};
   const refs={ids:references(),notes:q('#editNotes').value};
   return P.prepareAssist(book,prompt.value,selected(),!!words&&words.checked,!!layout&&layout.checked,refs,g);
  }
  function showScope(){
   const picked=selected(),all=picked.length===items.length;
   q('#editGoal').title=menu.find(o=>o.id===goal.value).detail;
   q('#checkAll').textContent=all||picked.length===P.ASSIST_LIMIT?'清空':'全选';
   if(layout&&!all)layout.checked=false;
   q('#editLimit').hidden=q('#editType').hidden=goal.value==='custom';
   q('.quill-settings').classList.toggle('custom',goal.value==='custom');
   const count=items.filter(e=>e.type==='text'&&picked.includes(e.id)).length;
   const refs=references();
   q('#scopeNote').textContent='发送要求和 '+picked.length+' 项参数'+
    (words&&words.checked&&count?'、'+count+' 个文字框':'')+
    (refs.length?'、第 '+refs.map(r=>r.slice(5)).join('、')+' 页摘录':'')+
    (q('#editNotes').value.trim()?'、补充说明':'')+'。不发送照片或音视频文件。';
   const list=q('.quill-manifest');
   if(list.open){
    try{list.lastChild.innerHTML=P.assistSendRows(prepare().brief).map(r=>'<b>'+esc(r.label)+'</b><p class="quill-old">'+esc(r.value)+'</p>').join('');}
    catch(e){list.lastChild.textContent=e.message;}
   }
  }
  function selectAll(checked){
   d.body.querySelectorAll('input[name=item]').forEach((el,i)=>el.checked=checked&&i<P.ASSIST_LIMIT);
  }
  q('#checkAll').onclick=()=>{selectAll(selected().length<Math.min(P.ASSIST_LIMIT,items.length));showScope();};
  const sync=e=>{
   const t=e.target;
   status('');
   if(t===goal){
    size.value=String(menu.find(v=>v.id===goal.value).limit);
    if(goal.value!=='custom'&&words)words.checked=true;
   }
   if(t===layout&&layout.checked)selectAll(true);
   if(t.name==='item'&&selected().length>P.ASSIST_LIMIT){t.checked=false;status('每次最多选择 24 项。');}
   if(t.name==='ref'&&references().length>3){t.checked=false;status('每次最多引用 3 页。');}
   showScope();
  };
  q('.quill-manifest').ontoggle=()=>{if(q('#editGoal'))showScope();};
  d.body.onchange=sync;
  prompt.oninput=q('#editNotes').oninput=showScope;
  showScope();
  function start(){actions(['生成页面建议',ask,true]);}
  function ask(){
   let ctx;
   try{ctx=prepare();}catch(e){return status(e.message);}
   const {wire,decode}=alias(ctx.brief);
   d.run(async(live,caps,owner)=>{
    if(caps.editorAssistanceVersion!==1||(wire.context&&caps.editorContextVersion!==1)||(wire.goal&&caps.editorGoalVersion!==1))
     throw Error('当前服务不支持所选调整范围，原稿已保留。');
    status('千问正在整理所选内容…');
    const reply=await SocialUI.call('pageAssist',{owner,brief:wire});
    if(!live())return;
    const proposal=decode(reply);
    return ()=>review(ctx,proposal);
   },start);
  }
  function review(ctx,proposal){
   const keep=document.createDocumentFragment(),scroll=d.body.scrollTop;
   d.body.onchange=null;
   while(d.body.firstChild)keep.appendChild(d.body.firstChild);
   const rows=P.assistRows(book,proposal,[],ctx.brief);
   const types={page:'整页布局',text:'文字',textPosition:'文字位置',textStyle:'文字样式',photoStyle:'照片样式',media:'片段设置'};
   d.body.innerHTML='<p class="quill-summary">'+esc(proposal.summary)+'</p>'+C.warn(proposal.warnings)+
    (rows.length?rows.map(r=>{
     const warnings=r.kind==='text'?Array.from(new Set(r.checks.concat(C.readings(r.before,r.after)))):r.checks;
     return '<div class="quill-delta">'+tick('delta',esc(r.label)+(r.kind==='page'||r.kind==='text'?'':' · '+types[r.kind]),'value="'+r.index+'" checked')+
      '<div class="quill-diff"><b>原稿</b><span>'+esc(r.before)+'</span><b>建议</b><span>'+esc(r.after)+'</span></div>'+
      (r.reason?'<p>'+esc(r.reason)+'</p>':'')+C.warn(warnings)+
      (r.sources.length?'<details><summary>核对依据</summary>'+r.sources.map(a=>'<b>'+esc(a.label)+'</b><p class="quill-old">'+esc(a.text)+'</p>').join('')+'</details>':'')+'</div>';
    }).join(''):'<p>本次没有需要调整的内容。</p>');
   d.top();
   actions(['修改要求',()=>{
    next=null;d.body.textContent='';d.body.appendChild(keep);d.body.onchange=sync;
    d.body.scrollTop=scroll;status('');start();draw(book,true);showScope();
   }],['看原稿',()=>{
    if(!next)return;
    old=!old;switcher.textContent=old?'看建议':'看原稿';apply.disabled=true;
    draw(old?book:next,old).then(ok=>{if(ok&&!old)apply.disabled=false;});
   }],['采用修改',()=>{
    if(!d.valid()||!next||old)return status('原稿已变化，请重新生成。');
    try{P.assertAssistOriginal(book,ctx);}catch(e){return status(e.message);}
    Writing.close();commit(next);
   },true]);
   const [,switcher,apply]=d.ribbon.children;
   let revision=0;
   async function update(){
    const rev=++revision;
    next=null;old=false;apply.disabled=switcher.disabled=true;switcher.textContent='看原稿';
    const indices=C.checked('input[name=delta]',d.body).map(Number);
    apply.textContent=indices.length?'采用 '+indices.length+' 项':'采用修改';
    status('');
    if(!indices.length)return draw(book,true);
    try{
     const result=P.applyAssist(book,ctx,proposal,indices);
     if(!result.changed)throw Error('所选项目与原稿相同。');
     if(!await draw(result.document)||rev!==revision)return;
     next=result.document;apply.disabled=switcher.disabled=false;
    }catch(e){
     status(C.explain(e));draw(book,true);
    }
   }
   d.body.onchange=update;update();
  }
  start();
 }
 return {open};
})();
