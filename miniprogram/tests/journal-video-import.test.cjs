const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build,environment,journal,host}=require('./helpers/received-books.cjs');
const {pickJournalMedia}=build('journal/services/media-import');
const src='/user/camera.mp4',thumb='/user/native.jpg',compressed='/user/smaller.mp4';
const info={duration:15,width:1920,height:1080};
function prepare(size=1048576){
  const e=environment(), video=Buffer.alloc(size,5);
  video.write('....ftypisom');
  e.files.set(src,video);
  e.files.set(thumb,Buffer.from([255,216,255,224,0,1,2,3]));
  e.f.copyFile=o=>{e.files.set(o.destPath,Buffer.from(e.files.get(o.srcPath)));o.success({});};
  e.picked={tempFilePath:src,thumbTempFilePath:thumb,size,...info};
  wx.chooseMedia=o=>{e.options=o;o.success({tempFiles:[e.picked]});};
  wx.getVideoInfo=o=>o.success(info);
  return e;
}
function editor(){
  const p=host('journal/editor');
  Object.assign(p.data,{doc:journal(),view:'editor',busy:false,exporting:false});
  p.before=()=>({});
  p.commit=()=>{p.commits=(p.commits||0)+1;};
  return p;
}
test('15s video uses original selection, shows the thumbnail before file work and keeps full copy checks',async t=>{
  const e=prepare(6*1024*1024+31),steps=[];
  let reads=0,videoProbes=0,posterProbes=0,compressions=0,timers=0;
  const read=e.f.readFileSync,clock=setTimeout;
  e.f.readFileSync=(path,encoding,offset,n)=>{
    if(path.endsWith('.mp4')&&!(offset===0&&n===64))reads+=n;
    return read(path,encoding,offset,n);
  };
  wx.getVideoInfo=o=>{videoProbes++;o.success(info);};
  wx.getImageInfo=o=>{posterProbes++;o.success({type:'jpeg'});};
  wx.compressVideo=o=>{compressions++;o.fail({});};
  t.mock.method(Date,'now',()=>1700000000000);
  t.mock.method(global,'setTimeout',(fn,delay,...args)=>{if(!delay)timers++;return clock(fn,delay,...args);});
  const v=await pickJournalMedia('video',()=>true,undefined,(text,poster)=>steps.push({text,poster,reads}));
  assert.deepEqual(e.options.sizeType,['original']);
  assert.equal(steps[0].poster,thumb);assert.equal(steps[0].reads,0);
  assert.ok(steps.some(s=>s.text.includes('校验视频')));
  assert.equal(reads,3*e.picked.size);assert.ok(timers<=11);
  assert.equal(videoProbes+posterProbes+compressions,0);
  assert.equal(v.media.duration,15);assert.notEqual(v.src,src);
  assert.deepEqual(e.files.get(v.src),e.files.get(src));
  assert.notEqual(v.media.poster,thumb);assert.deepEqual(e.files.get(v.media.poster),e.files.get(thumb));
});
test('a short oversized video previews while compressing and verifies the saved duration before insertion',async()=>{
  const e=prepare(),p=editor(),stat=e.f.statSync;
  e.f.statSync=path=>path===src?{size:32*1048576,isFile:()=>true}:stat(path);
  e.files.set(compressed,Buffer.from('....ftypisom smaller'));
  let finish,probes=0;
  const compressing=new Promise(resolve=>{wx.compressVideo=o=>{finish=o.success;resolve();};});
  wx.getVideoInfo=o=>{probes++;assert.equal(o.src,compressed);o.success({duration:15,width:1280,height:720});};
  const pending=p.importClip('video');
  await compressing;
  assert.equal(p.data.mediaPreview,thumb);
  assert.match(p.data.mediaProgress,/32.0 MB.*压缩/);
  assert.ok(!JSON.stringify(p.data.doc).includes(thumb));
  assert.equal(p.commits,undefined);
  finish({tempFilePath:compressed});
  await pending;
  assert.equal(p.data.mediaPicking,false);assert.equal(p.data.mediaPreview,'');
  assert.equal(p.commits,1);assert.equal(probes,1);
  const clip=p.data.doc.elements.find(item=>item.id===p.data.selectedId);
  assert.equal(clip.iw,1280);assert.deepEqual(e.files.get(clip.src),e.files.get(compressed));
  assert.ok(e.files.has(src));
});
test('cancelled picker cannot insert a late selection or dismiss a subsequent import',async()=>{
  const e=prepare(),p=editor(),pickers=[];
  wx.chooseMedia=o=>pickers.push(o);
  const first=p.importClip('video');
  p.cancelMediaImport();
  assert.equal(p.data.mediaPicking,false);
  const next=p.importClip('video');
  pickers[0].success({tempFiles:[e.picked]});await first;
  assert.equal(p.data.mediaPicking,true);assert.equal(p.commits,undefined);
  pickers[1].success({tempFiles:[e.picked]});await next;
  assert.equal(p.commits,1);assert.equal(p.data.mediaPicking,false);
});
test('cancelling a pending copy cleans only its target and never inserts temporary material',async()=>{
  const e=prepare(),p=editor(),before=JSON.stringify(p.data.doc);
  const copying=new Promise(resolve=>{e.f.copyFile=resolve;});
  const task=p.importClip('video'),o=await copying;
  p.cancelMediaImport();
  assert.equal(p.data.mediaPreview,'');assert.equal(p.data.mediaPicking,false);
  e.files.set(o.destPath,Buffer.from(e.files.get(src)));o.success({});
  await task;
  assert.equal(JSON.stringify(p.data.doc),before);
  assert.ok(e.files.has(src)&&e.files.has(thumb));
  assert.ok(!e.files.has(o.destPath)&&!e.files.has(o.destPath+'.copying'));
});
test('missing picker metadata uses a native probe and a missing poster never blocks a valid clip',async()=>{
  const e=prepare();delete e.picked.width;e.files.delete(thumb);
  let probes=0;
  wx.getVideoInfo=o=>{probes++;o.success(info);};
  const v=await pickJournalMedia('video',()=>true);
  assert.equal(probes,1);assert.equal(v.media.duration,15);assert.equal(v.media.poster,undefined);
  assert.ok(e.files.has(v.src));
});
test('a compression failure clears the thumbnail and explains how to retry without losing the original',async()=>{
  const e=prepare(),p=editor(),stat=e.f.statSync;
  e.f.statSync=path=>path===src?{size:27*1048576,isFile:()=>true}:stat(path);
  wx.compressVideo=o=>o.fail({errMsg:'compressVideo:fail codec error'});
  await p.importClip('video');
  assert.match(p.data.error,/压缩失败.*720p/);
  assert.equal(p.data.mediaPicking,false);assert.equal(p.data.mediaPreview,'');
  assert.equal(p.commits,undefined);assert.ok(e.files.has(src));
});
test('a native storage error offers a space check and clears pending video state',async()=>{
  const e=prepare(),p=editor();
  e.f.copyFile=o=>o.fail({errMsg:'copyFile:fail ENOSPC'});
  await p.importClip('video');
  assert.match(p.data.error,/存储空间不足/);assert.equal(p.data.mediaPicking,false);
  assert.ok(e.files.has(src));assert.equal(p.commits,undefined);
});
