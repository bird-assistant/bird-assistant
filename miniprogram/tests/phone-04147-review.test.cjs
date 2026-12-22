const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {build,environment,host}=require('./helpers/received-books.cjs');

test('a tap offers direct placement, search or cancel on Home and Find without writing a draft',async()=>{
  environment();
  const {bindAppDialogs}=build('services/app-dialogs');
  const map=host('travel/components/field-map',true);
  const places=build('services/saved-places');
  let dialog,searches=0;
  const shell=bindAppDialogs(v=>dialog=v);
  shell.show();
  map.saveMapPlace=()=>searches++;
  try{
    for(const finderOpen of [false,true]){
      Object.assign(map.data,{nativeWidth:390,mapHeight:720,headerHeight:92,finderOpen});
      const pick=async choice=>{
        const action=map.bookmarkOptions();
        assert.match(dialog.content,/长按/);
        shell.respond(dialog.id,choice);
        await action;
      };
      await pick(null);assert.equal(map.data.pin,null);
      await pick(1);assert.equal(map.data.pin,null);
      await pick(0);assert.equal(map.data.pin.x,195);assert.equal(map.data.pin.y,360);
      assert.equal(map.data.pinHeld,false);
      map.cancelPin();
      assert.deepEqual(places.readSavedPlaces(),[]);
    }
    assert.equal(searches,2);
  }finally{shell.hide();}
});

test('successful placement leaves a marker, one short toast and no permanent coordinates',async()=>{
  environment();
  const p=host('travel/components/field-map',true),toasts=[];
  wx.showToast=o=>toasts.push(o);
  wx.createMapContext=()=>({fromScreenLocation(o){o.success({latitude:39,longitude:116});}});
  Object.assign(p.data,{finderOpen:true,nativeWidth:390,mapHeight:640,headerHeight:88});
  const point={clientX:140,clientY:260};
  p.pinGesture({type:'longpress',touches:[point]});
  p.pinGesture({type:'touchend',changedTouches:[point]});
  await p.confirmPin();
  assert.equal(toasts.length,1);
  assert.ok(toasts[0].duration>0&&toasts[0].duration<=2000);
  assert.equal(p.data.markers.length,1);assert.equal(p.data.finderMarkers.length,1);
  assert.doesNotMatch(fs.readFileSync('miniprogram/travel/components/field-map/index.wxml','utf8'),/savedPlaceNotice/);
});

test('custom covers fill every viewport at both focus limits, panning only the excess axis',()=>{
  environment();
  const p=host('components/profile-cover',true);
  let horizontal;
  p.triggerEvent=(_,e)=>horizontal=e.horizontal;
  for(const width of [280,320,350,390,460,640,880]){
    const height=Math.min(186,Math.max(132,width*.35)),box=width/height;
    for(const photo of [0.42,1,1.5,box,3.3,6]){
      Object.assign(p.data,{_box:box,_ratio:photo,manualFraming:true,landscapeOnly:true});
      p.framePhoto();
      const {extraX:x,extraY:y}=p.data;
      assert.equal(horizontal,photo>box);
      assert.equal(x*y,0);
      assert.ok(Math.abs(box*(1+x)/(1+y)-photo)<1e-8);
      for(const progress of [0,.25,.5,.75,1]){
        for(const axis of [x,y])assert.ok(-progress*axis<=0&&1+axis-progress*axis>=1-1e-8);
      }
    }
  }
});

test('late loads and measurements cannot replace the current cover dimensions',()=>{
  environment();
  const p=host('components/profile-cover',true),callbacks=[];
  wx.createSelectorQuery=()=>({in(){return this;},select(){return this;},boundingClientRect(f){callbacks.push(f);return this;},exec(){}});
  Object.assign(p.data,{_ready:true,manualFraming:true,customImage:'current'});
  for(const source of ['old','current'])p.photoLoaded({currentTarget:{dataset:{source}},detail:{width:400,height:100}});
  assert.equal(callbacks.length,1);
  p.measureCover();
  callbacks[1]({width:300,height:150});callbacks[0]({width:500,height:100});
  assert.equal(p.data.extraX,1);assert.equal(p.data.extraY,0);
});

test('live focus updates retain a preview-only frame without adding it to the save payload',()=>{
  environment();
  const p=host('field/studio');
  p.data.frameSample='egret';p.data.albumPath='local';p.data.display.coverImage='local';
  p.focus({detail:{value:66}});
  assert.equal(p.data.frameSample,'egret');assert.equal(p.data.layout.frame,undefined);
  assert.equal(p.data.layout.focus,66);assert.equal(p.data.display.coverImage,'local');
  assert.equal(p.data.dirty,true);
  for(const value of [NaN,-1,101])p.focus({detail:{value}});
  assert.equal(p.data.layout.focus,66);
});

function cover(t){
  const {files}=environment(),community=build('services/community'),cache=build('services/display-media-cache');
  community.setSession(true);cache.setDisplayMediaOwner('a');
  const calls=[];
  t.mock.method(build('services/vision-network'),'connectBusiness',async refresh=>{
    calls.push(refresh);return {origin:'https://fixture.invalid',header:{Authorization:refresh?'refreshed':'original'}};
  });
  const data=Uint8Array.from([255,216,4,255,217]).buffer;
  return {community,files,calls,data};
}
test('protected cover reads use authenticated bytes, renew once, and cache by version',async t=>{
  const {community,files,calls,data}=cover(t);
  wx.request=o=>{
    assert.equal(o.responseType,'arraybuffer');
    assert.match(o.url,/members\/peer\/cover\/v[12]$/);
    o.success({statusCode:o.header.Authorization==='original'?401:200,data});
  };
  const p=await community.downloadMemberCover('peer','v1');
  assert.ok(files.has(p));
  assert.equal(await community.downloadMemberCover('peer','v1'),p);
  assert.deepEqual(calls,[false,true]);
  assert.notEqual(await community.downloadMemberCover('peer','v2'),p);
});

test('denied, incomplete and interrupted covers show retry without caching failed bytes',async t=>{
  const {files,data,calls}=cover(t);
  const {loadPresentation}=build('services/profile-showcase');
  const version={layout:{coverPhoto:'v1',theme:'lake'}};
  for(const reply of [{statusCode:403,data},{statusCode:200,data:data.slice(0,3)},null]){
    wx.request=o=>reply?o.success(reply):o.fail({});
    const display=await loadPresentation('peer',version);
    assert.match(display.coverNotice,/无法加载/);assert.equal(display.layout.theme,'lake');
  }
  wx.request=o=>o.success({statusCode:200,data});
  const display=await loadPresentation('peer',version);
  assert.ok(files.has(display.coverImage));assert.equal(calls.length,4);
});

test('a session change cancels a cover read before it can populate the next account',async t=>{
  const {community,data,files}=cover(t);
  wx.request=o=>{community.setSession(false);o.success({statusCode:200,data});};
  await assert.rejects(community.downloadMemberCover('peer','v1'));
  assert.equal([...files.keys()].some(p=>p.includes('/display-media-cache/')),false);
});
