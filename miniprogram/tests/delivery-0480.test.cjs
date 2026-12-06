const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,build,host}=require('./helpers/received-books.cjs');
function page(){const e=environment();wx.getStorageInfoSync=()=>({keys:[...e.store.keys()]});const p=host('journal/storage');p._active=true;return p;}
const event=(id,extras={})=>({currentTarget:{dataset:{id,...extras}}});
const turn=()=>new Promise(resolve=>setImmediate(resolve));

test('stale storage rows report a recoverable UI error instead of rejecting a click handler',async()=>{
 const p=page();await p.send(event('missing'));assert.ok(p.data.error);p.setData({error:''});p.openBook(event('missing'));assert.ok(p.data.error);
});
test('late copy recovery cannot install a success notice after hiding the management page',async t=>{
 const p=page();let finish;t.mock.method(build('services/app-dialogs'),'showAppModal',async()=>({confirm:true}));t.mock.method(build('journal/services/journal-files'),'recoverJournalCopy',()=>new Promise(resolve=>finish=resolve));
 const pending=p.copyRecovery(event('old-copy',{keep:'true'}));await turn();assert.equal(p.data.busy,true);p.onHide();finish('late success');await pending;assert.notEqual(p.data.notice,'late success');assert.equal(p.data.busy,false);
});
test('a stale send confirmation does not start a system send after the view changes',async t=>{
 const p=page();let answer,sends=0;t.mock.method(build('journal/services/journal-files'),'managedFilePath',()=>({path:'/user/controlled.birdjournal',entry:{name:'Controlled'}}));t.mock.method(build('services/app-dialogs'),'showAppModal',()=>new Promise(resolve=>answer=resolve));t.mock.method(build('journal/services/journal-files'),'sendJournalFile',async()=>sends++);
 const pending=p.send(event('controlled'));p._generation++;answer({confirm:true});await pending;assert.equal(sends,0);assert.equal(p.data.sharing,false);
});
test('refresh clears a repaired original-trash warning without erasing current operation feedback',async()=>{
 const p=page();p.setData({mode:'journals',problem:'old error',notice:'preserve feedback'});await p.refreshKeepingMessages();assert.equal(p.data.problem,'');assert.equal(p.data.notice,'preserve feedback');assert.equal(p.data.busy,false);
});

test('the real journal tab reaches management and hands removal to a confirming subpackage without deleting in main',()=>{
 const e=environment(),p=host('pages/journal'),urls=[];wx.navigateTo=o=>urls.push(o.url);p.setData({libraryToolsOpen:true});p.openJournalStorage();assert.equal(urls[0],'/journal/storage/index');assert.equal(p.data.libraryToolsOpen,false);
 const d=build('services/journal-model').makeJournal([],'Keep before consent');e.store.set(build('services/journal-model').JOURNAL_KEY,[d]);p.confirmDeleteJournal(d.id);assert.ok(urls[1].includes('?recycle='+encodeURIComponent(d.id)));assert.equal(build('services/journal-model').readJournals().length,1);
});
test('shelf handoff cancellation retains originals, and explicit confirmation makes a full recovery entry before returning',async t=>{
 const e=environment(),m=build('services/journal-model'),d=m.makeJournal([],'Shelf original');wx.getStorageInfoSync=()=>({keys:[...e.store.keys()]});e.store.set(m.JOURNAL_KEY,[d]);let confirmed=false,returns=0;wx.navigateBack=()=>returns++;
 t.mock.method(build('services/app-dialogs'),'showAppModal',async()=>({confirm:confirmed}));let p=host('journal/storage');p._active=true;p._returnShelf=true;await p.recycleOriginal(d.id);assert.equal(m.readJournals().length,1);assert.equal(returns,1);
 confirmed=true;p=host('journal/storage');p._active=true;p._returnShelf=true;await p.recycleOriginal(d.id);assert.equal(m.readJournals().length,0);assert.deepEqual(build('journal/services/journal-trash').journalTrash().items[0].document,d);assert.equal(returns,2);
});
