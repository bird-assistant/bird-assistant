'use strict';
// Keep the original input and its IME state in place while reviewing cloud output.
// The target is a specific live element, never a selector resolved on completion.
const Writing=(()=>{
 let dialog=null;
 const limit=(s,n)=>Array.from(s).slice(0,n).join('');
 function close(){
  if(!dialog)return false;
  const {box,previous,timer}=dialog;
  clearTimeout(timer);dialog=null;
  box.remove();document.body.classList.remove('writing-open');
  if(previous&&previous.isConnected&&previous.tagName==='BUTTON')previous.focus({preventScroll:true});
  return true;
 }
 function valid(s){
  return dialog===s&&s.field.isConnected&&s.owner===SocialUI.memberId()&&online;
 }
 function pane(field,title,html){
  close();
  const box=document.createElement('div');
  box.className='writing-shade';
  const s=dialog={field,box,owner:SocialUI.memberId(),previous:document.activeElement,
    text:field.value,start:field.selectionStart,end:field.selectionEnd};
  field.blur();
  box.innerHTML='<section class="writing" role="dialog" aria-modal="true" aria-labelledby="writing-title"><div class="writing-top"><h2 id="writing-title">'+
   title+'</h2><button aria-label="关闭" class="round">'+icon('cross')+'</button></div><div class="writing-content">'+html+
   '</div><p class="writing-status" role="status"></p></section>';
  s.status=box.querySelector('.writing-status');
  s.content=box.querySelector('.writing-content');
  box.onclick=e=>{e.stopPropagation();if(e.target===box||e.target.closest('.writing-top button'))close();};
  box.onkeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();close();}
   if(e.key!=='Tab')return;
   const list=Array.from(box.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),summary'));
   if((e.shiftKey&&e.target===list[0])||(!e.shiftKey&&e.target===list[list.length-1])){
    e.preventDefault();list[e.shiftKey?list.length-1:0].focus();
   }
  };
  document.body.appendChild(box);document.body.classList.add('writing-open');
  box.querySelector('button').focus({preventScroll:true});
  return s;
 }
 function insert(s,value,append=false){
  const f=s.field;
  if(!valid(s)||f.disabled||f.readOnly||f.value!==s.text)return s.status.textContent='原文已变化，未写入。请复制需要的文字。';
  const start=append?f.value.length:s.start,end=append?start:s.end;
  const text=append&&s.text.trim()?'\n\n'+value:value;
  const over=s.text.length-(end-start)+text.length-f.maxLength;
  if(f.maxLength>0&&over>0)return s.status.textContent='超出原文长度限制 '+over+' 字，请先精简。';
  close();f.focus({preventScroll:true});f.setRangeText(text,start,end,'end');
  f.dispatchEvent(new Event('input',{bubbles:true}));
  f.scrollTop=f.scrollHeight;Typing.schedule();
 }
 function result(s,text,label,append=false,details=''){
  s.status.textContent='';
  s.content.innerHTML='<label>确认文字，可修改<textarea rows="4" aria-label="待插入文字">'+esc(text)+'</textarea></label>'+
    details+'<button class="primary top">'+label+'</button>';
  s.content.scrollTop=0;
  s.content.querySelector('button').onclick=()=>{
   const value=s.content.querySelector('textarea').value.trim();
   if(!value){s.status.textContent='请输入需要保留的文字';return;}
   insert(s,value,append);
  };
 }
 function record(s){
  if(!valid(s))return close();
  s.id=SocialUI.ref();
  s.content.innerHTML='<p>请在录音窗口确认是否上传。</p>';
  s.status.textContent='';
  s.timer=setTimeout(()=>{if(valid(s)){s.status.textContent='录音或转写已超时，请重试。';s.id=null;}},120000);
  try{native.speech(s.id);}catch{close();toast('设备暂不支持听写');}
 }
 function speech(raw){
  const s=dialog;
  if(!s||!s.id||!valid(s))return;
  let r;
  try{r=JSON.parse(raw);}catch{return;}
  if(r.requestId!==s.id)return;
  if(r.pending){s.content.innerHTML='<p>正在转写，关闭后将忽略结果。</p>';return;}
  s.id=null;clearTimeout(s.timer);
  if(r.text&&r.text.trim())return result(s,r.text,s.start===s.end?'插入光标处':'替换选中文字');
  if(r.error===0)return close();
  if(r.error===401){close();return SocialUI.expire();}
  s.status.textContent=({1:'无法录音，请检查麦克风权限。',422:'未听清，请录制 1–30 秒语音。',503:'服务器尚未启用听写。'})[r.error]||SocialUI.errorText(r.error);
  s.content.innerHTML='<button class="secondary">重新录制</button>';
  s.content.firstChild.onclick=()=>record(s);
 }
 function notes(field){
  const selected=field.value.slice(field.selectionStart,field.selectionEnd).trim();
  const body=selected||field.value.trim();
  if(!body)return toast('先写下观察，再向 AI 提问');
  const s=pane(field,'问随手记','<p>只发送下方摘录和本次问题，不带上次对话。请先删去敏感地点与个人信息。</p>'+
   '<label>'+(selected?'选中文字':'当前正文')+(Array.from(body).length>1600?' · 前 1600 字':'')+
   '<textarea rows="3" maxlength="1600" aria-label="摘录 1">'+esc(limit(body,1600))+'</textarea></label><div class="extra-notes"></div>'+
   '<label>想问什么？<textarea rows="2" id="askText" maxlength="600" placeholder="例如，哪些鸟是早晨出现的？"></textarea></label>'+
   '<div class="ask-starters" role="group" aria-label="问题示例"></div>'+
   '<button class="primary top" id="askNow">根据摘录回答</button>');
  const draft=$('#askText');
  const examples=[
   ['鸟种与数量','按摘录列出鸟种和数量，区分确认为哪种和仅疑似的记录，不要重复计数。'],
   ['行为线索','哪些行为能帮助辨认？请引用原文，分别列出观察事实和仍欠缺的证据。'],
   ['时间顺序','按记录中的时间整理观察经过，标明没有明确时间的部分。']
  ];
  for(const [name,sample] of examples){
   const b=document.createElement('button');
   b.textContent=name;
   b.onclick=()=>{
    if(draft.value&&!examples.some(e=>e[1]===draft.value)){
     s.status.textContent='已写有自己的问题。清空后可使用示例。';draft.focus();return;
    }
    draft.value=sample;s.status.textContent='';draft.focus();Typing.schedule();
   };
   s.content.querySelector('.ask-starters').appendChild(b);
  }
  const older=(data.memos||[]).filter(n=>!n.removed&&n.id!==data.activeNote&&typeof n.body==='string'&&n.body.trim());
  const extra=s.content.querySelector('.extra-notes');
  if(older.length){
   const picker=document.createElement('select');
   picker.setAttribute('aria-label','加入其他随手记摘录');
   picker.innerHTML='<option value="">＋ 加入其他笔记 · 最多两篇</option>'+older.map((n,i)=>
    '<option value="'+i+'">'+esc(limit(n.title||n.body,38))+'</option>').join('');
   picker.onchange=()=>{
    const i=picker.value;
    if(!i||!older[i])return;
    const block=document.createElement('div');
    block.innerHTML='<button class="remove-note">移除摘录</button><label>补充摘录<textarea rows="2" maxlength="1600">'+
      esc(limit(older[i].body,1600))+'</textarea></label>';
    const opt=picker.selectedOptions[0];opt.disabled=true;
    block.querySelector('button').onclick=()=>{opt.disabled=false;block.remove();picker.hidden=false;};
    extra.insertBefore(block,picker);picker.value='';
    picker.hidden=extra.querySelectorAll('textarea').length>=2;
   };
   extra.appendChild(picker);
  }
  const submit=$('#askNow');
  submit.onclick=async()=>{
   const question=$('#askText').value.trim(),sources=Array.from(s.content.querySelectorAll('textarea:not(#askText)'),f=>({text:f.value.trim()}));
   if(!question||sources.some(v=>!v.text))return s.status.textContent='请填写问题和每段摘录。';
   const controls=s.content.querySelectorAll('textarea,button,select');
   controls.forEach(f=>f.disabled=true);
   submit.textContent='正在查阅摘录…';s.status.textContent='';
   try{
    const requestId=SocialUI.ref();
    const reply=await SocialUI.call('noteAnswer',{requestId,question,sources,owner:s.owner});
    if(!valid(s))return;
    if(reply.requestId!==requestId||typeof reply.answer!=='string'||!reply.answer.trim()||
     !Array.isArray(reply.citations)||typeof reply.insufficient!=='boolean')throw 422;
    const quotes=reply.citations.map(c=>{
     const n=Number(String(c.sourceId).slice(1));
     if(!/^n[123]$/.test(c.sourceId)||typeof c.quote!=='string'||!c.quote.trim()||!sources[n-1])throw 422;
     const line=sources[n-1].text,index=line.indexOf(c.quote);
     if(index===-1)throw 422;
     return '<blockquote>摘录 '+n+' · '+esc(c.quote)+'</blockquote>'+
      '<details class="writing-ref"><summary>核对摘录 '+n+' 的上下文</summary><p>'+esc(line.slice(0,index))+
      '<mark>'+esc(c.quote)+'</mark>'+esc(line.slice(index+c.quote.length))+'</p></details>';
    }).join('');
    if(!quotes&&!reply.insufficient)throw 422;
    const detail=(reply.insufficient?'<p>现有摘录不足以确定答案。</p>':'')+
     quotes+(reply.warnings||[]).map(w=>'<p>'+esc(w)+'</p>').join('')+'<small>AI 生成，请对照原文核实。</small>';
    // Keep the exact redacted excerpts and local controls, never select the full note on retry.
    const form=document.createDocumentFragment();
    while(s.content.firstChild)form.appendChild(s.content.firstChild);
    result(s,reply.answer,'追加到笔记末尾',true,detail);
    const answer=s.content.querySelector('textarea');
    const row=document.createElement('div');
    row.className='ask-follow';
    const again=document.createElement('button');
    again.textContent='换个问题';row.appendChild(again);
    AiTools.button(row,'随手记问答',()=>['',answer.value]);
    s.content.insertBefore(row,s.content.querySelector('.primary'));
    again.onclick=()=>{
     if(!valid(s))return;
     if(answer.value!==reply.answer&&!again.dataset.confirm){
      again.dataset.confirm='yes';again.textContent='放弃修改并返回';return;
     }
     s.content.textContent='';s.content.appendChild(form);
     controls.forEach(f=>f.disabled=false);submit.textContent='根据摘录回答';
     s.status.textContent='';draft.value='';draft.focus();Typing.schedule();
    };
   }catch(n){
    if(!valid(s))return;
    controls.forEach(f=>f.disabled=false);submit.textContent='重试';
    s.status.textContent=n===503?'服务器尚未开启笔记问答。':n===422?'无法核实摘录，请检查文字或重试。':SocialUI.errorText(n);
   }
  };
 }
 function polish(field){
  const model=Studio.textContext();
  if(!model||!field.value.trim())return toast('请先写下要修改的正文');
  const s=pane(field,'手帐文字助手','<p>只发送正文选段、排版参数、要求和勾选的参考文字。照片、音视频和未勾选的页面留在本机。</p>'+
   '<div class="writing-options"><label>写作目标<select id="proseGoal"><option value="polish">润色</option><option value="concise">精简</option>'+
   '<option value="story">叙事</option><option value="bilingual">中英双语</option></select></label>'+
   '<label>字数上限<select id="proseLimit">'+[120,240,400,600].map(n=>'<option '+(n===240?'selected':'')+'>'+n+'</option>').join('')+'</select></label></div>'+
   '<label>发送的原文<textarea id="proseSource" rows="3" readonly></textarea></label>'+
   '<label>补充要求（选填）<textarea id="proseBrief" placeholder="例如，保留清晨的时间和鸟名" rows="2" maxlength="500"></textarea></label>'+
   (model.pages.length?'<p>参考其他页面 · 最多三页</p>'+model.pages.map((p,i)=>
     '<details class="writing-ref"><summary>第 '+p.number+' 页 · '+esc(limit(p.text,12))+'</summary><p>'+esc(p.text)+
     '</p><label><input type="checkbox" value="'+i+'">发送这段文字作为参考</label></details>').join(''):'')+
   '<button class="primary top" id="proseNow">生成建议</button>');
  if(s.start===s.end){s.start=0;s.end=s.text.length;}
  const text=s.text.slice(s.start,s.end);
  if(!text.trim()){close();return toast('请选择包含文字的片段');}
  $('#proseSource').value=text;
  const submit=$('#proseNow');
  submit.onclick=async()=>{
   const pages=Array.from(s.content.querySelectorAll('input:checked'),el=>model.pages[+el.value]);
   if(pages.length>3)return s.status.textContent='最多选择三页参考文字';
   const task=$('#proseGoal').value,maxBodyChars=Number($('#proseLimit').value);
   const lead={polish:'润色原文',concise:'精简重复内容',story:'按观察顺序叙述',bilingual:'写成中英双语'}[task];
   const brief={version:3,requestId:SocialUI.ref(),includeText:true,allowPageLayout:false,
    instructions:lead+'。只修改正文，保留原文事实与不确定性。不要虚构鸟种、数量、地点或天气。'+$('#proseBrief').value,
    page:model.page,goal:{task,maxBodyChars,keepTypography:true},
    elements:[{id:'passage',type:'text',role:'text',text,titleStyle:model.titleStyle,bodyStyle:model.bodyStyle}]};
   if(pages.length)brief.context={notes:'',pages};
   const controls=s.content.querySelectorAll('textarea,button,input,select');
   controls.forEach(f=>f.disabled=true);submit.textContent='正在生成建议…';s.status.textContent='';
   try{
    const r=await SocialUI.call('prose',brief);
    if(!valid(s))return;
    if(r.requestId!==brief.requestId||r.version!==3||!Array.isArray(r.changes))throw 409;
    const index=r.changes.findIndex(e=>e.id==='passage'&&e.kind==='text'&&typeof e.body==='string'&&e.body.trim());
    const change=r.changes[index],why=Array.isArray(r.explanations)&&r.explanations.find(e=>e.index===index);
    if(!change||!why||Array.from(change.body).length>maxBodyChars)throw 422;
    const compare='<details class="writing-ref"><summary>对照原文</summary><p>'+esc(text)+'</p></details>'+
      '<p>'+esc(why.reason)+'</p>'+(r.warnings||[]).map(w=>'<p>'+esc(w)+'</p>').join('')+
      '<small>只替换正文。返回编辑器后，点「应用文字」才写入手帐。</small>';
    result(s,change.body,'放入编辑框',false,compare);
   }catch(n){
    if(!valid(s))return;
    controls.forEach(f=>f.disabled=false);submit.textContent='重试';
    s.status.textContent=n===503?'服务器尚未开启手帐助手。':n===422?'未获得合适的正文建议，原文已保留。':SocialUI.errorText(n);
   }
  };
 }
 function act(key){
  if(!online||!SocialUI.own())return toast('请先在「我的」登录羽迹');
  const field=$('#'+(key==='ask'?'memoBody':key==='polish'?'kitBody':key));
  if(!field||field.disabled||field.readOnly)return;
  if(key==='ask')return notes(field);
  if(key==='polish')return polish(field);
  if(!native.speech)return toast('当前版本暂不支持录音');
  if(['compose','discussionText','replyText'].includes(key))closeSheet();
  const s=pane(field,'语音听写','<p>录制 1–30 秒。确认上传后，由云端语音服务转成文字。你可以先修改，再插入原文。</p>'+
   '<button class="primary top">'+icon('mic',20)+'开始录音</button>');
  s.content.querySelector('button').onclick=()=>record(s);
 }
 return {act,close,speech,pane,valid};
})();
