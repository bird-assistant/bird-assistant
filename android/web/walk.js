'use strict';
// Demonstrations use normal view functions, without running navigation, permissions or network hooks.
const Walk=(()=>{
 const at=key=>'[data-act="'+key+'"]';
 const chapters=[
  ['鸟讯地图','pin',[
   ['home','.lake-map','从鸟讯地图开始','地图能看本机观察。要看更多鸟讯，可另行载入腾讯地图和公开记录。'],
   ['map','.atlas-query','先找鸟种或地点','输入鸟名查记录，点「地点」换区域。移动地图中心不会改写你的观察地点。'],
   ['map','.atlas-filters','缩小范围','选日期和来源。上下滑动搜索栏可展开或收起筛选。点地图上的数字看该处观察。'],
   ['map',at('geo:locate'),'找到自己','点箭头请求一次定位。不想提供位置，也可以手动选地点。'],
   ['map',at('geo:finder'),'按目标找鸟','点叶子选目标鸟种和距离，再看附近线索。点出行顾问可以用这些线索规划行程。'],
   ['map','.dock-grip','鸟讯只看一条','拖动地图看中心附近的鸟讯。左右滑动切换一条，向上拉看本区观察。点亮处试试。'],
   ['map','.atlas-list .atlas-item','在列表和地图之间切换','点左侧看详情。点定位时列表保持顺序，手动移图后会换成新区观察。下拉收起。']]],
  ['手帐与分享','journal',[
   ['journal','.kit-new','新建一本手帐','选照片与纸张，或从空白页开始。示例只供预览，采用为底稿后才成为你的手帐。'],
   ['journal','#pager','翻看与整理','左右滑动封面换一本。长按自己的手帐，上滑分享，下滑回收。松手前移回原位可取消。'],
   ['journal',at('bk:shelf'),'阅读收到的整本','鸟友手帐与自己的原稿分开保存。从这里导入文件、打开目录、加书签，或查看在线授权。'],
   ['journal',at('sd:records'),'回到观察记录','从这里查看之前保存的记录。写手帐时，可以选用观察中的照片。']]],
  ['鸟友与消息','chat',[
   ['chat','[data-track="forum"]','讨论、发布与收藏','联网后可看最新讨论。自己的发布和收藏可分开查找，向下拉列表可刷新。'],
   ['chat',at('so:inbox'),'私信与群聊','登录后可看会话、查通讯录和管理群聊。听写结果可以修改，点发送才会发给对方。'],
   ['chat',at('so:account'),'设置公开身份','登录后可编辑鸟友号、头像与隐私选项。公开头像和这台设备的头像分开设置。'],
   ['chat','.flip-target','照片背后有什么？','点亮处把照片翻过来。右下角的放大按钮用来看原图。'],
   ['chat','.flip-target','看清参数的来源','参数可能来自照片文件或作者填写。再点一次可翻回去。手帐预览只能放大。'],
   ['chat','.feedTools','写一篇讨论','要下次继续，点「草稿 → 保存到本机」。发帖前先检查附件、预览和署名。点进帖子可看完整图片和回复。']]],
  ['观察与随手记','calendar',[
   ['user','.rail-pass','自己的观察足迹','点车票乘上清溪号，按月回顾旅程。三个数字分别打开观察、已见鸟种和收藏。这里统计的是本机记录。'],
   ['user',at('lib:notes'),'先记下线索','先写文字，稍后再补照片、录音和地点。选中笔记再提问，可以控制发给 AI 的内容。'],
   ['user',at('lib:calendar'),'按日回看','从观察日历挑一天，看看当天记下了什么，把零散的相遇串起来。'],
   ['user',at('asset:open'),'复用照片和声音','从素材库查看已有照片、视频和录音。删除文件前先检查哪些手帐还在使用它。'],
   ['user',at('so:quiz'),'练习辨认鸟种','这里可以本机练习。登录鸟友号后还可以在「观鸟足迹」里签到、看成就。']]],
  ['拍照与识别','focus',[
   ['focus',at('photo:mandarin-water'),'不用相机也能试','点一张样片试离线识别。结果只是候选，核对后再保存观察。'],
   ['focus',at('photo:live'),'实时发现鸟儿','点「实时识别」跟踪 60 秒。点倍率展开刻度，左右滑动变焦。轻触快门拍照，长按录无声短片。点底部「识别」回到这里。'],
   ['focus','.pairs.top','拍照或导入原图','可拍照或从相册选图。画面里有多只鸟时，选中要辨认的那只再核对。'],
   ['focus',at('photo:video'),'从视频里挑一帧','找到头部和翅膀清楚的一帧再识别。鸟太小时，尽量选更近的画面。'],
   ['focus',at('photo:record'),'听声音找线索','可以现场录音，也可以导入已有录音。选用 BirdNET 在线识别时会发送音频。'],
   ['focus',at('enc:open'),'用多份证据核对','在相遇对照里选最多四张照片，还能加入鸟鸣一起复核。对照报告单独保存。'],
   ['focus',at('manual'),'没拍到也能记录','从手动记录开始，先写时间、地点和观察到的特征。保存后在手帐的观察记录里找。']]],
  ['图鉴与出行','search',[
   ['home','.change-bird','每天认识一只鸟','左右滑动换鸟，点照片看图鉴。点日期可以搜索、固定或自动轮换封面。'],
   ['home',at('guide'),'查阅鸟种图鉴','从这里打开分类名录。还可以从地图的观察列表直接进入对应鸟种。'],
   ['guide','.gl-tools label','用名字查找','支持中文名、英文名、学名和科目。进完整资料后点「对比鸟种」，可并排翻图、听本机录音。'],
   ['guide','.gl-tools>div','留好下次的入口','在鸟种资料里点书签，再从「我的书签」找到它。忘了名字时也可以看最近浏览。'],
   ['home',at('plan'),'把线索变成行程','从出行清单开始，或沿用地图里挑好的目的地。'],
   ['plan',at('geo:pickPlan'),'选好目的地','可以写地点，也可在地图选点。别忘了定好出发日期和目标鸟种。'],
   ['plan',at('desk:trip'),'带上出行建议','查看建议，逐项确认准备工作，再保存清单。实际出行时请避开繁殖地和敏感位置。']]],
  ['编辑与排版','edit',[
   ['studio','.kit-tools','先放照片和文字','在页面工具里加素材。拖动调整位置，照片可选保留全图或铺满画框。'],
   ['studio','.kit-dock .tabs','细调每个元素','选中一个元素再调整。也能添加装饰、画笔笔迹，用上方的撤销键退回上一步。'],
   ['studio','.layout-pick','先看排版，再采用','「本机对比」离线试排。「页面助手」能按选定范围修改。选 1 至 4 张照片，勾选「逐图成页」可预览整册，再决定是否采用。'],
   ['studio',at('sd:clips'),'加一段现场声音','音视频可以设置播放片段。分享整本可能带上完整的原文件，记得先检查声音和画面。'],
   ['studio',at('sd:offer.0'),'分享当前页或整本','单页适合发图片，整本可以保留更多内容。选择分享方式后，仔细核对要发出的范围。']]],
  ['外观与账号','palette',[
   ['user',at('look:open'),'换成自己的羽迹','本机头像、封面、纸纹和聊天背景都从这里调整。'],
   ['user',at('dark'),'夜间看得舒服','切换深色模式，浅色和深色可以随时换回。'],
   ['user',at('quiet'),'减少动态效果','如果翻转或滑动让你不舒服，可以在这里减少动画。导览也会遵循这个设置。'],
   ['user',at('so:account'),'管理登录与安全','登录后可管理账号。独立账号可修改密码、退出其他设备。退出账号和清除本机内容是两件事。'],
   ['user',at('privacy'),'掌握联网范围','回顾本机保存内容和允许的联网操作。示范期间不会替你开启联网、相机或定位。']]],
  ['备份与找回','storage',[
   ['user',at('vault:open'),'同步可编辑原稿','登录后可选择同步手帐原稿、收藏地点。上传前先看版本，不会自动合并不同设备的改动。'],
   ['user',at('lib:storage'),'换机前先备份','卸载或清除应用数据会删除本机内容。转到本机存储，检查需要带走的文件。'],
   ['storage',at('shelf:panel'),'导出和恢复','导出本机备份并另存。导入时先看清单，确认要补回的内容。账号和消息不在备份里。'],
   ['storage',at('orig:bin'),'找回已移除的手帐','移入回收站后，可以在这里恢复原稿。永久删除前，确认已经另存重要内容。'],
   ['storage',at('shelf:scan'),'找不到原照片？','用本机素材检查查找丢失的观察照片，或找回拍摄草稿。'],
   ['storage',at('enc:repair'),'检查相遇报告','在相遇目录检查中找回独立报告。清理未引用的原件前，请先保留一份备份。'],
   ['storage',at('shelf:forum'),'检查讨论附件','发帖、回复或消息的附件有问题时，从这里排查。'],
   ['user',at('lib:help'),'需要时再回来','从「我的 → 操作指南」重看任一章，或接着上次的进度继续。']]]
 ];
 const quick=[
  ['home','.change-bird','每天认识一只鸟','点亮处或「下一步」继续。滑动换一只，点照片看图鉴。下方地图可以查附近鸟讯。'],
  chapters[4][2][0],chapters[1][2][1],chapters[2][2][0],chapters[8][2][7]
 ];
 const order=[5,0,4,3,1,6,2,7,8];
 const programs={quick:['初识羽迹','focus',quick],all:['完整导览','list',order.reduce((v,i)=>v.concat(chapters[i][2]),[])]};
 chapters.forEach((c,i)=>programs[i]=c);
 let tour,state;
 function progress(){
  if(state)return state;
  state={version:1,steps:{},hidden:false};
  try{
   const saved=JSON.parse(native.walkState());
   if(saved.version===1&&saved.steps){
    state.hidden=saved.hidden===true;
    Object.keys(programs).forEach(k=>{
     const v=saved.steps[k];
     if(Number.isInteger(v)&&v>=0&&v<=programs[k][2].length)state.steps[k]=v;
    });
   }
  }catch(e){/* optional on older builds */}
  return state;
 }
 function save(){
  if(native.saveWalk)native.saveWalk(JSON.stringify(state));
 }
 const position=k=>progress().steps[k]||0;
 const done=k=>position(k)===programs[k][2].length;
 function invite(){
  if(tour||!native.walkState||progress().hidden||done('quick'))return '';
  return '<div class="walk-invite">'+btn('tour:quick',position('quick')?'继续初识羽迹 · 第 '+(position('quick')+1)+' 步':'初识羽迹 · 5 步快速上手','','help')+
   circle('tour:hide','cross','收起导览，可从我的操作指南重新打开')+'</div>';
 }
 function launch(k,label){
  return btn('tour:'+k,done(k)?(k==='quick'?'重看入门':'重看全程'):position(k)?(k==='quick'?'继续入门':'继续全程'):label,k==='quick'?'primary':'secondary',k==='quick'?'forward':'list');
 }
 function entry(){
  const count=order.filter(done).length;
  return '<section class="walk-start"><div class="walk-lead"><h2>初识羽迹</h2><p>点亮处跟着走，随时退出，进度留在本机。</p><div>'+
   launch('quick','快速上手')+launch('all','完整导览')+'</div></div><div class="walk-heading"><h2>按主题学习</h2><small>'+count+' / '+chapters.length+' 章</small></div><div class="walk-grid">'+
   order.map(i=>{
    const [name,k,steps]=chapters[i];
    const title=done(i)?'已完成 · 重看':position(i)?'继续第 '+(position(i)+1)+' 步':steps.length+' 步';
    return '<button data-act="tour:'+i+'">'+icon(k,19)+'<span>'+name+'<small>'+title+'</small></span></button>';
   }).join('')+'</div></section>';
 }
 function forum(){
  const item={image:'',kind:'photo',manualCamera:{device:'示例相机',focal:'300 mm',aperture:'f/5.6',iso:'400'}};
  return SocialUI.heading()+'<div class="feedTools">'+btn('so:compose','发帖','new-post','edit')+btn('feed:photos','本页图集','','image')+'</div>'+
   '<h2 class="walk-post">湖上的鸳鸯 · 示例</h2>'+PhotoCards.card(item,0,{},{file:{},manual:{}},1).replace('src=""','src="mandarin-water.jpg"');
 }
 function preview(to,selector,reverse){
  if(tour.scene!==to){
   const screens={map:Atlas.view,home:()=>home(false),journal:()=>head()+Studio.portal(),chat:forum,user:()=>stats(true),
    plan:()=>plan(true),focus,storage:Library.storage,guide:GuideLibrary.view,studio:()=>Studio.editor(true)};
   tour.scene=to;
   root.dataset.page=to;
   nav.hidden=!menu[to];
   nav.innerHTML=Object.keys(menu).map(k=>btn(k,menu[k],k===to?'active':'',k)).join('');
   root.innerHTML=screens[to]();
   window.scrollTo(0,0);
   Deck.mount();
   if(to==='studio'){
    const c=$('.walk-paper'),book=Deck.example();
    c.width=book.width;c.height=book.height;
    PaperKit.renderJournal(c,book).catch(()=>{if(c.isConnected)c.replaceWith(Object.assign(new Image(),{src:'mandarin-water.jpg'}));});
   }
  }
  if(to==='map'){
   const expanded=selector.includes('atlas-list');
   Atlas.previewDock(expanded);
   const atlas=$('.atlas'),tools=$('.atlas-tools');
   atlas.classList.add('walk-map');
   atlas.classList.toggle('walk-reading',expanded||selector==='.dock-grip');
   tools.style.top=($('.atlas-head').getBoundingClientRect().bottom+9)+'px';
   tools.style.bottom='auto';
  }
  if(to==='chat'){
   const target=$('.flip-target');
   if(reverse!==(target.getAttribute('aria-pressed')==='true'))PhotoCards.turn(target);
  }
 }
 function layout(){
  if(!tour)return;
  const {host,card,spot,steps,index}=tour;
  const selector=steps[index][1]==='#pager'&&(innerHeight>=680||innerWidth>=760)?'#carousel':steps[index][1];
  const el=[...root.querySelectorAll(selector)].find(e=>e.offsetWidth&&e.offsetHeight);
  const W=innerWidth,H=innerHeight;
  const width=Math.min(H<480?294:344,W-28);
  card.style.width=width+'px';card.style.maxHeight=Math.floor(H*.72)+'px';
  if(!el){
   spot.hidden=true;host.classList.add('walk-missing');
   card.style.top=Math.max(12,(H-card.offsetHeight)/2)+'px';card.style.left=(W-width)/2+'px';return;
  }
  let r=el.getBoundingClientRect();
  const bottom=H-(nav.hidden?0:nav.getBoundingClientRect().height);
  if(tour.scene!=='map'&&(r.bottom>bottom-8||r.top<10)){
   window.scrollBy(0,r.top+r.height/2-bottom/2);
   r=el.getBoundingClientRect();
  }
  const left=Math.max(5,r.left-5),right=Math.min(W-5,r.right+5);
  const top=Math.max(5,r.top-5),base=Math.min(H-5,r.bottom+5);
  spot.hidden=false;host.classList.remove('walk-missing');
  Object.assign(spot.style,{left:left+'px',top:top+'px',width:Math.max(1,right-left)+'px',height:Math.max(1,base-top)+'px'});
  const room=Math.max(left,W-right)-26;
  const beside=room>=240&&H<515;
  if(beside)card.style.width=Math.min(width,room)+"px";
  const below=H-base>=top;
  const space=beside?H-24:Math.max(H-base,top)-26;
  card.style.maxHeight=Math.min(Math.floor(H*.72),Math.max(100,space))+'px';
  const x=beside?(left>W-right?14:W-card.offsetWidth-14):Math.max(14,Math.min(W-width-14,(left+right-width)/2));
  const y=beside?(H-card.offsetHeight)/2:below?base+12:top-card.offsetHeight-12;
  Object.assign(card.style,{top:Math.min(H-card.offsetHeight-10,Math.max(10,y))+'px',left:x+'px'});
 }
 function step(index){
  if(!tour||index<0)return;
  const {card,steps,i,name}=tour;
  if(index>=steps.length){
   progress().steps[i]=steps.length;
   if(i==='all'){order.forEach(n=>state.steps[n]=chapters[n][2].length);state.steps.quick=quick.length;}
   save();end();toast(name+'已完成 · 可从「我的 → 操作指南」重看');return;
  }
  const [to,selector,title,desc]=steps[index];
  tour.index=index;
  if(!done(i)){
   state.steps[i]=index;
   if(i==='all'){
    const chapter=order.find(n=>chapters[n][2].includes(steps[index]));
    const local=chapters[chapter][2].indexOf(steps[index]);
    if(index&&local===0){
     const previous=order[order.indexOf(chapter)-1];
     state.steps[previous]=chapters[previous][2].length;
    }
    if(!done(chapter))state.steps[chapter]=local;
   }
   save();
  }
  preview(to,selector,steps[index]===chapters[2][2][4]);
  const chapter=i==='all'?chapters.find(c=>c[2].includes(steps[index]))[0]:name;
  card.querySelector('small').textContent=chapter+'　'+(index+1)+' / '+steps.length;
  card.querySelector('h2').textContent=title;card.querySelector('p').textContent=desc;
  card.querySelector('.walk-prev').hidden=index===0;
  card.querySelector('.walk-next').textContent=index+1===steps.length?'完成':'下一步';
  card.querySelector('i').style.width=((index+1)/steps.length*100)+'%';
  card.scrollTop=0;layout();card.focus({preventScroll:true});
  clearTimeout(tour.timer);tour.timer=setTimeout(layout,380);
  requestAnimationFrame(layout);
  if(!Motion.less()&&card.animate)Motion.playEffect(card,[{opacity:.7,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'ease-out'});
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
  if(tour||!['home','help'].includes(page))return;
  if(i==='hide'){
   progress().hidden=true;save();render(scrollY,true);return;
  }
  if(!Object.prototype.hasOwnProperty.call(programs,i))return;
  const [name,,steps]=programs[i];
  const host=document.createElement('div');
  host.className='walk-shade';
  host.innerHTML='<div class="walk-spot" aria-hidden="true"></div><section tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="walk-title" aria-describedby="walk-desc">'+
    '<span class="walk-progress"><i></i></span><small></small><h2 id="walk-title"></h2><p id="walk-desc"></p><div><button class="walk-exit">退出</button><button class="walk-prev">上一步</button><button class="walk-next">下一步</button></div></section>';
  document.body.appendChild(host);
  const card=host.querySelector('section');
  host.addEventListener('touchmove',e=>{if(!card.contains(e.target))e.preventDefault()},{passive:false});
  host.addEventListener('wheel',e=>{if(!card.contains(e.target))e.preventDefault()},{passive:false});
  tour={host,card,spot:host.firstChild,steps,name,i,scroll:scrollY};
  const next=()=>step(tour.index+1);
  tour.spot.onclick=next;
  card.querySelector('.walk-prev').onclick=()=>step(tour.index-1);
  card.querySelector('.walk-next').onclick=next;
  card.querySelector('.walk-exit').onclick=end;
  for(const el of [root,nav]){el.setAttribute('inert','');el.setAttribute('aria-hidden','true');}
  addEventListener('resize',layout);addEventListener('keydown',key,true);
  step(done(i)?0:position(i));
 }
 function end(){
  if(!tour)return false;
  const old=tour;tour=null;clearTimeout(old.timer);
  removeEventListener('resize',layout);removeEventListener('keydown',key,true);
  old.host.remove();
  for(const el of [root,nav]){el.removeAttribute('inert');el.removeAttribute('aria-hidden');}
  root.dataset.page=page;
  render(old.scroll,true);
  const link=root.querySelector('[data-act="tour:'+old.i+'"]');
  if(link)link.focus({preventScroll:true});
  return true;
 }
 return {start,invite,entry,end,preview:()=>!!tour};
})();
