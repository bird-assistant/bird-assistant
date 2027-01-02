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
 let dates=null;
 let open=1,mode='',streets=false,mapType='roadmap',planDraft=null,waiting=false,stamp=0,tilesTimer,ignore=0,pinName='',wanted=null;
 let stage,w,h,ox,oy,width,base,top,bottom,west,area=[],filtering=false,mapReqSeq=0;
 const mapJobs=new Map();
 const mapLabels={roadmap:'腾讯街道',hybrid:'卫星混合',satellite:'卫星影像'};
 const bookmarksOn=()=>data.showBookmarks!==false;
 const finderOn=()=>typeof BirdFinder!=='undefined'&&BirdFinder.active();
 function mapCall(op,spec){
  if(scope==='cloud'&&(op==='cells'||op==='records')){
   if(!online||!SocialUI.own())return Promise.reject(403);
   return SocialUI.call(op==='cells'?'ownCells':'ownRows',spec);
  }
  if(native.mapRequest||native.fieldRead){
   return new Promise((resolve,reject)=>{
    if(!online){reject('offline');return;}
    const id=++mapReqSeq,timer=setTimeout(()=>{mapJobs.delete(id);reject('timeout');},15000);
    if(['viewport','cells','records'].includes(op))for(const [key,v] of mapJobs)if(v.op===op){
     clearTimeout(v.timer);mapJobs.delete(key);v.reject('superseded');
    }
    mapJobs.set(id,{timer,resolve,reject,op});
    try{
     if(op==='positionRows')native.fieldRead(op,JSON.stringify(spec),id);
     else if(op==='cells'||op==='records')native.observations(op,JSON.stringify(spec),id);
     else if(['bird','catalogue','taxa','sighting','occurrences','speciesPosts','external'].includes(op))native.fieldRead(op,JSON.stringify(spec),id);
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
 let locked=null,subset=null,foldedList=false,heldScroll=0,activeKey='',rowNodes=[],searchId='',order='recent';
 let offsetX=0,offsetY=0,flight=0,draggingSheet=false,restoreCamera=null,extraPoint=null;
 let glide=0,following=false,sourceFilter='all';
 // A viewport is sampled only at the end of user motion. A change in the
 // drawer's own content height must never start another region request.
 function withinView(v){
  if(!center||!stage||!Number.isFinite(ox))return true;
  const [x,y]=xy(v.p);
  return x>=0&&x<=width&&y>=top&&y<=bottom;
 }
 function nearestPreview(list){
  let best=null,distance=Infinity;
  for(const v of list){
   const [x,y]=xy(v.p),d=(x-ox)**2+(y-oy)**2;
   if(d<distance){best=v;distance=d;}
  }
  return best;
 }
 function stopGlide(){
  cancelAnimationFrame(glide);glide=0;
 }
 // An explicit locate is the only reason to take over an existing list's
 // scroll position. Never reorder the data to move a row to the top.
 function revealRow(row){
  stopGlide();
  const list=row.parentNode,from=list.scrollTop;
  const delta=row.getBoundingClientRect().top-list.getBoundingClientRect().top;
  const target=clamp(from+delta,0,Math.max(0,list.scrollHeight-list.clientHeight));
  const change=target-from;
  if(Motion.less()||abs(change)<2){list.scrollTop=target;heldScroll=list.scrollTop;return;}
  const start=performance.now(),duration=clamp(212+abs(change)*.24,220,378);
  function step(now){
   if(!list.isConnected||!row.classList.contains('picked')){glide=0;return;}
   const progress=clamp((now-start)/duration,0,1);
   list.scrollTop=from+change*(1-(1-progress)**3);
   heldScroll=list.scrollTop;
   glide=progress<1?requestAnimationFrame(step):0;
  }
  glide=requestAnimationFrame(step);
 }
 const regional=()=>!!(online&&(streets||scope==='cloud')&&native.observations&&!mode);
 const visibility=()=>scope==='cloud'?'private':'public';
 const publicFilter=()=>scope==='all'||scope==='public'?sourceFilter:'all';
 const fromSource=v=>publicFilter()==='all'||(publicFilter()==='external'?v.external:!v.external);
 const stale=()=>remoteScope()&&(regionLoading||regionError)&&!locked&&!subset;
 // Moving by a few streets frequently leaves the same records in view.
 // They can still be inspected. Never bind their actions to replacement IDs.
 const canOpen=v=>!!v&&(!stale()||!!(extraPoint&&extraPoint.key===v.key&&activeKey===v.key)||
  !!(following&&v.p&&center&&withinView(v)&&(v.mine||admissible(v.r))));
 const displayed=()=>subset?subset.rows:locked?locked.rows:shown;
 const selectedKey=()=>activeKey||(picked&&picked.key);
 const cursorNow=()=>subset?subset.cursor:locked?locked.cursor:cursor;
 function releaseList(){
  stopGlide();
  locked=subset=null;foldedList=false;activeKey='';extraPoint=null;heldScroll=0;
 }
 function anchor(){
  const list=$('.atlas-list');if(list)heldScroll=list.scrollTop;
 }
 function unique(list){return [...new Map(list.map(r=>[r.id,r])).values()];}
 function admissible(r){
  return r&&r.visibility===visibility()&&(r.visibility==='private'?/^obs_[a-f0-9]{32}$/.test(r.id):r.channel==='map'&&r.status==='approved');
 }
 const listLimit=()=>open===2&&Math.max(48,Math.ceil(heldScroll/56)+48);

 const remoteScope=()=>regional()&&scope!=='mine'&&scope!=='saved';
 const partial=()=>!!((q.trim()&&!searchId)||match.length||radius);
 // A series of short drags is one search. Existing bitmap and pins keep
 // moving every frame. Only delay network starts, never local interaction.
 let lastPanEnd=-Infinity,quietUntil=0;
 function networkDelay(base){
  return Math.max(base,quietUntil-performance.now());
 }
 function resetRegion(){
  clearTimeout(regionTimer);regionTimer=0;regionEpoch++;regionKey='';regionSpec=null;
  regionTotal=null;groups=[];regionLoading=regionError=pendingPaint=false;cellSelection=null;
  if(regional()){cursor='';waitingArea=false;}
 }
 function paintRegion(){
  if(tracking||draggingSheet||overlay.firstChild||finderOn()){pendingPaint=true;return;}
  pendingPaint=false;

  const box=$('.atlas-dock'),prior=box.getBoundingClientRect().top,from=oy;
  collect();filterRows();refresh();
  // Size short lists to the content. Keep street labels and pins on one
  // compositor layer while a loading row grows into a list, or vice versa.
  if(open===2&&w===width&&!flight&&Math.abs(from-oy)>1){
   settle(box,prior);settleSurface(from);
  }
  // Expanding a preview while its camera request is pending builds a disabled
  // placeholder list. Anchor the replacement once it has its real ordering.
  if(open===2&&extraPoint&&!locked&&!subset&&!stale()&&!heldScroll){
   const focused=$('.atlas-list .picked');
   if(focused)revealRow(focused);
  }
 }
 function pendingDraw(){
  if(finderOn()||!pendingPaint||!stage||!stage.isConnected||overlay.firstChild||tracking)return;
  paintRegion();
 }
 new MutationObserver(pendingDraw).observe(overlay,{childList:true});
 function regionalLabel(){
  const s=subset||locked;
  if(s)return s.error?'加载失败 · 点击重试':s.busy?'正在读取…':s.total+' 条'+(locked?' · 已锁定顺序':s.total>s.rows.length?' · 已读 '+s.rows.length:'');
  if(regionError)return '更新失败 · 点此重试';
  if(regionLoading)return '正在更新本区域…';
  if(regionTotal==null)return '正在读取鸟讯…';
  return partial()?'已读中匹配 '+shown.length+' 条':(scope==='cloud'?'我的 ':'公开 ')+regionTotal+' 条'+(regionTotal>area.length?' · 已读 '+area.length+' 条':'');
 }
 function scheduleRegion(){
  if(!remoteScope()||finderOn()||tracking||width<40||bottom-top<40)return;
  // Use the map centre, not the drawer height, to identify a gesture.
  // Expanding the records must not replace the list the user is reading.
  const key=[...center.map(v=>v.toFixed(8)),z,scope,publicFilter(),period,dates&&dates.startDate,dates&&dates.endDate,searchId,order,Math.round(width),Math.round(h)].join('/');
  if(regionKey===key)return;
  const initial=!regionKey&&!regionSpec;
  clearTimeout(regionTimer);
  const gen=++regionEpoch;
  regionKey=key;regionLoading=true;regionError=false;cursor='';waitingArea=false;
  const nw=gcj(point(0,top)),se=gcj(point(width,bottom));
  const spec={south:se[0],north:nw[0],west:nw[1],east:se[1],zoom:Math.max(3,z),
    origin:publicFilter()==='community'?'local':publicFilter()};
  if(dates)Object.assign(spec,dates);
  else if(period){
   const since=new Date();since.setDate(since.getDate()-period+1);
   spec.startDate=new Date(+since-since.getTimezoneOffset()*60000).toISOString().slice(0,10);
   spec.endDate=dateNow();
  }
  if(searchId)spec.speciesId=searchId;
  spec.sort=order;
  regionSpec=spec;
  const status=stage.querySelector('.no-sites');
  if(status&&!locked&&!subset&&!spot){
   status.textContent='正在读取这片区域的鸟讯…';
   status.setAttribute('role','status');
   status.classList.add('waiting-area');
  }
  if(open===2&&!locked&&!subset){
   const list=$('.atlas-list');
   if(list){
    list.classList.add('updating');
    list.querySelectorAll('.atlas-item').forEach((row,i)=>{
     const disabled=!canOpen(rowNodes[i]);
     row.classList.toggle('out-of-area',disabled);
     row.querySelectorAll('button').forEach(b=>b.disabled=disabled);
    });
   }
  }
  regionTimer=setTimeout(()=>{
   regionTimer=0;
   if(!currentRegion(gen))return;
   mapCall('cells',spec).then(result=>{
    if(!currentRegion(gen)||!Array.isArray(result.clusters)||regionError)return;
    cellEpoch=gen;groups=result.clusters.filter(g=>g.visibility===visibility()&&good([g.latitude,g.longitude])&&Number.isSafeInteger(g.count)&&g.count>0)
      .map(g=>({p:inverse([g.latitude,g.longitude]),count:g.count,bounds:limits(g)}));
    regionTotal=Number(result.total);
    if(!tracking&&!finderOn())draw();
   }).catch(()=>{}); // A missing aggregate still leaves individual rows usable.
   readRegion(gen,spec,'');
  },initial?0:networkDelay(120));
 }
 function currentRegion(gen){
  return gen===regionEpoch&&remoteScope()&&page==='map'&&stage&&stage.isConnected;
 }
 async function readRegion(gen,spec,next){
  if(waitingArea||!currentRegion(gen)||!spec||next&&regionLoading)return;
  waitingArea=true;
  try{
   const result=await mapCall('records',{...spec,cursor:next});
   if(!currentRegion(gen))return;
   if(!Array.isArray(result.items))throw Error();
   if(!next&&cellEpoch!==gen)groups=[];
   const batch=result.items.filter(admissible);
   area=next?unique(area.concat(batch)):batch;
   if(!next&&!locked&&!subset){heldScroll=0;activeKey=extraPoint?extraPoint.key:'';}

   regionTotal=Number.isSafeInteger(result.total)?result.total:area.length;
   cursor=typeof result.nextCursor==='string'&&next!==result.nextCursor?result.nextCursor:'';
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
 // Keep the original first matching pin in display order. Checking the
 // nearest nine buckets avoids a full scan for every row on large screens.
 function pinIndex(radius){
  const columns=Math.ceil(width/radius)+3,buckets=[],limit=radius*radius;
  function key(x,y){return (1+Math.floor(y/radius))*columns+1+Math.floor(x/radius);}
  function insert(item,index){
   const i=key(item.x,item.y);
   (buckets[i]||(buckets[i]=[])).push(item);
   item.rank=index;
  }
  function move(item,x,y){
   const i=key(item.x,item.y);
   if(i!==key(x,y)){
    buckets[i].splice(buckets[i].indexOf(item),1);
    item.x=x;item.y=y;insert(item,item.rank);
   }else{item.x=x;item.y=y;}
  }
  function find(x,y){
   let best=null;
   const k=key(x,y);
   for(let row=k-columns;row<=k+columns;row+=columns){
    for(let i=row-1;i<=row+1;i++){
     const group=buckets[i];if(!group)continue;
     for(let j=0;j<group.length;j++){
      const a=group[j],dx=x-a.x,dy=y-a.y;
      if((!best||a.rank<best.rank)&&dx*dx+dy*dy<limit)best=a;
     }
    }
   }
   return best;
  }
  return {find,insert,move};
 }
 function clusterDots(blocked){
  const grid=pinIndex(48);
  cellButtons=[];
  const focus=picked&&!picked.mine&&pulseUntil>Date.now()?xy(picked.p):null;
  for(const cell of groups){
   const [x,y]=xy(cell.p);
   if(x<24||x>width-24||y<top+23||y>bottom-23||blocked(x,y))continue;
   if(focus&&Math.hypot(focus[0]-x,focus[1]-y)<48)continue;
   const near=grid.find(x,y);
   if(near){near.count+=cell.count;near.bounds=union(near.bounds,cell.bounds);}
   else{const dot={...cell,x,y};grid.insert(dot,cellButtons.length);cellButtons.push(dot);}
  }
  return cellButtons.map(({x,y,count,p},i)=>{
   const selected=cellSelection&&distance(p,cellSelection)<.03;
   return '<button class="map-dot cell-dot'+(selected?' selected':'')+'" data-act="geo:cell,'+i+'" style="left:'+x+'px;top:'+y+'px" aria-label="'+count+' 条鸟讯，查看此位置观察"><span><i></i><b>'+ (count>999?'999+':count)+'</b></span></button>';
  }).join('');
 }
 function limits(g){
  const v=[g.minLatitude,g.maxLatitude,g.minLongitude,g.maxLongitude];
  return v.every(Number.isFinite)?v:[g.latitude,g.latitude,g.longitude,g.longitude];
 }
 function union(a,b){return [Math.min(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.max(a[3],b[3])];}
 // A location list owns its bounds and cursor. A second request for a new
 // viewport must not supersede the list while the camera is moving.
 async function readSelection(s,more){
  if(!s||s.busy||!s.spec||more&&!s.cursor)return;
  s.busy=true;s.error=false;
  const next=more?s.cursor:'';
  try{
   const result=await (scope==='cloud'?SocialUI.call('ownRows',{...s.spec,cursor:next}):
     mapCall('positionRows',{...s.spec,cursor:next}));
   if(subset!==s&&locked!==s)return;
   if(!Array.isArray(result.items))throw Error();
   const batch=result.items.filter(admissible).map(asRow).filter(Boolean);
   s.rows=[...new Map((more?s.rows:[]).concat(batch).map(r=>[r.key,r])).values()];
   if(!more&&s===subset&&s.rows.length){
    picked=s.rows[0];activeKey=picked.key;
   }
   s.total=Number.isSafeInteger(result.total)?result.total:s.rows.length;
   s.cursor=typeof result.nextCursor==='string'&&next!==result.nextCursor?result.nextCursor:'';
  }catch{s.error=true;}
  finally{
   s.busy=false;
   if(s===subset||s===locked)paintRegion();
  }
 }
 function inspectCell(i){
  const g=cellButtons[i];if(!g||Date.now()<ignore)return;
  const [s,n,a,b]=g.bounds,epsilon=.0000001;
  const spec={...regionSpec,south:Math.max(-90,s-epsilon),north:Math.min(90,n+epsilon),
   west:Math.max(-180,a-epsilon),east:Math.min(180,b+epsilon)};
  const target=inverse([(s+n)*.5,(a+b)*.5]);
  selectGroup([],g.p,spec,g.count);
  const d=Math.max(east((b-a)/360)/Math.max(80,width-100),
   Math.abs(project([n,0])[1]-project([s,0])[1])/Math.max(70,bottom-top-64));
  fly(target,d>0?clamp(Math.floor(Math.log2(1/(d*256))),z,Math.min(z+3,18)):z);
  readSelection(subset,false);
 }
 function selectGroup(list,p,spec,total){
  releaseList();dismissSearch();
  subset={rows:list,total:total||list.length,spec,cursor:'',busy:false,error:false};
  pulseUntil=Date.now()+1550;cellSelection=p;spot=null;wanted=false;moved=true;
  picked=list[0]||null;activeKey=picked?picked.key:'';
  slide(2);
 }
 const scale=()=>256*2**z;
 // Cache by point object, never account, area or record id. Expired lists
 // may be collected immediately. Check both coordinates for mutable points.
 const projectionCache=new WeakMap();
 function xy(p){
  let v=projectionCache.get(p);
  if(!v||v.lat!==p[0]||v.lon!==p[1]||v.street!==streets){
   const t=project(streets?gcj(p):p);
   v={lat:p[0],lon:p[1],street:streets,x:t[0],y:t[1]};
   projectionCache.set(p,v);
  }
  const a=displayCenter(),s=scale();
  return [ox+east(v.x-a[0])*s,oy+(v.y-a[1])*s];
 }
 function point(x,y){const c=displayCenter(),p=unproject([c[0]+(x-ox)/scale(),clamp(c[1]+(y-oy)/scale(),0,1)]);return streets?inverse(p):p;}
 function asRow(r){
  const v=r.displayLocation,a=v&&[v.latitude,v.longitude];
  if(!good(a)||r.status&&r.status!=='approved')return null;
  const cloud=r.visibility==='private';
  if(cloud&&(scope!=='cloud'||!SocialUI.own()))return null;
  const key=r.id||[r.speciesName,r.date,...a].join('_');
  return {key,p:v.system==='WGS84'||r.coordinateSystem==='WGS84'?a:inverse(a),name:r.speciesName||'待辨认',place:r.placeName||'',date:r.date||r.day||'',external:/^gbif_/i.test(key)||/gbif/i.test(r.source||''),cloud,r};
 }
 function collect(){
  const saved=Array.isArray(data.markedObservations)?data.markedObservations:[];
  const pub=regional()?area:((network.map||{}).items||[]).concat(area);
  const all=scope==='saved'?pub.concat(saved):pub,ids=new Set();
  rows=[];
  for(const r of all){
   const v=asRow(r);
   if(!v||ids.has(v.key))continue;
   ids.add(v.key);rows.push(v);
  }
  for(const r of records())if(good(r.point))rows.push({key:'mine_'+r.id,p:r.point,name:r.name,place:r.place,date:r.date,mine:true,r});
 }
 const marks=()=>data.siteMarks||[];
 function filterRows(panning=false){
  const since=new Date();since.setDate(since.getDate()-period+1);
  const start=new Date(+since-since.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const today=dateNow(),needle=q.toLowerCase().trim();
  shown=rows.filter(v=>(!match.length||match.includes(v.name))&&(!needle||searchId&&v.r.speciesId===searchId||[v.name,v.place,v.r.source].join(' ').toLowerCase().includes(needle))&&
   (dates?v.date&&v.date>=dates.startDate&&v.date<=dates.endDate:!period||v.date&&v.date>=start&&v.date<=today)&&
   ((scope==='all'||scope==='public')&&!v.cloud&&(v.mine?scope==='all':fromSource(v))||
    scope==='cloud'&&v.cloud||scope==='mine'&&v.mine||scope==='saved'&&marks().includes(v.key))&&
   (!radius||here&&distance(here,v.p)<=radius));
  // Server rows already respect the requested bounds. Local and saved
  // observations (and the temporary view while awaiting a new region)
  // must obey the same viewport. Keep the full source intact for 看全部.
  if(following&&!mode&&!finderOn()){
   const local=!remoteScope();
   shown=shown.filter(v=>!panning&&!local&&!v.mine||withinView(v));
   if(!locked&&!subset&&!extraPoint)picked=nearestPreview(shown);
  }
  if(here&&!remoteScope())shown.sort((a,b)=>distance(a.p,here)-distance(b.p,here));
  if(!shown.includes(picked))picked=shown.find(v=>v.key===selectedKey())||shown[0]||null;
  // A camera response replaces all row objects. Carry the exact ID into
  // the new ordered set, including detail paging and the next preview swipe.
  if(extraPoint){
   if(!locked&&!subset)extraPoint=shown.find(v=>v.key===extraPoint.key)||extraPoint;
   picked=extraPoint;
  }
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
  if(bottom-top<318&&bottom-top>=159){
   center[0]=wrap(center[0]+43/scale());
  }
  else if(r-l>1e-7&&(r-l)*scale()>width-158)center[0]=wrap(center[0]+24/scale());
 }
 let desiredFrame='',frameId=0,pulseUntil=0,inFlight=null;
 let centerX,centerY,displayPoint;
 function displayCenter(){
  if(!streets)return center;
  if(centerX!==center[0]||centerY!==center[1]){
   centerX=center[0];centerY=center[1];displayPoint=project(gcj(unproject(center)));
  }
  return displayPoint;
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
   else if(base.z!==z||Math.abs(east(base.x-displayCenter()[0])*scale())>rw*.22||
    Math.abs((base.y-displayCenter()[1])*scale())>rh*.22){
    warning.hidden=false;warning.textContent='正在更新底图…';
   }
   const r=await inFlight.promise;
   if(!fresh())return;
   if(!r||typeof r.image!=='string'||!(/^terrain\/[0-9a-f]{32}$/.test(r.image)||/^data:image\/(png|jpeg);base64,/.test(r.image)))throw 'bad-image';
   const img=new Image();
   img.alt='腾讯地图';img.decoding='async';
   await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no('bad-image');img.src=r.image;});
   if(!fresh())return;
   // Android can signal 'load' one paint before the image is compositable.
   // Keep the old attributed frame in place for that paint, and reject a
   // decode that completes after a gesture, permission change or exit.
   if(img.decode)try{await img.decode();}catch(e){if(!img.naturalWidth)throw 'bad-image';}
   if(!fresh())return;
   const expectScale=r.scale===2?2:1;
   if((img.naturalWidth!==rw*expectScale&&img.naturalWidth!==rw)||(img.naturalHeight!==rh*expectScale&&img.naturalHeight!==rh))throw 'bad-image';
   // Keep 1:1 logical Mercator pixels (rw x rh) so pins never drift from the base map.
   img.style.cssText='left:'+(ox-rw/2)+'px;top:'+(oy-rh/2)+'px;width:'+rw+'px;height:'+rh+'px';
   const replacing=!!(base&&!layer.hidden&&layer.firstChild);
   layer.textContent='';layer.appendChild(img);layer.style.transform='';
   layer.dataset.key=key;layer.hidden=false;warning.hidden=true;
   if(!replacing&&!Motion.less()&&img.animate)Motion.playEffect(img,[{opacity:.58},{opacity:1}],{duration:160});
   const projected=displayCenter();
   base={x:projected[0],y:projected[1],z,ox,oy};
   alignBase();
  }catch(code){
   if(!fresh())return;
   // Leave the currently displayed, correctly projected pixels under the
   // markers on a transient failure. Never persist or resurrect old frames.
   const transient=code===0||code===408||code===429||code===504||code==='timeout';
   const keep=transient&&online&&base&&base.z===z&&!layer.hidden&&
    Math.abs(east(base.x-displayCenter()[0])*scale())<rw*.42&&Math.abs((base.y-displayCenter()[1])*scale())<rh*.42;
   if(!keep){layer.textContent='';layer.dataset.key='';base=null;}
   warning.hidden=false;
   if(keep){warning.textContent=code===429?'请求配额已满 · 稍后重试':'底图未更新 · 点此重试';return;}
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
  if(native.mapRequest||native.fieldRead){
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
 function alignBase(x=offsetX,y=offsetY){
  if(!base)return;
  const layer=$('.atlas-tiles'),ratio=2**(z-base.z),origin=displayCenter();
  const dx=east(base.x-origin[0])*scale()+x,dy=(base.y-origin[1])*scale()+y;
  // Do not enlarge a district label to the size of the phone at street zoom.
  layer.hidden=ratio>2||ratio<.5||abs(dx)>width*1.4||abs(dy)>h*1.4;
  layer.style.transform=layer.hidden?'':'translate3d('+(ox-base.ox*ratio+dx)+'px,'+(oy-base.oy*ratio+dy)+'px,0) scale('+ratio+')';
 }
 function draw(live=false){
  if(!stage||!stage.isConnected||!center)return;
  const pins=[],grid=pinIndex(49),s=scale();
  // Mask the actual control rectangles, including the attribution gutter.
  const rootRect=stage.getBoundingClientRect();
  const avoid=['.atlas-tools','.atlas-scale','.tile-toggle','.atlas-coord'].map(sel=>$(sel).getBoundingClientRect()).filter(r=>r.width>0);
  const blocked=(x,y)=>avoid.some(r=>x+rootRect.left>r.left-26&&x+rootRect.left<r.right+26&&
   y+rootRect.top>r.top-26&&y+rootRect.top<r.bottom+26);
  if(!live)scheduleRegion();
  const aggregated=!finderOn()&&remoteScope()&&!partial()&&groups.length&&regionTotal>area.length;
  const chosenIndex=activeKey?shown.findIndex(v=>v.key===activeKey):subset||locked?-1:shown.indexOf(picked);
  let visible=0;
  for(let i=0;i<shown.length&&!finderOn();i++){
   const v=shown[i];if(aggregated&&!v.mine&&!(i===chosenIndex&&pulseUntil>Date.now()))continue;
   const [x,y]=xy(v.p);
   if(x<25||x>width-25||y<top+23||y>bottom-23)continue;
   if(blocked(x,y))continue;
   visible++;
   const g=grid.find(x,y);
   if(g){
    g.ids.push(i);
    if(i===chosenIndex)grid.move(g,x,y);
   }else{
    const dot={x,y,ids:[i]};
    grid.insert(dot,pins.length);pins.push(dot);
   }
  }
  let html=pins.map(({x,y,ids})=>{
   const active=ids.includes(chosenIndex),v=active?picked:shown[ids[0]],count=ids.length;
   const style=(active?'selected':v.mine?'personal':'')+(match.length?' type-'+match.indexOf(v.name):'');
   return '<button class="map-dot '+style+'" style="left:'+x+'px;top:'+y+'px" data-act="geo:pin,'+ids.join(',')+'" aria-label="'+esc((count>1?count+' 条鸟讯，':'')+v.name)+'" aria-pressed="'+active+'"><span><i></i><b>'+count+'</b></span></button>';
  }).join('');
  if(aggregated)html=clusterDots(blocked)+html;
  if(extraPoint&&chosenIndex===-1){
   const [x,y]=xy(extraPoint.p);
   if(x>=23&&x<=width-23&&y>=top+22&&y<=bottom-22&&!blocked(x,y))
    html+='<button class="map-dot selected" data-act="geo:focused" aria-label="查看当前鸟讯" style="left:'+x+'px;top:'+y+'px"><span><i></i><b>1</b></span></button>';
  }
  if(finderOn())html=BirdFinder.markers(xy,width,top,bottom,blocked,scale());
  if(bookmarksOn()&&!finderOn()){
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
  if(spot&&!mode&&!picked&&!finderOn()){
   const [x,y]=xy(spot.p);
   html+='<span class="geo-spot" style="left:'+x+'px;top:'+y+'px">'+icon('pin',29,true)+'</span>';
  }
  const a=unproject(center);
  const hint=$('.atlas-begin');
  const fresh=!finderOn()&&!pending&&!streets&&!mode&&!here&&!spot&&!rows.length&&!q&&!moved&&bottom-top>318&&width>=310;
  hint.hidden=!fresh;
  $('.tile-toggle').hidden=fresh;
  if(fresh)hint.style.cssText='left:'+((width-44)/2)+'px;top:'+(oy-6)+'px';
  const layer=$('.atlas-pins');
  // A list or tile callback need not destroy focus or restart the ripple.
  const pulse=!Motion.less()&&Date.now()<pulseUntil?pulseUntil:0;
  if(layer.pinMarkup!==html){
   layer.innerHTML=html;layer.pinMarkup=html;layer.pulse=0;
  }
  if(layer.pulse!==pulse){
   const ring=layer.querySelector('.site-wave');
   if(ring)ring.remove();
   const selected=layer.querySelector('.map-dot.selected');
   layer.pulse=pulse;
   if(selected)selected.classList.toggle('echo',!!pulse);
   if(selected&&pulse){
    const ring=document.createElement('i');ring.className='site-wave';
    ring.style.left=selected.style.left;ring.style.top=selected.style.top;
    ring.style.setProperty('--elapsed',(pulseUntil-Date.now()-1550)+'ms');
    selected.before(ring);
   }
  }
  const coords=$('.atlas-coord'),readout=a.map(n=>n.toFixed(4)+'°').join('　');
  if(coords.textContent!==readout)coords.textContent=readout;
  $('.atlas-grid').style.backgroundPosition=Math.round(ox-center[0]*s)+'px '+Math.round(oy-center[1]*s)+'px';
  const km=distance(point(ox,oy),point(ox+62,oy));
  const ruler=$('.atlas-scale'),metres=km>=1?km.toFixed(km>10?0:1)+' km':Math.round(km*1000)+' m';
  if(ruler.textContent!==metres)ruler.textContent=metres;
  const label=$('.view-total');if(label&&!finderOn()){
   const count=(subset||locked||remoteScope())?regionalLabel():'图中 '+visible+' 条 · 共 '+shown.length+' 条';
   if(count!==label.textContent)label.textContent=count;
  }
  if(mode)$('.pick-cursor').style.cssText='left:'+ox+'px;top:'+oy+'px';
  if(streets){
   const signature=[center[0],center[1],z,ox,oy,width,bottom-top,mapType].join('/');
   alignBase();
   if(!tracking&&signature!==desiredFrame){
    clearTimeout(tilesTimer);frameId++;desiredFrame=signature;
    tilesTimer=setTimeout(streetLayer,networkDelay(base?90:20));
   }
  }
 }
 function subtitle(v){
  const km=here&&v.p?distance(here,v.p):null;
  return [v.place||v.r.source,v.date,km===null?'':'约 '+(km<1?Math.round(km*1000)+' m':km.toFixed(1)+' km')].filter(Boolean).join(' · ');
 }
 function photo(v){
  if(v.mine)return v.r.photo;
  if(v.cloud)return v.r.media&&/^obs_[a-f0-9]{32}$/.test(v.key)?'api/api/v2/observations/'+v.key+'/photo':'';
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
  img.classList.remove('waiting-thumb');img.classList.add('stamp');img.alt='暂无照片';img.src='warbler.png';
 },true);
 // Older WebViews ignore loading=lazy. Limit network thumbnails to the
 // actual scrolling drawer and a single row on either side.
 let thumbnailObserver=null;
 function releaseThumbnails(){
  if(thumbnailObserver)thumbnailObserver.disconnect();
  thumbnailObserver=null;
 }
 function watchThumbnails(list){
  if(!window.IntersectionObserver)return;
  if(!thumbnailObserver)thumbnailObserver=new IntersectionObserver((entries,observer)=>{
   for(const e of entries){
    if(!e.isIntersecting)continue;
    const img=e.target;observer.unobserve(img);
    if(!img.isConnected||observer!==thumbnailObserver||!img.dataset.thumb)continue;
    img.src=img.dataset.thumb;delete img.dataset.thumb;
   }
  },{root:list,rootMargin:'76px 0px'});
  list.querySelectorAll('img[data-thumb]').forEach(img=>thumbnailObserver.observe(img));
 }
 function thumbnail(v,listing){
  const src=photo(v),alt=esc(credit(v));
  if(!src)return '<img class="stamp" src="warbler.png" alt="暂无照片">';
  const defer=listing&&window.IntersectionObserver&&src.startsWith('api/');
  return '<img decoding="async" '+(defer?'data-thumb':'src')+'="'+esc(src)+'" class="map-thumb waiting-thumb" alt="" data-credit="'+alt+'">';
 }
 document.addEventListener('load',e=>{
  const img=e.target;
  if(img.matches&&img.matches('.map-thumb.waiting-thumb')){
   img.classList.remove('waiting-thumb');
   img.alt=img.dataset.credit||'';
  }
 },true);
 function item(v,ind,listing=open===2){
  const guide=!!(v.r.speciesId||BirdIndex.find(v.name));
  const off=canOpen(v)?'':' disabled';
  const saved=marks().includes(v.key);
  const origin=v.cloud?'私密':v.mine?'本机':v.external?(v.r.source||'GBIF').split(' · ')[0]:'羽迹';
  const selected=v.key===activeKey;
  return '<div class="atlas-item'+(selected?' picked':'')+'"><button data-act="geo:record,'+ind+'"'+off+'>'+
   thumbnail(v,listing)+'<span><b>'+esc(v.name)+'<em class="site-origin">'+esc(origin)+'</em>'+'</b><small>'+esc(subtitle(v)||'地点未标注')+'</small></span></button>'+
   '<button class="site-jump" data-act="geo:focus,'+ind+'" aria-pressed="'+selected+'" aria-label="在地图定位'+esc(v.name)+'"'+off+'>'+icon('pin',19)+'<small>定位</small></button>'+
   (guide&&listing===true?'<button class="site-jump" data-act="geo:species,'+ind+'" aria-label="查看'+esc(v.name)+'图鉴"'+off+'>'+icon('journal',19)+'<small>图鉴</small></button>':
    v.cloud?'':circle('geo:save,'+ind,'mark',saved?'取消本机收藏':'收藏本条鸟讯',saved))+'</div>';
 }
 // The list is also the scroll/touch target. Keep it attached during pagination
 // and marker focus, even when the map behind it starts a new viewport request.
 function extendList(box,ordered,summary,footer,source){
  const list=box.querySelector('.atlas-list');
  if(!list||list._marks!==data.siteMarks||!list.children.length||!list.firstElementChild.classList.contains('atlas-item')||
     stale()||list.classList.contains('updating')||!list._append||!ordered.length||
     list.children.length>ordered.length||rowNodes.length>ordered.length)return false;
  // Reference equality rejects a new region, edited records or a reordered result.
  if(!rowNodes.every((v,i)=>v.r===ordered[i].r&&v.key===ordered[i].key))return false;
  rowNodes=ordered;
  const label=box.querySelector('.dock-grip b');
  if(label.textContent!==summary)label.textContent=summary;
  const foot=box.querySelector('.atlas-foot');
  if(foot&&foot.innerHTML!==footer)foot.innerHTML=footer;
  const current=list.querySelector('.picked'),index=ordered.findIndex(x=>x.key===activeKey);
  const next=list.children[index];
  if(current!==next){
   for(const node of [current,next])if(node){
    node.classList.toggle('picked',node===next);
    node.querySelector('.site-jump').setAttribute('aria-pressed',String(node===next));
   }
  }
  list._append(ordered,source);return true;
 }
 function dock(){
  const box=$('.atlas-dock');
  if(finderOn())return;
  box.classList.toggle('record-drawer',!mode);
  box.classList.toggle('regional',remoteScope());box.dataset.open=open;
  const expanded=open===2;
  const listing=expanded||foldedList,source=subset||locked,ordered=displayed();
  const title=mode?(mode==='edit'?'选择观察点':mode==='memo'?'标记笔记地点':'选择目的地'):
   listing?(subset||locked&&locked.atLocation?'此位置观察':q?'搜索结果':radius?'附近观察':'本区域观察'):
   q?'搜索结果':radius?'附近鸟讯':remoteScope()?'本区域鸟讯':'已读鸟讯';
  const gripLabel=locked&&expanded?'查看当前区域观察':(expanded?'收起':'展开')+(listing?'观察列表':'鸟讯');
  const summary='<div class="dock-row">'+(listing&&!mode?circle('geo:preview','back','返回本区域鸟讯'):'')+
   '<button class="dock-grip" data-act="geo:expand" aria-expanded="'+expanded+'" aria-label="'+gripLabel+'"><b>'+title+'</b><small class="view-total"></small></button>'+
   (mode?'':listing?circle('geo:sort','tune','调整鸟讯顺序'):btn('geo:advisor','出行顾问','trip-short','calendar'))+'</div>';
  const extras=(online?'':btn('geo:online','读公开鸟讯','','refresh'))+
   (online&&failed?btn('geo:retry','重试','','refresh'):'')+
   (cursorNow()?btn('geo:more','加载更多','','list'):'')+(online&&!pending&&!remoteScope()&&!source?btn('geo:area','搜索此区域','','search'):'');
  const message=source?(source.error?'加载失败 · 点击标题重试':source.busy?'正在读取此位置的鸟讯…':'此位置暂无符合条件的鸟讯'):
   regionLoading||pending?'正在读取鸟讯…':regionError||failed?'本次读取失败':online||q?'未找到匹配的鸟讯':'本机还没有带地点的记录';
  const one=extraPoint||picked;
  // Don't replace a displayed thumbnail when the settled response has
  // the same content. Reuse its buttons, updating the backing row objects.
  const previewKey=open===1&&!mode&&one?JSON.stringify([summary,one.key,activeKey,one.name,subtitle(one),photo(one),one.r.source,one.r.speciesId,marks().includes(one.key),canOpen(one),ordered.length>1]):'';
  if(previewKey&&box._previewKey===previewKey&&box.querySelector('.atlas-item')){
   const index=ordered.indexOf(one);
   if(index>=0&&rowNodes[index]&&rowNodes[index].key===one.key){
    rowNodes=ordered;return;
   }
  }
  box._previewKey=previewKey;
  const footer=extras+(source?btn('geo:regional','查看本区域','','pin'):
    !ordered.length?btn('geo:places','选择地点','','pin'):
    ordered.length===1&&!extras?'':btn('geo:fit','看全部','','expand'));
  if(expanded&&!mode&&extendList(box,ordered,title,footer,source)){
   box.querySelector('.dock-grip').setAttribute('aria-label',gripLabel);
   return;
  }
  stopGlide();
  rowNodes=ordered;
  if(one&&!expanded&&!rowNodes.includes(one))rowNodes=[one];
  // A preview can wrap backwards to the last item of a loaded page.
  const at=expanded&&activeKey&&!heldScroll?ordered.findIndex(v=>v.key===activeKey):-1;
  const count=Math.min(Math.max(listLimit(),at+12),ordered.length);
  const content=expanded?'<div class="atlas-list'+(stale()?' updating':'')+'">'+
    ordered.slice(0,count).map((v,i)=>item(v,i)).join('')+(ordered.length?'':'<p class="no-sites">'+message+'</p>')+'</div>':
    one?item(one,rowNodes.indexOf(one)):'<p class="no-sites">'+esc(spot?spot.name:message)+'</p>';
  const links=!mode&&open===1&&(one||remoteScope())?
   '<div class="dock-links"><button data-act="geo:legend" aria-label="查看鸟讯标记说明"><i></i>公开<i></i>仅自己</button>'+
   '<button data-act="guide">鸟种图鉴</button><button data-act="geo:list">全部记录'+icon('right',15)+'</button></div>':'';
  releaseThumbnails();
  box.innerHTML=summary+(mode?'<div class="pick-actions"><small>拖动地图对准中心，仅本机保存</small>'+btn('geo:use','选这里','primary')+'</div>':'')+
   (open>0&&(!mode||expanded)?content:'')+
   links+
   (expanded||(!ordered.length&&!mode&&open&&!remoteScope())?'<div class="atlas-foot">'+footer+'</div>':'');
  const list=box.querySelector('.atlas-list');
  if(list){
   for(const event of ['pointerdown','wheel','touchstart','keydown'])list.addEventListener(event,stopGlide,{passive:true});
   if(subset&&ordered.length&&!heldScroll&&!Motion.less()&&list.animate)
    Motion.playEffect(list,[{opacity:.25,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:235,easing:'cubic-bezier(.16,.76,.25,1)'});
   watchThumbnails(list);
   list._marks=data.siteMarks;
   let end=count,batch=ordered,selection=source;
   const append=()=>{
    const next=Math.min(end+48,batch.length);
    list.insertAdjacentHTML('beforeend',batch.slice(end,next).map((v,i)=>item(v,end+i)).join(''));
    end=next;watchThumbnails(list);
   };
   list._append=(all,s)=>{
    batch=all;selection=s;
    if(end<batch.length&&list.scrollHeight-list.scrollTop-list.clientHeight<240)append();
   };
   list.scrollTop=heldScroll;
   list.onscroll=()=>{
    if(!list.isConnected)return;
    heldScroll=list.scrollTop;
    if(list.scrollHeight-list.scrollTop-list.clientHeight>156)return;
    if(end<batch.length)append();
    else if(cursorNow()&&!stale()&&!regionError&&!waitingArea&&!(selection&&(selection.busy||selection.error)))more();
   };
  }
  const grip=$('.dock-grip');
  const row=box.querySelector('.atlas-item button:first-child');
  if(open===1&&row&&shown.length>1&&!mode){
   // Swipe the preview without moving the map underneath the dock.
   let start=null,rebound;
   const release=()=>{
    const from=row.style.transform;
    start=null;row.style.transform='';
    if(from&&row.animate&&!Motion.less())
     rebound=Motion.playEffect(row,[{transform:from},{transform:'none'}],{duration:170,easing:'cubic-bezier(.18,.8,.18,1)'});
   };
   row.addEventListener('touchstart',e=>{
    if(rebound)rebound.cancel();
    start=e.touches.length===1?e.touches[0]:null;
   },{passive:true});
   row.addEventListener('touchcancel',release);
   row.addEventListener('touchmove',e=>{
    if(!start||e.touches.length!==1)return release();
    const dx=e.touches[0].clientX-start.clientX,dy=e.touches[0].clientY-start.clientY;
    if(abs(dy)>10&&abs(dy)>abs(dx))return release();
    if(abs(dx)>5&&!Motion.less())row.style.transform='translateX('+clamp(dx*.28,-34,34)+'px)';
   },{passive:true});
   row.addEventListener('touchend',e=>{
    if(!start||!e.changedTouches.length)return release();
    const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
    if(abs(dx)<42||abs(dx)<abs(dy)*1.4||stale())return release();
    if(e.cancelable)e.preventDefault();
    start=null;row.style.transform='';
    const here=shown.indexOf(picked),by=dx<0?1:-1;
    choose(here<0?(by>0?0:shown.length-1):(here+by+shown.length)%shown.length,by);
   });
  }
  const gesture=new FieldKit.SheetSnap();
  let sy=null;
  function cancel(){
   sy=null;gesture.cancel();draggingSheet=false;box.style.transform='';box.classList.remove('tracking');
   requestAnimationFrame(pendingDraw);
  }
  grip.addEventListener('touchcancel',cancel);
  grip.addEventListener('touchmove',e=>{
   if(sy==null||gesture.move(e)===null)return cancel();
   if(width!==w||Motion.less())return;
   const dy=e.touches[0].clientY-sy;
   if(abs(dy)<3)return;
   if(e.cancelable)e.preventDefault();
   box.classList.add('tracking');
   const room=box.offsetHeight-48;
   box.style.transform='translateY('+clamp(dy*(dy>0?.75:.32),-48,Math.max(0,room))+'px)';
  },{passive:false});
  grip.addEventListener('touchstart',e=>{gesture.begin(e);draggingSheet=gesture.active();sy=draggingSheet?e.touches[0].clientY:null;},{passive:true});
  grip.addEventListener('touchend',e=>{
   if(sy==null)return;
   const dy=e.changedTouches[0].clientY-sy;
   const y=box.getBoundingClientRect().top,direction=gesture.end(e);cancel();
   if(direction){
    if(e.cancelable)e.preventDefault();
    const up=direction==='up';
    if(open===2&&!mode&&!up)foldedList=true;
    slide(mode?(up?2:1):up?(open===0&&!foldedList?1:2):0,y);
   }
   else if(abs(dy)>3)settle(box,y);
  });
 }
 let sheetMotion=null;
 function stopSlide(){
  if(sheetMotion)sheetMotion.cancel();
  sheetMotion=null;
 }
 function slide(to,y){
  const surface=$('.atlas-surface');
  const origin=oy+surface.getBoundingClientRect().top-stage.getBoundingClientRect().top;
  stopSlide();
  const node=$('.atlas-dock'),prior=y==null?node.getBoundingClientRect().top:y;
  if(node.getAnimations)node.getAnimations().forEach(a=>a.cancel());
  stopGlide();
  // Keep the same list's anchor on fold. A different pin must start at row one.
  if(open===2&&to===0)anchor();
  open=to;
  if(to===2)foldedList=false;
  refresh();
  // A drawer can cover all the marks in a small window. Preserve a deliberate
  // pan, but keep the automatic overview useful when it has no pins left.
  if(!remoteScope()&&!moved&&!mode&&!here&&!spot&&shown.length&&!$('.map-dot')){fit();position();}
  settle(node,prior);
  // Translate the common parent so the pins, reticle, grid and streets move
  // by exactly the same amount (also during a simultaneous camera flight).
  settleSurface(origin);
  const list=node.querySelector('.atlas-list'),active=list&&list.querySelector('.picked');
  if(active&&!heldScroll)revealRow(active);
 }
 function settleSurface(origin){
  const surface=$('.atlas-surface'),dy=origin-oy;
  if(Math.abs(dy)>1&&surface.animate&&!Motion.less()&&!tracking){
   sheetMotion=Motion.playEffect(surface,[{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],
    {duration:205,easing:'cubic-bezier(.22,.78,.21,1)'});
  }
 }
 function settle(node,prior){
  const dy=prior-node.getBoundingClientRect().top;
  if(!Motion.less()&&node.animate&&dy)Motion.playEffect(node,[{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],{duration:205,easing:'cubic-bezier(.22,.78,.21,1)'});
 }
 function refresh(reframe=false){
  dock();layout();if(reframe||!center)fit();position();
 }
 function view(){
  return '<section class="atlas"><div class="atlas-surface" aria-label="鸟讯地图"><div class="atlas-grid"></div><div class="atlas-tiles"></div><div class="atlas-pins"></div>'+
   (mode?'<span class="pick-cursor">'+icon('pin',34,true)+'</span>':'')+'</div>'+
   '<div class="atlas-head"><div class="atlas-query">'+circle('back','back','返回')+'<label>'+icon('search',18)+'<input type="search" id="place-search" aria-label="搜索已读地点或鸟种" placeholder="搜索鸟种" maxlength="48" value="'+esc(q)+'"></label>'+
    '<button class="reset-taxon" data-act="geo:clearQuery" aria-label="清除鸟种搜索"'+(q?'':' hidden')+'>'+icon('cross',16)+'</button>'+btn('geo:places','地点','geo-place','pin')+circle('geo:filterFold','tune','收起筛选')+'</div><div class="atlas-filters" id="atlas-filters"></div></div>'+
   '<div class="atlas-tools">'+circle('geo:locate','navigate','定位我',true)+circle('geo:bookmarks','mark','收藏地点')+'<button class="find-clue" aria-label="找鸟" data-act="geo:finder">'+icon('leaf',20)+'<span>找鸟</span></button>'+iconBtn('plus','plus','放大地图')+iconBtn('minus','minus','缩小地图')+'</div>'+
   '<button hidden class="atlas-begin" data-act="geo:tiles"><img src="reeds.jpg" alt=""><b>载入腾讯地图 '+icon('right',15)+'</b><small>当前仅显示离线坐标网格</small></button>'+
   '<span class="atlas-coord"></span><span class="atlas-scale"></span>'+
   '<button class="tile-toggle" data-act="geo:tiles">'+(streets?(mapLabels[mapType]||'腾讯地图'):'载入腾讯地图')+'</button>'+
   '<button class="atlas-no" aria-live="polite" data-act="geo:retryTiles" hidden>底图暂缺</button><div class="atlas-dock"></div></section>';
 }
 let pinUntil=0,dropPoint=null,placePin=null,filtersFolded=false;
 function stopPin(){
  const el=$('.pin-drop');if(el)el.remove();dropPoint=null;
 }
 function finishPin(){
  const p=dropPoint;stopPin();if(p)namePlace(p);
 }
 function pinGesture(){
  const b=$('.atlas-tools [data-act="geo:bookmarks"]');if(!b)return;
  let timer,start=null;
  function shift(e){
   if(!dropPoint)return;
   const r=stage.getBoundingClientRect(),x=clamp(e.clientX-r.left,24,width-24),y=clamp(e.clientY-r.top,Math.min(oy,top+40),Math.max(oy,bottom-16));
   dropPoint=point(x,y);
   const pin=$('.pin-drop .drop-target');
   pin.style.left=x+'px';pin.style.top=y+'px';
  }
  placePin=e=>{
   if(!stage||!b.isConnected||mode||finderOn())return;
   stopPin();dropPoint=unproject(center);
   const box=document.createElement('section');box.className='pin-drop';
   box.innerHTML='<div class="drop-target" role="img" aria-label="收藏位置">'+icon('pin',39,true)+'</div><div>'+circle('geo:dropStop','cross','取消收藏')+'<b>拖动或点按选位置</b>'+circle('geo:dropKeep','check','确认收藏')+'</div>';
   stage.appendChild(box);
   const r=stage.getBoundingClientRect();
   shift(e||{clientX:r.left+ox,clientY:r.top+oy});
   track(box.firstElementChild);
   box.onclick=click=>{if(click.target===box)shift(click);};
   pinUntil=Date.now()+800;
  };
  function begin(e){
   if(e.button!==0||!e.isPrimary||mode||finderOn())return;
   clearTimeout(timer);start=e;
   timer=setTimeout(()=>{
    if(!b.isConnected||!start)return;
    placePin(start);
   },420);
  }
  function track(node){
   node.onpointerdown=e=>{start=e;node.setPointerCapture(e.pointerId);if(node===b)begin(e);};
   node.onpointermove=e=>{
    if(!start||e.pointerId!==start.pointerId)return;
    if(dropPoint)shift(e);
    else if(Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>12)clearTimeout(timer);
   };
   node.onpointerup=node.onpointercancel=e=>{
    clearTimeout(timer);start=null;
    if(dropPoint)pinUntil=Date.now()+500;
    if(e.type==='pointercancel')stopPin();
   };
  }
  track(b);
 }
 const scopes={all:'全部鸟讯',public:'仅公开',mine:'本机观察',cloud:'账号私密',saved:'收藏鸟讯'};
 const sources={all:'全部来源',community:'羽迹鸟友',external:'外部鸟讯'};
 function sourceChoices(){
  const active=scope==='all'||scope==='public';
  return '<div class="geo-sources">'+Object.keys(sources).map(k=>
   '<button data-act="geo:'+(k==='all'?'source,all':'setScope,'+k)+'" aria-pressed="'+(active&&sourceFilter===k)+'">'+sources[k]+'</button>'
  ).join('')+'</div>';
 }
 function scopePanel(){
  const label=scope==='cloud'?'仅查看账号中的私密观察。':'“全部鸟讯”包括本机观察。仅公开时隐藏本机记录。';
  sheet('显示哪些观察',label,
   '<div class="geo-grid map-scopes">'+Object.keys(scopes).map(k=>btn('geo:setScope,'+k,scopes[k],scope===k?'primary':'secondary')).join('')+
   btn('geo:bookmarks','收藏地点','secondary','mark')+'</div>'+
   '<h3>公开鸟讯来源</h3>'+sourceChoices()+'<small>外部鸟讯包括 iNaturalist、Birda 等经 GBIF 汇入的记录。选择来源会切回公开鸟讯。</small>');
 }
 Object.assign(paths,{mapStack:'M12 3l10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',navigate:'M3.4 10.2 21 3l-7.2 17.6-2.5-7.9z'});
 function tabs(){
  toolbarState();
  $('.atlas-filters').innerHTML=[['time',dates?(dates.startDate===dates.endDate?dates.startDate.slice(5):'自选日期'):period?(period===1?'今天':'近 '+period+' 天'):'观察日期'],['scope',publicFilter()==='all'?scopes[scope]:sources[publicFilter()]]].map(([a,s])=>'<button data-act="geo:'+a+'">'+(a==='time'?icon('calendar',17):'')+s+icon('right',14)+'</button>').join('')+
   '<button class="extra-filter" aria-label="地图与筛选" data-act="geo:layers" data-hint="底图与筛选">'+icon('mapStack',20)+'</button>';
  $('.reset-taxon').hidden=!q;
  $('.atlas-query input').placeholder=match.length?'已选 '+match.length+' 种 · 搜索':'搜索鸟种';
  $('.extra-filter').classList.toggle('chosen',!!(match.length||radius||publicFilter()!=='all'));
  $('.atlas-filters').classList.toggle('watching',!!match.length);
  const previous=$('.atlas-watch');if(previous)previous.remove();
  if(match.length||radius){
   const el=document.createElement('div');el.className='atlas-watch';
   el.innerHTML=match.map((name,j)=>'<button class="type-'+j+'" data-act="geo:watchPicker">'+esc(name)+'</button>').join('')+(radius?btn('geo:radius',radius+' km',''):'')+circle('geo:clearWatch','cross','清除找鸟和距离条件');
   $('.atlas-head').appendChild(el);
  }
 }
 function position(){
  if(!stage||!stage.isConnected)return;
  layout();
  stage.style.setProperty('--geo-top',(top+4)+'px');
  stage.classList.toggle('low',bottom-top<318);
  stage.classList.toggle('tight',bottom-top<159);
  stage.classList.toggle('shallow',bottom-top<193);
  stage.classList.toggle('short-map',bottom-top<318);
  const locate=stage.querySelector('[data-act="geo:locate"]');
  locate.classList.toggle('has-fix',!!here);
  locate.setAttribute('aria-busy',String(waiting));
  locate.setAttribute('aria-label',here?'回到上次定位，精度约 '+Math.round(accuracy)+' 米':'定位我');
  stage.style.setProperty('--geo-end',(h-bottom+4)+'px');
  stage.style.setProperty('--geo-side',(w-width)+'px');
  draw();
 }
 function zoom(d,x=ox,y=oy){
  moved=true;wanted=false;
  if(!tracking){takeOver();onExplore();}
  const a=point(x,y);
  const level=clamp(z+d,streets?3:2,18),s=256*2**level,t=project(streets?gcj(a):a);
  const dest=unproject([wrap(t[0]-(x-ox)/s),clamp(t[1]-(y-oy)/s,0,1)]);
  fly(streets?inverse(dest):dest,level,!tracking);
  if(!finderOn()){filterRows(true);refresh();}

 }
 function clearFlight(){
  if(flight)cancelAnimationFrame(flight);
  offsetX=offsetY=flight=0;
  if(stage&&stage.isConnected){
   stage.querySelector('.atlas-pins').style.transform='';
   stage.querySelector('.atlas-tiles').style.transition='';
  }
 }
 // Begin a manual gesture at the currently visible point, not the
 // future destination. A tap alone should never interrupt a locate glide.
 function takeOver(){
  if(!flight)return;
  const visible=point(ox-offsetX,oy-offsetY);
  clearFlight();center=project(visible);
  draw(true);
 }
 function onExplore(){
  dismissSearch();spot=null;
  // Explicit locate preserves scroll order until the user takes the map
  // elsewhere. Panning, zooming and choosing another place are fresh views.
  const folded=foldedList;
  releaseList();foldedList=folded;following=true;pinName='';
  picked=null;cellSelection=null;pulseUntil=0;
  if(finderOn())BirdFinder.explore();
 }
 function fly(p,level=z,animate=true){
  if(!good(p)||!stage||!stage.isConnected)return;
  // Retarget from the visible centre, including the remainder of a prior flight.
  const startZoom=z,a=displayCenter(),b=project(streets?gcj(p):p);
  const dx=east(b[0]-a[0])+offsetX/scale(),dy=b[1]-a[1]+offsetY/scale();
  clearFlight();
  const canvas=$('.atlas-pins'),layer=$('.atlas-tiles'),rect=stage;
  const length=Math.hypot(dx,dy)*scale(),far=length>Math.max(w,h)*2.3;
  center=project(p);z=level;
  // Stage the destination immediately. Move the old attributed view and new
  // markers together on the compositor, then request just one settled image.
  if(animate&&!Motion.less()&&!tracking&&length>3&&!far&&level===startZoom){
   const n=scale(),duration=clamp(190+length*.22,195,370);
   const began=performance.now();
   draw();
   const move=now=>{
    if(!rect.isConnected||stage!==rect)return;
    const f=Math.max(0,1-(now-began)/duration)**3;
    if(f>0){
     offsetX=dx*n*f;offsetY=dy*n*f;
     canvas.style.transform='translate3d('+offsetX+'px,'+offsetY+'px,0)';
     alignBase(offsetX,offsetY);
     flight=requestAnimationFrame(move);
    }else{canvas.style.transform='';offsetX=offsetY=flight=0;alignBase();}
   };
   move(began);
  }else{
   draw();
   if(far&&animate&&!Motion.less()&&canvas.animate)Motion.playEffect(canvas,[{opacity:.4},{opacity:1}],{duration:200});
  }
 }
 function foldForMap(){
  if(mode||finderOn()||width!==w||!open)return;
  const box=$('.atlas-dock');
  box.classList.add('map-moving');
  box.style.setProperty('--travel',Math.max(0,box.offsetHeight-50)+'px');
 }
 function unfoldMap(){
  const box=$('.atlas-dock');
  if(box)box.classList.remove('map-moving');
 }
 function gesture(){
  const surface=$('.atlas-surface');
  let drag=null,raf=0;
  // When the expanded list overlays the map, even a swipe starting in the
  // exposed strip belongs to the drawer. A side-by-side map remains usable.
  const dock=stage.querySelector('.atlas-dock');
  const covered=()=>!!overlay.firstElementChild||!!stage.querySelector('.taxon-results')||
   (dock.dataset.open==='2'&&dock.offsetWidth>=stage.clientWidth-1);
  function start(x,y,n=0){
   if(covered())return;
   stopSlide();
   drag={x,y,n,z,origin:displayCenter(),started:false};
  }
  function move(x,y,n=0){
   if(!drag)return;
   if(n||Math.hypot(x-drag.x,y-drag.y)>=5){
    if(!drag.started){
     takeOver();drag.origin=displayCenter();
     // A pinch can start after a one-finger pan, while the markers
     // still have the compositor offset of that pan.
     if(tracking&&n){
      cancelAnimationFrame(raf);raf=0;
      $('.atlas-pins').style.transform='';draw(true);
     }
     drag.started=true;
    }
    moved=true;wanted=false;cellSelection=null;
    if(!tracking){
     tracking=true;frameId++;desiredFrame='';clearTimeout(tilesTimer);
     // Cancel a queued lookup at touch-move rather than letting it fire
     // under the finger. An out-and-back gesture still needs a fresh queue.
     if(regionTimer){
      clearTimeout(regionTimer);regionTimer=0;regionKey='';
     }
     onExplore();foldForMap();
    }
   }
   if(n&&drag.n){
    // A transformed surface moves under the fingertips. Its parent
    // stays in the same coordinate space throughout the pinch.
    const rect=stage.getBoundingClientRect();
    const factor=clamp(n/drag.n,2**((streets?3:2)-drag.z),2**(18-drag.z));
    drag.factor=factor;drag.cx=x;drag.cy=y;
    const tx=(x-rect.left)-(drag.x-rect.left)*factor,ty=(y-rect.top)-(drag.y-rect.top)*factor;
    surface.style.transformOrigin='0 0';
    surface.style.transform='translate3d('+tx+'px,'+ty+'px,0) scale('+factor+')';
    ignore=Date.now()+300;return;
   }
   if(n||drag.n||Math.hypot(x-drag.x,y-drag.y)<5)return;
   ignore=Date.now()+250;
   const shifted=unproject([wrap(drag.origin[0]+(drag.x-x)/scale()),clamp(drag.origin[1]+(drag.y-y)/scale(),0,1)]);
   center=project(streets?inverse(shifted):shifted);
   if(!raf)raf=requestAnimationFrame(()=>{
    raf=0;if(!drag||!stage||!stage.isConnected)return;
    // Move the compositor layers together, defer DOM and projection work.
    const s=scale(),a=displayCenter(),dx=east(drag.origin[0]-a[0])*s,dy=(drag.origin[1]-a[1])*s;
    $('.atlas-pins').style.transform='translate3d('+dx+'px,'+dy+'px,0)';
    $('.atlas-grid').style.backgroundPosition=Math.round(ox-center[0]*s)+'px '+Math.round(oy-center[1]*s)+'px';
    alignBase();
   });
  }
  function stop(e){
   if(!drag)return;
   const changed=tracking;
   if(drag.factor){
    surface.style.transform='';
    if(!e||e.type!=='touchcancel'){
     const r=stage.getBoundingClientRect(),s=256*2**drag.z;
     z=clamp(drag.z+Math.round(Math.log2(drag.factor)),streets?3:2,18);
     const nx=drag.origin[0]+(drag.x-r.left-ox)/s-(drag.cx-r.left-ox)/scale();
     const ny=drag.origin[1]+(drag.y-r.top-oy)/s-(drag.cy-r.top-oy)/scale();
     const p=unproject([nx,clamp(ny,0,1)]);
     center=project(streets?inverse(p):p);
    }
   }
   drag=null;cancelAnimationFrame(raf);raf=0;tracking=false;
   if(!stage||!stage.isConnected)return;
   if(changed){
    const now=performance.now();
    quietUntil=now+(now-lastPanEnd<420?185:90);
    lastPanEnd=now;
    $('.atlas-pins').style.transform='';
    unfoldMap();
    if(!finderOn()){filterRows(true);refresh();}
    else {position();BirdFinder.settle();}
   }
   pendingDraw();
  }
  const touch=(e,fn)=>{
   const [a,b]=e.touches;if(!a)return;
   fn(b?(a.clientX+b.clientX)/2:a.clientX,b?(a.clientY+b.clientY)/2:a.clientY,b?Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY):0);
  };
  surface.addEventListener('click',e=>{if(!e.target.closest('button')&&taxonSession)dismissSearch();});
  surface.addEventListener('touchstart',e=>{
   // Ignore the compatibility click produced by the drag itself. A new
   // physical touch can tap a marker immediately after the drag ends.
   if(e.touches.length===1&&!tracking)ignore=0;
   touch(e,start);
  },{passive:true});
  surface.addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault();touch(e,move);},{passive:false});
  surface.addEventListener('touchend',e=>{stop(e);if(e.touches.length)touch(e,start);});
  surface.addEventListener('touchcancel',stop);
  surface.onmousedown=e=>start(e.clientX,e.clientY);
  surface.onmousemove=e=>{if(e.buttons===1)move(e.clientX,e.clientY);};
  surface.onmouseup=surface.onmouseleave=stop;
  surface.onwheel=e=>{e.preventDefault();if(covered())return;const r=surface.getBoundingClientRect();zoom(e.deltaY<0?1:-1,e.clientX-r.left,e.clientY-r.top);};
 }
 function collapse(){
  if($('.taxon-results')){dismissSearch();return true;}
  if(stage&&$('.pin-drop')){stopPin();return true;}
  if(finderOn())return BirdFinder.back();
  if(open!==2&&!foldedList)return false;
  releaseList();slide(1);return true;
 }
 function update(){
  if(!stage||!stage.isConnected)return;
  if(wanted&&!pending){center=null;wanted=false;}
  collect();filterRows();tabs();refresh();
 }
 // Keep the last camera only in memory. The optional persistent preference
 // contains a layer name, never coordinates or location permission.
 let recentView=null;
 const remembered=()=>['hybrid','roadmap','satellite'].includes(data.autoLayer);
 function rememberControl(){
  if(!native.mapRequest)return '';
  return '<label class="layer-choice"><input id="remember-map" type="checkbox"'+(remembered()?' checked':'')+'><span>下次打开鸟讯地图自动联网<small>仅记住底图类型，不保存位置。关闭底图或停止联网即可取消。</small></span></label>';
 }
 function mount(){
  if(page!=='map'){
   if(stage){
    if(streets&&!mode&&scope!=='cloud'&&center&&!finderOn())recentView={center:center.slice(),z};
    lastPanEnd=-Infinity;quietUntil=0;
    stopSlide();clearFlight();clearTimeout(tilesTimer);frameId++;tracking=draggingSheet=false;
    clearTimeout(regionTimer);regionTimer=0;regionEpoch++;regionKey='';regionLoading=waitingArea=false;
    releaseThumbnails();stage=null;inFlight=null;placePin=null;choices=[];taxonSession=null;
    if(native.releaseTerrain)native.releaseTerrain();
    mapJobs.forEach(v=>{clearTimeout(v.timer);v.reject('superseded');});mapJobs.clear();
    waiting=false;if(native.cancelFix)native.cancelFix();
   }
   return;
  }
  stage=$('.atlas');stage.classList.toggle('tencent',streets);
  stage.classList.toggle('roadmap',streets&&mapType==='roadmap');
  stage.classList.toggle('satellite',streets&&mapType!=='roadmap');
  base=null;desiredFrame='';
  bindToolbar();update();gesture();pinGesture();
  if(finderOn())BirdFinder.remount();
  const input=$('#place-search');
  let delay;
  const search=()=>{
   const value=input.value.trim();
   clearTimeout(delay);
   if(!value){dismissSearch(false);return;}
   const local=BirdIndex.match(value,Number.MAX_SAFE_INTEGER);
   const session=taxonSession={value,local,limit:24,offset:0,busy:false,error:false,remote:[],more:!!(online&&native.fieldRead)};
   showChoices(session,true);
   if(session.more)delay=setTimeout(()=>readTaxa(session),270);
  };
  input.oninput=e=>{
   if(e.isComposing||q===input.value)return;
   const constrained=!!searchId;
   releaseList();searchId='';q=input.value;open=1;
   $('.reset-taxon').hidden=!q;
   if(constrained&&remoteScope()){resetRegion();area=[];collect();}
   filterRows();refresh(!regional());search();
  };
  input.onfocus=search;
  input.onclick=()=>{if(!$('.taxon-results')&&input.value.trim())search();};
  input.oncompositionstart=()=>{clearTimeout(delay);dismissSearch(false);};
  input.oncompositionend=()=>{if(q!==input.value)input.oninput({});};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){
   const exact=choices.find(v=>[v.name,v.scientific,v.english].some(s=>s&&s.toLowerCase()===q.trim().toLowerCase()));
   if(exact)return selectTaxon(exact);
   dismissSearch();if(!mode)slide(2);
  }};
 }
 function toolbarState(){
  const control=$('[data-act="geo:filterFold"]'),active=!!(dates||period||scope!=='all'||match.length||radius||publicFilter()!=='all');
  if(!control)return;
  // The independent walkthrough preview intentionally has no live camera.
  const panel=control.closest('.atlas'),fold=panel===stage&&filtersFolded;
  panel.classList.toggle('filters-folded',fold);
  control.classList.toggle('applied',active);
  control.setAttribute('aria-controls','atlas-filters');
  control.setAttribute('aria-expanded',String(!fold));
  const label=(fold?'展开':'收起')+'筛选'+(active?'，已有筛选条件':'');
  control.setAttribute('aria-label',label);control.dataset.hint=label;
 }
 function foldFilters(fold){
  if(!stage||filtersFolded===fold)return;
  dismissSearch();filtersFolded=fold;
  const from=oy;
  toolbarState();position();
  if(!flight)settleSurface(from);
  const line=$('.atlas-filters');
  if(!fold&&!Motion.less()&&line.animate)Motion.playEffect(line,[{transform:'translateY(-9px)',opacity:.3},{transform:'none',opacity:1}],{duration:195,easing:'ease-out'});
 }
 function bindToolbar(){
  const head=$('.atlas-head');
  let first=null;
  head.addEventListener('touchstart',e=>{first=e.touches.length===1?e.touches[0]:null;},{passive:true});
  head.addEventListener('touchcancel',()=>{first=null;});
  head.addEventListener('touchend',e=>{
   const start=first,t=e.changedTouches[0];first=null;
   if(!start||!t||e.touches.length||t.identifier!==start.identifier||
     Math.abs(t.clientX-start.clientX)>=36||Math.abs(t.clientY-start.clientY)<=28)return;
   if(e.cancelable)e.preventDefault();
   foldFilters(t.clientY<start.clientY);
  },{passive:false});
 }
 let choices=[],taxonSession=null;
 async function readTaxa(s){
  if(!s||s!==taxonSession||s.busy||!s.more||!online)return;
  s.busy=true;s.error=false;searchFooter(s);
  try{
   const result=await mapCall('taxa',{q:s.value,offset:s.offset});
   if(s!==taxonSession||!stage||!online)return;
   if(!Array.isArray(result.items))throw Error();
   s.remote.push(...BirdIndex.add(result.items));s.offset+=result.items.length;
   s.more=!!result.items.length&&!!result.hasMore;
  }catch(e){s.error=true;}
  finally{
   s.busy=false;
   if(s===taxonSession)showChoices(s);
  }
 }
 function searchFooter(s){
  const footer=$('.taxon-footer');if(!footer)return;
  footer.innerHTML=(s.local.length>s.limit?btn('geo:localTaxa','更多本机鸟种','secondary top'):'')+
   (s.busy?'<small role="status">正在查找公开图鉴…</small>':s.more?btn('geo:moreTaxa',s.error?'重试在线搜索':'更多在线鸟种','secondary top'):'');
 }
 function showChoices(s,reset=false){
  let host=$('.taxon-results');
  if(!host){
   host=document.createElement('div');host.className='taxon-results';
   host.innerHTML='<div class="between"><small>选择鸟种，查询地图范围</small>'+circle('geo:hideSearch','cross','关闭鸟种搜索')+'</div><div class="taxon-list"></div><div class="taxon-footer"></div>';
   stage.appendChild(host);
   host.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault();};
  }
  // Append to a stable local order. Never replace a row beneath the finger
  // just because the first online page arrived before pointerup.
  if(reset){choices=[];host.scrollTop=0;host.querySelector('.taxon-list').textContent='';}
  const list=host.querySelector('.taxon-list'),known=new Set(choices.map(b=>b.id));
  const next=[];
  for(const b of s.local.slice(0,s.limit).concat(s.remote)){
   if(known.has(b.id))continue;
   known.add(b.id);next.push(row('geo:taxon,'+choices.length,b.name||b.english,b.scientific,'leaf',birdPhoto(b.scientific)));choices.push(b);
  }
  if(next.length){
   if(list.firstElementChild&&list.firstElementChild.tagName==='P')list.textContent='';
   list.insertAdjacentHTML('beforeend',next.join(''));
  }else if(!choices.length)list.innerHTML='<p>'+(s.more&&!s.error?'正在搜索鸟种…':'暂无匹配鸟种，可换用学名。')+'</p>';
  searchFooter(s);
 }
 function dismissSearch(blur=true){
  const el=$('.taxon-results');if(el)el.remove();choices=[];taxonSession=null;
  if(blur&&$('#place-search'))$('#place-search').blur();
 }
 function selectTaxon(b){
  if(!b)return;
  dismissSearch();releaseList();
  q=b.name||b.english||b.scientific;searchId=BirdIndex.remote(b.id)?b.id:'';
  $('#place-search').value=q;match=[];open=1;
  resetRegion();if(remoteScope())area=[];
  collect();filterRows();tabs();refresh(!regional());
 }
 let moved=false;
 function enter(purpose='',p=null){
  filtersFolded=innerWidth<560&&innerHeight<=420;
  releaseList();searchId='';order='recent';restoreCamera=null;extraPoint=null;
  if(finderOn())BirdFinder.reset();
  if(!purpose&&!streets&&native.mapRequest&&remembered()){
   if(!online){native.permission(true);online=true;}
   mapType=data.autoLayer;streets=true;
   if(native.streets)native.streets(true);
  }
  moved=!!p;following=!!p;dates=null;
  stamp++;wanted=false;spot=null;bounds=null;cursor='';waitingArea=false;pendingKm=0;match=[];picked=null;mode=purpose;open=1;q='';scope='all';sourceFilter='all';period=radius=0;area=[];center=good(p)?project(p):null;z=15;pinName='';
  resetRegion();
  if(regional()&&!p){center=project(here||[39.997,116.3]);z=here?14:11;}
  if(!purpose&&!p&&recentView&&streets){
   center=recentView.center.slice();z=recentView.z;moved=following=true;
  }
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
  const control=$('.atlas-tools [data-act="geo:locate"]');
  if(control)control.setAttribute('aria-busy','false');
  if(!value.startsWith('['))pendingKm=0;
  if(native.locationSettings&&(value==='off'||value==='denied'||value==='timeout')){
   const off=value==='off',denied=value==='denied';
   return sheet(off?'未开启定位服务':denied?'尚未获得定位权限':'未能获取当前位置',
    off?'可先在系统设置中开启定位，再返回地图重试。':denied?'可在应用权限中允许使用位置，或手动选择地点。':'请检查系统定位是否开启，或在开阔处重试。也可以直接查找地点。',
    btn('geo:settings,'+(denied?'app':'device'),denied?'查看应用权限':'查看定位设置')+
    btn('geo:refreshFix','重试定位','secondary top','navigate')+
    (!finderOn()?btn('geo:places','手动选择地点','secondary top','pin'):''));
  }
  if(!value.startsWith('['))return toast(({off:'没有可用定位源，可手动选点',denied:'未开启定位，可手动选点',cancel:'已停止定位'})[value]||'定位超时，请重试或手动选点');
  const a=JSON.parse(value);if(!good(a))return;
  here=a.slice(0,2);accuracy=a[2];wanted=false;spot=null;if(pendingKm)radius=pendingKm;pendingKm=0;center=project(here);z=accuracy>500?12:15;open=1;
  if(finderOn())return BirdFinder.located(here);
  moved=following=true;releaseList();filterRows(true);tabs();refresh();toast('定位精度约 '+accuracy+' 米');
 }
 function more(){
  const s=subset||locked;
  if(s&&s.spec)return readSelection(s,true);
  if(!cursor)return;
  return remoteScope()?readRegion(regionEpoch,regionSpec,cursor):sendBounds(true);
 }
 function locateRow(v){
  if(!canOpen(v))return;
  anchor();dismissSearch();
  pulseUntil=Date.now()+1550;cellSelection=null;spot=null;wanted=false;moved=true;
  if((open===2||foldedList)&&!locked){
   // If the new view is still in flight there is no valid cursor for
   // this local snapshot. Only lock the records that can be visited.
   const updating=stale(),snapshot=updating?shown.filter(canOpen):shown.slice();
   const pageable=remoteScope()&&!updating&&!partial();
   locked=subset||{rows:snapshot,total:pageable?regionTotal:snapshot.length,
    spec:pageable?regionSpec:null,cursor:pageable?cursor:''};
   locked.atLocation=!!subset;
   subset=null;
  }
  activeKey=v.key;picked=extraPoint=v;pinName=v.place;
  dock();layout();
  const row=$('.atlas-list .picked');
  if(row)revealRow(row);
  const pin=$('.atlas-item.picked [data-act^="geo:focus"] svg');
  if(pin&&pin.animate&&!Motion.less())Motion.playEffect(pin,[{transform:'scale(.84)'},{transform:'scale(1.16)',offset:.36},{transform:'none'}],{duration:320,easing:'ease-out'});
  fly(v.p);
 }
 function choose(i,by=0){
  const v=shown[i];if(!v)return;
  locateRow(v);
  const node=$('.atlas-item>button:first-child');
  if(open===1&&node&&node.animate&&!Motion.less())Motion.playEffect(node,[
   {opacity:.25,transform:by?'translateX('+(by*38)+'px)':'translateY(5px)'},{opacity:1,transform:'none'}
  ],{duration:228,easing:'cubic-bezier(.15,.76,.23,1)'});
 }
 function detail(v){
  if(!canOpen(v))return;
  anchor();dismissSearch();FieldPages.record(v,photo(v),false,false,FieldPages.sequence(rowNodes,v));
 }
 function mark(v){
  if(!v||v.cloud)return;
  const key=v.key,a=marks(),remove=a.includes(key);
  const next=(data.markedObservations||[]).filter(r=>r.id!==key);
  // Keep a minimal, public-only snapshot so saved sightings are available
  // when the map no longer includes that area. Never save signed-in fields.
  if(!remove&&!v.mine&&v.r.visibility==='public'&&v.r.status==='approved'){
   const saved={};
   for(const k of ['id','speciesId','speciesName','date','placeName','precisionLabel','visibility','status','channel','displayLocation','source','sourceUrl','image','sourcePhoto','attribution','licence','coordinateSystem'])saved[k]=v.r[k];
   next.unshift(saved);
  }
  if(patch({siteMarks:remove?a.filter(id=>id!==key):[key,...a].slice(0,500),markedObservations:next.slice(0,500)})){
   toast(remove?'已取消收藏':'已在本机收藏');anchor();
   if(scope==='saved'){releaseList();collect();filterRows();}
   refresh();return true;
  }
 }
 function mapPlan(a){
  const current=page==='plan'?planForm():null;
  const keep=current||data.plan;
  const same=!!(keep&&keep.point&&a.p&&distance(keep.point,a.p)<.01);
  planDraft={...Itinerary.options(a),date:a.date||(same&&keep.date)||dateNow(),where:(a.place||coords(a.p)).slice(0,60),
   goal:(a.name||'').slice(0,80),point:a.p,done:current?current.done:same?keep.done:[]};
  if(current)planDraft.baseline=planBaseline;
  go('plan');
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
   cursor=cursor!==next?next:'';
   collect();filterRows();refresh();
   if(old&&$('.atlas-list'))$('.atlas-list').scrollTop=old;
   toast('区域已读 '+area.length+(reply.total?' / '+reply.total:'')+' 条'+(cursor?' · 展开查看更多':''));
  }catch{toast('区域读取失败，已保留原有鸟讯');}
 }
 function centerOn(p,name=''){
  if(!good(p))return;
  releaseList();center=project(p);z=Math.max(z,15);open=1;spot={p,name};
  following=moved=true;wanted=false;filterRows(true);refresh();
 }
 function namePlace(p,label=''){
  savedPoint=p;
  sheet('收藏地点','仅本机保存 · '+coords(p),'<input id="place-label" placeholder="地点名称" maxlength="45" value="'+esc(label||(spot&&distance(spot.p,p)<.01?spot.name:''))+'">'+btn('geo:reverse','发送中心点查询所在区县','secondary top','pin')+'<div id="geo-answer"></div>'+btn('geo:savePlace','确认收藏','primary top'));
 }
 function bookmarksPanel(){
  sheet('收藏地点','长按地图上的书签，拖到想收藏的位置。轻点地点可定位，更多操作里可以改名或规划出行。',
   (!mode&&!finderOn()?btn('geo:placePin','在地图上放置书签','primary','pin'):'')+
   '<div class="geo-grid">'+btn('geo:markCenter','收藏地图中心','secondary','mark')+
   btn('geo:showPins',bookmarksOn()?'隐藏标点':'显示标点','secondary','pin')+'</div>'+
   (places().length?'<input type="search" id="saved-filter" aria-label="筛选收藏地点" placeholder="搜索收藏地点" maxlength="50">':'')+
   '<div id="place-shelf"></div>'+btn('geo:places','查找其他地点','secondary top','search'));
  const filter=$('#saved-filter');
  function paint(){
   const needle=filter?filter.value.trim().toLowerCase():'';
   const list=places().map((p,i)=>{
    if(!p.name.toLowerCase().includes(needle))return '';
    const km=here?distance(here,p.p):null;
    const detail=km==null?coords(p.p):'距我约 '+(km<1?Math.round(km*1000)+' 米':km.toFixed(1)+' 公里');
    return '<div class="place-row">'+row('geo:place,'+i,p.name,detail,'mark')+
     '<button class="place-options" aria-label="'+esc(p.name)+'的更多操作" data-act="geo:markTap,'+i+'">•••</button></div>';
   }).join('');
   $('#place-shelf').innerHTML=list||'<p>'+(filter?'没有匹配的收藏地点':'还没有收藏地点')+'</p>';
  }
  if(filter)filter.oninput=paint;
  paint();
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
 function watchPicker(){
  const names=new Map();
  for(const r of rows)names.set(r.name,(names.get(r.name)||0)+1);
  const order=[...names].sort((a,b)=>b[1]-a[1]),draft=match.slice();
  sheet('筛选已读','可同时对比三种鸟的已读点位。再点一次取消选择。',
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
    time:['观察日期','按记录日期筛选。','setTime',period,[0,1,7,30,90,365].map(n=>[n,!n?'全部日期':n===1?'今天':'近 '+n+' 天'])],
    radius:['附近找鸟','按与本次定位点的直线距离筛选。','setRadius',radius,[0,2,5,10,30,100].map(n=>[n,n?n+' km':'不限距离'])]
  }[k];
  const [name,desc,op,key,opts]=entries;
  const interval=k==='time'?`<div class="atlas-dates">
   <label>开始日期<input id="from-day" type="date" max="${dateNow()}" value="${dates?dates.startDate:dateNow()}"></label>
   <label>结束日期<input id="until-day" type="date" max="${dateNow()}" value="${dates?dates.endDate:dateNow()}"></label>
   </div>${btn('geo:interval','按日期范围查看',dates?'primary':'secondary','calendar')}`:'';
  sheet(name,desc,'<div class="geo-grid">'+opts.map(([n,label])=>btn('geo:'+op+','+n,label,n===key&&!(k==='time'&&dates)?'primary':'secondary')).join('')+'</div>'+interval);
 }
 function forgetLayer(){
  recentView=null;
  if(remembered())patch({autoLayer:''});
 }
 function toggle(on,style){
  if(!on)forgetLayer();
  if(style&&mapLabels[style])mapType=style;
  const wakeFinder=on&&!online&&finderOn();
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
  if(wakeFinder)BirdFinder.act('retry');
 }
 function actLocal(arg){
  const [k,...args]=arg.split(','),v=args[0],i=Number(v);
  if((k==='pin'||k==='cell')&&Date.now()<ignore)return;
  if(k==='bookmarks'&&Date.now()<pinUntil)return;
  if(k==='localTaxa'||k==='moreTaxa'){
   const s=taxonSession;if(!s)return;
   if(k==='moreTaxa')return readTaxa(s);
   s.limit+=24;showChoices(s);return;
  }
  if(!['taxon','hideSearch'].includes(k))dismissSearch();
  if(k==='source')return actLocal('setScope,'+(scope==='all'?'all':'public')+',reset');
  if(['setScope','setTime','clearFilter','clearWatch','watch','setRadius','fit','coords','jumpPlace','place','locate','recenter','enable','enableHybrid','enableSatellite','hide','forgetFix'].includes(k)){
   releaseList();open=1;
  }
  if(k==='interval'){
   const startDate=$('#from-day').value,endDate=$('#until-day').value;
   if(!startDate||!endDate||startDate>endDate||endDate>dateNow())return toast('请选择有效的日期范围，结束日最晚为今天');
   releaseList();open=1;dates={startDate,endDate};period=0;
  }
  if(k==='look'||k==='reverse')return lookup(k==='reverse');
  if(k==='history'){const term=placeHistory()[i];if(term&&$('#place-finder')){$('#place-finder').value=term;lookup(false);}return;}
  if(k==='dropHistory'){if(patch({placeHistory:placeHistory().filter((_,j)=>j!==i)}))placesPanel();return;}
  if(k==='retryTiles'){if(streets){const l=$('.atlas-tiles');if(l)l.dataset.key='';streetLayer();}return;}
  const remember=$('#remember-map');
  if(remember&&['enable','enableSatellite','enableHybrid'].includes(k)){
   const layer={enable:'roadmap',enableSatellite:'satellite',enableHybrid:'hybrid'}[k];
   if(remember.checked||remembered())patch({autoLayer:remember.checked?layer:''});
  }
  const placeTitle=$('#place-label')?$('#place-label').value.trim():'';
  if(!['fix','setRadius'].includes(k)&&!waiting)pendingKm=0;
  closeSheet();
  switch(k){
   case 'open':return enter();
   case 'pickEdit':if(saveForm())enter('edit',data.draft.point);return;
   case 'pickPlan':planDraft={...planForm(),baseline:planBaseline,afterChoice:v==='consult'};return enter('plan',planPoint);
   case 'show':{
    enter('',byId(current).point);const idx=shown.findIndex(v=>v.mine&&v.r.id===current);
    if(idx>=0)choose(idx);return;
   }
   case 'cell':return inspectCell(i);
   case 'legend':return sheet('地图标记','绿色表示公开鸟讯，青蓝色表示自己的记录，金边标出当前定位。数字为附近的观察条数。公开位置可能经过模糊处理。',btn('geo:layers','地图与筛选','secondary','tune'));
   case 'list':return slide(2);
   case 'expand':
    if(subset&&subset.error||locked&&locked.error){const s=subset||locked;return readSelection(s,!!s.rows.length);}
    if(locked&&open===2){releaseList();filterRows();return slide(2);}
    if(regionError&&!subset&&!locked)return retryRegion();
    if(open===2){foldedList=!mode;return slide(mode?1:0);}
    return slide(open===0&&!foldedList?1:2);
   case 'preview':releaseList();filterRows();return slide(1);
   case 'regional':releaseList();filterRows();return slide(2);
   case 'sort':return sheet('鸟讯顺序','按观察日期或平台收录时间查看本区域的公开鸟讯。',btn('geo:order,recent','按观察日期',order==='recent'?'primary':'secondary')+btn('geo:order,collected','按收录时间',order==='collected'?'primary top':'secondary top'));
   case 'order':order=v==='collected'?'collected':'recent';releaseList();resetRegion();open=2;return refresh();
   case 'taxon':return selectTaxon(choices[i]);
   case 'hideSearch':return dismissSearch();
   case 'advisor':return Advisor.open({point:center?unproject(center):(here||[39.997,116.3]),where:pinName||(center?'当前地图中心':here?'上次定位':'清华园附近'),goal:searchId?q:''});
   case 'focused':return detail(extraPoint);
   case 'dropStop':return stopPin();
   case 'dropKeep':return finishPin();
   case 'scope':return scopePanel();
   case 'time':case 'radius':return filterPanel(k);
   case 'finder':return BirdFinder.open();
   case 'watchPicker':return watchPicker();
   case 'clearWatch':match=[];radius=0;searchId='';
   case 'watch':q='';$('#place-search').value='';open=1;break;
   case 'places':return placesPanel();
   case 'bookmarks':return bookmarksPanel();
   case 'placePin':if(placePin){if(open===2)slide(1);placePin();}return;
   case 'filterFold':foldFilters(!filtersFolded);return;
   case 'showPins':if(patch({showBookmarks:!bookmarksOn()})){refresh();bookmarksPanel();}return;
   case 'renamePlace':{const pl=places()[i];if(pl)namePlace(pl.p,pl.name);return;}
   case 'topPlace':{
    const pl=places()[i];
    if(pl&&patch({places:[pl,...places().filter((_,n)=>n!==i)]})){refresh();bookmarksPanel();}return;
   }
   case 'markCenter':return namePlace(unproject(center));
   case 'savePlace':{
    const title=placeTitle||('收藏地点 '+(places().length+1));
    if(places().length>=150&&!places().some(s=>distance(s.p,savedPoint)<.005))return toast('收藏地点已达 150 处，请先整理');
    if(savedPoint&&patch({places:[{name:title,p:savedPoint},...places().filter(s=>distance(s.p,savedPoint)>.005)].slice(0,150)})){
     centerOn(savedPoint,title);toast('已收藏地点');
    }return;
   }
   case 'dropPlace':return sheet('移除收藏地点？',places()[i].name,btn('geo:unmark,'+i,'确认移除','danger'));
   case 'unmark':if(patch({places:places().filter((p,j)=>i!==j)})){refresh();bookmarksPanel();}return;
   case 'place':return centerOn(places()[i].p,places()[i].name);
   case 'markTap':{
    const pl=places()[i];if(!pl)return;
    const km=here?distance(here,pl.p):null;
    const desc=coords(pl.p)+(km===null?'':' · 约 '+(km<1?Math.round(km*1000)+' m':km.toFixed(1)+' km'));
    return sheet(pl.name,desc,
     btn('geo:place,'+i,'在地图居中查看','secondary','pin')+
     btn('geo:markPlan,'+i,'设为出行目的地','primary top','list')+
     '<div class="geo-grid">'+btn('geo:renamePlace,'+i,'改名','secondary','edit')+
     (i?btn('geo:topPlace,'+i,'移到最前','secondary'):btn('geo:bookmarks','全部收藏','secondary'))+'</div>'+
     btn('geo:dropPlace,'+i,'移除收藏地点','danger top'));
   }
   case 'markPlan':{
    const pl=places()[i];if(!pl)return;
    planDraft={done:data.plan?data.plan.done:[],date:(data.plan&&data.plan.date)||dateNow(),where:pl.name.slice(0,60),goal:(data.plan&&data.plan.goal)||'',point:pl.p};
    return go('plan');
   }
   case 'toggleBookmarks':if(patch({showBookmarks:!bookmarksOn()}))refresh();return;
   case 'coords':return centerOn([i,+args[1]],args[2]?decodeURIComponent(args[2]):'已选坐标');
   case 'jumpPlace':return centerOn(placeOptions[i].p,placeOptions[i].place);
   case 'more':return more();
   case 'clearQuery':
    releaseList();searchId=q='';open=1;$('#place-search').value='';
    if(remoteScope()){resetRegion();area=[];collect();}
    tabs();filterRows();return refresh(!regional());
   case 'clearFilter':dates=null;period=radius=0;scope='all';sourceFilter='all';searchId='';match=[];q='';$('#place-search').value='';break;
   case 'recenter':centerOn(here,'我的位置');spot=null;z=accuracy>500?12:15;return refresh();
   case 'forgetFix':here=null;radius=pendingKm=0;accuracy=0;break;
   case 'settings':if(native.locationSettings)native.locationSettings(v==='app');return;
   case 'refreshFix':return requestLocation();
   case 'setScope':
    if(v==='cloud'&&!SocialUI.own())return SocialUI.act('account');
    if(scope==='cloud'||v==='cloud'){area=[];resetRegion();}
    if(v==='external'||v==='community'){
     sourceFilter=v;scope='public';
    }else if(Object.prototype.hasOwnProperty.call(scopes,v)){
     scope=v;
     if(scope==='all'||args[1]==='reset')sourceFilter='all';
    }else return;
    break;
   case 'interval':break;
   case 'setTime':dates=null;period=i;break;
   case 'setRadius':if(i&&!here){pendingKm=i;return requestLocation();}radius=i;break;
   case 'plus':return zoom(1);
   case 'minus':return zoom(-1);
   case 'pin':{
    const list=args.map(n=>shown[Number(n)]).filter(Boolean);
    if(!list.length)return;
    const p=list[0].p;selectGroup(list,p,null,list.length);fly(p);
    return;
   }
   case 'save':return mark(rowNodes[i]);
   case 'focus':return locateRow(rowNodes[i]);
   case 'record':return detail(rowNodes[i]);
   case 'plan':return mapPlan(rowNodes[i]);
   case 'species':{
    const a=rowNodes[i];if(canOpen(a))FieldPages.bird(BirdIndex.forRow(a));return;
   }
   case 'use':{
    const p=unproject(center).map(n=>+n.toFixed(5));
    let text=picked&&distance(p,picked.p)<.01&&picked.place?picked.place:p.join(', ');
    if(spot&&distance(p,spot.p)<.01&&spot.name)text=spot.name;
    if(mode==='memo'&&!Notebook.setPoint(p,text.slice(0,64)))return;
    if(mode==='edit'&&!draft({point:p,place:text.slice(0,64)}))return;
    if(mode==='plan')Object.assign(planDraft,{route:null,time:null,point:p,where:text.slice(0,60),consult:planDraft.afterChoice});
    mode='';return back();
   }
   case 'locate':if(waiting){
    return sheet('正在定位','正在等待系统返回位置，可取消本次请求。',btn('geo:stopFix','取消定位','secondary'));
   }if(here){center=project(here);z=accuracy>500?12:15;spot=null;open=1;following=moved=true;filterRows(true);return refresh();}return requestLocation();
   case 'stopFix':
    if(native.cancelFix)native.cancelFix();
    waiting=false;pendingKm=0;return position();
   case 'fix':
    if(!native.locate)return toast('此设备不支持定位');
    waiting=true;
    $('.atlas-tools [data-act="geo:locate"]').setAttribute('aria-busy','true');
    toast('正在定位…');native.locate(!!i);return;
   case 'area':return remoteScope()?retryRegion():areaQuery();
   case 'bounds':return sendBounds(false);
   case 'online':return sheet('读取公开鸟讯','鸟讯服务会收到网络地址和读取请求。仅查看本机记录时可以保持离线。',btn('geo:connect','允许本次联网'));
   case 'connect':online=true;native.permission(true);wanted=!(here||spot||mode||moved);if(wanted)center=null;open=1;
   case 'retry':if(remoteScope())return retryRegion();fetchPublic('map');return render();
   case 'layers':return sheet('地图与筛选','已读 '+rows.length+' 条 · 绿色公开鸟讯，青蓝我的观察，金色收藏地点，蓝点为我的位置。'+(here?'本次定位精度约 '+accuracy+' 米。':''),
    '<h3>公开鸟讯来源</h3>'+sourceChoices()+
    '<div class="geo-grid">'+btn('geo:radius',radius?radius+' km':'不限距离','secondary','pin')+
     btn('geo:finder','找鸟','secondary','leaf')+btn('geo:watchPicker',match.length?'已选 '+match.length+' 种':'筛选已读','secondary','search')+
     btn('geo:fit','查看全部点位','secondary','expand')+btn('geo:clearFilter','重置筛选','secondary','refresh')+
     (here?btn('geo:refreshFix','重新定位','secondary')+btn('geo:forgetFix','清除定位','secondary'):'')+
     btn('geo:bookmarks','收藏地点','secondary','mark')+
     btn('geo:toggleBookmarks',bookmarksOn()?'隐藏收藏标点':'显示收藏标点','secondary')+
     btn(streets?'geo:hide':'geo:tiles',streets?'关闭底图':'腾讯底图','secondary')+'</div>'+
     '<div class="atlas-foot">'+(online?btn('geo:retry','刷新鸟讯','','refresh'):'')+btn('geo:clear','清理旧版底图缓存','','storage')+'</div>'+
     btn(online?'geo:area':'geo:online',online?'搜索此区域':'读取公开鸟讯','primary top'));
   case 'tiles':
    if(streets)return sheet('腾讯地图 · '+(mapLabels[mapType]||'标准街道'),'底图来自腾讯位置服务，可切换街道与卫星视图。关闭后保留离线网格和定位。',
     '<div class="geo-grid">'+btn('geo:enable','标准街道',mapType==='roadmap'?'primary':'secondary')+
     btn('geo:enableHybrid','卫星混合',mapType==='hybrid'?'primary':'secondary')+
     btn('geo:enableSatellite','卫星影像',mapType==='satellite'?'primary':'secondary')+
     btn('geo:hide','关闭底图','secondary')+'</div>'+rememberControl());
    if(!native.mapRequest&&!SocialUI.own())return sheet('连接腾讯地图','通过鸟友号使用地图服务。联网后，载入当前视野前会单独确认。',btn('geo:mapPair','连接鸟友号'));
    return sheet('载入腾讯地图','羽迹将按当前视野读取社区与外部公开鸟讯，并向腾讯位置服务请求底图。不会上传手帐或照片。关闭底图后停止自动查询。',
     rememberControl()+btn('geo:enable','载入标准街道图','primary')+btn('geo:enableHybrid','载入卫星混合图','secondary top'));
   case 'mapPair':if(!online){online=true;native.permission(true);}return SocialUI.act('account');
   case 'enable':return toggle(true,'roadmap');
   case 'enableHybrid':return toggle(true,'hybrid');
   case 'enableSatellite':return toggle(true,'satellite');
   case 'hide':return toggle(false);
   case 'clear':toggle(false);if(native.clearStreets)native.clearStreets();return toast('已请求清理旧版底图缓存');
   case 'fit':spot=null;open=1;following=false;break;
   default:return;
  }
  if(['interval','setScope','setTime','clearFilter','clearWatch','watch'].includes(k)){resetRegion();if(remoteScope())area=[];collect();}
  filterRows();tabs();refresh((!regional()||k==='fit')&&['interval','setScope','setTime','setRadius','watch','clearWatch','clearFilter','fit'].includes(k));
 }
 function reset(){
  forgetLayer();releaseList();clearFlight();searchId='';if(finderOn())BirdFinder.reset();resetRegion();inFlight=null;tracking=false;
  mapJobs.forEach(v=>{clearTimeout(v.timer);v.reject('superseded');});mapJobs.clear();
  center=here=picked=spot=savedPoint=bounds=null;area=[];match=[];cursor='';waitingArea=false;q=mode='';stamp++;planDraft=null;rows=shown=[];radius=0;scope='all';sourceFilter='all';streets=false;mapType='roadmap';
  if(native.streets)native.streets(false);
 }
 function takePlan(){const p=planDraft;planDraft=null;return p;}
 addEventListener('resize',position);
 function browse(p,b,source='all',days=0){
  const onMap=page==='map';
  if(!onMap)enter('',p);
  if(finderOn())BirdFinder.close();
  releaseList();resetRegion();q='';searchId='';match=[];dates=null;period=days;radius=0;
  sourceFilter=['external','community'].includes(source)?source:'all';
  scope=sourceFilter==='all'?source:'public';open=2;
  if(b){searchId=BirdIndex.remote(b.id)?b.id:'';q=b.name||b.english||'';}
  if(remoteScope())area=[];
  $('#place-search').value=q;
  collect();filterRows();tabs();dock();layout();
  if(good(p))fly(p,clamp(z,13,16));else position();
  if(!streets&&(native.mapRequest||!online))actLocal('tiles');
 }
 function pointHere(){return unproject(center);}
 function focusPoint(p,level=z){fly(p,level);}
 function finderRefresh(){position();}
 function restore(){
  if(restoreCamera){const s=restoreCamera;restoreCamera=null;center=s.center;z=s.z;}
  tabs();refresh();
 }
 function origin(){return {p:pointHere(),here,places:places(),level:z,width,height:bottom-top};}
 function saveCamera(){restoreCamera={center:center.slice(),z};releaseList();open=1;resetRegion();}
 function clearPrivate(){
  if(scope==='cloud'){releaseList();resetRegion();area=[];rows=[];shown=[];scope='all';sourceFilter='all';picked=null;}
 }
 // Render the same list cells without starting the map or consuming its saved state.
 function previewDock(expanded){
  tabs();
  const box=$('.atlas-dock');
  const demo=[['鸳鸯','mandarin-water'],['普通翠鸟','common-kingfisher']];
  const rows=demo.slice(0,expanded?2:1).map(([name,file],i)=>item({
   name,key:'demo'+i,place:'示例 · 湖畔',mine:true,r:{photo:file+'.jpg'}
  },i,expanded)).join('');
  box.dataset.open=expanded?'2':'1';
  box.innerHTML='<div class="dock-row">'+(expanded?circle('geo:preview','back','返回鸟讯'):'')+
   '<button class="dock-grip"><b>本区域'+(expanded?'观察':'鸟讯')+'</b><small>2 条 · 示例</small></button>'+
   (expanded?circle('geo:sort','tune','调整顺序'):btn('geo:advisor','出行顾问','trip-short','calendar'))+'</div>'+
   (expanded?'<div class="atlas-list">'+rows+'</div>':rows);
 }
 return {previewDock,candidates:()=>rows.filter(v=>!v.cloud),view,mount,asRow,browse,locateRow,mark,marks,photo,mapPlan,read:mapCall,focusPoint,origin,finderRefresh,restore,saveCamera,clearPrivate,update,collapse,enter,act:actLocal,fix,scopedResult,mapResult,reset,takePlan,gcj,inverse,project,unproject,distance};
})();
