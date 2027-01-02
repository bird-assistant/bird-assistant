'use strict';
// Journal and field writing share the authenticated writing gateway. It cannot confirm a species.
const FieldAI=(()=>{
 // Configuration is advisory. Never infer which model produced a particular answer.
 function models(){
  return '<div class="fa-config"><button data-act="fa:models">查看服务端模型配置 '+icon('right',16)+'</button><small role="status"></small></div>';
 }
 async function inspect(){
  const owner=SocialUI.memberId(),box=$('.sheet .fa-config');
  if(!box)return;
  const b=box.querySelector('button'),out=box.querySelector('small');
  if(!owner||!online){out.textContent='请先登录鸟友号并允许联网。';return;}
  if(b.dataset.checking)return;
  b.dataset.checking='1';out.textContent='正在读取配置，不发送照片和草稿…';
  try{
   const c=await SocialUI.call('writingCaps',{owner});
   if(!box.isConnected||!online||owner!==SocialUI.memberId())return;
   if(!c||c.version!==1||typeof c.configured!=='boolean')throw 404;
   const name=v=>typeof v==='string'&&/^[A-Za-z0-9._-]{1,80}$/.test(v)?v:'未提供';
   out.textContent=c.configured?'文字 · '+name(c.textModel)+'　图文 · '+name(c.imageModel)+'。仅反映当前配置，实际调用取决于服务和额度。':'服务端尚未配置在线写作。';
  }catch(e){if(box.isConnected)out.textContent='未能读取服务配置。可以先在本机编辑。';}
  finally{delete b.dataset.checking;if(box.isConnected&&(!online||owner!==SocialUI.memberId()))out.textContent='账号或网络已变化，请重新检查。';}
 }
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
  if(Array.from(payload.prompt).length>2000)throw 413;
  const raw=await SocialUI.call('journalAI',{...payload,owner});
  if(!online||owner!==SocialUI.memberId())throw 403;
  if(!raw||JSON.stringify(raw.imageReceipt)!==JSON.stringify(images.map(m=>m.id)))throw 409;
  return PaperKit.parseJournalSuggestion(raw,payload);
 }
 const live=s=>current===s&&s.box.isConnected&&page==='identify'&&s.source===data.draft&&s.owner===SocialUI.memberId();
 async function crop(d,t){
  const shown=$('.rec-stage img');
  const img=shown&&shown.naturalWidth&&shown.getAttribute('src')===d.photo?shown:new Image();
  if(img!==shown)await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=d.photo;});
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
 async function prepare(s,first,other){
  const marker=++s.preview,valid=()=>live(s)&&marker===s.preview;
  s.button.disabled=true;s.images=null;
  const container=s.box.querySelector('.fa-preview');
  container.textContent='';container.classList.toggle('paired',!!other);
  s.box.querySelector('.fa-answer').textContent='';
  s.msg.textContent='正在本机准备预览…';
  s.box.querySelector('.fa-count').textContent=other?'以下两张选框缩图':'当前缩图';
  s.button.textContent=other?'发送两张选框缩图':'发送这张缩图';
  s.box.querySelector('.fa-tasks').hidden=!!other;
  s.box.querySelector('.fa-question').hidden=!!other;
  try{
   const rows=[];
   for(const [index,t] of (other?[first,other]:[first]).entries()){
    const url=await crop(s.source,t);
    if(!valid())return;
    rows.push({id:'p'+index,label:'照片 '+(index+1),dataUrl:url});
    const img=new Image();img.alt='发送范围 '+(index+1);img.src=url;
    const pane=document.createElement('div');
    pane.appendChild(img);
    if(other){
     const b=document.createElement('b');b.textContent='目标 '+(s.source.targets.indexOf(t)+1);
     pane.appendChild(b);
    }
    container.appendChild(pane);
   }
   s.images=rows;s.button.disabled=!s.owner||!online;
   s.msg.textContent=s.button.disabled?'需先前往「我的」登录并允许联网。离线识别仍可用。':'请先检查画面。看图笔记不能确认物种。';
  }catch(e){if(valid())s.msg.textContent='缩图生成失败。请返回重新选框。';}
 }
 async function open(){
  const d=data.draft;
  if(!d||!d.photo||page!=='identify')return;
  const ts=d.targets||[],i=d.target||0,t=ts[i];
  sheet('千问看图笔记',t?'目标 '+(i+1)+' · 先核对下方发送范围。':'当前没有选框，下方是完整画面。可返回手动选框。',
   '<div class="fa-pane"><div class="fa-preview"></div>'+
   (ts.length>1?'<select id="fa-pair" aria-label="选择对照目标"><option value="">只看目标 '+(i+1)+'</option>'+
     ts.map((_,j)=>i===j?'':'<option value="'+j+'">与目标 '+(j+1)+' 对照 · 比较外形与姿态</option>').join('')+'</select>':'')+
   '<div class="fa-tasks">'+tasks.map(([label],j)=>btn('fa:task,'+j,label,'chip')).join('')+'</div>'+
   '<details class="fa-question"><summary>补充想看的细节</summary><input maxlength="100" aria-label="补充要求" placeholder="例如：看得清翼斑吗？"></details>'+
   '<small>在线写作服务会收到<strong class="fa-count"></strong>和所选要求。已去除照片元数据，画面仍可能透露位置。不附带原笔记或候选鸟种。</small>'+
   models()+btn('fa:send','发送这张缩图','primary top','quill')+'<p class="fa-msg" role="status"></p><div class="fa-answer"></div></div>');
  const s=current={source:d,owner:SocialUI.memberId(),box:$('.fa-pane'),task:0,run:0,preview:0};
  s.msg=$('.fa-msg');s.button=$('[data-act="fa:send"]');
  const pair=$('#fa-pair');
  if(pair)pair.onchange=()=>prepare(s,t,pair.value===''?null:ts[Number(pair.value)]);
  choose(s,0);await prepare(s,t,null);
 }
 function choose(s,i){
  s.task=i;
  s.box.querySelectorAll('.fa-tasks button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
 }
 function busyState(s,on){
  s.running=on;s.button.textContent=on?'停止等待':s.images?.length===2?'发送两张选框缩图':'发送这张缩图';
  s.box.querySelectorAll('.fa-tasks button,select,input').forEach(b=>b.disabled=on);
 }
 async function send(s){
  if(s.running){s.run++;busyState(s,false);s.msg.textContent='已停止等待，已发出的请求可能计入额度。';return;}
  if(!s.images||!s.owner||!online)return;
  const stamp=++s.run,keep=()=>live(s)&&s.run===stamp;
  const answer=s.box.querySelector('.fa-answer');
  answer.textContent='';busyState(s,true);s.msg.textContent='千问正在查看缩图…';waitingTime(s.msg);
  try{
   const pair=s.images.length===2;
   const instruction=pair?'这两张选框来自同一幅画面。按左右顺序简述可见的外形和姿态差别。看不清就说明。不要断言是同一个体。':
    tasks[s.task][1]+s.box.querySelector('.fa-question input').value.trim();
   const result=await suggest(s.images,instruction+'不要命名鸟种。',false,s.owner,'3:4');
   if(!keep()||!online)return;
   s.msg.textContent='请核对并编辑。追加到草稿会保留原笔记，鸟种仍由你确认。';
   answer.innerHTML='<textarea rows="4" maxlength="600" aria-label="核对看图笔记"></textarea>'+btn('fa:append','追加到观察草稿','primary top','check');
   const targets=pair?'目标 '+((s.source.target||0)+1)+' 与 '+(+$('#fa-pair').value+1)+' · ':'';
   answer.querySelector('textarea').value=targets+result.body;
   AiTools.button(answer,'看图笔记',()=>['',answer.querySelector('textarea').value]);
   answer.scrollIntoView({block:'nearest'});
  }catch(e){if(keep())s.msg.textContent=error(e);}
  finally{if(keep())busyState(s,false);}
 }
 function act(arg){
  if(arg==='models')return inspect();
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
 return {suggest,act,error,models,release(){current=null;}};
})();
