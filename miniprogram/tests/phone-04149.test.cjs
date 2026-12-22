const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build,environment,host}=require('./helpers/received-books.cjs');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const box={x1:.1,x2:.4,y1:.2,y2:.6};
const track={id:3,box,appearance:'confirmed',state:'unknown',label:'需复核',reviewReason:'ambiguous_candidates',candidates:[],appearanceRevision:0};
const candidate={rank:1,name:'山雀',scoreText:'懂鸟 97.6%',scoreType:'dongniao_confidence'};
const result={subjects:[{box,state:'candidate',candidates:[candidate]}]};
const frame=t=>({capturedAt:new Date(Date.now()).toISOString(),tracks:[t],image:new ArrayBuffer(4)});

test('same ID cannot carry an old decision to a changed crop, jump, expiry, or another local species',async t=>{
  let now=12000;t.mock.method(Date,'now',()=>now);
  for(const scenario of ['revision','jump','expired','species']){
    let shown,calls=0;
    const live=new (build('services/live-review').LiveReview)(()=>{calls++;return {result:Promise.resolve(result),cancel(){}};},f=>shown=f);
    const start={...track,candidates:[{speciesId:'one',name:'旧候选'}]};
    live.receive(frame(start));await flush();
    assert.equal(shown.tracks[0].candidates[0],candidate);
    now+=800;
    live.receive(frame({...start,box:{...box,x1:.12}}));
    assert.equal(shown.tracks[0].candidates[0],candidate);
    if(scenario==='expired'){
      now+=3200;live.receive(frame(start));now+=2600;
    }
    const after={...start,reviewReason:undefined};
    if(scenario==='jump')after.box={...box,x1:.6,x2:.9};
    if(scenario==='revision')after.appearanceRevision++;
    if(scenario==='species')after.candidates=[{speciesId:'two',name:'新候选'}];
    live.receive(frame(after));
    assert.equal(shown.tracks[0].label,'需复核',scenario);
    assert.equal(calls,1);live.clear();
  }
});

test('late decisions and shutter waiters cannot follow reused tracker IDs across an appearance change',async()=>{
  let done,shown;
  const live=new (build('services/live-review').LiveReview)(()=>({result:new Promise(r=>done=r),cancel(){}}),f=>shown=f);
  live.receive(frame(track));
  const shutter=live.pendingPhotoReview(),photo=live.photoFeedback(2000);
  live.receive(frame({...track,appearanceRevision:1}));
  assert.equal((await shutter).size,0);
  done(result);photo(result);await flush();
  assert.equal(shown.tracks[0].label,'需复核');
  live.clear();
});

test('both preview samplers compare to dispatched frames and ignore a small local change',()=>{
  const {LiveSampling}=build('services/live-sampling');
  const s=new LiveSampling();
  for(const [i,level,cut] of [[0,30,false],[1,37,false],[2,190,true],[3,188,false]]){
    s.recordSignature(i*1500,'quick',Array(64).fill(level));
    assert.equal(s.sceneChanged(),cut);
  }
  s.recordSignature(7000,'quick',[0,...Array(63).fill(188)]);
  assert.equal(s.sceneChanged(),false);
  const camera=new LiveSampling();
  for(const [now,level,cut] of [[0,10,false],[1500,220,true]]){
    assert.ok(camera.allow(now,'quick',100,new Uint8Array(256).fill(level).buffer));
    assert.equal(camera.sceneChanged(),cut);
  }
});

function editor(t){
  environment();
  const api=build('services/community'),photos=build('services/photo-details');
  const body=photos.withPhotoDetails(photos.withEmbeddedPhotoDetails('原文',{iso:'50'}),{lens:'镜头'});
  const post={id:'p1',title:'标题',body,anonymous:true,nickname:'雨燕',attributionLock:'',version:'v1',canEmptyBody:false,status:'approved'};
  const p=host('field/post-edit'),writes=[],tabs=[];
  let dialog,conflict=false;
  const shell=build('services/app-dialogs').bindAppDialogs(v=>dialog=v);
  shell.show();t.after(()=>{shell.hide();p.onUnload();});
  t.mock.method(api,'api',async(path,method,data)=>{
    if(method!=='PUT')return post;
    writes.push(data);
    if(conflict)throw Object.assign(Error(),{statusCode:409});
    return {id:'p1',changed:true,status:'pending'};
  });
  wx.showToast=()=>{};wx.switchTab=o=>tabs.push(o.url);
  p._path='/publications/p1/edit';p._session=api.sessionRevision();
  return {p,post,writes,tabs,api,get dialog(){return dialog;},respond:n=>shell.respond(dialog.id,n),conflict:()=>conflict=true};
}

test('an anonymous post requires explicit byline confirmation, preserves both camera suffixes and refreshes Mine once',async t=>{
  const e=editor(t),p=e.p;
  await p.load();
  assert.equal(p.data.body,'原文');
  p.toggle();p.bodyInput({detail:{value:'新正文'}});
  const cancel=p.save();
  assert.match(e.dialog.content,/雨燕/);assert.match(e.dialog.content,/暂时隐藏/);
  e.respond(null);await cancel;
  assert.equal(e.writes.length,0);assert.equal(p.data.body,'新正文');
  const save=p.save();await p.save();e.respond(1);await save;
  assert.deepEqual(e.writes,[{version:'v1',body:e.post.body.replace('原文','新正文'),title:'标题',anonymous:false,confirm_attribution:true}]);
  assert.deepEqual(e.tabs,['/pages/community/index']);
  assert.ok(e.api.bylineRevision()>0);
  assert.equal(e.api.takeForumTab(),'mine');
});

test('shared attribution stays locked and a conflict retains unsent text',async t=>{
  const e=editor(t),p=e.p;e.post.attributionLock='与地图鸟讯共用署名';
  await p.load();p.toggle();assert.equal(p.data.anonymous,true);
  p.bodyInput({detail:{value:'   '}});await p.save();assert.match(p.data.error,/填写正文/);
  p.bodyInput({detail:{value:'待保留'}});
  e.conflict();const save=p.save();e.respond(1);await save;
  assert.ok(p.data.conflict);assert.equal(p.data.body,'待保留');assert.equal(e.tabs.length,0);
  const reload=p.reload();e.respond(null);await reload;
  assert.equal(p.data.body,'待保留');
});

test('an account change during disclosure cannot send the previous account’s post',async t=>{
  const e=editor(t),p=e.p;await p.load();p.toggle();
  const action=p.save();e.api.setSession(false);e.respond(1);await action;
  assert.equal(e.writes.length,0);assert.equal(p.data.body,'');assert.equal(p.data.ready,false);
});

test('a failed cover readback does not claim a visible image',async t=>{
  environment();
  const api=build('services/community'),p=host('field/studio');
  const toasts=[];
  wx.navigateBack=()=>{};wx.showToast=o=>toasts.push(o);
  p._owner='owner';p._revision=api.sessionRevision();p.data.albumPath='local.jpg';
  t.mock.method(api,'saveAlbumCover',async()=>'v2');
  const get=t.mock.method(api,'downloadMemberCover',async()=>{throw Error();});
  await p.save();assert.deepEqual(get.mock.calls[0].arguments,['owner','v2']);
  assert.match(toasts[0].title,/暂未加载/);assert.equal(toasts[0].icon,'none');
});
