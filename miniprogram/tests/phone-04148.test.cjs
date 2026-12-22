const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {build,environment,host}=require('./helpers/received-books.cjs');
const {LiveReview}=build('services/live-review');
const {LiveSampling}=build('services/live-sampling');
const {LiveVision}=build('services/vision-live');
const box={x1:.1,y1:.2,x2:.45,y2:.7};
const track={id:1,box,appearance:'confirmed',state:'unknown',label:'检测',candidates:[],reviewReason:'ambiguous_candidates'};
const candidate={rank:1,name:'上一只',scoreType:'dongniao_confidence',scoreText:'懂鸟 97.6%'};
const reviewed={subjects:[{box,state:'candidate',candidates:[candidate]}]};
const flush=()=>new Promise(done=>setImmediate(done));

test('a cut is measured against the last accepted scene on both frame paths',()=>{
  const vk=new LiveSampling(),native=new LiveSampling();
  for(const [at,level,changed] of [[1000,15,false],[2200,22,false],[3400,123,true],[4600,124,false]]){
    vk.recordSignature(at,'quick',Array(64).fill(level));
    assert.equal(native.allow(at,'quick',200,new Uint8Array(256).fill(level).buffer),true);
    for(const s of [vk,native])assert.equal(s.sceneChanged(),changed);
  }
});

test('a changed scene revokes pending replies and shutter matches even for an identical id and box',async()=>{
  let finish,shown,cancelled=0,calls=0;
  const live=new LiveReview(()=>{calls++;return {result:new Promise(done=>finish=done),cancel(){cancelled++;}};},frame=>shown=frame);
  const frame={tracks:[track],capturedAt:new Date().toISOString(),image:new ArrayBuffer(2)};
  live.receive(frame);
  const feedback=live.photoFeedback(1600),pending=live.pendingPhotoReview();
  live.clear();live.receive(frame);
  finish(reviewed);feedback(reviewed);await flush();
  assert.equal(calls,1);assert.equal(cancelled,1);assert.equal((await pending).size,0);
  assert.equal(shown.tracks[0].label,'检测');live.clear();
});

test('a reused tracker number cannot follow a distant box or persist for an entire photo carousel',async t=>{
  let now=2000,shown;t.mock.method(Date,'now',()=>now);
  const live=new LiveReview(()=>({result:Promise.resolve(reviewed),cancel(){}}),frame=>shown=frame);
  live.receive({tracks:[track]});await flush();
  assert.match(shown.tracks[0].label,/97.6/);
  live.receive({tracks:[{...track,box:{...box,x1:.67,x2:.96}}]});
  assert.equal(shown.tracks[0].label,'检测');
  now+=6000;live.receive({tracks:[track]});await flush();
  for(let n=0;n<10;n++){now+=1000;live.receive({tracks:[{...track,reviewReason:undefined}]});}
  assert.equal(shown.tracks[0].label,'检测');live.clear();
});

test('lost result frees the single slot, ignores its late reply and caps consecutive retries',t=>{
  environment();t.mock.timers.enable({apis:['Date','setTimeout'],now:5000});
  let aborts=0,wakes=0,failed='',oldReply;
  t.mock.method(build('services/vision-network'),'sendImage',(_c,_p,_f,_b,_d,reply)=>{
    oldReply=reply;return {abort(){aborts++;}};
  });
  const live=new LiveVision({}, {},()=>'quick',()=>{},()=>{},m=>failed=m,true);
  live.connection={origin:'https://fixture.invalid',header:{}};live.ready=true;
  live.setWake(()=>wakes++);
  const push=()=>live.acceptEncoded({image:new ArrayBuffer(2),width:320,height:480});
  assert.equal(push(),true);assert.equal(push(),false);
  const late=oldReply;
  t.mock.timers.tick(8000);assert.equal(wakes,1);assert.equal(aborts,1);
  assert.equal(push(),true);late({statusCode:202});assert.equal(live.diagnostics().accepted,0);
  t.mock.timers.tick(8000);assert.equal(push(),true);t.mock.timers.tick(8000);
  assert.match(failed,/超时/);assert.equal(push(),false);assert.equal(aborts,3);
});

test('VK sample size increases once per three empty results and resets on detection',async t=>{
  environment();const network=build('services/vision-network');
  let message;const session='vs_scene';
  wx.getSetting=async()=>({authSetting:{}});
  wx.connectSocket=()=>({onMessage:fn=>message=fn,onClose(){},onError(){},close(){}});
  t.mock.method(network,'connectVision',async()=>({origin:'https://fixture.invalid',header:{}}));
  t.mock.method(network,'sessionRequest',async()=>({session_id:session,websocket_path:'/api/v1/vision/sessions/'+session+'/events'}));
  const live=new LiveVision({}, {},()=>'quick',()=>{},()=>{},assert.fail,true);
  const send=payload=>message({data:JSON.stringify({...payload,session_id:session})});
  try{
    await live.start();send({type:'vision.session.started'});
    const sizes=[];
    for(let i=0;i<8;i++){
      sizes.push(live.sampleSide());
      live.pending={id:String(i),image:new ArrayBuffer(1),capturedAt:new Date().toISOString()};
      send({type:'vision.frame.result',frame_id:String(i),image_width:480,image_height:640,tracks:i===6?[{
        track_id:1,bbox:box,visibility:'detected',state:'tentative',species:{state:'waiting_for_quality'}
      }]:[]});
    }
    assert.deepEqual(sizes,[640,640,640,896,640,640,896,640]);
  }finally{live.stop();}
});

