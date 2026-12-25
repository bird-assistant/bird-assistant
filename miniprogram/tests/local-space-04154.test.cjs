require('./helpers/app-dialog-host.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const load=name=>require('../.test-build/'+name+'.js');
const space=load('services/local-space'),session=load('services/community'),net=load('services/vision-network');
const model=load('services/journal-model'),storage=load('services/journal-storage'),shelf=load('services/journal-shelf');
const notes=load('services/field-notes'),places=load('services/saved-places'),repository=load('services/repository');
const drafts=load('services/post-draft'),recovery=load('services/journal-recovery'),map=load('services/map-view');
const backup=load('field/services/account-backup'),cache=load('personal/services/preview-cache');
const vault=load('services/protected-local-data');
const a='bird_'+'a'.repeat(32),b='bird_'+'b'.repeat(32),origin='https://fixed.example.org:8080';
const ticket='bird-assistant.space.v1',binding='bird-assistant.original-owner.v1',consent='bird-assistant.account-backup.v1';
const history={past:[],future:[],selected:''};
function device(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'yuji-space-')),kv=new Map(),calls=[],restarts=[];
  const api={...fs,mkdirSync:(folder,recurse)=>fs.mkdirSync(folder,{recursive:recurse})};
  const d={root,kv,calls,restarts,api,id:a,origin};
  global.wx={env:{USER_DATA_PATH:root},getFileSystemManager:()=>api,getExtConfigSync:()=>({visionOrigin:d.origin}),
    setStorageSync:(k,v)=>kv.set(k,structuredClone(v)),getStorageSync:k=>structuredClone(kv.get(k)??''),
    getStorageInfoSync:()=>({keys:Array.from(kv.keys())}),removeStorageSync:k=>kv.delete(k),
    setNavigationBarTitle(){},restartMiniProgram:q=>restarts.push(q.path),showModal:q=>q.success({confirm:true}),
    login:q=>q.success({code:'fresh'}),request:q=>{
      calls.push(q.url);
      if(q.url.endsWith('/auth/wechat'))return q.success({statusCode:200,data:{access_token:'fixture',expires_in:600}});
      if(q.url.endsWith('/community/account'))return q.success({statusCode:200,data:{id:d.id,profile:{nickname:'Test'}}});
      throw Error('Unexpected transmission');
    }};
  net.forgetConnection();space.openLocalSpace(origin);
  t.after(()=>{fs.rmSync(root,{recursive:true,force:true});net.forgetConnection();});
  return d;
}
function signIn(id=a,server=origin){
  space.stageSignIn(id,server);session.setSession(true);space.lockLocalSpace();
  assert.equal(session.sessionState(),'out');space.openLocalSpace(server);
  assert.equal(session.sessionState(),'active');assert.equal(space.currentOwner(),id);
}
function guest(){session.setSession(false);assert.equal(space.currentOwner(),'');space.openLocalSpace(origin);}
function addNote(body){notes.saveFieldNote('same-id',{title:'Private',body,tags:[],observationId:'',pinned:false},0);}
function addJournal(title){const doc=model.makeJournal([],title);storage.saveJournalState(doc,history);return doc;}
function accountPage(){
  let definition;global.Page=p=>definition=p;
  const route=require.resolve('../.test-build/field/social/index.js');delete require.cache[route];require(route);
  const p={...definition,data:structuredClone(definition.data),setData(delta){Object.assign(this.data,delta);}};
  p.onLoad({screen:'account'});p._visible=true;return p;
}
test('upgrade never grants a guest or the next login access to an unassigned library',t=>{
  const {kv,root}=device(t),old=model.makeJournal([],'Unassigned');
  kv.set(model.JOURNAL_KEY,[old]);kv.set(space.sessionKey,'active');kv.set(consent,{owner:a});
  space.openLocalSpace(origin);
  assert.equal(session.sessionState(),'out');assert.deepEqual(model.readJournals(),[]);assert.equal(space.legacyAvailable(),false);
  assert.throws(()=>addNote('guest'),/登录/);assert.deepEqual(fs.readdirSync(root),[]);
  signIn();assert.deepEqual(model.readJournals(),[]);assert.equal(space.legacyAvailable(),true);
  assert.equal(space.spaceStorage.getStorageSync(consent),'');assert.deepEqual(kv.get(model.JOURNAL_KEY),[old]);
});
test('two IDs on one device isolate all six collections, drafts, map, profile, gallery and owner-only cache eviction',async t=>{
  const {kv,calls}=device(t);signIn();
  const root=space.userRoot(),doc=addJournal('A');
  const thumbnail=root+'/journal-previews/cover-a.jpg';fs.mkdirSync(path.dirname(thumbnail),{recursive:true});fs.writeFileSync(thumbnail,'A');
  addNote('A');places.savePlace({name:'private',address:'lake',latitude:39.99,longitude:116.31});
  const repo=repository.localRepository();repo.saveProfile({name:'A',avatar:'user'});repo.save({source:'camera',imagePath:root+'/asset.jpg',birdName:'Heron',notes:'A'});
  vault.commitProtectedData({folders:{version:1,items:[{id:'A'}]}});
  await drafts.savePostDraft({...drafts.newPostDraft(),body:'For A'});
  recovery.saveJournalRecovery(doc,history);map.saveMapView({latitude:40,longitude:116,scale:11});
  assert.equal(map.readMapView().scale,11);assert.equal(shelf.readJournalPreview(doc.id).title,'A');
  assert.equal(drafts.readPostDrafts()[0].body,'For A');assert.ok(fs.existsSync(vault.protectedDirectory()));
  const keys=Array.from(kv.keys()).filter(k=>k.includes(a));assert.ok(keys.length>=6);
  function empty(){
    assert.equal(notes.readFieldNotes().length,0);assert.equal(places.readSavedPlaces().length,0);
    assert.equal(model.readJournals().length,0);assert.deepEqual(repo.list(),[]);assert.notEqual(repo.profile().name,'A');
    assert.deepEqual(drafts.readPostDrafts(),[]);assert.equal(shelf.readJournalPreview(doc.id),null);
    assert.equal(recovery.pendingJournalRecovery(doc.id),false);assert.equal(map.readMapView(),null);
    assert.ok(!vault.readProtectedData('folders',()=>true));assert.deepEqual(vault.localNoteCopies(),[]);
    assert.equal(space.spaceStorage.getStorageInfoSync().keys.some(k=>k.includes(a)),false);
  }
  guest();empty();signIn(b);empty();assert.notEqual(space.userRoot(),root);
  addNote('B');addJournal('B');cache.clearPreviewCache();assert.ok(fs.existsSync(thumbnail));
  assert.throws(()=>space.spaceStorage.getStorageSync(keys[0]));
  guest();signIn();space.openLocalSpace(origin);
  assert.equal(model.readJournals()[0].title,'A');assert.equal(notes.readFieldNotes()[0].body,'A');
  assert.equal(places.readSavedPlaces()[0].name,'private');assert.equal(repo.list()[0].notes,'A');
  assert.equal(drafts.readPostDrafts()[0].body,'For A');assert.ok(recovery.pendingJournalRecovery(doc.id));
  assert.equal(vault.readProtectedData('folders',()=>true).items[0].id,'A');
  assert.equal(map.readMapView(),null);assert.equal(calls.length,0);
});
test('linking the old library is explicit, local, owner-exclusive and switches without replacing either collection',t=>{
  const {kv,root}=device(t),old=model.makeJournal([],'Original');
  kv.set(model.JOURNAL_KEY,[old]);kv.set(consent,{owner:a});signIn();addJournal('New');
  space.switchLibrary();assert.equal(space.privateSpace(),false);space.openLocalSpace(origin);
  assert.equal(space.userRoot(),root);assert.equal(space.legacySelected(),true);
  assert.equal(model.readJournals()[0].title,'Original');assert.equal(space.spaceStorage.getStorageSync(consent),'');
  assert.equal(space.spaceStorage.getStorageInfoSync().keys.some(k=>k.includes(a)),false);
  space.switchLibrary();space.openLocalSpace(origin);assert.equal(model.readJournals()[0].title,'New');
  guest();kv.delete(binding);signIn(b);
  assert.equal(space.legacyAvailable(),false);assert.throws(()=>space.switchLibrary());assert.deepEqual(model.readJournals(),[]);
  guest();signIn();space.switchLibrary();space.openLocalSpace(origin);assert.equal(model.readJournals()[0].title,'Original');
});
test('unreadable bindings and inconsistent ownership never fall back to old originals',t=>{
  const {root,kv}=device(t);signIn();kv.set(model.JOURNAL_KEY,[model.makeJournal([],'old')]);
  const dir=root+'/bird-assistant-originals';fs.mkdirSync(dir);const file=dir+'/owner-v1.json';
  fs.writeFileSync(file,'invalid');assert.throws(()=>space.switchLibrary());
  fs.writeFileSync(file,JSON.stringify({id:a,origin}));kv.set(binding,{id:b,origin});assert.throws(()=>space.switchLibrary());
  kv.set(ticket,{id:a,origin,legacy:true});space.openLocalSpace(origin);
  assert.equal(space.privateSpace(),false);assert.deepEqual(model.readJournals(),[]);
});
test('same ID on a different server cannot reuse an offline workspace or its snapshots',t=>{
  device(t);signIn();addNote('original');const other='https://other.example.org';
  space.openLocalSpace(other);assert.equal(session.sessionState(),'out');assert.deepEqual(notes.readFieldNotes(),[]);
  signIn(a,other);assert.deepEqual(notes.readFieldNotes(),[]);assert.throws(()=>space.checkOwner(a,origin));
  guest();signIn();assert.equal(notes.readFieldNotes()[0].body,'original');
});
test('a failed account ticket write or readback cannot silently complete a login',t=>{
  const {kv}=device(t);kv.set(space.sessionKey,'active');
  assert.throws(()=>space.stageSignIn('../bird_bad',origin));
  const write=wx.setStorageSync;wx.setStorageSync=(k,v)=>{if(k!==ticket)write(k,v);};
  assert.throws(()=>space.stageSignIn(a,origin));space.openLocalSpace(origin);assert.equal(session.sessionState(),'out');
  wx.setStorageSync=(k,v)=>{if(k===ticket)throw Error('quota');write(k,v);};
  assert.throws(()=>space.stageSignIn(b,origin),/quota/);assert.equal(kv.get(space.sessionKey),'out');
});
test('a logout with storage full locks late writes, invalidates the offline key and leaves originals intact',t=>{
  const {kv}=device(t);signIn();addNote('saved');
  const write=wx.setStorageSync;wx.setStorageSync=()=>{throw Error('quota');};
  assert.throws(()=>session.setSession(false),/quota/);assert.equal(session.sessionState(),'out');assert.ok(!kv.has(ticket));
  assert.throws(()=>addNote('late'));assert.throws(()=>space.spaceStorage.setStorageSync('late',true));
  space.openLocalSpace(origin);assert.equal(space.privateSpace(),false);
  wx.setStorageSync=write;signIn();assert.equal(notes.readFieldNotes()[0].body,'saved');
});
test('a wrong server identity cannot start sync or submit a private payload',async t=>{
  const d=device(t);signIn();addNote('retained');d.id=b;
  assert.throws(()=>backup.assertAccount({origin,owner:b,revision:session.sessionRevision()}));
  await assert.rejects(session.api(session.community+'/account','PUT',{nickname:'private'}),/归属/);
  assert.equal(d.calls.length,2);assert.ok(d.calls[1].endsWith('/community/account'));
  assert.equal(d.restarts.length,1);assert.equal(session.sessionState(),'out');
  assert.deepEqual(notes.readFieldNotes(),[]);assert.throws(()=>addNote('late'));
  space.openLocalSpace(origin);assert.equal(space.currentOwner(),'');
  signIn(b);assert.deepEqual(notes.readFieldNotes(),[]);guest();signIn(a);
  assert.equal(notes.readFieldNotes()[0].body,'retained');
});
test('network errors and malformed identity replies pause sync without evicting the offline account',async t=>{
  const d=device(t);signIn();addNote('offline');d.id='invalid';
  await assert.rejects(net.connectBusiness(),/归属/);
  wx.request=q=>q.fail({errMsg:'offline'});
  await assert.rejects(net.connectBusiness());
  assert.equal(space.currentOwner(),a);assert.equal(d.restarts.length,0);
  assert.equal(notes.readFieldNotes()[0].body,'offline');
});
test('logout revokes backup in both libraries of this owner and preserves the other owner',t=>{
  const {kv}=device(t);kv.set(model.JOURNAL_KEY,[model.makeJournal([],'old')]);
  signIn(b);guest();signIn();space.spaceStorage.setStorageSync(consent,{owner:a});
  space.switchLibrary();space.openLocalSpace(origin);space.spaceStorage.setStorageSync(consent,{owner:a});
  const key=Array.from(kv.keys()).find(k=>k.endsWith(':'+consent));
  kv.set(key.replace(a,b),{owner:b});
  guest();assert.deepEqual(Array.from(kv).filter(([k])=>k.endsWith(':'+consent)),[[key.replace(a,b),{owner:b}]]);
});
test('real login screen verifies identity then restarts, cancelled library link does nothing, logout hides data',async t=>{
  const {kv,restarts,calls}=device(t);kv.set(model.JOURNAL_KEY,[model.makeJournal([],'previous')]);
  const p=accountPage();await p.login();assert.equal(calls.length,2);assert.equal(restarts.length,1);assert.equal(space.switchingSpace(),true);
  space.openLocalSpace(origin);assert.equal(space.currentOwner(),a);addNote('kept');
  p.data.hasOriginals=true;wx.showModal=q=>q.success({confirm:false});await p.changeLibrary();assert.equal(restarts.length,1);
  wx.showModal=q=>q.success({confirm:true});await p.logout();assert.equal(restarts.length,2);
  assert.equal(session.sessionState(),'out');assert.deepEqual(notes.readFieldNotes(),[]);
});
test('a restart failure clears the page stack and keeps the prior runtime locked',t=>{
  device(t);signIn();session.setSession(false);let url='';
  wx.restartMiniProgram=q=>q.fail();wx.reLaunch=q=>{url=q.url;};space.restartSpace();
  assert.match(url,/field\/social\/index/);assert.equal(space.privateSpace(),false);
});

