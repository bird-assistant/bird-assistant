'use strict';
// Local calendar, comparison and device storage.
const Library=(()=>{
 let month='',day='',pair=[],query='';
 const today=()=>dateNow().slice(0,7);
 const pad=n=>String(n).padStart(2,'0');
 function calendar(){
  const [year,m]=month.split('-').map(Number);
  const offset=(new Date(year,m-1,1).getDay()+6)%7,total=new Date(year,m,0).getDate();
  const grouped={};
  for(const r of records()){
   if(!r.date||r.date.slice(0,7)!==month)continue;
   (grouped[r.date]||(grouped[r.date]=[])).push(r);
  }
  const dates=Object.keys(grouped).sort().reverse();
  const selected=day?grouped[day]||[]:dates.reduce((all,date)=>all.concat(grouped[date]),[]);
  const weeks=['一','二','三','四','五','六','日'].map(v=>'<small>'+v+'</small>').join('');
  let grid='<i></i>'.repeat(offset);
  for(let n=1;n<=total;n++){
   const stamp=month+'-'+pad(n),count=(grouped[stamp]||[]).length;
   const title=m+'月'+n+'日 · '+count+' 条观察';
   grid+='<button aria-label="'+title+'" data-hint="'+title+'" data-act="lib:date,'+stamp+'" aria-pressed="'+(stamp===day)+'" '+
    (count?'':'disabled')+' class="'+(stamp===dateNow()?'today':'')+'"><span>'+n+'</span>'+(count?'<i></i>':'')+'</button>';
  }
  return bar('观察日历',circle('lib:today','calendar','回到本月'))+
   '<div class="month-strip">'+circle('lib:prev','back','上个月')+'<h2>'+year+' 年 '+m+' 月</h2>'+
   (month<today()?circle('lib:next','right','下个月'):'<span></span>')+'</div>'+
   '<div class="month-grid">'+weeks+grid+'</div>'+
   section((day?Number(day.slice(8))+' 日':'本月')+' · '+selected.length+' 条',day?btn('lib:month','全部日期',''):'')+
   (selected.length?selected.map(recordRow).join(''):empty('calendar','这个月还没有观察','拍下或记下一次相遇，就能在这里按日期回看。',btn('manual','新建观察')));
 }
 function matches(){
  const q=query.toLowerCase().trim();
  const rows=birds.map((b,i)=>i).filter(i=>!pair.includes(i)&&birds[i].slice(0,3).join(' ').toLowerCase().includes(q));
  if(!q)rows.sort((a,b)=>(Number(star(b))*2+Number(!!birdPhoto(birds[b][1])))-(Number(star(a))*2+Number(!!birdPhoto(birds[a][1]))));
  return rows.slice(0,15).map(i=>birdRow(i,'addBird')).join('')||'<p class="top">换个鸟名试试。</p>';
 }
 function compare(){
  const cards=pair.map(i=>{
   const [name,latin,en,family]=birds[i],seen=records().filter(r=>r.name===name),image=birdPhoto(latin)||(seen.find(r=>r.photo)||{}).photo;
   const fromDraft=data.draft&&historyStack.some(r=>r[0]==='identify');
   const rank=fromDraft&&(data.draft.ranks||[]).find(r=>r[0]===i);
   return '<div class="compare-card"><div class="between"><small>鸟种 '+(pair.indexOf(i)+1)+'</small>'+
    circle('lib:drop,'+i,'cross','移出对比')+'</div>'+
    '<button class="compare-detail" data-act="bird:'+i+'">'+(image?'<img src="'+esc(image)+'" alt="">':'<span class="no-photo">暂无离线照片</span>')+
    '<b>'+esc(name)+'</b><em>'+esc(latin)+'</em><small>'+esc(en===name?'':en)+'</small></button>'+
    '<small>科名</small><div>'+esc(family||'未收录')+'</div><small>离线识别</small><div>'+(i<964?'已收录':'仅手动')+'</div>'+
    (rank?'<small>候选分值</small><b>'+(rank[1]/256*100).toFixed(1)+'</b>':'')+
    (seen.length?'<small>我的观察</small><div>'+seen.length+' 条</div>':'')+
    (fromDraft?btn('pick:'+i,'选这只','secondary top'):'')+'</div>';
  }).join('');
  return bar('鸟种对比')+'<div class="compare-grid'+(pair.length===3?' triple':'')+'">'+cards+'</div>'+
   (pair.length===3?'<p class="top">已选 3 种，移除一项后可继续添加。</p>':
    section('添加鸟种','<small>'+pair.length+' / 3</small>')+
    '<input type="search" id="compareFind" aria-label="添加鸟种" placeholder="输入鸟名或学名" value="'+esc(query)+'"><div id="compareResults">'+matches()+'</div>');
 }
 function sizes(){
  try{return native.storageSummary?JSON.parse(native.storageSummary()):null;}catch{return null;}
 }
 function storage(){
  const s=sizes(),books=data.books||[];
  const bytes=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
  const usage=s?[['照片',s.photos,'image'],['音频和视频',s.clips,'film'],['记录和版式',s.index,'journal'],['分享临时图片',s.exports,'share']]:[];
  const total=usage.reduce((sum,item)=>sum+item[1],0);
  return bar('本机存储')+'<div class="library-metrics">'+
    '<button data-act="lib:recordsHere">观察记录<b>'+records().length+'<small> 条</small></b></button>'+
    '<button data-act="journal">我的手帐<b>'+books.length+'<small> 册</small></b></button></div>'+
    (s?'<div class="between usage-title">'+section('空间使用')+'<b>'+bytes(total)+'</b></div><div class="box library-usage">'+
    '<div class="usage-chart" aria-hidden="true">'+usage.map(([,n])=>'<i style="flex:'+n+'"></i>').join('')+'</div>'+
    usage.map(([name,n,ico])=>
     '<div class="usage-row">'+icon(ico,18)+'<span>'+name+'</span><b>'+bytes(n)+'</b></div>').join('')+'<small>共用素材只计算一次。</small></div>'+
     (s.exports?btn('lib:tidy','清理分享临时图片','secondary top'):'<p class="top">当前没有待清理的分享图片。</p>'):
     '<p class="top">暂时无法读取文件大小。</p>')+
    section('管理内容')+'<div class="box">'+row('vault:open','私人同步','原稿版本与地点备份','lock')+row('shelf:panel','本机备份','补回缺少的内容 · 导出存档','storage')+row('shelf:scan','本机素材检查','补回观察照片 · 找回拍摄草稿','search')+row('shelf:forum','讨论附件检查','检查本次发帖、回复和消息草稿','chat')+row('journal','手帐和观察','查看、导出或删除','journal')+
    row('privacy','数据与隐私','查看保存范围','lock')+'</div>'+
    '<p class="top">卸载应用或清除系统应用数据会删除本机记录。请先导出重要手帐。</p>';
 }
 function help(){
  return bar('操作指南',circle('lib:device','help','设备与版本'))+[
    ['手帐','左右滑动封面切换手帐。长按后上滑打开分享，松手前下移可取消。下滑进入删除确认。也能直接点分享。','journal','我的手帐'],
    ['编辑画纸','点选照片或文字，在元素栏调整。双指改变大小和角度。点「排版 · AI」预览本机版式。千问只在连接后点生成时接收所选缩图、排版参数和要求。','journal','去手帐'],
    ['识别','实时取景会框出鸟儿。拍摄后轻点目标，核对离线候选。系统相机可使用手机本身支持的模式。','focus','去识别'],
    ['讨论和消息','访客可以在本机收藏讨论。连接已有鸟友号后，长按消息可回复、回应或转发。文字帖和回复审核通过后公开。','chat','去鸟友'],
    ['鸟讯地图','从首页打开地图。绿点是公开鸟讯，蓝点是本机观察。可拖动或捏合，点数字切换记录。街道、定位和公开数据均可分别开启。','map','打开地图'],
    ['随手记','写笔记时自动保存。可在随手记页面启用悬浮小鸟，按住标题拖动到屏幕边缘即可收起，拖动左下角调整大小。','lib:notes','打开随手记'],
    ['备份与恢复','进入本机存储可保存一个恢复点。导出的 ZIP 含地点和照片，请妥善保存。','lib:storage','本机存储'],
    ['轻按和长按','长按工具栏图标查看说明，松开不会执行。想减少动效，可在「我的」关闭过渡动画。','user','去设置'],
    ['草稿和存储','请先导出重要手帐。清理分享图片不会删除原记录。','lib:storage','检查空间']
   ].map(([title,body,action,label])=>'<details class="faq"><summary>'+title+'</summary><p>'+body+'</p>'+btn(action,label,'','forward')+'</details>').join('');
 }
 function bind(){
  const input=$('#compareFind');
  if(input)input.oninput=()=>{query=input.value;$('#compareResults').innerHTML=matches();};
 }
 function act(code){
  const [k,v]=code.split(',');
  switch(k){
   case 'shortlist':pair=data.draft.ranks.slice(0,3).map(([i])=>i);query='';return go('compare');
   case 'compare':pair=[chosen];query='';return go('compare');
   case 'add':if(pair.length<3&&birds[+v]&&!pair.includes(+v))pair.push(+v);query='';break;
   case 'drop':pair=pair.filter(i=>i!==+v);query='';break;
   case 'calendar':month=today();day='';return go('calendar');
   case 'notes':Notebook.filter();return go('notes');
   case 'all':case 'fav':case 'bin':case 'free':Notebook.filter(k);break;
   case 'prev':case 'next':{
    const [y,m]=month.split('-').map(Number),d=new Date(y,m-1+(k==='prev'?-1:1),1);
    if(d.getFullYear()<1000)return;
    month=d.getFullYear()+'-'+pad(d.getMonth()+1);day='';break;
   }
   case 'date':day=v===day?'':v;break;
   case 'today':month=today();day='';break;
   case 'month':day='';break;
   case 'recordsHere':exactSpecies='';filter='';showOnly=false;go('journal');return Studio.act('records');
   case 'storage':return go('storage');
   case 'device':{
    const version=(navigator.userAgent.match(/Chrome\/([0-9.]+)/)||[])[1];
    const info=['羽迹 Android 0.5.4','窗口 '+innerWidth+' × '+innerHeight,'像素比 '+devicePixelRatio,
     'WebView '+(version||'未知'),data.dark?'深色模式':'浅色模式',Motion.less()?'减少动效':'标准动效'].join(' · ');
    sheet('设备与版本','可将下方信息复制给开发者。不会自动发送。','<p id="screen-info">'+esc(info)+'</p>'+btn('lib:copyDevice','复制设备信息','primary top'));return;
   }
   case 'copyDevice':if(native.copyText)native.copyText($('#screen-info').textContent);else toast('当前无法复制');return;
   case 'help':return go('help');
   case 'tidy':return sheet('清理分享图片？','未被其他应用接收的图片将无法继续分享。已保存的观察和手帐不受影响。',btn('lib:confirmed','确认清理'));
   case 'confirmed':closeSheet();native.clearExports();render();return toast(sizes()&&sizes().exports===0?'已清理临时图片':'请重新检查空间');
  }
  render();
 }
 return {calendar,compare,storage,help,act,bind};
})();
