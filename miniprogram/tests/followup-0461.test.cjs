const {test}=require('node:test'),assert=require('node:assert/strict');
global.wx={getStorageSync:()=>'',getAppBaseInfo:()=>({theme:'light'}),canIUse:()=>false};
function page(path){let definition;global.Page=value=>definition=value;const file=require.resolve('../.test-build/'+path+'/index.js');delete require.cache[file];require(file);const host={data:structuredClone(definition.data),setData(value){Object.assign(this.data,value);}};for(const [key,value]of Object.entries(definition))if(key!=='data')host[key]=typeof value==='function'?value.bind(host):structuredClone(value);return host;}
const tap=id=>({currentTarget:{dataset:{id}}});
test('note excerpts preserve paragraph boundaries and bound the list payload without modifying the original',()=>{
 const {noteExcerpt}=require('../.test-build/services/field-notes.js');
 const body='两只水鸟慢慢游近。\r\n\r\n记下嘴与羽色，回去再核对。';assert.equal(noteExcerpt(body),'两只水鸟慢慢游近。\n\n记下嘴与羽色，回去再核对。');assert.ok(body.includes('\r\n'));
 assert.equal(noteExcerpt('鸟'.repeat(5000)).length,111);assert.ok(noteExcerpt('鸟'.repeat(5000)).endsWith('…'));
});
test('10000 mixed replies start at ten roots with every branch collapsed and bounded expansion',()=>{
 const {replyWindow}=require('../.test-build/field/services/reply-window.js');
 const rows=Array.from({length:10000},(_,i)=>({id:'r'+i,parentId:i%10?'r'+(i-i%10):'',body:'Reply '+i}));
 const first=replyWindow(rows);assert.equal(first.total,1000);assert.equal(first.remaining,990);assert.equal(first.threads.length,10);assert.ok(first.threads.every(t=>t.children.length===0&&t.childCount===9));
 const root=first.threads[0].id,expanded=replyWindow(rows,10,{[root]:6});assert.equal(expanded.threads[0].children.length,6);assert.equal(expanded.threads[0].hiddenCount,3);assert.equal(expanded.threads[1].children.length,0);assert.equal(replyWindow(rows,20).threads.length,20);
});
test('5000-deep legacy chains and cycles retain reply context without recursive rendering',()=>{
 const {replyWindow}=require('../.test-build/field/services/reply-window.js'),{forumThreads}=require('../.test-build/services/forum.js');
 const rows=Array.from({length:5000},(_,i)=>({id:String(i),parentId:i?String(i-1):'',publicName:'Bird '+i}));const first=replyWindow(rows);assert.equal(first.threads[0].childCount,4999);assert.equal(first.threads[0].children.length,0);
 const expanded=replyWindow(rows,10,{'0':12});assert.equal(expanded.threads[0].children.length,12);assert.equal(expanded.threads[0].children[11].parentId,'11');assert.equal(expanded.threads[0].children[11].indent,2);
 const cycle=forumThreads([{id:'b',parentId:'a'},{id:'a',parentId:'b'},{id:'c',parentId:'b'}]);assert.equal(new Set(cycle.flatMap(t=>[t.root.id,...t.children.map(c=>c.id)])).size,3);
});
test('reply controls reveal only one bounded batch and collapse the same branch again',async()=>{
 const p=page('field/hub');p.data.screen='record';p.data.record={replies:Array.from({length:80},(_,i)=>({id:'r'+i,parentId:i<30&&i?'r0':''}))};p.setData(p.replyView(p.data.record.replies));assert.equal(p.data.replyThreads.length,10);
 p.toggleThread(tap('r0'));assert.equal(p.data.replyThreads[0].children.length,6);p.moreThread(tap('r0'));assert.equal(p.data.replyThreads[0].children.length,12);p.toggleThread(tap('r0'));assert.equal(p.data.replyThreads[0].children.length,0);
 await p.moreReplies();assert.equal(p.data.replyThreads.length,20);assert.equal(p.data.replyThreads[0].children.length,0);
});
test('compact notes reach the safe bottom while the expanded editor still respects the tab reserve',()=>{
 const {noteBounds,placeNote}=require('../.test-build/services/floating-note.js');const view={width:390,height:844,top:88,bottom:120,compactBottom:20};
 const compact=placeNote(view,false,300,10000),expanded=noteBounds(view,true);assert.equal(compact.y+compact.height,824);assert.ok(expanded.maxY+expanded.height===720);assert.ok(compact.y>noteBounds({...view,compactBottom:120},false).maxY);
});
test('selected district and park names survive while broad coordinates never invent them',()=>{
 const {chosenPlace,departureRegionLabel}=require('../.test-build/travel/services/region-label.js'),point={latitude:40,longitude:116.3};
 const selected=chosenPlace({address:'北京市海淀区新建宫门路',name:'颐和园'});assert.equal(selected,'北京市海淀区新建宫门路 · 颐和园');assert.equal(departureRegionLabel(point,selected),selected);assert.match(departureRegionLabel(point,'我的位置附近'),/区县待确认/);assert.doesNotMatch(departureRegionLabel(point,'我的位置附近'),/海淀|颐和园/);
});
test('rapid library selections settle on the newest indicator and covers stay inside the bundled catalogue',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const p=page('field/hub');p.data.screen='library';p.data.atlas={index:[{id:'a'},{id:'b'},{id:'c'}]};p.data.atlasActive='a';p.animateAtlasOrder('c');p.animateAtlasOrder('b');t.mock.timers.tick(150);assert.equal(p.data.atlasActive,'b');assert.match(p.data.atlasRailStyle,/^top:46px;height:40px;/);assert.equal(require('../.test-build/field/services/library-motion.js').sampleLibraryJelly(p._atlasJellyRail,Date.now()+1000).position,1);
 const {nextLibraryCover}=require('../.test-build/field/services/library-motion.js');for(const value of [0,.5,1])assert.equal(nextLibraryCover('woodland',()=>value),'waterside');p.stopAtlasMotion();
});
test('hold recording requests ten seconds and stops once at the limit or on early release',t=>{
 t.mock.timers.enable({apis:['setInterval']});const p=page('pages/identify');let starts=0,stops=0;p._visible=true;p._holding=true;p.data.cameraReady=true;p.data.view='live';p.stopCaptureBuffer=()=>{};p.stopVision=()=>{};p._camera={startRecord(options){starts++;assert.equal(options.timeout,10);options.success();},stopRecord(){stops++;}};
 p.startVideo();t.mock.timers.tick(10000);assert.equal(p.data.recordSeconds,10);assert.equal(stops,1);t.mock.timers.tick(10000);assert.equal(stops,1);p.data.busy=false;p.startVideo();t.mock.timers.tick(2000);p.stopVideo();t.mock.timers.tick(10000);assert.equal(starts,2);assert.equal(stops,2);
});
