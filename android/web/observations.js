'use strict';
// The local notebook and the account library are separate. A save creates a
// private snapshot. A public submission always passes through a server preview.
const CloudRecords=(()=>{
 const enabled=()=>SocialUI.nativeAccount();
 const idOK=id=>/^obs_[a-f0-9]{32}$/.test(id);
 const activePage=FieldPages.current;
 const versioned=r=>!!r&&/^[a-f0-9]{64}$/.test(r.editVersion);
 const dated=r=>typeof r.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(r.date)&&r.date<=Creek.today()&&
  Number.isFinite(Date.parse(r.date))&&new Date(r.date).toISOString().slice(0,10)===r.date;
 const live=f=>f.el.isConnected&&activePage()===f&&f.owner===SocialUI.memberId();
 const localPhoto=r=>/^local\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(r.photo);
 const call=(f,op,args)=>SocialUI.call(op,{...args,owner:f.owner});
 const control=(op,text,ico,alt=false)=>btn('obs:'+op,text,alt?'secondary':'primary',ico);
 const more=(op,title,hint,ico)=>'<div class="field-rowbox field-lines">'+row('obs:'+op,title,hint,ico)+'</div>';
 const box=text=>'<div class="obs-box'+(text.startsWith('<label')?' obs-options':'')+'">'+text+'</div>';
 const status='<p class="obs-state" role="status" aria-live="polite"></p>';
 const label=d=>d.speciesName||'待鉴定观察';
 const species=r=>BirdIndex.find(r.latin)||BirdIndex.find(r.name);
 const photoURL=r=>r.media&&idOK(r.id)?'api/api/v2/observations/'+r.id+'/photo':'';
 const choice=(id,title,hint='',on=false)=>'<label class="obs-check"><span>'+esc(title)+(hint?'<small>'+esc(hint)+'</small>':'')+'</span><input type="checkbox" name="'+id+'"'+(on?' checked':'')+'></label>';
 const checked=(f,id)=>{const e=f.body.querySelector('input[name="'+id+'"]');return !!e&&e.checked;};
 function pageFor(title){
  const f=FieldPages.push(title,'obs-page',circle('obs:close','cross','关闭'));
  f.owner=SocialUI.memberId();
  f.back=()=>{
   if(f.pending){toast('请求正在处理中，请稍候');return true;}
   if(!f.dirty)return false;
   sheet('放弃这次编辑？','返回后将清除未提交的文字和选项。',control('discard','放弃并返回','back',true));
   return true;
  };
  return f;
 }
 function paint(f,html){
  f.body.innerHTML=html+status;f.body.scrollTop=0;
  f.body.querySelectorAll('img').forEach(img=>img.onerror=()=>{img.replaceWith(document.createTextNode('照片暂时无法显示'));});
 }
 function message(f,text){f.body.querySelector('.obs-state').textContent=text;}
 async function job(f,label,fn){
  if(!live(f)||f.pending)return;
  f.pending=true;message(f,label);
  const controls=[...f.body.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled)')];
  controls.forEach(el=>el.disabled=true);
  try{await fn();}
  catch(code){
   if(live(f)){
    const reason=code===422&&f.map?'地点或鸟种暂不支持公开，请改发讨论或检查内容。':SocialUI.errorText(code);
    message(f,reason);toast(reason);
   }
  }finally{
   f.pending=false;
   controls.forEach(el=>el.disabled=false);
  }
 }
 function entry(){return enabled()?row('obs:library','云端观察','仅自己可见 · 按条选择公开','lock'):'';}
 function saveLink(r){
  if(!r||!enabled())return '';
  return more('save','保存到云端观察','挑选内容，保存为私人副本','lock');
 }
 function sighting(v){
  if(!enabled())return '';
  if(v.cloud&&idOK(v.key))return row('obs:fromMap','选择公开内容','预览地图鸟讯或讨论','share');
  if(v.external&&/^gbif_[0-9]{1,20}$/.test(v.key))return row('obs:cite','引用这条鸟讯发讨论','保留外部记录来源','chat');
  return '';
 }
 const summary=(name,detail,src)=>'<div class="obs-summary">'+(src?'<img src="'+esc(src)+'" alt="">':icon('leaf',25))+'<div><h2>'+esc(name)+'</h2><small>'+esc(detail)+'</small></div></div>';
 function save(r){
  if(!r)return;
  const f=pageFor('保存私人副本'),b=species(r),known=b&&BirdIndex.remote(b.id);
  f.local=r;f.species=known?b.id:null;
  paint(f,summary(known?b.name:'待鉴定观察',r.date,localPhoto(r)?r.photo:'')+
   '<p>日期与'+(known?'已确认的鸟种':'待鉴定标记')+'会保存到当前账号。你还想保留什么？</p>'+
   box((localPhoto(r)?choice('image','观察照片','重新编码后上传，不附带原始定位信息'):'')+
    (r.note?choice('note','观察笔记',r.note.slice(0,64)+(r.note.length>64?'…':'')):'')+
    (r.place||r.point?choice('place','观察地点',[r.place,r.point?'包含坐标':''].filter(Boolean).join(' · ')):'') )+
   '<small>本机原稿保持不变。每次确认将新建一份副本。</small>'+
   control('confirmSave','保存私人副本','lock'));
 }
 async function confirmSave(f){
  const r=f.local;
  if(!r)return;
  const options=['image','note','place'].map(k=>checked(f,k));
  if(options[1]&&r.note.length>2000)return toast('笔记超过 2000 字，请缩短或取消勾选');
  if(options[2]&&(r.place||'').length>100)return toast('地点超过 100 字，请缩短或取消勾选');
  const signature=JSON.stringify(options);
  if(signature!==f.signature){f.signature=signature;f.reference=SocialUI.ref();}
  return job(f,'正在保存私人副本…',async()=>{
   const data={reference:f.reference,date:r.date};
   if(f.species)data.species=f.species;
   if(options[1])data.note=r.note;
   if(options[2]){
    if(r.point)data.point=r.point;
    if(r.place)data.place=r.place;
   }
   if(options[0]){
    if(!f.media)f.media=(await call(f,'observationPhoto',{photo:r.photo})).id;
    if(!live(f))return;
    if(!/^[0-9a-f]{64}$/.test(f.media))throw 422;
    data.media=f.media;
   }
   const saved=await call(f,'saveObservation',data);
   if(!live(f))return;
   if(!idOK(saved.id))throw 422;
   f.local=null;
   f.record={...data,id:saved.id,speciesName:f.species?r.name:'待鉴定观察'};
   f.el.querySelector('.field-title b').textContent='已保存到云端';
   paint(f,summary(label(f.record),r.date,options[0]?r.photo:'')+
    box('<h3>只有你能查看</h3><p>此副本与本机原稿分开保存。公开前可以先核对每项内容。</p>')+
    control('publish','选择公开内容','share')+control('library','查看云端观察','journal',true));
  });
 }
 function library(){
  const f=pageFor('云端观察');
  f.rows=[];f.offset=0;f.library=true;
  paint(f,'<p>只有你能查看。点开一条可编辑、定位或选择公开内容。</p>'+
   '<div class="obs-transfer">'+(records().length?control('batch','批量上传','share',true):'')+
   control('pull','取回本机','toDevice',true)+'</div><div class="obs-list field-lines"></div>'+control('more','读取记录','refresh',true));
  f.body.querySelector('[data-act="obs:pull"]').disabled=true;
  load(f);
 }
 function load(f){
  if(!f.library)return;
  return job(f,'正在读取云端观察…',async()=>{
   const res=await call(f,'observationLibrary',{offset:f.offset});
   if(!live(f))return;
   const list=f.body.querySelector('.obs-list'),next=f.body.querySelector('[data-act="obs:more"]');
   const ids=new Set(f.rows.map(r=>r.id));
   let html='';
   for(const r of res.items){
    if(!idOK(r.id)||ids.has(r.id))continue;
    ids.add(r.id);
    html+=row('obs:view,'+f.rows.length,label(r),[r.date,r.place].filter(Boolean).join(' · ')||'私人观察','leaf',photoURL(r));
    f.rows.push(r);
   }
   f.offset+=res.items.length;
   f.body.querySelector('[data-act="obs:pull"]').disabled=!f.rows.length;
   if(html)list.insertAdjacentHTML('beforeend',html);
   next.hidden=res.items.length<40;
   next.querySelector('span').textContent='加载更多';
   if(!f.rows.length)list.innerHTML=empty('lock','还没有云端观察','打开本机的观察详情，选择「保存到云端观察」。');
   message(f,f.rows.length?'已读取 '+f.rows.length+' 条':'');
  });
 }
 function point(r){
  const v=r.point||r.mapPoint;
  if(!v)return null;
  const a=Array.isArray(v)?v:[v.latitude,v.longitude];
  if(!a.every(Number.isFinite))return null;
  return v.system==='GCJ-02'||!r.point?Atlas.inverse(a):a;
 }
 function batch(parent){
  const f=pageFor('批量保存');
  const rows=records().filter(r=>r.id&&r.date).map(r=>{
   const b=species(r),known=b&&BirdIndex.remote(b.id);
   const entry={localId:String(r.id),date:r.date};
   if(known)entry.species=b.id;
   return {entry,title:known?b.name:'待鉴定观察',local:r.name};
  });
  if(!rows.length){paint(f,empty('leaf','没有可保存的观察','请先添加有日期的本机记录。'));return;}
  f.entries=rows;f.parent=parent;
  paint(f,'<p>仅保存所选记录的日期和鸟种。照片、笔记和地点留在本机。每次最多 20 条。</p>'+
   '<div class="obs-box obs-picker">'+rows.map((v,i)=>choice('r'+i,v.title,v.entry.date+(!v.entry.species&&v.local?' · 本机名称 '+v.local:''))).join('')+'</div>'+
   '<small>同一批记录重复提交不会覆盖云端修改。单条另存的副本与批量保存分开保留。</small>'+
   control('import','选择记录','lock')+control('stop','处理完当前一条后停止','cross',true));
  const action=k=>f.body.querySelector('[data-act="obs:'+k+'"]');
  const picks=[...f.body.querySelectorAll('input')];
  const start=action('import'),stop=action('stop');
  stop.hidden=true;
  f.selection=()=>rows.filter((_,i)=>picks[i].checked);
  f.body.onchange=()=>{
   const n=f.selection().length;
   start.disabled=!n||n>20;
   start.querySelector('span').textContent=n>20?'最多选择 20 条':n?'保存 '+n+' 条私人观察':'请选择记录';
   f.dirty=!!n;
  };
  f.body.onchange();
  f.run=async()=>{
   const list=f.selection();
   if(!list.length||list.length>20||f.pending)return;
   f.stopping=false;f.pending=true;
   start.hidden=true;stop.hidden=false;stop.disabled=false;
   picks.forEach(x=>x.disabled=true);
   let ok=0,failed=0,explanation='';
   try{
    for(const item of list){
     if(!live(f)||f.stopping)break;
     message(f,'正在保存 '+(ok+failed+1)+' / '+list.length);
     try{
      const res=await call(f,'batchObservation',item.entry);
      if(!live(f))return;
      if(!idOK(res.id))throw 422;
      ok++;
      const pick=picks[rows.indexOf(item)];
      pick.checked=false;pick.closest('label').hidden=true;item.done=true;
     }catch(code){
      failed++;
      explanation=code===409?'记录已在云端修改，请打开云端观察核对。':SocialUI.errorText(code);
      if(![409,422].includes(code))break;
     }
    }
   }finally{
    f.pending=false;
    if(live(f)){
     picks.forEach((x,i)=>x.disabled=!!rows[i].done);
     if(ok)parent.resume=()=>{parent.resume=null;reload(parent);};
     if(ok===list.length){
      f.dirty=false;FieldPages.pop();toast('已保存 '+ok+' 条私人观察');
     }else{
      start.hidden=false;stop.hidden=true;f.body.onchange();
      message(f,'已保存 '+ok+' 条，余下 '+(list.length-ok)+' 条仍选中。'+explanation);
     }
    }
   }
  };
 }
 function reload(f){
  f.body.querySelector('[data-act="obs:pull"]').disabled=true;
  f.rows=[];f.offset=0;
  f.body.querySelector('.obs-list').replaceChildren();
  f.body.querySelector('[data-act="obs:more"]').hidden=false;
  f.body.scrollTop=0;load(f);
 }
 function revise(parent){
  const r=parent.record,f=pageFor('编辑私人观察');
  paint(f,summary(label(r),r.date,photoURL(r))+
   '<label class="obs-copy">地点名称<input name="place" maxlength="100" placeholder="选填"></label>'+
   '<label class="obs-copy">观察笔记<textarea name="note" rows="4" maxlength="2000" placeholder="写下观察到的细节"></textarea></label>'+
   '<small class="obs-count"></small><p>仅修改此私人副本的文字。照片与坐标保留，本机记录和已发布的内容保持原样。</p>'+
   control('update','保存修改','lock'));
  const place=f.body.querySelector('input'),note=f.body.querySelector('textarea'),submit=f.body.querySelector('[data-act="obs:update"]');
  place.value=r.place||'';note.value=r.note||'';
  f.body.oninput=()=>{
   f.dirty=place.value!==(r.place||'')||note.value!==(r.note||'');
   submit.disabled=!f.dirty;f.body.querySelector('.obs-count').textContent=note.value.length+' / 2000';
  };
  f.body.oninput();
  f.run=()=>job(f,'正在核对云端原稿…',async()=>{
   const fields={note:note.value.trim(),place:place.value.trim()};
   const args={...fields,id:r.id,reference:r.reference,offset:parent.offset,beforeNote:r.note||'',beforePlace:r.place||''};
   if(versioned(r))args.editVersion=r.editVersion;
   let result;
   try{result=await call(f,'editObservation',args);}
   catch(code){
    if(code!==409)throw code;
    if(live(f))message(f,'云端记录已变化。请先复制需要保留的文字，然后重新打开云端观察。');
    return;
   }
   if(!live(f))return;
   if(result.id!==r.id)throw 409;
   if(versioned(r)){
    if(!versioned(result))throw 409;
    r.editVersion=result.editVersion;
   }
   Object.assign(r,fields);f.dirty=false;
   FieldPages.pop();drawRecord(parent);
   const hint=parent.origin.body.querySelector('[data-act="obs:view,'+parent.index+'"] small');
   if(hint)hint.textContent=[r.date,r.place].filter(Boolean).join(' · ')||'私人观察';
   toast('私人观察已更新');
  });
 }
 function view(r,origin,index){
  if(!r||!idOK(r.id))return;
  const f=pageFor('私人观察');f.record=r;
  f.origin=origin;f.index=index;f.offset=40*Math.floor(index/40);drawRecord(f);
 }
 function drawRecord(f){
  const r=f.record,src=photoURL(r);
  paint(f,summary(label(r),[r.date,r.time,r.place].filter(Boolean).join(' · '))+
   (src?'<img class="obs-image" alt="观察照片" src="'+src+'">':'')+
   (r.note?box('<div class="wrap">'+esc(r.note)+'</div>'):'')+
   '<div class="obs-transfer">'+control('pull',byId(r.id)?'本机已有副本':'取回本机','toDevice',true)+
   (versioned(r)?btn('obs:remove','移除云端','obs-remove','bin'):'')+'</div>'+
   (versioned(r)||/^android-[a-f0-9]{32}$/.test(r.reference)?more('revise','编辑私人观察','修改地点名称与笔记','edit'):'')+
   (r.species?more('guide','查看鸟种图鉴',label(r),'leaf'):'')+
   (point(r)?more('map','定位这条观察',r.place||'私人位置','pin'):'')+
   control('publish','选择公开内容','share'));
 }
 // User-selected snapshots come back under their stable cloud IDs. A second
 // transfer never overwrites an edited local copy. A failed image is retryable.
 function pull(parent){
  const single=!!parent.record,all=single?[parent.record]:parent.rows;
  if(!all||!all.length)return;
  const f=pageFor('取回本机'),known=new Set(records().map(r=>r.id));
  const rows=all.filter(r=>idOK(r.id)&&dated(r)&&!known.has(r.id));
  const old=all.filter(r=>known.has(r.id)).length,undated=all.length-old-rows.length;
  const info=[old?'本机已有 '+old+' 条':'',undated?'日期缺失或无效 '+undated+' 条':''].filter(Boolean).join(' · ');
  if(!rows.length){
   paint(f,empty('toDevice','没有可新增的观察',info+'。本机修改会保留。'));return;
  }
  const options=(rows.some(r=>r.media)?choice('photos','附上照片','保存云端副本，可能使用移动流量',true):'')+
    (rows.some(r=>r.place||r.point)?choice('locations','附上地点与坐标','可能包含精确位置，默认不保存'):'');
  paint(f,'<p>保存为本机独立记录。退出账号后仍保留。不会覆盖同编号的记录。</p>'+
   (info?'<small>'+esc(info)+'，已跳过</small>':'')+
   (options?box(options):'')+
   (single?summary(label(rows[0]),rows[0].date,photoURL(rows[0])):
     '<div class="obs-picker obs-box obs-options">'+rows.map((r,i)=>choice('pull'+i,label(r),r.date+(r.media?' · 照片':''))).join('')+'</div>')+
   '<small class="obs-count"></small>'+control('collect','保存到本机','toDevice')+
   control('stop','完成当前一条后停止','cross',true));
  const start=f.body.querySelector('[data-act="obs:collect"]'),stop=f.body.querySelector('[data-act="obs:stop"]');
  const counter=f.body.querySelector('.obs-count');
  stop.hidden=true;f.entries=rows;
  const picks=rows.map((r,i)=>single?{checked:true}:f.body.querySelector('[name="pull'+i+'"]'));
  const selected=()=>rows.map((r,i)=>i).filter(i=>picks[i].checked&&!picks[i].disabled);
  function count(){
   const n=selected().length;
   counter.textContent=single?'仅保存上方选择的内容与观察文字':'已选 '+n+' 条 · 每次最多 20 条';
   start.disabled=n<1||n>20;start.querySelector('span').textContent=single?'保存到本机':'取回所选观察';
  }
  f.body.onchange=count;count();
  f.run=async()=>{
   const todo=selected();
   if(f.pending||!todo.length||todo.length>20||!live(f))return;
   const places=checked(f,'locations'),photos=checked(f,'photos');
   f.pending=true;f.stopping=false;
   start.hidden=true;stop.hidden=false;stop.disabled=false;
   const inputs=[...f.body.querySelectorAll('input:not(:disabled)')];inputs.forEach(b=>b.disabled=true);
   let done=0,failures=0;
   const completed=new Set();
   try{
    for(const i of todo){
     if(!live(f)||f.stopping)break;
     const r=rows[i];
     message(f,'正在取回 '+(done+failures+1)+' / '+todo.length);
     let media=null,stored=false;
     try{
      const entry=BirdIndex.find(r.species||'')||BirdIndex.find(r.speciesName||'');
      const record={...fresh(),id:r.id,date:r.date,name:String(label(r)).slice(0,120),
        latin:entry&&entry.scientific||'',note:String(r.note||'').slice(0,2000)};
      if(places){
       record.place=String(r.place||'').slice(0,100);
       const a=r.point&&point(r);
       if(a&&Math.abs(a[0])<=90&&Math.abs(a[1])<=180)record.point=a;
      }
      if(photos&&r.media){
       media=await call(f,'downloadObservation',{id:r.id,media:r.media});
       if(!localPhoto(media)||!Number.isInteger(media.width)||!Number.isInteger(media.height)||media.width<1||media.height<1)throw 422;
       record.photo=media.photo;record.width=media.width;record.height=media.height;
      }
      if(!live(f))return;
      if(byId(r.id)||!patch({records:[record,...records()]}))throw 409;
      stored=true;done++;completed.add(i);picks[i].checked=false;
     }catch(e){
      failures++;
      if(e===401||e===403||e===409)break;
     }finally{if(!stored&&media&&localPhoto(media))native.remove(media.photo);}
    }
   }finally{
    f.pending=false;
    if(live(f)){
     inputs.forEach(b=>b.disabled=false);
     completed.forEach(i=>{picks[i].disabled=true;});
     stop.hidden=true;start.hidden=false;count();
     if(selected().length===0&&rows.every((r,i)=>picks[i].disabled)){
      paint(f,empty('check','已取回本机','可在「我的观察」中查看。云端记录会保留。')+control('return','完成','back',true));
      f.afterPull=parent;
     }else message(f,'已取回 '+done+' 条'+(failures?' · '+failures+' 条未保存，请检查照片或刷新云端列表。':f.stopping?' · 已停止':''));
    }
   }
  };
 }
 function requestRemove(f){
  const r=f.record;
  if(!versioned(r)||!f.origin)return;
  sheet('移除这条云端观察？',label(r)+' · '+(r.date||'日期不详')+'。仅移除私人观察，无法撤销。已取回本机的副本不会更改。',
   btn('obs:erase','确认移除','danger','bin'));
  f.removeVersion=r.editVersion;
 }
 function erase(f){
  const r=f.record;
  if(!versioned(r)||f.removeVersion!==r.editVersion||!overlay.querySelector('[data-act="obs:erase"]'))return;
  closeSheet();f.removeVersion=null;
  return job(f,'正在移除…',async()=>{
   try{
    const result=await call(f,'removeObservation',{id:r.id,editVersion:r.editVersion});
    if(!result.ok)throw 409;
   }catch(err){
    if(err!==409)throw err;
    if(live(f))message(f,'记录已变化，或仍有关联的投稿或鉴定。请刷新列表或先处理关联内容。');
    return;
   }
   if(!live(f))return;
   FieldPages.pop();reload(f.origin);toast('已移除云端观察');
  });
 }
 function publication(d){
  const f=pageFor(d.external?'引用鸟讯':d.species?'发起鸟种讨论':'选择公开内容');
  const r=d.record||{},map=!!(r.species&&point(r)),linked=idOK(r.id);
  f.source=d;
  paint(f,summary(d.name||label(r),d.external?'来源将保留在讨论中':linked?'未选中的私人内容不会公开':'讨论将关联该鸟种',photoURL(r))+
   (map?box(choice('post','鸟友讨论','不包含定位',true)+choice('map','地图鸟讯','默认只显示约十公里范围')+
    '<div class="obs-location" hidden>'+choice('exact','公开所选位置','会公开地点名称与坐标，请避开巢址和敏感区域')+'</div>'):'')+
   '<label class="obs-copy">标题<input name="title" maxlength="100" placeholder="可选"></label>'+
   '<label class="obs-copy">正文<textarea rows="3" name="body" maxlength="2000" placeholder="'+(linked?'补充公开说明，私人笔记不会自动附上':'写下想和鸟友讨论的事')+'"></textarea></label>'+
   '<small class="obs-count">0 / 2000</small>'+
   box((linked&&!r.species?choice('help','请鸟友帮忙鉴定','开启讨论投票'):'')+
    (r.media?choice('photo','附上观察照片'):'')+
    (r.media&&r.camera&&Object.values(r.camera).some(Boolean)?choice('camera','附上拍摄参数','需要同时附上照片'):'')+
    (r.date?choice('date','附上观察日期',r.date):'')+
    choice('signed','显示我的昵称','默认匿名'))+
   '<details class="obs-tags"><summary>添加关联鸟种 · 最多 5 种</summary><div class="obs-chips"></div><input type="search" aria-label="搜索关联鸟种" placeholder="中文名或学名" maxlength="90"><div class="obs-matches"></div></details>'+
   control('preview','预览公开内容','image'));
  f.tags=[];
  const get=q=>f.body.querySelector(q),area=get('textarea'),search=get('[type=search]');
  f.match=()=>{
   const items=search.value.trim()?BirdIndex.match(search.value,12).filter(b=>BirdIndex.remote(b.id)&&!f.tags.some(t=>t.id===b.id)).slice(0,5):[];
   f.matches=items;
   get('.obs-matches').innerHTML=items.map((b,i)=>row('obs:tag,'+i,b.name,b.scientific,'plus')).join('')||
    (search.value.trim()?'<small>本机图鉴中没有其他匹配项</small>':'');
   get('.obs-chips').innerHTML=f.tags.map((b,i)=>control('remove,'+i,b.name,'cross',true)).join('');
  };
  f.body.oninput=e=>{
   f.dirty=true;
   if(e.target===area){
    get('.obs-count').textContent=area.value.length+' / 2000';
   }else if(e.target===search)f.match();
  };
  f.body.onchange=()=>{
   f.dirty=true;
   if(map){
    get('.obs-location').hidden=!checked(f,'map');
    if(!checked(f,'map'))get('[name=exact]').checked=false;
    get('.obs-tags').hidden=!checked(f,'post');
   }
   if(get('[name=camera]')){
    get('[name=camera]').disabled=!checked(f,'photo');
    if(!checked(f,'photo'))get('[name=camera]').checked=false;
   }
  };
  if(get('[name=camera]'))get('[name=camera]').disabled=true;
 }
 function preview(f){
  const d=f.source,r=d.record||{},map=checked(f,'map'),post=!f.body.querySelector('[name=post]')||checked(f,'post');
  const a={map,post,title:f.body.querySelector('[name=title]').value.trim(),body:f.body.querySelector('textarea').value.trim()};
  if(!map&&!post)return toast('请至少选择一种发布方式');
  if(!a.body&&!idOK(r.id))return toast('请写下讨论内容');
  if(idOK(r.id))a.sighting=r.id;
  if(d.external)a.external=d.external;
  if(d.species)a.species=d.species;
  if(post)a.tags=f.tags.map(b=>b.id);
  for(const k of ['signed','help','photo','date','camera','exact'])a[k]=checked(f,k);
  f.map=map;
  return job(f,'正在生成预览…',async()=>{
   const out=await call(f,'previewObservation',a);
   if(!live(f))return;
   if(!/^preview_[a-f0-9]{32}$/.test(out.id)||!out.display||!!out.display.post!==post||!!out.display.map!==map)throw 422;
   // A server returning extra fields must not silently widen the chosen scope.
   for(const key of ['map','post']){
    const row=out.display[key];
    if(!row)continue;
    if((row.media&&!a.photo)||(row.date&&!a.date)||(row.camera&&!a.camera&&Object.values(row.camera).some(Boolean))||
       (key==='post'&&row.displayLocation)||(row.locationPrecision==='selected'&&!a.exact)||
       (!a.signed&&row.anonymous!==true)){
     message(f,'预览与所选的公开范围不一致。请重新选择后再试。');return;
    }
   }
   message(f,'');
   const g=pageFor('核对公开内容');
   g.preview=out.id;g.composer=f;
   const cards=['map','post'].filter(k=>out.display[k]).map(k=>{
    const v=out.display[k],loc=v.displayLocation;
    const xy=loc&&[loc.latitude,loc.longitude].every(Number.isFinite)?[loc.latitude.toFixed(5),loc.longitude.toFixed(5)].join('，'):'';
    return box('<small>'+esc([k==='map'?'地图鸟讯':'鸟友讨论',v.publicName,v.date].filter(Boolean).join(' · '))+'</small>'+
     '<h3>'+esc(v.title||v.speciesName||'鸟友分享')+'</h3><div class="wrap">'+esc(v.body||'')+'</div>'+
     (v.media&&photoURL(r)?'<img class="obs-image" src="'+photoURL(r)+'" alt="公开照片">':'')+
     (loc?'<p>'+esc([v.placeName,xy].filter(Boolean).join(' · '))+'</p>':'')+
     (v.identificationHelp?'<p>允许鸟友投票鉴定</p>':'')+
     (v.camera&&Object.values(v.camera).some(Boolean)?'<p>拍摄参数 · '+esc(Object.values(v.camera).filter(Boolean).join(' / '))+'</p>':'')+
     (v.sourceRecord?'<p>引用外部鸟讯 · '+esc(v.sourceRecord)+'</p>':'')+
     (v.speciesTags&&v.speciesTags.length?'<p>'+esc(v.speciesTags.map(t=>t.name||t.id).join(' · '))+'</p>':''));
   }).join('');
   paint(g,cards+'<p>确认后提交审核。请检查照片、地名和正文中是否包含私人信息。</p>'+
    control('submit','确认提交审核','share')+control('edit','返回修改','edit',true));
  });
 }
 function submit(f){
  if(!f.preview)return;
  return job(f,'正在提交…',async()=>{
   const res=await call(f,'publishObservation',{preview:f.preview});
   if(!live(f))return;
   f.preview=null;f.composer.dirty=false;
   FieldPages.pop();FieldPages.pop();
   const done=pageFor('已提交审核');
   paint(done,box('<h3>'+esc((res.items||[]).map(v=>v.channel==='map'?'地图鸟讯':'鸟友讨论').join(' · '))+'</h3><p>可在「我的发布」跟踪审核状态。</p>')+
    control('mine','查看我的发布','list')+control('return','返回','back',true));
  });
 }
 const review=r=>({approved:'已公开',pending:'审核中',rejected:'未通过',withdrawn:'已撤回'}[r.status]||'未公开');
 function mapCard(r,i){
  if(feedMode==='photos')return '';
  return '<article class="feed-entry obs-submission">'+row('so:myMap,'+i,r.title||r.speciesName||'地图鸟讯',
   ['地图鸟讯',review(r),r.placeName].filter(Boolean).join(' · '),'pin')+SocialUI.mineTools(r,i)+'</article>';
 }
 function submission(r){
  if(!r||r.channel!=='map')return;
  const f=pageFor('地图鸟讯');f.mapRow=Atlas.asRow(r);
  paint(f,summary(r.title||r.speciesName||'地图鸟讯',[review(r),r.date,r.placeName].filter(Boolean).join(' · '))+
   box('<div class="wrap">'+esc(r.body||r.speciesName||'地图鸟讯')+'</div>'+(r.reason?'<p>审核反馈 · '+esc(r.reason)+'</p>':''))+
   (f.mapRow?control('mapDetail','查看公开鸟讯','pin'):''));
 }
 function act(arg){
  const [cmd,i]=arg.split(','),f=activePage();
  if(cmd==='close'&&f){
   if(f.composer)return FieldPages.pop();
   if(f.back())return;
   return FieldPages.pop(true);
  }
  if(!enabled())return toast('请先使用账号登录');
  if(cmd==='library')return library();
  if(cmd==='save')return save(byId(current));
  if(cmd==='stop'&&f&&f.entries&&live(f)&&f.pending){
   f.stopping=true;f.body.querySelector('[data-act="obs:stop"]').disabled=true;
   return message(f,'处理完当前记录后停止');
  }
  if(!f||f.pending)return;
  if(cmd==='fromMap'&&f.v&&f.v.cloud){
   const v=f.v,r=v.r;
   return publication({record:{...r,id:v.key,point:v.p,species:r.speciesId||r.species,speciesName:v.name,date:v.date}});
  }
  if(cmd==='cite'&&f.v&&f.v.external)return publication({name:f.v.name,external:f.v.key});
  if(cmd==='topic'&&f.b)return publication({name:f.b.name,species:f.b.id});
  if(!live(f))return;
  switch(cmd){
   case 'more':return load(f);
   case 'view':return view(f.rows[+i],f,+i);
   case 'revise':return revise(f);
   case 'batch':return batch(f);
   case 'pull':return pull(f);
   case 'collect':return f.run();
   case 'return':FieldPages.pop();if(f.afterPull&&f.afterPull.record)drawRecord(f.afterPull);return;
   case 'remove':return requestRemove(f);
   case 'erase':return erase(f);
   case 'import':case 'update':return f.run();
   case 'confirmSave':return confirmSave(f);
   case 'publish':return publication({record:f.record});
   case 'guide':return FieldPages.bird(BirdIndex.find(f.record.species)||{name:label(f.record),id:f.record.species});
   case 'map':FieldPages.pop(true);return Atlas.browse(point(f.record),null,'cloud');
   case 'mapDetail':return FieldPages.record(f.mapRow,Atlas.photo(f.mapRow),true);
   case 'tag':if(f.tags.length>=5)return toast('最多关联 5 种鸟');f.tags.push(f.matches[+i]);f.dirty=true;return f.match();
   case 'remove':f.tags.splice(+i,1);f.dirty=true;return f.match();
   case 'preview':return preview(f);
   case 'edit':case 'return':return FieldPages.pop();
   case 'discard':closeSheet();return FieldPages.pop();
   case 'submit':return submit(f);
   case 'mine':FieldPages.pop(true);go('chat');return SocialUI.act('mine');
  }
 }
 return {act,entry,saveLink,mapCard,sighting,submission};
})();
