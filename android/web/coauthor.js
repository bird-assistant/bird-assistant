'use strict';
// These tools never publish. A response belongs to one still-open editor and one
// request. Closing or stopping while photo encoding is underway also stops upload.
const Coauthor=(()=>{
 const P=PaperKit, history=new WeakMap();
 const tag=(text,value)=>'<option value="'+esc(String(value))+'">'+esc(text)+'</option>';
 const warn=lines=>lines.some(Boolean)?'<div class="quill-warning">'+lines.filter(Boolean).map(esc).join('<br>')+'</div>':'';
 const checked=(q,host)=>Array.from(host.querySelectorAll(q+':checked')).map(el=>el.value);
 const readings=(a,b)=>{
  const numbers=t=>t.match(/\d+(?:[.:/-]\d+)*|[零一二三四五六七八九十百千万两]+(?:只|分钟|秒|天|米|公里)/g)||[];
  const present=numbers(b),missing=Array.from(new Set(numbers(a).filter(t=>!present.includes(t))));
  return P.assistTextChecks(a,b).concat(missing.length?['建议省略或改写了数量，请核对 '+missing.slice(0,6).join('、')]:[]);
 };
 function explain(e){
  if(e&&e.message)return e.message;
  return ({0:'连接超时。原稿还在，请稍后重试。',403:'当前账号没有写作权限，请检查登录方式与手帐授权。',404:'这台服务器还不支持此功能。',409:'建议与这次请求不匹配，未采用。',413:'所选内容过多，请减少文字或照片。',422:'请检查所选内容或缩小范围。',429:'写作服务繁忙或已达到今日限额。',502:'回复未通过检查，原稿已保留。',503:'千问写作服务尚未开启。',504:'千问响应超时。原稿已保留。'})[e]||SocialUI.errorText(e);
 }
 function editor(field,title,css,html,guard){
  const s=Writing.pane(field,title,html),box=s.box.querySelector('.writing');
  box.classList.add('quill',css);
  const ribbon=document.createElement('div');
  ribbon.className='quill-actions';box.appendChild(ribbon);
  const q=sel=>box.querySelector(sel);
  let serial=0;
  function valid(){return Writing.valid(s)&&guard();}
  function status(msg){
   s.status.textContent=msg;
   if(msg&&msg.includes('正在'))waitingTime(s.status);
  }
  function actions(...pairs){
   ribbon.innerHTML='';
   for(const [label,fn,primary] of pairs){
    const b=document.createElement('button');
    b.className=primary?'primary':'secondary';b.textContent=label;b.onclick=fn;
    ribbon.appendChild(b);
   }
  }
  const top=()=>{s.content.scrollTop=0;};
  async function run(job,restore){
   if(!valid())return status('原稿或登录状态已变化，请重新打开。');
   const n=++serial;
   const live=()=>valid()&&serial===n;
   const controls=Array.from(s.content.querySelectorAll('input:enabled,textarea:enabled,button:enabled,select:enabled'));
   const unlock=()=>{for(const el of controls)el.disabled=false;box.removeAttribute('aria-busy');};
   controls.forEach(el=>el.disabled=true);
   status('正在连接写作服务…');
   box.setAttribute('aria-busy','true');
   actions(['停止等待',()=>{++serial;unlock();restore();status('已停止等待。已发送的请求可能仍计入额度。');}]);
   try{
    const owner=s.owner,caps=await SocialUI.call('writingCaps',{owner});
    if(!live())return;
    if(!caps||caps.version!==1||!caps.configured)throw 503;
    const accept=await job(live,caps,owner);
    if(live()&&accept){unlock();status('');accept();}
   }catch(e){
    if(live()){unlock();restore();status(explain(e));}
   }finally{
    if(serial===n&&s.box.isConnected&&!valid()){unlock();actions(['关闭',Writing.close]);status('原稿或账号已变化。未写入任何建议。');}
   }
  }
  return {s,box,body:s.content,q,ribbon,valid,status,actions,top,run};
 }
 function forum(draft,active){
  const title=$('#discussionTitle'),body=$('#discussionText');
  if(!body||body.disabled||!title||!active())return;
  const original=[title.value,body.value],items=draft.images||[],keys=items.map(m=>m.key);
  const pics=items.filter(m=>m.kind==='photo');
  const books=data.books||[],refs=[],saved=history.get(draft)||[];
  const same=()=>active()&&title.isConnected&&title.value===original[0]&&body.value===original[1]&&
   keys.length===(draft.images||[]).length&&keys.every((k,i)=>draft.images[i].key===k);
  const d=editor(body,'帖子帮写','post-help','',same),{q,actions,status}=d;
  let purpose=original.some(x=>x.trim())?0:1;
  const choices=['润色','分享','求助'];
  const pick=new Set();
  function setup(){
   d.body.innerHTML='<div class="quill-mode" role="group" aria-label="写作方式">'+choices.map((label,i)=>'<button data-mode="'+i+'">'+label+'</button>').join('')+'</div>'+
    '<p id="modeHint"></p><label>发送的标题<input id="writeTitle" maxlength="100" placeholder="可留空"></label>'+
    '<label>正文摘录<textarea id="writeSource" rows="2" maxlength="2000" placeholder="填写观察细节，也可以只参考照片"></textarea></label>'+
    '<label>补充要求<textarea id="writeMore" rows="2" maxlength="400" placeholder="例如，保留疑问，写得口语一点"></textarea></label>'+
    '<details class="post-privacy"><summary>检查要发送的文字</summary><p id="quill-safety" role="status"></p>'+
    '<button type="button" class="secondary" id="quill-hide">隐藏疑似联系方式和坐标</button></details>'+
    (pics.length?'<div class="quill-pics">'+pics.map((m,i)=>'<button aria-pressed="false" aria-label="参考照片 '+(i+1)+'" data-photo="'+i+'"><img alt="" src="staged/'+esc(m.key)+'.jpg"><i></i></button>').join('')+'</div>':'')+
    (books.length?'<details class="quill-book"><summary>参考手帐页</summary><select id="writeBook" aria-label="选择手帐">'+books.map((b,i)=>tag(b.title||'手帐 '+(i+1),i)).join('')+'</select><div id="writePages"></div></details>':'')+
    '<p class="quill-scope" id="postScope"></p>'+
    (saved.length?'<details><summary>本次草稿的建议 · '+saved.length+'</summary><div id="postHistory"></div></details>':'');
   q('#writeTitle').value=original[0];q('#writeSource').value=original[1];
   const fields=['#writeTitle','#writeSource','#writeMore'].map(q);
   const sensitive=/(?:\b1[3-9]\d{9}\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:-?\d{1,3}\.\d{4,})|https?:\/\/[^\s，。！？]+)/gi;
   function inspect(){
    const matches=fields.reduce((n,x)=>n+(x.value.match(sensitive)||[]).length,0);
    q('#quill-safety').textContent=(matches?'发现 '+matches+' 处可能的联系方式、链接或精确数字。':'没有匹配到常见的联系方式或坐标。')+
     '仅检查上方文字。照片、手帐页和地点名称请自行核对。原帖不会改变。';
    q('#quill-hide').disabled=!matches;
   }
   fields.forEach(x=>x.addEventListener('input',inspect));inspect();
   q('#quill-hide').onclick=()=>{
    for(const x of fields)x.value=x.value.replace(sensitive,'…');
    inspect();status('仅修改了本次发送的文字，请核对后再生成。');
   };
   function mode(i){
    purpose=i;
    d.body.querySelectorAll('[data-mode]').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    q('#modeHint').textContent=['保留原意与不确定性，整理已有文字。','结合所选内容，写一段给鸟友的分享。','整理辨认线索，保留待确认的鸟种与问题。'][i];
   }
   d.body.querySelectorAll('[data-mode]').forEach((b,i)=>b.onclick=()=>mode(i));mode(purpose);
   function scope(){
    q('#postScope').textContent='发送上方文字'+(pick.size?'和 '+pick.size+' 张所选缩图':'')+'。照片和手帐页共限 4 张，音视频不会发送。';
   }
   function toggle(key,b){
    status('');
    if(pick.has(key))pick.delete(key);
    else if(pick.size<4)pick.add(key);
    else return status('最多选择四张。');
    b.setAttribute('aria-pressed',pick.has(key));scope();
   }
   d.body.querySelectorAll('[data-photo]').forEach((b,i)=>b.onclick=()=>toggle(pics[i],b));
   if(books.length){
    const select=q('#writeBook');
    let job=0;
    function pages(){
     const book=books[+select.value],list=q('#writePages'),ticket=++job;
     for(const ref of refs)pick.delete(ref);
     refs.length=0;list.innerHTML='';scope();
     const pages=P.journalPages(book);
     let i=0;
     const preview=document.createElement('div');preview.className='quill-page';
     list.appendChild(preview);
     async function show(index){
      const id=pages[index].id;
      const ref=refs[index]||(refs[index]={book,id,index});
      i=index;
      preview.innerHTML='<button aria-label="上一页">‹</button><button aria-pressed="'+pick.has(ref)+'" aria-label="参考第 '+(i+1)+' 页" disabled>正在载入</button><button aria-label="下一页">›</button>';
      const [prev,choose,next]=preview.querySelectorAll('button');
      prev.disabled=i===0;next.disabled=i===pages.length-1;
      prev.onclick=()=>show(i-1);next.onclick=()=>show(i+1);
      try{
       const leaf=P.journalPageDocument(book,id),canvas=document.createElement('canvas');
       canvas.width=leaf.width;canvas.height=leaf.height;
       await P.renderJournal(canvas,leaf);
       if(!d.valid()||ticket!==job||!choose.isConnected)return;
       const src=canvas.toDataURL('image/jpeg',.85);
       choose.innerHTML='<img alt="" src="'+src+'"><span>第 '+(index+1)+' / '+pages.length+' 页</span>';
       choose.disabled=d.box.hasAttribute('aria-busy');
       choose.onclick=()=>{toggle(ref,choose);ref.src=pick.has(ref)?src:null;};
      }catch(e){if(choose.isConnected)choose.textContent='此页无法预览';}
     }
     show(0);
    }
    select.onchange=pages;
    q('.quill-book').ontoggle=()=>{if(q('.quill-book').open&&!q('#writePages').firstChild)pages();};
   }
   saved.forEach(r=>{
    const b=document.createElement('button');b.className='secondary top';b.textContent=r.title||r.body.slice(0,24);
    b.onclick=()=>review(r);q('#postHistory').appendChild(b);
   });
   scope();footer();
  }
  function footer(){actions(['生成草稿',generate,true]);}
  function generate(){
   // Prepare an anonymous input contract before any network call. No local
   // storage keys, EXIF fields, journal titles or original file URLs are sent.
   const selected=Array.from(pick);
   let brief;
   try{
    const source=P.postWritingBrief({purpose,title:q('#writeTitle').value,body:q('#writeSource').value,
     instructions:q('#writeMore').value,pictures:selected.map((v,i)=>({id:'p'+i,path:'photo-'+i,label:v.book?'手帐中的观察照片和文字':'所选图片，可能是纪念卡片'}))});
    const {title,body,instructions,evidenceMode,rules}=source;
    const prompt=JSON.stringify({title,body,instructions,evidenceMode,rules:selected.length?
     [...rules,'请勿把卡片插画、印章或文字当作鸟种鉴定或拍摄证据。']:rules});
    if(Array.from(prompt).length>2000)throw Error('原文过长，请缩短摘录。原帖不会改变。');
    brief={version:1,requestId:'post-'+Date.now().toString(36)+'-'+(Math.random().toString(36).slice(2)+'000000').slice(0,6),
     purpose:'论坛：'+source.purpose,prompt,maxChars:600,images:[]};
   }catch(e){return status(explain(e));}
   d.run(async(live,caps,owner)=>{
    for(const item of selected){
     status('准备所选缩图 '+(brief.images.length+1)+' / '+selected.length);
     const dataUrl=await Layout.thumb(item.book?item.src:'staged/'+item.key+'.jpg');
     if(!live())return;
     brief.images.push({id:'p'+brief.images.length,label:item.book?'手帐中的观察照片和文字':'所选图片，可能是纪念卡片',dataUrl});
    }
    status('千问正在整理草稿…');
    const raw=await SocialUI.call('forumWriting',{owner,brief});
    if(!live())return;
    const result=P.parseJournalSuggestion(raw,brief);
    if(selected.length&&JSON.stringify(raw.imageReceipt)!==JSON.stringify(brief.images.map(x=>x.id)))throw Error('无法核实所选照片，未采用。');
    if(selected.length&&purpose!==0&&!q('#writeTitle').value.trim()&&!q('#writeSource').value.trim()){
     result.title=P.forumProse(result.title);result.body=P.forumProse(result.body);
    }
    return ()=>{
     const r={title:result.title,body:result.body};
     saved.unshift(r);saved.length=Math.min(saved.length,5);history.set(draft,saved);review(r);
    };
   },footer);
  }
  function review(result){
   const form=document.createDocumentFragment(),oldScroll=d.body.scrollTop;
   while(d.body.firstChild)form.appendChild(d.body.firstChild);
   d.body.innerHTML='<label>建议标题<input id="suggestTitle" maxlength="100"></label>'+
    '<label>建议正文<textarea id="suggestBody" maxlength="2000" rows="6"></textarea></label>'+
    '<div id="postChecks" role="status"></div><details><summary>对照原文</summary><p class="quill-old">'+esc(original.join('\n'))+'</p></details>'+
    '<p>AI 生成，可自行修改。使用后仍需预览和提交。</p>';
   const a=q('#suggestTitle'),b=q('#suggestBody');
   a.value=result.title;b.value=result.body;
   AiTools.button(d.body,'帖子帮写',()=>[a.value,b.value]);
   const check=()=>q('#postChecks').innerHTML=warn(readings(original.join('\n'),a.value+'\n'+b.value));
   a.oninput=b.oninput=check;check();d.top();
   actions(['修改要求',()=>{
    d.body.textContent='';d.body.appendChild(form);d.body.scrollTop=oldScroll;status('');footer();
   }],['放入草稿',()=>{
    if(!d.valid())return status('原帖已变化，请重新打开。');
    if(!b.value.trim())return status('请保留有效的讨论正文。');
    title.value=a.value;body.value=b.value;
    body.dispatchEvent(new Event('input',{bubbles:true}));
    Writing.close();toast('已放入草稿，请核对后再发布');
   },true]);
  }
  setup();
 }
 return {forum,editor,tag,warn,checked,readings,explain};
})();
