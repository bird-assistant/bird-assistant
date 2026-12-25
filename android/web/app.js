'use strict';
const native=window.Field;
let data, birds, photos, page='home', historyStack=[], busy=false, online=false, requestID=0;
let current=null, chosen=-1, network={}, filter='', pageOffset=0, search='', netPage='posts';
let mapPick=0, showOnly=false, pending=false, failed=false;
const menu={home:'首页',journal:'手帐',focus:'识别',chat:'鸟友',user:'我的'};
const records=()=>data.records;
const byId=id=>records().find(r=>r.id===id);
const star=i=>data.stars.indexOf(i)!==-1;

const classes=['米纸','松绿','雾蓝'];
const birdPhoto=n=>({'Aix galericulata':'mandarin-water.jpg','Alcedo atthis':'common-kingfisher.jpg'})[n]||'';
const preview=p=>p&&/^\/api\/v1\/community\/publications\/(map|post)_[a-f0-9]{32}\/(photo|photos\/[0-9]{1,2})$/.test(p)?'api'+p:'';
function write(next){
 try{
  if(!native.save(JSON.stringify(next)))throw Error();
  data=next; return true;
 }catch(e){toast('未能保存，请检查存储空间后再试。');return false;}
}
function patch(change){return write(Object.assign({},data,change));}
function draft(change){return patch({draft:Object.assign({},data.draft,change)});}
function go(to,clear=false){
 if(clear)historyStack=[];
 else if(page!==to)historyStack.push([page,window.scrollY]);
 page=to;render();
}
function back(){
 if(overlay.firstChild){closeSheet();return true;}
 if(busy){toast('请稍候，正在处理照片。');return true;}
 if(page==='edit'&&!saveForm()){
  sheet('没有保存草稿','可返回编辑重试，或放弃未写入的更改。',btn('drop','放弃本次草稿','danger'));return true;
 }

 if(historyStack.length){
  const [p,scroll]=historyStack.pop();page=p;
  if(online&&p==='chat'&&netPage!=='posts'){requestID++;pending=failed=false;netPage='posts';if(!network.posts)fetchPublic('posts');}
  render();window.scrollTo(0,scroll);
 }else if(page!=='home')go('home',true);
 else return false;
 return true;
}
window.back=back;
function birdRow(i,act='bird',note=''){
 const b=birds[i];
 return row(act+':'+i,b[0],note||b[1],star(i)?'mark':'',birdPhoto(b[1]));
}
function recordRow(r){
 return row('open:'+r.id,r.name,[r.date,r.place].filter(Boolean).join(' · '),'journal',r.photo);
}
function resume(){return data.draft?row('resume','继续上次的记录',data.draft.name||'还有一张照片待确认','edit',data.draft.photo):'';}
function sample(id,title){return `<button class="spot" data-act="photo:${id}"><img src="${id}.jpg" alt=""><b>${title}</b><small>试试离线识别</small></button>`;}
function home(){
 const king=data.cover===1,id=king?'common-kingfisher':'mandarin-water',latin=king?'Alcedo atthis':'Aix galericulata',i=birds.findIndex(b=>b[1]===latin);
 return head()+`<div class="hero"><img src="${id}.jpg" alt=""><div class="cover"></div>
 <span class="eyebrow">观鸟日历　${dateNow().slice(5).replace('-',' / ')}</span><div><h1>${birds[i][0]}</h1><div class="latin">${latin}</div></div>
 ${circle('bird:'+i,'forward','鸟种资料')}</div>`+choices()+resume()
 +section('我的观察',btn('journal','全部 '+records().length+'  ›',''))
 +(records().length?records().slice(0,3).map(recordRow).join(''):
 row('manual','记下第一次相遇','没拍到照片？也可以直接写下观察。','edit'))
 +section('出门前看看')+`<div class="box">${row('guide','查鸟种','中文名、英文名或学名','search')}${row('map','公开鸟讯','查看鸟友分享的观测地点','pin')}${row('plan','出行清单',data.plan?data.plan.where:'选好时间和目的地','list')}</div>`;
}
function focus(){
 return head()+`<div class="intro"><div class="eyebrow">离线识别</div><h1>刚才那只，叫什么？</h1><p>尽量让一只鸟占满画面中央。结果只作参考，确认后才会存入手帐。</p></div>`+choices()+btn('manual','手动记录','','edit')+resume()
 +section('用样片试一试')+`<div class="pairs">${sample('mandarin-water','湖上的鸳鸯')+sample('common-kingfisher','枝头的翠鸟')}</div>
 <div class="notice">在本机比对 964 种鸟类，不上传照片。模型可能把背景或未收录的鸟误判成其他种类。</div>`;
}
function album(){
 const list=records().filter(r=>(!showOnly||r.fav)&&[r.name,r.latin,r.place,r.note,r.date].join(' ').toLowerCase().includes(filter.toLowerCase()));
 return head()+`<div class="between"><h1>观鸟手帐</h1>${circle('manual','plus','新建记录')}</div>`+resume()+
 `<div class="top"><input placeholder="搜索鸟名、地点或笔记" id="filter" value="${esc(filter)}"></div>
 <div class="between top"><small id="count">共 ${list.length} 条</small>${btn('only','只看珍藏','chip'+(showOnly?' on':''),'mark')}</div><div id="items">`+
 (list.length?list.map(recordRow).join(''):empty('journal',records().length?'没有匹配的记录':'从一声鸟鸣开始','',records().length?btn('reset','重置筛选'):btn('focus','开始识别')))+`</div>`;
}
function identify(){
 const d=data.draft, top=d.ranks&&d.ranks[0];
 return bar('确认鸟种')+`<div class="photo"><img alt="所选照片" src="${esc(d.photo)}"><span class="pill">本机识别</span></div>`+
 section('可能是…',btn('guide','自己查找','', 'search'))+
 (!top?`<p class="notice">${d.ranks===null?'此设备暂时无法运行识别，可手动选择鸟种。':'没有可靠候选。换张更清晰的近照试试，或先记下来。'}</p>`:
 `<small>${top[1]<128?'把握较低，建议再核对。':''}分值表示模型偏好，不代表准确率。</small>`+
 d.ranks.map(([i,s])=>birdRow(i,'pick',birds[i][1]+'  ·  '+(s/256*100).toFixed(1)+' 分')).join(''))+
 btn('unknown','先记为「待辨认」','secondary top')+btn('discard','放弃这条草稿','danger top');
}
function editor(){
 const d=data.draft;
 return bar(d.id?'编辑观察':'记录相遇',btn('commit','保存','save'))+
 (d.photo?`<img class="scene" style="max-height:230px" src="${esc(d.photo)}" alt="">`:'')+
 row('guide',d.name||'待辨认',d.latin||'选择或输入鸟名','search')+
 `<label for="name">鸟名</label><input id="name" maxlength="42" placeholder="待辨认" value="${esc(d.name)}">
 <label for="day">观察日期</label><input id="day" type="date" value="${esc(d.date)}" max="${dateNow()}">
 <label for="place">地点 · 选填</label><input id="place" maxlength="64" placeholder="例如，湖边的柳树下" value="${esc(d.place)}">
 <label for="note">随手记 · 选填</label><textarea id="note" rows="3" maxlength="600" placeholder="它在做什么？">${esc(d.note)}</textarea>
 ${section('手帐纸色')}${styles(d.theme)}
 <div class="actions">${btn('commit','保存到手帐','primary','check')+btn('discard','放弃更改','danger')}</div>`;
}
function styles(index){return classes.map((label,i)=>btn('theme:'+i,label,'chip'+(i===index?' on':''))).join('');}
let autosave=0;
function scheduleSave(){
 clearTimeout(autosave);
 autosave=setTimeout(saveForm,320);
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&page==='edit')saveForm();
});
function saveForm(){
 clearTimeout(autosave);
 if(page!=='edit'||!$('#name'))return true;
 const name=$('#name').value, prev=data.draft;
 if(name===prev.name&&$('#note').value===prev.note&&$('#day').value===prev.date&&$('#place').value===prev.place)return true;
 return draft({name,latin:name===prev.name?prev.latin:'',note:$('#note').value,date:$('#day').value,place:$('#place').value});
}
function detail(){
 const r=byId(current);
 return bar('手帐详情',circle('fav','mark',r.fav?'取消珍藏':'珍藏',r.fav))+
 `<canvas id="journal" width="1080" height="1440"></canvas>`+
 `<div class="pairs">${btn('export','导出与分享','primary','share')+btn('modify','编辑记录','secondary','edit')}</div>`+
 section('完整记录')+`<div class="panel"><h3>${esc(r.name)}</h3><p>${esc([r.date,r.place].filter(Boolean).join(' · '))}</p><div class="line"></div><div class="wrap">${esc(r.note||'还没有笔记。')}</div></div>`+
 (r.photo?section('完整画面')+`<img class="scene" style="object-fit:contain" src="${esc(r.photo)}" alt="">`:'')+
 btn('delete','删除这条记录','danger top');
}
function share(){
 const r=byId(current);
 return bar('分享预览')+`<p>只发送下方这张图片。长笔记会截短，原记录保留在本机。</p>
 <canvas id="journal" width="1080" height="1440"></canvas>
 ${r.note?'<label class="row"><input type="checkbox" id="includeNote">附上笔记节选</label>':''}
 ${r.place?'<label class="row"><input type="checkbox" id="includePlace">附上地点</label>':''}
 <div class="pairs top">${btn('send','分享图片','primary','share')+btn('saveImage','保存到文件','secondary','image')}</div>`;
}
// Prepare the static catalogue once, only if the field guide is opened.
let catalogue;
function results(){
 const q=search.trim().toLowerCase();
 if(!catalogue)catalogue=birds.map((b,i)=>({
    i,text:b.slice(0,3).join(' ').toLowerCase(),
    priority:2*Number(!!birdPhoto(b[1]))+Number(/[一-龥]/.test(b[0]))
 })).sort((a,b)=>b.priority-a.priority||a.i-b.i);
 const exact=[],others=[];
 for(const item of catalogue){
  if(item.text.includes(q))(birds[item.i][0]===q?exact:others).push(item.i);
 }
 const list=exact.concat(others);
 return `<small>找到 ${list.length} 个条目</small>`+list.slice(0,40+pageOffset).map(i=>birdRow(i)).join('')+
 (list.length>40+pageOffset?btn('moreBirds','显示更多','secondary top'):'');
}
function guide(){
 return bar('鸟种资料')+`<div class="searchbar"><input type="search" placeholder="输入鸟名或学名" id="search" value="${esc(search)}"></div><div id="results">${results()}</div>`;
}
function species(){
 const b=birds[chosen],photo=birdPhoto(b[1]),picking=historyStack.some(t=>['edit','identify'].includes(t[0]));
 return bar('鸟种资料',circle('star','mark',star(chosen)?'已收藏':'收藏',star(chosen)))+
 (photo?`<img class="scene" src="${photo}" alt="">`:'')+
 `<div class="intro"><h1>${esc(b[0])}</h1><div class="date">${esc(b[1])}</div><p>${esc(b[2])}</p></div>
 <div class="panel">${b[3]?`<div class="between">科名 <b>${esc(b[3])}</b></div><div class="line"></div>`:''}
 <div class="between">离线模型 <b>${chosen<964?'已收录':'仅支持手动记录'}</b></div></div>`+
 btn('pick:'+chosen,picking?'确认这个鸟种':'记录这只鸟','primary top','edit')+
 btn('star',star(chosen)?'已收藏':'收藏鸟种','secondary top','mark')+
 (photo&&!picking?btn('photo:'+photo.split('.')[0],'用这张照片试识别','secondary top','focus'):'');
}
function stats(){
 const kinds=new Set(records().filter(r=>r.name!=='待辨认').map(r=>r.name)).size;
 return head()+`<div class="field"><small class="eyebrow">本机档案</small><div class="between"><h1>${esc(data.nick||'观鸟人')}</h1>${circle('nickname','edit','修改昵称')}</div><p>不需要登录，数据保存在这台设备。</p></div>
 <div class="row panel top">${[[records().length,'观察'],[kinds,'鸟种'],[data.stars.length,'收藏鸟种']].map(([n,t])=>`<div class="metric"><b>${n}</b><small>${t}</small></div>`).join('')}</div>
 ${section('偏好')}<div class="box">${row('stars','收藏鸟种','','mark')+row('switch','首页封面',data.cover?'普通翠鸟':'鸳鸯','image')+row('dark','深色模式',data.dark?'已开启':'已关闭','moon')}</div>
 ${section('数据与隐私')}<div class="box">${row('privacy','本机数据与联网',online?'已允许本次公开内容读取':'离线模式','lock')+row('credits','资源与许可','羽迹 Android 0.2.0','journal')}</div>`;
}
function plan(){
 const p=data.plan||{where:'',date:dateNow(),goal:'',done:[]};
 return bar('出行清单')+`<img class="scene" src="honghu-lotus.jpg" alt="">
 <label for="where">目的地</label><input id="where" maxlength="60" value="${esc(p.where)}" placeholder="想去哪里看鸟？">
 <label for="when">出发日期</label><input id="when" type="date" value="${esc(p.date)}">
 <label for="goal">想找的鸟</label><input id="goal" maxlength="80" value="${esc(p.goal)}" placeholder="例如，鸳鸯和苍鹭">
 ${section('出发前确认')}
 ${['确认开放时间和路线','查看天气，带好饮用水','带上望远镜或相机','保持距离，不打扰鸟群'].map((s,i)=>`<label class="row"><input type="checkbox" class="task" ${p.done[i]?'checked':''}>${s}</label>`).join('')}
 ${btn('savePlan','保存清单','primary top')}`;
}

