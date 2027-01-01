'use strict';
// Device preferences use a fixed action list. Imported data cannot introduce commands.
const Reed=(()=>{
 document.addEventListener('error',event=>{
  const img=event.target;
  if(img.tagName!=='IMG')return;
  if(img.closest('.received-cover'))img.parentNode.innerHTML=icon('leaf',30);
  else if(img.closest('#reed-import')){
   const hint=document.createElement('span');hint.textContent='图片暂不可用';img.replaceWith(hint);
  }
 },true);
 const extras=[['creek:trip','出行顾问','规划观鸟路线','pin'],['plan','出行清单','行程与准备','list'],
  ['bk:shelf','鸟友手帐','阅读与书签','inbook'],['guide','鸟种图鉴','查外形与鸣声','leaf'],
  ['stars','收藏鸟种','常看的鸟','mark'],['so:quiz','每日一题','识鸟练习','help'],
  ['quiz:open','林间五问','离线看图识鸟','leaf'],['trail:open','野外点数','快速记下鸟群','tally'],['move:open','从微信迁移','预览与合并','storage']];
 const faces=[['warbler.png','柳莺'],['avatar-bird-kingfisher.jpg','翠鸟'],['avatar-bird-egret.jpg','白鹭'],['avatar-bird-hoopoe.jpg','戴胜']];
 let choices=[],art=null;
 function shortcuts(defaults){
  choices=defaults.concat(extras);
  const keys=data.shortcuts;
  if(!Array.isArray(keys)||keys.length!==4||new Set(keys).size!==4)return defaults;
  const items=keys.map(k=>choices.find(row=>row[0]===k));
  return items.every(Boolean)?items:defaults;
 }
 function face(){return (faces[data.memoBird]||faces[0])[0];}
 function night(){
  return native.nightMode?native.nightMode():matchMedia('(prefers-color-scheme: dark)').matches;
 }
 function theme(){
  if(data.followSystem)data.dark=night();
 }
 function refreshTheme(){
  if(!data||!data.followSystem)return;
  theme();
  document.body.classList.toggle('dark',!!data.dark);Look.apply();
  if(native.appearance)native.appearance(!!data.dark);
  lastDark=!!data.dark;
  const toggle=$('[data-act="dark"]');if(toggle)toggle.setAttribute('aria-checked',String(lastDark));
 }
 const tick=(id,text,value)=>'<label class="book-split"><input type="checkbox" id="'+id+'" '+(value?'checked':'')+'>'+text+'</label>';
 function preferences(){
  const keys=Array.from(document.querySelectorAll('.field-desk-grid [data-act]'),el=>el.dataset.act);
  sheet('常用工具与外观','偏好仅存本机。长按「我的」中的常用工具也可以调整顺序。',
   '<div class="reed-options"><h3>我的常用工具</h3><div class="creek-pair">'+keys.map((v,i)=>'<label>位置 '+(i+1)+'<select class="reed-choice">'+choices.map(([id,title])=>'<option value="'+id+'" '+(id===v?'selected':'')+'>'+title+'</option>').join('')+'</select></label>').join('')+
   '</div><h3>随手记</h3>'+tick('reed-enabled','显示悬浮鸟',data.floatMemo)+
   '<div class="reed-faces">'+faces.map(([image,title],i)=>'<label><input type="radio" name="reed-face" value="'+i+'" '+(image===face()?'checked':'')+'><img src="'+image+'" alt=""><span>'+title+'</span></label>').join('')+'</div>'+
   '<label>图案大小<input type="range" id="reed-size" min="65" max="110" value="'+(+data.memoSize||100)+'"></label>'+
   tick('reed-motion','轻微摆动（减少动态效果时停用）',data.memoMotion)+tick('reed-reset','移回右侧默认位置',false)+
   '<h3>外观与反馈</h3>'+tick('reed-ticks','点数与操作振感（跟随系统）',!data.noTicks)+tick('reed-theme','深浅色跟随系统',data.followSystem)+
   '<label>日历封面<select id="reed-source">'+[['auto','本月记录优先，空月用图鉴'],['guide','每月图鉴照片'],['local','仅本月观察'],['none','隐藏封面']].map(([k,v])=>'<option value="'+k+'" '+(data.monthSource===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label></div>'+
   btn('reed:save','保存偏好','primary top')+btn('reed:reset','恢复默认四项','secondary top'));
  const size=$('#reed-size');size.oninput=()=>$('.reed-faces').style.setProperty('--reed-scale',size.value/100);size.oninput();
  const items=Array.from(overlay.querySelectorAll('.reed-choice'));
  items.forEach((el,i)=>el.onchange=()=>{
   const j=keys.indexOf(el.value);
   if(j>=0&&j!==i){keys[j]=keys[i];items[j].value=keys[i];}
   keys[i]=el.value;
  });
 }
 function save(){
  const shortcuts=Array.from(overlay.querySelectorAll('.reed-choice'),el=>el.value);
  if(shortcuts.length!==4||new Set(shortcuts).size!==4)return toast('请选 4 个不同的工具');
  const prefs={shortcuts,noTicks:!$('#reed-ticks').checked,floatMemo:$('#reed-enabled').checked,memoBird:+$('input[name="reed-face"]:checked').value,
   memoMotion:$('#reed-motion').checked,memoSize:+$('#reed-size').value,monthSource:$('#reed-source').value,
   followSystem:$('#reed-theme').checked};
  if(prefs.followSystem)prefs.dark=night();
  if($('#reed-reset').checked)prefs.memoPosition=null;
  if(patch(prefs)){closeSheet();render(scrollY);toast('偏好已保存');}
 }
 function calendar(month,rows,stats,heading){
  const preference=data.monthSource||'auto';
  if(preference==='none')return '';
  const mine=rows.filter(r=>r.photo).map(r=>({name:r.name,src:r.photo,position:'50% 50%',source:'来自本机观察'}));
  const guide=HomeCover.cards().filter(c=>birds[c.index]?.[4]?.image?.src===c.src);
  const local=preference!=='guide'&&mine.length>0;
  const list=local?mine:preference==='local'?[]:guide;
  if(!list.length)return '';
  const key=(local?'m':'g')+month;
  const index=(data.monthPicks?.[key]??(local?0:Number(month.slice(0,4))*12+Number(month.slice(5))))%list.length;
  const c=list[index],credit=local?null:birds[c.index][4].image;
  art={key,index,count:list.length,credit,c};
  return '<section class="reed-cover"><img decoding="async" src="'+esc(tileSource(c.src))+'" style="object-position:'+c.position+'" alt="">'+
   '<div><small>'+esc(heading)+' · '+esc(stats)+'</small><b>'+esc(c.name||'本月相遇')+'</b></div>'+
   '<aside>'+(list.length>1?circle('reed:next','cycleBird','换一张月历照片'):'')+
   (credit?circle('reed:credit','leaf','查看照片出处'):'<small>本机观察</small>')+'</aside></section>';
 }
 function act(key){
  if(key==='preferences')return preferences();
  if(key==='save')return save();
  if(key==='reset')return overlay.querySelectorAll('.reed-choice').forEach((el,i)=>{el.selectedIndex=i;el.onchange();});
  if(key==='next'&&page==='calendar'&&art){
   const picks={...data.monthPicks};delete picks[art.key];picks[art.key]=(art.index+1)%art.count;
   while(Object.keys(picks).length>120)delete picks[Object.keys(picks)[0]];
   if(patch({monthPicks:picks}))render(scrollY);return;
  }
  if(key==='credit'&&art?.credit){
   const a=art.credit;
   return sheet(art.c.name,art.c.latin,'<img class="reed-print" alt="" src="'+esc(art.c.src)+'"><p>'+
    esc([a.credit,a.provider,a.license,a.modification].filter(Boolean).join(' · '))+'</p><small>'+esc([a.sourceUrl,a.licenseUrl].filter(Boolean).join(' · '))+'</small>'+btn('reed:copy','复制出处','secondary top'));
  }
  if(key==='copy'&&art?.credit){const a=art.credit;native.copyText([art.c.name,a.credit,a.license,a.sourceUrl,a.licenseUrl].filter(Boolean).join(' · '));toast('已复制照片出处');}
 }
 return {act,shortcuts,calendar,face,theme,refreshTheme};
})();
