const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {build,environment,host,journal,rewrite}=require('./helpers/received-books.cjs');
const post=build('services/post-draft'),backup=build('field/services/local-backup'),notes=build('services/field-notes');
const media=build('services/post-media'),repository=build('services/repository'),places=build('services/saved-places');
const cloud=build('field/services/account-backup'),transport=build('field/services/editable-sync');
const comm=build('services/community'),network=build('services/vision-network');
const owner='bird_'+'a'.repeat(32),addr='https://example.invalid',id='arc_'+'b'.repeat(32);
const tick=()=>new Promise(r=>setImmediate(r));
function prepare(){
  const e=environment();
  wx.removeStorageSync=k=>e.store.delete(k);
  wx.base64ToArrayBuffer=s=>Uint8Array.from(Buffer.from(s,'base64')).buffer;
  wx.arrayBufferToBase64=b=>Buffer.from(b).toString('base64');
  e.f.copyFile=({srcPath,destPath,success})=>{e.files.set(destPath,Buffer.from(e.files.get(srcPath)));success();};
  return e;
}
async function seed(e){
  const d=post.newPostDraft();d.title='原稿';d.body='尚未发帖';
  d.images=[media.postImage('/user/photo.jpg')];
  await post.savePostDraft(d);
  build('services/journal-storage').saveJournalState(journal(),build('services/journal-storage').editorHistory([],[]));
  const n=notes.blankFieldNote();notes.saveFieldNote(n.id,{...n,body:'夜观笔记'},0);
  places.savePlace({name:'水边',address:'收藏',latitude:40,longitude:116.3});
  const analysis={kind:'photo',state:'unknown',analysisId:'result-a',model:{name:'field',backend:'local'},
    reason:'small',subjects:[],candidates:[],frameContext:{sessionId:'private-session'}};
  repository.localRepository().save({source:'album',birdName:'待复核',notes:'夜间',imagePath:'/user/photo.jpg',analysis});
}
const clear=e=>{e.store.clear();e.files.clear();e.dirs.clear();e.dirs.add('/user');};
const options=()=>({includePosts:true,observationIds:repository.localRepository().list().map(o=>o.id)});
const books=()=>build('services/journal-model').readJournals().map(d=>d.id);
function check(e){
  const draft=post.readPostDrafts()[0];
  assert.equal(draft.body,'尚未发帖');
  assert.equal(e.files.get(draft.images[0].path).toString(),'original photo fixture bytes');
  assert.equal(notes.readFieldNotes()[0].body,'夜观笔记');
  assert.equal(places.readSavedPlaces()[0].name,'水边');
  assert.equal(books().length,1);
  const row=repository.localRepository().list()[0];assert.equal(row.analysis.analysisId,'result-a');assert.equal(row.analysis.frameContext,undefined);
}
test('0.4.139 • KV clear, private export, verified restore after full wipe and same-ID copy',async()=>{
  const e=prepare();await seed(e);e.store.clear();
  assert.equal(post.readPostDrafts().length,1);
  const result=await backup.exportLocalBackup(books(),options());
  const bytes=e.files.get(result.path);assert.equal(bytes.includes(Buffer.from('private-session')),false);
  assert.equal(result.info.posts,1);assert.equal(result.info.observations,1);
  assert.equal((await backup.exportLocalBackup([])).info.posts,undefined);
  clear(e);const file='/external';e.files.set(file,bytes);
  await assert.rejects(backup.restoreLocalBackup(file,{restoreObservations:true}),/确认恢复私人帖子/);
  await backup.restoreLocalBackup(file,{restoreObservations:true,restorePosts:true});check(e);
  await backup.restoreLocalBackup(file,{restoreObservations:true,restorePosts:true});
  assert.equal(new Set(post.readPostDrafts().map(d=>d.id)).size,2);
  for(const d of post.readPostDrafts())await post.deletePostDraft(d.id);
  e.store.clear();assert.equal(post.readPostDrafts().length,0);
});
test('0.4.139 • reject missing, redirected and damaged media before committing a draft',async()=>{
  const e=prepare();await seed(e);
  const file=(await backup.exportLocalBackup(books(),options())).path;
  const original=Buffer.from(e.files.get(file));
  rewrite(e,file,m=>{m.posts[0].images[0].path='/user/unrelated.jpg';});
  assert.throws(()=>backup.inspectLocalBackup(file),/素材引用/);
  e.files.set(file,original);original[original.length-1]^=1;
  await assert.rejects(backup.restoreLocalBackup(file,{restoreObservations:true,restorePosts:true}),/校验/);
  assert.equal(post.readPostDrafts().length,1);
  e.files.delete(post.readPostDrafts()[0].images[0].path);
  await assert.rejects(backup.exportLocalBackup([],options()),/素材读取失败/);
});
test('0.4.139 • automatic checks need opt-in, foreground Wi-Fi, current owner/head, changes and no collection shrink',async t=>{
  const e=prepare();await seed(e);comm.setSession(true);
  let requests=0,networkType='wifi',active=owner,received=[],head=null;
  wx.getNetworkType=({success})=>success({networkType});
  t.mock.method(network,'businessOrigin',()=>addr);
  t.mock.method(transport,'accountRequest',async(scope,url,method,body)=>{
    requests++;
    if(url.endsWith('/account'))return {id:active,profile:{nickname:'a'}};
    if(method==='GET'&&!url.includes('/part/'))return {version:1,items:head?[head]:[],owner:active};
    assert.equal(scope.owner,owner);
    if(method==='GET')return {position:0,data:received[0]};
    if(method==='PUT'){received.push(body.data);return {position:received.length-1};}
    if(url.endsWith('/complete'))return head;
    head={id,created:new Date().toISOString(),...body};return {id};
  });
  await cloud.checkAutomatically(()=>true);assert.equal(requests,0);
  const dir=await cloud.directory();await cloud.upload(dir,true);assert.equal(received.length,1);
  const key='bird-assistant.account-backup.v1';
  const count=requests;
  await cloud.checkAutomatically(()=>true);assert.equal(requests,count);
  e.store.get(key).lastCheck=0;networkType='4g';await cloud.checkAutomatically(()=>true);assert.equal(requests,count);
  networkType='wifi';await cloud.checkAutomatically(()=>false);assert.equal(requests,count);
  active='bird_'+'c'.repeat(32);await cloud.checkAutomatically(()=>true);assert.equal(received.length,1);
  active=owner;await cloud.checkAutomatically(()=>true);assert.equal(received.length,1);
  await assert.rejects(cloud.upload(dir,true,{automatic:true}),/云端版本/);
  await post.deletePostDraft(post.readPostDrafts()[0].id);
  await assert.rejects(cloud.upload(await cloud.directory(),true,{automatic:true}),/数量减少/);
  assert.equal(received.length,1);
  clear(e);comm.setSession(true);
  const fresh=await cloud.directory();const f=await cloud.download(fresh.scope,head);
  assert.equal(books().length,0);assert.equal(f.info.posts,1);
  await backup.restoreLocalBackup(f.path,{restorePosts:true,restoreObservations:true});check(e);
  cloud.removeTransfer(f.path);assert.equal(e.files.has(f.path),false);
  comm.setSession(false);await assert.rejects(cloud.download(fresh.scope,head),/账号/);
});
test('0.4.139 • message covers reauthorize on entry, release on hide and reject stale responses',async t=>{
  prepare();const p=host('journal/collection'),pending=[];let released=0;
  t.mock.method(comm,'chatThumbnail',mid=>new Promise(resolve=>pending.push({mid,resolve})));
  const ref={source:'message',id:'msg1',index:0,title:'冬日来客',at:'2026-12-21'};
  Object.assign(p,{_active:true,_private:new Map(),_covers:new Map(),_requested:new Set(),_revision:comm.sessionRevision(),_refs:[ref]});
  p.project();assert.equal(pending[0].mid,ref.id);
  const picture={path:'/tmp/thumb.jpg',release:()=>released++};
  pending[0].resolve(picture);await tick();assert.equal(p.data.items[0].cover,picture.path);
  p.onHide();assert.equal(released,1);
  p._active=true;p.project();p.onHide();pending[1].resolve(picture);await tick();assert.equal(released,2);
  assert.deepEqual(p.data.items,[]);
});
test('0.4.139 • custom refresher is independent of the native slot and zoom/pan have no native button overlays',()=>{
  const source=file=>fs.readFileSync(path.resolve(__dirname,'../miniprogram/'+file),'utf8');
  const feed=source('pages/community/index.wxml'),studio=source('journal/editor/index.wxml');
  assert.ok(feed.indexOf('class="pull-refresh')<feed.indexOf('<scroll-view class="forum-scroll'));
  assert.doesNotMatch(feed,/slot="refresher"/);
  assert.match(source('pages/community/index.wxss'),/\.pull-refresh\{position:fixed/);
  for(const name of ['editor-overview','editor-pan']){
    assert.match(studio,new RegExp('<view aria-role="button"[^<]*class="'+name));
    assert.doesNotMatch(studio,new RegExp('<button [^<]*class="'+name));
  }
  assert.equal((studio.match(/catchtap="toggleOverview"/g)||[]).length,1);
  assert.doesNotMatch(source('pages/profile/index.wxml'),/data-kind="observations" disabled/);
  const p=host('pages/profile');p.data.observationActivity={streak:0};
  assert.doesNotMatch(p.onShareAppMessage({target:{dataset:{kind:'observations'}}}).title,/连续/);
});
test('0.4.139 • missing notes require review and a matching prior snapshot, while trash stays untouched',()=>{
  const e=prepare(),archive=build('field/services/notes-backup'),protectedData=build('services/protected-local-data');
  const n=notes.blankFieldNote();notes.saveFieldNote(n.id,{...n,body:'记得水边的鸟'},0);
  protectedData.commitProtectedData({notes:{version:1,items:[]}});
  e.store.clear();
  assert.equal(notes.readFieldNotes().length,0);
  const lost=archive.recoverableNotes();assert.equal(lost.length,1);
  assert.throws(()=>archive.restoreMissingNotes([{...lost[0],body:'伪造'}]),/变化/);
  archive.restoreMissingNotes(lost);assert.equal(notes.readFieldNotes()[0].body,'记得水边的鸟');
  notes.trashFieldNote(n.id,1);assert.deepEqual(archive.recoverableNotes(),[]);
});
test('0.4.139 • adding the post shelf at startup must preserve the last old note copy for opt-in recovery',()=>{
  const e=prepare(),archive=build('field/services/notes-backup'),vault=build('services/protected-local-data');
  const n=notes.blankFieldNote();notes.saveFieldNote(n.id,{...n,body:'旧版笔记'},0);
  vault.commitProtectedData({notes:{version:1,items:[]}});
  e.store.clear();
  e.store.set(post.POST_DRAFTS_KEY,{version:3,items:[],lastId:''});
  vault.migrateProtectedCollections({posts:post.validPostShelf});
  vault.commitProtectedData({places:{version:1,items:[]}});
  assert.equal(notes.readFieldNotes().length,0);
  e.store.clear();
  const saved=archive.recoverableNotes();assert.equal(saved.length,1);
  archive.restoreMissingNotes(saved);assert.equal(notes.readFieldNotes()[0].body,'旧版笔记');
  notes.trashFieldNote(n.id,1);assert.equal(archive.recoverableNotes().length,0);
});
