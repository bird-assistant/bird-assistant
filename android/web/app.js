'use strict';
const native=window.Field;
let data, birds, photos, page='home', historyStack=[], busy=false, online=false, requestID=0;
let current=null, chosen=-1, network={}, filter='', pageOffset=0, search='', netPage='posts';
let showOnly=false, pending=false, failed=false;
const menu={home:'首页',journal:'手帐',focus:'识别',chat:'鸟友',user:'我的'};
const records=()=>data.records;
const byId=id=>records().find(r=>r.id===id);
const star=i=>data.stars.indexOf(i)!==-1;

const classes=['米纸','松绿','雾蓝'];
const examples={'Aix galericulata':'mandarin-water.jpg','Alcedo atthis':'common-kingfisher.jpg'};
const fieldPhotos=new Map();
const birdPhoto=n=>examples[n]||fieldPhotos.get(n)||'';
const traitRows=[['habitat','生境',''],['diet','食性',''],['lifestyle','活动方式',''],['mass','体重','g'],['wing','翼长','mm'],['bill','嘴峰长','mm'],['tail','尾长','mm']];
function traitValue(info,key,unit){
 const x=info&&info[key];
 return x==null?'—':x+(unit?' '+unit:'');
}
function guideFields(row){
 if(!row)return '';
 const cells=traitRows.filter(([k])=>row[k]!=null).map(([k,label,unit])=>'<div><small>'+label+'</small><b>'+esc(traitValue(row,k,unit))+'</b></div>');
 const credit=row.image;
 return (cells.length?'<div class="guide-facts">'+cells.join('')+'</div><small class="guide-source">物种平均值 · AVONET'+
  (row.inference==='YES'?' · 含推定数据':'')+'</small>':'')+
  (credit?'<details class="guide-credit"><summary>参考照片 · '+esc(credit.credit)+'</summary>'+
   '<img src="'+esc(credit.src)+'" alt="图鉴参考照片"><small>'+esc([credit.provider,credit.modification,credit.license,credit.licenseUrl,credit.sourceUrl].filter(Boolean).join(' · '))+'</small></details>':'');
}
const preview=p=>p&&/^\/api\/v1\/community\/publications\/(map|post)_[a-f0-9]{32}\/(photo|photos\/[0-9]{1,2}|replies\/reply_[a-f0-9]{32}\/photos\/[0-2])$/.test(p)?'api'+p:'';
let openedStore=false;
function write(next){
 if(!openedStore)return false;
 try{
  if(!native.save(JSON.stringify(next)))throw Error();
  data=next; return true;
 }catch(e){toast('未能保存，请检查存储空间后再试。');return false;}
}
function patch(change){
 const before=data;
 if(!write(Object.assign({},data,change)))return false;
 SoundEvidence.release(before,data);
 return true;
}
function draft(change){return patch({draft:Object.assign({},data.draft,change)});}
// Store only an offset per top-level tab. Sensitive content is always read
// from the current account and draft, never from a retained page snapshot.
const tabOffsets=new Map();
function go(to,clear=false,scroll=0){
 Walk.end();
 Writing.close();
 if(clear)historyStack=[];
 else if(page!==to)historyStack.push([page,window.scrollY,chosen,page==='post'?netPage:'']);
 page=to;render(scroll);
}
function back(skipPlan=false){
 if(Walk.end())return true;
 if(Writing.close()||Framing.cancel()||LocalMedia.back())return true;
 if(Notebook.active()){Notebook.dismiss();return true;}
 if(Reading.cancel())return true;
 if(overlay.firstChild){closeSheet(true);return true;}
 if(FieldPages.active())return FieldPages.back();
 if(busy){toast('请稍候，正在处理照片。');return true;}
 if(page==='notes'&&Notebook.fold())return true;
 if(page==='composePost'&&Revision.backGuard())return true;
 if(page==='map'&&Atlas.collapse())return true;
 if(page==='journal'&&Deck.cancel())return true;
 if(page==='studio'&&Studio.overview())return true;
 if(page==='plan'&&!skipPlan&&changedPlan()){
  sheet('清单还没保存','保存后可以在首页继续查看。取消会回到清单。',btn('savePlan','保存并返回')+btn('leavePlan','不保存，返回','danger top'));
  return true;
 }
 if(page==='edit'&&!saveForm()){
  sheet('没有保存草稿','可返回编辑重试，或放弃未写入的更改。',btn('drop','放弃本次草稿','danger'));return true;
 }

 const fromFlock=page==='flock';
 if(fromFlock&&Flock.back())return true;
 if(page==='sharedRead')SharedPages.reset();
 if(page==='receivedRead'){Reading.leave();root.classList.remove('book-blocked');}
 if(page==='studio'||page==='readBook')Studio.finish();
 if(page==='thread'||page==='inbox')SocialUI.leave();
 if(historyStack.length){
  const fromAtlas=page==='map';
  const [p,scroll,prior,postID,origin]=historyStack.pop();page=p;
  if(p==='record'&&origin)current=origin;
  if(p==='post'&&postID&&postID!==netPage){netPage=postID;pending=failed=false;requestID++;if(!network[postID])fetchPublic(postID);}
  if(p==='bird'&&Number.isInteger(prior))chosen=prior;
  if(online&&p==='chat'&&netPage!=='posts'){requestID++;pending=failed=false;netPage='posts';if(!network.posts)fetchPublic('posts');}
  render(scroll,true);
  if(p==='record'&&origin)Postcard.turn('return');
  BookCheck.returned();
  if(fromAtlas)Notebook.returnFromMap();
  if(fromFlock&&p==='inbox')SocialUI.loadRooms();
 }else if(page!=='home')go('home',true);
 else return false;
 return true;
}
window.back=back;
function birdRow(i,act='bird',note=''){
 const b=birds[i];
 return row(act+':'+i,b[0],note||b[1],'',birdPhoto(b[1]),star(i));
}
function recordRow(r){return LogList.row(r);}
function resume(){return data.draft?row('resume','继续上次的记录',data.draft.name||(data.draft.photo?'还有一张照片待确认':'未命名的观察'),'edit',data.draft.photo):'';}
function sample(id,title){return `<button class="spot" data-act="photo:${id}"><img src="${id}.jpg" alt=""><b>${title}</b><small>试试离线识别</small></button>`;}
function home(entering){
 return head()+'<div class="home-intro">'+HomeCover.html(entering)+'<div class="home-actions">'
 +'<button class="lake-map" data-act="map">'+icon('pin',23)+'<b>鸟讯地图</b>'+icon('right',16)+'</button>'+choices()+'</div></div>'+Walk.invite()+Outing.continueRow()+resume()+Library.week()
 +section('我的观察',btn('lib:recordsHere','全部 '+records().length,'','right'))
 +(records().length?records().slice(0,3).map(recordRow).join(''):
 row('manual','记下第一次相遇','没拍到照片？也可以直接写下观察。','edit'))
 +section('出门前看看')+`<div class="box">${row('guide','查鸟种','中文名、英文名或学名','search')}${row('creek:trip','千问出行顾问','时间、停留时长、范围与目标鸟种','quill')}${row('plan','出行清单',data.plan?data.plan.where+' · '+data.plan.done.filter(Boolean).length+'/4 项准备就绪':'离线整理目的地与随身物品','list')}</div>`;
}
function focus(){
 return head()+Recognition.hub()+(native.cameraItems?row('photo:tray','复核素材','本机原件 · '+native.cameraItems()+' 份','image'):'')+resume()+
 section('用样片试一试')+'<div class="pairs">'+sample('mandarin-water','湖上的鸳鸯')+sample('common-kingfisher','枝头的翠鸟')+'</div>'+
 '<div class="notice">本机可比对 964 种鸟，默认不上传。云端辅助、照片复核和 BirdNET 鸟鸣识别需登录后单独授权。</div>'+btn('rec:range','查询本机识别范围','secondary top','search');
}
let exactSpecies='';
function matchingRecords(){
 const needle=filter.trim().toLowerCase();
 if(!needle&&!exactSpecies&&!showOnly)return records();
 return records().filter(r=>(!exactSpecies||r.name===exactSpecies)&&(!showOnly||r.fav)&&LogList.matches(r,needle));
}
function recordList(list){
 return list.length?LogList.html(list,JSON.stringify([filter,exactSpecies,showOnly])):empty('journal',records().length?'没有匹配的记录':'从一声鸟鸣开始','',records().length?btn('reset','重置筛选'):btn('focus','开始识别'));
}
function album(){
 const list=matchingRecords();
 return (exactSpecies?bar('观察记录')+`<h1>${esc(exactSpecies)}</h1>`:head()+Studio.portal()+'<div class="between" id="logbook"><h2>观察记录</h2><div class="record-tools">'+btn('photo:album','从相册添加','','image')+circle('manual','plus','新建记录')+'</div></div>'+resume())+
 `<div class="top"><input aria-label="搜索手帐" placeholder="搜索鸟名、地点或笔记" id="filter" value="${esc(filter)}"></div>
 ${exactSpecies?Duet.entry(exactSpecies)+btn('clearSpecies','查看全部鸟种','secondary top','back'):''}<div class="between top"><small id="count">共 ${list.length} 条</small>${btn('only','只看珍藏','chip'+(showOnly?' on':''),'mark')}</div><div id="items">`+
 recordList(list)+`</div>`;
}
function identify(){return Recognition.screen();}
function editor(){
 const d=data.draft;
 return bar(d.id?'编辑观察':'记录相遇',btn('commit','保存','save'))+
 RecordPhoto.view(d)+
 row('guide',d.name||'待辨认',d.latin||'选择或输入鸟名','search')+
 (d.photo&&'ranks' in d?Recognition.reviewAction(d):'')+
 (d.videoFrame?'<small>视频选帧 · '+(d.videoFrame.timeUs/1e6).toFixed(3)+' 秒</small>':'')+
 (d.sound?SoundEvidence.summary(d):!d.id?btn('aud:open','加入鸟鸣选段','','mic'):'')+
 `<label for="name">鸟名</label><input id="name" maxlength="42" placeholder="待辨认" value="${esc(d.name)}">
 ${Outing.editor(d)}
 <div class="creek-pair"><label>观察日期<input id="day" type="date" value="${esc(d.date||'')}" max="${Creek.today()}"></label>
 <label>时间 · 北京时间<input type="time" id="sighting-time" value="${esc(d.observedTime||'')}"></label></div>
 <div class="creek-pair">${btn('creek:now','此刻','secondary','calendar')}${btn('creek:noDate','日期未知','secondary')}</div>
 ${Creek.photoTime(d)}<label for="place">地点 · 选填</label><input id="place" maxlength="64" placeholder="例如，湖边的柳树下" value="${esc(d.place)}">
 ${btn('geo:pickEdit',d.point?'调整地图选点':'地图选点','map-pick','pin')}
 <label for="note">随手记 · 选填</label><textarea id="note" rows="3" maxlength="600" placeholder="它在做什么？">${esc(d.note)}</textarea>
 ${section('分享卡配色')}<div class="record-colors">${styles(d.theme)}</div>
 <div class="actions">${btn('commit','保存观察','primary','check')+btn('discard','放弃更改','danger')}</div>`;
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
 const name=$('#name').value, prev=data.draft,quantity=Outing.number();
 if(quantity===false)return false;
 if(quantity===(prev.quantity??null)&&$('#sighting-time').value===(prev.observedTime||'')&&name===prev.name&&$('#note').value===prev.note&&$('#day').value===prev.date&&$('#place').value===prev.place)return true;
 return draft({quantity:quantity||undefined,adoptedSound:!!prev.adoptedSound&&name===prev.name,point:$('#place').value===prev.place?prev.point:null,name,latin:name===prev.name?prev.latin:'',note:$('#note').value,date:$('#day').value,observedTime:$('#sighting-time').value,place:$('#place').value});
}
function detail(){
 const r=byId(current);
 const src=r.sourcePhoto||r.photo;
 const stamp=[r.date||'日期未知',r.observedTime?r.observedTime+' 北京时间':'',Outing.count(r),r.place].filter(Boolean).join(' · ');
 return bar('观察详情',circle('fav','mark',r.fav?'取消珍藏':'珍藏',r.fav))+
 (src?`<button class="record-view" data-act="pc:zoom" aria-label="放大观察照片"><img class="record-photo" src="${esc(src)}" alt="${esc(r.name)} · 完整画面"></button>`:'')+
 `<div class="record-caption"><h2>${esc(r.name)}</h2><small>${esc(stamp)}</small>${r.note?'<p class="wrap">'+esc(r.note)+'</p>':''}</div>`+
 SoundEvidence.summary(r,true)+
 `<div class="pairs">${btn('modify','编辑观察','primary','edit')+btn('export','分享卡片','secondary','share')}</div>`+
 (r.clip?btn('playArchiveClip',r.clip.type==='video'?'播放原视频':'播放原录音','secondary top',r.clip.type==='video'?'video':'mic'):'')+
 (FieldSession.queue().length?FieldSession.entry():'')+Recognition.saved(r)+
 (r.photo?Duet.entry(r.name,r):'')+
 btn('sd:record','用这条观察制作手帐','secondary top','journal')+
 (SocialUI.own()?btn('fs:discuss',r.name==='待辨认'?'请鸟友帮忙辨认':'写成讨论草稿','secondary top','chat'):'')+
 CloudRecords.saveLink(r)+
 (r.point?row('geo:show','地图位置',r.place,'pin'):'')+
 section('观察卡片')+Postcard.frame(r)+
 btn('delete','删除这条记录','danger top');
}
function share(){
 const r=byId(current);
 return bar('分享预览')+`<div class="columns shareLayout"><div><p>只发送卡片正面。长笔记会截短，请核对照片中有无隐私。</p>
 ${paperFace('journal',1080,1440)}</div><div>
 ${r.date?'<label class="row"><input type="checkbox" id="includeDate">附上日期</label>':''}
 ${r.photo?'<label class="row"><input type="checkbox" id="includePhoto" checked>附上照片</label>':''}
 ${r.note?'<label class="row"><input type="checkbox" id="includeNote">附上笔记节选</label>':''}
 ${r.place?'<label class="row"><input type="checkbox" id="includePlace">附上地点</label>':''}
 <div class="pairs top">${btn('send','分享图片','primary','share')+btn('saveImage','保存到文件','secondary','image')}</div></div></div>`;
}
const guide=GuideLibrary.view,results=GuideLibrary.results;
function species(){
 const sightings=records().filter(r=>r.name===birds[chosen][0]).sort((x,y)=>(y.date||'').localeCompare(x.date||''));
 const photos=sightings.filter(r=>r.photo),first=sightings[sightings.length-1],latest=sightings[0];
 const chronology=latest?'<div class="species-log">'+
  '<button data-act="speciesRecords:'+esc(latest.id)+'"><b>我的观察 · '+sightings.length+' 条</b>'+icon('right',18)+'</button>'+
  (first===latest?[[latest,'记录']]:[[latest,'最近'],[first,'首次']]).map(([r,title])=>'<button data-act="open:'+esc(r.id)+'"><small>'+title+'</small><span>'+esc(r.date)+'</span><em>'+esc(r.place||'未标地点')+'</em></button>').join('')+
  (photos.length?'<div>'+photos.slice(0,6).map(r=>'<button data-act="open:'+esc(r.id)+'" aria-label="查看 '+esc(r.date)+' 的观察"><img loading="lazy" decoding="async" src="'+esc(tileSource(r.photo))+'" alt=""></button>').join('')+'</div>':'')+'</div>':'';
 const b=birds[chosen],photo=birdPhoto(b[1]),picking=historyStack.some(t=>['edit','identify'].includes(t[0]));
 return bar('鸟种资料',circle('star','mark',star(chosen)?'已收藏':'收藏',star(chosen)))+
 '<section class="species-album"></section><div class="species-status album-status" role="status"></div>'+
 `<div class="intro"><h1>${esc(b[0])}</h1><div class="date">${esc(b[1])}</div>${b[2]!==b[0]?'<p>'+esc(b[2])+'</p>':''}</div>
 <div class="panel">${b[3]?`<div class="between">科名 <b>${esc(FieldKit.familyName(b[3]))}</b></div><div class="line"></div>`:''}
 <div class="between">离线模型 <b>${chosen<964?'已收录':'仅支持手动记录'}</b></div></div>`+
 btn('pick:'+chosen,picking?'确认这个鸟种':'记录这只鸟','primary top','edit')+
 (!picking?'<div class="pairs top">'+btn('gl:appear','出现地点','secondary','pin')+btn('gl:seek','去找鸟','secondary','search')+'</div>':'')+
 chronology+
 '<div class="pairs top">'+btn('lib:compare','对比鸟种','secondary','compare')+
 btn('star',star(chosen)?'已收藏':'收藏鸟种','secondary'+(star(chosen)?' bookmarked':''),'mark')+'</div>'+guideFields(b[4])+
 Creek.audio(chosen)+FieldDesk.guideLink(chosen)+(examples[b[1]]&&!picking?btn('photo:'+photo.split('.')[0],'用这张照片试识别','secondary top','focus'):'');
}
function lifeList(){
 const kinds=new Map();
 for(const r of records()){
  if(r.name==='待辨认'||!r.name)continue;
  if(!kinds.has(r.name))kinds.set(r.name,{latest:r,count:0});
  const entry=kinds.get(r.name);
  entry.count++;
  if(r.date>(entry.latest.date||''))entry.latest=r;
 }
 return Array.from(kinds.values()).sort((a,b)=>(b.latest.date||'').localeCompare(a.latest.date||''));
}
function stats(preview=false){
 const total=records().length;
 return head()+`<div class="profileGrid"><div>${Look.header()}${Rail.ticket(total)}${preview?'':FieldSession.album()}</div><div>
 ${(!preview&&SocialUI.own()?SocialUI.profileRow():'<div class="box top">'+row('so:account','登录羽迹','用户名、邮箱或微信小程序','lock')+'</div>')+section('我的观察',circle('fs:device','storage','设备与权限'))}<div class="field-desk-grid">${Reed.shortcuts([
 ['lib:calendar','观察日历','按日期回看','calendar'],['lib:notes','随手记','灵感与笔记','edit'],
 ['asset:open','我的素材','照片、视频与录音','image'],['fs:tray','识别工作台',FieldSession.queue().length?'待核对 '+FieldSession.queue().length+' 张':'批量识别与复核','focus']
 ]).map(([act,title,hint,k])=>'<button data-hold="reed:preferences" data-act="'+act+'">'+icon(k,21)+'<b>'+title+'</b><small>'+hint+'</small></button>').join('')}</div>
 <button data-act="ai:open" class="field-quill">${icon('quill',24)}<span><b>千问助手</b><small>写手帐 · 发讨论 · 规划路线</small></span>${icon('right',18)}</button>
 <div class="box top">${CloudRecords.entry()+Creek.footprint()+row('so:quiz','每日一题',SocialUI.own()?'同步鸟友号':'本机练习','help')}</div>
 ${section('偏好')}<div class="box">${row('reed:preferences','常用工具与外观','快捷入口、悬浮鸟、日历与系统主题','palette')+row('look:open','外观与装扮','头像、封面、纸纹与聊天背景','palette')+row('switch','首页封面',HomeCover.label(),'image')+
 `<button class="cell" data-act="dark" role="switch" aria-checked="${!!data.dark}">${icon('moon')}<span class="body">深色模式</span><span class="toggle"><i></i></span></button>
 <button class="cell" data-act="quiet" role="switch" aria-checked="${!!data.quiet}">${icon('focus')}<span class="body">减少动态效果</span><span class="toggle"><i></i></span></button>`}</div>
 ${section('数据与隐私')}<div class="box">${(SocialUI.own()?row('so:account','账号与退出','消息与讨论','chat'):'')+row('move:open','从微信迁移','手帐与原件 · 核对后导入','toDevice')+row('vault:open','私人同步','可编辑原稿 · 收藏地点','lock')+row('fs:device','设备与权限','可用空间、相机与麦克风','lock')+row('lib:storage','本机存储','','storage')+row('lib:help','操作指南','','help')+row('privacy','本机数据与联网',online?'已允许本次公开内容读取':'离线模式','lock')+row('credits','资源与许可','羽迹 Android 0.5.44','journal')}</div></div></div>`;
}
const tasks=['确认开放时间和路线','查看天气，带好饮用水','带上望远镜或相机','保持距离，不打扰鸟群'];
function planProgress(done){
 const count=done.filter(Boolean).length;
 return `<div class="between"><b>${count===tasks.length?'准备好了，出发吧':'出发前确认'}</b><span>${count} / ${tasks.length}</span></div>
 <div class="progress" aria-hidden="true">${tasks.map((_,i)=>`<i class="${i<count?'filled':''}"></i>`).join('')}</div>`;
}
let planBaseline,planPoint,fromMap;
function planForm(){
 return {...Itinerary.values(),point:planPoint,where:$('#where').value,date:$('#when').value,goal:$('#goal').value,done:Array.from(document.querySelectorAll('.task'),v=>v.checked)};
}
function changedPlan(){return JSON.stringify(planForm())!==planBaseline;}
function tripSky(){
 const h=new Date().getHours();
 return h<5||h>=20?'night':h<9?'dawn':h<17?'day':'dusk';
}
const planTargets=()=>$('#goal').value.split(/[、,，]/).map(n=>n.trim()).filter(Boolean);
function pastTrips(){
 return data.trips||(data.plan?[data.plan]:[]);
}
// Coordinate distances and name-only matches have different certainty. A
// record with a known far-away location must never match a namesake nearby.
function nearbyEvidence(month=0){
 const p=planPoint,place=$('#where').value.trim(),found=new Map();
 const today=Creek.today();
 if(!p&&!place)return [];
 for(const r of records()){
  if(!r.name||r.name==='待辨认')continue;
  let distance=null;
  if(p&&r.point){
   distance=Atlas.distance(p,r.point);
   if(!Number.isFinite(distance)||distance>5)continue;
  }else if(!place||!r.place?.includes(place))continue;
  const date=r.date&&r.date<=today&&Rail.day(r.date)?r.date:'';
  if(month&&(!date||+date.slice(5,7)!==month))continue;
  const e=found.get(r.name)||{name:r.name,date:'',distance:null,count:0,byName:0,days:new Set()};
  e.count++;
  if(date){e.days.add(date);if(date>e.date)e.date=date;}
  if(distance==null)e.byName++;
  else e.distance=e.distance===null?distance:Math.min(e.distance,distance);
  found.set(r.name,e);
 }
 return Array.from(found.values()).sort((a,b)=>b.date.localeCompare(a.date)||b.count-a.count);
}
function evidenceLabel(list){
 const named=list.some(e=>e.byName),near=list.some(e=>e.distance!==null);
 return named?(near?'附近 5 公里或地名匹配':'地名匹配'):'5 公里内的观察';
}
function targets(){
 Itinerary.refresh();
 const menu=$('#tripGoals'),list=nearbyEvidence(),selected=planTargets();
 const options=list.length?list.map(e=>e.name):data.stars.map(i=>birds[i]&&birds[i][0]).filter(Boolean);
 const label=list.length?evidenceLabel(list):'收藏的鸟种';
 menu.innerHTML=options.length?'<div class="trip-source">'+label+' · '+options.length+' 种'+
  (list.length?btn('trip:evidence','查看记录','','right'):'')+'</div><div class="trip-birds">'+
  options.slice(0,6).map((name,i)=>'<button data-act="goalBird:'+i+'" aria-pressed="'+selected.includes(name)+'">'+esc(name)+'</button>').join('')+'</div>':'';
}
function toggleGoal(name){
 const names=planTargets();
 if(!names.includes(name))names.push(name);else names.splice(names.indexOf(name),1);
 if(names.join('、').length>80)return toast('目标鸟种过多');
 $('#goal').value=names.join('、');targets();
}
function planLocation(){
 $('#destination').textContent=$('#where').value.trim()||'计划一次观鸟';
 $('.trip .start-note').textContent=planPoint?'已选地点':'下次去哪里？';
 $('.map-pick span').textContent=planPoint?'调整位置':'地图选点';
}
const TripPicker=(()=>{
 let choices=[],all=[],limit=20;
 function show(){
  const query=$('#targetSearch').value.trim().toLowerCase(),selected=planTargets();
  choices=all.filter(e=>e.text.includes(query));
  const exact=choices.findIndex(e=>e.name===query);
  if(exact>0)choices.unshift(choices.splice(exact,1)[0]);
  $('#trip-matches').innerHTML=choices.slice(0,limit).map((e,i)=>
    '<button data-act="trip:choose,'+i+'" class="trip-match" aria-pressed="'+selected.includes(e.name)+'">'+
    '<div><b>'+esc(e.name)+'</b><small>'+esc(e.hint)+'</small></div>'+icon(selected.includes(e.name)?'check':'plus',20)+'</button>').join('')+
   (choices.length>limit?btn('trip:more','显示更多','secondary top'):choices.length?'':'<p>没有匹配的鸟种</p>');
  $('#trip-count').textContent=selected.length?'完成 · '+selected.length:'完成';
 }
 function evidenceItems(items){
  return items.map(e=>{
   const parts=[e.count+' 条记录',e.date?'最近 '+e.date:'日期未记'];
   if(e.days.size>1)parts[0]+=' / '+e.days.size+' 天';
   if(e.distance!==null)parts.push('最近 '+(e.distance<1?Math.round(e.distance*1000)+' 米':e.distance.toFixed(1)+' 公里'));
   if(e.byName)parts.push(e.byName+' 条仅按地名');
   return {name:e.name,text:e.name.toLowerCase(),hint:parts.join(' · ')};
  });
 }
 function open(source){
  const evidence=source==='evidence',items=evidence?nearbyEvidence():[];
  all=evidence?evidenceItems(items):
   birds.map((b,i)=>({name:b[0],text:b.slice(0,3).join(' ').toLowerCase(),hint:b.slice(1,3).filter(Boolean).join(' · '),rank:(star(i)?2:0)+(birdPhoto(b[1])?1:0)})).sort((a,b)=>b.rank-a.rank);
  limit=20;
  const month=+$('#when').value.slice(5,7);
  const season=evidence&&month?'<div class="trip-season"><button aria-pressed="true" data-month="0">全部日期</button>'+
    '<button aria-pressed="false" data-month="'+month+'">历年 '+month+' 月 · '+nearbyEvidence(month).length+' 种</button></div>':'';
  sheet(evidence?'本机观察记录':'添加目标鸟种',evidence?evidenceLabel(items)+'。历史记录不能预测出行当天的鸟况。点选可加入或移出清单。':'按中文名、英文名或学名搜索。点选可加入或移出。',
   season+'<div id="trip-picker"><input type="search" id="targetSearch" placeholder="搜索鸟种" aria-label="搜索目标鸟种">'+
   '<button class="primary" id="trip-count" data-act="close">完成</button></div><div id="trip-matches"></div>');
  const close=$('.sheet>.secondary.top');if(close)close.remove();
  for(const tab of overlay.querySelectorAll('.trip-season button'))tab.onclick=()=>{
   for(const peer of tab.parentNode.children)peer.setAttribute('aria-pressed',String(peer===tab));
   all=evidenceItems(+tab.dataset.month?nearbyEvidence(month):items);
   limit=20;show();
  };
  $('#targetSearch').oninput=()=>{limit=20;show();};
  show();
 }
 function origins(consult){
  const saved=data.places||[];
  const content=btn('geo:pickPlan'+(consult?',consult':''),'在地图选点','primary','pin')+
   (saved.length?section('收藏地点')+'<div class="box trip-origins">'+saved.map((v,i)=>
      row('trip:'+(consult?'consultAt':'startAt')+','+i,v.name,'','mark')).join('')+'</div>':'');
  sheet(consult?'从哪里出发？':'选择目的地',consult?'选好地点即可打开出行顾问。发送问题前不会提交行程。':'选点后会保留日期、目标鸟种和准备进度。',content);
 }
 function act(arg){
  const [key,i]=arg.split(',');
  if(key==='consult')return planPoint?Advisor.open(planForm()):origins(true);
  if(key==='origins')return origins(false);
  if(key==='startAt'||key==='consultAt'){
   const v=(data.places||[])[i];
   if(!v||!v.p)return toast('这个收藏地点已移除');
   closeSheet();planPoint=v.p.slice();$('#where').value=v.name;
   planLocation();targets();
   if(key==='consultAt')Advisor.open(planForm());
   return;
  }
  if(key==='choose'&&choices[i]){
   toggleGoal(choices[i].name);
   const target=$('[data-act="trip:choose,'+i+'"]'),on=planTargets().includes(choices[i].name);
   target.setAttribute('aria-pressed',on);target.querySelector('svg').outerHTML=icon(on?'check':'plus',20);
   $('#trip-count').textContent=planTargets().length?'完成 · '+planTargets().length:'完成';return;
  }
  if(key==='more'){limit+=20;return show();}
  if(key==='history'){
   return sheet('最近的出行清单','保留最近 20 份。打开原清单可接着准备，另开新行程只沿用目的地和鸟种。',
    '<div class="box">'+pastTrips().map((p,j)=>row('trip:reopen,'+j,p.where,p.date+' · '+(p.goal||'未指定鸟种')+(p.route?' · 含路线':''),'calendar')+btn('trip:again,'+j,'用此地点新建行程','secondary')).join('')+'</div>'+
    btn('trip:forget','清除历史','danger top'));
  }
  if(key==='forget')return sheet('清除出行历史？','保留当前已保存清单，不影响本机备份。',btn('trip:clear','清除历史','danger'));
  if(key==='clear'){if(patch({trips:[]})){closeSheet();$('.trip-recent').remove();}return;}
  if(key==='reopen'||key==='restore'){
   const p=pastTrips()[i];if(!p)return;
   if(key==='reopen'&&changedPlan())return sheet('打开之前的清单？','当前未保存的修改会被替换。',btn('trip:restore,'+i,'打开清单','primary'));
   closeSheet();planPoint=p.point||null;
   $('#where').value=$('#destination').textContent=p.where;$('#when').value=p.date;$('#goal').value=p.goal||'';
   document.querySelectorAll('.task').forEach((el,j)=>el.checked=!!p.done[j]);
   Itinerary.init(p);$('#progress').innerHTML=planProgress(p.done);planLocation();targets();scrollTo(0,0);return;
  }
  if(key==='again'){
   const p=pastTrips()[i];if(!p)return;
   if(changedPlan())return sheet('替换未保存的清单？','将使用「'+p.where+'」的地点和鸟种。',btn('trip:use,'+i,'替换','primary'));
  }
  if(key==='again'||key==='use'){
   const p=pastTrips()[i];if(!p)return;
   closeSheet();planPoint=p.point||null;
   $('#where').value=$('#destination').textContent=p.where;$('#when').value=dateNow();$('#goal').value=p.goal||'';
   document.querySelectorAll('.task').forEach(el=>el.checked=false);
   Itinerary.init({});$('#progress').innerHTML=planProgress([]);planLocation();targets();scrollTo(0,0);return;
  }
  open(key);
 }
 return {act};
})();
function plan(preview=false){
 if(!preview)fromMap=Atlas.takePlan();
 const p=(!preview&&(fromMap||data.plan))||{where:'',date:dateNow(),goal:'',done:[]};
 if(!preview)planPoint=p.point||null;
 return bar('出行清单',btn('savePlan','保存','save'))+`<div class="columns">
 <div><div class="trip"><img src="trip-${tripSky()}.jpg" alt=""><div><small class="start-note">${p.point?'已选地点':'下次去哪里？'}</small><h2 id="destination">${esc(p.where||'计划一次观鸟')}</h2>${btn('trip:consult','出行顾问','trip-link','right')}</div></div>
 <div class="trip-heading"><label for="where">目的地</label><span class="trip-pickers">${((data.places||[]).length?btn('trip:origins','收藏地点','','mark'):'')+btn('geo:pickPlan',p.point?'调整位置':'地图选点','map-pick','pin')}</span></div><input id="where" maxlength="60" value="${esc(p.where)}" placeholder="想去哪里看鸟？">
 <label class="trip-controls"><span>出发日期</span><input id="when" type="date" value="${esc(p.date)}"></label>
 <div id="daylight" hidden></div>
 <div class="trip-heading"><label for="goal">想找的鸟</label><span class="trip-pickers"><button data-act="clue:open">按线索</button>${btn('trip:find','查鸟种','','search')}</span></div><input id="goal" maxlength="80" value="${esc(p.goal)}" placeholder="选填，例如鸳鸯、苍鹭"><div id="tripGoals"></div></div>
 <div class="trip-list"><div id="plan-route"></div><div class="box tasks"><div id="progress" aria-live="polite">${planProgress(p.done)}</div>
 ${tasks.map((s,i)=>`<label class="row"><input type="checkbox" class="task" ${p.done[i]?'checked':''}><span>${s}</span></label>`).join('')}</div>
 ${btn('savePlan','保存清单','primary top')+btn('desk:trip','出行建议','secondary top','calendar')}
 ${btn('trail:plan','带着目标去点数','secondary top','tally')}
 ${pastTrips().length?'<div class="trip-recent"><small>打开原清单或另开新行程</small>'+btn('trip:history','出行历史','','calendar')+'</div>':''}</div></div>`;
}

