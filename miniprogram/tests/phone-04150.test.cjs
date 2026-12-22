const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,host,build}=require('./helpers/received-books.cjs');
const {sceneGrid,LiveSampling}=build('services/live-sampling');
const {computeMotionSig}=require('../miniprogram/workers/jpeg-encoder.js');
test('worker and camera grids agree on exposure, central replacement and a tiny moving branch',()=>{
  const sample=new LiveSampling();
  let clock=0;
  const send=(level,box,cut)=>{
    const pixels=new Uint8Array(64*64*4).fill(level);
    for(let y=32-box;y<32+box;y++)pixels.fill(8,(64*y+32-box)*4,(64*y+32+box)*4);
    const s=sceneGrid(pixels,64,64);
    assert.deepEqual(computeMotionSig(pixels,64,64),s);
    sample.recordSignature(clock+=2000,'quick',s);assert.equal(sample.sceneChanged(),cut);
  };
  send(130,0,false);send(164,0,false);send(164,3,false);send(164,16,true);send(164,16,false);
});
test('measured quick-mode round trip leaves overlay headroom while respecting the server minimum',()=>{
  const s=new LiveSampling();
  for(let i=0;i<7;i++)s.feedback([{id:8,appearance:'confirmed'}]);
  s.roundTrip(280);assert.equal(s.interval('quick',100),1120);assert.equal(s.interval('quick',1750),1750);
  const {nearbyConfirmation}=build('services/vision-live');
  const prev={id:3,at:100,box:{x1:0,y1:0,x2:1,y2:1},appearanceRevision:3};
  assert.equal(nearbyConfirmation(prev,{...prev,appearanceRevision:4},600),false);
});
test('switching a preset and returning to an album tile preserves a saved version or a pending file',()=>{
  environment();
  for(const saved of [true,false]){
    const p=host('field/studio');
    p._savedCover=saved?'/user/photo.jpg':'';
    Object.assign(p.data,{albumTile:'/user/photo.jpg',savedVersion:saved?'v1':null,albumPath:saved?'':'/user/photo.jpg'});
    p.choose({currentTarget:{dataset:{field:'landscape',value:'woodland'}}});
    assert.equal(p.data.albumPath,'');
    p.restoreAlbum();
    assert.equal(p.data.layout.coverPhoto,saved?'v1':null);
    assert.equal(p.data.albumPath,saved?'':'/user/photo.jpg');
    assert.equal(p.data.display.coverImage,'/user/photo.jpg');
  }
});
test('portrait is staged until Save and an unrelated edit preserves a server portrait',async t=>{
  environment();
  const api=build('services/community'),p=host('field/social'),writes=[];
  t.mock.method(api,'sessionState',()=> 'active');
  t.mock.method(api,'api',async(url,method,body)=>writes.push(body));
  t.mock.method(api,'uploadPhoto',async path=>{assert.equal(path,'crop.jpg');return {id:'media'};});
  p.start=async()=>{};p._visible=true;
  const key='portrait:'+'a'.repeat(32);
  Object.assign(p.data,{self:'me',screen:'account',registered:true,account:{nickname:'小溪',avatar:key},portraitUpload:true});
  p.edit();await p.save();
  assert.ok(!('avatar' in writes[0]));
  p.edit();p.data.personalCrop=p.data.avatarCropOpen=true;
  p._avatarContext='other|'+api.sessionRevision();p.acceptPersonalAvatar('wrong.jpg');assert.equal(p.data.portraitDraft,'');
  p._avatarContext='me|'+api.sessionRevision();p.acceptPersonalAvatar('crop.jpg');assert.equal(writes.length,1);
  assert.equal(p.data.portraitDraft,'crop.jpg');
  p.data.portraitUpload=false;await p.save();assert.equal(writes.length,1);
  p.data.portraitUpload=true;await p.save();
  assert.equal(writes[1].avatarMedia,'media');assert.equal(writes[1].expectedAvatar,key);
  assert.ok(!('avatar' in writes[1]));assert.ok(!JSON.stringify(writes).includes('.jpg'));
});
test('native refresh cancels safely when hidden and will not run twice',async()=>{
  environment();
  const {pagePull,stopPagePull}=build('services/page-pull');
  const page={setData(v){Object.assign(this,v);}};
  let done,calls=0;
  const load=()=>new Promise(resolve=>{calls++;done=resolve;});
  const first=pagePull(page,load);
  await pagePull(page,load);assert.equal(calls,1);assert.ok(page.pagePull);
  stopPagePull(page);done();await first;assert.ok(!page.pagePull);
});
