'use strict';
// Local calendar, comparison and device storage.
const Library=(()=>{
 let month='',day='',pair=[],query='';
 const today=()=>Creek.today().slice(0,7);
 const pad=n=>String(n).padStart(2,'0');
 function banner(rows,heading,stats,caption){
  const record=rows.find(r=>r.photo);
  const src=record?record.photo:'reeds.jpg';
  return '<div class="life-cover"><img alt="" src="'+esc(src)+'"><span>'+heading+'</span><strong>'+
   stats.map(([n,label])=>'<b>'+n+'</b> <small>'+label+'</small>').join('　')+
   '</strong><span>'+esc(caption)+'</span></div>';
 }
 let listQuery='',order=0,limited=false;
 function enterList(key){listQuery='';order=0;limited=false;go(key);}
 function entries(){
  const list=lifeList();
  const favorites=new Set(data.stars.filter(i=>birds[i]).map(i=>birds[i][0]));
  if(page==='stars'){
   const names=new Map(list.map(v=>[v.latest.name,v]));
   return data.stars.filter(i=>birds[i]).map(i=>({i,...(names.get(birds[i][0])||{latest:{name:birds[i][0],latin:birds[i][1]},count:0})}));
  }
  return list.map(v=>({...v,saved:favorites.has(v.latest.name)}));
 }
 function filtered(rows){
  const term=listQuery.trim().toLowerCase(),bookmarks=page==='stars';
  const items=rows.filter(({latest:r,count,saved})=>(!limited||(bookmarks?count:saved))&&
   [r.name,r.latin,r.place,r.date].join(' ').toLowerCase().includes(term));
  if(order===1)items.sort((a,b)=>b.count-a.count);
  if(order===2)items.sort((a,b)=>a.latest.name.localeCompare(b.latest.name,'zh-CN'));
  return '<div class="life-nav" role="group" aria-label="排序与筛选">'+
   [bookmarks?'收藏顺序':'最近','次数','名称',bookmarks?'已观察':'仅看收藏'].map((s,i)=>'<button data-act="lib:sort,'+i+'" aria-pressed="'+(i===3?limited:order===i)+'">'+s+'</button>').join('')+'</div>'+
   (items.map(({latest:r,count,i})=>bookmarks?birdRow(i,'bird',count?count+' 次观察 · '+r.date:''):
     row('speciesRecords:'+r.id,r.name,count+' 次观察 · 最近在 '+r.date,'journal',r.photo||birdPhoto(r.latin))).join('')||
    '<p class="list-missing">没有匹配的鸟种</p>'+btn('lib:resetList','清除筛选','secondary'));
 }
 function birdList(){
  const rows=entries(),bookmarks=page==='stars';
  const heading=bar(bookmarks?'收藏鸟种':'观察过的鸟种',rows.length?circle('lib:findList','search','在当前列表中查找'):'');
  if(!rows.length)return heading+(bookmarks?
   empty('mark','尚未收藏鸟种','从鸟种资料页轻点书签。',btn('guide','查鸟种')):
   empty('journal','还没有确定鸟种','给观察记录填上鸟名，就会收录在这里。',btn('journal','去手帐看看')));
  const confirmed=records().filter(r=>r.name&&r.name!=='待辨认');
  const caption=bookmarks?'已观察 '+rows.filter(v=>v.count).length+' 种 · 其余留待寻访':
    confirmed.length+' 次相遇 · '+new Set(confirmed.map(r=>r.date)).size+' 天';
  return heading+banner(rows.map(v=>v.latest),bookmarks?'我的收藏':'观察足迹',[[rows.length,'种鸟']],caption)+
   '<input id="life-search" type="search" aria-label="查找鸟种、最近地点或日期" placeholder="鸟名、最近地点或日期" maxlength="64" value="'+esc(listQuery)+'" '+(listQuery||rows.length>6?'':'hidden')+'>'+
   '<div id="life-results">'+filtered(rows)+'</div>';
 }
 function week(){
  const counts=new Map();
  for(const r of records())if(r.date)counts.set(r.date,(counts.get(r.date)||0)+1);
  if(!counts.size)return '';
  const current=dateNow();
  let count=0,days=0,html='';
  for(let n=6;n>=0;n--){
   const d=new Date(current+'T12:00:00');
   d.setDate(d.getDate()-n);
   const stamp=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
   const number=counts.get(stamp)||0;
   count+=number;if(number)days++;
   html+='<button data-act="lib:day,'+stamp+'" aria-label="'+stamp+'，'+number+' 条观察" class="'+(number?'visited':'')+(n?'':' now')+'">'+
    '<small>'+(n?'日一二三四五六'[d.getDay()]:'今')+'</small><b>'+d.getDate()+'</b><i></i></button>';
  }
  return '<div class="field-week"><div><b>近七日</b>'+btn('lib:calendar',days+' 天 · '+count+' 条','','calendar')+'</div><section>'+html+'</section></div>';
 }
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
    (count?'':'disabled')+' class="'+(stamp===Creek.today()?'today':'')+'"><span>'+n+'</span>'+(count?'<i></i>':'')+'</button>';
  }
  const kinds=new Set(selected.map(r=>r.name).filter(n=>n&&n!=='待辨认'));
  const hasMonths=records().some(r=>/^\d{4}-\d{2}-/.test(r.date));
  const pictured=selected.find(r=>r.photo);
  const summary=Reed.calendar(month,selected,kinds.size+' 种鸟 · '+selected.length+' 次相遇',day?Number(day.slice(8))+' 日观察':m+' 月观察');
  const jump=hasMonths?'<button data-act="lib:jump" class="pick-month" aria-label="跳到有记录的月份">'+year+' 年 '+m+' 月'+icon('right',14)+'</button>':'<h2>'+year+' 年 '+m+' 月</h2>';
  return bar('观察日历',circle('lib:today','calendar','回到本月'))+'<div class="calendar-page">'+summary+'<div class="month-box">'+
   '<div class="month-strip">'+circle('lib:prev','back','上个月')+jump+
   (month<today()?circle('lib:next','right','下个月'):'<span></span>')+'</div>'+
   '<div class="month-grid">'+weeks+grid+'</div><div class="creek-stamps">'+Creek.footprint()+'<small id="stamp-guide">圆点代表观察 · 勾号代表签到</small></div></div><div class="month-list">'+
   section((day?Number(day.slice(8))+' 日':'本月')+' · '+selected.length+' 条',day?btn('lib:month','全部日期',''):'')+
   (selected.length?'<div class="trail-pair field-story">'+(pictured?btn('lib:story','照片手帐','','image'):'')+btn('lib:ledger','鸟单手帐','','tally')+'</div>':'')+
   (selected.length?LogList.html(selected,day||month):empty('calendar','这个月还没有观察','拍下或记下一次相遇，就能在这里按日期回看。',btn('manual','新建观察')))+'</div></div>';
 }
 function matches(){
  const q=query.toLowerCase().trim();
  const rows=birds.map((b,i)=>i).filter(i=>!pair.includes(i)&&birds[i].slice(0,3).join(' ').toLowerCase().includes(q));
  if(!q)rows.sort((a,b)=>(Number(star(b))*2+Number(!!birdPhoto(birds[b][1])))-(Number(star(a))*2+Number(!!birdPhoto(birds[a][1]))));
  return rows.slice(0,15).map(i=>birdRow(i,'addBird')).join('')||'<p class="top">换个鸟名试试。</p>';
 }
 function sourceFrame(d){
  if(!d||!d.photo)return '';
  const i=d.target||0,t=(d.targets||[])[i];
  const rect=t&&[t.x,t.y,t.w,t.h].every(Number.isFinite)&&!t.center?
   '<i style="left:'+100*t.x+'%;top:'+100*t.y+'%;width:'+100*t.w+'%;height:'+100*t.h+'%"></i>':'';
  const title=(d.videoFrame?'所选视频帧':'本次照片')+(rect?' · 目标 '+(i+1):'');
  return '<button class="compare-photo" data-act="lib:full" aria-label="放大'+title+'" aria-expanded="false"><span><img alt="" src="'+esc(d.photo)+'">'+rect+'</span><b>'+title+'</b>'+icon('expand')+'</button>';
 }
 // Compare each species independently. Keep local photographs available if public
 // lookup is declined, fails, or arrives after a card has been removed.
 const rotations=new Map();
 const galleries=new Map();
 function mediaFor(i,subject){
  const [name,latin,,,facts]=birds[i],local=birdPhoto(latin);
  const photos=[],sounds=[],seen=new Set();
  const add=(url,credit,source,license)=>{
   if(url&&!seen.has(url)){seen.add(url);photos.push({url,credit,source,license});}
  };
  const info=facts.image||{};
  const ref=info.credit?[info.credit,info.license].filter(Boolean).join(' · '):'图鉴照片';
  const found=galleries.get(i);
  if(online&&found&&found.photos)for(const item of found.photos)add(item.url,item.credit,item.source,item.license);
  add(local,ref,info.sourceUrl,info.licenseUrl);
  for(const r of records()){
   const species=r.latin?r.latin===latin:r.name===name;
   if(species&&r.photo&&(!subject||r.photo!==subject.photo))add(r.photo,'我的观察 · '+(r.date||'本机照片'));
   const s=r.sound;
   // A recording can be tagged with a species different from the one in the photograph.
   if(!s||!s.src||!(s.bird?(s.bird.latin?s.bird.latin===latin:s.bird.name===name):species))continue;
   sounds.push({s,date:r.date||'',label:s.bird?'已标注':'关联观察 · 未标注'});
  }
  const current=rotations.get(i);
  const index=Math.max(0,photos.findIndex(p=>p.url===current));
  return {photos,sounds,index};
 }
 function mediaHTML(i,subject){
  const {photos,sounds,index}=mediaFor(i,subject),shot=photos[index],many=photos.length>1;
  const name=birds[i][0],state=galleries.get(i);
  const caption=shot?shot.credit.replace(/^https?:\/\/(?:www\.)?flickr\.com\/photos\/([^/?#]+)\/?/i,'Flickr · $1 '):'';
  return (shot?'<button class="match-image reply-pic" data-act="pc:zoom" aria-label="放大'+esc(name)+'第 '+(index+1)+' 张照片"><img src="'+esc(shot.url)+'" alt="'+esc(name)+'"></button>':
   '<div class="match-image"><small>'+(state&&state.busy?'正在读取…':'暂无照片')+'</small></div>')+
   (many?'<div class="match-turn">'+circle('lib:before,'+i,'back','上一张'+name)+'<small aria-live="polite">'+(index+1)+' / '+photos.length+'</small>'+circle('lib:after,'+i,'right','下一张'+name)+'</div>':'')+
   (shot?'<button class="match-credit" data-act="lib:by,'+i+'" aria-label="查看来源 '+esc(caption)+'"><span>'+esc(caption)+'</span></button>':'')+
   (sounds.length?btn('lib:sounds,'+i,'录音 '+sounds.length,'match-sounds','mic'):'')+
   (state&&state.error?btn('lib:retryBird,'+i,'重试','match-retry','refresh'):state&&state.empty?'<small class="match-empty">暂无更多参考图</small>':'');
 }
 function renderMedia(i){
  const node=$('[data-gallery="'+i+'"]');
  if(!node||page!=='compare'||!pair.includes(i))return;
  node.innerHTML=mediaHTML(i,subject());
  const img=node.querySelector('img');
  if(img)img.onerror=()=>{
   if(!img.isConnected)return;
   const button=img.parentNode;
   button.dataset.act='lib:retryImage,'+i;
   button.setAttribute('aria-label','重试加载照片');
   button.innerHTML=icon('refresh',18)+'重试';
  };
 }
 function subject(){return historyStack.some(r=>r[0]==='identify')&&data.draft;}
 function available(i){return native.fieldRead&&BirdIndex.remote(birds[i][4].id);}
 function showLoad(){
  const b=$('.match-fetch');if(!b)return;
  const states=pair.filter(available).map(i=>galleries.get(i));
  const waiting=states.some(s=>s&&s.busy);
  b.disabled=waiting;
  b.querySelector('span').textContent=waiting?'正在读取…':states.every(s=>s&&!s.error)?'更新参考图':'联网参考图';
 }
 async function readPhotos(i){
  if(!online||!available(i)||!pair.includes(i))return;
  const prev=galleries.get(i);
  if(prev&&prev.busy)return;
  const id=birds[i][4].id;
  const progress={photos:prev&&prev.photos,busy:true};
  galleries.set(i,progress);showLoad();renderMedia(i);
  try{
   const bird=await Atlas.read('bird',{id});
   if(!online||galleries.get(i)!==progress)return;
   if(!bird||bird.id!==id)throw Error();
   const guide=bird.guide||{};
   const list=Array.isArray(guide.photos)&&guide.photos.length?guide.photos:guide.photo?[guide.photo]:[];
   const photos=list.filter(p=>p&&(!p.id||BirdIndex.remote(p.id))).slice(0,12).map(p=>({
    url:'api/api/v1/species/'+id+(p.id?'/photos/'+p.id:'/photo'),
    credit:[p.credit,p.license].filter(Boolean).join(' · ')||'公开图鉴',
    source:p.sourceUrl||p.credit,license:p.licenseUrl
   }));
   if(photos.length)rotations.delete(i);
   galleries.set(i,{photos,empty:!photos.length});
  }catch(err){
   if(galleries.get(i)===progress)galleries.set(i,{photos:progress.photos,error:true});
  }finally{
   if(!online&&galleries.get(i)===progress)galleries.delete(i);
   showLoad();renderMedia(i);
  }
 }
 function compareAction(k,i,j){
  if(page!=='compare')return;
  if(k==='gallery'){
   if(!online)return sheet('查看联网参考图？','羽迹服务会收到所选鸟种的编号，不会上传你的照片、录音和地点。',btn('lib:readGallery','联网查看','primary accept-gallery'));
   return pair.forEach(readPhotos);
  }
  if(k==='readGallery'){
   if(!$('.accept-gallery'))return;
   closeSheet();native.permission(true);online=true;return pair.forEach(readPhotos);
  }
  if(!pair.includes(i))return;
  if(k==='retryBird')return readPhotos(i);
  if(k==='retryImage')return renderMedia(i);
  const {photos,index,sounds}=mediaFor(i,subject());
  if(k==='sounds'){
   sheet(birds[i][0]+' · 本机录音','播放保存的选段。关联录音可能还包含其他鸟类的声音。',
    '<div class="compare-listen">'+sounds.map(({s,date,label},n)=>row('lib:listen,'+i+','+n,date||'录音 '+(n+1),
     label+' · '+Math.max(0,((s.endMs||s.durationMs||0)-(s.startMs||0))/1000).toFixed(1)+' 秒','mic')).join('')+'</div>');
   return;
  }
  if(k==='listen'){
   if(!$('.compare-listen')||!sounds[j])return;
   const s=sounds[j].s;
   if(native.playSegment)native.playSegment(s.src,false,s.startMs||0,s.endMs||s.durationMs||0,false,false);
   else toast('当前设备暂不支持片段播放');
   return;
  }
  if(!photos.length)return;
  const shot=photos[index];
  if(k==='by'){
   const link=(field,label)=>typeof shot[field]==='string'&&/^https?:\/\/[^\s]{1,1900}$/.test(shot[field])?
    btn('lib:'+field+','+i,label,'secondary top','copy'):'';
   return sheet('照片来源 · '+birds[i][0],shot.credit,link('source','复制照片来源')+link('license','复制许可链接'));
  }
  if(k==='source'||k==='license')return FieldPages.copy(shot[k]);
  const next=(index+photos.length+(k==='before'?-1:1))%photos.length;
  rotations.set(i,photos[next].url);
  renderMedia(i);
  const arrow=$('[data-gallery="'+i+'"] [data-act="lib:'+k+','+i+'"]');
  if(arrow)arrow.focus({preventScroll:true});
 }
 function comparePicked(indices){
  pair=[...new Set(indices.filter(i=>birds[i]))].slice(0,3);query='';go('compare');
 }
 function compare(){
  const d=subject();
  if(!online)galleries.clear();
  for(const map of [galleries,rotations])for(const i of map.keys())if(!pair.includes(i))map.delete(i);
  const details=pair.map(i=>{
   const [name,latin,en,family]=birds[i];
   const seen=records().filter(r=>r.name===name).sort((a,b)=>(a.date||'').localeCompare(b.date||''));
   const rank=d&&(d.ranks||[]).find(r=>r[0]===i);
   return {i,name,latin,en,family,seen,rank,info:birds[i][4]};
  });
  const cards=details.map(({i,name,latin,en,rank})=>{
   const score=rank?Math.min(100,Math.max(0,rank[1]/256*100)).toFixed(1):'';
   const caption=d?(rank?'候选 '+(d.ranks.indexOf(rank)+1):'对照'):'鸟种 '+(pair.indexOf(i)+1);
   return '<div class="compare-card"><div class="between"><small>'+caption+'</small>'+
    circle('lib:drop,'+i,'cross','移出对比 · '+name)+'</div>'+
    '<button class="compare-detail" data-act="bird:'+i+'"><b>'+esc(name)+'</b>'+icon('right',16)+'</button>'+
    Creek.audio(i,true)+'<div class="match-media" data-gallery="'+i+'"></div>'+
    '<div class="match-names"><em>'+esc(latin)+'</em><small>'+esc(en===name?'':en)+'</small></div>'+
    (d?'<div class="match-score">'+(rank?'<b>'+score+'</b> 分<i><u style="width:'+score+'%"></u></i>':'仅供对照')+'</div>':'')+
    (rank?btn('pick:'+i,'选用','secondary','check'):'')+'</div>';
  }).join('');
  const rows=[['科名',x=>x.family||'—'],['离线识别',x=>x.i<964?'已收录':'仅手动'],['我的观察',x=>x.seen.length+' 条'],
   ['首次记录',x=>x.seen.length?x.seen[0].date:'—']];
  for(const [key,title,unit] of traitRows)if(details.some(x=>x.info&&x.info[key]!=null))
   rows.push([title,x=>traitValue(x.info,key,unit)]);
  const facts=rows.length>4?'<small class="guide-source">AVONET · 物种平均值'+(details.some(x=>x.info&&x.info.inference==='YES')?' · * 含推定数据':'')+'</small>':'';
  const table='<table class="match-rows" aria-label="鸟种资料对照"><thead><tr><th scope="col">鸟种</th>'+
   details.map(x=>'<th scope="col">'+esc(x.name)+(x.info&&x.info.inference==='YES'?' *':'')+'</th>').join('')+'</tr></thead><tbody>'+
   rows.map(([label,value])=>'<tr><th scope="row">'+label+'</th>'+details.map(x=>'<td>'+esc(value(x))+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+facts;
  return bar('鸟种对比')+sourceFrame(d)+(pair.some(available)?
   '<div class="match-source"><small>最多对比 3 种</small>'+btn('lib:gallery','联网参考图','match-fetch','image')+'</div>':'')+(pair.length?
   '<div class="match-rail" role="region" aria-label="鸟种卡片"><div class="compare-grid match-'+pair.length+'">'+cards+'</div></div>'+
   (d?'<small class="score-help">本机模型分值仅供对照，不能作为鉴定结论。</small>':'')+table:
   '<p>添加鸟种后，可并排查看图鉴和本机记录。</p>')+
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
    '<button data-act="journal">我的手帐<b>'+books.length+'<small> 册</small></b></button></div>'+BookCheck.card()+
    (s?'<div class="between usage-title">'+section('空间使用')+'<b>'+bytes(total)+'</b></div><div class="box library-usage">'+
    '<div class="usage-chart" aria-hidden="true">'+usage.map(([,n])=>'<i style="flex:'+n+'"></i>').join('')+'</div>'+
    usage.map(([name,n,ico])=>
     '<div class="usage-row">'+icon(ico,18)+'<span>'+name+'</span><b>'+bytes(n)+'</b></div>').join('')+'<small>共用素材只计算一次。</small></div>'+
     (s.exports?btn('lib:tidy','清理分享临时图片','secondary top'):'<p class="top">当前没有待清理的分享图片。</p>'):
     '<p class="top">暂时无法读取文件大小。</p>')+
    section('管理内容')+'<div class="box">'+row('asset:open','我的素材','复用照片、视频和录音','image')+row('vault:open','私人同步','原稿版本与地点备份','lock')+row('orig:bin','原稿回收站',Originals.bin().length+' 册 · 恢复或永久删除','bin')+row('backup:open','账号备份','跨设备恢复 · 保留最近两版','lock')+row('shelf:panel','本机备份','补回缺少的内容 · 导出存档','storage')+row('shelf:scan','本机素材检查','补回观察照片 · 找回拍摄草稿','search')+row('enc:repair','相遇目录检查与修复','校验双槽目录 · 找回独立报告 · 清理未引用原件','storage')+row('shelf:forum','讨论附件检查','检查本次发帖、回复和消息草稿','chat')+row('journal','手帐和观察','查看、导出或删除','journal')+
    row('privacy','数据与隐私','查看保存范围','lock')+'</div>'+
    '<p class="top">卸载应用或清除系统应用数据会删除本机记录。请先导出重要手帐。</p>';
 }
 function help(){
  return bar('操作指南',circle('lib:device','help','设备与版本'))+Walk.entry()+'<input type="search" id="creek-help" maxlength="60" placeholder="搜索功能或操作，如签到、千问、备份" aria-label="搜索操作指南"><div class="reed-chips" id="help-tabs">'+['全部','手帐','观察','账号','备份','千问'].map((t,i)=>'<button type="button" aria-pressed="'+!i+'" class="'+(i?'':'current')+'">'+t+'</button>').join('')+'</div><small id="help-count" aria-live="polite"></small>'+[
    ['相遇卡','打开一条观察，点卡片翻面，看看上一次相遇隔了多久。背面的时间线只在本机查看。导出前可选择是否包含照片、日期、地点或笔记，请先核对预览。'],
    ['历年同月','出行清单里可按出发月份查看往年线索，分清有坐标的附近记录和仅靠地名匹配的记录。它们是过去的观察，不代表当天一定能看到。'],
    ['观鸟光线','出行清单选定地图位置和日期后，点「看光线」。拖动时间条预览，也能点日出或傍晚微调。采用 NOAA 的近似公式，统一用北京时间。极昼、极夜等不适用的日期不显示。'],
    ['两次相遇','打开一条有照片的观察。同名鸟种有不同照片时，可左右拖动、并排查看或更换照片，再存成可编辑手帐。默认不印日期。照片本身也可能含隐私。'],
    ['林间五问','图鉴封面右上角可进入离线看图练习。可查看线索、两张照片对照、重练错题。错题编号只在本机保存，可在练习页右上角清空。','guide','打开图鉴'],
    ['观羽镜','在确认鸟种页点放大镜，拖动照片上的框，点 2×、4× 或 8×。下方可对照本机图鉴。点「将此框作为新目标识别」会增加一个手选框。','focus','去识别'],
    ['鸟单手帐','点数保存后或观察日历有记录时，可制作鸟单手帐。可以换纸、筛选鸟名、隐藏日期。每册最多 48 项，另存后在编辑器里继续调整。','lib:calendar','打开日历'],
    ['观察快捷操作','长按首页、手帐或日历中的观察，快速珍藏、查看同日记录或用照片做手帐。观察列表滚动时自动加载下一批。','lib:recordsHere','查看观察'],
    ['按线索找鸟','图鉴搜索框或出行清单旁点「按线索」。按生境、食性、活动和体重筛选本机图鉴，加号可选多种鸟对比或加入出行目标。','guide','查看图鉴'],
    ['野外点数','在「识别」点野外点数，或长按底栏识别。可从出行清单带入目标。点加号计数，点数字直接填入数量或备注。核对后每项保存为一条本机观察。','trail:open','开始点数'],
    ['观鸟列车','在「我的」点检票上车。清溪号看全部观察，金羽号看各鸟名首次记录日，星野号看珍藏的观察。选月后可用当次车的照片做手帐，或印一张仅含日期和总统计的纪念票。','user','去检票'],
    ['同框核对与千问对照','一张照片中有多个目标时，点「同框核对」逐个选鸟。看图笔记可另选一个目标，先检查两张缩图再发送。写作建议不替你确认鸟种。','focus','去识别'],
    ['单页拼贴与内页版式','智能成册选 1 至 4 张照片，可在预览上方切换单页拼贴。整册模式下点页码，再选左右或上下图文。调整后检查每页。','journal','去创作'],
    ['千问整册串写','整册预览 → 千问创作 → 整册串写。可取各页标题和部分正文，编辑后只发送摘录与语气。采用时只替换封面文字。','journal','去创作'],
    ['讨论草稿和整本介绍','一般草稿在退出时清空。点保存到本机保留独立副本。已审核整本的介绍在发布页单独保存，同一账号和整本版本可重新打开。','user','我的'],
    ['备份收到的整本','手帐 → 鸟友手帐 → 备份。勾选副本，可去掉阅读位置与书签。点右上角导入图标选择 .birdreading，核对后合并。这是只读资料，自己的原稿请另存 .birdbackup。','bk:shelf','鸟友手帐'],
    ['微信存稿与回收站','登录后从「我的 → 从微信迁移」选择备份，单独勾选微信存稿。在发讨论 → 草稿 → 微信存稿打开。已删除笔记进回收站，原文件仍要保留。','move:open','从微信迁移'],
    ['拍摄时间与手帐照片信息','从相册识别后，在记录页点读取原图拍摄时间并核对时区。在手帐的文字工具里可选照片和字段，添加日期、像素或笔记。','focus','打开识别'],
    ['录制旁白','编辑手帐时进入音视频 → 录制本页旁白。允许麦克风后录 1 至 60 秒，试听后加入。整本包含未裁剪录音，分享前请核对。','journal','我的手帐'],
    ['工具与日历','长按我的常用工具，调整四个位置、悬浮鸟和日历照片来源。点日历图上的叶子查看图鉴照片出处。','user','我的'],
    ['每日签到与成就徽章','我的 → 观鸟足迹。访客可在观察日历打本机印章，不增加账号经验。微信连接可以签到；独立账号可查看并展示徽章。','lib:calendar','观察日历'],
    ['千问出行顾问','在首页打开千问出行顾问，可从当前地图中心开始。选定日期、时间、半径、时长和目标鸟种后，再发送问题。出行清单可离线使用。','creek:trip','打开顾问'],
    ['千问帖子帮写','选择愿意发送的图文，先核对建议，再写入草稿。不会自动发布。登录后可使用。','so:writeNew','去帮写'],
    ['鸟鸣选段与波形','在识别中导入录音或现场录音，从图声对照点「试听选段」。波形只表示音量。轻点选约 3 秒，拖划选一段，也可用起止滑块微调或还原选段。先戴耳机再试听。保留选段会保留本机完整录音。只有确认在线识别才发送选中片段。','focus','打开识别'],
    ['鸟鸣与鸟种对比','在鸟种资料或对比页点「听鸟鸣」，核对来源后按需联网试听。先戴耳机，避免惊扰野鸟。','guide','查鸟种'],
    ['导出 PDF','阅读自己的手帐，选择保存整本 PDF。导出每一页的静态画面，不包含可播放的录音和视频。','journal','我的手帐'],
    ['智能成册','在「手帐」新建，选 1 至 6 张照片。拖动排序手柄或用箭头调整顺序，再点「智能成册」。点缩图换主图，点页码看内页。默认离线排版。需要图注时，勾选发送缩图，再生成、核对、采用。最后点保存。','journal','开始做手帐'],
    ['看图笔记','在「识别」中选择照片，选中目标或手动选框，再点「千问看图笔记」。请先检查要发送的画面，避免带入面孔、车牌或住址。追加笔记不会替你确认鸟种。','focus','去识别'],
    ['备份如何分卷','我的 → 本机存储 → 本机备份，先更新，再导出 ZIP。大备份会自动分卷，每卷单独选择保存位置。按卷号逐个导入，核对手帐页数、照片和录音后再处理旧设备。若单份素材超过 64 MiB 或单本超过一卷容量，请保留原件。此处不改变微信的导出限制。'],
    ['安卓换机与并排安装','保留旧应用。在旧应用的「本机存储 → 本机备份」更新备份并导出 ZIP。到新应用的同一位置点「导入存档」，展开手帐列表。同编号默认跳过，需要时可另存副本。核对每页与录音、视频后重启复查。讨论草稿、待处理照片和登录状态需另行处理。','lib:storage','本机存储'],
    ['手帐','左右滑动封面切换手帐。长按后上滑打开分享，松手前下移可取消。下滑确认移入原稿回收站，可在本机存储中恢复。也能直接点分享。','journal','我的手帐'],
    ['编辑画纸','点选照片或文字，在元素栏调整。双指改变大小和角度。点「排版 · AI」预览本机版式。千问只在连接后点生成时接收所选缩图、排版参数和要求。','journal','去手帐'],
    ['千问助手','逐图成页可按顺序选 1 至 4 张照片。已有手帐可在「排版 → 页面助手」中勾选要修改的内容，按需引用另外三页的文字。也能在笔记里问问题或让千问帮写帖子。生成后先核对数量、地点和不确定的鸟种。','ai:open','打开千问助手'],
    ['取景和留白','拖动和双指缩放照片，或用方向键和缩放滑块调整。保留全图可以看见整个画面，铺满画框会裁去边缘。手帐中可撤销修改。','journal','编辑手帐'],
    ['声音和视频','在手帐的页面栏选择音视频，导入后点设置片段。起止、循环和静音只控制播放。分享整本仍会带上完整原文件，包括声音。','journal','去手帐'],
    ['识别','在「识别」页点「实时识别」进入相机。点倍率展开刻度，滑动变焦，按加减微调。拍摄后轻点目标，核对离线候选。点底部「识别」回到工具页。','focus','去识别'],
    ['登录与微信绑定','可使用用户名或邮箱和密码登录。已有微信鸟友号时，在注册页打开「沿用微信小程序的鸟友号」再输入连接码。关闭该选项会创建独立账号。旧版小程序没有「连接羽迹安卓端」入口。若只想临时使用，请选「微信连接」。开启保持登录后，下次打开会自动联网验证，连续 90 天未续期需重新登录。','so:account','账号与登录'],
    ['讨论和消息','访客可以在本机收藏讨论。点照片翻面查看已公开的参数，点右下角放大。手帐预览只提供放大。登录后，长按消息可回复、回应或转发。文字帖和回复审核通过后公开。','chat','去鸟友'],
    ['鸟讯地图','从首页打开地图。绿点是公开鸟讯，蓝点是本机观察。载入腾讯地图后，移动地图可更新本区域鸟讯。可按日期和来源筛选，点数字放大聚集区域，展开列表继续读取。外部记录来自 iNaturalist、Birda 等，由 GBIF 汇入。','map','打开地图'],
    ['随手记','写笔记时自动保存。可在随手记页面启用悬浮小鸟，按住标题拖动到屏幕边缘即可收起，拖动左下角调整大小。','lib:notes','打开随手记'],
    ['分享笔记','在笔记列表点分享。图片仅包含标题和正文，长文可以分张保存。发帖和消息会先放进草稿，检查文字后再发送。','lib:notes','打开随手记'],
    ['出行清单','选目的地，查找目标鸟种。查看记录可以核对本机观察日期和次数。沿用出行历史时会重新开始准备。','plan','去计划'],
    ['备份与恢复','清溪与晨曦分开安装。在旧版的本机备份中导出 ZIP，在新版点导入存档。核对完成前请保留旧版。ZIP 含地点和照片，请妥善保管。','lib:storage','本机存储'],
    ['轻按和长按','长按工具栏图标查看说明，松开不会执行。想减少动效，可在「我的」关闭过渡动画。','user','去设置'],
    ['草稿和存储','请先导出重要手帐。清理分享图片不会删除原记录。','lib:storage','检查空间']
   ].map(([title,body,action,label])=>'<details class="faq"><summary>'+title+'</summary><p>'+body+'</p>'+btn(action,label,'','forward')+'</details>').join('');
 }
 function bind(){
  const search=$('#life-search');
  if(search){
   const update=()=>{listQuery=search.value;$('#life-results').innerHTML=filtered(entries());};
   search.oninput=e=>{if(!e.isComposing)update();};
   search.oncompositionend=update;
  }
  if(page==='compare'){
   showLoad();
   for(const i of pair)renderMedia(i);
  }
  const input=$('#compareFind');
  if(input)input.oninput=()=>{query=input.value;$('#compareResults').innerHTML=matches();};
 }
 function act(code){
  const [k,v,j]=code.split(',');
  if(['gallery','readGallery','before','after','by','license','source','retryBird','retryImage','sounds','listen'].includes(k))
   return compareAction(k,+v,+j);
  switch(k){
   case 'findList':{
    const s=$('#life-search');s.hidden=false;s.focus();return;
   }
   case 'sort':case 'resetList':{
    if(k==='resetList'){order=0;limited=false;listQuery='';$('#life-search').value='';}
    else if(+v===3)limited=!limited;
    else order=+v;
    $('#life-results').innerHTML=filtered(entries());
    const focus=$('[data-act="lib:sort,'+(v||0)+'"]');if(focus)focus.focus({preventScroll:true});
    return;
   }
   case 'jump':{
    const dates=new Map();
    for(const r of records()){
     const t=(r.date||'').slice(0,7);
     if(/^\d{4}-\d{2}$/.test(t))dates.set(t,(dates.get(t)||0)+1);
    }
    return sheet('有记录的月份','选择月份，查看当月的观察记录。','<div class="month-jump">'+
     Array.from(dates).sort((a,b)=>b[0].localeCompare(a[0])).map(([t,n])=>
      '<button data-act="lib:jumpTo,'+t+'" aria-pressed="'+(t===month)+'">'+t+'<small>'+n+' 条</small></button>').join('')+'</div>');
   }
   case 'jumpTo':month=v;day='';closeSheet();break;
   case 'full':{
    const photo=$('.compare-photo'),large=photo.getAttribute('aria-expanded')!=='true';
    photo.setAttribute('aria-expanded',large);
    photo.setAttribute('aria-label',(large?'缩小':'放大')+photo.querySelector('b').textContent);
    return;
   }
   case 'sparrows':pair=['Passer montanus','Passer domesticus'].map(name=>birds.findIndex(b=>b[1]===name)).filter(i=>i>=0);query='';return go('compare');
   case 'shortlist':pair=Array.from(new Set(data.draft.ranks.slice(0,3).map(([i])=>i).filter(i=>birds[i])));query='';return go('compare');
   case 'compare':pair=[chosen];query='';return go('compare');
   case 'add':if(pair.length<3&&birds[+v]&&!pair.includes(+v))pair.push(+v);query='';break;
   case 'drop':pair=pair.filter(i=>i!==+v);query='';break;
   case 'day':month=v.slice(0,7);day=v;return go('calendar');
   case 'ledger':return Ledger.open(records().filter(r=>r.date&&(day?r.date===day:r.date.slice(0,7)===month)),day||month);
   case 'story':return Studio.fromPeriod(records().filter(r=>r.photo&&r.date&&(day?r.date===day:r.date.slice(0,7)===month)),day||month);
   case 'calendar':month=today();day='';return go('calendar');
   case 'notes':Notebook.filter();return go('notes');
   case 'all':case 'fav':case 'bin':case 'free':Notebook.filter(k);break;
   case 'prev':case 'next':{
    const [y,m]=month.split('-').map(Number),d=new Date(y,m-1+(k==='prev'?-1:1),1);
    if(d.getFullYear()<1000)return;
    month=d.getFullYear()+'-'+pad(d.getMonth()+1);day='';break;
   }
   case 'date':{
    day=v===day?'':v;
    render();
    const row=$('.month-list .cell');
    if(day&&row&&row.getBoundingClientRect().bottom>innerHeight-10)
     window.scrollBy(0,Math.min(row.getBoundingClientRect().bottom-innerHeight+12,$('.month-box').offsetTop));
    return;
   }
   case 'today':month=today();day='';break;
   case 'month':day='';break;
   case 'recordsHere':exactSpecies='';filter='';showOnly=false;go('journal');return Studio.act('records');
   case 'storage':closeSheet();return go('storage');
   case 'device':{
    const version=(navigator.userAgent.match(/Chrome\/([0-9.]+)/)||[])[1];
    const info=['羽迹 Android 0.5.43','窗口 '+innerWidth+' × '+innerHeight,'像素比 '+devicePixelRatio,
     'WebView '+(version||'未知'),data.dark?'深色模式':'浅色模式',Motion.less()?'减少动效':'标准动效'].join(' · ');
    sheet('设备与版本','可将下方信息复制给开发者。不会自动发送。','<p id="screen-info">'+esc(info)+'</p>'+btn('lib:copyDevice','复制设备信息','primary top')+btn('fs:device','设备与权限','secondary top'));return;
   }
   case 'copyDevice':if(native.copyText)native.copyText($('#screen-info').textContent);else toast('当前无法复制');return;
   case 'help':return go('help');
   case 'tidy':return sheet('清理分享图片？','未被其他应用接收的图片将无法继续分享。已保存的观察和手帐不受影响。',btn('lib:confirmed','确认清理'));
   case 'confirmed':closeSheet();native.clearExports();render();return toast(sizes()&&sizes().exports===0?'已清理临时图片':'请重新检查空间');
  }
  render();
 }
 return {comparePicked,week,calendar,birdList,enterList,compare,storage,help,act,bind};
})();
