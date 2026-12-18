const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,host,tap}=require('./helpers/received-books.cjs');
function camera(){environment();const p=host('pages/identify');p._visible=true;p.stopVision=()=>{};p.stopCaptureBuffer=()=>{};return p;}
test('field recording displays real elapsed time, the native limit, and retains exactly one stopped clip',t=>{
 const p=camera(),events={},clips=[];let options;
 wx.getRecorderManager=()=>({onStart:f=>events.start=f,onStop:f=>events.stop=f,onError:f=>events.error=f,start:o=>options=o,stop:()=>{}});
 p.addEvidence=(...args)=>clips.push(args);t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
 p.recordAudio();assert.equal(options.duration,60000);assert.equal(options.format,'mp3');assert.equal(p.data.audioPhase,'starting');
 t.mock.timers.tick(4000);assert.equal(p.data.audioSeconds,0);events.start();t.mock.timers.tick(5000);assert.equal(p.data.audioSeconds,5);
 p.recordAudio();assert.equal(p.data.audioPhase,'stopping');t.mock.timers.tick(3000);assert.equal(p.data.audioSeconds,5);
 events.stop({tempFilePath:'/user/bird.mp3',duration:5100});assert.equal(clips.length,1);assert.equal(clips[0][4].duration,5.1);assert.equal(p.data.audioRecording,false);
 p.recordAudio();events.start();t.mock.timers.tick(1000);p.cancelAudio();events.stop({tempFilePath:'/user/cancelled.mp3',duration:1200});assert.equal(clips.length,1);
 p.recordAudio();events.start();p.releaseCapture();const seconds=p.data.audioSeconds;t.mock.timers.tick(70000);events.stop({tempFilePath:'/user/late.mp3',duration:60000});assert.equal(p.data.audioSeconds,seconds);assert.equal(clips.length,1);
});
test('removing the last camera tray item clears its receipt without deleting a stored original; stale receipts cannot reopen review',()=>{
 const p=camera();let reviews=0;p.review=()=>reviews++;p.refreshImportSelection=()=>{};p._contextRevision=0;
 p.data.assets=[{id:'shutter',path:'/user/photo.jpg',kind:'photo',source:'camera'}];p.data.captureCard={id:'shutter',path:'/user/photo.jpg',title:'stored',status:'saved'};p.removeEvidence(tap('id','shutter'));
 assert.equal(p.data.captureCard,null);assert.equal(p.data.assets.length,0);
 p.data.captureCard={id:'gone'};p.reviewCapture();assert.equal(reviews,0);assert.equal(p.data.captureCard,null);
});
