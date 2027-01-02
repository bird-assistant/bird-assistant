'use strict';
// A short offline exercise, separate from the account quiz. Only stable guide
// asset IDs for missed questions are remembered, on this device.
const Rehearsal=(()=>{
 const pool=()=>birds.filter(b=>Plumage.clue(b)&&Plumage.image(b));
 const id=Plumage.key;
 const shuffled=items=>{
  const a=items.slice();
  for(let i=a.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
 };
 function choices(subject,all){
  const score=b=>[b[3]===subject[3]?4:0,b[4].habitat&&b[4].habitat===subject[4].habitat?2:0,
   b[4].lifestyle&&b[4].lifestyle===subject[4].lifestyle?1:0].reduce((a,b)=>a+b);
  const ranked=shuffled(all.filter(b=>b[0]!==subject[0])).sort((a,b)=>score(b)-score(a));
  const first=ranked[0],second=shuffled(ranked.slice(1,8))[0];
  return shuffled([subject,first,second]);
 }
 function open(){
  if(FieldPages.active()||overlay.firstChild||Walk.preview())return;
  const all=pool();if(all.length<5)return toast('图鉴图片尚未就绪');
  const f=FieldPages.push('林间五问','quiz-screen',circle('quiz:book','journal','本机错题'));
  f.game={all,missed:all.filter(b=>(data.quizMissed||[]).includes(id(b)))};
  start(f,shuffled(all).slice(0,5));
 }
 function start(f,questions,review=false){
  const g=f.game;
  if(!questions.length)return;
  Object.assign(g,{index:0,questions,answers:[],review,hint:false,done:false});
  f.el.querySelector('.field-title b').textContent=review?'错题再认':'林间五问';
  ask(f);
 }
 function dots(g){
  return '<div class="quiz-progress"><small>'+(g.index+1)+' / '+g.questions.length+'</small><div>'+
   g.questions.map((b,i)=>'<i class="'+(g.answers[i]?g.answers[i]===b?'right':'miss':i===g.index?'here':'')+'"></i>').join('')+
   '</div><small>离线练习</small></div>';
 }
 function ask(f){
  const g=f.game,b=g.questions[g.index],img=Plumage.image(b);
  g.options=choices(b,g.all);g.hint=false;
  f.body.innerHTML=dots(g)+'<div class="quiz-columns"><div><button data-act="quiz:photo" class="quiz-photo" aria-label="查看大图与来源">'+
   '<img alt="请辨认照片中的鸟" src="'+esc(img.src)+'"><i>'+icon('expand',18)+'</i></button>'+
   '<button data-act="quiz:photo" class="quiz-credit">'+esc(Plumage.credit(img))+'</button></div>'+
   '<div><div class="quiz-prompt"><b>你看到了谁？</b>'+btn('quiz:hint','给点提示','','help')+'</div>'+
   '<p role="status" class="quiz-hint" hidden></p>'+
   '<div class="quiz-options">'+g.options.map((o,i)=>'<button data-act="quiz:pick,'+i+'"><i>'+('ABC'[i])+'</i><span>'+esc(o[0])+'</span></button>').join('')+'</div>'+
   '<div class="quiz-note" aria-live="polite"></div></div></div>';
  const imgEl=f.body.querySelector('.quiz-photo img');
  imgEl.onerror=()=>{
   if(!imgEl.isConnected)return;
   const others=g.all.filter(v=>!g.questions.includes(v));
   if(!others.length||g.replacements>=3){f.body.innerHTML='<p>照片读取失败，请稍后再试。</p>';return;}
   g.replacements=(g.replacements||0)+1;g.questions[g.index]=shuffled(others)[0];ask(f);
  };
  f.body.scrollTop=0;
 }
 function remember(f){
  const g=f.game;
  const ok=patch({quizMissed:g.missed.map(id)});
  g.unsaved=!ok;
  return ok;
 }
 function pick(f,i){
  const g=f.game,b=g.questions[g.index],picked=g.options[i];
  if(!picked||g.answers.length!==g.index||g.done)return;
  const correct=picked===b;
  g.answers.push(picked);
  if(correct&&g.missed.includes(b)){g.missed=g.missed.filter(o=>o!==b);remember(f);}
  if(!correct&&!g.missed.includes(b)){g.missed=[b,...g.missed];remember(f);}
  f.body.querySelector('.quiz-progress').outerHTML=dots(g);
  f.body.querySelector('.quiz-prompt').hidden=true;
  f.body.querySelector('.quiz-hint').hidden=true;
  for(const [j,node] of Array.from(f.body.querySelectorAll('.quiz-options button')).entries()){
   node.disabled=true;
   if(g.options[j]!==b&&j!==i){node.hidden=true;continue;}
   const right=g.options[j]===b;
   node.className=right?'correct':'mistake';
   node.querySelector('i').innerHTML=icon(right?'check':'cross',17);
   node.insertAdjacentHTML('beforeend','<small>'+(right?'正确答案':'你的选择')+'</small>');
  }
  const note=f.body.querySelector('.quiz-note');
  note.innerHTML='<div><b>'+esc(correct?'认对了 · '+b[0]:'再看一眼 · '+b[0])+'</b><p>'+esc(Plumage.clue(b)[1])+'</p></div>'+
   '<div class="quiz-after">'+(!correct?btn('quiz:compare','对照看','secondary','compare'):btn('quiz:star',star(birds.indexOf(b))?'已收藏':'收藏','secondary','mark'))+
   btn('quiz:next',g.index+1<g.questions.length?'下一张':'看小结','primary','right')+'</div>'+
   (g.unsaved?'<small>错题变更只保留到关闭本页。</small>':'');
  if(!Motion.less()&&note.animate)Motion.playEffect(note,[{opacity:.3,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'});
  Outing.hit(correct);
  const last=note.querySelector('.quiz-after');
  if(last.getBoundingClientRect().bottom>f.body.getBoundingClientRect().bottom-4)last.scrollIntoView({block:'nearest'});
 }
 function compare(f){
  const g=f.game,b=g.questions[g.index],picked=g.answers[g.index];
  if(!picked||picked===b)return;
  const match=FieldPages.push('两张照片对照','quiz-compare',circle('fp:back','check','返回本题'));
  match.body.innerHTML='<div>'+[b,picked].map((o,i)=>{
   const img=Plumage.image(o);
   return '<article><small>'+(i?'你的选择':'本题照片')+'</small><h2>'+esc(o[0])+'</h2><img alt="'+esc(o[0])+'" src="'+esc(img.src)+'">'+
    '<details><summary>'+esc(Plumage.credit(img))+'</summary><p>'+esc([img.sourceUrl,img.licenseUrl].join(' · '))+'</p></details>'+
    '<p>'+esc(Plumage.clue(o)[1])+'</p></article>';
  }).join('')+'</div><p>线索只描述这张照片。同一鸟种会因季节、年龄和性别呈现不同外观。</p>';
 }
 function report(f){
  const g=f.game;
  g.done=true;
  g.wrong=g.questions.filter((b,i)=>b!==g.answers[i]);
  const score=g.questions.length-g.wrong.length;
  f.body.innerHTML='<div class="quiz-finish">'+icon('leaf',26)+'<b>'+score+' / '+g.questions.length+'</b><span>'+
   (g.wrong.length?'再看一次，留心那些细节':'这一轮全认出来了')+'</span></div>'+
   (g.wrong.length?btn('quiz:retry','只练错过的 '+g.wrong.length+' 张','primary top','refresh'):'')+
   btn('quiz:again','换一组照片',g.wrong.length?'secondary top':'primary top','cycleBird')+
   section('本轮相遇 · 点开复习')+'<div class="box">'+g.questions.map((b,i)=>row('quiz:review,'+i,b[0],g.answers[i]===b?'认对了':'刚才选了 '+g.answers[i][0],'',Plumage.image(b).src)).join('')+
   '</div><small class="quiz-privacy">'+(g.unsaved?'本次错题变动未能存下。':'仅在本机记下错题编号。点右上角可重练或清空。')+'不计入每日一题与观察。</small>';
  f.body.scrollTop=0;
  if(!Motion.less()&&f.body.animate)Motion.playEffect(f.body.querySelector('.quiz-finish'),[
   {transform:'scale(.95)',opacity:.5},{transform:'scale(1)',opacity:1}],{duration:330,easing:'ease-out'});
 }
 function act(arg){
  const [key,v]=arg.split(',');
  if(key==='open')return open();
  const f=FieldPages.current(),g=f?.game;if(!g)return;
  const b=g.questions[g.index];
  if(key==='book'){
   return sheet('本机错题',g.missed.length?'还有 '+g.missed.length+' 张待认。答对后自动移出。开始重练会结束当前轮次。':'没有待复习的照片。答错的照片编号只记在本机，答对后移出。',
    (g.missed.length?btn('quiz:missed','重练 '+Math.min(5,g.missed.length)+' 张','primary')+btn('quiz:clear','清空错题','secondary top'):'')+
    (g.unsaved?btn('quiz:save','重新保存错题','secondary top'):''));
  }
  if(key==='save'&&overlay.firstChild){if(remember(f))closeSheet();return;}
  if(key==='clear'&&overlay.firstChild)return sheet('清空本机错题？','当前这轮仍可继续。',btn('quiz:erase','确认清空','danger'));
  if(key==='erase'&&overlay.firstChild){if(!patch({quizMissed:[]}))return;g.missed=[];g.unsaved=false;closeSheet();return;}
  if(key==='missed'&&g.missed.length){closeSheet();return start(f,shuffled(g.missed).slice(0,5),true);}
  if(g.done){
   if(key==='again')return start(f,shuffled(g.all.filter(o=>!g.questions.includes(o))).slice(0,5));
   if(key==='retry')return start(f,g.wrong.slice(),true);
   if(key==='review'&&g.questions[+v]){
    const o=g.questions[+v],img=Plumage.image(o);
    return sheet(o[0],Plumage.clue(o)[1],'<img class="lens-full" alt="" src="'+esc(img.src)+'"><p class="lens-attribution">'+esc([Plumage.credit(img),img.licenseUrl,img.sourceUrl].join(' · '))+'</p>');
   }
   return;
  }
  if(key==='hint'&&!g.answers[g.index]){
   const hint=f.body.querySelector('.quiz-hint');hint.hidden=false;hint.textContent=Plumage.clue(b)[0];
   f.body.querySelector('[data-act="quiz:hint"]').disabled=true;g.hint=true;
  }
  if(key==='photo')return Plumage.source(Plumage.image(b),'查看原图');
  if(key==='pick')return pick(f,+v);
  if(!g.answers[g.index])return;
  if(key==='compare')return compare(f);
  if(key==='star'){
   const ref=BirdIndex.all()[birds.indexOf(b)];
   if(ref&&BirdIndex.toggle(ref)){
    f.body.querySelector('[data-act="quiz:star"] span').textContent=BirdIndex.saved(ref)?'已收藏':'收藏';
    Outing.hit();
   }
  }
  if(key==='next'){
   if(g.index+1<g.questions.length){g.index++;ask(f);}
   else report(f);
  }
 }
 return {act,pool,choices};
})();
