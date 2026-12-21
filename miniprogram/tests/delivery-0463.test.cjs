const {test}=require('node:test'),assert=require('node:assert/strict');
const build=p=>require('../.test-build/'+p+'.js');
function fresh(p){const file=require.resolve('../.test-build/'+p+'.js');delete require.cache[file];return require(file);}
function env(){
 const files=new Map([['/tmp/original.jpg',Buffer.from('original photo bytes')]]),dirs=new Set(['/user','/tmp']),store=new Map(),fail={intent:false,rename:false,record:false,unlink:false,copy:false,hold:false},copies=[],events=[];
 const manager={accessSync(p){if(!files.has(p)&&!dirs.has(p))throw Error('ENOENT');},statSync(p){if(!files.has(p))throw Error('ENOENT');return {size:files.get(p).length,isFile:()=>true};},mkdirSync(p){dirs.add(p);},readdirSync(p){const prefix=p+'/';return [...new Set([...files.keys(),...dirs].filter(x=>x.startsWith(prefix)).map(x=>x.slice(prefix.length).split('/')[0]))];},
  readFileSync(p,encoding){if(!files.has(p))throw Error('ENOENT');return encoding?files.get(p).toString(encoding):Uint8Array.from(files.get(p)).buffer;},
  writeFileSync(p,value){if(fail.record&&p.includes('/bird-assistant-originals/records-'))throw Error('record full');events.push('intent');if(fail.intent)throw Error('intent disk full');files.set(p,Buffer.from(value));},renameSync(a,b){if(fail.rename)throw Error('rename failed');files.set(b,files.get(a));files.delete(a);},unlinkSync(p){if(fail.unlink)throw Error('cleanup failed');files.delete(p);},
  copyFile(o){events.push('copy');copies.push(o);assert.ok([...files.keys()].some(p=>p.endsWith('.json')||p.endsWith('.pending')),'intent must precede copy');if(fail.hold)return;if(fail.copy)return o.fail(Error('copy failed'));files.set(o.destPath,Buffer.from(files.get(o.srcPath)));o.success({});}
 };
 global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>manager,getStorageSync:k=>structuredClone(store.get(k)??''),setStorageSync(k,v){if(fail.record&&k==='bird-assistant.records.v1')throw Error('record full');store.set(k,structuredClone(v));},getAppBaseInfo:()=>({theme:'light'}),getDeviceInfo:()=>({model:'controlled'}),canIUse:()=>false};
 return {files,dirs,store,fail,copies,events,manager,finishCopy(){const o=copies.at(-1);files.set(o.destPath,Buffer.from(files.get(o.srcPath)));o.success({});}};
}
function host(path,component=false){let d;global[component?'Component':'Page']=v=>d=v;fresh(path+'/index');const p={data:structuredClone(d.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const[k,v]of Object.entries(component?d.methods:d))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);return p;}
const meta={name:'原片.jpg',date:'2026-12-04',time:'08:30',place:'已选择的水岸',latitude:40,longitude:116};
const click=(key,value)=>({currentTarget:{dataset:{[key]:value}}}),tick=()=>new Promise(resolve=>setImmediate(resolve));