test('public map forces anonymous public scope for lists and clusters and refuses private or mixed results',async t=>{
  device(t);const path='/api/v1/map/observations',seen=[];
  wx.request=q=>{
    seen.push(q.data);assert.deepEqual(q.header,{});
    q.success({statusCode:200,data:q.data.zoom?{clusters:[{count:1,visibility:'public'}]}:{items:[{visibility:'public'}]}});
  };
  await session.api(path,'GET',{scope:'all',zoom:3});await session.api(path,'GET',{limit:1});
  assert.deepEqual(seen,[{scope:'public',zoom:3},{scope:'public',limit:1}]);
  await assert.rejects(session.api(path,'GET',{scope:'mine'}),/登录/);
  await assert.rejects(session.api(path+'/obs_private'),/登录/);assert.equal(seen.length,2);
  wx.request=q=>q.success({statusCode:200,data:{clusters:[{visibility:'private'}]}});
  await assert.rejects(session.api(path),/范围/);
  wx.request=q=>q.success({statusCode:401,data:{}});
  await assert.rejects(session.api(path),/请登录羽迹查看地图/);
});

test('guest cloud services cannot silently get tokens or create recovery drafts',async t=>{
  const {calls}=device(t);
  await assert.rejects(net.connectBusiness(),/登录/);await assert.rejects(net.connectVision(),/登录/);
  assert.throws(()=>recovery.saveJournalRecovery(model.makeJournal([],'private'),history),/登录/);
  assert.equal(calls.length,0);assert.equal(model.readJournals().length,0);
});
test('themed confirmation links legacy once and switches back after rechecking the signed-in owner',async t=>{
  const {kv,restarts}=device(t);kv.set(model.JOURNAL_KEY,[model.makeJournal([],'old')]);signIn();addJournal('new');
  const p=accountPage();p.setData({hasOriginals:true,self:a});await p.changeLibrary();assert.equal(restarts.length,1);
  space.openLocalSpace(origin);assert.equal(model.readJournals()[0].title,'old');
  const q=accountPage();q.setData({hasOriginals:true,self:a});await q.changeLibrary();assert.equal(restarts.length,2);
  space.openLocalSpace(origin);assert.equal(model.readJournals()[0].title,'new');
});
test('failure writing legacy owner file never changes the active library or its unassigned source',t=>{
  const {kv,api}=device(t);signIn();const doc=model.makeJournal([],'old');kv.set(model.JOURNAL_KEY,[doc]);
  const before=kv.get(ticket);api.writeFileSync=()=>{throw Error('quota');};
  assert.throws(()=>space.switchLibrary(),/quota/);assert.deepEqual(kv.get(ticket),before);
  assert.equal(space.privateSpace(),true);assert.equal(space.legacySelected(),false);
  assert.deepEqual(kv.get(model.JOURNAL_KEY),[doc]);assert.equal(kv.has(binding),false);
});
