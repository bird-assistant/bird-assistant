'use strict';
// Movie input is a new stack of page rasters and selected clips, never the editable book.
const Film=(()=>{
 const P=PaperKit,valid=id=>/^movie_[a-f0-9]{32}$/.test(id);
 const button=(action,text,cls='secondary')=>btn('film:'+action,text,cls);
 let panel;
 const active=f=>f===panel&&f.box.isConnected&&f.owner===SocialUI.memberId()&&page==='readBook';
 const api=(f,op,data={})=>SocialUI.call(op,{...data,owner:f.owner});
 function close(){
  const f=panel;if(!f)return;
  panel=null;clearTimeout(f.timer);
  if(f.ticket)native.film('cancel',f.ticket,'');
 }
 function scenePlan(doc,minimum){
  const pages=P.journalPages(doc),music=doc.playback&&doc.playback.soundtrack;
  if(pages.length>8)throw Error('视频最多 8 页，请先分册。');
  let count=0,total=0,track,found=false;
  const scenes=pages.map((p,i)=>{
   let duration=minimum,audio=0,video=-1;
   const clips=[];
   p.elements.forEach((e,j)=>{
    if(!['audio','video'].includes(e.type))return;
    const m=e.media;
    if(!m||!/^local\/[a-f0-9-]{36}\.(aac|m4a|mp3|wav|ogg|mp4|mov)$/.test(e.src))throw Error('第 '+(i+1)+' 页请重新选择片段。');
    const bg=music&&music.pageId===p.id&&music.elementId===e.id;
    if(bg){found=true;if(!music.volume||m.muted)return;track=music;}
    else if(e.type==='audio'){if(m.muted)return;audio++;}
    else{
     if(video!==-1)throw Error('第 '+(i+1)+' 页有多个视频，请每页只留一个。');
     if(e.x<0||e.y<0||e.x+e.w>doc.width+.1||e.y+e.h>doc.height+.1)
      throw Error('请先把第 '+(i+1)+' 页的视频移入画纸内。');
     video=j;
    }
    if(!bg)duration=Math.max(duration,m.end-m.start);
    count++;clips.push(e);
   });
   total+=Math.ceil(duration*24-1e-6)/24;
   return {p,clips,video,audio};
  });
  if(music&&!found)throw Error('配乐片段已移除，请在编辑器重新选择或清除配乐。');
  if(scenes.some(s=>s.audio+(track?1:0)>3))throw Error('每页最多三路声音，包含配乐。');
  if(total>120||count>12)throw Error('视频最多 120 秒、12 段音视频，请缩短片段或分册。');
  return {scenes,track,count,total,minimum};
 }
 function even(n){
  const whole=Math.floor(n),frac=n-whole;
  return 2*(frac===.5?whole+whole%2:Math.round(n));
 }
 async function prepare(f,plan){
  const d=f.doc,paths=[],media=[],scale=Math.min(1,720/Math.max(d.width,d.height));
  const canvas=document.createElement('canvas');
  canvas.width=even(d.width*scale/2);canvas.height=even(d.height*scale/2);
  const register=path=>{
   let i=paths.indexOf(path);
   if(i<0){i=paths.push(path)-1;media.push({id:'media-'+i,extension:path.slice(path.lastIndexOf('.'))});}
   return 'bird-readonly:media-'+i;
  };
  let layer=0;
  async function raster(page,transparent=false){
   const ctx=canvas.getContext('2d');
   canvas.width=canvas.width;
   ctx.scale(canvas.width/d.width,canvas.height/d.height);
   await P.renderJournal(canvas,page,{transparent});
   if(!active(f)||!f.ticket||document.hidden)throw Error('绘制已中断，请保持页面打开。');
   if(!native.filmLayer(f.ticket,layer,canvas.toDataURL('image/png').split(',')[1]))throw Error('无法保存页面图层，请检查可用空间。');
   return register((layer++)+'.png');
  }
  const pages=[];
  for(const {p,clips,video} of plan.scenes){
   f.notice.textContent='正在绘制第 '+(pages.length+1)+' / '+plan.scenes.length+' 页';
   const leaf=P.journalPageDocument(d,p.id),under=P.copy(leaf);
   if(video>=0){under.elements=under.elements.slice(0,video);delete under.strokes;}
   under.elements=under.elements.filter(e=>e.type!=='audio');
   const base=await raster(under);
   const elements=clips.map(e=>{
    const {start,end,loop,muted,format,duration}=e.media;
    const {id,type,x,y,w,h,rotation,opacity}=e;
    return {id,type,x,y,w,h,rotation,opacity,src:register(e.src),media:{start,end,loop,muted,format,duration}};
   });
   if(video>=0){
    leaf.elements=leaf.elements.slice(video+1).filter(e=>e.type!=='audio');
    if(leaf.elements.length||(leaf.strokes||[]).length)elements.push({id:'top-'+pages.length,type:'photo',
     src:await raster(leaf,true),x:0,y:0,w:d.width,h:d.height,rotation:0});
   }
   pages.push({id:p.id,elements,backgroundImage:{src:base}});
  }
  const title=Array.from(d.title.trim()||'我的手帐').slice(0,120).join('');
  const playback={version:1,mode:'layered',soundtrack:plan.track};
  const book={version:2,title,id:d.id,width:d.width,height:d.height,ratio:d.ratio,pages,playback,
   activePageId:pages[0].id,coverPageId:pages[0].id,elements:[]};
  return {title,ref:'film-'+f.ticket,source:d.id,owner:f.owner,seconds:plan.minimum,consent:true,paths,
   manifest:{kind:'bird-assistant-readonly-journal',version:3,created:new Date().toISOString(),author:'',document:book,media}};
 }
 function error(f,e){
  if(!active(f))return;
  if(f.ticket){native.film('cancel',f.ticket,'');f.ticket=null;}
  const msg=e instanceof Error?e.message:e===429?'请先处理未完成的任务或清理旧视频。':e===403?'当前账号未授权整本手帐，请检查连接权限。':e===503?'视频制作服务暂未开放。':'暂时无法完成，请检查网络、空间或文件大小。';
  f.box.innerHTML='<p role="status">'+esc(msg)+'</p>'+button('list','查看任务')+button('setup','重新检查');
 }
 function show(f,body){
  clearTimeout(f.timer);
  f.box.innerHTML=body+'<p class="film-note" role="status"></p>';
  f.notice=f.box.querySelector('.film-note');
 }
 function progress(f,text){
  show(f,'<progress max="100"></progress>');f.notice.textContent=text;
 }
 async function setup(f){
  show(f,'');f.notice.textContent='正在检查服务…';
  try{
   const caps=await api(f,'movieCaps');
   if(!active(f))return;
   if(!caps.enabled)throw 503;
   if(caps.version!==1||caps.owner!==f.owner||caps.playbackFileVersion!==3||caps.maxSide!==720)throw 422;
   show(f,'<label>每页最短时间<select id="film-seconds"><option value="5">5 秒</option><option value="8">8 秒</option><option value="12">12 秒</option></select></label>'+
    '<div class="film-summary"></div><p>生成页面图层，上传书名与画面。含音视频时会发送所用片段的完整源文件，可能含录制位置或选段以外的内容。总素材上限 32 MB。视频仅自己可取，云端保留约 24 小时。</p>'+
    button('run','同意上传并制作','primary')+button('list','查看最近任务'));
   const input=$('#film-seconds'),run=f.box.querySelector('[data-act="film:run"]');
   input.onchange=()=>{
    try{
     const plan=scenePlan(f.doc,+input.value);
     run.disabled=false;
     f.box.querySelector('.film-summary').textContent=plan.scenes.length+' 页 · 约 '+Math.ceil(plan.total)+' 秒 · '+plan.count+' 段音视频';
    }catch(e){run.disabled=true;f.box.querySelector('.film-summary').textContent=e.message;}
   };
   input.onchange();
  }catch(e){error(f,e);}
 }
 const state=job=>({preparing:'待上传',queued:'排队中',running:'制作中',ready:'可保存',failed:'制作失败',cancelled:'已移除'}[job.state]||'暂不可用');
 async function list(f){
  show(f,'');f.notice.textContent='正在读取最近任务…';
  const result=await api(f,'movieList');
  if(!active(f))return;
  const items=result.items.filter(o=>o.state!=='cancelled'&&valid(o.id));
  show(f,items.map(o=>row('film:status,'+o.id,o.title,state(o)+' · '+String(o.created).slice(0,10),'film')).join('')+
   (items.length?'':'<p>还没有视频任务</p>')+button('setup','制作这本手帐'));
 }
 function status(f,j){
  if(!valid(j.id))throw 422;
  f.job=j;
  const running=['running','queued'].includes(j.state);
  if(running&&f.box.querySelector('.film-render')){
   f.box.querySelector('strong').textContent=state(j);
   f.box.querySelector('progress').value=Number(j.progress)||0;
  }else show(f,(j.title===f.doc.title?'':'<h3>'+esc(j.title)+'</h3>')+'<strong>'+state(j)+'</strong>'+
   (running?'<progress class="film-render" max="100" value="'+Math.min(100,Math.max(0,Number(j.progress)||0))+'"></progress>':'')+
   (j.state==='ready'?'<p>'+Math.ceil(j.duration)+' 秒 · '+j.width+' × '+j.height+' · '+(j.bytes/1048576).toFixed(1)+' MB</p>'+button('download','保存 MP4','primary'):'')+
   (j.state==='preparing'&&!j.inputBook?'<p>上次上传未完成，请移除任务，再重新制作。</p>':'')+
   (j.message?'<p>'+esc(j.message)+'</p>':'')+
   ((j.retryable||j.state==='preparing')&&j.inputBook?button('retry','继续制作','primary'):'')+
   button('list','最近任务')+(j.state==='cancelled'?'':button('remove','移除云端任务','film-danger')));
  if(running&&!document.hidden){
   f.notice.textContent='可以收起，稍后从最近任务查看。';
   f.timer=setTimeout(()=>{if(active(f))act('status,'+j.id,true);},2200);
  }
 }
 function open(doc){
  if(!online||!SocialUI.own())return toast('请先在「我的」登录后再制作视频');
  if(!native.film||!native.filmLayer)return toast('请更新安卓客户端');
  BookMix.act('clear');
  sheet('手帐影片',doc.title,'<div id="film-job"></div>');
  panel={box:$('#film-job'),doc,owner:SocialUI.memberId(),request:0};
  overlay.querySelector('[data-act="close"] span').textContent='关闭';
  setup(panel);
 }
 async function act(arg,quiet=false){
  const f=panel;if(!f||!active(f)||f.ticket)return;
  const [op,id]=arg.split(',');
  clearTimeout(f.timer);
  const request=++f.request;
  try{
   if(op==='setup')return setup(f);
   if(op==='list'){f.job=null;return await list(f);}
   if(op==='run'){
    const plan=scenePlan(f.doc,+$('#film-seconds').value);
    f.ticket=SocialUI.ref();f.mode='upload';progress(f,'正在绘制页面…');
    const input=await prepare(f,plan);
    if(active(f)){f.notice.textContent='正在上传，仅本次制作使用';native.film('upload',f.ticket,JSON.stringify(input));}
    return;
   }
   if(op==='download'){
    f.ticket=SocialUI.ref();f.mode='download';progress(f,'正在下载并校验…');
    native.film('download',f.ticket,JSON.stringify({owner:f.owner,id:f.job.id}));return;
   }
   if(op==='remove')return show(f,'<p>取消制作并移除云端输入和成片？不会更改原手帐或已下载的视频。</p>'+button('delete','确认移除','primary')+button('status,'+f.job.id,'返回'));
   if(!quiet)progress(f,'正在处理…');
   if(op==='delete'){
    await api(f,'movieRemove',{id:f.job.id});
    if(active(f))await list(f);return;
   }
   const data=op==='retry'?await api(f,'movieRetry',{id:f.job.id,input:f.job.inputBook}):await api(f,'movieStatus',{id});
   if(active(f)&&request===f.request)status(f,data);
  }catch(e){if(request===f.request)error(f,e);}
 }
 function result(type,value){
  const f=panel;if(!f||!active(f)||type!=='film'+f.ticket)return;
  if(/^\d+$/.test(value)){
   f.box.querySelector('progress').value=+value;
   f.notice.textContent=(f.mode==='download'?'正在下载':'正在上传')+' · '+value+'%';return;
  }
  f.ticket=null;
  if(value==='saved'){closeSheet();return;}
  if(value.startsWith('error'))return error(f,Number(value.slice(5)));
  try{status(f,JSON.parse(value));}catch(e){error(f,e);}
 }
 document.addEventListener('visibilitychange',()=>{
  const f=panel;
  if(!f||!active(f)||!f.job||f.ticket)return;
  if(document.hidden)clearTimeout(f.timer);
  else if(f.box.querySelector('.film-render'))act('status,'+f.job.id,true);
 });
 return {open,act,result,close};
})();
