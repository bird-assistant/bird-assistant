const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,seed,source,rawSlots,OWNER,OTHER,work,build,host}=require('./helpers/forum-repair.cjs');
function page(t,e){
 let owner=OWNER,revision=1,origin='https://controlled.example',pending=null;
 const account=build('services/community'),network=build('services/vision-network');
 t.mock.method(account,'sessionRevision',()=>revision);t.mock.method(account,'sessionState',()=> 'ready');
 t.mock.method(account,'api',async path=>{assert.equal(path,account.community+'/account');return pending?new Promise(resolve=>pending=resolve):{id:owner};});t.mock.method(network,'businessOrigin',()=>origin);
 wx.getWindowInfo=()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24,safeArea:{top:24,bottom:820,left:0,right:390}});wx.getMenuButtonBoundingClientRect=()=>({left:294,top:30,right:382,bottom:62,width:88,height:32});
 const p=host('field/forum-repair');p._active=true;p.resize();
 return {p,e,accountOwner:v=>owner=v,revision:()=>revision++,origin:v=>origin=v,delay(){pending=true;},resolve(){const resolve=pending;pending=null;resolve({id:owner});}};
}
const tap=key=>({currentTarget:{dataset:{key}}});
test('directory recovery remains usable without the media capability endpoint and hides account data on leave',async t=>{
 const {e}=seed(),{p}=page(t,e);await p.scan();assert.equal(p.data.ready,true);assert.equal(p.data.inspection.options.length,1);p.choose(tap(p.data.inspection.options[0].key));await p.prepare();assert.ok(p.data.plan);p.onHide();for(const key of ['account','selected','progress','error','notice'])assert.equal(p.data[key],'');assert.equal(p.data.plan,null);assert.equal(p.data.inspection,null);assert.equal(p._scope,null);
});
test('an account request completing after hide cannot render a stale directory',async t=>{
 const {e}=seed(),c=page(t,e);c.delay();const task=c.p.scan();c.p.onHide();c.resolve();await task;assert.equal(c.p.data.ready,false);assert.equal(c.p.data.account,'');assert.equal(c.p.data.inspection,null);
});
test('a late repair confirmation after hiding leaves all directory slots and originals untouched',async t=>{
 const {e}=seed(),{p}=page(t,e);await p.scan();p.choose(tap(p.data.inspection.options[0].key));await p.prepare();let answer;t.mock.method(build('services/app-dialogs'),'showAppModal',()=>new Promise(resolve=>answer=resolve));const before=rawSlots(e),task=p.repair();p.onHide();answer({confirm:true});await task;assert.deepEqual(rawSlots(e),before);assert.equal(p.data.completed,false);
});
test('fresh owner, session and origin changes stop a confirmed recovery and redact its previous account',async t=>{
 for(const kind of ['owner','session','origin'])await t.test(kind,async t=>{
  const {e}=seed(),c=page(t,e),p=c.p;await p.scan();p.choose(tap(p.data.inspection.options[0].key));await p.prepare();let answer;t.mock.method(build('services/app-dialogs'),'showAppModal',()=>new Promise(resolve=>answer=resolve));const before=rawSlots(e),task=p.repair();if(kind==='owner')c.accountOwner(OTHER);else if(kind==='session')c.revision();else c.origin('https://changed.example');answer({confirm:true});await task;assert.deepEqual(rawSlots(e),before);assert.equal(p.data.completed,false);assert.equal(p.data.account,'');
 });
});
test('duplicate repair taps cannot allocate a second intent or submit without the shared confirmation',async t=>{
 const {e}=seed(),{p}=page(t,e);await p.scan();p.choose(tap(p.data.inspection.options[0].key));await p.prepare();let answer,calls=0;t.mock.method(build('services/app-dialogs'),'showAppModal',()=>{calls++;return new Promise(resolve=>answer=resolve)});const first=p.repair();await p.repair();assert.equal(calls,1);answer({confirm:true});await first;assert.equal(p.data.completed,true);assert.equal([...e.files.keys()].filter(p=>p.endsWith('/completed.json')).length,1);assert.ok(e.files.has([...e.files.keys()].find(p=>p.endsWith('/first.mp3'))));await p.repair();assert.equal(calls,1);
});
test('a cancelled recovery choice does not consume its prepared plan or change metadata',async t=>{
 const {e}=seed(),{p}=page(t,e);await p.scan();p.choose(tap(p.data.inspection.options[0].key));await p.prepare();const before=rawSlots(e),prepared=p._plan;t.mock.method(build('services/app-dialogs'),'showAppModal',async()=>({confirm:false}));await p.repair();assert.equal(p._plan,prepared);assert.deepEqual(rawSlots(e),before);assert.equal(p.data.confirming,false);
});
test('ordinary media-post hiding clears rendered private contents while preserving its durable draft and originals',t=>{
 const e=setup(),d=source(e),p=host('field/post-clip'),account=build('services/community');p._active=true;p._owner=OWNER;p._revision=account.sessionRevision();p._draft=d;p._writable=true;p.project();p.setData({storageItems:[{name:'private item'}],storageOpen:true,transferPreview:{title:'private backup'},onlineRows:[{id:'private'}],keyboard:260});p.onHide();for(const key of ['title','body','notice','error'])assert.equal(p.data[key],'');for(const key of ['photos','storageItems','onlineRows'])assert.deepEqual(p.data[key],[]);assert.equal(p.data.transferPreview,null);assert.equal(p.data.keyboard,0);assert.equal(build('field/services/post-clips').readClipDraft(OWNER).body,d.body);assert.ok(e.files.has(d.clip.path));assert.equal(p._draft.body,d.body);
});
test('native media operations retain in-flight state through hide rather than losing their callbacks',()=>{
 const e=setup(),d=source(e),p=host('field/post-clip');p._active=true;p._native=true;p._owner=OWNER;p._revision=build('services/community').sessionRevision();p._draft=d;p.project();const generation=p._generation;p.onHide();assert.equal(p._generation,generation);assert.equal(p.data.body,d.body);assert.equal(p._native,true);assert.ok(e.files.has(d.clip.path));
});
test('media workbench tracking reports a damaged directory instead of claiming the list was updated',()=>{
 const {e,a}=seed(),studio=build('field/services/media-studio'),draft={...studio.blankStudio(OWNER,{kind:'post',target:'',parent:''}),title:'草稿与目录分开保存',body:'保留原件。',items:[a.clip]};studio.saveStudio(draft);assert.throws(()=>studio.trackStudio(draft),/修复|校验/);assert.equal(studio.readStudio(OWNER).body,draft.body);assert.ok(e.files.has(a.clip.path));
});
test('a workbench ledger warning preserves the saved draft and exposes a truthful warning rather than a save failure',()=>{
 const {e,a}=seed(),studio=build('field/services/media-studio'),p=host('field/media-studio');p._active=true;p._owner=OWNER;p._revision=build('services/community').sessionRevision();p._origin=build('services/vision-network').businessOrigin();p._draft={...studio.blankStudio(OWNER,{kind:'post',target:'',parent:''}),body:'这是已经存下的原稿',items:[a.clip]};assert.equal(p.persist(),true);assert.ok(p.data.storageWarning);assert.equal(p.data.error,'');assert.equal(studio.readStudio(OWNER).body,p._draft.body);assert.ok(e.files.has(a.clip.path));
});
