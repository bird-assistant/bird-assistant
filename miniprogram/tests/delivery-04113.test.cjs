const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {environment,build,host}=require('./helpers/received-books.cjs');
const source=path=>readFileSync(resolve(__dirname,'../miniprogram',path),'utf8');
const tap=id=>({currentTarget:{dataset:{id}}});

function shelf(t){
  const e=environment(),model=build('services/journal-model'),p=host('pages/journal');
  let prompt;
  const ctl=build('services/app-dialogs').bindAppDialogs(x=>{prompt=x;});
  ctl.show();
  // Match the existing journal file-management fixture's atomic replace semantics.
  e.f.renameSync=(from,to)=>{
    if(e.fail.rename||!e.files.has(from))throw Error('rename failed');
    e.files.set(to,e.files.get(from));e.files.delete(from);
  };
  const routes=[];
  Object.assign(wx,{getStorageInfoSync:()=>({keys:[...e.store.keys()]}),removeStorageSync:k=>e.store.delete(k),showToast(){},navigateTo:o=>routes.push(o)});
  const a=model.makeJournal([],'白鹭'),b={...model.makeJournal([],'白鹭'),id:'other'};
  e.store.set(model.JOURNAL_KEY,[a,b]);
  e.store.set('bird-assistant.journal.last.v1',a.id);
  p.loadJournalTrash=async()=>build('journal/services/journal-trash');
  p.scheduleDeckThumbnail=()=>{};
  p._unsubscribeJournal=build('services/journal-events').subscribeJournalChanges(()=>p.loadDrafts());
  t.after(()=>{p._unsubscribeJournal();p.clearJournalUndo();ctl.hide();assert.deepEqual(routes,[]);});
  p.loadDrafts();
  const start=async()=>{
    const pending=p.confirmDeleteJournal(a.id);
    await Promise.resolve();
    assert.equal(prompt?.title,'删除手帐？');
    assert.equal(prompt?.danger,true);
    return {answer:async value=>{ctl.respond(prompt.id,value);await pending;}};
  };
  return {p,a,b,start,e,model,prompt:()=>prompt,ids:()=>p.data.libraryRows.map(r=>r.id).sort()};
}

test('shelf cancellation and concurrent presses keep both same-title originals in place',async t=>{
  const {p,a,b,start,ids}=shelf(t),{answer}=await start();
  await p.confirmDeleteJournal(b.id);
  await answer(null);
  assert.deepEqual(ids(),[a.id,b.id].sort());
  assert.equal(p.data.undoJournalKey,'');
  assert.equal(p._trashPending,false);
});

test('shelf undo restores exactly the recycled entry once, even with duplicate titles',async t=>{
  const {p,a,b,start,ids}=shelf(t);
  await (await start()).answer('');
  const key=p.data.undoJournalKey;
  assert.ok(key);
  assert.deepEqual(ids(),[b.id]);
  assert.notEqual(p.data.resumeRow?.id,a.id);
  await p.undoJournal(tap('obsolete'));
  assert.equal(p.data.undoJournalKey,key);
  await Promise.all([p.undoJournal(tap(key)),p.undoJournal(tap(key))]);
  assert.deepEqual(ids(),[a.id,b.id].sort());
  assert.equal(p.data.undoJournalKey,'');
  assert.equal(p.data.deckCurrent.id,a.id);
});

test('recovery affordance lasts three seconds and the recycle bin still retains the item',async t=>{
  const {p,b,start,ids}=shelf(t);
  t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()});
  await (await start()).answer('');
  const key=p.data.undoJournalKey;
  assert.ok(key);
  t.mock.timers.tick(2999);
  assert.equal(p.data.undoJournalKey,key);
  t.mock.timers.tick(1);
  assert.equal(p.data.undoJournalKey,'');
  await p.undoJournal(tap(key));
  assert.deepEqual(ids(),[b.id]);
  assert.ok(build('journal/services/journal-trash').prepareJournalTrash(key,'restore'));
});

test('hidden shelf rejects an old confirmation even if visible again',async t=>{
  const {p,a,b,start,ids}=shelf(t),{answer}=await start();
  p.onHide();p._active=true;
  await answer('');
  assert.deepEqual(ids(),[a.id,b.id].sort());
  assert.equal(p.data.undoJournalKey,'');
});

test('failed recycle write leaves both originals accessible and offers no false recovery',async t=>{
  const {p,a,b,e,start,ids,prompt}=shelf(t),{answer}=await start();
  e.fail.write=true;
  await answer('');
  assert.equal(prompt()?.title,'删除未完成');
  assert.deepEqual(ids(),[a.id,b.id].sort());
  assert.equal(p.data.undoJournalKey,'');
});

