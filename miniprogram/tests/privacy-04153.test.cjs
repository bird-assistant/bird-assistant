const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const session=require('../.test-build/services/community.js');
const media=require('../.test-build/services/display-media-cache.js');
const net=require('../.test-build/services/vision-network.js');
const {pickMapPoint}=require('../.test-build/services/manual-place.js');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

function env(){
  const store=new Map();
  global.wx={
    getStorageSync:key=>store.get(key),setStorageSync:(key,value)=>store.set(key,value),
    removeStorageSync:key=>store.delete(key),env:{USER_DATA_PATH:'/user'}
  };
  return store;
}
test('release client restricts location access to one fuzzy bridge with no precise markers',()=>{
  const manifest=JSON.parse(fs.readFileSync('miniprogram/app.json','utf8'));
  assert.ok(!manifest.permission?.['scope.userLocation']);
  assert.deepEqual(manifest.requiredPrivateInfos,['getFuzzyLocation']);
  assert.ok(manifest.permission['scope.userFuzzyLocation'].desc.includes('附近'));
  const restricted=/getLocation|chooseLocation|startLocationUpdate|onLocationChange|choosePoi|chooseAddress/;
  assert.equal((manifest.requiredPrivateInfos||[]).filter(key=>restricted.test(key)).length,0);
  for(const file of fs.readdirSync('miniprogram',{recursive:true})){
    if(!/\.(ts|js|wxml|json)$/.test(file))continue;
    const data=fs.readFileSync('miniprogram/'+file,'utf8');
    if(/wx\s*\.\s*getFuzzyLocation\b/.test(data))assert.equal(file.replaceAll('\\','/'),'services/approximate-area.ts');
    assert.doesNotMatch(data,/wx\s*\.\s*(?:getLocation|chooseLocation|startLocationUpdate|onLocationChange|choosePoi)\b|scope\.userLocation|\bshow-location\s*=/,file);
  }
});
test('only selected fields cross the picker channel and a hidden session cannot reuse a pending pin',async()=>{
  env();let nav,received;wx.navigateTo=o=>{nav=o;};
  const pending=pickMapPoint({latitude:0,longitude:0,secret:'omit'});
  assert.equal(nav.url,'/field/picker/index');
  nav.success({eventChannel:{emit:(event,v)=>{received=[event,v];}}});
  assert.deepEqual(received,['origin',{allowName:true,latitude:0,longitude:0}]);
  nav.events.point({latitude:0,longitude:0,name:'  湖畔  ',private:'ignore'});
  assert.deepEqual(await pending,{name:'湖畔',address:'',latitude:0,longitude:0});
  const cancelled=pickMapPoint();nav.events.cancel();nav.events.point({latitude:40,longitude:116});
  await assert.rejects(cancelled,{errMsg:'manual selection:cancel'});
  const invalid=pickMapPoint();nav.events.point({latitude:1,longitude:Infinity});await assert.rejects(invalid,/有效/);
  const stale=pickMapPoint();session.setSession(false);session.setSession(true);
  nav.events.point({latitude:31,longitude:122});await assert.rejects(stale,/取消/);
});
test('sign-out removes private handoffs and cached display media, preserving original observations',async()=>{
  const store=env(),removed=[];
  const cache='bird-assistant.display-media-cache.v1',originals='bird-assistant.records.v1';
  store.set(cache,[{path:'/user/display-media-cache/a.jpg',owner:'old'},{path:'/user/original.jpg',owner:'old'}]);
  store.set(originals,[{id:'a'}]);store.set('bird-assistant.map-view.v1',{latitude:41});
  wx.getFileSystemManager=()=>({unlinkSync:path=>removed.push(path)});
  session.setDraft({note:'personal'});session.setCompose({body:'message'});
  let finish;const loading=media.cachedDisplayMedia('member-cover:one',()=>new Promise(r=>{finish=r;}));
  session.setSession(false);finish('/user/copy.jpg');await assert.rejects(loading,/切换/);
  assert.deepEqual(removed,['/user/display-media-cache/a.jpg']);
  assert.equal(store.has(cache),false);assert.equal(store.has('bird-assistant.map-view.v1'),false);
  assert.deepEqual(store.get(originals),[{id:'a'}]);assert.equal(session.takeCompose(),null);assert.equal(session.getDraft(),null);
});
test('a failed logout write still blocks this runtime, even if the storage mirror remains active',async()=>{
  env();session.setSession(true);wx.setStorageSync=()=>{throw Error('quota');};
  assert.throws(()=>session.setSession(false),/quota/);assert.equal(session.sessionState(),'out');
  await assert.rejects(session.api(session.community+'/account'),/重新登录/);
  env();session.setSession(true);
});
for(const status of [200,401])test('a late '+status+' cannot return old account content or retry the old write as another account',async t=>{
  env();session.setSession(true);const requests=[];
  const credentials=t.mock.method(net,'connectBusiness',async()=>({origin:'https://example.invalid',header:{}}));
  wx.request=options=>{requests.push(options);};
  const job=session.api(session.community+'/account','PUT',{nickname:'private'});await tick();
  assert.equal(requests.length,1);
  session.setSession(false);session.setSession(true);
  requests[0].success({statusCode:status,data:{id:'old'}});
  await assert.rejects(job,/账号已切换/);assert.equal(credentials.mock.callCount(),1);assert.equal(requests.length,1);
});
test('an account change before credentials arrive prevents transmission',async t=>{
  env();session.setSession(true);let resolve,requests=0;
  t.mock.method(net,'connectBusiness',()=>new Promise(done=>{resolve=done;}));
  wx.request=()=>{requests++;};
  const job=session.api(session.community+'/posts','POST',{body:'draft'});
  session.setSession(false);session.setSession(true);resolve({origin:'https://example.invalid',header:{}});
  await assert.rejects(job,/账号已切换/);assert.equal(requests,0);
});
test('logout does not prevent an anonymous field guide lookup',async()=>{
  env();session.setSession(false);let header;
  wx.request=options=>{header=options.header;options.success({statusCode:200,data:{species:'owl'}});};
  assert.deepEqual(await session.api('/api/v1/species'),{species:'owl'});assert.deepEqual(header,{});
});

test('diagnostic logs keep a category without native errors, nested paths or authored text',t=>{
  const warnings=[];t.mock.method(console,'warn',(...args)=>warnings.push(args));
  const {errorText}=require('../.test-build/services/media.js');
  errorText(new Error('network: private note and wxfile://private/user-image.jpg',{cause:Error('secret')}));
  assert.deepEqual(warnings,[['[Bird Assistant] operation failed',{category:'network'}]]);
});
