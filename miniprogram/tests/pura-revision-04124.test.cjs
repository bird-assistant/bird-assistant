const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,build,host,tap}=require('./helpers/received-books.cjs');
function phone(){
 const env=environment();
 Object.assign(wx,{getWindowInfo:()=>({windowWidth:412,windowHeight:931,screenHeight:931}),getDeviceInfo:()=>({model:'Huawei Pura 70 Pro+'}),pageScrollTo(){},nextTick:fn=>fn(),showToast(){},arrayBufferToBase64:b=>Buffer.from(b).toString('base64')});
 const p=host('pages/identify');p._visible=true;return {p,...env};
}
test('original diagnostics distinguish failures without modifying data or echoing paths',async()=>{
 const {f,files,writes}=phone(),{originalHealth}=build('services/original-health');
 const before=[...files],path='/user/private-location.jpg';
 for(const [err,label] of [['ENOENT',/未找到/],['permission denied',/权限/],['timed out',/超时/],['bad path',/无法读取/]]){
  f.getFileInfo=o=>o.fail({errMsg:err+' '+path});
  const msg=await originalHealth(path);assert.match(msg,label);assert.ok(!msg.includes(path));
 }
 f.getFileInfo=o=>o.success({size:0});assert.match(await originalHealth(path),/空文件/);
 f.getFileInfo=o=>o.success({size:40000000});let request;
 f.readFile=o=>{request=o;o.success({});};
 wx.getImageInfo=o=>o.fail({errMsg:'decode failed'});assert.match(await originalHealth(path),/无法解码/);assert.equal(request.length,1);
 wx.getImageInfo=o=>o.success({});assert.match(await originalHealth(path),/页面显示失败/);
 assert.deepEqual([...files],before);assert.equal(writes.length,0);
});
test('capture and photo provenance survive storage validation and cannot imply a missing date',()=>{
 const {validStoredContext,observationContext}=build('services/observation-context');
 const input={observedDate:'2025-03-20',observedTime:'19:12',placeName:'湖边'};
 for(const timeSource of ['photo','capture']){
  assert.ok(validStoredContext({...observationContext(input),timeSource}));
  assert.ok(!validStoredContext({...observationContext({...input,observedDate:'',observedTime:''}),timeSource}));
 }
});
test('a second unconfirmed bird cannot inherit the first species or a private title',()=>{
 const {p}=phone(),a=p.addEvidence('/user/photo.jpg','photo','album');
 const analysis={kind:'photo',analysisId:'a',subjects:[1,2].map(rank=>({rank,candidates:[{name:'鸟'+rank,speciesId:'s'+rank,rank:1}]})),candidates:[]};
 a.analysis=analysis;p.setData({analysis});p.selectCandidate(1,1);p.changeName({detail:{value:'湖边的一对'}});p.chooseReviewTarget(tap('rank',2));
 assert.equal(p.draftObservation().target,2);assert.equal(p.draftObservation().species,null);assert.equal(p.draftObservation().speciesName,'待鉴定');
 p.selectCandidate(2,1);assert.equal(p.draftObservation().species,'s2');assert.equal(p.data.birdName,'湖边的一对');
 p.setData({latitude:'91',longitude:'116'});assert.equal(p.draftObservation(),null);assert.equal(p.data.contextOpen,true);
});
test('manual photo reanalysis does not mix old photo-only predictions into the new result',()=>{
 const {reconcilePhoto}=build('services/capture-review');
 const previous={kind:'photo',analysisId:'one',subjects:[{rank:1,state:'candidate',candidates:[{scoreType:'dongniao_confidence'}]}]};
 const next={kind:'photo',analysisId:'two',subjects:[]};
 assert.equal(reconcilePhoto(previous,next),next);
});
test('stop and timeout callbacks finalize a recording once and never after hide',()=>{
 const {p}=phone(),saved=[];p._videoAttempt=7;p.saveAlbum=a=>saved.push(a.path);
 p.finishVideo(7,'one.mp4');p.finishVideo(7,'duplicate.mp4');p._visible=false;p.finishVideo(8,'stale.mp4');
 assert.deepEqual(saved,['one.mp4']);assert.equal(p.data.assets.length,1);
});
test('wait group survives a partial write and retries without duplicating a successful frame',t=>{
 const {p}=phone();let index=0;
 t.mock.method(build('services/frame-cache'),'storeFrame',()=>{if(++index===2)throw Error('disk full');return '/user/'+index+'.jpg';});
 p.data.view='live';p._bufferFrames=[1,2,3].map(id=>({id:'f'+id,at:Date.now(),image:{}}));p._bufferResults=new Map();
 p.review();assert.equal(p._bufferFrames.length,3);assert.equal(p.data.assets.length,1);assert.ok(p.data.error);
 p.review();assert.equal(p._bufferFrames.length,0);assert.equal(p.data.assets.length,3);assert.equal(index,4);assert.equal(p.data.view,'review');
 assert.deepEqual(p.data.assets.map(a=>a.frameId),['f1','f2','f3']);assert.ok(p.data.assets.every(a=>a.evidenceKind==='sample-frame'));
});