test('scroll remains locked until the last owner closes, independently on each page',t=>{
  const {modalLayer}=build('services/modal-layer');
  const owner={},child={},newOwner={},first=[],second=[];
  let page={setData:d=>first.push(d.uiOverlayOpen)};
  const original=global.getCurrentPages;
  t.after(()=>{global.getCurrentPages=original;});
  global.getCurrentPages=()=>[page];
  modalLayer(owner,true);modalLayer(owner,true);modalLayer(child,true);
  page={setData:d=>second.push(d.uiOverlayOpen)};
  modalLayer(newOwner,true);modalLayer(owner,false);modalLayer(owner,false);
  assert.deepEqual(first,[true]);
  modalLayer(child,false);
  assert.deepEqual(first,[true,false]);
  assert.deepEqual(second,[true]);
  modalLayer(newOwner,false);
  assert.deepEqual(second,[true,false]);
});

test('bounded sheet owns its scroll, restoration stays on the shelf and social filters share the rail',()=>{
  const {sheetBodyHeight}=build('services/adaptive-sheets');
  for(const height of [568,640,667,780,844,896,960]){
    assert.ok(sheetBodyHeight(1400,64,height,0)+64<=Math.ceil(height*.52));
  }
  assert.match(source('pages/journal/index.wxml'),/data-id="\{\{undoJournalKey\}\}"/);
  assert.doesNotMatch(source('pages/journal/shelf.ts'),/journal\/storage\/index\?(?:delete|recycle)/);
  assert.equal((source('field/social/index.wxml').match(/class="direct-indicator" style="\{\{directIndicatorStyle/g)||[]).length,2);
  assert.match(source('field/hub/index.wxml'),/uiOverlayOpen/);
});

test('a changed journal must be confirmed again even if its identifier is unchanged',async t=>{
  const {p,a,b,start,ids,prompt}=shelf(t),{answer}=await start();
  const store=build('services/journal-storage');
  store.saveJournalState({...a,title:'白鹭 · 修订'},store.editorHistory([],[]));
  await answer('');
  assert.equal(prompt()?.title,'删除未完成');
  assert.deepEqual(ids(),[a.id,b.id].sort());
  assert.equal(p.data.undoJournalKey,'');
});
test('unloading before the journal subpackage returns cannot open a new dialog',async t=>{
  const {p,a,b,ids,prompt}=shelf(t);
  let release;
  p.loadJournalTrash=()=>new Promise(r=>{release=r;});
  const op=p.confirmDeleteJournal(a.id);
  p.onHide();release(build('journal/services/journal-trash'));await op;
  assert.ok(!prompt());
  assert.deepEqual(ids(),[a.id,b.id].sort());
});
test('emitted service ownership and per-asset size are checked separately from aggregate native targets',()=>{
  const inventory=require('../scripts/package-audit-04113.cjs').audit();
  assert.ok(inventory.rawBytes.main>0);
  assert.ok(inventory.mediaBytes>0);
  assert.deepEqual(inventory.above200KiB,[]);
  assert.deepEqual(inventory.single,[]);
  assert.deepEqual(inventory.unreferenced,[]);
});
test('every literal art-icon has a registered component and a known graphic',()=>{
  const fs=require('node:fs'),base=resolve(__dirname,'../miniprogram');
  const icons=source('services/rendered-icons.ts');
  const global=JSON.parse(source('app.json')).usingComponents||{};
  for(const path of fs.readdirSync(base,{recursive:true}).filter(k=>k.endsWith('.wxml'))){
    const wxml=source(path);
    if(!wxml.includes('<art-icon '))continue;
    const local=JSON.parse(source(path.replace(/\.wxml$/,'.json'))).usingComponents||{};
    assert.ok(local['art-icon']||global['art-icon'],path);
    for(const [,kind] of wxml.matchAll(/<art-icon [^>]*?kind="([a-z-]+)"/g)){
      if(kind==='video'||kind==='check'){
        assert.equal(build('services/rendered-icons').renderedIconSource(kind),'/assets/icons/'+kind+'.png');
        assert.ok(fs.statSync(resolve(base,'assets/icons/'+kind+'.png')).size>0);
      }else assert.ok(icons.includes(kind+':['),path+' '+kind);
    }
  }
});

test('all interactive routes lock page scrolling under a dialog, including standalone workspaces',()=>{
  const app=JSON.parse(source('app.json'));
  const pages=[...app.pages,...app.subpackages.flatMap(p=>p.pages.map(name=>p.root+'/'+name))];
  for(const route of pages){
    const text=source(route+'.wxml');
    if(!/<(?:app-header|field-overlay|scroll-view|button)[\s/>]/.test(text))continue;
    assert.match(text,/<page-meta[^>]+uiOverlayOpen/,route);
    for(const [tag] of text.matchAll(/<scroll-view\s(?:[^"<>]|"[^"]*")*>/g)){
      if(/\bscroll-[xy]\b/.test(tag))assert.match(tag,/uiOverlayOpen/,route+' '+tag);
    }
  }
});

test('the field package ships exactly the live badge catalogue, without superseded copies',()=>{
  const {readdirSync,existsSync}=require('node:fs');
  const root=resolve(__dirname,'../miniprogram'),art=build('field/services/badge-art').BADGE_ART;
  const images=['badges','badges-v2'].flatMap(folder=>readdirSync(root+'/field/assets/'+folder)
    .filter(file=>file.endsWith('.png')).map(file=>'/field/assets/'+folder+'/'+file));
  assert.deepEqual(images.sort(),Object.values(art).sort());
  assert.equal(existsSync(root+'/assets/sharing-cloud.png'),false);
  for(const edge of ['left','right'])assert.ok(existsSync(root+'/assets/cloud-scroll-'+edge+'.png'));
});

for (const [position,decision] of [[0,null],[0,''],[1,'']]) {
  test('long-press delete holds the departed cover through '+(decision===null?'cancellation':'commit at '+position),async t=>{
    const {p,a,b,start,ids}=shelf(t);
    p.data.view='home';
    p.data.libraryRows.sort((x,y)=>(x.id===a.id?1:-1)*(position===0?-1:1));
    p.projectDeck(position);
    assert.equal(p.data.deckCurrent.id,a.id);
    Object.assign(p.data,{paperPhase:'hidden',paperVisualId:a.id,paperDragStyle:'opacity:0'});
    const {answer}=await start();
    p.cancelPaper();
    assert.equal(p.data.paperPhase,'hidden');
    assert.equal(p.data.paperVisualId,a.id);
    assert.equal(p.data.paperDragStyle,'opacity:0');
    await answer(decision);
    if(decision===null){
      assert.equal(p.data.paperPhase,'returning');
      assert.equal(p.data.paperVisualId,a.id);
      assert.equal(p.data.undoJournalKey,'');
    }else{
      assert.equal(p.data.paperVisualId,'');
      assert.equal(p.data.deckArrival,position?'left':'right');
      assert.equal(p.data.deckCurrent.id,b.id);
      assert.deepEqual(ids(),[b.id]);
      assert.ok(p.data.undoJournalKey);
    }
    p.closePaperAction();
  });
}

test('undo reverses the same swipe arc and restores the deleted identity, including duplicate titles',async t=>{
  const {p,a,b,start,ids}=shelf(t);
  p.data.view='home';
  const from=p.data.libraryRows.findIndex(x=>x.id===a.id);
  p.projectDeck(from);
  const side=from?'left':'right';
  const neighbour=p.data.deckSlots.find(s=>s.id===b.id);
  const before=neighbour.pose.split(';')[0].slice(10);
  const {answer}=await start();
  await answer('');
  assert.deepEqual(ids(),[b.id]);
  assert.equal(p.data.deckArrival,side);
  const centre=p.data.deckSlots[0];
  assert.equal(centre.slot,0);
  assert.ok(centre.pose.endsWith('--from-shade:'+neighbour.shade));
  assert.equal(centre.shade,0);
  assert.ok(centre.pose.includes('--from-pose:'+before+';'));
  assert.match(centre.pose,/--mid-pose:.*rotateY/);
  await p.undoJournal(tap(p.data.undoJournalKey));
  assert.equal(p.data.deckArrival,'restore-'+side);
  assert.equal(p.data.deckSlots.find(s=>s.slot===0).id,a.id);
  const restored=p.data.deckSlots.find(s=>s.id===b.id);
  assert.ok(restored.pose.endsWith('--from-shade:'+centre.shade));
  assert.equal(restored.shade,neighbour.shade);
  assert.equal(restored.pose.split(';')[0],neighbour.pose.split(';')[0]);
  assert.ok(restored.pose.includes('--from-pose:'+centre.pose.split(';')[0].slice(10)+';'));
  p.closePaperAction();
});