test('capture intent precedes original-byte copy and commit; a concurrent recovery pass cannot steal the active save',async()=>{
 const e=env(),r=fresh('services/capture-receipts'),path=await r.prepareCaptureReceipt('capture-1','/tmp/original.jpg',meta);
 assert.deepEqual(e.events,['intent','copy']);assert.deepEqual(e.files.get(path),e.files.get('/tmp/original.jpg'));assert.equal(r.reconcileCaptureReceipts().recovered,0);
 const record=r.commitCaptureReceipt('capture-1');assert.equal(record.imagePath,path);assert.equal(record.communityDraft.reference,'capture-1');assert.equal(record.observedDate,meta.date);assert.equal(record.communityDraft.point.latitude,40);assert.equal(r.captureRecoveryRows().items.length,0);assert.ok(e.files.has('/tmp/original.jpg')&&e.files.has(path));
});
test('a failed observation write recovers exactly once after relaunch with original metadata',async()=>{
 const e=env(),r=fresh('services/capture-receipts');const path=await r.prepareCaptureReceipt('capture-2','/tmp/original.jpg',meta);e.fail.record=true;assert.throws(()=>r.commitCaptureReceipt('capture-2'),e=>e.cause?.message==='record full');assert.equal(r.captureRecoveryRows().items[0].state,'ready');
 e.fail.record=false;const reopened=fresh('services/capture-receipts');assert.equal(reopened.reconcileCaptureReceipts().recovered,1);assert.equal(reopened.reconcileCaptureReceipts().recovered,0);const rows=build('services/repository').localRepository().list();assert.equal(rows.length,1);assert.equal(rows[0].imagePath,path);assert.equal(rows[0].placeName,meta.place);assert.deepEqual(e.files.get(path),e.files.get('/tmp/original.jpg'));
});
test('receipt cleanup failure never duplicates or overwrites a later reviewed observation',async()=>{
 const e=env(),r=fresh('services/capture-receipts');await r.prepareCaptureReceipt('capture-3','/tmp/original.jpg',meta);e.fail.unlink=true;const record=r.commitCaptureReceipt('capture-3');build('services/repository').localRepository().update(record.id,{birdName:'鸳鸯',notes:'人工复核文字'});
 const reopened=fresh('services/capture-receipts');assert.equal(reopened.reconcileCaptureReceipts().duplicates,1);assert.equal(build('services/repository').localRepository().list().length,1);assert.equal(build('services/repository').localRepository().list()[0].notes,'人工复核文字');e.fail.unlink=false;reopened.reconcileCaptureReceipts();assert.equal(reopened.captureRecoveryRows().items.length,0);
});
test('an intent write failure cannot create an untracked copy or claim a saved observation',async()=>{
 const e=env(),r=fresh('services/capture-receipts');e.fail.intent=true;await assert.rejects(r.prepareCaptureReceipt('capture-4','/tmp/original.jpg',meta),/intent disk full/);assert.equal(e.copies.length,0);assert.equal(build('services/repository').localRepository().list().length,0);assert.ok(e.files.has('/tmp/original.jpg'));e.fail.intent=false;await r.prepareCaptureReceipt('capture-4','/tmp/original.jpg',meta);r.commitCaptureReceipt('capture-4');
});
test('a verified pending intent survives rename failure and can be retried after relaunch',async()=>{
 const e=env(),r=fresh('services/capture-receipts');e.fail.rename=true;await assert.rejects(r.prepareCaptureReceipt('capture-5','/tmp/original.jpg',meta),/rename failed/);assert.equal(e.copies.length,0);assert.equal(r.captureRecoveryRows().items[0].state,'retry');e.fail.rename=false;await fresh('services/capture-receipts').retryCaptureReceipt('capture-5');assert.equal(build('services/repository').localRepository().list().length,1);
});
test('a late copy after native timeout remains recoverable from the prepared receipt',async t=>{
 const e=env(),r=fresh('services/capture-receipts');t.mock.timers.enable({apis:['setTimeout']});e.fail.hold=true;const job=r.prepareCaptureReceipt('capture-6','/tmp/original.jpg',meta);t.mock.timers.tick(12000);await assert.rejects(job,/照片保存尚未完成/);assert.equal(r.captureRecoveryRows().items[0].state,'retry');e.finishCopy();assert.equal(fresh('services/capture-receipts').reconcileCaptureReceipts().recovered,1);assert.equal(build('services/repository').localRepository().list().length,1);
});
test('damaged receipts are preserved and cannot be overwritten by a retry or block unrelated captures',async()=>{
 const e=env(),r=fresh('services/capture-receipts');await r.prepareCaptureReceipt('broken','/tmp/original.jpg',meta);e.fail.record=true;assert.throws(()=>r.commitCaptureReceipt('broken'));e.fail.record=false;const path=r.captureReceiptDirectory()+'/broken.json',value=JSON.parse(e.files.get(path));value.receipt.metadata.latitude=999;e.files.set(path,Buffer.from(JSON.stringify(value)));const bytes=Buffer.from(e.files.get(path));
 assert.equal(r.captureRecoveryRows().damaged,1);await assert.rejects(r.prepareCaptureReceipt('broken','/tmp/original.jpg',meta),/已有恢复记录读取失败/);assert.deepEqual(e.files.get(path),bytes);await r.prepareCaptureReceipt('other','/tmp/original.jpg',meta);r.commitCaptureReceipt('other');assert.deepEqual(e.files.get(path),bytes);
});
test('postponing and restoring recovery metadata is reversible and never removes original photo bytes',async()=>{
 const e=env(),r=fresh('services/capture-receipts');const path=await r.prepareCaptureReceipt('later','/tmp/original.jpg',meta);e.fail.record=true;assert.throws(()=>r.commitCaptureReceipt('later'));e.fail.record=false;r.deferCaptureReceipt('later');assert.equal(r.captureRecoveryRows().items.length,0);assert.equal(r.captureRecoveryRows(true).items.length,1);assert.equal(r.reconcileCaptureReceipts().recovered,0);r.deferCaptureReceipt('later',true);await r.retryCaptureReceipt('later');assert.ok(e.files.has(path)&&e.files.has('/tmp/original.jpg'));
});
test('missing early receipts cannot starve later recoverable captures',async()=>{
 const e=env(),r=fresh('services/capture-receipts');for(let i=0;i<25;i++)await r.prepareCaptureReceipt('n'+String(i).padStart(2,'0'),'/tmp/original.jpg',meta);e.files.delete('/tmp/original.jpg');for(let i=0;i<20;i++)e.files.delete(r.captureReceiptDirectory()+'/n'+String(i).padStart(2,'0')+'.jpg');const reopened=fresh('services/capture-receipts');assert.equal(reopened.reconcileCaptureReceipts(20).recovered,5);assert.equal(reopened.captureRecoveryRows().items.length,20);
});
test('capture recovery rejects invalid identifiers and invalid date/location metadata without touching originals',async()=>{
 const e=env(),r=fresh('services/capture-receipts');for(const [id,m]of [['../outside',meta],['bad',{...meta,latitude:100}],['date',{...meta,time:'88:00'}]])await assert.rejects(r.prepareCaptureReceipt(id,'/tmp/original.jpg',m));assert.equal(e.copies.length,0);assert.equal(e.files.size,1);
});
test('capture recovery capacity is explicit and leaves all pending originals intact',async()=>{
 const e=env(),r=fresh('services/capture-receipts');for(let i=0;i<100;i++)await r.prepareCaptureReceipt('capacity-'+i,'/tmp/original.jpg',meta);await assert.rejects(r.prepareCaptureReceipt('overflow','/tmp/original.jpg',meta),/已满/);assert.equal(e.copies.length,100);assert.equal(r.captureRecoveryRows().items.length,100);
});
test('leaving the camera during persistence does not discard the original or its private observation',async()=>{
 const e=env(),p=host('pages/identify');p._unloaded=true;const asset={id:'page-capture',path:'/tmp/original.jpg',name:'原片.jpg',observedDate:meta.date,observedTime:meta.time,placeName:meta.place,source:'camera',kind:'photo'};await p.persistCapture(asset,false);assert.ok(asset.observationId);assert.equal(build('services/repository').localRepository().list().length,1);assert.ok(e.files.has(asset.path));
});
test('both jelly selectors have bounded deformation, overshoot and recoil with exact final geometry',()=>{
 env();const m=build('field/services/library-motion'),motion=m.libraryJelly(0,1,5,0);assert.deepEqual(m.sampleLibraryJelly(motion,0),{position:0,span:1});assert.deepEqual(m.sampleLibraryJelly(motion,420),{position:1,span:1});
 const frames=Array.from({length:421},(_,t)=>m.sampleLibraryJelly(motion,t));assert.ok(frames.some(f=>f.position>1.02));assert.ok(frames.some(f=>f.span>1.1));assert.ok(frames.some(f=>f.span<.99));assert.ok(frames.every(f=>f.position>=0&&f.position+f.span<=5&&f.span>=.86&&f.span<=1.5));
 for(const vertical of [false,true])assert.doesNotMatch(m.libraryJellyStyle(motion,vertical),/scale|transform/);
});
test('rapid reversals start from the current rendered spring sample without delayed settle callbacks',()=>{
 env();const m=build('field/services/library-motion');let motion=m.libraryJelly(0,2,3,0);for(const [time,target]of [[50,0],[80,2],[110,1],[170,0]]){const before=m.sampleLibraryJelly(motion,time);motion=m.libraryJelly(motion.to,target,3,time,motion);const after=m.sampleLibraryJelly(motion,time);assert.ok(Math.abs(before.position-after.position)<1e-9);assert.ok(Math.abs(before.span-after.span)<1e-9);}assert.deepEqual(m.sampleLibraryJelly(motion,1000),{position:0,span:1});
});
test('the rail reveals only an offscreen order and does no bridge work while a manual rail scroll moves',()=>{
 env();const p=host('field/hub'),calls=[];p.data.screen='library';p.data.atlas={index:Array.from({length:30},(_,i)=>({id:'r'+i}))};p.data.atlasActive='r0';p.data.atlasRailHeight=200;const original=p.setData;p.setData=(v,done)=>{calls.push(v);original.call(p,v,done);};p.animateAtlasOrder('r2');assert.equal(p.data.atlasRailTarget,'');p.animateAtlasOrder('r20');assert.equal(p.data.atlasRailTarget,'rail-r20');const before=calls.length;for(let i=0;i<100;i++)p.atlasRailScrolled({detail:{scrollTop:i}});assert.equal(calls.length,before);p.atlasRailTouched();assert.equal(p.data.atlasRailTarget,'');
});
test('one shelf selection sends one data update and the animation has no App Service settle timer',t=>{
 env();t.mock.timers.enable({apis:['setTimeout']});const p=host('field/hub'),calls=[];p.data.screen='library';p.setData=(v,done)=>{calls.push(v);Object.assign(p.data,v);done?.();};p.guideShelf(click('shelf','saved'));assert.equal(calls.length,1);assert.equal(p.data.atlasTabMotion,'');assert.match(p.data.atlasTabStyle,/--edge-l:(88|108)ms/);t.mock.timers.tick(1000);assert.equal(calls.length,1);
});
test('the header leaves library navigation to the content tools after the Home entry was rejected',()=>{
 env();const header=host('components/app-header',true),home=host('pages/home');assert.equal(header.openLibrary,undefined);assert.equal(home.openLibrary,undefined);const source=require('node:fs').readFileSync('miniprogram/components/app-header/index.wxml','utf8');assert.doesNotMatch(source,/homeLibrary|library-entry/);
});
test('offline collection projection retains public and private references, deduplicates online rows and hides only the removed page',()=>{
 env();const {projectCollection}=build('journal/services/collection'),{sharedJournalKey}=build('journal/services/shared-journals'),refs=[{source:'publication',id:'p',index:1,title:'本机题目',at:'2026-12-04'},{source:'message',id:'private',index:0,title:'私信手帐',at:'2026-12-03'}];assert.equal(projectCollection(refs,[],[]).length,2);
 const posts=[{id:'p',visibility:'public',status:'approved',publicName:'林间',gallery:[{kind:'photo',image:'/p'},{kind:'journal',image:'/j1'},{kind:'journal',image:'/j2'}]},{id:'withdrawn',visibility:'public',status:'withdrawn',gallery:[{kind:'journal',image:'/bad'}]}];const rows=projectCollection(refs,posts,[]);assert.equal(rows.length,3);assert.equal(rows.find(r=>r.id==='p'&&r.index===1).title,'本机题目');assert.equal(projectCollection(refs,posts,[], '林间','publication').length,2);assert.equal(projectCollection(refs,posts,[sharedJournalKey(refs[0])]).length,2);
});
test('bookmark pagination requires explicit server support and rejects loops or unbounded offsets',()=>{
 env();const {bookmarkNextPage}=build('journal/services/collection');assert.deepEqual(bookmarkNextPage({items:Array(100),hasMore:true},0),{more:false,next:0});assert.deepEqual(bookmarkNextPage({pagination:1,hasMore:true,nextOffset:20},0),{more:true,next:20});for(const nextOffset of [0,-1,21,Infinity,3000])assert.equal(bookmarkNextPage({pagination:1,hasMore:true,nextOffset},0).more,false);
});
test('removing a collected page keeps discussion bookmarks and another page from the same post',async t=>{
 const e=env(),identity=build('services/birder-identity'),community=build('services/community'),s=build('journal/services/shared-journals');t.mock.method(identity,'readIdentity',async()=>({id:'a'}));t.mock.method(community,'sessionRevision',()=>1);const requests=[];t.mock.method(community,'api',async(...args)=>{requests.push(args);return {};});
 await s.collectSharedJournal({source:'publication',id:'post',index:0,title:'第一页'});await s.collectSharedJournal({source:'publication',id:'post',index:1,title:'第二页'});await s.removeSharedJournal({source:'publication',id:'post',index:0},1);assert.equal((await s.sharedJournalRefs()).length,1);assert.equal((await s.sharedJournalRefs())[0].index,1);assert.ok(requests.every(r=>r[1]==='PUT'));assert.equal(e.store.get('bird-assistant.shared-journals.v2.a').hidden.length,1);await s.collectSharedJournal({source:'publication',id:'post',index:0,title:'第一页'});assert.equal((await s.sharedJournalCollection()).hidden.length,0);
});
test('collection account changes cannot publish a previous account operation into a new local list',async t=>{
 const e=env(),identity=build('services/birder-identity'),community=build('services/community'),s=build('journal/services/shared-journals');let id='a',revision=1,release;t.mock.method(identity,'readIdentity',async()=>({id}));t.mock.method(community,'sessionRevision',()=>revision);t.mock.method(community,'api',()=>new Promise(resolve=>release=resolve));const job=s.collectSharedJournal({source:'publication',id:'p',index:0,title:'一页'});await tick();id='b';revision++;release({});await assert.rejects(job,/账号已切换/);assert.equal(e.store.has('bird-assistant.shared-journals.v2.b'),false);await assert.rejects(s.removeSharedJournal({source:'publication',id:'p',index:0},1),/账号已切换/);
});
test('corrupt collection state and failed canonical writes leave the old collection intact',async t=>{
 const e=env(),identity=build('services/birder-identity'),community=build('services/community'),s=build('journal/services/shared-journals');t.mock.method(identity,'readIdentity',async()=>({id:'a'}));t.mock.method(community,'sessionRevision',()=>1);t.mock.method(community,'api',async()=>({}));const ref={source:'message',id:'m',index:0,title:'保留',at:'2026-12-04'};e.store.set('bird-assistant.shared-journals.v1.a',[ref]);wx.setStorageSync=()=>{throw Error('quota');};await assert.rejects(s.removeSharedJournal(ref,1),/quota/);assert.deepEqual(e.store.get('bird-assistant.shared-journals.v1.a'),[ref]);e.store.set('bird-assistant.shared-journals.v2.a',{version:99});await assert.rejects(s.sharedJournalRefs(),/收录列表读取失败/);
});
test('collection rendering stays in batches of twenty while searching all loaded references',()=>{
 env();const p=host('journal/collection');p._refs=Array.from({length:100},(_,i)=>({source:'message',id:'m'+i,index:0,title:'手帐'+i,at:'2026-12-04'}));p.project();assert.equal(p.data.items.length,20);assert.equal(p.data.total,100);p.search({detail:{value:'手帐99'}});assert.equal(p.data.items.length,1);assert.equal(p.data.items[0].id,'m99');p.onHide();assert.equal(p.data.items.length,0);
});
test('the reader treats collection status per attachment rather than per discussion bookmark',()=>{
 env();const p=host('journal/shared'),{sharedJournalKey}=build('journal/services/shared-journals');p.onLoad({publication:'p'});p.setData({pages:[{index:0,image:'https://example.test/0'},{index:2,image:'https://example.test/2'}],collectedKeys:[sharedJournalKey({source:'publication',id:'p',index:0})],collected:true});p.turn(click('delta',1));assert.equal(p.data.collected,false);p.turn(click('delta',-1));assert.equal(p.data.collected,true);
});

