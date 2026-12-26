'use strict';
// Web Mercator viewport in WGS84. Match backend/community_geo.py for public GCJ-02 points.
const Atlas=(()=>{
 const {sin,cos,sqrt,abs,PI}=Math,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=x=>((x%1)+1)%1,
 east=x=>wrap(x+.5)-.5;
 function gcj([lat,lon]){
  if(lon<72.004||lon>137.8347||lat<.8293||lat>55.8271)return [lat,lon];
  const x=lon-105,y=lat-35,wave=(20*sin(6*x*PI)+20*sin(2*x*PI))*2/3;
  let a=-100+2*x+3*y+.2*y*y+.1*x*y+.2*sqrt(abs(x))+wave+
   (20*sin(y*PI)+40*sin(y*PI/3)+160*sin(y*PI/12)+320*sin(y*PI/30))*2/3;
  let b=300+x+2*y+.1*x*x+.1*x*y+.1*sqrt(abs(x))+wave+
   (20*sin(x*PI)+40*sin(x*PI/3)+150*sin(x*PI/12)+300*sin(x*PI/30))*2/3;
  const e=.006693421622965943,r=lat*PI/180,f=1-e*sin(r)**2;
  return [lat+a*f*sqrt(f)*180/(6378245*(1-e)*PI),lon+b*sqrt(f)*180/(6378245*cos(r)*PI)];
 }
 function inverse(p){
  let q=p;
  for(let i=0;i<4;i++){const v=gcj(q);q=[q[0]+p[0]-v[0],q[1]+p[1]-v[1]];}
  return q;
 }
 const project=([a,b])=>[wrap(.5+b/360),.5-Math.asinh(Math.tan(clamp(a,-85.051128,85.051128)*PI/180))/(2*PI)];
 const unproject=([x,y])=>[Math.atan(Math.sinh(PI*(1-2*y)))*180/PI,360*wrap(x)-180];
 function distance(a,b){
  const [u,v]=a.map(n=>n*PI/180),[y,x]=b.map(n=>n*PI/180);
  return 12742*Math.asin(Math.min(1,sqrt(sin((y-u)/2)**2+cos(u)*cos(y)*sin((x-v)/2)**2)));
 }
 const good=p=>p&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&abs(p[0])<=90&&abs(p[1])<=180;
 const iconBtn=(a,img,label)=>'<button data-act="geo:'+a+'" aria-label="'+label+'" data-hint="'+label+'"><img alt="" src="geo-'+img+'.png"></button>';
 let center=null,z=12,rows=[],shown=[],picked=null,scope='all',period=0,q='',radius=0,here=null,accuracy=0;
 let open=1,mode='',streets=false,planDraft=null,waiting=false,stamp=0,tilesTimer,ignore=0,pinName='',wanted=null;
 let stage,w,h,ox,oy,width,base,top,bottom,west,area=[],filtering=false;
 const scale=()=>256*2**z;
 function xy(p){
  const v=project(p);return [ox+east(v[0]-center[0])*scale(),oy+(v[1]-center[1])*scale()];
 }
 function point(x,y){return unproject([center[0]+(x-ox)/scale(),clamp(center[1]+(y-oy)/scale(),0,1)]);}
 function collect(){
  const pub=((network.map||{}).items||[]).concat(area),ids=new Set();
  rows=[];
  for(const r of pub){
   const v=r.displayLocation,a=v&&[v.latitude,v.longitude];
   if(!good(a)||r.visibility==='private'||r.status&&r.status!=='approved')continue;
   const key=r.id||[r.speciesName,r.date,...a].join('_');
   if(ids.has(key))continue;
   ids.add(key);
   rows.push({key,p:v.system==='WGS84'||r.coordinateSystem==='WGS84'?a:inverse(a),name:r.speciesName||'待辨认',place:r.placeName||'',date:r.date||r.day||'',external:/^gbif_/i.test(key)||/gbif/i.test(r.source||''),r});
  }
  for(const r of records())if(good(r.point))rows.push({key:'mine_'+r.id,p:r.point,name:r.name,place:r.place,date:r.date,mine:true,r});
 }
 const marks=()=>data.siteMarks||[];
 function filterRows(){
  const since=new Date();since.setDate(since.getDate()-period+1);
  const start=new Date(+since-since.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const needle=q.toLowerCase().trim();
  shown=rows.filter(v=>(!needle||[v.name,v.place,v.r.source].join(' ').toLowerCase().includes(needle))&&
   (!period||v.date&&v.date>=start&&v.date<=dateNow())&&
   (scope==='all'||(scope==='mine'&&v.mine)||(scope==='community'&&!v.mine&&!v.external)||(scope==='external'&&v.external)||(scope==='saved'&&marks().includes(v.key)))&&
   (!radius||here&&distance(here,v.p)<=radius));
  if(here)shown.sort((a,b)=>distance(a.p,here)-distance(b.p,here));
  if(!shown.includes(picked))picked=shown.find(v=>picked&&picked.key===v.key)||shown[0]||null;
 }
 function layout(){
  if(!stage||!stage.isConnected)return;
  const r=stage.getBoundingClientRect();
  w=r.width;h=r.height;const side=$('.atlas-dock'),sr=side.getBoundingClientRect();
  width=sr.left-r.left>w*.34?sr.left-r.left:w;
  top=$('.atlas-head').offsetHeight+4;bottom=width===w?h-sr.height-4:h;
  ox=width/2;oy=(top+bottom)/2;west=0;
 }
 function fit(){
  layout();
  if(!shown.length){if(!center){center=project([39.997,116.3]);z=11;}return;}
  const [first]=project(shown[0].p);
  let l=0,r=0,u=1,d=0;
  for(const v of shown){
   const [x,y]=project(v.p),dx=east(x-first);
   l=Math.min(l,dx);r=Math.max(r,dx);u=Math.min(u,y);d=Math.max(d,y);
  }
  center=[wrap(first+(l+r)/2),(u+d)/2];
  z=clamp(Math.floor(Math.log2(Math.min(Math.max(width-124,64)/Math.max(r-l,1e-7),Math.max(bottom-top-130,48)/Math.max(d-u,1e-7))/256)),2,15);
  if(bottom-top<242&&bottom-top>=159)center[1]+=35/scale();
  else if(r-l>1e-7&&(r-l)*scale()>width-158)center[0]=wrap(center[0]+24/scale());
 }
 function streetLayer(){
  if(!stage||!stage.isConnected||!streets)return;
  const layer=$('.atlas-tiles'),n=2**z,sx=center[0]*scale()-ox,sy=center[1]*scale()-oy;
  const keep=new Set();
  for(let j=Math.max(0,Math.floor((sy+top-4)/256));j<Math.min(n,Math.ceil((sy+bottom+4)/256));j++){
   for(let i=Math.floor(sx/256);i<Math.ceil((sx+width)/256);i++){
    const key=z+'-'+i+'-'+j;
    let img=layer.querySelector('[data-key="'+key+'"]');
    if(!img){
     img=new Image();img.alt='';img.dataset.key=key;
     img.onerror=()=>{if(img.isConnected){img.hidden=true;$('.atlas-no').hidden=false;}};
     img.src='tiles/'+z+'/'+((i%n+n)%n)+'/'+j+'.png';layer.appendChild(img);
    }
    img.style.transform='translate('+Math.round(i*256-sx)+'px,'+Math.round(j*256-sy)+'px)';
    keep.add(img);
   }
  }
  Array.from(layer.children).forEach(el=>{if(!keep.has(el))el.remove();});
  $('.atlas-no').hidden=![...keep].some(img=>img.hidden);
  layer.style.transform='';base={x:center[0],y:center[1],z,ox,oy};
 }
 function draw(live=false){
  if(!stage||!stage.isConnected||!center)return;
  const pins=[],s=scale(),near=[];
  for(let i=0;i<shown.length;i++){
   const v=shown[i],[x,y]=xy(v.p);
   if(x<25||x>width-25||y<top+23||y>bottom-23)continue;
   if(y>bottom-57&&(x>width-150||x<90))continue;
   if(x>width-(bottom-top<242?167:77)&&y>bottom-(bottom-top<242?106:196)&&bottom-top>=159)continue;
   const g=pins.find(a=>Math.hypot(x-a.x,y-a.y)<49);
   if(g)g.ids.push(i);else pins.push({x,y,ids:[i]});
   near.push(v);
  }
  let html=pins.map(({x,y,ids})=>{
   const active=ids.includes(shown.indexOf(picked)),v=shown[ids[0]],count=ids.length;
   const style=active?'selected':v.mine?'personal':'';
   return '<button class="map-dot '+style+'" style="left:'+x+'px;top:'+y+'px" data-act="geo:pin,'+ids.join(',')+'" aria-label="'+esc((count>1?count+' 条鸟讯，':'')+v.name)+'" aria-pressed="'+active+'"><span><i></i><b>'+count+'</b></span></button>';
  }).join('');
  if(here){
   const [x,y]=xy(here);
   html+='<span class="geo-me" style="left:'+x+'px;top:'+y+'px">'+icon('pin',23,true)+'</span>';
  }
  const a=unproject(center);
  $('.atlas-pins').innerHTML=html;
  $('.atlas-coord').textContent=a.map(n=>n.toFixed(4)+'°').join('　');
  $('.atlas-grid').style.backgroundPosition=Math.round(ox-center[0]*s)+'px '+Math.round(oy-center[1]*s)+'px';
  const km=distance(point(ox,oy),point(ox+62,oy));
  $('.atlas-scale').textContent=km>=1?km.toFixed(km>10?0:1)+' km':Math.round(km*1000)+' m';
  const label=$('.view-total');if(label)label.textContent=near.length+' / '+shown.length;
  if(mode)$('.pick-cursor').style.cssText='left:'+ox+'px;top:'+oy+'px';
  if(streets){
   clearTimeout(tilesTimer);
   if(base){
    const ratio=2**(z-base.z);
    $('.atlas-tiles').style.transform='translate('+(ox-base.ox*ratio+east(base.x-center[0])*s)+'px,'+(oy-base.oy*ratio+(base.y-center[1])*s)+'px) scale('+ratio+')';
   }
   if(!live)tilesTimer=setTimeout(streetLayer,125);
  }
 }
 function subtitle(v){
  const km=here?distance(here,v.p):null;
  return [v.place||v.r.source,v.date,km===null?'':'约 '+(km<1?Math.round(km*1000)+' m':km.toFixed(1)+' km')].filter(Boolean).join(' · ');
 }
 function item(v){
  const ind=shown.indexOf(v),saved=marks().includes(v.key);
  const src=v.mine?v.r.photo:preview(v.r.image);
  return '<div class="atlas-item'+(v===picked?' picked':'')+'"><button data-act="geo:record,'+ind+'">'+
   '<img loading="lazy" class="'+(src?'':'stamp')+'" src="'+esc(src||'warbler.png')+'" alt=""><span><b>'+esc(v.name)+'</b><small>'+esc(subtitle(v)||'地点未标注')+'</small></span></button>'+
   circle('geo:save,'+ind,'mark',saved?'取消本机收藏':'收藏本条鸟讯',saved)+'</div>';
 }
 function dock(){
  const box=$('.atlas-dock');
  box.dataset.open=open;
  const expanded=open===2;
  const title=mode?(mode==='edit'?'选择观察点':'选择目的地'):q?'搜索结果':radius?'附近鸟讯':'可见鸟讯';
  const summary='<button class="dock-grip" data-act="geo:expand"><b>'+title+'</b><small class="view-total"></small>'+icon('right',18)+'</button>';
  const extras=(online?'':btn('geo:online','读公开鸟讯','','refresh'))+
   (online&&failed?btn('geo:retry','重试','','refresh'):'')+
   (online&&!pending?btn('geo:area','搜索此区域','','search'):'');
  box.innerHTML=summary+(mode?'<div class="pick-actions"><small>拖动地图对准中心，仅本机保存</small>'+btn('geo:use','选这里','primary')+'</div>':'')+
   (open>0&&(!mode||expanded)?(shown.length?(expanded?'<div class="atlas-list">'+shown.map(item).join('')+'</div>':item(picked)):
     '<p class="no-sites">'+(pending?'正在读取鸟讯…':failed?'本次读取失败':online||q?'未找到匹配的鸟讯':'本机还没有带地点的记录')+'</p>'):'')+
   (open===2||(!shown.length&&!mode&&open)?'<div class="atlas-foot">'+extras+btn('geo:fit','看全部','','expand')+'</div>':'');
  const grip=$('.dock-grip');
  let sy=null;
  grip.addEventListener('touchstart',e=>{sy=e.touches[0].clientY;},{passive:true});
  grip.addEventListener('touchend',e=>{
   if(sy==null||mode)return;
   const dy=e.changedTouches[0].clientY-sy;
   if(abs(dy)>28){if(e.cancelable)e.preventDefault();open=clamp(open+(dy<0?1:-1),0,2);refresh();}
  });
 }
 function refresh(reframe=false){
  dock();layout();if(reframe||!center)fit();position();
 }
 function view(){
  return '<section class="atlas"><div class="atlas-surface" aria-label="鸟讯地图"><div class="atlas-grid"></div><div class="atlas-tiles"></div><div class="atlas-pins"></div>'+
   (mode?'<span class="pick-cursor">'+icon('pin',34,true)+'</span>':'')+'</div>'+
   '<div class="atlas-head"><div class="atlas-query">'+circle('back','back','返回')+'<label>'+icon('search',18)+'<input type="search" id="place-search" aria-label="搜索已读地点或鸟种" placeholder="地点或鸟种" maxlength="48" value="'+esc(q)+'"></label>'+
    circle('geo:layers','list','地图与数据')+'</div><div class="atlas-filters"></div></div>'+
   '<div class="atlas-tools">'+iconBtn('locate','locate','定位')+iconBtn('plus','plus','放大地图')+iconBtn('minus','minus','缩小地图')+'</div>'+
   '<span class="atlas-coord"></span><span class="atlas-scale"></span>'+
   '<button class="tile-toggle" data-act="geo:tiles">'+(streets?'© OpenStreetMap':'载入街道底图')+'</button>'+
   '<span class="atlas-no" hidden>底图暂缺</span><div class="atlas-dock"></div></section>';
 }
 const scopes={all:'全部鸟讯',community:'鸟友发布',external:'GBIF',mine:'我的观察',saved:'已收藏'};
 function tabs(){
  $('.atlas-filters').innerHTML=[['scope',scopes[scope]],['time',period?'近 '+period+' 天':'全部日期'],['radius',radius?radius+' km':'不限距离']].map(([a,s])=>'<button data-act="geo:'+a+'">'+s+icon('right',14)+'</button>').join('');
 }
 function position(){
  if(!stage||!stage.isConnected)return;
  layout();
  stage.style.setProperty('--geo-top',(top+4)+'px');
  stage.classList.toggle('low',bottom-top<242);
  stage.classList.toggle('tight',bottom-top<159);
  stage.style.setProperty('--geo-end',(h-bottom+4)+'px');
  stage.style.setProperty('--geo-side',(w-width)+'px');
  draw();
 }
 function zoom(d,x=ox,y=oy){
  const a=point(x,y);
  z=clamp(z+d,2,18);
  const t=project(a);
  center=[wrap(t[0]-(x-ox)/scale()),clamp(t[1]-(y-oy)/scale(),0,1)];
  draw();
 }
 function gesture(){
  const surface=$('.atlas-surface');
  let drag=null,raf=0;
  function start(x,y,n=0){drag={x,y,n,z,p:center.slice()};}
  function move(x,y,n=0){
   if(!drag)return;
   if(n&&drag.n){const dz=Math.round(Math.log2(n/drag.n));if(dz!==z-drag.z)zoom(drag.z+dz-z,x,y);ignore=Date.now()+300;return;}
   if(n||drag.n||Math.hypot(x-drag.x,y-drag.y)<5)return;
   ignore=Date.now()+250;
   center=[wrap(drag.p[0]+(drag.x-x)/scale()),clamp(drag.p[1]+(drag.y-y)/scale(),0,1)];
   if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw(true);});
  }
  function stop(){if(!drag)return;drag=null;cancelAnimationFrame(raf);raf=0;if(Date.now()<ignore)draw();}
  const touch=(e,fn)=>{
   const [a,b]=e.touches;if(!a)return;
   fn(b?(a.clientX+b.clientX)/2:a.clientX,b?(a.clientY+b.clientY)/2:a.clientY,b?Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY):0);
  };
  surface.addEventListener('touchstart',e=>touch(e,start),{passive:true});
  surface.addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault();touch(e,move);},{passive:false});
  surface.addEventListener('touchend',e=>{stop();if(e.touches.length)touch(e,start);});
  surface.addEventListener('touchcancel',stop);
  surface.onmousedown=e=>start(e.clientX,e.clientY);
  surface.onmousemove=e=>{if(e.buttons===1)move(e.clientX,e.clientY);};
  surface.onmouseup=surface.onmouseleave=stop;
  surface.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1:-1,e.clientX,e.clientY);};
 }
 function collapse(){
  if(open!==2)return false;
  open=1;refresh();return true;
 }
 function update(){
  if(!stage||!stage.isConnected)return;
  if(wanted&&!pending){center=null;wanted=false;}
  collect();filterRows();tabs();refresh();
 }
 function mount(){
  if(page!=='map'){
   if(stage){stage=null;clearTimeout(tilesTimer);waiting=false;if(native.cancelFix)native.cancelFix();}
   return;
  }
  stage=$('.atlas');base=null;
  update();gesture();
  const input=$('#place-search');
  input.oninput=e=>{if(e.isComposing||q===input.value)return;q=input.value;filterRows();refresh(true);};
  input.oncompositionend=()=>{if(q!==input.value)input.oninput({});};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){input.blur();if(!mode)open=2;refresh(true);}};
 }
 function enter(purpose='',p=null){
  stamp++;wanted=false;mode=purpose;open=1;q='';scope='all';period=radius=0;area=[];center=good(p)?project(p):null;z=15;pinName='';
  if(online&&!network.map){wanted=!p;fetchPublic('map');}
  go('map');
 }
 function requestLocation(){
  sheet('仅定位一次','定位用于在本机排列鸟讯。若已开启街道底图，地图服务会收到所看区域。不会后台追踪。未授权也可手动选点。',
    btn('geo:fix,0','使用大致位置')+btn('geo:fix,1','请求精确位置','secondary top'));
 }
 function fix(value){
  if(!waiting||page!=='map')return;
  waiting=false;
  if(!value.startsWith('['))return toast(({off:'没有可用定位源，可手动选点',denied:'未开启定位，可手动选点',cancel:'已停止定位'})[value]||'定位超时，请重试或手动选点');
  const a=JSON.parse(value);if(!good(a))return;
  here=a.slice(0,2);accuracy=a[2];center=project(here);z=accuracy>500?12:15;open=1;
  filterRows();picked=shown[0];refresh();toast('定位精度约 '+accuracy+' 米');
 }
 function choose(i){
  const v=shown[i];if(!v)return;
  picked=v;pinName=v.place;center=project(v.p);open=1;refresh();
 }
 function detail(i){
  const v=shown[i];if(!v)return;
  const r=v.r,src=v.mine?r.photo:preview(r.image);
  sheet(v.name,subtitle(v),(src?'<img class="geo-detail" src="'+esc(src)+'" alt="观察照片">':'')+
   '<p class="wrap">'+esc(v.mine?r.note:r.body||r.note||'')+'</p><p>'+esc([v.mine?'本机观察':r.precisionLabel||'公开坐标，仅供参考',r.source,r.attribution,r.licence,r.sourceUrl].filter(Boolean).join(' · '))+'</p>'+
   btn('geo:focus,'+i,'在地图中查看','secondary top','pin')+btn('geo:plan,'+i,'用于出行清单','primary top','list')+
   (v.mine?btn('open:'+r.id,'打开观察记录','secondary top','journal'):'')+
   (birds.some(b=>b[0]===v.name)?btn('geo:species,'+i,'查看鸟种资料','secondary top','search'):''));
 }
 function areaQuery(){
  if(!online||pending)return toast('请先完成联网读取');
  sheet('搜索此区域','向鸟讯服务发送当前地图范围，读取最多 80 条公开记录。不会上传定位标记、手帐或照片。',
   btn('geo:bounds','读取本区域'));
 }
 function scopedResult(token,result){
  if(stamp!==+token||!online||page!=='map')return;
  try{
   const reply=JSON.parse(result);area=reply.items;if(!Array.isArray(area))throw Error();
   collect();filterRows();refresh();toast('读到 '+area.length+' 条区域记录');
  }catch(e){area=[];toast('区域读取失败，已保留原有鸟讯');}
 }
 function toggle(on){
  streets=on;if(native.streets)native.streets(on);
  if(stage)render();
 }
 function actLocal(arg){
  const [k,...args]=arg.split(','),v=args[0],i=Number(v);
  if(k==='pin'&&Date.now()<ignore)return;
  closeSheet();
  switch(k){
   case 'open':return enter();
   case 'pickEdit':if(saveForm())enter('edit',data.draft.point);return;
   case 'pickPlan':planDraft={...planForm(),point:planPoint};return enter('plan',planPoint);
   case 'show':return enter('',byId(current).point);
   case 'expand':if(mode){open=open===2?1:2;}else open=open===2?1:open===1?2:1;break;
   case 'scope':return sheet('鸟讯来源','按本次已读记录筛选。我的观察与收藏仅保存在本机。',Object.keys(scopes).map(s=>btn('geo:setScope,'+s,scopes[s],scope===s?'primary top':'secondary top')).join(''));
   case 'time':return sheet('观察日期','按记录中的观察日期筛选。',[0,7,30,90,365].map(n=>btn('geo:setTime,'+n,n?'近 '+n+' 天':'全部日期',period===n?'primary top':'secondary top')).join(''));
   case 'radius':return sheet('附近找鸟','按与定位点的直线距离筛选。公开地点可能经过模糊处理。',[0,2,5,10,30,100].map(n=>btn('geo:setRadius,'+n,n?n+' km':'不限距离',radius===n?'primary top':'secondary top')).join(''));
   case 'setScope':scope=v;break;
   case 'setTime':period=i;break;
   case 'setRadius':if(i&&!here)return requestLocation();radius=i;break;
   case 'plus':return zoom(1);
   case 'minus':return zoom(-1);
   case 'pin':{
    const ids=args.map(Number),next=ids[(ids.indexOf(shown.indexOf(picked))+1)%ids.length];
    if(ids.length>1&&z<17&&ids.some(n=>distance(shown[n].p,shown[next].p)>.04))z=Math.min(z+2,18);
    choose(next);
    if(ids.length>1)toast('同点 '+ids.length+' 条 · 再次点按切换');
    return;
   }
   case 'save':{
    const key=shown[i].key,a=marks(),remove=a.includes(key);
    if(patch({siteMarks:remove?a.filter(id=>id!==key):[key,...a].slice(0,500)}))toast(remove?'已取消收藏':'已在本机收藏');
    break;
   }
   case 'focus':return choose(i);
   case 'record':if(open===2)return choose(i);return detail(i);
   case 'plan':{
    const a=shown[i];
    planDraft={...(data.plan||{done:[],date:dateNow()}),where:(a.place||a.p.map(n=>n.toFixed(4)).join(', ')).slice(0,60),goal:a.name,point:a.p};
    return go('plan');
   }
   case 'species':chosen=birds.findIndex(b=>b[0]===shown[i].name);return go('bird');
   case 'use':{
    const p=unproject(center).map(n=>+n.toFixed(5));
    const text=picked&&distance(p,picked.p)<.01&&picked.place?picked.place:p.join(', ');
    if(mode==='edit'&&!draft({point:p,place:text.slice(0,64)}))return;
    if(mode==='plan')Object.assign(planDraft,{point:p,where:text.slice(0,60)});
    mode='';return back();
   }
   case 'locate':return requestLocation();
   case 'fix':
    if(!native.locate)return toast('此设备不支持定位');
    waiting=true;native.locate(!!i);return toast('正在定位…');
   case 'area':return areaQuery();
   case 'bounds':{
    if(!native.nearby)return toast('此版本不支持区域请求');
    const nw=gcj(point(0,top)),se=gcj(point(width,bottom));
    native.nearby(se[0],nw[0],nw[1],se[1],++stamp);return toast('正在读取区域鸟讯…');
   }
   case 'online':return sheet('读取公开鸟讯','鸟讯服务会收到网络地址和读取请求。仅查看本机记录时可以保持离线。',btn('geo:connect','允许本次联网'));
   case 'connect':online=true;native.permission(true);center=null;open=1;wanted=true;
   case 'retry':fetchPublic('map');return render();
   case 'layers':return sheet('地图与数据','绿色为公开鸟讯，蓝色为本机观察，金色为选中点。数字为相邻记录数。'+(online?'已读 '+((network.map||{}).items||[]).length+' 条公开鸟讯。':'当前仅显示本机观察。'),
    btn('geo:fit','查看全部点位','primary')+btn(online?'geo:area':'geo:online',online?'搜索此区域':'读取公开鸟讯','secondary top')+
    (online?btn('geo:retry','刷新公开鸟讯','secondary top'):'')+
    btn(streets?'geo:hide':'geo:tiles',streets?'关闭街道底图':'载入街道底图','secondary top')+
    btn('geo:clear','清空底图缓存','secondary top'));
   case 'tiles':
    if(streets){if(native.osmCredit)native.osmCredit();return;}
    return sheet('载入街道底图','OpenStreetMap 将收到网络地址和所看区域，可能推断所在位置。仅请求可见图块，保留本机缓存，可在地图菜单清理。关闭后仍可按坐标查看点位。',btn('geo:enable','本次允许','primary'));
   case 'enable':return toggle(true);
   case 'hide':return toggle(false);
   case 'clear':toggle(false);if(native.clearStreets)native.clearStreets();return toast('已请求清理底图缓存');
   case 'fit':open=1;break;
   default:return;
  }
  filterRows();tabs();refresh(['setScope','setTime','setRadius','fit'].includes(k));
 }
 function reset(){
  center=here=picked=null;area=[];q=mode='';stamp++;planDraft=null;rows=shown=[];radius=0;scope='all';streets=false;
  if(native.streets)native.streets(false);
 }
 function takePlan(){const p=planDraft;planDraft=null;return p;}
 addEventListener('resize',position);
 return {view,mount,update,collapse,enter,act:actLocal,fix,scopedResult,reset,takePlan,gcj,inverse,project,unproject,distance};
})();
