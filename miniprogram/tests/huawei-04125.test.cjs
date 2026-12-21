const test=require('node:test'),assert=require('node:assert/strict');
const {host,build,environment}=require('./helpers/received-books.cjs');
function setup(){environment();wx.nextTick=fn=>fn();}
const tap=(dataset,value)=>({currentTarget:{dataset},detail:{value}});
const pair=(width,height)=>[0,1].map(i=>({src:'/assets/samples/field-'+i+'.png',id:'p'+i,sample:true,selected:true,width,height,label:'照片 '+i}));
test('A • starting a portrait pair uses a common baseline and keeps both sources uncropped',()=>{
  setup();const {makeJournal}=build('services/journal-model');
  const d=makeJournal(pair(1080,1440),'芦苇旁'),[a,b]=d.elements.filter(e=>e.type==='photo');
  assert.equal(a.y,b.y);assert.ok(a.w>=350&&b.w>=350&&a.x+a.w<b.x);
  assert.ok(b.x+b.w<d.width);
  for(const p of [a,b])assert.ok(Math.abs(p.w/p.h-.75)<.001);
});
test('A • wide photographs stack on tall paper and retain independent captions',()=>{
  setup();const d=build('services/journal-model').makeJournal(pair(1920,1080),'水岸');
  const [a,b]=d.elements.filter(e=>e.type==='photo');assert.ok(a.w>=550&&b.w>=550&&a.y+a.h<b.y);
  assert.ok(d.elements.find(e=>e.photoId===a.id).y<b.y);
  assert.ok(d.elements.find(e=>e.photoId===b.id).y<d.height);
});
test('A • a style or ratio change resolves the matching thumbnail, with no preset on plain paper',()=>{
  setup();const e=host('journal/editor');
  assert.match(e.starterPaper().thumb,/coastal-tide-portrait/);
  e.setData({ratio:'4:3',style:'magazine'});assert.equal(e.starterPaper(),undefined);e._catalog=pair(1080,1440);assert.equal(e.starterDocument().paper,'fiber');
  e.data.style='minimal';assert.equal(e.starterPaper(),undefined);
});
test('B1 & C • live tracking hides predicted ghosts, uses visual order and retains source identity',()=>{
  setup();const {visibleTargets,trackOverlays}=build('services/vision-live');
  const bird=(id,x,appearance='confirmed')=>({id,box:{x1:x,x2:x+12,y1:20,y2:35},label:'树麻雀',appearance});
  const f={capturedAt:new Date(100).toISOString(),tracks:[bird(4,55),bird(2,10,'lost'),bird(99,16)]};
  const original=structuredClone(f);
  assert.deepEqual(visibleTargets(f,400).map(t=>[t.id,t.displayNumber]),[[99,1],[4,2]]);
  assert.deepEqual(visibleTargets(f,1700),[]);assert.deepEqual(f,original);
  const one=visibleTargets({...f,tracks:f.tracks.slice(0,2)},1699);
  assert.equal(trackOverlays(one,100,100,360,360)[0].labelText,'树麻雀');
});
test('B3 • a native millisecond seek targets only the active recording and remains gated by readiness',()=>{
  setup();const p=host('pages/identify'),seconds=[];p._visible=true;p._player={seek:n=>seconds.push(n)};
  p.setData({mediaKind:'audio',currentId:'a',reviewAudioDuration:10,reviewAudioSeekable:true});
  p.seekAudio(tap({id:'gone',unit:'ms'},6200));p.seekAudio(tap({id:'a',unit:'ms'},5750));
  p._visible=false;p.seekAudio(tap({id:'a',unit:'ms'},8000));assert.deepEqual(seconds,[5.75]);
});
test('C • reselecting AI keeps the active source, location and selected evidence',()=>{
  setup();const f=host('travel/components/bird-finder',true);
  f.setData({mode:'ai',compareOpen:false,selected:'one',origin:{latitude:40,longitude:116},readingExpanded:true});
  f.changeMode(tap({mode:'ai'}));assert.equal(f.data.compareOpen,false);assert.equal(f.data.selected,'one');
  assert.equal(f.data.origin.latitude,40);assert.equal(f.data.readingExpanded,true);
  f.foldResults();assert.equal(f.data.readingExpanded,false);assert.equal(f.data.resultsFolded,true);
});
test('C • map counts remain visible when the frame image is invalid',()=>{
  setup();const {drawClusterIcon}=build('travel/services/map-icons');
  for(const count of [1,27,362,12637]){
    const calls=[];const g={beginPath(){},clearRect(){},fill(){},stroke(){},arc(){},moveTo(){},lineTo(){},drawImage(){calls.push('bird')},measureText:t=>({width:t.length*12}),fillText:(n,x,y)=>{calls.push(n);assert.ok(x>=0&&x<96&&y>0&&y<96)}};
    drawClusterIcon({getContext:()=>g},count,'private-dark',{});assert.deepEqual(calls,[count>9999?'9999+':String(count)]);
  }
});
test('E • no image is sent until an explicit current-page action, which references only that page',async()=>{
  setup();const p=host('pages/community');let calls=0;p._visible=true;p.prepareWriting=async()=>{calls++};p.draftChanged=()=>{};
  p.setData({view:'compose',writingOpen:true,attachments:[{id:'a',kind:'photo',path:'/1.jpg'},{id:'b',kind:'journal',path:'/2.jpg'}],composeMediaIndex:1,activeAttachment:'a',writingPhotoIds:[],writingPhotoCount:0});
  await p.prepareWithCover();assert.deepEqual(p.data.writingPhotoIds,['b']);assert.equal(calls,1);
  await p.prepareWithCover();assert.equal(calls,1);
});
test('Teammate • sharing the forum or map never serializes drafts, precise location or sender pictures',()=>{
  setup();for(const route of ['pages/community','pages/home']){const p=host(route);p.setData({view:'compose',title:'private',body:'secret',latitude:39.888});
    const info=p.onShareAppMessage();assert.equal(info.path,'/'+route+'/index');assert.match(info.imageUrl,/^\/assets\//);
    assert.doesNotMatch(JSON.stringify(info),/private|secret|39\.888/);
  }
});
test('Teammate • video selection distinguishes original from explicit small-copy requests and still enforces duration',async()=>{
  setup();const seen=[];wx.chooseMedia=o=>{seen.push(o.sizeType);o.success({tempFiles:[{tempFilePath:'/movie.mp4'}]})};
  wx.getVideoInfo=o=>o.success({duration:15,width:1920,height:1080});
  for(const compact of [false,true])await assert.rejects(()=>build('field/services/post-clips').pickPostClip('video',()=>true,16*1024*1024,compact),/10 秒/);
  assert.deepEqual(seen,[['original'],['compressed']]);
});
test('A • a late paper load cannot replace a changed setup and retry receives the matching original',async t=>{
  setup();const p=host('journal/editor'),presets=build('journal/services/journal-presets');
  let finish,received,opened;
  p.setData({view:'setup',setupPreview:{id:'one'}});p._active=true;p.selectedAssets=()=>pair(1080,1440);p.openDocument=d=>{opened=d};
  t.mock.method(presets,'prepareJournalPreset',(id,ratio)=>new Promise(r=>{finish=r;received={id,ratio}}));
  const first=p.generate();p.data.setupPreview.id='two';finish({src:'/old'});await first;assert.equal(opened,undefined);
  p.data.ratio='1:1';const second=p.generate();assert.deepEqual(received,{id:'coastal-tide',ratio:'1:1'});
  finish({src:'/new'});await second;assert.equal(opened.backgroundImage.src,'/new');assert.equal(p.data.startingPaper,false);
});
test('B2 • original-only native camera import is opt-in and cancelled selections keep earlier media',async()=>{
  setup();const p=host('pages/identify');let request,received;p._visible=true;
  p.setData({view:'import',importKind:'gallery',assets:[{id:'earlier'}]});
  wx.chooseMedia=o=>{request=o};p.receiveFiles=rows=>{received=rows};
  p.captureImport();assert.deepEqual(request.sourceType,['camera']);assert.deepEqual(request.sizeType,['original']);
  request.fail({errMsg:'chooseMedia:fail cancel'});assert.deepEqual(p.data.assets,[{id:'earlier'}]);
  p.captureImport();request.success({tempFiles:[{tempFilePath:'chosen.jpg',size:910243,fileType:'image'}]});
  assert.equal(received[0].path,'chosen.jpg');assert.equal(received[0].size,910243);
});
test('B2 • only the currently visible original can set the profile detail pixel count',()=>{
  setup();const p=host('pages/profile');p._visible=true;p.setData({view:'detail',detail:{id:'same',imagePath:'new.jpg'}});
  const show=path=>p.detailPhotoLoaded({currentTarget:{dataset:{id:'same',path}},detail:{width:4000,height:3000}});
  show('old.jpg');assert.equal(p.data.detailPixels,'');show('new.jpg');assert.equal(p.data.detailPixels,'4000 × 3000 px');
});
test('E • revisit uses stored sign-in intent, while explicit sign-out cannot be undone by a pending login',async t=>{
  setup();const api=build('services/community'),net=build('services/vision-network');api.setSession(true);
  const p=host('field/social');let starts=0,done;p.start=()=>{starts++};p.resizeSocial=()=>{};
  p.onShow();assert.equal(starts,1);clearInterval(p._timer);p._attentionStop?.();
  t.mock.method(net,'connectBusiness',()=>new Promise(r=>{done=r}));
  const current=p.login();api.setSession(false);done({});await current;assert.equal(api.sessionState(),'out');assert.equal(starts,1);
});
test('E • an unpersisted login tells the user why it cannot be resumed',async t=>{
  setup();const p=host('field/social');p._visible=true;p.start=()=>assert.fail('unverified sign-in');
  t.mock.method(build('services/vision-network'),'connectBusiness',async()=>({}));wx.setStorageSync=()=>{};
  await p.login();assert.match(p.data.error,/存储空间/);assert.equal(p.data.working,false);
});

test('E • an unreadable draft shelf cannot be mistaken for an empty one, and retry is read-only',async t=>{
  setup();const p=host('pages/community'),drafts=build('services/post-draft');
  const draft={...drafts.newPostDraft(),title:'湖边的早晨',body:'远处有一只白鹭。'};
  wx.getWindowInfo=()=>({windowWidth:365,windowHeight:814,screenHeight:814,statusBarHeight:26,safeArea:{bottom:796}});wx.getMenuButtonBoundingClientRect=()=>({top:32,bottom:64});wx.pageScrollTo=()=>{};
  drafts.cachePostDraft(draft);p.refreshDrafts();assert.equal(p.data.latestDraftId,draft.id);
  const read=wx.getStorageSync,write=t.mock.method(wx,'setStorageSync'),snapshot=read(drafts.POST_RECOVERIES_KEY);
  let blocked=true;wx.getStorageSync=key=>{if(blocked&&key===drafts.POST_RECOVERIES_KEY)throw Error('transient');return read(key);};
  await p.openDrafts();assert.equal(p.data.view,'drafts');assert.equal(p.data.draftReadFailed,true);
  assert.equal(p.data.latestDraftId,'');assert.deepEqual(p.data.draftRows,[]);
  blocked=false;p.refreshDrafts();assert.equal(p.data.draftReadFailed,false);assert.equal(p.data.draftRows[0].id,draft.id);
  assert.deepEqual(read(drafts.POST_RECOVERIES_KEY),snapshot);assert.equal(write.mock.callCount(),0);
});
test('E • recovery-write failure remains visible while typing and a later successful write clears it',()=>{
  setup();const p=host('pages/community');p.data.view='compose';const write=wx.setStorageSync;
  wx.setStorageSync=()=>{throw Error('space')};
  try{
    p.change(tap({key:'body'},'仍在编辑'));assert.equal(p.data.draftStatus,'本机恢复记录未保存');assert.equal(p.data.body,'仍在编辑');
    wx.setStorageSync=write;p.change(tap({key:'body'},'重新写入'));assert.equal(p.data.draftStatus,'更改待保存');
    assert.equal(build('services/post-draft').readPostDraft(p.data.draftId).body,'重新写入');
  }finally{clearTimeout(p._draftTimer);}
});

test('E • two drafts keep the full action row above the system inset in landscape and after resize',()=>{
  setup();const p=host('pages/community');p.data.view='drafts';
  for(const [w,h,top,bottom] of [[667,375,20,8],[844,390,0,21],[320,568,24,18],[393,852,59,34],[320,258,20,8]]){
    wx.getWindowInfo=()=>({windowWidth:w,windowHeight:h,screenHeight:h,screenTop:0,statusBarHeight:top,safeArea:{bottom:h-bottom}});
    wx.getMenuButtonBoundingClientRect=()=>({left:w-96,top:top+6,bottom:top+38});
    p.resizeFeed();const d=p.data,limit=h-d.forumHeaderHeight-bottom;
    if(h===258){assert.equal(d.draftOuterScroll,true);continue;}
    assert.equal(d.draftOuterScroll,false);assert.ok(d.draftDeckHeight+(d.draftTiny?110:139)<=limit);
  }
});