test('remote bookmark pages advance without rendering more than twenty journal rows at once',async t=>{
 env();const service=build('journal/services/shared-journals'),community=build('services/community'),calls=[];t.mock.method(service,'sharedJournalCollection',async()=>({version:2,refs:[],hidden:[],owner:'a',revision:1}));t.mock.method(community,'sessionRevision',()=>1);t.mock.method(community,'api',async(_path,_method,params)=>{calls.push(params.offset);const end=Math.min(45,params.offset+20);return {pagination:1,hasMore:end<45,nextOffset:end,items:Array.from({length:end-params.offset},(_,i)=>({id:'p'+(i+params.offset),visibility:'public',status:'approved',publicName:'鸟友',updatedAt:'2026-12-04T08:00:00Z',gallery:[{kind:'journal',image:'/page',label:'手帐'+(i+params.offset)}]}))};});
 const p=host('journal/collection');p._active=true;await p.load();assert.equal(p.data.items.length,20);assert.equal(p.data.total,20);await p.more();assert.equal(p.data.page,2);assert.equal(p.data.items.length,20);await p.more();assert.equal(p.data.page,3);assert.equal(p.data.items.length,5);assert.equal(p.data.total,45);assert.deepEqual(calls,[0,20,40]);p.previous();assert.equal(p.data.page,2);assert.equal(p.data.items.length,20);
});
test('network failure keeps local public references visible and an account change discards a late collection page',async t=>{
 env();const service=build('journal/services/shared-journals'),community=build('services/community');let revision=1,release;const ref={source:'publication',id:'offline',index:0,title:'本机保留',at:'2026-12-04'};t.mock.method(service,'sharedJournalCollection',async()=>({version:2,refs:[ref],hidden:[],owner:'a',revision}));t.mock.method(community,'sessionRevision',()=>revision);t.mock.method(community,'api',async()=>{throw Error('offline');});const p=host('journal/collection');p._active=true;await p.load();assert.equal(p.data.items[0].id,'offline');assert.equal(p.data.offline,true);
 t.mock.method(community,'api',()=>new Promise(resolve=>release=resolve));const pending=p.load();await tick();p.onHide();revision++;release({items:[{id:'old',visibility:'public',gallery:[{kind:'journal',image:'/old'}]}]});await pending;assert.equal(p.data.items.length,0);assert.equal(p.data.busy,false);
});