function fetchPublic(mode,offset=0){
 lastOffset=offset; netPage=mode; pending=true; failed=false;
 const id=++requestID,ready=mode==='map'?null:SocialUI.beforeRequest();
 if(!ready)return native.query(mode,offset,id);
 ready.then(()=>{if(id===requestID&&online)native.query(mode,offset,id);},
  ()=>{if(id===requestID&&online)receive('net'+id,'');});
}
// Public feed. Keep original server indices when switching to the photo grid.
let feedMode='list';
function publicPhotos(post){
 const pics=(Array.isArray(post.gallery)?post.gallery:[]).filter(p=>p&&preview(p.image));
 return pics.length?pics:preview(post.image)?[post]:[];
}
function byline(r){
 const name=String(r.anonymous?'匿名鸟友':r.publicName||'匿名鸟友');
 const date=SocialUI.time(r.created||r.updatedAt)||r.date;
 return '<span class="author">'+Portraits.face(r,name)+'<b>'+esc(name)+'</b>'+(date?'<small>'+esc(date)+'</small>':'')+'</span>';
}
function previews(r,i,pics,info){
 if(!pics.length)return '';
 if(pics.length===1)return PhotoCards.card(pics[0],0,r,info,1);
 const cols=pics.length===2||pics.length===4?2:3;
 const tiles=pics.slice(0,9).map((p,j)=>{
  const rest=j===8&&pics.length>9?'<span>+'+(pics.length-9)+'</span>':'';
  return '<button data-act="attachment:'+i+','+j+'" aria-label="打开第 '+(j+1)+' 张，共 '+pics.length+' 张"><img loading="lazy" src="'+preview(p.image)+'" alt="">'+rest+'</button>';
 });
 return '<div class="preview-grid cols-'+cols+'">'+tiles.join('')+'</div>';
}
function feedCard(r,i){
 if(r.channel==='map')return CloudRecords.mapCard(r,i);
 const pics=publicPhotos(r),first=pics[0],title=esc(r.title||r.speciesName||'鸟友分享');
 if(!first&&feedMode==='photos')return '';
 const start='<button class="card" data-act="post:'+i+'">';
 if(feedMode==='photos')return pics.map((p,j)=>{
  const position=(j+1)+' / '+pics.length,act=j?'attachment:'+i+','+j:'post:'+i;
  return '<button class="card" data-act="'+act+'" aria-label="'+title+'，第 '+(j+1)+' 张，共 '+pics.length+' 张">'+
   '<span class="post-photo"><img loading="lazy" src="'+preview(p.image)+'" alt="">'+
   (pics.length>1?'<span>'+position+'</span>':'')+'</span></button>';
 }).join('');
 const info=first?PhotoCards.caption(r):r;
 return '<article class="feed-entry">'+start+byline(r)+'<strong>'+title+'</strong>'+
  (info.body?'<span class="excerpt">'+esc(info.body)+'</span>':'')+'</button>'+
  previews(r,i,pics,info)+SocialUI.players(r)+SocialUI.actions(r,i)+'</article>';
}
function feed(d){
 const cards=d.items.map(feedCard).join(''),main=SocialUI.view()==='latest';
 const count=feedMode==='photos'?d.items.reduce((n,r)=>n+(r.channel==='map'?0:publicPhotos(r).length),0):0;
 const layout=count&&count<=4&&count!==3?' pairs-grid':'';
 return SocialUI.tools()+
  (cards?'<div class="feed-list '+feedMode+layout+'">'+cards+'</div>':empty('image','本页没有照片','切回列表，或查看其他页。'))+
  (d.hasMore?btn(main?'morePosts':'so:next','下一页','secondary top'):'')+(d.offset?btn(main?'prevPosts':'so:prev','上一页','secondary top'):'');
}
function discussion(d){
 const pics=publicPhotos(d),info=pics.length?PhotoCards.caption(d):d;
 const gallery=pics.map((item,i)=>'<div class="album-page">'+PhotoCards.card(item,i,d,info,pics.length)+'</div>').join('');
 return '<article class="story'+(pics.length?' illustrated':'')+'"><div class="story-copy">'+Flock.byline(d,byline(d))+'<h1>'+esc(d.title||d.speciesName||'鸟友分享')+'</h1>'+
  (info.body?'<div class="wrap">'+esc(info.body)+'</div>':'')+'</div>'+(gallery?'<div class="photo-run" data-post="'+esc(d.id)+'"><div class="album-strip">'+gallery+'</div>'+PhotoLayout.controls(pics.length)+'</div>':'')+
  FieldDesk.poll(d)+SharedPages.link(d)+OnlineBooks.card(d.book)+SocialUI.players(d)+SocialUI.actions(d,'detail')+'</article>'+
  (SocialUI.own()?'':SocialUI.dock())+'<div class="discussion">'+Threads.body(d)+'</div>'+(SocialUI.own()?SocialUI.dock():'');
}
function publicPage(){
 const mode=page==='chat'?'posts':page==='map'?'map':netPage;
 const t=page==='chat'?'鸟友讨论':page==='map'?'公开鸟讯':'讨论详情';
 const title=page==='chat'?SocialUI.heading():
 bar(t,online?circle('reload','refresh','重新加载'):'');
 if(!online)return title+`<div class="top"><img class="scene consent" src="summer-palace.jpg" alt=""></div><div class="intro">
 <h2>看看鸟友的发现</h2><p>允许本次联网后，可浏览公开鸟讯、讨论和回复。服务器会收到网络地址和浏览请求，你的相册、位置和手帐不会随请求发出。</p>
 <p>可随时在「我的」中关闭。访客可在本机收藏。连接鸟友号后可回复和收发消息。</p></div>`+
 btn('connect','允许本次读取')+btn(page==='map'?'back':'home','暂不联网','secondary top');
 if(page==='chat'&&SocialUI.view()!=='latest')return title+SocialUI.alternate();
 const d=network[mode];
 if(pending)return title+empty('chat','正在读取…','可以先离开此页。');
 if(failed||!d)return title+empty('chat','暂时无法读取','请检查网络或稍后再试。本机记录仍可用。',btn('reload','再试一次'));
 if(page==='post')return title+discussion(d);
 if(!d.items.length)return title+(page==='chat'?SocialUI.tools():'')+empty('pin','暂无公开内容','',d.offset?btn('prevPosts','上一页'):btn('reload','刷新'));
 return title+feed(d);
}
function privacy(){
 let perms=null;
 try{if(native.capturePermissions)perms=JSON.parse(native.capturePermissions());}catch{}
 const permHint=perms?`摄像头：${perms.camera?'已授权':'未授权'} · 麦克风：${perms.mic?'已授权':'未授权'}`:'拍摄或现场录音时按需向系统申请摄像头与麦克风权限。';
 const privacyCards=[
  ['pin','地图与定位','地图默认离线。勾选自动联网后，下次进入鸟讯地图会自动加载上次选择的底图。关闭底图或停止联网可取消。定位只在点按后执行一次，选中的坐标仅存本机。确认载入腾讯地图后，羽迹服务按当前视野读取公开鸟讯，并代理请求街道或卫星底图、地名建议与区县信息，不上传相册或手帐。'],
  ['lock','私人观察与公开范围','使用用户名或邮箱登录后，可逐条保存观察副本，或批量保存日期和鸟种。日期和已确认的鸟种会随副本保存。照片、地点、笔记由你选择。保存不会自动发布。地图和讨论需另行预览、确认，地图默认显示约十公里范围。删除本机原稿不影响云端副本。'],
  ['chat','消息与讨论','访客书签仅在本机保存标题、作者、日期和帖子编号。可用用户名或邮箱和密码登录，也可使用微信小程序的一次性连接码。开启保持登录后，本机会加密保存登录凭证，下次打开时自动联网验证。连续 90 天未续期需重新登录。退出或停止联网会清除凭证。不会保存密码。账号资料、私信和临时草稿只在本次会话中保留。手动保存的讨论副本和原始附件在退出账号或发布后仍留在本机，同一账号可以打开或删除。提交回复、转发或发送消息会把所选内容发给服务端。可在小程序里撤销微信连接。'],
  ['focus','识别、相机与麦克风','取景器的照片和录音录像原件保留在本机「复核素材」，可另存或删除，不随观察备份。离线识别在本机完成，不读取 GPS。取景器须单独确认才会向识别服务发送鸟类目标裁剪图，最多每两秒一张，拍照或切到后台即停止。拍摄与现场录音分别按需申请摄像头和麦克风权限；从相册选图或导入已有录音无需权限。听写仅在你主动选择时上传录音进行转写。鸟鸣默认仅本机试听，仅在你连接鸟友号并再次确认后才上传所选 1–60 秒单声道片段（BirdNET）或去元数据照片副本。'],
  ['image','照片与分享','导入的照片会移除原始元数据，副本最长边为 1800 像素。分享时默认不含笔记和地点，可在预览中单独选上。'],
  ['quill','千问与听写','生成时按选择发送文字、缩图或录音。手帐页缩图会包含页面上可见的文字。页面助手只发送选定的参数、允许的文字和参考摘录。建议需自行核实，不会自动发布。主动保留的文字会进入本机存储及本机备份。'],
  ['journal','手帐素材','手帐和观察可共用照片，删除最后一份引用后才移除副本。导入的音视频原文件副本可能含有元数据。整页导出会包含页面上所有可见文字。'],
  ['lock','谁能看到手帐？','同一系统用户下，能打开羽迹的人都能查看手帐。卸载或清除应用数据会丢失本机记录，请提前导出重要内容。'],
  ['share','保存到其他位置的文件','另存的原始 JPEG 可能含有相机元数据。手机相册原图、导出的图片和发给其他应用的副本不会随观察或手帐删除。']
 ];
 return bar('本机数据与联网')+`<div class="panel connection"><div class="eyebrow">公开内容</div>
 <h2>${online?'本次已允许联网':'当前离线'}</h2>
 <p>允许后，羽迹会从 api.auroraliu.cn 读取公开鸟讯、腾讯底图与讨论，访客无需连接账号。停止联网会退出账号并清除本机登录凭证与消息缓存，已发出的请求仍可能完成。</p>
 ${btn('policy','在线隐私政策 · 浏览器打开','secondary top','lock')}
 ${data.autoLayer?btn('forgetLayer','取消地图自动联网','secondary top'):''}
 ${online?btn('offline','停止本次联网','secondary top'):btn('chat','查看联网选项','secondary top')}</div>
 <div class="panel top"><div class="eyebrow">设备权限</div><h3>摄像头与麦克风</h3><p>${esc(permHint)}</p>
 ${btn('perm:both','申请摄像头与麦克风权限','secondary top','focus')}</div>
 ${section('你的记录留在本机')}<div class="box">${privacyCards.map(([k,title,hint])=>`<div class="info">${icon(k,20)}<div><b>${title}</b><p>${hint}</p></div></div>`).join('')}</div>
 <div class="panel top erase">${btn('wipe','清空本机资料和记录','danger')}</div>`;
}
function credits(){
 return bar('资源与许可')+section('摄影作品')+`<div class="box">
 ${photos.map(p=>`<details class="credit"><summary><img src="${p.id}.jpg" alt=""><span>${esc(p.title)}<small>${esc(p.credit)}</small></span>${icon('right',18)}</summary><p>${esc(p.caption)}</p><small>${esc(p.source)}</small><small>${esc(p.license)}</small></details>`).join('')}</div>
 ${section('鸟种名录与离线识别')}<div class="panel sources"><b>AviList Core Team, 2026</b>
 <p>名录节选与名称匹配 · The Global Avian Checklist, v2026. DOI 10.2173/avilist.v2026 · CC BY 4.0。中文名称及区域信息来自团队整理的 eBird/Clements 数据。部分鸟种仅显示英文名。</p>
 <div class="line"></div><b>Tobias et al. · AVONET (2022)</b>
 <p>第 7 版 · 字段节选与中文翻译 · CC BY 4.0<br>https://doi.org/10.6084/m9.figshare.16586228.v7<br>https://creativecommons.org/licenses/by/4.0/</p>
 <p>图鉴配图的作者、原图页面和许可见各鸟种资料的「参考照片」。</p>
 <div class="line"></div><b>Google Coral · MobileNet V2 iNat Birds / SSD MobileNet V1 COCO</b><p>google-coral/test_data · 104342d2<br>Google LiteRT 1.2.0 · Apache 2.0</p>
 <details class="top"><summary>Apache License 2.0</summary><pre id="license"></pre></details><details class="top"><summary>手帐字体与许可</summary><pre id="fonts"></pre></details></div>`;
}
let lastDark;
function render(scroll=0,returning=false){
 if(Walk.preview())return;
 Swans.clear();
 const oldPage=root.dataset.page;
 LogList.unbind();
 if(oldPage!==page)BookMix.reset();
 Creek.leaving();
 if(root.getAnimations)root.getAnimations().forEach(a=>a.cancel());
 if(lastDark!==!!data.dark){lastDark=!!data.dark;if(native.appearance)native.appearance(lastDark);}
 document.body.classList.toggle('dark',!!data.dark);Look.apply();
 nav.hidden=!menu[page]||(page==='journal'&&!!exactSpecies);
 root.dataset.page=page;
 // Keep the tab bar mounted across renders, including camera returns.
 if(!nav.children.length)nav.innerHTML=Object.keys(menu).map(k=>btn(k,menu[k],'',k)).join('');
 for(const item of nav.children){
  const active=item.dataset.act===page;
  item.classList.toggle('active',active);
  if(!active)item.removeAttribute('aria-current');
 }
 const screens={media:LocalMedia.screen,flock:Flock.screen,vault:PrivateBooks.screen,sharedRead:SharedPages.reader,received:Reading.screen,receivedRead:Reading.reader,calendar:Library.calendar,notes:Notebook.screen,storage:Library.storage,help:Library.help,compare:Library.compare,composePost:SocialUI.composer,inbox:SocialUI.inbox,thread:SocialUI.chat,studio:Studio.editor,readBook:Studio.reader,encounter:Encounter.screen,encounterRepair:Encounter.repairScreen,home,focus,seen:Library.birdList,edit:editor,identify,journal:album,guide,bird:species,record:detail,export:share,user:stats,
  plan,chat:publicPage,post:publicPage,map:Atlas.view,privacy,credits,
  stars:Library.birdList};
 root.innerHTML=page==='home'?home(oldPage!=='home'):screens[page]();
 LogList.bind();
 if(page==='guide')GuideLibrary.bind();else GuideLibrary.leave();
 if(page==='home')HomeCover.bind();
 Creek.mount();
 if(page==='user')FieldSession.filter(0);
 Studio.mount();Reading.paint();SharedPages.mount();
 if(page==='plan'){
  Itinerary.init(fromMap||data.plan);
  planBaseline=fromMap&&fromMap.baseline!=null?fromMap.baseline:fromMap?'':JSON.stringify(planForm());
  targets();
 }
 if(page==='bird')FieldPages.mountAlbum(chosen);
 if(page==='bird')document.querySelectorAll('[data-act="star"]').forEach(button=>{
  button.setAttribute('aria-pressed',String(star(chosen)));
  if(star(chosen))button.setAttribute('aria-label','取消收藏');
 });
 Recognition.mount();
 if(page==='record')journal(byId(current));
 if(page==='export')journal(byId(current));
 if(page==='credits')fetch('font-notices.txt').then(r=>r.text()).then(t=>{if($('#fonts'))$('#fonts').textContent=t;});
 if(page==='credits')fetch('apache.txt').then(r=>r.text()).then(t=>{if($('#license'))$('#license').textContent=t;}).catch(()=>toast('许可文本未能加载。'));
 LocalMedia.bind();Flock.bind();Atlas.mount();Notebook.bind();Library.bind();SocialUI.bind();Encounter.bind();PhotoLayout.mount();Typing.schedule();
 window.scrollTo(0,scroll);
 SocialUI.after();Motion.ready(oldPage,returning);
 if(page==='plan'&&fromMap&&fromMap.consult&&planPoint)Advisor.open(planForm());
}
function fresh(){return {name:'',latin:'',date:Creek.today(),place:'',note:'',photo:'',theme:0};}
// A chooser may be cancelled or return after the observation has changed.
// Stage the new image in memory until the original draft can safely be replaced.
const PhotoIntake=(()=>{
 let expected=null,pending=null;
 function launch(action){
  expected=data.draft||null;busy=true;
  if(action.includes('-'))toast('正在本机识别…');
  try{native.photo(action);}
  catch(e){busy=false;reset();toast('无法打开相册或相机，请重试。');}
 }
 function reset(){expected=null;}
 function dismiss(){
  if(!pending)return;
  const {item}=pending;
  pending=null;
  Studio.release(RecordPhoto.sources(item));
 }
 function save(item,previous){
  if(!patch({draft:Object.assign(fresh(),item)}))return false;
  pending=null;
  if(previous){
   Recognition.cancelOnline();SoundEvidence.cancelOnline();
   Studio.release(RecordPhoto.sources(previous));
   closeSheet();
  }
  exactSpecies='';go('identify');return true;
 }
 function confirm(){
  if(!pending)return;
  const {item,previous}=pending;
  if(previous!==data.draft){
   closeSheet();return toast('草稿已有更新，已保留当前更改。');
  }
  save(item,previous);
 }
 function receive(item){
  const previous=expected;
  reset();
  if(previous!==(data.draft||null)||pending){
   Studio.release(RecordPhoto.sources(item).filter(path=>!pending||!RecordPhoto.sources(pending.item).includes(path)));
   return toast('草稿已有更新，已保留当前更改。');
  }
  if(!previous){
   if(!save(item,null))Studio.release(RecordPhoto.sources(item));
   return;
  }
  sheet('使用新照片？','将放弃原观察草稿中的未保存更改。已保存的记录不受影响，取消可保留原草稿。',
   '<img class="intake-preview" src="'+esc(item.photo)+'" alt="新选的照片">'+btn('fs:keepNew','保留原草稿，新照片稍后核对','primary top')+btn('replaceDraft','放弃原草稿，使用新照片','danger top'));
  pending={item,previous};
 }
 function keep(){
  if(!pending||pending.previous!==data.draft)return;
  if(FieldSession.defer(pending.item)){
   pending=null;closeSheet();toast('新照片已放入识别工作台，原草稿保留');
  }
 }
 return {launch,reset,dismiss,receive,confirm,keep};
})();
function start(action){
 if(data.draft&&action==='modify'&&data.draft.id===current)return go('edit');
 const image=['camera','field','tray','finder','system','album','live','mandarin-water','common-kingfisher'].includes(action);
 if(data.draft&&!image)return sheet('还有一份草稿','先继续编辑，或放弃草稿后再开始。已保存的原记录不会受影响。',btn('resume','继续草稿')+btn('discard','放弃草稿','danger'));
 if(action==='audio'||action==='record')return SoundEvidence.begin(action);
 if(action==='camera'){
  return sheet('拍照识别','照片默认在本机识别，副本长边最多 1800 像素。需要保留高清原片时，请先用手机相机拍摄，再从相册导入。',
   '<div class="box cameraMenu">'+row('photo:finder','羽迹相机','点按对焦、变焦和曝光，按设备能力显示','focus')+
   row('photo:system','系统相机','使用手机自带的拍摄界面','camera')+
   row('photo:album','从相册选取','手机相册保留原片，羽迹保存去除元数据的副本','image')+'</div>');
 }
 if(action==='manual'){
  if(patch({draft:fresh()})) go('edit');
 }else if(action==='modify'){
  if(patch({draft:Object.assign({},byId(current))}))go('edit');
 }else{
  PhotoIntake.launch(action);
 }
}
function removeDraft(){
 const d=data.draft;
 Recognition.cancelOnline();SoundEvidence.cancelOnline();
 if(patch({draft:null})){
  Studio.release(RecordPhoto.sources(d));
  exactSpecies='';go('journal',true);
 }
}
function commit(){
 if(page!=='edit'||!saveForm())return;
 const d=Object.assign({},data.draft);
 if('ranks' in d)d.identification=Recognition.evidence(d);
 delete d.centerRanks;delete d.located;delete d.onlinePhoto;
 if(d.sound){d.sound=Object.assign({},d.sound);delete d.sound.online;}
 if(d.date>Creek.today())return toast('观察日期不能晚于今天。');
 if(d.observedTime&&!d.date)return toast('填写时间前，请先选日期。');
 if(d.observedTime&&Date.parse(d.date+'T'+d.observedTime+':00+08:00')>Date.now())return toast('观察时间不能晚于现在。');
 const record=Object.assign({},d,{id:d.id||Date.now().toString(),name:d.name.trim()||'待辨认',note:d.note.trim(),place:d.place.trim()});
 const previous=RecordPhoto.sources(byId(d.id));
 RecordPhoto.commit(record);
 delete record.ranks;delete record.targets;delete record.target;
 if(!patch({records:[record,...records().filter(r=>r.id!==record.id)],draft:null}))return;
 Recognition.cancelOnline();SoundEvidence.cancelOnline();
 Studio.release(previous.concat(RecordPhoto.sources(d)));
 current=record.id;exactSpecies='';filter='';showOnly=false;historyStack=[['user',0]];page='record';render();toast('观察已保存到本机');
}
function findPage(){
 const name=data.draft;
 return name&&name.photo&&!name.name&&'ranks' in name?'identify':'edit';
}
function take(i){
 if(Recognition.confirm(i))return;
 const b=birds[i]||['待辨认',''];
 if(data.draft&&!historyStack.some(t=>t[0]==='edit'||t[0]==='identify')&&page!=='identify'){
  return start('manual');
 }
 if(!patch({draft:Object.assign({},data.draft||fresh(),{name:b[0],latin:b[1],adoptedSound:false})}))return;
 while(historyStack.length&&['bird','guide','identify','edit','compare'].includes(historyStack[historyStack.length-1][0]))historyStack.pop();
 page='edit';render();
}
function send(share){
 const c=$('#journal');
 if(c.dataset.ready!=='yes')return toast('图片还在生成，请稍候。');
 try{native.send(paperJpeg(c,.94).split(',')[1],share);}catch(e){toast('没有生成图片。');}
}
function act(action,fromTab=false){
 if(busy)return;
 $('#toast').textContent='';
 const [key,arg]=action.split(':'),i=Number(arg);
 if(key==='postcard')return Postcard.turn(arg);
 if(key==='logs')return LogList.act(arg);
 if(key==='clue')return Clues.act(arg);
 if(key==='quiz')return Rehearsal.act(arg);
 if(key==='lens')return Loupe.act(arg);
 if(key==='ledger')return Ledger.act(arg);
 if(key==='trail')return Outing.act(arg);
 if(key==='duet')return Duet.act(arg);
 if(key==='sun')return Daylight.act(arg);
 if(key==='year')return Almanac.act(arg);
 if(key==='rail')return Rail.act(arg);
 if(key==='reed')return Reed.act(arg);
 if(key==='creek')return Creek.act(arg);
 if(key==='edition')return Edition.act(arg);
 if(key==='fa')return FieldAI.act(arg);
 if(key==='fs')return FieldSession.act(arg);
 if(key==='replaceDraft')return PhotoIntake.confirm();
 if(key==='tour')return Walk.start(arg);
 if(key==='film')return Film.act(arg);
 if(key==='mix')return BookMix.act(arg);
 if(key==='aud')return SoundEvidence.act(arg);
 if(key==='rec')return Recognition.act(arg);
 if(key==='enc')return Encounter.act(arg);
 if(key==='perm'){
  if(native.requestCapturePermissions)native.requestCapturePermissions(arg||'both');
  else toast('请在安卓设备上授权摄像头与麦克风');
  return;
 }
 if(key==='look')return Look.act(arg);
 if(key==='leaf')return SharedPages.act(arg);
 if(key==='vault')return PrivateBooks.act(arg);
 if(key==='bk')return Reading.act(arg);
 if(key==='netbook')return OnlineBooks.act(arg);
 if(key==='trip')return TripPicker.act(arg);
 if(key==='ai')return AiTools.act(arg);
 if(key==='memo')return Notebook.act(arg);
 if(key==='move')return Migration.act(arg);
 if(key==='backup')return CloudShelf.act(arg);
 if(key==='verify')return BookCheck.act(arg);
 if(key==='shelf')return Shelf.act(arg);
 if(key==='ins')return Insights.act(arg);
 if(key==='ad')return Advisor.act(arg);
 if(key==='bf')return BirdFinder.act(arg);
 if(key==='gl')return GuideLibrary.act(arg);
 if(key==='obs')return CloudRecords.act(arg);
 if(key==='wild')return ExternalFeed.act(arg);
 if(key==='fp')return FieldPages.act(arg);
 if(key==='geo')return Atlas.act(arg);
 if(key==='lib')return Library.act(arg);
 if(key==='addBird')return Library.act('add,'+arg);
 if(key==='th')return Threads.act(arg);
 if(key==='pc')return;
 if(key==='desk')return FieldDesk.act(arg);
 if(key==='sm')return SentMedia.act(arg);
 if(key==='asset')return LocalMedia.act(arg);
 if(key==='fl')return Flock.act(arg);
 if(key==='writeCloud')return Writing.act(arg);
 if(key==='ac')return SocialUI.manage(arg);
 if(key==='policy')return native.publicPolicy?native.publicPolicy():toast('请在浏览器中打开 api.auroraliu.cn:8080/privacy');
 if(key==='so')return SocialUI.act(arg);
 if(key==='orig')return Originals.act(arg);
 if(key==='sd')return Studio.act(arg);
 if(key==='close')return closeSheet(true);
 if(key==='back')return back();
 if(key==='nickSave'&&!patch({nick:$('#nick').value.trim()}))return;
 closeSheet();
 if(menu[key]){
  if(fromTab&&menu[page])tabOffsets.set(page,window.scrollY);
  if(key==='journal'){showOnly=false;filter='';exactSpecies='';}
  if(key==='chat'&&online&&netPage!=='posts'){
   requestID++;pending=failed=false;netPage='posts';
   if(!network.posts)fetchPublic('posts');
  }else if(key==='chat'&&online&&!network.posts&&!pending)fetchPublic('posts');
  return go(key,true,fromTab?tabOffsets.get(key)||0:0);
 }
 switch(key){
 case 'target':return Recognition.target(i);
 case 'photo':return start(arg);
 case 'manual':case 'modify':return start(key);
 case 'resume':return go(findPage());
 case 'guide':
  if(page==='edit'&&!saveForm())return;
  search='';pageOffset=0;GuideLibrary.reset();return go('guide');
 case 'clearSearch':search='';pageOffset=0;render();$('#search').focus();return;
 case 'speciesRecords':exactSpecies=byId(arg).name;filter='';showOnly=false;return go('journal');
 case 'seen':case 'stars':return Library.enterList(key);
 case 'plan':case 'privacy':case 'credits':case 'export':return go(key);
 case 'only':showOnly=!showOnly;return render();
 case 'clearSpecies':case 'reset':{
  const change=!!exactSpecies;
  exactSpecies='';showOnly=false;filter='';if(change)historyStack=[];return render();
 }
 case 'bird':{
  const b=BirdIndex.all()[i];if(!b)return;
  if(page==='home'||page==='guide'&&native.fieldRead&&!historyStack.some(t=>['edit','identify'].includes(t[0])))return FieldPages.bird(BirdIndex.find(b.id)||b);
  chosen=i;BirdIndex.visit(b.id);return go('bird');
 }
 case 'moreBirds':return GuideLibrary.more();
 case 'star':
  if(patch({stars:star(chosen)?data.stars.filter(n=>n!==chosen):[chosen,...data.stars]})){
   const saved=star(chosen);
   document.querySelectorAll('[data-act="star"]').forEach(button=>{
    button.classList.toggle('bookmarked',saved);
    button.setAttribute('aria-pressed',String(saved));
    button.setAttribute('aria-label',saved?'取消收藏':'收藏鸟种');
    const caption=button.querySelector('span');
    if(caption)caption.textContent=saved?'已收藏':'收藏鸟种';
    const mark=button.querySelector('svg');
    mark.setAttribute('fill',saved?'currentColor':'none');
    mark.classList.remove('wiggle');void mark.getBoundingClientRect();mark.classList.add('wiggle');
   });

  }return;
 case 'pick':return take(i);
 case 'unknown':return take(-1);
 case 'theme':if(saveForm()&&draft({theme:i}))render(window.scrollY);return;
 case 'playArchiveClip':{
  const r=page==='record'&&byId(current);
  if(r&&r.clip&&native.play)native.play(r.clip.src,r.clip.type==='video');
  else toast('此设备无法播放原件');
  return;
 }
 case 'addRecordPhoto':case 'resetRecord':case 'frameRecord':return RecordPhoto.act(key);
 case 'commit':return commit();
 case 'discard':return sheet('放弃这次更改？','本次未保存的文字和新导入的照片会被移除。',btn('drop','放弃更改','danger'));
 case 'drop':return removeDraft();
 case 'open':current=arg;return go('record');
 case 'fav':if(LogList.favorite(byId(current)))render(window.scrollY);return;
 case 'delete':return sheet('删除这条观察？','删除后无法恢复。已用于手帐本的照片会保留。',btn('erase','确认删除','danger'));
 case 'erase':{
  const r=byId(current),linked=data.draft&&data.draft.id===current?data.draft:null;
  if(patch({records:records().filter(v=>v.id!==current),draft:data.draft&&data.draft.id===current?null:data.draft})){
   Studio.release(RecordPhoto.sources(r).concat(RecordPhoto.sources(linked)));exactSpecies='';go('journal',true);
  }return;
 }
 case 'send':case 'saveImage':return send(key==='send');
 case 'leavePlan':return back(true);
 case 'goalBird':return toggleGoal(document.querySelectorAll('#tripGoals .trip-birds button')[i].textContent.trim());
 case 'savePlan':{
  const where=$('#where').value.trim(),date=$('#when').value;
  if(!where||!date){$(!where?'#where':'#when').focus();return toast('请先填写目的地和出发日期。');}
  const plan=Object.assign(planForm(),{where});
  const trips=[plan,...pastTrips().filter(p=>p.where!==where||p.date!==date)].slice(0,20);
  if(patch({plan,trips})){
   back(true);toast('清单已保存');
  }return;
 }
 case 'nickname':
  sheet('怎么称呼你？','只在本机显示。',`<input id="nick" maxlength="18" value="${esc(data.nick)}">`+btn('nickSave','保存','primary top'));return;
 case 'nickSave':return render();
 case 'switch':return HomeCover.picker();
 case 'another':return HomeCover.advance();
 case 'cycle':return HomeCover.change(arg);
 case 'cover':return HomeCover.change('fixed',i);
 case 'quiet':if(patch({quiet:!data.quiet}))render(window.scrollY);return;
 case 'dark':if(patch({dark:!data.dark,followSystem:false}))render(window.scrollY);return;
 case 'wipe':return sheet('清空羽迹？','本机记录、手帐本、导入的素材、草稿、收藏与偏好都会删除。此操作无法撤销。',btn('doWipe','永久删除','danger'));
 case 'doWipe':{
  const before=data,all=Studio.files();
  if(!write(blank()))return;
  HomeCover.reset();
  SoundEvidence.release(before,data);
  Encounter.clearAll();
  if(native.book)native.book('clear','');
  Studio.release(all);
  native.clearExports();stopNetwork();exactSpecies='';filter='';showOnly=false;go('home',true);toast('已清空本机记录');return;
 }
 case 'forgetLayer':if(patch({autoLayer:''}))render();return;
 case 'offline':stopNetwork();return render();
 case 'map':return Atlas.enter();
 case 'connect':online=true;native.permission(true);fetchPublic(page==='map'?'map':'posts');return render();
 case 'reload':if(Swans.begin())return;fetchPublic(page==='map'?'map':page==='chat'?'posts':netPage,failed?lastOffset:0);return render();
 case 'morePosts':case 'prevPosts':fetchPublic('posts',Math.max(0,network.posts.offset+(key==='morePosts'?20:-20)));return render();
 case 'feed':feedMode=arg==='photos'?'photos':'list';return render();
 case 'attachment':{
  const [index,pic]=arg.split(',').map(Number);
  return SocialUI.open(index,false,pic);
 }
 case 'post':return SocialUI.open(i);
 }
}
function stopNetwork(){
 tabOffsets.clear();
 FieldPages.forgetGuides();
 Recognition.cancelOnline();SoundEvidence.cancelOnline();
 Atlas.reset();SocialUI.reset();historyStack=historyStack.filter(([p])=>!['thread','inbox','composePost','post','flock'].includes(p));
 requestID++;pending=failed=online=false;native.permission(false);network={};feedMode='list';
}
function blank(){return {records:[],draft:null,stars:[],nick:'',cover:0,coverMode:'return',dark:false};}
window.receive=(type,value)=>{
 // Refresh just the count when a review opens on top of an existing draft.
 // Rebuilding the whole page here would close the draft confirmation.
 if(page==='focus'&&native.cameraItems&&['cameraSound','photo','error','cancel','cameraRoute'].includes(type)){
  const count=root.querySelector('[data-act="photo:tray"] small');
  if(count)count.textContent='本机原件 · '+native.cameraItems()+' 份';
 }
 if(type==='cameraSound'){
  PhotoIntake.reset();
  return SoundEvidence.begin('cameraSound');
 }
 if(type==='cameraRoute'){
  busy=false;PhotoIntake.reset();
  if(['home','journal','chat','user'].includes(value))return act(value,true);
  if(value==='tools'){if(page!=='focus')go('focus',true);return;}
  if(['audio','record','album','video','manual'].includes(value))return start(value);
  if(['enc:open','fs:tray','trail:open','rec:range','guide','stars'].includes(value))return act(value);
  return;
 }
 if(type==="photoClock")return Creek.clock(value);
 if(type==="systemTheme")return Reed.refreshTheme();
 if(type==='guideAudio')return Creek.sound(value);
 if(type==='reviewBatch')return FieldSession.receive(value);
 if(type==='settingsMissing')return toast('无法打开系统设置，请在应用管理中查看羽迹。');
 if(type==='archiveProgress')return CloudShelf.progress(value);
 if(type.startsWith('film'))return Film.result(type,value);
 if(type==='mixEnded'||type==='mixError')return BookMix.finish(value,type==='mixError');
 if(type==='speech')return Writing.speech(value);
 if(type.startsWith('mapReq'))return Atlas.mapResult(type,value);
 if(type==='perms'){if(page==='privacy')render();toast('权限状态已更新');return;}
 if(Encounter.handleNative(type,value))return;
 if(type.startsWith('onlineRec')){
  if(!Recognition.onlineResult(type,value))SoundEvidence.onlineResult(type,value);
  return;
 }
 if(SoundEvidence.result(type,value))return;
 if(type==='region')return Recognition.region(value);
 if(type.startsWith('book'))return Reading.result(type,value);
 if(['error','cancel','saved'].includes(type))Reading.done();
 if(type==='shelfPlan')return Volumes.result(value);
 if(type==='shelfScan'||type==='shelfDone'||type==='archiveReady')return Shelf.result(type,value);
 if(type==='fix')return Atlas.fix(value);
 if(type.startsWith('area'))return Atlas.scopedResult(type.slice(4),value);
 if(type==='reminders')return AccountDesk.reminderResult(value);
 if(type==='material')return SentMedia.result(value);
 if(type==='attachment')return SocialUI.attached(value);
 if(type==='chatPush')return SocialUI.live(value);
 if(type.startsWith('account'))return SocialUI.receive(type,value);
 if(type==='copied')return toast('已复制');
 if(type.startsWith('net')){
  if(!online||type!=='net'+requestID)return;
  if(value==='expired')return SocialUI.expire();
  if(page==='post'&&$('[data-act="th:more"][disabled]')&&!pending)return Threads.merge(value);
  pending=false;failed=!value;
  if(value){
   try{
    const d=JSON.parse(value),list=netPage==='posts'||netPage==='map';
    if(!d||typeof d!=='object'||(list&&!Array.isArray(d.items))||(!list&&d.id!==netPage))throw Error();
    if(list)d.items=d.items.filter(item=>item&&typeof item==='object');
    if(netPage==='posts')d.offset=lastOffset;
    if(!list)Threads.prepare(d);
    if(netPage!=='map')Portraits.ingest(d);
    network[netPage]=d;
   }catch(e){failed=true;}
  }
  if(netPage==='posts'&&Swans.finish('latest',failed,requestID))return;
  if(page==='map'&&netPage==='map')return Atlas.update();
  if(page===({posts:'chat',map:'map'}[netPage]||'post')&&(page!=='chat'||SocialUI.view()==='latest'))render();
  return;
 }
 busy=false;$('#toast').textContent='';
 if(Notebook.picked(type,value)||Look.picked(type,value)||RecordPhoto.picked(type,value))return;
 if(type==='insert')return Studio.imported(JSON.parse(value));
 if(type==='importing'){busy=true;return toast('正在导入素材…');}
 if(type==='busy'){busy=true;return toast('正在本机识别…');}
 if(['denied','error','cancel'].includes(type))PhotoIntake.reset();
 // The tray counter above is the only part that changed on camera cancellation.
 if(type==='denied')return sheet('还可以从相册识别','没有获得相机权限。你也可以先用手机自带相机拍照，再来这里选图。',
  btn('photo:album','从相册选择','primary','image')+btn('manual','手动记录','secondary top','edit'));
 if(type==='micDenied')return sheet('还可以导入已有录音','没有获得麦克风权限。你可以从本机文件中选择已有录音，或前往系统设置开启麦克风权限。',
  btn('photo:audio','导入录音文件','primary','mic'));
 if(type==='error')return toast(value);
 if(type==='saved')return toast('文件已保存');
 if(type==='photo')return PhotoIntake.receive(JSON.parse(value));
};
let lastOffset=0;
document.addEventListener('click',e=>{
 if(e.target.classList.contains('shade'))return Reading.cancel()||closeSheet(true);
 const b=e.target.closest('[data-act]');
 if(!b||overlay.firstChild&&!overlay.contains(b))return;
 if(b.failedFrame)return PhotoCards.retry(b);
 if(b.dataset.act.startsWith('pc:')){if(b.dataset.act!=='pc:scale')PhotoCards.turn(b);return;}
 if(b.parentElement===nav&&b.dataset.act===page)return;
 act(b.dataset.act,b.parentElement===nav);
});
document.addEventListener('input',e=>{
 if(e.target.id==='when')Itinerary.refresh();
 if(e.target.id==='goal'&&!e.isComposing)targets();
 if(e.target.id==='day'&&!e.target.value&&$('#sighting-time'))$('#sighting-time').value='';
 if(e.target.id==='where'){planPoint=null;planLocation();if(!e.isComposing)targets();}
 if(e.isComposing&&['search','filter'].includes(e.target.id))return;
 if(e.target.id==='search'){
  search=e.target.value;pageOffset=0;$('#results').innerHTML=results();window.scrollTo(0,Math.min(window.scrollY,$('.gl-cover').offsetHeight));
 }else if(e.target.id==='filter'){
  filter=e.target.value;LogList.unbind();
  const list=matchingRecords();
  $('#items').innerHTML=recordList(list);LogList.bind();$('#count').textContent='共 '+list.length+' 条';
 }else if(page==='edit')scheduleSave();
});
document.addEventListener('change',e=>{
 if(e.target.classList.contains('task'))$('#progress').innerHTML=planProgress(planForm().done);
 if(page==='export'){delete $('#journal').dataset.ready;journal(byId(current));}
});
async function init(){
 let stage='store';
 try{
  const saved=JSON.parse(native.load());
  if(!saved||typeof saved!=='object'||Array.isArray(saved)||
     (Object.keys(saved).length&&!Array.isArray(saved.records)))throw Error();
  data=Object.assign(blank(),saved);
  if(!Array.isArray(data.stars)||('books' in saved&&!Array.isArray(saved.books)))throw Error();
  // Existing installs had no switch to distinguish a chosen cover from a default.
  if(saved.cover!=null&&!saved.coverMode)data.coverMode='fixed';
  Reed.theme();
  document.body.classList.toggle('dark',!!data.dark);
  stage='guide';
  $('#opening').textContent='正在打开本机图鉴…';
  [birds,photos]=await Promise.all(['birds','photos'].map(name=>fetch(name+'.json').then(r=>r.json())));
  if(!Array.isArray(birds)||!birds.length||!photos)throw Error();
  for(const b of birds)if(b[4]&&b[4].image)fieldPhotos.set(b[1],b[4].image.src);
  stage='home';
  HomeCover.start();render();openedStore=true;native.start();SocialUI.restore();
 }catch(e){
  // A malformed or unreadable store must never be replaced with a blank one.
  openedStore=false;nav.hidden=true;nav.innerHTML='';
  const label={store:'本机记录未能打开',guide:'本机图鉴未能打开',home:'首页未能打开'}[stage];
  root.innerHTML='<section class="launch" role="alert">'+empty('lock',label,
   '请重试。如果多次失败，请保留应用和本机数据，记录此页面。不要卸载或清除数据。',
   '<button class="primary" id="open-again">重新打开羽迹</button>')+'</section>';
  $('#open-again').onclick=e=>{e.currentTarget.disabled=true;location.reload();};
 }
}
init();
document.addEventListener('compositionend',e=>{
 if(page==='plan'&&['where','goal'].includes(e.target.id))targets();
 if(['search','filter'].includes(e.target.id))e.target.dispatchEvent(new Event('input',{bubbles:true}));
});
