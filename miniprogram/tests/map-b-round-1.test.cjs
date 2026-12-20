const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mapPreview,mapRecordView}=require('../.test-build/travel/services/map-preview.js');
const {mapPanes}=require('../.test-build/travel/services/map-presentation.js');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const query={minLatitude:39.9,maxLatitude:40.1,minLongitude:116.2,maxLongitude:116.4,scope:'public',origin:'local',speciesId:'bird',startDate:'2026-11-01',endDate:'2026-11-28',coordinateSystem:'GCJ-02'};
const bird={id:'pub_one',speciesName:'鸳鸯',placeName:'Beijing',date:'2026-11-28',visibility:'public',image:'https://example.invalid/bird.jpg'};

test('map preview waits for a settled viewport and requests one real record with the same filters',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});const updates=[],requests=[];
  const p=mapPreview(v=>updates.push(v),async q=>{requests.push(q);return {items:[bird]};});
  p.schedule(query);t.mock.timers.tick(200);p.schedule({...query,minLongitude:116.25});
  t.mock.timers.tick(359);assert.equal(requests.length,0);t.mock.timers.tick(1);await settle();
  assert.deepEqual(requests,[{...query,minLongitude:116.25,limit:1,sort:'recent'}]);
  assert.equal(updates.at(-1).mapPreview.id,bird.id);assert.equal(updates.at(-1).previewState,'ready');
  p.schedule({...query,minLongitude:116.25});t.mock.timers.tick(1000);await settle();assert.equal(requests.length,1);
  p.close();
});
test('a changed region and page hide invalidate older preview responses',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});const updates=[],pending=[];
  const p=mapPreview(v=>updates.push(v),q=>new Promise(resolve=>pending.push({q,resolve})));
  p.schedule(query);t.mock.timers.tick(360);
  p.schedule({...query,scope:'mine'});t.mock.timers.tick(360);
  pending[0].resolve({items:[bird]});await settle();assert.equal(updates.at(-1).mapPreview,null);
  pending[1].resolve({items:[{...bird,id:'obs_private',visibility:'private'}]});await settle();
  assert.equal(updates.at(-1).mapPreview.id,'obs_private');assert.equal(updates.at(-1).mapPreview.thumb,'');
  p.schedule({...query,scope:'all'});t.mock.timers.tick(360);const before=updates.length;p.close();
  pending[2].resolve({items:[bird]});await settle();assert.equal(updates.length,before);
});
test('empty and failed map previews have explicit states and an explicit retry can recover',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});const updates=[];let mode='empty';
  const p=mapPreview(v=>updates.push(v),async()=>{if(mode==='error')throw Error('offline');return {items:mode==='ready'?[bird]:[]};});
  p.schedule(query);t.mock.timers.tick(360);await settle();assert.equal(updates.at(-1).previewState,'empty');
  mode='error';p.schedule(query,true);t.mock.timers.tick(360);await settle();assert.equal(updates.at(-1).previewState,'error');
  mode='ready';p.schedule(query,true);t.mock.timers.tick(360);await settle();assert.equal(updates.at(-1).previewState,'ready');p.close();
});
test('private summaries never become public image requests and missing dates are not invented',()=>{
  assert.equal(mapRecordView({...bird,visibility:'private'}).thumb,'');
  assert.equal(mapRecordView({...bird,visibility:'private'}).locationLabel,'仅自己');
  assert.equal(mapRecordView({...bird,date:''}).dateLabel,'日期未填');
  assert.equal(mapRecordView(bird).dateLabel,'2026年11月28日');
  assert.equal(mapRecordView(bird).placeName,'北京');
});
test('the map viewport reaches behind the floating toolbar and continues behind the phone dock',()=>{
  for(const [width,height] of [[320,400],[365,660],[412,777],[700,800],[1024,220]]){
    const p=mapPanes(width,height);assert.equal(p.mapHeight,p.fieldHeight);
    assert.equal(p.nativeHeight,height);
    assert.ok(p.nativeHeight>=0);assert.ok(p.sheetHeight<=height);assert.ok(p.sheetHeaderHeight<=p.sheetHeight);
    if(p.wide)assert.ok(p.sheetHeight+16<=height);else if(p.tiny)assert.equal(p.sheetHeight,Math.max(0,height-54));else assert.ok(p.sheetHeight<=height*.46);
  }
});
