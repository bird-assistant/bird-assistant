'use strict';
// This is the single-photo caption contract, independent of whole-page composition.
// Existing field contents are shown locally for comparison and never sent.
const CaptionWriter=(()=>{
 const P=PaperKit,C=Coauthor;
 function open(doc,field,style,active){
  const target=$('#kitBody'),original=target.value;
  const photos=doc.elements.filter(e=>e.type==='photo'&&(!field.photoId||e.id===field.photoId));
  if(!photos.length)return toast('当前页还没有可用的照片');
  const d=C.editor(target,'看图写图注','caption-help','',()=>active()&&target.value===original);
  const {actions,status,q}=d;
  const width=Math.max(1,field.w),limit=Math.max(1,Math.min(20,Math.floor(width/style.fontSize)));
  let choice=0;
  d.body.innerHTML='<div class="caption-photo"><img alt="将发送的照片"></div>'+
   (photos.length>1?'<div class="caption-strip">'+photos.map((m,i)=>'<button aria-label="选择照片 '+(i+1)+'" aria-pressed="false"><img src="'+esc(m.src)+'" alt=""></button>').join('')+'</div>':'')+
   '<label>一句图注 · 最多 '+limit+' 字<textarea rows="2" id="captionRequest" maxlength="300" placeholder="例如，只写动作和位置，保留疑问"></textarea></label>'+
   '<p>只发送当前照片的缩图与上面的要求。原有文字、书名和其他页面留在本机。</p>';
  const photo=q('.caption-photo img'),tiles=Array.from(d.body.querySelectorAll('.caption-strip button'));
  function select(i){
   choice=i;photo.src=photos[i].src;photo.alt='准备发送照片 '+(i+1);
   tiles.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  }
  tiles.forEach((b,i)=>b.onclick=()=>select(i));select(0);
  function start(){actions(['生成图注',generate,true]);}
  function generate(){
   const chosen=photos[choice],prompt=q('#captionRequest').value;
   const source=P.journalPageDocument(doc);
   const clean=P.element('text',{w:width,photoId:chosen.id,text:'',title:'',fontSize:style.fontSize});
   P.applyTextStyle(clean,style,'body');
   source.elements.push(clean);
   let input;
   try{
    input=P.journalWritingBrief(source,{destination:'selected',selectedId:clean.id,placement:0,
     includeTitle:false,includeCaptions:false,purpose:'照片说明',prompt,photoIds:[chosen.id]}).input;
    const parsed=JSON.parse(input.prompt);
    if(parsed.captionLimit!==limit)throw Error('字数预算已变化，请重新打开文字编辑。');
    delete parsed.existingText;
    input.prompt=JSON.stringify(parsed);
    input.images=[{id:'p0',label:'所选照片'}];
   }catch(e){return status(e.message);}
   d.run(async(live,caps,owner)=>{
    input.images[0].dataUrl=await Layout.thumb(chosen.src);
    if(!live())return;
    status('正在核对可见细节…');
    const raw=await SocialUI.call('journalAI',{owner,...input});
    if(!live())return;
    if(JSON.stringify(raw.imageReceipt)!=='["p0"]'||(raw.captions||[]).length)throw Error('无法核实图注对应的照片。');
    const r=P.parseJournalSuggestion(raw,input);
    return ()=>review(r.body,chosen);
   },start);
  }
  function review(line,chosen){
   const form=document.createDocumentFragment();
   while(d.body.firstChild)form.appendChild(d.body.firstChild);
   d.body.innerHTML='<div class="caption-photo"><img src="'+esc(chosen.src)+'" alt="参考照片"></div>'+
    (original.trim()?'<p class="quill-old">原文　'+esc(original)+'</p>':'')+
    '<label>建议图注<textarea rows="2" id="captionReply"></textarea></label><div id="captionChecks" role="status"></div>'+
    '<p>放入后仍需在编辑器中点「应用文字」。</p>';
   const text=q('#captionReply');text.value=line;
   actions(['修改要求',()=>{
    d.body.textContent='';d.body.appendChild(form);start();status('');d.top();
   }],[original?'替换原文':'放入编辑框',()=>{
    if(!d.valid())return status('编辑框已改变，未插入图注。');
    if(!check())return;
    const value=text.value.trim();
    Writing.close();target.value=value;target.dispatchEvent(new Event('input',{bubbles:true}));
    Typing.schedule();
   },true]);
   function check(){
    const line=text.value.trim(),count=Array.from(line).length;
    const bad=!count||count>limit||/[\r\n]/.test(line);
    q('#captionChecks').innerHTML=C.warn(C.readings(original,line));
    status(bad?'请保留一行，含标点不超过 '+limit+' 字。':'');
    d.ribbon.lastChild.disabled=bad;return !bad;
   }
   text.oninput=check;check();d.top();
  }
  start();
 }
 return {open};
})();
