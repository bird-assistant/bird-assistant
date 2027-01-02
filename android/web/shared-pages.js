'use strict';
// A shared finished page is a server reference. Never put message bodies, photos or tokens in the saved index.
const SharedPages=(()=>{
 let source=null,at=0,zoom=false;
 const owner=()=>SocialUI.memberId(),items=()=>data.sharedPages||[];
 const key=/^(post|msg|gmsg)_[0-9a-f]{32}$/;
 const pages=d=>publicPhotos(d).filter(a=>a.kind==='journal').slice(0,9);
 const btnPage=(op,label,ico)=>btn('leaf:'+op,label,'',ico);
 function link(d){
  const size=pages(d).length;
  return size?row('leaf:view','阅读分享页',size+' 页 · 静态成品','paper'):'';
 }
 let find='',scope='all',offset=0;
 function results(){
  const query=find.trim().toLowerCase();
  const rows=items().filter(s=>s.owner===owner()&&key.test(s.id)).filter(s=>{
   const post=s.id.startsWith('post_');
   return (scope==='all'||post===(scope==='posts'))&&[(post?s.title:'来自会话的手帐页'),s.date].join(' ').toLowerCase().includes(query);
  });
  offset=Math.min(offset,Math.floor(Math.max(0,rows.length-1)/20)*20);
  return '<div class="reed-chips">'+[['all','全部'],['posts','讨论'],['chat','会话']].map(([k,t])=>btn('leaf:scope,'+k,t,k===scope?'current':'')).join('')+'</div>'+
   (rows.length?rows.slice(offset,offset+20).map(s=>'<div class="leaf-line">'+row('leaf:ref,'+s.id,s.id.startsWith('post_')?s.title:'来自会话的手帐页',s.date,'paper')+
    circle('leaf:remove,'+s.id,'bin','移出收录')+'</div>').join('')+
    '<div class="read-tools">'+(offset?btnPage('older','上一页','back'):'')+'<small>'+(offset+1)+'–'+Math.min(offset+20,rows.length)+' / '+rows.length+'</small>'+
    (offset+20<rows.length?btnPage('newer','下一页','right'):'')+'</div>':
    empty('paper',query||scope!=='all'?'没有符合条件的分享页':'还没有收录的分享页','可在手帐图帖或消息里收录成品页。'));
 }
 function list(){
  if(!owner())return empty('lock','分享页收录','请连接鸟友号。');
  return '<input id="shared-find" type="search" maxlength="80" placeholder="搜索讨论标题或收录日期" aria-label="搜索分享页" value="'+esc(find)+'"><div id="shared-matches">'+results()+'</div>';
 }
 document.addEventListener('input',e=>{
  if(e.target.id!=='shared-find'||!$('#shared-matches'))return;
  find=e.target.value;offset=0;$('#shared-matches').innerHTML=results();
 });
 function show(s){
  if(!s.pics.length)return toast('没有可阅读的手帐页');
  source=s;at=0;zoom=false;go('sharedRead');
 }
 function message(m){
  if(!/^(msg|gmsg)_[0-9a-f]{32}$/.test(m.id))return;
  show({id:m.id,title:'会话手帐页',pics:['api/v1/community/chat-media/'+m.id],private:true});
 }
 function fromPost(d){show({id:d.id,title:d.title||'成品页',pics:pages(d).map(a=>preview(a.image))});}
 function reader(){
  const s=source,marked=items().some(a=>a.id===s.id&&a.owner===owner());
  return bar('分享页',circle('leaf:collect','mark',marked?'移出收录':'收录手帐页',marked))+
   '<h1 class="received-title">'+esc(s.title)+'</h1><small class="received-by">静态成品 · 不含整本原稿</small>'+
   '<div class="leaf-preview'+(zoom?' big':'')+'"><img alt="手帐成品页" src="'+esc(s.pics[at])+'"></div><div id="leaf-status" role="status"></div>'+
   '<div class="page-turn">'+(at?circle('leaf:prev','back','上一页'):'')+'<button data-act="leaf:zoom" aria-label="第 '+(at+1)+' 页，共 '+s.pics.length+' 页，'+(zoom?'还原':'放大')+'" aria-pressed="'+zoom+'">'+icon('expand',18)+'<span>'+(at+1)+' / '+s.pics.length+'</span></button>'+
   (at+1<s.pics.length?circle('leaf:next','right','下一页'):'')+'</div>'+
   '<div class="read-tools">'+btnPage('collect',marked?'移出收录':'收录手帐页','mark')+(!s.private?btnPage('post','查看原帖','chat'):'')+'</div>';
 }
 function mount(){
  const img=$('.leaf-preview img');if(!img)return;
  const box=img.parentNode;
  let start=null;
  function down(e){
   // A multi-touch gesture or a system edge gesture belongs to the device.
   const p=e.touches[0];
   start=!zoom&&e.touches.length===1&&p.clientX>22&&p.clientX<innerWidth-22?p:null;
  }
  box.addEventListener('touchstart',down,{passive:true});
  box.addEventListener('touchcancel',()=>{start=null;});
  box.addEventListener('touchmove',e=>{
   if(start&&(e.touches.length!==1||Math.abs(start.clientY-e.touches[0].clientY)>32))start=null;
  },{passive:true});
  box.addEventListener('touchend',e=>{
   const p=start,q=e.changedTouches[0];start=null;
   if(!p||!q||zoom||!box.isConnected)return;
   const dx=q.clientX-p.clientX,dy=q.clientY-p.clientY;
   if(Math.abs(dx)<Math.max(44,box.clientWidth*.13)||Math.abs(dx)<2*Math.abs(dy))return;
   if(dx<0&&at+1<source.pics.length)act('next');
   else if(dx>0&&at>0)act('prev');
  },{passive:true});
  const fail=()=>{if(img.isConnected){img.hidden=true;$('#leaf-status').textContent='图片已不可用，请确认阅读权限或重新连接。';}};
  img.onerror=fail;if(img.complete&&!img.naturalWidth)fail();
 }
 function remove(id){
  if(patch({sharedPages:items().filter(a=>a.id!==id||a.owner!==owner())})){render();toast('已移出本机收录');}
 }
 function act(arg){
  const [op,id]=arg.split(',');
  switch(op){
   case 'scope':case 'older':case 'newer':{
    const area=$('#shared-matches');if(!area)return;
    if(op==='scope'){scope=id;offset=0;}
    else offset=Math.max(0,offset+(op==='older'?-20:20));
    area.innerHTML=results();
    if(op!=='scope')$('#shared-find').scrollIntoView({block:'center'});
    return;
   }
   case 'view':return fromPost(network[netPage]);
   case 'ref':
    if(!owner()||!key.test(id))return;
    if(!id.startsWith('post_'))return message({id});
    return SocialUI.once('leaf',async()=>{const p=await SocialUI.call('sharedPost',{id});if(page==='received'&&p.id===id&&p.status==='approved'&&p.visibility==='public')fromPost(p);});
   case 'post':
    if(historyStack.length&&historyStack[historyStack.length-1][0]==='post')return back();
    fetchPublic(source.id);return go('post');
   case 'collect':{
    if(!owner())return SocialUI.act('account');
    const s=source;
    if(items().some(a=>a.id===s.id&&a.owner===owner()))return remove(s.id);
    if(items().filter(a=>a.owner===owner()).length>=300)return toast('本机已收录 300 份，请先整理');
    return SocialUI.once('collectLeaf',async()=>{
     if(!s.private)await SocialUI.call('bookmark',{id:s.id,on:true});
     if(!owner()||source!==s)return;
     if(patch({sharedPages:[{owner:owner(),id:s.id,title:s.private?'':s.title.slice(0,100),date:dateNow()},...items()]})){render();toast('已收录到在线分享页');}
    });
   }
   case 'remove':return remove(id);
   case 'zoom':{
    const box=$('.leaf-preview'),toggle=$('[data-act="leaf:zoom"]');
    zoom=!zoom;box.classList.toggle('big',zoom);
    box.scrollLeft=zoom?(box.scrollWidth-box.clientWidth)/2:0;
    box.scrollTop=0;
    toggle.setAttribute('aria-pressed',String(zoom));
    toggle.setAttribute('aria-label','第 '+(at+1)+' 页，共 '+source.pics.length+' 页，'+(zoom?'还原':'放大'));
    return;
   }
   case 'next':case 'prev':{
    const previous=at;
    zoom=false;at=Math.max(0,Math.min(source.pics.length-1,at+(op==='next'?1:-1)));
    return glidePaper('.leaf-preview img',at-previous);
   }
  }
 }
 return {reader,act,message,link,list,mount,reset:()=>{source=null;find='';scope='all';offset=0;}};
})();
