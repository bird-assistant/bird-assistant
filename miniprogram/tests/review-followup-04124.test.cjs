const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,build,fresh,host,tap}=require('./helpers/received-books.cjs');
function phone(){
 environment();wx.nextTick=f=>f();wx.setNavigationBarTitle=()=>{};wx.showToast=()=>{};
 wx.getWindowInfo=()=>({windowWidth:365,windowHeight:814,screenHeight:814,screenTop:0,statusBarHeight:24,safeArea:{bottom:796}});
 wx.getMenuButtonBoundingClientRect=()=>({top:30,bottom:62});
}
const point={latitude:40,longitude:116},area={version:1,available:true,label:' 北京市 · 海淀区 ',district:'海淀区',scope:'selected-centre',precision:'district',source:{provider:'地名服务',retrievedAt:'2026-12-16T00:00:00Z'}};
test('an older 404 cannot park the entire district route after another position succeeds',async t=>{
 phone();const api=build('services/community'),service=fresh('travel/services/place-label');let reject,calls=0;
 t.mock.method(api,'api',()=>++calls===1?new Promise((_,r)=>reject=r):Promise.resolve(area));
 const first=service.queryPlaceLabel(point);
 const ok=await service.queryPlaceLabel({...point,latitude:40.1});assert.equal(ok.value.label,'北京市 · 海淀区');
 reject({statusCode:404});assert.equal((await first).state,'unsupported');
 assert.equal((await service.queryPlaceLabel({...point,latitude:40.2})).state,'available');assert.equal(calls,3);
});
test('district misses, cached misses, provider setup and malformed results stay separate',async t=>{
 phone();const api=build('services/community'),service=fresh('travel/services/place-label');
 const replies=[{version:1,available:false},{version:1,available:false,code:'PLACE_NOT_CONFIGURED'},{...area,label:' '},area];
 t.mock.method(api,'api',async()=>replies.shift());
 const miss=await service.queryPlaceLabel(point),cached=await service.queryPlaceLabel(point);
 assert.equal(miss.state,'unavailable');assert.equal(cached.cached,true);assert.notEqual(service.areaFeedback(miss),service.areaFeedback(cached));
 assert.equal((await service.queryPlaceLabel(point,true)).state,'unconfigured');
 await assert.rejects(service.queryPlaceLabel(point,true),{code:'PLACE_INVALID'});
 assert.equal((await service.queryPlaceLabel(point)).value.district,area.district);
 assert.throws(()=>service.checkedPlaceLabel({...area,source:{...area.source,provider:' '}}));
});
test('Finder refresh cannot retain a stale place label or mislabel a context failure as a district error',async t=>{
 phone();const api=build('services/community'),p=host('travel/components/bird-finder',true),controller=build('travel/services/finder-controller');
 Object.assign(p.data,{_active:true,origin:point,areaLabel:'旧区',birds:[{id:'a',name:'示例'}],time:'07:00'});
 t.mock.method(api,'api',async url=>{throw {statusCode:url.includes('place-label')?429:403};});
 await p.refreshArea(tap('retry','1'));await controller.loadFinderContext(p);
 assert.equal(p.data.areaLabel,'');assert.match(p.data.areaNotice,/频繁/);assert.match(p.data.contextNotice,/账号/);
 assert.deepEqual(p.data.origin,point);assert.equal(p.data.areaBusy,false);assert.equal(p.data.contextBusy,false);
});
test('protected Finder results cannot expose monthly counts or an unscoped location list',()=>{
 phone();const f=build('travel/services/finder-evidence-view');
 const raw={version:1,species:[{id:'a',protected:true,history:{months:Array(12).fill(1),records:12}}],places:[{point,name:'不应显示',source:'https://example.org'}]};
 const view=f.finderKnowledge(raw,[{id:'a',name:'示例'}]);assert.deepEqual(view.species[0].months,[]);assert.deepEqual(view.places,[]);
});
test('the help CTA on both paths opens an editable anonymous discussion with map off, ordinary drafts stay ordinary',t=>{
 phone();const api=build('services/community'),p=host('pages/identify');let id='';
 const draft={reference:'a',species:null,speciesName:'待鉴定',note:'可编辑',path:'/user/photo.jpg',point};
 t.mock.method(api,'hub',(screen,value)=>{assert.equal(screen,'publish');id=value;});
 p.draftObservation=()=>draft;p.shareObservation();assert.equal(id,'identify-help');
 const open=key=>{const h=host('field/hub');h.load=()=>{};h.onLoad({screen:'publish',id:key});return h;};
 const h=open(id);assert.equal(h.data.identificationHelp,true);assert.equal(h.data.map,false);assert.equal(h.data.post,true);
 assert.equal(h.data.anonymous,true);assert.equal(h.data.body,draft.note);assert.ok(!h.data.preview);assert.equal(h.data.shareProfile,false);
 h.flag(tap('field','identificationHelp'));assert.equal(h.data.identificationHelp,false);
 assert.equal(open('').data.identificationHelp,false);
 p.data.savedDraft=draft;p.shareSaved();assert.equal(id,'identify-help');
 p.data.savedDraft={...draft,species:'bird'};p.shareSaved();assert.equal(id,'');assert.equal(open('identify-help').data.identificationHelp,false);
});
test('same-name areas keep independent IDs through pagination and sorting without inventing locations',async t=>{
 phone();const api=build('services/community'),h=host('field/hub');h.data.id='bird';h.data.placePoint=point;
 const rows=['a','b','c'].map((id,i)=>({id,placeName:i===2?'海淀区':'北京',km:i+1,latest:'2026-12-1'+i,records:3}));
 t.mock.method(api,'api',async(_path,_method,q)=>({items:q.offset?rows.slice(1):rows.slice(0,1),placeCount:3,recordCount:9,sort:q.sort}));
 await h.loadPlaces(false,'distance');assert.equal(h.data.places[0].areaGroup,'');await h.loadPlaces(true);
 assert.deepEqual(h.data.places.map(x=>x.id),['a','b','c']);assert.equal(h.data.places[0].areaGroup,'同名公开区域 1 / 2');
 assert.equal(h.data.places[1].placeName,'北京');assert.equal(h.data.places[2].areaGroup,'');
});
test('forum empty state is earned only by the current successfully finished fetch',async t=>{
 phone();const api=build('services/community'),p=host('pages/community'),jobs=[];p.data.feedTab='mine';
 t.mock.method(api,'api',()=>new Promise((resolve,reject)=>jobs.push({resolve,reject})));
 assert.equal(p.data.feedReady,false);const a=p.loadFeed(false,true),b=p.loadFeed(false,true);
 jobs[0].resolve({items:[]});await a;assert.equal(p.data.feedReady,false);assert.equal(p.data.feedLoading,true);
 jobs[1].reject(Error('offline'));await b;assert.equal(p.data.feedReady,false);assert.ok(p.data.error);
 const c=p.loadFeed(false,true);jobs[2].resolve({items:[]});await c;
 assert.equal(p.data.feedReady,true);assert.equal(p.data.feedLoading,false);assert.equal(p.data.error,'');
});
test('compose action and native text field share the remaining keyboard space without a stale title blur',()=>{
 phone();const p=host('pages/community');p.data.view='compose';p.resizeFeed();
 const focus=key=>({...tap('key',key),detail:{height:320}});
 p.composeFocus(focus('title'));p.composeFocus(focus('body'));p.composeBlur(focus('title'));
 p.composeKeyboardChanged({...tap('key','title'),detail:{height:0}});
 assert.equal(p.data.composeKeyboard,320);assert.equal(p.data.composeScrollTarget,'compose-input-body');
 assert.equal(p.data.feedHeight+p.data.composeBarHeight+p.data.forumHeaderHeight,814-320);
 assert.ok(p.data.composeFieldHeight<=p.data.feedHeight);p.composeBlur(focus('body'));assert.equal(p.data.composeKeyboard,0);
 const reply=host('field/hub');wx.pageScrollTo=()=>{};reply.replyInputFocus({detail:{height:320}});reply.blurReply();assert.equal(reply.data.replyKeyboard,0);
});
test('Trip durations belong to generation and only known fallback reasons appear on the card',()=>{
 phone();const {presentTrip}=build('travel/services/trip-plan');
 const answer=(trace,engine='public-records')=>presentTrip({answer:'参考',engine,trace});
 assert.equal(answer({}).stageLabel,'');assert.equal(answer({recordsReason:'PRIVATE'}).reasonLabel,'');
 const timed=answer({fallbackReason:'TRIP_TIMEOUT',collectionMs:800,planningMs:44200});
 assert.match(timed.reasonLabel,/规划超时/);assert.match(timed.stageLabel,/0.8 秒.*44.2 秒/);
 assert.match(answer({recordsReason:'NO_TARGET_SITES'}).reasonLabel,/没有目标/);
 assert.match(answer({recordsReason:'TARGET_MISMATCH'}).reasonLabel,/偏离/);
 assert.equal(answer({collectionMs:-1,planningMs:10}).stageLabel,'');
 assert.match(answer({lookupTimedOut:true},'dashscope').reasonLabel,/补充查询超时/);
});
test('expanded notes reclaim the tall screen while retaining the preferred size after keyboard dismissal',()=>{
 phone();const f=fresh('services/floating-note'),view={width:412,height:931,top:86,bottom:88};
 f.setFloatingNoteEnabled(true);f.expandFloatingNote(true);const b=f.noteBounds(view,true,{width:400,height:1200});
 assert.equal(b.minY,90);assert.equal(b.height,749);assert.equal(b.maxY+b.height,839);
 f.resizeFloatingNote(view,{x:12,y:b.minY,width:b.width,height:b.height});
 assert.equal(f.noteBounds({...view,keyboard:320},true).height,517);assert.equal(f.noteBounds(view,true).height,b.height);
 const at=f.noteBounds(view,true);assert.equal(f.dockNote(view,{}, {x:-at.width/4+.1},0,true),'');assert.equal(f.dockNote(view,{}, {x:-at.width/4},0,true),'left');
});
test('a fresh analysis frame clears only expiry text, preserving unrelated observation failures',()=>{
 phone();const p=host('pages/identify');p._recovery={list:()=>[{id:'new'}]};p.retainFrame=()=>{};
 p.data.error='所选分析帧已过期，请重新选择。';p.keepRecovery();assert.equal(p.data.error,'');
 p.data.error='原图不可读';p.keepRecovery();assert.equal(p.data.error,'原图不可读');
});
test('group settings uses one bounded scroll height for all tabs, including small displays',()=>{
 phone();const {groupSheetHeight}=build('services/adaptive-sheets');
 for(const height of [300,420,640,814,931]){
  const body=groupSheetHeight(122,height,32);assert.ok(body>=40&&body<=440);
  assert.ok(body+122+32+12<=height);
 }
});
test('opening and collapsing a note publish a single visible transition with both fields intact',()=>{
 phone();const f=build('services/floating-note');f.setFloatingNoteEnabled(true);f.expandFloatingNote(true);
 f.editFloatingTitle('树梢');f.editFloatingNote('轻声');f.flushFloatingNote();
 const p=host('components/field-overlay',true);p.data.visible=true;p.setData(p.geometry());const snapshots=[];
 const unsub=f.subscribeFloatingNote(()=>p.sync()),set=p.setData;p.setData=(data,done)=>{set.call(p,data,done);snapshots.push([p.data.note.expanded,!!p.data.foldStyle,p.data.note.title,p.data.note.body]);};
 try{p.collapse();p.expand();assert.deepEqual(snapshots,[[false,true,'树梢','轻声'],[true,false,'树梢','轻声']]);}
 finally{unsub();p.stopDrag();}
});
test('blank, failed and late previous-account avatars use initials only for the affected image',()=>{
 phone();const {profileAvatar}=build('services/profile-initials');
 for(const missing of [undefined,null,'   ','letter','/assets/avatars/letter.png']){
  assert.deepEqual(profileAvatar(missing,'羽迹'),{letters:true,path:'',initials:'羽迹'});
 }
 const p=host('components/profile-avatar',true);
 Object.assign(p.data,profileAvatar('finch','Bird'));p.imageFailed(tap('path','/assets/avatars/owl.png'));assert.equal(p.data.letters,false);
 p.imageFailed(tap('path',p.data.path));assert.equal(p.data.letters,true);assert.equal(p.data.initials,'B');
});
test('follow-system and explicit light share the same paint without replaying every isolated component',()=>{
 phone();let listener;wx.onThemeChange=fn=>{listener=fn;};
 const theme=fresh('services/theme'),page=[],components=[],host=rows=>({setData:patch=>rows.push(patch)});
 theme.bindTheme(host(page),true);for(let i=0;i<60;i++)theme.bindTheme(host(components));
 const initial=components.length;theme.setThemeChoice('light');theme.setThemeChoice('light');
 assert.deepEqual(page.slice(-1),[{themeChoice:'light'}]);assert.equal(components.length,initial);
 theme.setThemeChoice('system');assert.deepEqual(page.slice(-1),[{themeChoice:'system'}]);
 listener({theme:'dark'});listener({theme:'dark'});assert.equal(components.length,initial+60);
 assert.equal(page.at(-1).uiTheme,'dark');assert.equal(page.at(-1).themeChoice,'system');
});
test('tight note editing preserves title and body focus when an earlier blur arrives after the next focus',()=>{
 phone();const p=host('components/field-overlay',true);
 p.noteFocus(tap('target','memo-title-field'));p.noteFocus(tap('target','memo-body-field'));p.noteBlur(tap('target','memo-title-field'));
 assert.equal(p.data.memoTarget,'memo-body-field');p.noteBlur(tap('target','memo-body-field'));assert.equal(p.data.memoTarget,'');
});
test('five targets survive panning, retained folds, a full list and closing the species picker',()=>{
 phone();
 const f=host('travel/components/bird-finder',true),requests=[],notices=[];
 const birds=['黑尾蜡嘴雀','红翅旋壁雀','白眉姬鹟','黑脸琵鹭','斑头秋沙鸭'].map((name,i)=>({id:'b'+i,name}));
 Object.assign(f.data,{_active:true,origin:{...point},birds,birdIds:birds.map(b=>b.id),only:'b4',topFolded:false,resultsFolded:false});
 f.triggerEvent=event=>requests.push(event);wx.showToast=({title})=>notices.push(title);
 f.foldResults();f.foldFinder();f.explore(true);f.searchHere();
 assert.equal(f.data.exploring,true);assert.deepEqual(requests,[]);
 f.explore(false);assert.equal(f.data.exploring,false);
 assert.equal(f.data.resultsFolded,true);assert.equal(f.data.topFolded,true);
 assert.deepEqual(requests,[]);assert.deepEqual(f.data.origin,point);
 f.foldFinder();f.toggleSearch();assert.equal(f.data.searchOpen,true);
 f.addBird({detail:{id:'b5',name:'白鹭'}});assert.deepEqual(notices,['最多同时找5种鸟']);
 assert.equal(f.data.searchOpen,true);f.toggleSearch();assert.equal(f.data.searchOpen,false);
 assert.equal(f.data.resultsFolded,true);assert.equal(f.data.only,'b4');
 assert.deepEqual(f.data.birdIds,['b0','b1','b2','b3','b4']);assert.equal(f.data.birds.length,5);
 assert.deepEqual(f.data.origin,point);assert.deepEqual(requests,[]);
 f.searchHere();assert.deepEqual(requests,['originrequest']);
});
test('density keeps a real point per occupied cell, a single focused label and both species through selection',()=>{
 phone();wx.canIUse=()=>true;
 const f=host('travel/components/bird-finder',true);let layer;
 f.triggerEvent=(event,value)=>{if(event==='change')layer=value};
 const place=(id,latitude,records)=>({id,km:latitude===40.2?28:latitude===39.901?27:27.1,placeName:id,records,displayLocation:{latitude,longitude:116.301}});
 const rows=[{id:'a',name:'白鹭',places:[place('甲',39.901,7),place('乙',39.902,2),place('丙',40.2,11)]},
  {id:'b',name:'苍鹭',places:[place('乙',39.902,4)]}];
 Object.assign(f.data,{mode:'density',origin:{...point},radius:30,rows});f.project();
 assert.equal(layer.polygons.length,2);assert.equal(layer.markers.length,2);
 assert.deepEqual(layer.markers.map(m=>m.id),[5000,5002]);assert.deepEqual(layer.counts,[]);
 assert.ok(layer.markers.every(m=>m.callout.display==='BYCLICK'&&m.width===20));
 assert.equal(layer.markers[0].callout.content,'本格 13 条 · 2 个区域');
 f.selectMarker(5000);assert.equal(f.data.densityDetail,'本格 13 条 · 2 个区域 · 白鹭、苍鹭');
 f.selectArea(tap('id',f.data.areas[1].id));assert.equal(layer.markers[0].id,5001);
 assert.equal(layer.markers[0].latitude,39.902);
 assert.equal(layer.markers.filter(m=>m.callout.display==='ALWAYS').length,1);
 assert.equal(f.data.areas.length,3);assert.deepEqual(f.data.origin,point);
 f.data.only='b';f.project();assert.equal(f.data.densityDetail,'本格 4 条 · 1 个区域 · 苍鹭');
 wx.canIUse=()=>false;f.project();assert.equal(f.data.densityDetail,'');assert.deepEqual(layer.counts,[4]);
 assert.equal(layer.polygons.length,0);
});
test('candidate fill is unavailable until an in-range cell exists, and hiding preserves markers and selection',()=>{
 phone();wx.canIUse=()=>true;
 const f=host('travel/components/bird-finder',true);let layer;
 f.triggerEvent=(event,value)=>{if(event==='change')layer=value};
 Object.assign(f.data,{mode:'ai',origin:point,radius:30,compareOpen:false,adviceNotice:'服务检查失败',candidateAreasVisible:true});
 f.project();f.toggleCandidateAreas();assert.equal(f.data.candidateCells,0);assert.equal(f.data.candidateAreasVisible,true);
 f.data.advice=[{id:'a',name:'远方',mapped:true,latitude:42,longitude:116}];f.project();
 assert.equal(f.data.candidateCells,0);assert.equal(layer.markers.length,0);
 f.data.advice.push({id:'b',name:'湖畔',mapped:true,latitude:40.01,longitude:116},{id:'c',name:'林缘',mapped:true,latitude:40.011,longitude:116});
 f.data.selected='b';f.project();
 assert.equal(f.data.candidateCells,1);assert.equal(layer.polygons.length,1);
 assert.deepEqual(layer.markers.map(m=>[m.id,m.callout.display]),[[10001,'ALWAYS'],[10002,'BYCLICK']]);
 f.toggleCandidateAreas();assert.equal(layer.polygons.length,0);assert.equal(layer.markers.length,2);
 assert.equal(f.data.selected,'b');assert.equal(f.data.candidateCells,1);
 f.toggleCandidateAreas();assert.equal(layer.polygons.length,1);
 f.data.compareOpen=true;f.project();f.toggleCandidateAreas();assert.equal(f.data.candidateAreasVisible,true);
});
