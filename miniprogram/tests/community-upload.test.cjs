const {test} = require('node:test');
const assert = require('node:assert/strict');

function client({upload, read, size = 6, request}) {
  const network = require.resolve('../.test-build/services/vision-network.js');
  const community = require.resolve('../.test-build/services/community.js');
  delete require.cache[community];
  delete require.cache[network];
  let logins = 0;
  global.wx = {
    login: options => options.success({code: 'mock'}),
    request(options) {
      if (options.url.endsWith('/auth/wechat')) {
        options.success({statusCode: 200, data: {access_token: 'session-' + ++logins, expires_in: 3600}});
      } else request(options);
    },
    uploadFile: upload,
    getFileSystemManager: () => ({getFileInfo: options => options.success({size}), readFile: read})
  };
  return require(community).uploadPhoto;
}

const blocked = options => options.fail({errMsg: 'uploadFile:fail url not in domain list'});

test('a private map photo refreshes its session once and renders a JPEG file even without native download or buffer URLs',async context=>{
  let requests=0;
  const fs=require('node:fs'),path=require('node:path');
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'private-map-test-'));
  context.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const bytes=Uint8Array.from(fs.readFileSync('miniprogram/assets/covers/waterside.jpg'));
  client({request:options=>{
    requests++;
    assert.ok(options.url.endsWith('/api/v2/observations/obs_1/photo'));
    assert.equal(options.dataType,'text');assert.equal(options.responseType,'arraybuffer');assert.equal(options.header.Authorization,'Bearer session-'+requests);
    options.success({statusCode:requests===1?401:200,data:bytes.buffer});
  }});
  wx.env={USER_DATA_PATH:root};
  wx.getFileSystemManager=()=>({...fs,writeFileSync:(file,data)=>fs.writeFileSync(file,Buffer.from(data))});
  wx.setNavigationBarTitle=()=>{};
  let definition;global.Page=value=>{definition=value;};
  const entry=require.resolve('../.test-build/field/hub/index.js');delete require.cache[entry];require(entry);
  const page={...definition,data:{...structuredClone(definition.data),screen:'record',id:'obs_1'},setData(value){Object.assign(this.data,value);}};
  const community=require('../.test-build/services/community.js');
  context.mock.method(community,'api',async route=>{
    assert.equal(route,'/api/v1/map/observations/obs_1');
    return {id:'obs_1',visibility:'private',media:'uploaded',speciesName:'灰蓝山雀',time:'00:24',camera:{device:'测试设备'},channels:[{id:'map_example',channel:'map',status:'approved'}]};
  });
  await page.load();const file=page.data.photo;
  assert.equal(page.data.recordPhotoError,'');assert.equal(page.data.photoFailed,false);assert.equal(page.data.photoInfo.title,'测试设备');assert.equal(page.data.record.time,'00:24');
  assert.match(file,/\.jpg$/);assert.deepEqual(fs.readFileSync(file),Buffer.from(bytes));assert.equal(requests,2);
  const markup=fs.readFileSync('miniprogram/field/hub/index.wxml','utf8');assert.match(markup,/src="\{\{photo\}\}"/);assert.match(markup,/wx:for="\{\{record.channels\}\}"/);
  page.photoError({detail:{src:file}});
  assert.equal(page.data.photo,'data:image/jpeg;base64,'+Buffer.from(bytes).toString('base64'));assert.equal(requests,2);
  page.photoError({detail:{src:file}});assert.equal(page.data.photoFailed,false);
  wx.navigateTo=()=>{};page.shareExisting();assert.equal(community.getDraft().path,file);
  page.onUnload();assert.equal(fs.existsSync(file),false);
});

