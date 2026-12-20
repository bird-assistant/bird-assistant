const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {environment,host}=require('./helpers/received-books.cjs');
function setup(t){
  environment();
  const p=host('pages/community');
  t.mock.timers.enable({apis:['setTimeout','Date'],now:100000});
  return p;
}
const drain=()=>new Promise(resolve=>setImmediate(resolve));
test('pull release starts one request immediately and holds a visible swim before fading',async t=>{
  const p=setup(t),writes=t.mock.method(p,'setData');
  p.pulling({detail:{dy:63.9}});assert.equal(p.data.pullReady,false);
  p.pulling({detail:{dy:64}});assert.equal(p.data.pullReady,true);
  p.pulling({detail:{dy:112}});assert.equal(writes.mock.callCount(),2);
  const calls=[];p.loadFeed=async(...args)=>calls.push(args);
  const work=p.pullRefresh();assert.deepEqual(calls,[[false,true]]);
  await p.pullRefresh();p.pullReset();p.pulling({detail:{dy:0}});
  assert.equal(p.data.refreshing,true);assert.equal(p.data.pullProgress,1);assert.equal(calls.length,1);
  t.mock.timers.tick(959);await drain();assert.equal(p.data.pullLeaving,false);
  t.mock.timers.tick(1);await drain();assert.equal(p.data.pullLeaving,true);
  t.mock.timers.tick(100);await work;
  assert.equal(p.data.refreshing,false);assert.equal(p.data.pullLeaving,false);assert.equal(p.data.pullProgress,0);
  assert.equal(p._pullWait,null);
});
test('pull abort, a fast retry and a late failure cannot leave the next indicator running',async t=>{
  const p=setup(t);
  p.pulling({detail:{dy:44}});p.pullReset();assert.equal(p.data.pullProgress,0);
  p.pulling({detail:{dy:Infinity}});assert.equal(p.data.pullProgress,0);
  let reject;
  p.loadFeed=()=>new Promise((_,r)=>{reject=r;});
  const result=assert.rejects(p.pullRefresh(),/offline/);
  t.mock.timers.tick(1000);assert.equal(p.data.refreshing,true);
  reject(Error('offline'));await drain();assert.equal(p.data.pullLeaving,true);
  t.mock.timers.tick(100);await result;assert.equal(p.data.refreshing,false);
  p.loadFeed=async()=>{};
  for(const elapsed of [20,970]){
    const current=p.pullRefresh();await drain();t.mock.timers.tick(elapsed);await drain();
    assert.equal(p.data.pullLeaving,elapsed>960);p.stopPull();await current;
    assert.equal(p._pullWait,null);assert.equal(p.data.refreshing,false);
  }
  p.data.view='compose';await p.pullRefresh();assert.equal(p.data.refreshing,false);
});
test('a hidden page cancels the swim hold and ignores late native gestures',async t=>{
  const p=setup(t);p.loadFeed=async()=>{};
  const first=p.pullRefresh();await drain();assert.ok(p._pullWait);
  p.onHide();await first;assert.equal(p._pullWait,null);
  p.pulling({detail:{dy:90}});await p.pullRefresh();assert.equal(p.data.refreshing,false);assert.equal(p.data.pullProgress,0);
  t.mock.timers.tick(1200);assert.equal(p.data.pullLeaving,false);
});
test('forum uses theme-specific adult swans and two staggered cygnets',()=>{
  const read=p=>fs.readFileSync(path.join(__dirname,'..',p));
  const {frames,sheets}=JSON.parse(read('design/refresh-04138/sprites.json'));
  const markup=read('miniprogram/pages/community/index.wxml').toString();
  const styles=read('miniprogram/pages/community/index.wxss').toString();
  assert.equal(frames,12);assert.equal(sheets.length,3);
  assert.ok(markup.includes("uiTheme === 'dark' ? '/assets/companion/swan-ivory.png'"));
  assert.equal((markup.match(/swan-black.png/g)||[]).length,1);
  assert.equal((markup.match(/swan-cygnet.png/g)||[]).length,2);
  assert.match(styles,/steps\(12,\s*end\)/);assert.match(styles,/mask-image:linear-gradient\(to right,transparent/);
  assert.match(styles,/swanCross 3840ms linear/);
  for(const [idx,item] of sheets.entries()){
    const png=read('miniprogram/assets/companion/'+item.filename);
    assert.equal(createHash('sha256').update(png).digest('hex'),item.sha256);
    assert.equal(png.length,item.bytes);
    assert.equal(png.readUInt32BE(16),item.width*frames);assert.equal(png.readUInt32BE(20),item.height);
    assert.ok(styles.includes(item.period+'ms'));assert.equal(3840/item.period,idx===2?6:4);
  }
});