test('a recent album cover is a temporary network fallback for one owner, version and login only',async t=>{
  environment();const service=build('services/community'),{loadPresentation}=build('services/profile-showcase');
  service.setSession(true);
  t.mock.method(build('services/vision-network'),'connectBusiness',async()=>({origin:'https://fixture.invalid',header:{}}));
  wx.uploadFile=o=>o.success({statusCode:201,data:JSON.stringify({layout:{coverPhoto:'v1'}})});
  await service.saveAlbumCover('/user/photo.jpg',{},'owner');
  const read=(owner='owner',version='v1')=>loadPresentation(owner,{layout:{coverPhoto:version}});
  wx.request=o=>o.fail({});
  const local=await read();assert.equal(local.coverImage,'/user/photo.jpg');assert.match(local.coverNotice,/本机/);
  assert.equal((await read('visitor')).coverImage,'');assert.equal((await read('owner','v2')).coverImage,'');
  wx.request=o=>o.success({statusCode:403});assert.equal((await read()).coverImage,'');
  service.setSession(false);service.setSession(true);wx.request=o=>o.fail({});assert.equal((await read()).coverImage,'');
});

test('temporary cover notices expire and cannot erase a later save failure',t=>{
  environment();t.mock.timers.enable({apis:['setTimeout']});
  const p=host('pages/profile'),studio=host('field/studio');
  p._visible=true;p.identityHint('重试');studio.coverHint('选图');
  t.mock.timers.tick(4000);assert.equal(studio.data.error,'选图');
  studio.setData({error:'保存失败'});p.identityHint('新消息');
  t.mock.timers.tick(501);assert.equal(studio.data.error,'保存失败');assert.equal(p.data.identityNotice,'新消息');
  t.mock.timers.tick(4000);assert.equal(p.data.identityNotice,'');
  studio.coverHint('重试');t.mock.timers.tick(4501);assert.equal(studio.data.error,'');
});

test('map origin meets the safe-area tab while schedule controls retain their clearance',()=>{
  environment();wx.getMenuButtonBoundingClientRect=()=>({left:280,top:32,bottom:64});
  const finder=host('travel/components/bird-finder',true);finder.data.height=610;
  for(const bottom of [0,12,34]){
    wx.getWindowInfo=()=>({windowWidth:390,windowHeight:800,screenHeight:800,safeArea:{bottom:800-bottom}});
    finder.fit();assert.equal(finder.data.originBottom,66+bottom);assert.equal(finder.data.sheetBottom,98+bottom);
  }
  assert.match(fs.readFileSync('miniprogram/travel/components/bird-finder/index.wxml','utf8'),/bottom-offset="{{originBottom}}" title="选择检索中心"/);
});

test('review back returns to the invoking context, with the camera still available explicitly',()=>{
  environment();const p=host('pages/identify');let where='';
  p.data.view='review';p.retainReviewDraft=()=>{};p.stopAudio=()=>{};p.cancelAnalysis=()=>{};
  wx.switchTab=o=>{where=o.url;o.success();};p._returnToRecord=true;p.reviewBack();
  assert.equal(where,'/pages/profile/index');assert.equal(p.data.paused,true);
  p.data.view='review';p._returnToImport=true;p.import=()=>where='import';p.reviewBack();assert.equal(where,'import');
  p.back=()=>where='live';p.reviewBack();assert.equal(where,'live');
});

test('clearing the selected duck leaves the other identification intact and gives feedback',()=>{
  environment();const p=host('pages/identify');let toast='';
  wx.showToast=o=>toast=o.title;
  const confirmedTargets=[1,2].map(rank=>({rank,analysis:'a',name:'鸟'+rank,species:'s'+rank}));
  const asset={id:'one',kind:'photo',confirmedTargets,confirmed:confirmedTargets[1]};
  Object.assign(p.data,{currentId:'one',assets:[asset],activeTargetRank:2,analysis:{kind:'photo',analysisId:'a',subjects:[1,2].map(rank=>({rank,candidates:[candidate]}))}});
  p.clearCandidate();assert.equal(p.data.birdName,'鸟1');assert.equal(p.data.confirmedTargetCount,1);
  assert.match(toast,/目标 2.*待鉴定/);assert.equal(asset.confirmed,undefined);
});

test('only an explicit owner confirmation can request public attribution, and account changes cancel it',async t=>{
  environment();const service=build('services/community');service.setSession(true);
  const p=host('field/hub'),post={id:'post_a',channel:'post',anonymous:true,canChangeByline:true};
  Object.assign(p.data,{record:post,id:post.id});let dialog,where='',requests=[];
  const shell=build('services/app-dialogs').bindAppDialogs(d=>dialog=d);shell.show();
  wx.showToast=()=>{};wx.switchTab=o=>where=o.url;
  t.mock.method(service,'api',async(path,method,data)=>{
    if(path.endsWith('/account'))return {profile:{nickname:'法棍'}};
    requests.push({path,method,data});return {id:post.id,anonymous:false,status:'pending'};
  });
  try{
    for(const action of ['cancel','logout','confirm']){
      const running=p.byline();await flush();assert.match(dialog.content,/法棍.*头像/);
      if(action==='logout')service.setSession(false);
      shell.respond(dialog.id,action==='cancel'?null:0);await running;
      if(action!=='confirm'){assert.equal(requests.length,0);assert.equal(p.data.busy,false);service.setSession(true);}
    }
    assert.deepEqual(requests,[{path:'/api/v1/community/publications/post_a/byline',method:'PUT',data:{mode:'signed',expected_name:'法棍'}}]);
    assert.equal(where,'/pages/community/index');assert.equal(p.data.record,null);
  }finally{shell.hide();}
});
