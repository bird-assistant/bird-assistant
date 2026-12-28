'use strict';
// Anonymous, 40 records per page, as on the mini-program's field hub.
// Query, source and view are local. No GPS permission or street layer needed.
const ExternalFeed=(()=>{
 const size=40;
 function enter(consent=false){
  if(!online&&!consent)return sheet('查看外部鸟讯','从羽迹读取公开记录及其可用照片。搜索词留在本机，无需定位或登录。',btn('wild:allow','联网读取','primary'));
  if(!online){native.permission(true);online=true;}
  closeSheet();
  const f=FieldPages.push('外部鸟讯','wild-feed',circle('wild:map','pin','地图查看外部鸟讯'));
  const state=f.wild={page:0,query:'',source:'',photos:false,view:'gallery',items:[],shown:[],busy:false,next:false};
  f.body.innerHTML='<div class="wild-summary"></div>'+
   '<div class="wild-filter"><label>'+icon('search',18)+'<input type="search" aria-label="在本页搜索鸟名、地点或来源" maxlength="100" placeholder="在本页找鸟名、地点或来源"></label>'+
   '<div class="wild-options"><select aria-label="筛选鸟讯来源"></select><button class="wild-photos" data-act="wild:photos" aria-pressed="false">'+icon('image',17)+'只看有图</button>'+
   '<div class="wild-display">'+['gallery','timeline'].map((v,i)=>'<button data-act="wild:view,'+v+'" aria-pressed="'+(!i)+'" aria-label="'+(i?'按日期浏览':'双列照片')+'">'+icon(i?'list':'grid',19)+'</button>').join('')+'</div></div></div>'+
   '<div class="wild-status" role="status"></div><div class="wild-results"></div><div class="wild-pages"></div>';
  const el=s=>f.body.querySelector(s);
  const filter=el('.wild-filter'),summary=el('.wild-summary'),status=el('.wild-status');
  const list=el('.wild-results'),nav=el('.wild-pages'),input=el('input'),select=el('select');
  function picture(v){
   const src=Atlas.photo(v),p=v.r.sourcePhoto||{};
   return '<span class="wild-frame">'+(src?'<img alt="'+esc([p.credit,p.license].filter(Boolean).join(' · '))+'" loading="lazy" decoding="async" src="'+esc(src)+'">':'')+
    '<span class="wild-empty"'+(src?' hidden':'')+'>'+icon('leaf',23)+'<small>'+(src?'加载失败':'无公开照片')+'</small></span></span>';
  }
  list.addEventListener('error',e=>{
   if(e.target.tagName!=='IMG')return;
   e.target.nextElementSibling.hidden=false;e.target.remove();
  },true);
  function card(v,i){
   const d=v.r,place=v.place||d.precisionLabel||'区域未注明';
   return '<button class="wild-tile" data-act="wild:record,'+i+'">'+picture(v)+
    '<span class="wild-caption"><b>'+esc(v.name)+'</b><small>'+esc(place+(state.view==='gallery'?' · '+(v.date||'日期未知'):''))+'</small>'+
    '<small>'+esc(d.source||'未注明来源')+'</small></span></button>';
  }
  function refresh(options={}){
   const result=FieldKit.externalExplore(state.items,state.source,state.query,state.photos);
   if(options.page){
    select.innerHTML='<option value="">全部来源</option>'+result.sources.map(s=>'<option value="'+esc(s.name)+'">'+esc(s.name)+' · '+s.count+'</option>').join('');
    select.value=state.source;
   }
   const gallery=state.view==='gallery';
   state.shown=result.shown.map(Atlas.asRow).filter(Boolean);
   const species=new Set(state.shown.map(v=>v.r.speciesId||v.r.speciesName).filter(Boolean)).size;
   summary.innerHTML='<div><strong>第 '+(state.page+1)+' 页</strong><small>显示 '+state.shown.length+' / '+state.items.length+' 条 · '+result.sources.length+' 个来源</small></div>'+
    '<div class="wild-total" aria-live="polite"><b>'+species+'</b> 种鸟</div>';
   el('.wild-photos').setAttribute('aria-pressed',String(state.photos));
   filter.querySelectorAll('.wild-display button').forEach((b,i)=>b.setAttribute('aria-pressed',String(gallery?i===0:i===1)));
   if(!state.shown.length){
    list.innerHTML=FieldPages.status(state.items.length?'本页没有符合筛选条件的记录。':'本页没有可显示的记录。')+(state.items.length?btn('wild:clear','清除筛选','secondary'):'');
   }else if(gallery){
    list.innerHTML='<div class="wild-gallery">'+state.shown.map(card).join('')+'</div>';
   }else{
    const byId=new Map(state.shown.map((v,i)=>[v.key,i]));
    list.innerHTML=result.days.map(day=>'<div class="wild-day"><h3>'+esc(day.day)+'</h3>'+day.items.map(r=>{
     const i=byId.get(r.id);return i==null?'':card(state.shown[i],i);
    }).join('')+'</div>').join('');
   }
   if(options.page)f.body.scrollTop=0;
   else if(f.body.scrollTop>summary.offsetHeight)f.body.scrollTop=summary.offsetHeight;
   if(options.move)FieldPages.motion(list,options.move);
   nav.innerHTML='<button data-act="wild:page,-1"'+(state.page===0?' disabled':'')+'>'+icon('back',17)+'上一页</button>'+
    '<span>第 '+(state.page+1)+' 页</span><button data-act="wild:page,1"'+(!state.next?' disabled':'')+'>下一页'+icon('right',17)+'</button>';
  }
  async function load(index){
   if(index<0||state.busy||!online)return;
   state.busy=true;
   const delta=index-state.page;
   if(!state.ready){filter.hidden=summary.hidden=true;}else if(delta)f.body.scrollTop=0;
   status.innerHTML=FieldPages.status('正在读取第 '+(index+1)+' 页…');
   nav.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{
    const response=await Atlas.read('external',{offset:index*size});
    if(!f.el.isConnected)return;
    const items=response.items.filter(r=>r&&/^gbif_[0-9]{1,20}$/.test(r.id)&&r.channel==='map'&&r.visibility==='public'&&r.status==='approved'&&Atlas.asRow(r));
    if(!items.length&&response.items.length)throw Error();
    if(index>0&&delta>0&&!items.length){
     state.next=false;refresh();status.innerHTML=FieldPages.status('已经到最后一页。');return;
    }
    Object.assign(state,{ready:true,items,page:index,next:!!response.hasMore&&!!items.length});
    if(!items.some(r=>(r.source||'未注明来源')===state.source))state.source='';
    status.innerHTML='';filter.hidden=summary.hidden=false;
    refresh({page:true,move:Math.sign(delta)});
   }catch{
    if(!f.el.isConnected)return;
    status.innerHTML=FieldPages.status('第 '+(index+1)+' 页暂时未能加载。')+btn('wild:retry,'+index,'重新加载','secondary','refresh');
    if(state.ready){refresh();f.body.scrollTop=0;}
   }finally{state.busy=false;}
  }
  select.onchange=()=>{state.source=select.value;refresh();};
  input.oninput=e=>{if(!e.isComposing){state.query=input.value;refresh();}};
  input.oncompositionend=()=>{state.query=input.value;refresh();};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)input.blur();};
  state.act=(cmd,value)=>{
   const i=Number(value);
   if(cmd==='map'){FieldPages.pop(true);return Atlas.browse(null,null,'external');}
   if(cmd==='retry')return load(i);
   if(cmd==='page'&&!state.busy&&(i<0||state.next))return load(state.page+i);
   if(cmd==='record'){
    const v=state.shown[i];
    if(v)return FieldPages.record(v,Atlas.photo(v),true,false,FieldPages.sequence(state.shown,v));
   }
   if(cmd==='view'&&state.view!==value){state.view=value;refresh({move:value==='gallery'?-1:1});}
   if(cmd==='photos'){state.photos=!state.photos;refresh();}
   if(cmd==='clear'){state.query=input.value=state.source=select.value='';state.photos=false;refresh();}
  };
  load(0);
 }
 function act(arg){
  const [kind,value]=arg.split(','),f=FieldPages.current();
  if(kind==='allow')return enter(true);
  if(f&&f.wild)f.wild.act(kind,value);
 }
 return {enter,act};
})();