function fetchPublic(mode,offset=0){
 lastOffset=offset; netPage=mode; pending=true; failed=false;
 native.query(mode,offset,++requestID);
}
function publicPage(){
 const mode=page==='chat'?'posts':page==='map'?'map':netPage;
 const t=page==='chat'?'鸟友讨论':page==='map'?'公开鸟讯':'讨论详情';
 const title=page==='chat'?head()+`<div class="between"><h1>${t}</h1>${btn('map','鸟讯','secondary','pin')}</div>`:
 bar(t,online?circle('reload','list','重新加载'):'');
 if(!online)return title+`<div class="top"><img class="scene" src="summer-palace.jpg" alt=""></div><div class="intro">
 <h2>看看鸟友的发现</h2><p>是否连接羽迹服务器，读取公开鸟讯、讨论和回复？服务端会收到网络地址和浏览请求。你的相册、位置、手帐不会随请求发出。</p>
 <p>本次打开期间有效，可在「我的」中关闭。暂不支持发帖或私信。</p></div>`+
 btn('connect','允许本次读取')+btn('home','暂不联网','secondary top');
 const d=network[mode];
 if(pending)return title+empty('chat','正在读取…','可以先离开此页。');
 if(failed||!d)return title+empty('chat','暂时无法读取','请检查网络或稍后再试。本机记录仍可用。',btn('reload','再试一次'));
 if(page==='post'){
  const replies=(d.replies||[]).filter(r=>r.status==='approved');
  const pics=(d.gallery&&d.gallery.length?d.gallery:[d]).map(p=>preview(p.image)).filter(Boolean);
  return title+`<h1>${esc(d.title||d.speciesName||'鸟友分享')}</h1><p>${esc(d.publicName||'匿名鸟友')}　${esc(d.date||'')}</p>
  <div class="top wrap">${esc(d.body)}</div>${pics.map(src=>`<img class="top scene" src="${src}" alt="公开图片暂不可用">`).join('')}
  ${section('公开回复 · '+replies.length)}${replies.map(r=>`<div class="panel top"><b>${esc(r.publicName||'鸟友')}</b><div class="wrap">${esc(r.body)}</div></div>`).join('')||'<p>还没有公开回复。</p>'}`;
 }
 if(!d.items.length)return title+empty('pin','暂无公开内容','',btn('reload','刷新'));
 if(page==='map'){
  const sites=d.items.filter(v=>v.displayLocation&&Number.isFinite(v.displayLocation.longitude)&&Number.isFinite(v.displayLocation.latitude));
  if(!sites.length)return title+empty('pin','暂无可展示地点','',btn('reload','刷新'));
  const x=sites.map(v=>v.displayLocation.longitude),y=sites.map(v=>v.displayLocation.latitude);
  function pos(a,v){const min=Math.min(...a),span=Math.max(...a)-min;return span>0?10+80*(v-min)/span:50;}
  if(!sites[mapPick])mapPick=0;
  const item=sites[mapPick];
  return title+`<p>近期公开记录的相对分布 · 上北右东</p><div class="graph top">
  ${sites.map((r,i)=>`<button aria-label="${esc(r.speciesName)}" data-act="site:${i}" style="left:${pos(x,x[i])}%;top:${100-pos(y,y[i])}%"><i class="dot ${i===mapPick?'pick':''}"></i></button>`).join('')}</div>
  <div class="panel top"><b>${esc(item.speciesName)}</b><p>${esc(item.placeName||item.source)} · ${esc(item.date||'未标日期')}</p><small>公开坐标　${y[mapPick].toFixed(2)}，${x[mapPick].toFixed(2)}（GCJ-02）</small>
  <small>${esc([item.precisionLabel,item.source,item.attribution,item.licence,item.sourceUrl].filter(Boolean).join(' · '))}</small></div>
  ${section('本次读取 · '+sites.length+' 条')}${sites.map((r,i)=>row('site:'+i,r.speciesName||'待辨认',[r.placeName,r.date].filter(Boolean).join(' · '),'pin')).join('')}`;
 }
 return title+`<div class="between"><p>只读 · 公开讨论</p>${btn('reload','刷新')}</div>`+
 d.items.map((r,i)=>`<button class="card" data-act="post:${i}">${preview(r.image)?`<img loading="lazy" src="${preview(r.image)}" alt="公开图片暂不可用">`:''}
 <div><h3>${esc(r.title||r.speciesName||'鸟友分享')}</h3><p>${esc(r.body)}</p><small>${esc(r.publicName||'匿名鸟友')}　·　${Number(r.replyCount)||0} 条回复</small></div></button>`).join('')+
 (d.hasMore?btn('morePosts','下一页','secondary top'):'')+(d.offset?btn('prevPosts','上一页','secondary top'):'');
}
function privacy(){
 return bar('本机数据与联网')+`<div class="panel"><h3>你的记录留在本机</h3><p class="top">仅在你选择拍摄时请求相机权限。选图无需相机权限。导入时生成一份最长边 1800 像素以内的副本并移除原始照片元数据。不读取 GPS。识别由设备完成。羽迹相机的「保存原图」会在你选择的位置另存原始 JPEG，可能包含相机元数据，不随手帐删除。</p>
 <p class="top">同一系统用户下，任何能打开本应用的人都能查看手帐。卸载或清除应用数据会丢失本地记录。重要内容请先导出。导出的图片和其他应用收到的副本不会随记录删除。</p>
 <p class="top">只有允许后才向 api.auroraliu.cn 读取公开内容，不使用微信身份。关闭后不再发起新请求，正在进行的请求可能仍会完成。</p></div>`+
 (online?btn('offline','停止本次联网','secondary top'):btn('chat','查看联网选项','secondary top'))+
 btn('wipe','清空本机资料和记录','danger top');
}
function credits(){
 return bar('资源与许可')+`<div class="panel"><p>Google Coral · MobileNet V2 iNat Birds<br>google-coral/test_data · 104342d2<br>Google LiteRT 1.2.0 · Apache 2.0</p>
 <p class="top">名录节选与名称匹配 · AviList Core Team, 2026. The Global Avian Checklist, v2026. DOI 10.2173/avilist.v2026 · CC BY 4.0。中文名称及区域信息来自团队整理的 eBird/Clements 数据。部分鸟种仅显示英文名。</p>
 ${photos.map(p=>`<div class="line"></div><b>${esc(p.title)}</b><p>${esc(p.credit)}</p><small>${esc(p.source)}</small>`).join('')}</div>
 <details class="top"><summary>Apache License 2.0</summary><pre id="license"></pre></details>`;
}
function render(scroll=0){
 document.body.classList.toggle('dark',!!data.dark);
 nav.hidden=!menu[page];
 nav.innerHTML=Object.keys(menu).map(k=>btn(k,menu[k],k===page?'active':'',k)).join('');
 const screens={home,focus,edit:editor,identify,journal:album,guide,bird:species,record:detail,export:share,user:stats,
  plan,chat:publicPage,post:publicPage,map:publicPage,privacy,credits,
  stars:()=>bar('收藏鸟种')+(data.stars.map(i=>birdRow(i)).join('')||empty('mark','尚未收藏鸟种','从鸟种资料页轻点书签。',btn('guide','查鸟种')))};
 root.innerHTML=screens[page]();
 if(page==='record')journal(byId(current));
 if(page==='export')journal(byId(current));
 if(page==='credits')fetch('apache.txt').then(r=>r.text()).then(t=>{if($('#license'))$('#license').textContent=t;});
 window.scrollTo(0,scroll);
}
function fresh(){return {name:'',latin:'',date:dateNow(),place:'',note:'',photo:'',theme:0};}
function start(action){
 if(data.draft&&action==='modify'&&data.draft.id===current)return go('edit');
 if(data.draft)return sheet('还有一份草稿','先继续编辑，或放弃草稿后再开始。已保存的原记录不会受影响。',btn('resume','继续草稿')+btn('discard','放弃草稿','danger'));
 if(action==='camera'){
  return sheet('拍照识别','照片只在本机识别。拍摄需要相机权限，也可以只从相册选择。',
   '<div class="box cameraMenu">'+row('photo:finder','羽迹相机','点按对焦、变焦和曝光，按设备能力显示','focus')+
   row('photo:system','系统相机','使用手机自带的拍摄界面','camera')+
   row('photo:album','从相册选取','也可导入手机相机拍下的高清照片','image')+'</div>');
 }
 if(action==='manual'){
  if(patch({draft:fresh()})) go('edit');
 }else if(action==='modify'){
  if(patch({draft:Object.assign({},byId(current))}))go('edit');
 }else{
  busy=true;
  if(action.indexOf('-')!==-1)toast('正在本机识别…');
  native.photo(action);
 }
}
function removeDraft(){
 const d=data.draft;
 if(patch({draft:null})){
  if(!d.id&&d.photo)native.remove(d.photo);
  go('journal',true);
 }
}
function commit(){
 if(page!=='edit'||!saveForm())return;
 const d=data.draft;
 if(!d.date||d.date>dateNow())return toast('请填写有效的观察日期。');
 const record=Object.assign({},d,{id:d.id||Date.now().toString(),name:d.name.trim()||'待辨认',note:d.note.trim(),place:d.place.trim()});
 delete record.ranks;
 if(!patch({records:[record,...records().filter(r=>r.id!==record.id)],draft:null}))return;
 current=record.id;filter='';showOnly=false;historyStack=[['journal',0]];page='record';render();toast('已保存到本机手帐');
}
function findPage(){
 const name=data.draft;
 return name&&name.photo&&!name.name&&!name.id&&'ranks' in name?'identify':'edit';
}
function take(i){
 const b=birds[i]||['待辨认',''];
 if(data.draft&&!historyStack.some(t=>t[0]==='edit'||t[0]==='identify')&&page!=='identify'){
  return start('manual');
 }
 if(!patch({draft:Object.assign({},data.draft||fresh(),{name:b[0],latin:b[1]})}))return;
 while(historyStack.length&&['bird','guide','identify','edit'].includes(historyStack[historyStack.length-1][0]))historyStack.pop();
 page='edit';render();
}
function send(share){
 const c=$('#journal');
 if(c.dataset.ready!=='yes')return toast('图片还在生成，请稍候。');
 try{native.send(c.toDataURL('image/jpeg',.94).split(',')[1],share);}catch(e){toast('没有生成图片。');}
}
function act(action){
 if(busy)return;
 $('#toast').textContent='';
 const [key,arg]=action.split(':'),i=Number(arg);
 if(key==='close')return closeSheet();
 if(key==='back')return back();
 if(key==='nickSave'&&!patch({nick:$('#nick').value.trim()}))return;
 closeSheet();
 if(menu[key]){
  if(key==='chat'&&online&&(!network.posts||netPage!=='posts'))fetchPublic('posts');
  return go(key,true);
 }
 switch(key){
 case 'photo':return start(arg);
 case 'manual':case 'modify':return start(key);
 case 'resume':return go(findPage());
 case 'guide':
  if(page==='edit'&&!saveForm())return;
  search='';pageOffset=0;return go('guide');
 case 'stars':case 'plan':case 'privacy':case 'credits':case 'export':return go(key);
 case 'only':showOnly=!showOnly;return render();
 case 'reset':showOnly=false;filter='';return render();
 case 'bird':chosen=i;return go('bird');
 case 'moreBirds':pageOffset+=40;$('#results').innerHTML=results();return;
 case 'star':
  if(patch({stars:star(chosen)?data.stars.filter(n=>n!==chosen):[chosen,...data.stars]})){
   render(window.scrollY);toast(star(chosen)?'已收藏':'已取消收藏');
  }return;
 case 'pick':return take(i);
 case 'unknown':return take(-1);
 case 'theme':if(saveForm()&&draft({theme:i}))render(window.scrollY);return;
 case 'commit':return commit();
 case 'discard':return sheet('放弃这次更改？','本次未保存的文字和新导入的照片会被移除。',btn('drop','放弃更改','danger'));
 case 'drop':return removeDraft();
 case 'open':current=arg;return go('record');
 case 'fav':{
  const r=byId(current);
  if(patch({records:records().map(v=>v.id===current?Object.assign({},v,{fav:!r.fav}):v)})){
   if(data.draft&&data.draft.id===current)draft({fav:!r.fav});
   render();toast(r.fav?'已取消珍藏':'已珍藏这页手帐');
  }return;
 }
 case 'delete':return sheet('删除这条观察？','本机手帐和对应的照片副本将一并删除。此操作无法撤销。',btn('erase','确认删除','danger'));
 case 'erase':{
  const r=byId(current);
  if(patch({records:records().filter(v=>v.id!==current),draft:data.draft&&data.draft.id===current?null:data.draft})){
   if(r.photo)native.remove(r.photo);go('journal',true);
  }return;
 }
 case 'send':case 'saveImage':return send(key==='send');
 case 'savePlan':{
  const where=$('#where').value.trim(),date=$('#when').value;
  if(!where||!date)return toast('请先填写目的地和出发日期。');
  if(patch({plan:{where,date,goal:$('#goal').value,done:Array.from(document.querySelectorAll('.task'),v=>v.checked)}})){
   back();toast('清单已保存');
  }return;
 }
 case 'nickname':
  sheet('怎么称呼你？','只在本机显示。',`<input id="nick" maxlength="18" value="${esc(data.nick)}">`+btn('nickSave','保存','primary top'));return;
 case 'nickSave':return render();
 case 'switch':if(patch({cover:data.cover?0:1}))render(window.scrollY);return;
 case 'dark':if(patch({dark:!data.dark}))render(window.scrollY);return;
 case 'wipe':return sheet('清空羽迹？','本机记录、照片副本、草稿、收藏与偏好都会删除。此操作无法撤销。',btn('doWipe','永久删除','danger'));
 case 'doWipe':{
  const all=records().concat(data.draft||[]);
  if(!write(blank()))return;
  all.forEach(r=>{if(r.photo)native.remove(r.photo);});
  native.clearExports();stopNetwork();filter='';showOnly=false;go('home',true);toast('已清空本机记录');return;
 }
 case 'offline':stopNetwork();return render();
 case 'map':if(online)fetchPublic('map');return go('map');
 case 'connect':online=true;native.permission(true);fetchPublic(page==='map'?'map':'posts');return render();
 case 'reload':fetchPublic(page==='map'?'map':page==='chat'?'posts':netPage);return render();
 case 'morePosts':case 'prevPosts':fetchPublic('posts',Math.max(0,network.posts.offset+(key==='morePosts'?20:-20)));return render();
 case 'site':mapPick=i;return render();
 case 'post':fetchPublic(network.posts.items[i].id);return go('post');
 }
}
function stopNetwork(){
 requestID++;pending=failed=online=false;native.permission(false);network={};
}
function blank(){return {records:[],draft:null,stars:[],nick:'',cover:0,dark:false};}
window.receive=(type,value)=>{
 if(type.startsWith('net')){
  if(!online||type!=='net'+requestID)return;
  pending=false;failed=!value;
  if(value){
   const d=JSON.parse(value);
   if(netPage==='posts')d.offset=lastOffset;
   network[netPage]=d;
  }
  if(['chat','map','post'].includes(page))render();
  return;
 }
 busy=false;$('#toast').textContent='';
 if(type==='busy'){busy=true;return toast('正在本机识别…');}
 if(type==='denied')return sheet('还可以从相册识别','没有获得相机权限。你也可以先用手机自带相机拍照，再来这里选图。',
  btn('photo:album','从相册选择','primary','image')+btn('manual','手动记录','secondary top','edit'));
 if(type==='error')return toast(value);
 if(type==='saved')return toast('图片已保存');
 if(type==='photo'){
  const item=JSON.parse(value);
  if(patch({draft:Object.assign(fresh(),item)}))go('identify');else native.remove(item.photo);
 }
};
let lastOffset=0;
document.addEventListener('click',e=>{
 if(e.target.classList.contains('shade'))return closeSheet();
 const b=e.target.closest('[data-act]');
 if(!b||overlay.firstChild&&!overlay.contains(b))return;
 act(b.dataset.act);
});
document.addEventListener('input',e=>{
 if(e.target.id==='search'){
  search=e.target.value;pageOffset=0;$('#results').innerHTML=results();window.scrollTo(0,0);
 }else if(e.target.id==='filter'){
  filter=e.target.value;
  const tmp=document.createElement('div');tmp.innerHTML=album();
  $('#items').innerHTML=tmp.querySelector('#items').innerHTML;$('#count').textContent=tmp.querySelector('#count').textContent;
 }else if(page==='edit')scheduleSave();
});
document.addEventListener('change',e=>{
 if(page==='export'){delete $('#journal').dataset.ready;journal(byId(current));}
});
async function init(){
 try{
  data=Object.assign(blank(),JSON.parse(native.load()));
  [birds,photos]=await Promise.all(['birds','photos'].map(name=>fetch(name+'.json').then(r=>r.json())));
  render();native.start();
 }catch(e){root.innerHTML=empty('lock','没有打开本机手帐','请重新打开羽迹，保留应用数据。');}
}
init();
