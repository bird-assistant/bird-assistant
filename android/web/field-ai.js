'use strict';
// Journal and field writing share the authenticated writing gateway. It cannot confirm a species.
const FieldAI=(()=>{
 let current;
 const tasks=[
  ['可见特征','描述这个画面中可见的喙、头部和翼部特征，分不清就留空。'],
  ['姿态与环境','描述主体的姿态、相对位置和画面中明确可见的环境。'],
  ['下次观察','根据可见特征，写下一个下次需要核实的细节。']
 ];
 const error=e=>typeof e==='number'?Coauthor.explain(e):'这次没有收到可核对的建议，请稍后再试。原文已保留。';
 async function suggest(images,instructions,detailPages,owner,ratio){
  if(!owner||!online||owner!==SocialUI.memberId())throw 403;
  const payload={version:1,purpose:'照片手帐',maxChars:80,images,
   requestId:'journal-'+Date.now().toString(36)+'-'+(Math.random().toString(36).slice(2)+'000000').slice(0,6),
   prompt:JSON.stringify({instructions,contentPurpose:'照片手帐',evidenceMode:images.length?'selected_images':'text_only',
    layoutPlan:{detailPages,ratio,captionMaxChars:16},rules:['标题不超过十四字，正文一到两句。','不要根据候选或照片推断鸟种、地点或时间。']})};
  const raw=await SocialUI.call('journalAI',{...payload,owner});
  if(!online||owner!==SocialUI.memberId())throw 403;
  if(!raw||JSON.stringify(raw.imageReceipt)!==JSON.stringify(images.map(m=>m.id)))throw 409;
  return PaperKit.parseJournalSuggestion(raw,payload);
 }
 const live=s=>current===s&&s.box.isConnected&&page==='identify'&&s.source===data.draft&&s.owner===SocialUI.memberId();
 async function crop(d,t){
  const img=new Image();
  await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=d.photo;});
  const w=img.naturalWidth,h=img.naturalHeight;
  const r=t||{x:0,y:0,w:1,h:1};
  if(![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.w<=0||r.h<=0)throw Error();
  const x=Math.max(0,Math.floor(w*r.x)),y=Math.max(0,Math.floor(h*r.y));
  const width=Math.min(w,Math.ceil(w*(r.x+r.w)))-x,height=Math.min(h,Math.ceil(h*(r.y+r.h)))-y;
  if(width<=0||height<=0)throw Error();
  const canvas=document.createElement('canvas'),k=Math.min(1,960/Math.max(width,height));
  canvas.width=Math.max(1,Math.round(width*k));canvas.height=Math.max(1,Math.round(height*k));
  canvas.getContext('2d').drawImage(img,x,y,width,height,0,0,canvas.width,canvas.height);
  const url=await encodePaper(canvas,.82);
  if(!url.startsWith('data:image/jpeg;')||url.length>1398100)throw Error();
  return url;
 }
 async function open(){
  const d=data.draft;
  if(!d||!d.photo||page!=='identify')return;
  const t=(d.targets||[])[d.target||0];
  sheet('千问看图笔记',t?'目标 '+((d.target||0)+1)+' · 只发送下方框选区域。':'当前没有选框，下方是完整画面。可返回手动选框。',
   '<div class="fa-pane"><div class="fa-preview"></div><div class="fa-tasks">'+tasks.map(([label],i)=>btn('fa:task,'+i,label,'chip')).join('')+
   '</div><small>发送后，在线写作服务会收到这张缩图及所选要求。已去除照片元数据，背景仍可能透露位置。不会附带原笔记或候选鸟种。</small>'+
   btn('fa:send','发送这张缩图','primary top','quill')+'<p class="fa-msg" role="status">正在本机准备预览…</p><div class="fa-answer"></div></div>');
  const s=current={source:d,owner:SocialUI.memberId(),box:$('.fa-pane'),task:0,run:0};
  s.msg=$('.fa-msg');s.button=$('[data-act="fa:send"]');s.button.disabled=true;
  choose(s,0);
  try{
   const url=await crop(d,t);
   if(!live(s))return;
   const img=new Image();img.alt='本次将发送的照片范围';img.src=url;
   s.box.querySelector('.fa-preview').appendChild(img);s.image=url;
   s.button.disabled=!s.owner||!online;
   s.msg.textContent=s.button.disabled?'需先前往「我的」登录并允许联网。离线识别仍可用。':'请先检查画面。看图笔记不能确认物种。';
  }catch(e){if(live(s))s.msg.textContent='缩图生成失败。请返回重新选框。';}
 }
 function choose(s,i){
  s.task=i;
  s.box.querySelectorAll('.fa-tasks button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
 }
 function busyState(s,on){
  s.running=on;s.button.textContent=on?'停止等待':'发送这张缩图';
  s.box.querySelectorAll('.fa-tasks button').forEach(b=>b.disabled=on);
 }
 async function send(s){
  if(s.running){s.run++;busyState(s,false);s.msg.textContent='已停止等待，已发出的请求可能计入额度。';return;}
  if(!s.image||!s.owner||!online)return;
  const stamp=++s.run,keep=()=>live(s)&&s.run===stamp;
  const answer=s.box.querySelector('.fa-answer');
  answer.textContent='';busyState(s,true);s.msg.textContent='千问正在查看缩图…';waitingTime(s.msg);
  try{
   const result=await suggest([{id:'p0',label:'照片 1',dataUrl:s.image}],tasks[s.task][1]+'不要命名鸟种。',false,s.owner,'3:4');
   if(!keep())return;
   s.msg.textContent='请核对并编辑。追加到草稿会保留原笔记，鸟种仍由你确认。';
   answer.innerHTML='<textarea rows="4" maxlength="600" aria-label="核对看图笔记"></textarea>'+btn('fa:append','追加到观察草稿','primary top','check');
   answer.querySelector('textarea').value=result.body;
   answer.scrollIntoView({block:'nearest'});
  }catch(e){if(keep())s.msg.textContent=error(e);}
  finally{if(keep())busyState(s,false);}
 }
 function act(arg){
  if(arg==='open')return open();
  const s=current;
  if(!s||!live(s)){closeSheet();return toast('账号或观察已变更，请重新选择。');}
  const [op,i]=arg.split(',');
  if(op==='task'&&!s.running&&tasks[i])return choose(s,+i);
  if(op==='send')return send(s);
  if(op==='append'&&!s.running&&s.box.querySelector('textarea')){
   const addition=s.box.querySelector('textarea').value.trim(),text=[s.source.note,addition].filter(Boolean).join('\n');
   if(!addition||text.length>600)return toast('请填写笔记，合计最多 600 个字符。');
   if(draft({note:text})){closeSheet();toast('已追加到草稿，确认记录时可修改。');}
  }
 }
 return {suggest,act,error,release(){current=null;}};
})();
