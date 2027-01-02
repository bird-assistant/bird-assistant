'use strict';
// A pending photo belongs to either the tray or the draft. Transfer ownership in one write.
const FieldSession=(()=>{
 const queue=()=>data.reviewQueue||[], limit=16;
 const pending=()=>records().filter(r=>r.photo&&r.name==='待辨认');
 let serial=Date.now()%1000000000,work=null,shownPending=20,notice='',checking=null;
 function fan(items){
  return '<span class="field-fan" aria-hidden="true">'+items.slice(0,3).map(src=>'<img decoding="async" alt="" src="'+esc(tileSource(src))+'">').join('')+'</span>';
 }
 function entry(){
  const items=queue(),n=items.length+pending().length;
  const faces=items.slice(0,3).map(x=>x.photo).concat(['mandarin-water.jpg','common-kingfisher.jpg']);
  return '<button data-act="fs:tray" class="field-tray">'+fan(faces)+'<span><b>批量识别'+(n?' · '+n+' 待核对':'')+'</b><small>'+
   (work?progress():'每次最多 8 张 · 本机处理')+'</small></span>'+icon('right',18)+'</button>';
 }
 function progress(){
  if(!work)return '';
  return work.record?'正在重新辨认…':!work.total?'选择相册照片…':'已处理 '+(work.done+work.bad)+' / '+work.total+' 张';
 }
 function defer(item){
  if(!item||!item.photo)return false;
  if(queue().some(q=>q.photo===item.photo)){toast('这张照片已在工作台');return false;}
  if(queue().length>=limit){toast('工作台已满，先核对一张照片再试');return false;}
  if(!patch({reviewQueue:queue().concat({...fresh(),...item})}))return false;
  update();return true;
 }
 function title(item){
  if(item.recovered)return '待恢复 · 点按重新识别';
  const best=item.ranks&&item.ranks[0];
  const bird=best&&birds[best[0]];
  return bird&&best[1]>=128?'候选 · '+bird[0]:'请核对画面';
 }
 function contents(){
  const list=queue(),left=Math.min(8,limit-list.length),unknown=pending();
  const content=list.map((item,i)=>'<div class="tray-line">'+row('fs:inspect,'+i,title(item),
   ((item.targets||[]).length?item.targets.length+' 个目标':'画面中央')+' · '+(item.date||'日期未知'),'',item.photo)+circle('fs:remove,'+i,'discard','移除第 '+(i+1)+' 张')+'</div>').join('');
  return (work?'<div class="tray-progress" role="status"><b>'+progress()+'</b>'+btn('fs:stop','停止','')+'</div>'+
   (work.total?'<progress aria-label="处理进度" max="'+work.total+'" value="'+(work.done+work.bad)+'"></progress>':''):
   left?btn('fs:add','选择照片 · 最多 '+left+' 张','primary top','image'):'<p>暂存已满，请先核对下方照片。</p>')+
   (notice?'<p role="status">'+esc(notice)+'</p>':'')+(data.draft?resume():'')+
   (list.length?section('本机暂存 · '+list.length)+'<div class="tray-list">'+content+'</div>':'')+
   (unknown.length?section('已保存 · 待辨认 '+unknown.length+' 张')+unknown.slice(0,shownPending).map((r,i)=>row('fs:again,'+i,'重新辨认', [r.date,r.place,r.note].filter(Boolean).join(' · ').slice(0,64),'',r.photo)).join('')+
    (unknown.length>shownPending?btn('fs:older','继续查看待辨认照片','secondary top'):''):'');
 }
 function show(){
  sheet('识别工作台','照片逐张处理，确认后才写入观察。暂存只留在本机，不随观察备份。','<div id="tray-items">'+contents()+'</div>');
 }
 function update(){
  const box=$('#tray-items');
  if(box)box.innerHTML=contents();
  const button=$('.field-tray');
  if(button)button.outerHTML=entry();
  const hint=$('.field-desk-grid [data-act="fs:tray"] small');
  if(hint)hint.textContent=queue().length?'待核对 '+queue().length+' 张':'批量识别与复核';
 }
 function begin(record){
  if(work)return;
  const left=Math.min(8,limit-queue().length);
  if(!record&&left<1)return;
  notice='';
  const id=++serial;
  work={id,total:record?1:0,done:0,bad:0,record,left};
  update();
  try{if(record)native.revisitPhoto(record.photo,id);else native.pickBatch(id,left);}
  catch(e){work=null;notice='无法打开照片，请重新选择。';update();}
 }
 function stop(msg){
  if(work)native.stopBatch(work.id);
  work=null;notice=msg;update();
 }
 function receive(raw){
  const {id,state,item,count}=JSON.parse(raw);
  if(!work||work.id!==id){
   if(item&&item.photo)Studio.release([item.photo]);
   return;
  }
  const w=work;
  if(state==='start')w.total=count;
  else if(state==='failed'&&w.record&&w.record.recovered){
   work=null;notice='未能重新识别，照片仍在工作台。请稍后重试。';update();return;
  }
  else if(state==='failed')w.bad++;
  else if(state==='item'){
   if(w.record){
    if(w.record.recovered&&queue().includes(w.record)){
     const n=w.record;
     if(n.photo!==item.photo){stop('照片已改变，请重新选择');return;}
     const freshItem={...n,...item};delete freshItem.recovered;
     const open=!!$('#tray-items')&&!busy&&!data.draft;
     const reviewQueue=open?queue().filter(x=>x!==n):queue().map(x=>x===n?freshItem:x);
     work=null;
     if(patch(open?{reviewQueue,draft:freshItem}:{reviewQueue})&&open){
      closeSheet();exactSpecies='';go('identify');
     }else update();
     return;
    }
    // Only open if this is still the same request, screen, record and draft state.
    if(!$('#tray-items')||busy||data.draft||byId(w.record.id)!==w.record||w.record.photo!==item.photo){
     work=null;notice='原观察未改动，可重新辨认。';update();return;
    }
    const d=Object.assign({},w.record,item,{name:'',latin:'',target:0,confirmedTargets:{}});
    work=null;
    if(!patch({draft:d})){update();return;}
    closeSheet();exactSpecies='';go('identify');return;
   }
   if(queue().some(q=>q.photo===item.photo))return;
   if(queue().length>=limit||!patch({reviewQueue:queue().concat(Object.assign(fresh(),item))})){
    Studio.release([item.photo]);return stop('暂存失败，已停止处理。请检查可用空间，之前存好的照片仍保留。');
   }
   w.done++;
  }else{
   notice=({limit:'请选择不超过 '+w.left+' 张照片。',unavailable:'无法打开系统选图，请使用单张识别。',invalid:'请从系统图库选择可读的照片。',cancel:'',
    done:w.bad?'已暂存 '+w.done+' 张，另有 '+w.bad+' 张无法处理，请检查文件或存储空间。':'已暂存 '+w.done+' 张，点照片核对鸟种。'})[state]||'';
   work=null;
   if(notice&&!$('#tray-items')&&page==='focus'&&!overlay.firstChild)toast(notice);
  }
  update();
 }
 function device(){
  let info={},perms={};
  try{info=JSON.parse(native.deviceInfo());}catch(e){}
  try{perms=JSON.parse(native.capturePermissions());}catch(e){}
  const free=Number.isFinite(info.space)?info.space<1073741824?Math.floor(info.space/1048576)+' MiB':(info.space/1073741824).toFixed(1)+' GiB':'未读取';
  const line=(k,s)=>'<div><span>'+k+'</span><b>'+esc(s)+'</b></div>';
  const status=p=>p===true?'已允许':p===false?'未允许':'未读取';
  return '<div class="device-status">'+line('羽迹',info.version||'0.5.44')+line('Android',info.android||'—')+
   line('WebView',info.webview||'—')+line('设备可用空间',free)+line('相机',status(perms.camera))+line('麦克风',status(perms.mic))+
   line('公开内容',online?'本次已允许':'离线')+line('识别暂存',queue().length+' 张')+'</div>'+
   (native.copyText?btn('fs:copyDevice','复制设备检查结果','secondary top','storage'):'')+
   (info.space<268435456?'<p>可用空间较少。建议先将重要资料另存到其他设备。</p>':'');
 }
 function refresh(){const el=$('#device-check');if(el)el.innerHTML=device();}
 window.addEventListener('focus',refresh);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
 function album(){
  const add=btn('photo:album','从相册添加','album-import','image');
  if(!records().some(r=>r.photo))return section('观察相册',add);
  return section('观察相册','<div class="record-tools">'+add+btn('lib:recordsHere','全部','','right')+'</div>')+
   '<div class="grove-filters">'+['最近','待辨认','有声音'].map((label,i)=>btn('fs:album,'+i,label,'chip')).join('')+
   '</div><div class="grove-album scroller"></div>';
 }
 function filter(i){
  const album=$('.grove-album');
  if(!album)return;
  const list=[];
  for(const r of records()){
   if(!r.photo||i===1&&r.name!=='待辨认'||i===2&&!r.sound&&!(r.clip&&r.clip.type==='audio'))continue;
   list.push(r);if(list.length>=9)break;
  }
  document.querySelectorAll('.grove-filters button').forEach((b,k)=>b.setAttribute('aria-pressed',k===i));
  album.innerHTML=list.length?list.map(r=>'<button data-act="open:'+esc(r.id)+'"><img loading="lazy" decoding="async" alt="" src="'+
   esc(tileSource(r.photo))+'"><b>'+esc(r.name||'待辨认')+'</b><small>'+esc(r.date||'')+'</small></button>').join(''):
   '<small>'+(i===1?'当前没有待辨认的照片。':'暂无附有录音的照片。')+'</small>';
  album.scrollLeft=0;
 }
 function act(arg){
  const [k,index]=arg.split(','),i=Number(index),item=queue()[i];
  if(k==='copyDevice'&&$('#device-check .device-status')){
   const info=Array.from(document.querySelectorAll('#device-check .device-status>div'),el=>Array.from(el.children,n=>n.textContent).join(' ')).join('\n');
   return native.copyText(info);
  }
  if(k==='keepNew')return PhotoIntake.keep();
  if(k==='album')return filter(i);
  if(k==='discuss'&&page==='record'){
   const r=byId(current);
   if(!r||!SocialUI.own())return;
   const owner=SocialUI.memberId(),unknown=r.name==='待辨认';
   const title=unknown?'想请大家帮忙辨认':r.name+' · 观察小记';
   const text=unknown?'想请教一下，这可能是哪一种鸟？':'这次观察到了'+r.name+'。';
   sheet('写成讨论草稿','仅带入下方文字。不会自动附加地点、日期、私人笔记或照片。可在编辑页继续使用 AI 帮写。',
    '<div class="panel"><b>'+esc(title)+'</b><p>'+esc(text)+'</p></div><button id="draft-observation" class="primary top">创建草稿</button>');
   $('#draft-observation').onclick=()=>{
    if(page==='record'&&r===byId(current)&&owner===SocialUI.memberId())SocialUI.fromNote('post',title.slice(0,100),text.slice(0,2000));
   };
   return;
  }
  if(k==='device'){
   return sheet('设备与权限','状态仅在本机读取。相册只访问你选中的照片。','<div id="device-check">'+device()+'</div>'+
    '<div class="pairs top">'+btn('fs:settings','系统设置','primary','lock')+btn('fs:refresh','重新检查','secondary','refresh')+'</div>'+
    row('lib:storage','本机存储','查看素材与备份','storage')+row('privacy','联网与隐私','','lock'));
  }
  if(k==='settings')return native.openAppSettings?native.openAppSettings():toast('请在设备的应用设置中查看羽迹权限。');
  if(k==='refresh'){refresh();return toast('已更新设备状态');}
  if(k==='tray'){shownPending=20;if(!work)notice='';return show();}
  if(k==='older'&&$('#tray-items')){shownPending+=20;return update();}
  if(k==='add')return begin(null);
  if(k==='stop')return stop('已停止，已暂存的照片仍保留。');
  if(k==='remove'&&item){
   checking=item;
   return sheet('移出暂存？','仅移除这一张待核对的副本。相册原片和已保存的记录都会保留。',
    btn('fs:confirm','移出暂存','danger top','discard')+btn('fs:tray','返回核对','secondary top'));
  }
  if(k==='confirm'){
   if(checking&&queue().includes(checking)&&patch({reviewQueue:queue().filter(x=>x!==checking)}))Studio.release([checking.photo]);
   checking=null;notice='';return show();
  }
  if(data.draft)return toast('请先完成或放弃上次的记录，再打开下一张。');
  if(k==='again'&&pending()[i]){
   if(work)return toast('请等待本批处理完成');
   return begin(pending()[i]);
  }
  if(k==='inspect'&&item){
   if(work&&work.record)return toast('请先等待重新辨认完成');
   if(item.recovered){
    if(work)return toast('请等待本批处理完成');
    return begin(item);
   }
   if(!patch({draft:item,reviewQueue:queue().filter(x=>x!==item)}))return;
   notice='';closeSheet();exactSpecies='';go('identify');
  }
 }
 return {entry,act,receive,queue,album,filter,defer};
})();
