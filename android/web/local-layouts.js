'use strict';
// Mini-program layout trial. Only the visible comparison requests small rasters.
// The selection itself is a reference to an already verified, detached page.
const LocalLayouts=(()=>{
 const P=PaperKit;
 function start(holder,leaf,accept){
  let serial=0;
  const ready=n=>holder.isConnected&&!holder.hidden&&n===serial;
  function load(storyId=''){
   const n=++serial;
   const trial=P.prepareAssistLayouts(leaf,storyId);
   const stories=trial.stories;
   holder.innerHTML=(stories.length?'<label>独立正文<select id="localStory"><option value="">仅比较照片布局</option>'+
    stories.map((v,i)=>'<option value="'+i+'" '+(storyId===v.id?'selected':'')+'>'+esc(v.label)+'</option>').join('')+'</select></label>':'')+
    '<div class="local-proofs"></div><div class="local-status" role="status">在本机逐一检查构图。</div>';
   const grid=holder.querySelector('.local-proofs'),status=holder.querySelector('.local-status');
   if(stories.length)holder.querySelector('select').onchange=e=>load(e.target.value===''?'':stories[+e.target.value].id);
   const skipped=[];
   const cards=[];
   for(const v of trial.options){
    if(!v.valid||v.proposal&&!v.changed){
     skipped.push(v.label+' · '+(v.duplicate?'与「'+v.duplicate+'」相同':v.error||'与原稿相同'));
     continue;
    }
    const option=document.createElement('button');
    option.className='local-proof';option.disabled=true;
    const height=312,width=Math.round(height*leaf.width/leaf.height);
    option.innerHTML='<div>'+paperFace('',width,height)+'</div><span>'+esc(v.label)+'</span>';
    option.setAttribute('aria-pressed',String(!v.proposal));grid.appendChild(option);
    cards.push({v,option});
   }
   accept(leaf);
   function choose(v,option,doc){
    if(!ready(n))return;
    cards.forEach(k=>k.option.setAttribute('aria-pressed',String(k.option===option)));
    status.textContent=v.detail;accept(doc);
   }
   async function next(){
    for(const {v,option} of cards){
     if(!ready(n))return;
     try{
      const source=v.proposal?P.applyAssist(leaf,trial.context,v.proposal,v.proposal.changes.map((_,i)=>i)).document:leaf;
      const face=option.querySelector('div').firstChild,canvas=paperBuffer(face);
      canvas.getContext('2d').scale(canvas.width/leaf.width,canvas.height/leaf.height);
      await P.renderJournal(canvas,source);
      if(!ready(n))return;
      await showPaper(face,canvas);
      if(!ready(n))return;
      option.disabled=false;option.onclick=()=>choose(v,option,source);
     }catch(e){
      skipped.push(v.label+' · 预览未能载入');option.remove();
     }
     await new Promise(ok=>requestAnimationFrame(ok));
    }
    if(!ready(n))return;
    if(!grid.querySelector('[aria-pressed=true]:not(:first-child)'))
     status.textContent=grid.children.length>1?'轻点构图预览，照片和原文留在本机。':'暂无其他适合当前内容的构图。';
    if(skipped.length)holder.insertAdjacentHTML('beforeend','<details><summary>已略过 '+skipped.length+' 种排版</summary>'+
      skipped.map(s=>'<p>'+esc(s)+'</p>').join('')+'</details>');
   }
   next();
  }
  load();
  return ()=>{serial++;holder.textContent='';};
 }
 return {start};
})();
