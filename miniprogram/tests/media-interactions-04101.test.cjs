const {test}=require('node:test'),assert=require('node:assert/strict');
const H=require('./helpers/originals.cjs');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const {acceptPickedMedia}=require('../.test-build/services/media-import.js');
const tap=id=>({currentTarget:{dataset:{id}}});
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function page(){
 H.setup();let definition;global.Page=v=>definition=v;
 const file=require.resolve('../.test-build/pages/identify/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();}};
 for(const[k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 return registerPage(p);
}
const analysis={analysisId:'review-photo',kind:'photo',state:'candidate',reason:'controlled',subjects:[{rank:1,box:{x1:.1,y1:.1,x2:.7,y2:.8},state:'candidate',reason:'controlled',candidates:[{rank:1,name:'待复核候选',speciesId:'fixture',scoreType:'relative_similarity',scoreText:'候选'}]}],candidates:[],model:{name:'controlled',backend:'fixture'},example:false};
test('removing the only imported photo removes its candidates and expanded context',()=>{
 const p=page(),a=p.addEvidence('first.jpg','photo','album');a.analysis=structuredClone(analysis);p.activateEvidence(a.id);p.data.contextOpen=true;p.data.writingOpen=true;
 assert.equal(p.data.reviewSubjects.length,1);p.removeEvidence(tap(a.id));
 assert.equal(p.data.assets.length,0);assert.equal(p.data.analysis,null);assert.equal(p.data.activeSubject,null);assert.deepEqual(p.data.reviewSubjects,[]);assert.equal(p.data.contextOpen,false);assert.equal(p.data.writingOpen,false);
});
test('removing the active photo advances to the remaining audio without inheriting the old photo result',()=>{
 const p=page(),photo=p.addEvidence('first.jpg','photo','album'),audio=p.addEvidence('song.wav','audio','album');p.changeNotes({detail:{value:'声音来自另一段录音'}});p.activateEvidence(photo.id);photo.analysis=structuredClone(analysis);p.activateEvidence(photo.id);
 p.removeEvidence(tap(photo.id));assert.equal(p.data.currentId,audio.id);assert.equal(p.data.imagePath,audio.path);assert.equal(p.data.notes,'声音来自另一段录音');assert.equal(p.data.analysis,null);assert.deepEqual(p.data.reviewSubjects,[]);p.selectEvidence(tap(audio.id));assert.equal(p.data.mediaKind,'audio');assert.equal(p.data.imagePath,'song.wav');assert.equal(p.data.notes,'声音来自另一段录音');
});
test('removing a background material preserves the selected photo and unsaved note',()=>{
 const p=page(),old=p.addEvidence('old.jpg','photo','album'),current=p.addEvidence('current.jpg','photo','album');p.changeNotes({detail:{value:'保留我写的文字'}});p.removeEvidence(tap(old.id));assert.equal(p.data.currentId,current.id);assert.equal(p.data.notes,'保留我写的文字');assert.equal(p.data.assets[0].notes,'保留我写的文字');
});
test('a silent image decoder settles so importing can recover and retain existing materials',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const p=page();p.addEvidence('kept.wav','audio','album');global.wx.getImageInfo=()=>{};p.data.picking=true;p._pickToken=7;let finished=false;const work=p.receiveFiles([{path:'stalled.jpg',kind:'photo'}],7).then(()=>finished=true);
 await flush();t.mock.timers.tick(10000);await flush();assert.equal(finished,true,'a stalled native decoder must not leave the picker busy');await work;assert.equal(p.data.picking,false);assert.deepEqual(p.data.assets.map(a=>a.path),['kept.wav']);
});
test('a late image callback after the validation deadline cannot add a stale file',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});H.setup();let decode,finished=false,result;global.wx.getImageInfo=o=>decode=o;
 const work=acceptPickedMedia([{path:'late.jpg',kind:'photo'}]).then(v=>{finished=true;result=v;});await flush();t.mock.timers.tick(10000);await flush();assert.equal(finished,true);decode.success({width:100,height:100});await work;assert.deepEqual(result,[]);
});
test('a silent video decoder settles and rejects the unreadable clip',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});H.setup();global.wx.getVideoInfo=()=>{};let finished=false,result;const work=acceptPickedMedia([{path:'stalled.mp4',kind:'video'}]).then(v=>{finished=true;result=v;});await flush();t.mock.timers.tick(10000);await flush();assert.equal(finished,true);await work;assert.deepEqual(result,[]);
});
test('a silent audio file read settles and does not add an unvalidated recording',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const e=H.setup();e.fs.getFileInfo=o=>o.success({size:128});e.fs.readFile=()=>{};let finished=false,result;const work=acceptPickedMedia([{path:'stalled.wav',kind:'audio'}]).then(v=>{finished=true;result=v;});await flush();t.mock.timers.tick(10000);await flush();assert.equal(finished,true);await work;assert.deepEqual(result,[]);
});
test('videos stay private materials and cannot be mistaken for completed recognition',async()=>{
 const p=page(),video=p.addEvidence('clip.mp4','video','album');p.toggleImportEvidence(tap(video.id));assert.equal(video.selected,false);assert.match(p.data.error,/视频.*私人保留/);await p.analyse();assert.equal(p.data.analysis,null);assert.equal(p.data.analyzing,false);assert.match(p.data.error,/视频.*私人保留/);
});
for(const kind of ['throw','promise'])test('audio picker '+kind+' failure recovers without losing existing material',async()=>{
 const p=page();p.addEvidence('kept.wav','audio','album');p.data.importKind='audio';wx.chooseMessageFile=()=>{if(kind==='throw')throw Error('bridge unavailable');return Promise.reject(Error('bridge rejected'));};p.chooseFiles();await flush();assert.equal(p.data.picking,false);assert.match(p.data.error,/音频文件选择未完成/);assert.deepEqual(p.data.assets.map(a=>a.path),['kept.wav']);
});
