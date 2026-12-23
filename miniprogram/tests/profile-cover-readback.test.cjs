const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const community=require('../.test-build/services/community.js');
const network=require('../.test-build/services/vision-network.js');
const cache=require('../.test-build/services/display-media-cache.js');
const {loadPresentation}=require('../.test-build/services/profile-showcase.js');
const jpeg=Uint8Array.from(fs.readFileSync('miniprogram/assets/covers/waterside.jpg')).buffer;

function setup(t,request){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bird-cover-'));
  const storage=new Map();
  const files={...fs,mkdirSync:folder=>fs.mkdirSync(folder,{recursive:true}),
    writeFileSync:(name,bytes)=>fs.writeFileSync(name,Buffer.from(bytes))};
  global.wx={env:{USER_DATA_PATH:dir},getFileSystemManager:()=>files,request,
    getStorageSync:k=>storage.get(k),removeStorageSync:k=>storage.delete(k),
    setStorageSync:(k,v)=>storage.set(k,v),arrayBufferToBase64:data=>Buffer.from(data).toString('base64')};
  community.setSession(true);
  cache.setDisplayMediaOwner('reader');
  t.mock.method(network,'connectBusiness',async refresh=>({origin:'https://test.invalid',
    header:{Authorization:refresh?'Bearer fresh':'Bearer previous'}}));
  t.after(()=>{cache.setDisplayMediaOwner('');fs.rmSync(dir,{recursive:true,force:true});delete global.wx;});
  return files;
}

test('album cover uses authenticated binary requests, refreshes once, and caches by version',async t=>{
  const seen=[];
  setup(t,options=>{
    assert.equal(options.responseType,'arraybuffer');
    assert.equal(options.dataType,'text');
    assert.equal(options.url,'https://test.invalid/api/v1/community/members/bird_me/cover/'+(seen.length<2?'v1':'v2'));
    seen.push(options.header.Authorization);
    options.success({statusCode:seen.length===1?401:200,data:jpeg});
  });
  const read=version=>loadPresentation('bird_me',{layout:{coverPhoto:version}});
  const first=await read('v1');
  assert.equal(first.coverNotice,undefined);
  assert.deepEqual(fs.readFileSync(first.coverImage),Buffer.from(jpeg));
  assert.equal((await read('v1')).coverImage,first.coverImage);
  assert.notEqual((await read('v2')).coverImage,first.coverImage);
  assert.deepEqual(seen,['Bearer previous','Bearer fresh','Bearer previous']);
});

test('a late cover response cannot appear in the next account',async t=>{
  let respond;
  const received=new Promise(resolve=>setup(t,options=>{respond=options.success;resolve();}));
  const load=community.downloadMemberCover('bird_me','v1');
  await received;
  community.setSession(false);
  community.setSession(true);
  cache.setDisplayMediaOwner('another-reader');
  respond({statusCode:200,data:jpeg});
  await assert.rejects(load,/账号已切换/);
  assert.equal(cache.displayMediaCacheInfo().files,0);
});

test('cache failure can only fall back to a complete cover, never unauthorized or truncated data',async t=>{
  const replies=[{statusCode:404},{statusCode:200,data:new ArrayBuffer(4)},{statusCode:200,data:jpeg}];
  const files=setup(t,o=>o.success(replies.shift()));
  files.mkdirSync=()=>{throw Error('quota');};
  const read=()=>community.downloadMemberCover('bird_me','v2');
  await assert.rejects(read(),{statusCode:404});
  await assert.rejects(read(),/不完整/);
  assert.match(await read(),/^data:image\/jpeg;base64,/);
});
