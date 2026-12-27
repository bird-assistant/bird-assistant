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
 let open=1,mode='',streets=false,mapType='roadmap',planDraft=null,waiting=false,stamp=0,tilesTimer,ignore=0,pinName='',wanted=null;
 let stage,w,h,ox,oy,width,base,top,bottom,west,area=[],filtering=false,mapReqSeq=0;
 const mapJobs=new Map();
 const mapLabels={roadmap:'腾讯街道',hybrid:'卫星混合',satellite:'卫星影像'};
 const bookmarksOn=()=>data.showBookmarks!==false;
 function mapCall(op,spec){
  if(native.mapRequest){
   return new Promise((resolve,reject)=>{
    if(!online){reject('offline');return;}
    const id=++mapReqSeq,timer=setTimeout(()=>{mapJobs.delete(id);reject('timeout');},15000);
    if(['viewport','cells','records'].includes(op))for(const [key,v] of mapJobs)if(v.op===op){
     clearTimeout(v.timer);mapJobs.delete(key);v.reject('superseded');
    }
    mapJobs.set(id,{timer,resolve,reject,op});
    try{
     if(op==='cells'||op==='records')native.observations(op,JSON.stringify(spec),id);
     else native.mapRequest(op,JSON.stringify(spec),id);
    }catch{clearTimeout(timer);mapJobs.delete(id);reject(0);}
   });
  }
  const legacy={viewport:'mapView',place:'geocode',district:'district'}[op]||op;
  return SocialUI.call(legacy,spec);
 }
 function mapResult(type,value){
  const id=Number(type.slice(6)),task=mapJobs.get(id);
  if(!task)return;
  mapJobs.delete(id);clearTimeout(task.timer);
  let res={};
  try{res=JSON.parse(value);}catch{}
  if(res&&res.result)return task.resolve(res.result);
  task.reject(res&&res.error||0);
 }
 // Public observations follow the same GCJ-02 viewport as the provider.
 // Never transmit a private record or request regional data in offline mode.
 let cellEpoch=0,regionKey='',regionTimer,regionEpoch=0,regionSpec=null,groups=[],regionTotal=null,regionError=false;
 let cellButtons=[],regionLoading=false,tracking=false,pendingPaint=false,cellSelection=null;
 const regional=()=>!!(online&&streets&&native.observations&&!mode);
 const remoteScope=()=>regional()&&scope!=='mine'&&scope!=='saved';
 const partial=()=>!!(q.trim()||match.length||radius);
 function resetRegion(){
  clearTimeout(regionTimer);regionEpoch++;regionKey='';regionSpec=null;
  regionTotal=null;groups=[];regionLoading=regionError=pendingPaint=false;cellSelection=null;
  if(regional()){cursor='';waitingArea=false;}
 }
 function paintRegion(){
  if(tracking||overlay.firstChild){pendingPaint=true;return;}
  pendingPaint=false;
  const old=$('.atlas-list'),scroll=old?old.scrollTop:0;
  collect();filterRows();refresh();
  if(scroll&&$('.atlas-list'))$('.atlas-list').scrollTop=scroll;
 }
 function pendingDraw(){
  if(!pendingPaint||!stage||!stage.isConnected||overlay.firstChild||tracking)return;
  paintRegion();
 }
 new MutationObserver(pendingDraw).observe(overlay,{childList:true});
 function regionalLabel(){
  if(regionError)return '更新失败 · 点此重试';
  if(regionLoading)return '正在更新本区域…';
  if(regionTotal==null)return '正在读取鸟讯…';
  return partial()?'已读中匹配 '+shown.length+' 条':'公开 '+regionTotal+' 条 · 已读 '+area.length+' 条';
 }
 function scheduleRegion(){
  if(!remoteScope()||tracking||width<40||bottom-top<40)return;
  // Use the map centre, not the drawer height, to identify a gesture.
  // Expanding the records must not replace the list the user is reading.
  const key=[...center.map(v=>v.toFixed(8)),z,scope,period,Math.round(width),Math.round(h)].join('/');
  if(regionKey===key)return;
  clearTimeout(regionTimer);
  const gen=++regionEpoch;
  regionKey=key;regionLoading=true;regionError=false;cursor='';waitingArea=false;
  const nw=gcj(point(0,top)),se=gcj(point(width,bottom));
  const spec={south:se[0],north:nw[0],west:nw[1],east:se[1],zoom:Math.max(3,z),
    origin:scope==='community'?'local':scope==='external'?'external':'all'};
  if(period){
   const since=new Date();since.setDate(since.getDate()-period+1);
   spec.startDate=new Date(+since-since.getTimezoneOffset()*60000).toISOString().slice(0,10);
   spec.endDate=dateNow();
  }
  regionSpec=spec;
  regionTimer=setTimeout(()=>{
   if(!currentRegion(gen))return;
   mapCall('cells',spec).then(result=>{
    if(!currentRegion(gen)||!Array.isArray(result.clusters)||regionError)return;
    cellEpoch=gen;groups=result.clusters.filter(g=>g.visibility==='public'&&good([g.latitude,g.longitude])&&Number.isSafeInteger(g.count)&&g.count>0)
      .map(g=>({p:inverse([g.latitude,g.longitude]),count:g.count}));
    regionTotal=Number(result.total);
    if(!tracking)draw();
   }).catch(()=>{}); // A missing aggregate still leaves individual rows usable.
   readRegion(gen,spec,'');
  },170);
 }
 function currentRegion(gen){
  return gen===regionEpoch&&remoteScope()&&page==='map'&&stage&&stage.isConnected;
 }
 async function readRegion(gen,spec,next){
  if(waitingArea||!currentRegion(gen)||!spec)return;
  waitingArea=true;
  try{
   const result=await mapCall('records',{...spec,cursor:next});
   if(!currentRegion(gen))return;
   if(!Array.isArray(result.items))throw Error();
   if(!next&&cellEpoch!==gen)groups=[];
   const batch=result.items.filter(v=>v.visibility==='public'&&v.status==='approved'&&v.channel==='map');
   area=next?area.concat(batch):batch;
   regionTotal=Number.isSafeInteger(result.total)?result.total:area.length;
   cursor=typeof result.nextCursor==='string'&&next!==result.nextCursor&&area.length<1600?result.nextCursor:'';
   regionError=false;
  }catch(e){
   if(!currentRegion(gen))return;
   regionError=true;
   toast('区域更新失败，已保留上次结果');
  }
  regionLoading=waitingArea=false;
  paintRegion();
 }
 function retryRegion(){
  if(!remoteScope())return;
  regionKey='';draw();
 }
 function clusterDots(blocked){
  cellButtons=[];
  const focus=picked&&!picked.mine&&pulseUntil>Date.now()?xy(picked.p):null;
  for(const cell of groups){
   const [x,y]=xy(cell.p);
   if(x<24||x>width-24||y<top+23||y>bottom-23||blocked(x,y))continue;
   if(focus&&Math.hypot(focus[0]-x,focus[1]-y)<48)continue;
   const near=cellButtons.find(g=>Math.hypot(g.x-x,g.y-y)<48);
   if(near)near.count+=cell.count;
   else cellButtons.push({...cell,x,y});
  }
  return cellButtons.map(({x,y,count,p},i)=>{
   const selected=cellSelection&&distance(p,cellSelection)<.03;
   return '<button class="map-dot cell-dot'+(selected?' selected':'')+'" data-act="geo:cell,'+i+'" style="left:'+x+'px;top:'+y+'px" aria-label="'+count+' 条公开鸟讯，放大查看"><span><i></i><b>'+ (count>999?'999+':count)+'</b></span></button>';
  }).join('');
 }
 function inspectCell(i){
  const g=cellButtons[i];
  if(!g||Date.now()<ignore)return;
  pulseUntil=Date.now()+1550;
  cellSelection=g.p;spot=null;wanted=false;moved=true;
  center=project(g.p);picked=null;
  if(z<18){z=Math.min(18,z+2);open=1;}
  else open=2;
  refresh();
 }
 const scale=()=>256*2**z;
 function xy(p){
  const v=project(streets?gcj(p):p),a=displayCenter();return [ox+east(v[0]-a[0])*scale(),oy+(v[1]-a[1])*scale()];
 }
 function point(x,y){const c=displayCenter(),p=unproject([c[0]+(x-ox)/scale(),clamp(c[1]+(y-oy)/scale(),0,1)]);return streets?inverse(p):p;}
 function collect(){
  const pub=regional()?area:((network.map||{}).items||[]).concat(area),ids=new Set();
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
  shown=rows.filter(v=>(!match.length||match.includes(v.name))&&(!needle||[v.name,v.place,v.r.source].join(' ').toLowerCase().includes(needle))&&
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
  stage.style.setProperty('--geo-side',(sr.left-r.left>w*.34?w-sr.left+r.left:0)+'px');
  width=sr.left-r.left>w*.34?sr.left-r.left:w;
  top=$('.atlas-head').offsetTop+$('.atlas-head').offsetHeight+6;bottom=width===w?h-sr.height-4:h;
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
  if(bottom-top<(streets?304:246)&&bottom-top>=159){
   center[0]=wrap(center[0]+43/scale());
  }else if(bottom-top<318&&bottom-top>=159)center[1]+=35/scale();
  else if(r-l>1e-7&&(r-l)*scale()>width-158)center[0]=wrap(center[0]+24/scale());
 }
 let desiredFrame='',frameId=0,pulseUntil=0,inFlight=null;
 function displayCenter(){
  return streets?project(gcj(unproject(center))):center;
 }
 // Use one attributed view, requested only after movement stops. Never join
 // or persist provider images. A stale response cannot replace a newer area.
 async function streetLayer(){
  if(!stage||!stage.isConnected||!streets||tracking)return;
  const layer=$('.atlas-tiles'),warning=$('.atlas-no'),token=++frameId;
  const fresh=()=>token===frameId&&streets&&layer.isConnected;
  const W=Math.floor(width),H=Math.floor(bottom-top),[latitude,longitude]=gcj(unproject(center));
  if(W<64||H<64||z<3){layer.textContent='';layer.dataset.key='';base=null;warning.hidden=false;warning.textContent='请放大地图或收起列表';return;}
  if(!online){layer.textContent='';layer.dataset.key='';base=null;warning.hidden=false;warning.textContent='当前离线 · 已显示坐标网格';return;}
  const direct=!!native.mapRequest;
  const dpr=direct&&(window.devicePixelRatio||1)>1.35&&W<=640&&H<=700?2:1;
  const factor=dpr===2?1:Math.min(1,960/W,960/H);
  const rw=Math.max(64,Math.floor(W*factor)),rh=Math.max(64,Math.floor(H*factor));
  const spec=direct?{latitude,longitude,width:rw,height:rh,zoom:z,scale:dpr,maptype:mapType}:{latitude,longitude,width:rw,height:rh,zoom:z};
  const key=JSON.stringify(spec);
  if(layer.dataset.key===key&&base&&base.ox===ox&&base.oy===oy){layer.hidden=false;warning.hidden=true;return;}
  try{
   if(!inFlight||inFlight.key!==key){
    const request={key,promise:mapCall('viewport',spec)};
    inFlight=request;
    const clear=()=>{if(inFlight===request)inFlight=null;};
    request.promise.then(clear,clear);
   }
   if(!base||layer.hidden){warning.hidden=false;warning.textContent='底图加载中…';}
   const r=await inFlight.promise;
   if(!fresh())return;
   if(!r||!/^data:image\/(png|jpeg);base64,/.test(r.image))throw 'bad-image';
   const img=new Image();
   img.alt='腾讯地图';
   await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no('bad-image');img.src=r.image;});
   if(!fresh())return;
   const expectScale=r.scale===2?2:1;
   if((img.naturalWidth!==rw*expectScale&&img.naturalWidth!==rw)||(img.naturalHeight!==rh*expectScale&&img.naturalHeight!==rh))throw 'bad-image';
   // Keep 1:1 logical Mercator pixels (rw x rh) so pins never drift from the base map.
   img.style.cssText='left:'+(ox-rw/2)+'px;top:'+(oy-rh/2)+'px;width:'+rw+'px;height:'+rh+'px';
   layer.textContent='';layer.appendChild(img);layer.style.transform='';
   layer.dataset.key=key;layer.hidden=false;warning.hidden=true;
   if(!Motion.less()&&img.animate)img.animate([{opacity:.58},{opacity:1}],{duration:160});
   const projected=displayCenter();
   base={x:projected[0],y:projected[1],z,ox,oy};
  }catch(code){
   if(!fresh())return;
   layer.textContent='';layer.dataset.key='';base=null;
   warning.hidden=false;
   warning.textContent=code==='offline'?'当前离线 · 已显示坐标网格':
    code===401||code===403?'账号已断开 · 请重新连接':
    code===429?'请求配额已满，稍后重试':
    code===503?'腾讯地图尚未启用':
    code===408||code===504||code==='timeout'?'地图请求超时，点此重试':
    code==='bad-image'?'底图图像异常，点此重试':'底图暂缺 · 已显示坐标网格';
  }
 }
 const placeHistory=()=>Array.isArray(data.placeHistory)?data.placeHistory:[];
 function rememberSearch(term){
  const clean=term.trim();if(clean.length<2)return;
  const next=[clean,...placeHistory().filter(s=>s!==clean)].slice(0,10);
  patch({placeHistory:next});
 }
 async function lookup(reverse){
  const input=$(reverse?'#place-label':'#place-finder'),name=input.value.trim();
  if(!reverse&&name.length<2)return toast('请填写完整地名');
  if(native.mapRequest){
   if(!online){online=true;native.permission(true);}
  }else if(!SocialUI.own())return toast('请在「我的」连接鸟友号后使用腾讯地图');
  const original=input.value,node=$('#geo-answer');
  node.textContent='正在查询…';
  try{
   const r=await mapCall(reverse?'district':'place',reverse?
    {latitude:savedPoint[0],longitude:savedPoint[1],system:'WGS84'}:{name});
   if(!node.isConnected||input.value!==original)return;
   if(!r.available){node.textContent=reverse?'暂未匹配，可手动输入。':'暂未匹配，可加上城市名（如「北京颐和园」）或手动选点。';return;}
   if(reverse){
    node.innerHTML=btn('geo:district',r.label,'secondary top','pin');
    node.firstChild.onclick=ev=>{ev.stopPropagation();input.value=r.label.slice(0,45);node.textContent='';};
    return;
   }
   rememberSearch(name);
   const list=Array.isArray(r.items)&&r.items.length?r.items.slice(0,5):[{title:r.title,areaLabel:r.areaLabel,latitude:r.latitude,longitude:r.longitude}];
   const html=list.map(it=>{
    const p=inverse([it.latitude,it.longitude]);
    if(!good(p))return '';
    const sub=[it.areaLabel||it.address,'腾讯地图'].filter(Boolean).join(' · ');
    return row('geo:coords,'+p.join(',')+','+encodeURIComponent(it.title||name),it.title||name,sub,'pin');
   }).filter(Boolean).join('');
   if(!html)throw Error();
   node.innerHTML=html;
  }catch{if(node.isConnected)node.textContent='服务暂不可用，可手动输入。';}
 }
 function alignBase(){
  if(!base)return;
  const layer=$('.atlas-tiles'),ratio=2**(z-base.z),origin=displayCenter();
  const dx=east(base.x-origin[0])*scale(),dy=(base.y-origin[1])*scale();
  // Do not enlarge a district label to the size of the phone at street zoom.
  layer.hidden=ratio>2||ratio<.5||abs(dx)>width*1.4||abs(dy)>h*1.4;
  layer.style.transform=layer.hidden?'':'translate3d('+(ox-base.ox*ratio+dx)+'px,'+(oy-base.oy*ratio+dy)+'px,0) scale('+ratio+')';
 }
 function draw(live=false){
  if(!stage||!stage.isConnected||!center)return;
  const pins=[],s=scale();
  // Mask the actual control rectangles, including the attribution gutter.
  const rootRect=stage.getBoundingClientRect();
  const avoid=['.atlas-tools','.atlas-scale','.tile-toggle','.atlas-coord'].map(sel=>$(sel).getBoundingClientRect()).filter(r=>r.width>0);
  const blocked=(x,y)=>avoid.some(r=>x+rootRect.left>r.left-26&&x+rootRect.left<r.right+26&&
   y+rootRect.top>r.top-26&&y+rootRect.top<r.bottom+26);
  if(!live)scheduleRegion();
  const aggregated=remoteScope()&&!partial()&&groups.length&&regionTotal>area.length;
  const chosenIndex=shown.indexOf(picked);
  let visible=0;
  for(let i=0;i<shown.length;i++){
   const v=shown[i];if(aggregated&&!v.mine&&!(i===chosenIndex&&pulseUntil>Date.now()))continue;
   const [x,y]=xy(v.p);
   if(x<25||x>width-25||y<top+23||y>bottom-23)continue;
   if(blocked(x,y))continue;
   visible++;
   const g=pins.find(a=>Math.hypot(x-a.x,y-a.y)<49);
   if(g){
    g.ids.push(i);
    if(i===chosenIndex){g.x=x;g.y=y;}
   }else pins.push({x,y,ids:[i]});
  }
  let html=pins.map(({x,y,ids})=>{
   const active=ids.includes(chosenIndex),v=active?picked:shown[ids[0]],count=ids.length;
   const style=(active?'selected':v.mine?'personal':'')+(match.length?' type-'+match.indexOf(v.name):'');
   return '<button class="map-dot '+style+'" style="left:'+x+'px;top:'+y+'px" data-act="geo:pin,'+ids.join(',')+'" aria-label="'+esc((count>1?count+' 条鸟讯，':'')+v.name)+'" aria-pressed="'+active+'"><span><i></i><b>'+count+'</b></span></button>';
  }).join('');
  if(aggregated)html=clusterDots(blocked)+html;
  if(bookmarksOn()){
   const saved=places();
   for(let j=0;j<saved.length;j++){
    const pl=saved[j];
    if(!pl||!good(pl.p))continue;
    const [x,y]=xy(pl.p);
    if(x<25||x>width-25||y<top+23||y>bottom-23||blocked(x,y))continue;
    html+='<button class="map-bookmark" style="left:'+x+'px;top:'+y+'px" data-act="geo:markTap,'+j+'" aria-label="收藏地点 '+esc(pl.name)+'"><img alt="" src="geo-map-bookmark-gold.png"></button>';
   }
  }
  if(here){
   const [x,y]=xy(here);
   const pin=pins.find(a=>Math.hypot(x-a.x,y-a.y)<26);
   html+='<span class="geo-me'+(pin?' coincident':'')+'" aria-label="我的位置" style="left:'+x+'px;top:'+y+'px"></span>';
  }
  if(spot&&!mode&&!picked){
   const [x,y]=xy(spot.p);
   html+='<span class="geo-spot" style="left:'+x+'px;top:'+y+'px">'+icon('pin',29,true)+'</span>';
  }
  const a=unproject(center);
  const hint=$('.atlas-begin');
  const fresh=!online&&!streets&&!mode&&!here&&!spot&&!rows.length&&!q&&!moved&&bottom-top>318&&width>=310;
  hint.hidden=!fresh;
  $('.tile-toggle').hidden=fresh;
  if(fresh)hint.style.cssText='left:'+((width-44)/2)+'px;top:'+(oy-6)+'px';
  $('.atlas-pins').innerHTML=html;
  const selected=$('.map-dot.selected');
  if(selected&&!Motion.less()&&Date.now()<pulseUntil){
   selected.classList.add('echo');
   const ring=document.createElement('i');ring.className='site-wave';
   ring.style.left=selected.style.left;ring.style.top=selected.style.top;
   ring.style.setProperty('--elapsed',(pulseUntil-Date.now()-1550)+'ms');
   selected.before(ring);
  }
  $('.atlas-coord').textContent=a.map(n=>n.toFixed(4)+'°').join('　');
  $('.atlas-grid').style.backgroundPosition=Math.round(ox-center[0]*s)+'px '+Math.round(oy-center[1]*s)+'px';
  const km=distance(point(ox,oy),point(ox+62,oy));
  $('.atlas-scale').textContent=km>=1?km.toFixed(km>10?0:1)+' km':Math.round(km*1000)+' m';
  const label=$('.view-total');if(label){
   const count=remoteScope()?regionalLabel():'图中 '+visible+' 条 · 共 '+shown.length+' 条';
   if(count!==label.textContent)label.textContent=count;
  }
  if(mode)$('.pick-cursor').style.cssText='left:'+ox+'px;top:'+oy+'px';
  if(streets){
   const signature=[center[0],center[1],z,ox,oy,width,bottom-top,mapType].join('/');
   alignBase();
   if(!tracking&&signature!==desiredFrame){
    clearTimeout(tilesTimer);frameId++;desiredFrame=signature;
    tilesTimer=setTimeout(streetLayer,base?165:90);
   }
  }
 }
 function subtitle(v){
  const km=here?distance(here,v.p):null;
  return [v.place||v.r.source,v.date,km===null?'':'约 '+(km<1?Math.round(km*1000)+' m':km.toFixed(1)+' km')].filter(Boolean).join(' · ');
 }
 function photo(v){
  if(v.mine)return v.r.photo;
  const path=v.r.image;
  if(/^gbif_[0-9]{1,20}$/.test(v.key)&&path==='/api/v1/community/publications/'+v.key+'/photo'&&v.r.sourcePhoto&&v.r.sourcePhoto.license)return 'api'+path;
  return preview(path);
 }
 function credit(v){
  const photo=v.r.sourcePhoto;
  return v.external&&photo?[photo.credit,photo.license].filter(Boolean).join(' · '):'';
 }
 document.addEventListener('error',e=>{
  const img=e.target;
  if(!img.matches||!img.matches('.atlas-item img,.geo-detail')||img.classList.contains('stamp'))return;
  img.classList.add('stamp');img.alt='暂无照片';img.src='warbler.png';
 },true);
 function item(v,ind=shown.indexOf(v)){
  const saved=marks().includes(v.key);
  const src=photo(v);
  const origin=v.mine?'本机':v.external?(v.r.source||'GBIF').split(' · ')[0]:'羽迹';
  return '<div class="atlas-item'+(v===picked?' picked':'')+'"><button data-act="geo:record,'+ind+'">'+
   '<img loading="lazy" class="'+(src?'':'stamp')+'" src="'+esc(src||'warbler.png')+'" alt="'+esc(credit(v))+'"><span><b>'+esc(v.name)+'<em class="site-origin">'+esc(origin)+'</em>'+'</b><small>'+esc(subtitle(v)||'地点未标注')+'</small></span></button>'+
   circle('geo:focus,'+ind,'pin','在地图定位'+v.name)+circle('geo:save,'+ind,'mark',saved?'取消本机收藏':'收藏本条鸟讯',saved)+'</div>';
 }
 function dock(){
  const box=$('.atlas-dock');
  box.classList.toggle('regional',remoteScope());box.dataset.open=open;
  const expanded=open===2;
  const title=mode?(mode==='edit'?'选择观察点':mode==='memo'?'标记笔记地点':'选择目的地'):q?'搜索结果':radius?'附近鸟讯':remoteScope()?'本区域':'已读鸟讯';
  const summary='<button class="dock-grip" data-act="geo:expand" aria-expanded="'+expanded+'" aria-label="'+(expanded?'收起':'展开')+'鸟讯列表"><b>'+title+'</b><small class="view-total"></small></button>';
  const extras=(online?'':btn('geo:online','读公开鸟讯','','refresh'))+
   (online&&failed?btn('geo:retry','重试','','refresh'):'')+
   (cursor?btn('geo:more','再读一批','','list'):'')+(online&&!pending&&!remoteScope()?btn('geo:area','搜索此区域','','search'):'');
  box.innerHTML=summary+(mode?'<div class="pick-actions"><small>拖动地图对准中心，仅本机保存</small>'+btn('geo:use','选这里','primary')+'</div>':'')+
   (open>0&&(!mode||expanded)?(shown.length?(expanded?'<div class="atlas-list">'+shown.map(item).join('')+'</div>':picked?item(picked):'<p class="no-sites">'+esc(spot?spot.name:'已定位，展开列表查看附近鸟讯')+'</p>'):
     '<p class="no-sites">'+(regionLoading||pending?'正在读取鸟讯…':regionError||failed?'本次读取失败':online||q?'未找到匹配的鸟讯':'本机还没有带地点的记录')+'</p>'):'')+
   (open===2||(!shown.length&&!mode&&open&&!remoteScope())?'<div class="atlas-foot">'+extras+(shown.length?btn('geo:fit','看全部','','expand'):btn('geo:places','选择地点','','pin'))+'</div>':'');
  const grip=$('.dock-grip');
  const row=box.querySelector('.atlas-item button:first-child');
  if(open===1&&row&&shown.length>1&&!mode){
   // Swipe the preview without moving the map underneath the dock.
   let start=null;
   row.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null;},{passive:true});
   row.addEventListener('touchcancel',()=>{start=null;row.style.transform='';});
   row.addEventListener('touchmove',e=>{
    if(!start||e.touches.length!==1){start=null;row.style.transform='';return;}
    const dx=e.touches[0].clientX-start.clientX;
    if(!Motion.less())row.style.transform='translateX('+clamp(dx*.16,-18,18)+'px)';
   },{passive:true});
   row.addEventListener('touchend',e=>{
    row.style.transform='';
    if(!start)return;
    const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
    start=null;
    if(abs(dx)<42||abs(dx)<abs(dy)*1.4)return;
    if(e.cancelable)e.preventDefault();
    choose((shown.indexOf(picked)+(dx<0?1:-1)+shown.length)%shown.length);
   });
  }
  let sy=null;
  function cancel(){sy=null;box.style.transform='';box.classList.remove('tracking');}
  grip.addEventListener('touchcancel',cancel);
  grip.addEventListener('touchmove',e=>{
   if(sy==null||e.touches.length!==1)return cancel();
   if(width!==w||Motion.less())return;
   const dy=e.touches[0].clientY-sy;
   if(abs(dy)<3)return;
   if(e.cancelable)e.preventDefault();
   box.classList.add('tracking');
   const room=box.offsetHeight-48;
   box.style.transform='translateY('+clamp(dy*(dy>0?.75:.32),-48,Math.max(0,room))+'px)';
  },{passive:false});
  grip.addEventListener('touchstart',e=>{sy=e.touches.length===1?e.touches[0].clientY:null;},{passive:true});
  grip.addEventListener('touchend',e=>{
   if(sy==null)return;
   const dy=e.changedTouches[0].clientY-sy;
   const y=box.getBoundingClientRect().top;cancel();
   if(abs(dy)>24){if(e.cancelable)e.preventDefault();slide(clamp(open+(dy<0?1:-1),mode?1:0,2),y);}
   else if(abs(dy)>3)settle(box,y);
  });
 }
 function slide(to,y){
  const node=$('.atlas-dock'),prior=y==null?node.getBoundingClientRect().top:y;
  if(node.getAnimations)node.getAnimations().forEach(a=>a.cancel());
  open=to;refresh();
  // A drawer can cover all the marks in a small window. Preserve a deliberate
  // pan, but keep the automatic overview useful when it has no pins left.
  if(!moved&&!mode&&!here&&!spot&&shown.length&&!$('.map-dot')){fit();position();}
  settle(node,prior);
  const list=node.querySelector('.atlas-list'),active=list&&list.querySelector('.picked');
  if(active)list.scrollTop+=active.getBoundingClientRect().top-list.getBoundingClientRect().top-8;
 }
 function settle(node,prior){
  const dy=prior-node.getBoundingClientRect().top;
  if(!Motion.less()&&node.animate&&dy)node.animate([{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],{duration:205,easing:'cubic-bezier(.22,.78,.21,1)'});
 }
 function refresh(reframe=false){
  dock();layout();if(reframe||!center)fit();position();
 }
 function view(){
  return '<section class="atlas"><div class="atlas-surface" aria-label="鸟讯地图"><div class="atlas-grid"></div><div class="atlas-tiles"></div><div class="atlas-pins"></div>'+
   (mode?'<span class="pick-cursor">'+icon('pin',34,true)+'</span>':'')+'</div>'+
   '<div class="atlas-head"><div class="atlas-query">'+circle('back','back','返回')+'<label>'+icon('search',18)+'<input type="search" id="place-search" aria-label="搜索已读地点或鸟种" placeholder="搜索鸟种" maxlength="48" value="'+esc(q)+'"></label>'+
    btn('geo:places','地点','geo-place','pin')+'</div><div class="atlas-filters"></div></div>'+
   '<div class="atlas-tools">'+circle('geo:locate','navigate','定位我',true)+circle('geo:places','mark','收藏地点')+'<button class="find-clue" aria-label="找鸟" data-act="geo:finder">'+icon('leaf',20)+'<span>找鸟</span></button>'+iconBtn('plus','plus','放大地图')+iconBtn('minus','minus','缩小地图')+'</div>'+
   '<button hidden class="atlas-begin" data-act="geo:tiles"><img src="reeds.jpg" alt=""><b>载入腾讯地图 '+icon('right',15)+'</b><small>当前仅显示离线坐标网格</small></button>'+
   '<span class="atlas-coord"></span><span class="atlas-scale"></span>'+
   '<button class="tile-toggle" data-act="geo:tiles">'+(streets?(mapLabels[mapType]||'腾讯地图'):'载入腾讯地图')+'</button>'+
   '<button class="atlas-no" aria-live="polite" data-act="geo:retryTiles" hidden>底图暂缺</button><div class="atlas-dock"></div></section>';
 }
 const scopes={all:'全部鸟讯',community:'羽迹社区',external:'外部鸟讯',mine:'我的观察',saved:'已收藏'};
 Object.assign(paths,{navigate:'M3.4 10.2 21 3l-7.2 17.6-2.5-7.9z'});
 function tabs(){
  $('.atlas-filters').innerHTML=[['time',period?(period===1?'今天':'近 '+period+' 天'):'观察日期'],['scope',scopes[scope]]].map(([a,s])=>'<button data-act="geo:'+a+'">'+(a==='time'?icon('calendar',17):'')+s+icon('right',14)+'</button>').join('')+
   '<button class="extra-filter" aria-label="地图与筛选" data-act="geo:layers">'+icon('tune',20)+'</button>';
  $('.atlas-query input').placeholder=match.length?'已选 '+match.length+' 种 · 搜索':'搜索鸟种';
  $('.extra-filter').classList.toggle('chosen',!!(match.length||radius));
  $('.atlas-filters').classList.toggle('watching',!!match.length);
  const previous=$('.atlas-watch');if(previous)previous.remove();
  if(match.length||radius){
   const el=document.createElement('div');el.className='atlas-watch';
   el.innerHTML=match.map((name,j)=>'<button class="type-'+j+'" data-act="geo:finder">'+esc(name)+'</button>').join('')+(radius?btn('geo:radius',radius+' km',''):'')+circle('geo:clearWatch','cross','清除找鸟和距离条件');
   $('.atlas-head').appendChild(el);
  }
 }
 function position(){
  if(!stage||!stage.isConnected)return;
  layout();
  stage.style.setProperty('--geo-top',(top+4)+'px');
  stage.classList.toggle('low',bottom-top<318);
  stage.classList.toggle('tight',bottom-top<159);
  stage.classList.toggle('short-map',bottom-top<(streets?304:246));
  const locate=stage.querySelector('[data-act="geo:locate"]');
  locate.classList.toggle('has-fix',!!here);
  locate.setAttribute('aria-label',here?'回到上次定位，精度约 '+Math.round(accuracy)+' 米':'定位我');
  stage.style.setProperty('--geo-end',(h-bottom+4)+'px');
  stage.style.setProperty('--geo-side',(w-width)+'px');
  draw();
 }
 function zoom(d,x=ox,y=oy){
  moved=true;wanted=false;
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
   if(n||Math.hypot(x-drag.x,y-drag.y)>=5){
    moved=true;wanted=false;cellSelection=null;
    if(!tracking){tracking=true;frameId++;desiredFrame='';clearTimeout(tilesTimer);}
   }
   if(n&&drag.n){
    const dz=Math.round(Math.log2(n/drag.n));
    const rect=surface.getBoundingClientRect();
    if(dz!==z-drag.z)zoom(drag.z+dz-z,x-rect.left,y-rect.top);
    ignore=Date.now()+300;return;
   }
   if(n||drag.n||Math.hypot(x-drag.x,y-drag.y)<5)return;
   ignore=Date.now()+250;
   center=[wrap(drag.p[0]+(drag.x-x)/scale()),clamp(drag.p[1]+(drag.y-y)/scale(),0,1)];
   if(!raf)raf=requestAnimationFrame(()=>{
    raf=0;if(!drag||!stage||!stage.isConnected)return;
    // Move the compositor layers together, defer DOM and projection work.
    const s=scale(),dx=east(drag.p[0]-center[0])*s,dy=(drag.p[1]-center[1])*s;
    $('.atlas-pins').style.transform='translate3d('+dx+'px,'+dy+'px,0)';
    $('.atlas-grid').style.backgroundPosition=Math.round(ox-center[0]*s)+'px '+Math.round(oy-center[1]*s)+'px';
    alignBase();
   });
  }
  function stop(){
   if(!drag)return;
   drag=null;cancelAnimationFrame(raf);raf=0;tracking=false;
   if(!stage||!stage.isConnected)return;
   $('.atlas-pins').style.transform='';
   if(Date.now()<ignore)draw();
   pendingDraw();
  }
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
  surface.onwheel=e=>{e.preventDefault();const r=surface.getBoundingClientRect();zoom(e.deltaY<0?1:-1,e.clientX-r.left,e.clientY-r.top);};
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
   if(stage){
    stage=null;clearTimeout(tilesTimer);frameId++;tracking=false;resetRegion();inFlight=null;
    mapJobs.forEach(v=>clearTimeout(v.timer));mapJobs.clear();
    waiting=false;if(native.cancelFix)native.cancelFix();
   }
   return;
  }
  stage=$('.atlas');stage.classList.toggle('tencent',streets);
  stage.classList.toggle('roadmap',streets&&mapType==='roadmap');
  stage.classList.toggle('satellite',streets&&mapType!=='roadmap');
  base=null;desiredFrame='';
  update();gesture();
  const input=$('#place-search');
  input.oninput=e=>{if(e.isComposing||q===input.value)return;q=input.value;filterRows();refresh(true);};
  input.oncompositionend=()=>{if(q!==input.value)input.oninput({});};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){input.blur();if(!mode)open=2;refresh(true);}};
 }
 let moved=false;
 function enter(purpose='',p=null){
  moved=!!p;
  stamp++;wanted=false;spot=null;bounds=null;cursor='';waitingArea=false;pendingKm=0;match=[];picked=null;mode=purpose;open=1;q='';scope='all';period=radius=0;area=[];center=good(p)?project(p):null;z=15;pinName='';
  resetRegion();
  if(regional()&&!p){center=project(here||[39.997,116.3]);z=here?14:11;}
  if(online&&!network.map&&!regional()){wanted=!p;fetchPublic('map');}
  go('map');
 }
 function requestLocation(){
  sheet('仅定位一次','定位用于在本机排列鸟讯。若已开启街道底图，地图服务会收到所看区域。不会后台追踪。未授权也可手动选点。',
    btn('geo:fix,0','使用大致位置')+btn('geo:fix,1','请求精确位置','secondary top'));
 }
 function fix(value){
  if(!waiting||page!=='map')return;
  waiting=false;
  if(!value.startsWith('['))pendingKm=0;
  if(!value.startsWith('['))return toast(({off:'没有可用定位源，可手动选点',denied:'未开启定位，可手动选点',cancel:'已停止定位'})[value]||'定位超时，请重试或手动选点');
  const a=JSON.parse(value);if(!good(a))return;
  here=a.slice(0,2);accuracy=a[2];wanted=false;spot=null;if(pendingKm)radius=pendingKm;pendingKm=0;center=project(here);z=accuracy>500?12:15;open=1;
  filterRows();picked=shown[0];tabs();refresh();toast('定位精度约 '+accuracy+' 米');
 }
 function choose(i){
  cellSelection=null;
  const v=shown[i];if(!v)return;
  pulseUntil=Date.now()+1550;spot=null;wanted=false;picked=v;pinName=v.place;center=project(v.p);open=1;refresh();
 }
 function detail(i){
  const v=shown[i];if(!v)return;
  const r=v.r,src=photo(v);
  sheet(v.name,subtitle(v),(src?'<img class="geo-detail" src="'+esc(src)+'" alt="观察照片">':'')+
   (credit(v)?'<p class="geo-credit">'+esc('照片 · '+credit(v))+'<br>'+esc(v.r.sourcePhoto.sourceUrl||'')+'</p>':'')+
   '<p class="wrap">'+esc(v.mine?r.note:r.body||r.note||'')+'</p><p>'+esc([v.mine?'本机观察':r.precisionLabel||'公开坐标，仅供参考',r.source,r.attribution,r.licence,r.sourceUrl].filter(Boolean).join(' · '))+'</p>'+
   btn('geo:focus,'+i,'在地图中查看','secondary top','pin')+btn('geo:plan,'+i,'用于出行清单','primary top','list')+
   (v.mine?btn('open:'+r.id,'打开观察记录','secondary top','journal'):'')+
   (birds.some(b=>b[0]===v.name)?btn('geo:species,'+i,'查看鸟种资料','secondary top','search'):''));
 }
 let bounds=null,cursor='',waitingArea=false,append=false,match=[],savedPoint=null,pendingKm=0,spot=null,placeOptions=[];
 const places=()=>data.places||[];
 const coords=p=>p.map(x=>x.toFixed(5)).join(', ');
 function areaQuery(){
  if(!online||pending)return toast('请先完成联网读取');
  sheet('搜索此区域','向鸟讯服务发送当前地图范围，每批最多 80 条公开记录。不会上传定位标记、手帐或照片。',btn('geo:bounds','读取本区域'));
 }
 function sendBounds(next){
  if(waitingArea)return;
  if(!online||!native.nearby)return toast('请先联网');
  if(!next){
   const nw=gcj(point(0,top)),se=gcj(point(width,bottom));
   bounds=[se[0],nw[0],nw[1],se[1]];cursor='';
  }
  if(!bounds||next&&!cursor)return;
  append=next;waitingArea=true;
  native.nearby(...bounds,++stamp,next?cursor:'');
  if(waitingArea)toast('正在读取区域鸟讯…');
 }
 function scopedResult(token,result){
  if(stamp!==+token||!online||page!=='map')return;
  waitingArea=false;
  try{
   const reply=JSON.parse(result);if(!Array.isArray(reply.items))throw Error();
   const list=$('.atlas-list'),old=append&&list?list.scrollTop:0;
   const next=typeof reply.nextCursor==='string'?reply.nextCursor:'';
   area=append?area.concat(reply.items):reply.items;
   cursor=cursor!==next&&area.length<1600?next:'';
   collect();filterRows();refresh();
   if(old&&$('.atlas-list'))$('.atlas-list').scrollTop=old;
   toast('区域已读 '+area.length+(reply.total?' / '+reply.total:'')+' 条'+(cursor?' · 展开查看更多':''));
  }catch{toast('区域读取失败，已保留原有鸟讯');}
 }
 function centerOn(p,name=''){
  if(!good(p))return;
  center=project(p);z=Math.max(z,15);open=1;spot={p,name};
  picked=shown.find(v=>distance(v.p,p)<.005)||null;
  wanted=false;refresh();
 }
 function namePlace(p){
  savedPoint=p;
  sheet('收藏地点','仅本机保存 · '+coords(p),'<input id="place-label" placeholder="地点名称" maxlength="45" value="'+esc(spot&&distance(spot.p,p)<.01?spot.name:'')+'">'+btn('geo:reverse','发送中心点查询所在区县','secondary top','pin')+'<div id="geo-answer"></div>'+btn('geo:savePlace','确认收藏','primary top'));
 }
 function placesPanel(){
  placeOptions=[];
  const seen=new Set();
  for(const v of rows)if(v.place&&!seen.has(v.place)){placeOptions.push(v);seen.add(v.place);}
  sheet('地点','搜索已读地点，或输入纬度、经度（WGS84）。',
   '<input type="search" id="place-finder" maxlength="64" aria-label="查找地点" placeholder="地点或坐标">'+
   '<div class="geo-grid">'+btn('geo:markCenter','收藏地图中心','secondary','mark')+
   btn('geo:locate',here?'回到我的位置':'定位我','secondary','pin')+'</div>'+btn('geo:look','将地名发往腾讯地图查询','secondary top','search')+'<div id="geo-answer"></div><div id="place-found"></div>');
  const input=$('#place-finder');
  const update=()=>{
   $('#geo-answer').textContent='';
   const q=input.value.trim().toLowerCase(),parts=q.split(/[，,\s]+/);
   const a=parts.length===2&&parts.every(s=>/^-?\d+(\.\d+)?$/.test(s))?parts.map(Number):null;
   const saved=places().map((p,i)=>p.name.toLowerCase().includes(q)?'<div class="place-row">'+row('geo:place,'+i,p.name,coords(p.p),'mark')+circle('geo:dropPlace,'+i,'bin','移除地点')+'</div>':'').join('');
   const recent=placeHistory().map((h,i)=>h.toLowerCase().includes(q)?'<div class="place-row">'+row('geo:history,'+i,h,'最近搜索','search')+circle('geo:dropHistory,'+i,'cross','删除历史')+'</div>':'').join('');
   const options=placeOptions.map((v,i)=>v.place.toLowerCase().includes(q)?row('geo:jumpPlace,'+i,v.place,v.name+' · '+v.date,'pin'):'').filter(Boolean).slice(0,24).join('');
   $('#place-found').innerHTML=(good(a)?row('geo:coords,'+a.join(','),'定位到坐标',coords(a),'pin'):'')+(saved?section('已收藏')+saved:'')+
    (recent?section('最近搜索')+recent:'')+(options?section('已读地点')+options:'')+(!saved&&!recent&&!options&&!good(a)?'<p>未找到地点，可拖动地图后收藏中心点。</p>':'');
  };
  input.oninput=e=>{if(!e.isComposing)update();};input.oncompositionend=update;update();
 }
 function finder(){
  const names=new Map();
  for(const r of rows)names.set(r.name,(names.get(r.name)||0)+1);
  const order=[...names].sort((a,b)=>b[1]-a[1]),draft=match.slice();
  sheet('找鸟','可同时对比三种鸟的已读点位。再点一次取消选择。',
   '<input type="search" id="find-bird" placeholder="查找鸟种" maxlength="40"><div id="watch-list"></div>'+
   '<div class="pairs top">'+btn('geo:clearWatch','清除','secondary')+btn('geo:watch','在地图查看')+'</div>');
  function fill(){
   const s=$('#find-bird').value.trim(),host=$('#watch-list');
   const options=order.map(([n,c],i)=>n.includes(s)?'<button type="button" data-taxon="'+i+'" aria-pressed="'+draft.includes(n)+'">'+
    esc(n)+'<small>'+c+' 条</small></button>':'').join('');
   host.innerHTML=options||'<p>暂无匹配的已读鸟种</p>';
   host.onclick=e=>{
    const t=e.target.closest('[data-taxon]');if(!t)return;
    const name=order[+t.dataset.taxon][0],j=draft.indexOf(name);
    if(j>=0)draft.splice(j,1);else if(draft.length>=3)return toast('最多同时选择三种鸟');else draft.push(name);
    t.setAttribute('aria-pressed',draft.includes(name));
   };
  }
  $('#find-bird').oninput=fill;fill();
  $('[data-act="geo:watch"]').onclick=()=>{match=draft;};
 }
 function filterPanel(k){
  const entries={
    scope:['鸟讯来源',remoteScope()?'查询当前视野。外部鸟讯来自 iNaturalist、Birda 等，经 GBIF 汇入。':'外部鸟讯来自 iNaturalist、Birda 等。开启腾讯地图后可随视野更新。','setScope',scope,Object.entries(scopes)],
    time:['观察日期','按记录日期筛选。','setTime',period,[0,1,7,30,90,365].map(n=>[n,!n?'全部日期':n===1?'今天':'近 '+n+' 天'])],
    radius:['附近找鸟','按与本次定位点的直线距离筛选。','setRadius',radius,[0,2,5,10,30,100].map(n=>[n,n?n+' km':'不限距离'])]
  }[k];
  const [name,desc,op,key,opts]=entries;
  sheet(name,desc,'<div class="geo-grid">'+opts.map(([n,label])=>btn('geo:'+op+','+n,label,n===key?'primary':'secondary')).join('')+'</div>');
 }
 function toggle(on,style){
  if(style&&mapLabels[style])mapType=style;
  if(on&&native.mapRequest&&!online){
   online=true;native.permission(true);
   if(!network.map&&!native.observations){wanted=!(here||spot||mode||moved);fetchPublic('map');}
  }
  frameId++;clearTimeout(tilesTimer);resetRegion();streets=on;if(native.streets)native.streets(on);
  if(regional()){
   wanted=false;
   if(z<3||!center){center=project(here||[39.997,116.3]);z=11;}
   if(netPage==='map'&&pending){requestID++;pending=failed=false;}
   area=[];cursor='';waitingArea=false;
  }
  if(stage)render();
 }
 function actLocal(arg){
  const [k,...args]=arg.split(','),v=args[0],i=Number(v);
  if(k==='pin'&&Date.now()<ignore)return;
  if(k==='look'||k==='reverse')return lookup(k==='reverse');
  if(k==='history'){const term=placeHistory()[i];if(term&&$('#place-finder')){$('#place-finder').value=term;lookup(false);}return;}
  if(k==='dropHistory'){if(patch({placeHistory:placeHistory().filter((_,j)=>j!==i)}))placesPanel();return;}
  if(k==='retryTiles'){if(streets){const l=$('.atlas-tiles');if(l)l.dataset.key='';streetLayer();}return;}
  const placeTitle=$('#place-label')?$('#place-label').value.trim():'';
  if(!['fix','setRadius'].includes(k)&&!waiting)pendingKm=0;
  closeSheet();
  switch(k){
   case 'open':return enter();
   case 'pickEdit':if(saveForm())enter('edit',data.draft.point);return;
   case 'pickPlan':planDraft={...planForm(),point:planPoint};return enter('plan',planPoint);
   case 'show':{
    enter('',byId(current).point);const idx=shown.findIndex(v=>v.mine&&v.r.id===current);
    if(idx>=0)choose(idx);return;
   }
   case 'cell':return inspectCell(i);
   case 'expand':if(regionError)return retryRegion();return slide(open===2?1:2);
   case 'scope':case 'time':case 'radius':return filterPanel(k);
   case 'finder':return finder();
   case 'clearWatch':match=[];radius=0;
   case 'watch':q='';$('#place-search').value='';open=1;break;
   case 'places':return placesPanel();
   case 'markCenter':return namePlace(unproject(center));
   case 'savePlace':{
    const title=placeTitle||('收藏地点 '+(places().length+1));
    if(places().length>=150&&!places().some(s=>distance(s.p,savedPoint)<.005))return toast('收藏地点已达 150 处，请先整理');
    if(savedPoint&&patch({places:[{name:title,p:savedPoint},...places().filter(s=>distance(s.p,savedPoint)>.005)].slice(0,150)})){
     centerOn(savedPoint,title);toast('已收藏地点');
    }return;
   }
   case 'dropPlace':return sheet('移除收藏地点？',places()[i].name,btn('geo:unmark,'+i,'确认移除','danger'));
   case 'unmark':if(patch({places:places().filter((p,j)=>i!==j)}))placesPanel();return;
   case 'place':return centerOn(places()[i].p,places()[i].name);
   case 'markTap':{
    const pl=places()[i];if(!pl)return;
    const km=here?distance(here,pl.p):null;
    const desc=coords(pl.p)+(km===null?'':' · 约 '+(km<1?Math.round(km*1000)+' m':km.toFixed(1)+' km'));
    return sheet(pl.name,desc,
     btn('geo:place,'+i,'在地图居中查看','secondary','pin')+
     btn('geo:markPlan,'+i,'设为出行目的地','primary top','list')+
     btn('geo:dropPlace,'+i,'移除收藏地点','danger top'));
   }
   case 'markPlan':{
    const pl=places()[i];if(!pl)return;
    planDraft={...(data.plan||{done:[],date:dateNow()}),where:pl.name.slice(0,60),goal:(data.plan&&data.plan.goal)||'',point:pl.p};
    return go('plan');
   }
   case 'toggleBookmarks':if(patch({showBookmarks:!bookmarksOn()}))refresh();return;
   case 'coords':return centerOn([i,+args[1]],args[2]?decodeURIComponent(args[2]):'已选坐标');
   case 'jumpPlace':return centerOn(placeOptions[i].p,placeOptions[i].place);
   case 'more':return remoteScope()?readRegion(regionEpoch,regionSpec,cursor):sendBounds(true);
   case 'clearFilter':period=radius=0;scope='all';match=[];q='';$('#place-search').value='';break;
   case 'recenter':centerOn(here,'我的位置');spot=null;z=accuracy>500?12:15;return refresh();
   case 'forgetFix':here=null;radius=pendingKm=0;accuracy=0;break;
   case 'refreshFix':return requestLocation();
   case 'setScope':scope=v;break;
   case 'setTime':period=i;break;
   case 'setRadius':if(i&&!here){pendingKm=i;return requestLocation();}radius=i;break;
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
   case 'focus':z=Math.max(z,16);return choose(i);
   case 'record':if(open===2)return choose(i);return detail(i);
   case 'plan':{
    const a=shown[i];
    planDraft={...(data.plan||{done:[],date:dateNow()}),where:(a.place||a.p.map(n=>n.toFixed(4)).join(', ')).slice(0,60),goal:a.name,point:a.p};
    return go('plan');
   }
   case 'species':chosen=birds.findIndex(b=>b[0]===shown[i].name);return go('bird');
   case 'use':{
    const p=unproject(center).map(n=>+n.toFixed(5));
    let text=picked&&distance(p,picked.p)<.01&&picked.place?picked.place:p.join(', ');
    if(spot&&distance(p,spot.p)<.01&&spot.name)text=spot.name;
    if(mode==='memo'&&!Notebook.setPoint(p,text.slice(0,64)))return;
    if(mode==='edit'&&!draft({point:p,place:text.slice(0,64)}))return;
    if(mode==='plan')Object.assign(planDraft,{point:p,where:text.slice(0,60)});
    mode='';return back();
   }
   case 'locate':if(waiting)return toast('定位中…');if(here){center=project(here);z=accuracy>500?12:15;spot=null;open=1;return refresh();}return requestLocation();
   case 'fix':
    if(!native.locate)return toast('此设备不支持定位');
    waiting=true;native.locate(!!i);return toast('正在定位…');
   case 'area':return remoteScope()?retryRegion():areaQuery();
   case 'bounds':return sendBounds(false);
   case 'online':return sheet('读取公开鸟讯','鸟讯服务会收到网络地址和读取请求。仅查看本机记录时可以保持离线。',btn('geo:connect','允许本次联网'));
   case 'connect':online=true;native.permission(true);wanted=!(here||spot||mode||moved);if(wanted)center=null;open=1;
   case 'retry':if(remoteScope())return retryRegion();fetchPublic('map');return render();
   case 'layers':return sheet('地图与筛选','已读 '+rows.length+' 条 · 绿色公开鸟讯，青蓝我的观察，金色收藏地点，蓝点为我的位置。'+(here?'本次定位精度约 '+accuracy+' 米。':''),
    '<div class="geo-grid">'+btn('geo:radius',radius?radius+' km':'不限距离','secondary','pin')+
     btn('geo:finder',match.length?'已选 '+match.length+' 种':'找鸟','secondary','leaf')+
     btn('geo:fit','查看全部点位','secondary','expand')+btn('geo:clearFilter','重置筛选','secondary','refresh')+
     (here?btn('geo:refreshFix','重新定位','secondary')+btn('geo:forgetFix','清除定位','secondary'):'')+
     btn('geo:places','收藏地点','secondary','mark')+
     btn('geo:toggleBookmarks',bookmarksOn()?'隐藏收藏标点':'显示收藏标点','secondary')+
     btn(streets?'geo:hide':'geo:tiles',streets?'关闭底图':'腾讯底图','secondary')+'</div>'+
     '<div class="atlas-foot">'+(online?btn('geo:retry','刷新鸟讯','','refresh'):'')+btn('geo:clear','清理旧版底图缓存','','storage')+'</div>'+
     btn(online?'geo:area':'geo:online',online?'搜索此区域':'读取公开鸟讯','primary top'));
   case 'tiles':
    if(streets)return sheet('腾讯地图 · '+(mapLabels[mapType]||'标准街道'),'底图来自腾讯位置服务，可切换街道与卫星视图。关闭后保留离线网格和定位。',
     '<div class="geo-grid">'+btn('geo:enable','标准街道',mapType==='roadmap'?'primary':'secondary')+
     btn('geo:enableHybrid','卫星混合',mapType==='hybrid'?'primary':'secondary')+
     btn('geo:enableSatellite','卫星影像',mapType==='satellite'?'primary':'secondary')+
     btn('geo:hide','关闭底图','secondary')+'</div>');
    if(!native.mapRequest&&!SocialUI.own())return sheet('连接腾讯地图','通过鸟友号使用地图服务。联网后，载入当前视野前会单独确认。',btn('geo:mapPair','连接鸟友号'));
    return sheet('载入腾讯地图','羽迹将按当前视野读取社区与外部公开鸟讯，并向腾讯位置服务请求底图。不会上传手帐或照片。关闭底图后停止自动查询。',
     btn('geo:enable','载入标准街道图','primary')+btn('geo:enableHybrid','载入卫星混合图','secondary top'));
   case 'mapPair':if(!online){online=true;native.permission(true);}return SocialUI.act('account');
   case 'enable':return toggle(true,'roadmap');
   case 'enableHybrid':return toggle(true,'hybrid');
   case 'enableSatellite':return toggle(true,'satellite');
   case 'hide':return toggle(false);
   case 'clear':toggle(false);if(native.clearStreets)native.clearStreets();return toast('已请求清理旧版底图缓存');
   case 'fit':spot=null;open=1;break;
   default:return;
  }
  if(regional()&&['setScope','setTime','clearFilter'].includes(k)){resetRegion();if(remoteScope())area=[];collect();}
  filterRows();tabs();refresh((!regional()||k==='fit')&&['setScope','setTime','setRadius','watch','clearWatch','clearFilter','fit'].includes(k));
 }
 function reset(){
  resetRegion();inFlight=null;tracking=false;
  mapJobs.forEach(v=>clearTimeout(v.timer));mapJobs.clear();
  center=here=picked=spot=savedPoint=bounds=null;area=[];match=[];cursor='';waitingArea=false;q=mode='';stamp++;planDraft=null;rows=shown=[];radius=0;scope='all';streets=false;mapType='roadmap';
  if(native.streets)native.streets(false);
 }
 function takePlan(){const p=planDraft;planDraft=null;return p;}
 addEventListener('resize',position);
 return {view,mount,update,collapse,enter,act:actLocal,fix,scopedResult,mapResult,reset,takePlan,gcj,inverse,project,unproject,distance};
})();
