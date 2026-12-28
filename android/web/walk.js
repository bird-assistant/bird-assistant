'use strict';
// Optional in-app walkthroughs. Move the focus ring, never dispatch a target's action.
const Walk=(()=>{
 const sections=[
  ['首页与地图','pin',[
   ['home','.lake-map','从鸟讯地图开始','进入地图后可以查看本机观察，也可以选择载入腾讯地图和公开鸟讯。'],
   ['map','.atlas-query','先找鸟种或地点','输入鸟名查看相关观察。选地点只会移动参考中心，和你的实际观察位置分开。'],
   ['map','.atlas-filters','缩小查找范围','先选日期和鸟讯来源。地图上的数字是记录数，轻点聚合标记可以继续展开。'],
   ['map','.atlas-tools','定位与找鸟','箭头可定位一次。用「找鸟」选目标鸟种、查附近线索，再到出行顾问里规划行程。']]],
  ['手帐与收录','journal',[
   ['journal','.kit-new','新建自己的手帐','挑选照片与纸张，也能从空白页开始。先预览排版，再决定采用哪些改动。'],
   ['journal','#pager','翻看与整理','左右滑动封面切换。长按自己的手帐，上滑分享，下滑移入回收站。松手前移回原位可取消。'],
   ['journal','[data-act="bk:shelf"]','阅读收到的整本','收到的手帐和自己的原稿分开保存。在这里可以继续阅读、加书签，或查看在线授权。']]],
  ['讨论与消息','chat',[
   ['chat','[data-track="forum"]','浏览与发帖','联网后可以切换最新讨论、自己的发布和收藏。登录后再发帖，提交前可检查照片、署名和可见范围。'],
   ['chat','[data-act="so:inbox"]','私信和群聊','消息页可以找到会话和通讯录。听写会先给你一段可编辑的文字，点发送后对方才能收到。'],
   ['chat','[data-act="so:account"]','我的鸟友号','登录后可以管理公开头像和个人资料。匿名发帖时，帖子上不会出现你的公开头像。']]],
  ['我的与本机数据','user',[
   ['user','.metrics','查看自己的观察足迹','这里按本机记录统计。点数字可以回看观察、已见鸟种或收藏。'],
   ['user','[data-act="lib:notes"]','用随手记留住线索','可以先记文字，之后再补照片、录音和地点。选中一段笔记再提问，可以限定发送范围。'],
   ['user','[data-act="lib:storage"]','换设备前先备份','可导出本机备份、检查素材或找回手帐。卸载会清除本机数据，请先确认重要文件已另存。']]]
 ];
 let tour;
 const entry=()=>'<section class="walk-start"><h2>跟着看一遍</h2><div>'+sections.map(([name,k],i)=>btn('tour:'+i,name,'',k)).join('')+'</div></section>';
 function layout(){
  if(!tour)return;
  const {host,card,spot,steps,index}=tour;
  const selector=steps[index][1]==='#pager'&&innerHeight>=540?'#carousel':steps[index][1];
  const el=[...root.querySelectorAll(selector)].find(e=>e.offsetWidth&&e.offsetHeight);
  const W=innerWidth,H=innerHeight;
  const width=Math.min(344,W-28);
  card.style.width=width+'px';card.style.maxHeight=(H-24)+'px';
  if(!el){
   spot.hidden=true;host.classList.add('walk-missing');
   card.style.top=Math.max(12,(H-card.offsetHeight)/2)+'px';card.style.left=(W-width)/2+'px';return;
  }
  let r=el.getBoundingClientRect();
  const bottom=H-(nav.hidden?0:nav.getBoundingClientRect().height);
  if(page!=='map'&&(r.bottom>bottom-8||r.top<10)){
   window.scrollBy(0,r.top+r.height/2-bottom/2);
   r=el.getBoundingClientRect();
  }
  const left=Math.max(5,r.left-5),right=Math.min(W-5,r.right+5);
  const top=Math.max(5,r.top-5),base=Math.min(H-5,r.bottom+5);
  spot.hidden=false;host.classList.remove('walk-missing');
  Object.assign(spot.style,{left:left+'px',top:top+'px',width:Math.max(1,right-left)+'px',height:Math.max(1,base-top)+'px'});
  const beside=Math.max(left,W-right)>width+30&&H<515;
  const below=H-base>=top;
  const space=beside?H-24:Math.max(H-base,top)-26;
  card.style.maxHeight=Math.max(100,space)+'px';
  const x=beside?(left>W-right?14:W-width-14):Math.max(14,Math.min(W-width-14,(left+right-width)/2));
  const y=beside?(H-card.offsetHeight)/2:below?base+12:top-card.offsetHeight-12;
  Object.assign(card.style,{top:Math.min(H-card.offsetHeight-10,Math.max(10,y))+'px',left:x+'px'});
 }
 function step(index){
  if(index<0||index>=tour.steps.length)return end();
  const [to,,title,desc]=tour.steps[index];
  tour.index=index;
  if(page!==to){page=to;render();}
  const {card,steps}=tour;
  card.querySelector('small').textContent=tour.name+'　'+(index+1)+' / '+steps.length;
  card.querySelector('h2').textContent=title;card.querySelector('p').textContent=desc;
  card.querySelector('.walk-prev').hidden=index===0;
  card.querySelector('.walk-next').textContent=index+1===steps.length?'完成':'下一步';
  card.scrollTop=0;layout();card.focus({preventScroll:true});
  clearTimeout(tour.timer);tour.timer=setTimeout(layout,380);
  requestAnimationFrame(layout);
 }
 function key(e){
  if(!tour)return;
  if(e.key==='Tab'){
   const controls=[...tour.card.querySelectorAll('button:not([hidden])')];
   const i=controls.indexOf(document.activeElement);
   controls[i<0?(e.shiftKey?controls.length-1:0):(i+(e.shiftKey?-1:1)+controls.length)%controls.length].focus();
  }else if(e.key==='Escape')end();
  else if(e.key==='ArrowRight')step(tour.index+1);
  else if(e.key==='ArrowLeft')step(tour.index-1);
  else return;
  e.preventDefault();e.stopPropagation();
 }
 function start(i){
  if(tour||page!=='help'||!sections[i])return;
  const [name,,steps]=sections[i];
  const host=document.createElement('div');
  host.className='walk-shade';
  host.innerHTML='<div class="walk-spot" aria-hidden="true"></div><section tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="walk-title" aria-describedby="walk-desc">'+
    '<small></small><h2 id="walk-title"></h2><p id="walk-desc"></p><div><button class="walk-exit">退出</button><button class="walk-prev">上一步</button><button class="walk-next">下一步</button></div></section>';
  document.body.appendChild(host);
  const card=host.querySelector('section');
  host.addEventListener('touchmove',e=>{if(!card.contains(e.target))e.preventDefault()},{passive:false});
  tour={host,card,spot:host.firstChild,steps,name,i,scroll:scrollY};
  card.querySelector('.walk-prev').onclick=()=>step(tour.index-1);
  card.querySelector('.walk-next').onclick=()=>step(tour.index+1);
  card.querySelector('.walk-exit').onclick=end;
  for(const el of [root,nav]){el.setAttribute('inert','');el.setAttribute('aria-hidden','true');}
  addEventListener('resize',layout);addEventListener('keydown',key,true);
  step(0);
 }
 function end(){
  if(!tour)return false;
  const old=tour;tour=null;clearTimeout(old.timer);
  removeEventListener('resize',layout);removeEventListener('keydown',key,true);
  old.host.remove();
  for(const el of [root,nav]){el.removeAttribute('inert');el.removeAttribute('aria-hidden');}
  page='help';render(old.scroll,true);
  const btn=root.querySelector('[data-act="tour:'+old.i+'"]');
  if(btn)btn.focus({preventScroll:true});
  return true;
 }
 return {start,entry,end,preview:()=>!!tour&&page==='chat'};
})();
