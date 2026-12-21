const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,host,build,tap,fresh}=require('./helpers/received-books.cjs');
const repo=()=>build('services/repository').localRepository();
function setup(){
 const e=environment(),p=host('field/notes'),seen=[];
 p.create();
 wx.chooseMedia=o=>{seen.push('pick');assert.deepEqual(o.mediaType,['video']);o.success({tempFiles:[{fileType:'video',tempFilePath:'wxfile://tmp/demo.mp4'}]})};
 wx.getVideoInfo=o=>{seen.push('validate');o.success({width:360,height:640,duration:3})};
 e.f.saveFile=o=>{seen.push('save');o.success({savedFilePath:'/user/video.mp4'})};
 wx.previewMedia=o=>{seen.push(o.sources);o.success({})};
 return {e,p,seen};
}
test('video survives reload, editing and unlinking a local note with no network or location',async()=>{
 const {p,seen}=setup();p.data.note.body='水面';p.data.dirty=true;
 await p.noteVideo();
 assert.ok(p.data.linkedVideo,p.data.videoNotice);const entries=repo().list();assert.equal(entries.length,1);
 const o=entries[0];assert.equal(o.visibility,'private');assert.equal(o.sync,'local-only');assert.equal(o.notes,'');assert.equal(o.mediaKind,'video');
 const saved=build('services/field-notes').readFieldNotes()[0];assert.equal(saved.body,'水面');assert.equal(saved.observationId,o.id);
 const q=host('field/notes');q.reload();q.open(tap('id',saved.id));await q.noteVideo();
 assert.deepEqual(seen,['pick','validate','save',[{url:'/user/video.mp4',type:'video'}]]);
 q.link(tap('id',''));assert.equal(q.data.linkedVideo,false);assert.equal(repo().list().length,1);
 assert.equal(build('services/field-notes').readFieldNotes()[0].observationId,'');
});
test('dismissing the picker, closing a page and switching notes never write a late selection',async()=>{
 for(const leave of ['cancel','close','switch']){
  const {p,seen}=setup();let picker;wx.chooseMedia=o=>{picker=o};
  const work=p.noteVideo();await p.noteVideo();
  if(leave==='cancel')picker.fail({errMsg:'chooseMedia:fail cancel'});
  else{if(leave==='close')p.onUnload();else p.create();picker.success({tempFiles:[{tempFilePath:'wxfile://tmp/demo.mp4'}]});}
  await work;assert.equal(repo().list().length,0);assert.deepEqual(seen,[]);assert.equal(p.data.note.observationId,'');
 }
});
test('rejected selection or invalid duration does not create a local observation',async()=>{
 const {p,seen}=setup();
 wx.getVideoInfo=o=>o.success({duration:0,width:12,height:6});await p.noteVideo();
 assert.match(p.data.videoNotice,/无效/);
 wx.chooseMedia=o=>o.success({tempFiles:[{tempFilePath:'https://evil.invalid/media'}]});await p.noteVideo();
 assert.match(p.data.videoNotice,/本机/);assert.deepEqual(seen,['pick']);assert.equal(repo().list().length,0);
});
test('a failed observation write retries the retained file without repicking or duplicating the clip',async t=>{
 const {p,seen}=setup(),vault=build('services/protected-local-data');
 const stub=t.mock.method(vault,'commitProtectedData',()=>{throw Error('不足')});
 await p.noteVideo();assert.equal(p.data.videoRetry,true);assert.equal(repo().list().length,0);
 stub.mock.restore();await p.noteVideo();assert.ok(p.data.linkedVideo);
 assert.deepEqual(seen,['pick','validate','save']);assert.equal(repo().list().length,1);
});
test('the film camera artwork is an actual icon and a returned map does not replay an entrance',()=>{
 const icons=build('services/rendered-icons');
 assert.equal(icons.renderedIconSource('video'),'/assets/icons/video.png');assert.notEqual(icons.renderedIconStyle('video'),icons.renderedIconStyle('more'));
 environment();let definition;global.Component=d=>definition=d;fresh('travel/components/field-map/index');
 const show=definition.pageLifetimes.show;
 const p=host('travel/components/field-map',true);p.data._rowsOwner=build('services/community').sessionRevision();
 p.data.listOpen=true;p.data.selected=[{id:'stays'}];
 for(const fn of ['renderClusters','resumeFinder','centerMap','watchViewport','refreshPreview'])p[fn]=()=>{};
 p.suspend();assert.equal(p.data.nativeActive,false);
 show.call(p);assert.equal(p.data.restoredSheet,true);assert.equal(p.data.selected[0].id,'stays');
 p.closeList();assert.equal(p.data.restoredSheet,false);
});
test('third and subsequent rotating snapshot writes on EEXIST still protect the last good slot after interruption',()=>{
 const e=environment(),vault=build('services/protected-local-data');
 for(let i=1;i<=9;i++)vault.commitProtectedData({places:[i]});
 const read=()=>vault.readProtectedData('places',Array.isArray);
 assert.deepEqual(read(),[9]);const old=e.f.writeFileSync;
 e.f.writeFileSync=(p,b)=>{if(p.endsWith('records-0.json'))return old(p,'truncated');return old(p,b)};
 assert.throws(()=>vault.commitProtectedData({places:[10]}),/本地资料保存失败/);
 assert.deepEqual(read(),[9]);assert.deepEqual(e.store.get('bird-assistant.saved-places.v1'),[9]);
 e.f.writeFileSync=old;e.fail.rename=true;
 assert.throws(()=>vault.commitProtectedData({places:[11]}),/本地资料保存失败/);assert.deepEqual(read(),[9]);
});