test('private JPEG previews clean up abandoned files, preserve other open pages, and expire when the account changes',()=>{
  const {privateJpegFile}=require('../.test-build/services/observation-photo.js'),community=require('../.test-build/services/community.js');
  const saved=new Set(['old-a.jpg','original.jpg']);const name=file=>file.split('/').at(-1);
  global.wx={env:{USER_DATA_PATH:'/user'},setStorageSync(){},getFileSystemManager:()=>({accessSync(){},readdirSync:()=>[...saved],writeFileSync:file=>saved.add(name(file)),unlinkSync:file=>saved.delete(name(file))})};
  const bytes=Uint8Array.from([255,216,255,217]).buffer;
  assert.throws(()=>privateJpegFile(bytes.slice(0,2)),/不完整/);
  const first=privateJpegFile(bytes),second=privateJpegFile(bytes);
  assert.equal(saved.has('old-a.jpg'),false);assert.ok(saved.has(name(first.path))&&saved.has(name(second.path)));
  first.release();assert.ok(saved.has(name(second.path)));community.setSession(false);assert.deepEqual([...saved],['original.jpg']);second.release();
});

test('album cover fallback sends photo and layout together and preserves Chinese tags',async () => {
  const layout={tags:['湿地观鸟'],status:'正在观鸟',focus:72};
  client({upload:blocked,read:options=>options.success({data:new ArrayBuffer(6)}),request:options=>{
    assert.ok(options.url.endsWith('/account/showcase/cover'));
    const body=Buffer.from(options.data).toString('ascii');
    assert.deepEqual(JSON.parse(body.match(/name="layout"\r\n\r\n([^\r]+)/)[1]),layout);
    options.success({statusCode:201,data:JSON.stringify({layout:{coverPhoto:'new'}}),header:{}});
  }});
  await require('../.test-build/services/community.js').saveAlbumCover('album.jpg',layout);
});

test('blocked native upload retries the original multipart bytes and refreshes an expired token once', async () => {
  const bytes = Uint8Array.from([255,216,0,128,0,255]);
  let reads = 0, uploads = 0, requests = 0;
  const upload = client({
    upload: options => { uploads++; blocked(options); },
    read: options => { reads++; options.success({data: bytes.buffer}); },
    request: options => {
      requests++;
      assert.ok(options.url.endsWith('/api/v1/community/media'));
      assert.equal(options.header.Authorization, 'Bearer session-' + requests);
      const boundary = options.header['Content-Type'].split('boundary=')[1];
      const expected = Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="bird.jpeg"\r\nContent-Type: image/jpeg\r\n\r\n'), bytes, Buffer.from('\r\n--'+boundary+'--\r\n')]);
      assert.deepEqual(Buffer.from(options.data), expected);
      options.success({statusCode: requests === 1 ? 401 : 201, data: '{"id":"stored","camera":{}}', header: {}});
    }
  });
  assert.equal((await upload('original.jpg')).id, 'stored');
  assert.deepEqual({reads,uploads,requests}, {reads:1,uploads:1,requests:2});
});

test('HTTP rejection and cancellation do not resend the photo', async () => {
  for (const example of [
    {upload: options => options.success({statusCode:413, data:'<html>too large</html>'}), reason:/大小限制/},
    {upload: options => options.fail({errMsg:'uploadFile:fail cancel'}), reason:/取消/}
  ]) {
    const upload = client({upload:example.upload, read:assert.fail, request:assert.fail});
    await assert.rejects(upload('original.jpg'), example.reason);
  }
});

test('fallback distinguishes an unreadable original, an oversized photo and a network timeout', async () => {
  const upload = client({upload:blocked, read:options => options.fail({errMsg:'ENOENT'}), request:assert.fail});
  await assert.rejects(upload('expired.jpg'), /从相册重新选择/);
  const tooLarge = client({upload:blocked, size:25*1024*1024, read:assert.fail, request:assert.fail});
  await assert.rejects(tooLarge('large.jpg'), /24 MiB/);
  const timeout = client({upload:blocked, read:options => options.success({data:new ArrayBuffer(6)}),
    request:options => options.fail({errMsg:'request:fail timeout'})});
  await assert.rejects(timeout('slow.jpg'), /上传超时/);
});
