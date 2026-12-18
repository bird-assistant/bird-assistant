const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {environment,host,build}=require('./helpers/received-books.cjs');
const pump=require('./helpers/camera-pump-04110.cjs');

test('a second DM filter tap owns the trailing edge and the visible rows',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  environment();
  const {elasticTabStyle}=build('services/elastic-tabs'), p=host('field/social');
  p.data.inbox=[{id:'friend',isFriend:true},{id:'other',relationshipKnown:true},{id:'unknown'}];
  const tap=value=>p.selectDirectFilter({currentTarget:{dataset:{value}}});
  tap('others');
  assert.equal(p.data.directIndicatorStyle,elasticTabStyle(0,2,3));
  assert.deepEqual(p.data.filteredInbox.map(x=>x.id),['other']);
  t.mock.timers.tick(60);
  tap('friends');
  t.mock.timers.tick(70);
  assert.equal(p.data.directIndicatorStyle,elasticTabStyle(1,1,3,true));
  t.mock.timers.tick(60);
  assert.equal(p.data.directIndicatorStyle,elasticTabStyle(1,1,3,true));
  build('services/elastic-tabs').clearElasticTabs(p);assert.equal(p.data.directIndicatorStyle,elasticTabStyle(1,1,3,true));
  assert.deepEqual(p.data.filteredInbox.map(x=>x.id),['friend']);
});

test('a continuous zoom does not resend scales on drag or again on camera acknowledgment',()=>{
  environment();
  const p=host('pages/identify'),sent=[],commands=[];
  Object.assign(p.data,{cameraReady:true,demo:false,zoomOpen:true,maxZoom:10,zoomProfile:'pura70proplus',zoomWidth:333,paused:false});
  p._camera={setZoom(o){commands.push(o.zoom);o.success({zoom:o.zoom});}};
  p.updateZoomView(1);
  p.setData=(v,cb)=>{sent.push(v);Object.assign(p.data,v);cb?.();};
  const touch=x=>({touches:[{clientX:x,clientY:30}]});
  p.zoomStart(touch(300));
  for(let i=1;i<=100;i++)p.zoomMove(touch(300-i*2));
  p.zoomEnd();
  assert.ok(commands.length>1);
  assert.equal(sent.length,commands.length);
  assert.ok(sent.every(x=>!x.zoomTicks&&!x.zoomShortcuts));
  assert.ok(p.data.zoomShift<0);
  p.data.maxZoom=2;
  p.updateZoomView(1);
  assert.ok(sent.at(-1).zoomTicks&&sent.at(-1).zoomShortcuts);
});

test('Quick can still wake the online listener after shutter without retaining local replay',t=>{
  const f=pump.host(t),e=f.engine('quick');
  e.start();f.pump(2100);assert.ok(e.policy.bytes>0);
  assert.ok(e.trigger());
  const n=f.puts.length;
  f.pump(2400);assert.equal(f.puts.length,n);assert.equal(e.policy.bytes,0);assert.equal(f.isActive(),false);
  const calls=f.delivered;
  f.online=true;e.wake();f.pump(1000);
  assert.ok(f.delivered>calls);assert.equal(f.puts.length,n);
  e.stop();f.tick(65000);assert.equal(f.isActive(),false);assert.deepEqual(f.errors,[]);
});

test('Wait retimes a second burst without an old expiry or idle polling',t=>{
  const f=pump.host(t),{CameraBuffer}=pump.cameraModule(),steps=[];
  const e=new CameraBuffer(f.camera,f.canvas,'wait',(kind,frames,left)=>steps.push({kind,frames,left}),()=>{},assert.fail,()=>false,{paced:true});
  t.after(()=>e.stop());
  e.start();f.pump(2500);assert.equal(steps.length,0);
  assert.ok(e.trigger());f.pump(2200);
  const last=Date.now();assert.ok(e.trigger());f.pump(3600);
  assert.ok(e.policy.bursting);
  f.setScene(5);f.pump(1600);
  const bursts=steps.filter(x=>x.kind==='burst');
  assert.equal(bursts.length,1);
  assert.ok(bursts[0].frames.some(x=>x.at<=last));assert.ok(bursts[0].frames.some(x=>x.at>last));
  const n=steps.length;f.pump(2500);assert.equal(steps.length,n);
});

test('journal shelf and editor share lists have their own scroll viewport and a separate drag handle',()=>{
 for(const path of ['pages/journal','journal/editor']){
   const src=fs.readFileSync(__dirname+'/../miniprogram/'+path+'/index.wxml','utf8');
   const start=src.indexOf('class="journal-share sheet-frame'),end=src.indexOf('</scroll-view>',start);
   assert.ok(start>0&&end>start);
   const sheet=src.slice(start,end);
   assert.doesNotMatch(sheet.split('>')[0],/catchtouchmove/);
   assert.match(sheet,/sheet-grab"[^>]*touchstart="sheetDragStart"/);
   assert.match(sheet,/<scroll-view[^>]*scroll-y="{{!uiOverlayOpen}}"[^>]*height:{{sheetHeights.journalShare/);
   assert.ok(sheet.indexOf('journal-share-body')>sheet.indexOf('<scroll-view'));
 }
});

test('phone lens and clue gestures share space, preserve recorded audio controls and leave split views independent',t=>{
  environment();
  t.mock.timers.enable({apis:['setTimeout']});
  const p=host('pages/identify');
  Object.assign(p.data,{focus:'visual',clueCollapsed:false,captureSplit:false,zoomOpen:false});
  p.toggleZoom();assert.equal(p.data.zoomOpen,true);assert.equal(p.data.clueCollapsed,true);
  p.toggleClues();assert.equal(p.data.zoomOpen,false);assert.equal(p.data.clueCollapsed,false);
  p.focus({currentTarget:{dataset:{id:'audio'}}});
  t.mock.timers.tick(130);
  assert.equal(p.data.focusIndicatorStyle,build('services/elastic-tabs').elasticTabStyle(0,1,2));
  p.data.audioRecording=true;p.toggleZoom();assert.equal(p.data.clueCollapsed,false);
  p.data.audioRecording=false;p.data.captureSplit=true;p.openZoomPanel(true);assert.equal(p.data.clueCollapsed,false);
});

for(const manual of [true,false])test('late local JPEG rejection '+(manual?'after the Quick shutter leaves online sampling and expiry intact':'during active acquisition still reports a genuine failure'),async t=>{
  const f=pump.host(t);
  let fail;
  t.mock.method(build('services/canvas-readback'),'encodeCameraFrame',()=>new Promise((resolve,reject)=>{fail=reject;}));
  const e=f.engine('quick');
  e.start();f.send();
  assert.equal(typeof fail,'function');
  if(manual)assert.equal(e.trigger(),true);
  fail(Error('delayed codec rejection'));
  await Promise.resolve();
  assert.equal(f.errors.length,manual?0:1);
  assert.equal(e.policy.bytes,0);
  if(manual){
    const n=f.delivered;
    f.online=true;e.wake();f.pump(400);assert.ok(f.delivered>n);
    f.online=false;e.wake();f.tick(60000);
    assert.equal(e.policy.expired,true);assert.deepEqual(f.errors,[]);
  }
});