test('an unacknowledged full-size staging file cannot become a recovered original',async()=>{
 const e=env(),r=fresh('services/capture-receipts');e.fail.hold=true;const pending=r.prepareCaptureReceipt('staging','/tmp/original.jpg',meta),copy=e.copies[0];e.files.set(copy.destPath,Buffer.from(e.files.get(copy.srcPath)));const reopened=fresh('services/capture-receipts');assert.equal(reopened.reconcileCaptureReceipts().recovered,0);assert.equal(reopened.captureRecoveryRows().items[0].state,'retry');e.finishCopy();await pending;assert.equal(reopened.reconcileCaptureReceipts().recovered,1);
});


test('startup recovery bounds its commit batch and does not repeatedly read observations for missing files',async()=>{
 const e=env(),r=fresh('services/capture-receipts');for(let i=0;i<8;i++)await r.prepareCaptureReceipt('startup-'+i,'/tmp/original.jpg',meta);const reopened=fresh('services/capture-receipts');assert.equal(reopened.reconcileCaptureReceipts().recovered,4);assert.equal(build('services/repository').localRepository().list().length,4);assert.equal(reopened.reconcileCaptureReceipts().recovered,4);
});

test('recovery opens local observation history even when My was left in settings',t=>{
 env();const theme=build('services/theme'),community=build('services/community'),handoff=build('services/draft-navigation');t.mock.method(theme,'bindTheme',()=>{});t.mock.method(community,'sessionState',()=> 'guest');wx.pageScrollTo=()=>{};wx.switchTab=()=>{};
 const recovery=host('field/capture-recovery'),profile=host('pages/profile');profile.setData({view:'settings',pageTitle:'设置与缓存'});profile._filteredIds=new Set(['old-filter']);let refreshed=false;profile.refreshSettings=()=>{refreshed=true;};recovery.observations();profile.onShow();assert.equal(profile.data.view,'history');assert.equal(profile._filteredIds,null);assert.equal(refreshed,false);assert.equal(handoff.takeProfileHistory(),false);
 wx.switchTab=o=>o.fail({errMsg:'failed'});recovery.observations();assert.equal(handoff.takeProfileHistory(),false);assert.match(recovery.data.error,/重试/);
});

test('an account switch between identity resolution and collection continuation sends no bookmark request',async t=>{
 env();const identity=build('services/birder-identity'),community=build('services/community'),shared=build('journal/services/shared-journals');let revision=1,calls=0;t.mock.method(identity,'readIdentity',()=>{queueMicrotask(()=>queueMicrotask(()=>revision++));return Promise.resolve({id:'a'});});t.mock.method(community,'sessionRevision',()=>revision);t.mock.method(community,'api',async()=>{calls++;return {};});await assert.rejects(shared.collectSharedJournal({source:'publication',id:'p',index:0,title:'one'}),/账号已切换/);assert.equal(calls,0);
});
