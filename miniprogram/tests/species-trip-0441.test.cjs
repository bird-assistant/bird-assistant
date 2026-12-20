const {test}=require('node:test');
const assert=require('node:assert/strict');
function environment(){const saved=new Map();global.wx={canIUse:()=>false,getStorageSync:k=>saved.get(k)||'',setStorageSync:(k,v)=>saved.set(k,v),getWindowInfo:()=>({windowWidth:390,windowHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62}),nextTick:fn=>fn(),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};}
function host(path,component=false){let d;global[component?'Component':'Page']=v=>d=v;const f=require.resolve('../.test-build/'+path+'/index.js');delete require.cache[f];require(f);const p={data:structuredClone(d.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const[k,v]of Object.entries(component?d.methods:d))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);return {p,d};}
const tap=(key,value)=>({currentTarget:{dataset:{[key]:value}}});
test('species scroll only brings low tabs up; identity always returns to the top',()=>{
 const {speciesScrollTarget:target}=require('../.test-build/field/services/species-motion.js');
 assert.equal(target('identity',120,600,88,844),0);
 assert.equal(target('places',350,450,88,844),null);
 assert.equal(target('posts',466,450,88,844),null);
 assert.equal(target('places',600,450,88,844),944);
 assert.equal(target('posts',200,100,62,327),220);
});
test('species scroll decelerates, finishes exactly, and can be interrupted',t=>{
 environment();t.mock.timers.enable({apis:['Date','setTimeout'],now:0});const positions=[];wx.pageScrollTo=options=>positions.push(options.scrollTop);
 const {easeSpeciesScroll}=require('../.test-build/field/services/species-motion.js');let active=true;const cancel=easeSpeciesScroll(900,0,()=>active);
 t.mock.timers.tick(100);t.mock.timers.tick(100);t.mock.timers.tick(100);
 assert.equal(positions.at(-1),0);assert.ok(900-positions[1]>positions[1]-positions[2]);
 const prior=positions.length;easeSpeciesScroll(0,700,()=>active);active=false;cancel();t.mock.timers.tick(600);assert.equal(positions.length,prior+1);
});
test('map handoff exposes the active bird name and X clears both name and filter',()=>{
 environment();wx.switchTab=()=>{};const c=require('../.test-build/services/community.js'),{p,d}=host('travel/components/field-map',true);p.centerMap=()=>{};p.closeList=()=>{};p.renderClusters=()=>{};p.focusMap=()=>{};p.closeSearch=()=>{};p.load=()=>{};
 c.openMap({latitude:40,longitude:116},'swan','黑天鹅',1);d.pageLifetimes.show.call(p);assert.equal(p.data.keyword,'黑天鹅');assert.equal(p.data.species,'swan');
 p.clearSpecies();assert.equal(p.data.keyword,'');assert.equal(p.data.species,'');
});
test('photo flips keep dimensions, advance in one direction, and scrolling does not flip',()=>{
 environment();const {p}=host('components/photo-card',true);Object.assign(p.data,{fileInfo:{title:'Camera'},width:300,height:220});
 for(let i=1;i<=6;i++){p.tapCard();assert.equal(p.data.rotation,i*180);assert.equal(p.data.flipped,i%2===1);assert.equal(p.data.height,220);assert.equal(p.data.width,300);}
 p.touchStart({touches:[{clientX:10,clientY:10}]});p.touchMove({touches:[{clientX:10,clientY:35}]});p.tapCard();assert.equal(p.data.rotation,1080);
});
test('nearby watch is bounded, deduplicated, removable and filters actual distances only',()=>{
 const w=require('../.test-build/travel/services/nearby-watch.js');for(const bird of w.nearbyWatch())w.unwatchNearby(bird.id);
 for(let i=0;i<7;i++)w.watchNearby({id:String(i),name:'bird'+i});assert.equal(w.nearbyWatch().length,5);w.watchNearby({id:'6',name:'bird6'});assert.equal(w.nearbyWatch().length,5);w.unwatchNearby('4');assert.equal(w.nearbyWatch().length,4);
 assert.deepEqual(w.nearbyEvidence([{id:'a',km:29,latest:'2024-02-18'},{id:'b',km:31},{id:'c',km:null}],30).map(p=>p.id),['a']);
 assert.deepEqual([5,9,16,17,19,0].map(w.departureScene),['dawn','day','day','dusk','night','night']);
 for(const bird of w.nearbyWatch())w.unwatchNearby(bird.id);
});
test('late nearby results cannot overwrite a changed origin or range, including errors',async t=>{
 environment();const c=require('../.test-build/services/community.js'),pending=[];t.mock.method(c,'api',()=>new Promise((resolve,reject)=>pending.push({resolve,reject})));const {p}=host('travel/trip');p.data.point={latitude:40,longitude:116};p.data.watchBirds=[{id:'swan',name:'黑天鹅'}];
 const first=p.loadNearby();p.data.radius=10;const second=p.loadNearby();pending[1].resolve({items:[{id:'new',km:8,latest:'2026-01-01'}]});await second;pending[0].reject(new Error('old request failed'));await first;assert.equal(p.data.evidenceRows[0].places[0].id,'new');assert.equal(p.data.evidenceRows[0].error,'');assert.equal(p.data.evidenceBusy,false);
});

test('watch chips drive the request, reset the parent and restore the targets from history',async t=>{
 environment();
 const service=require('../.test-build/services/community.js');
 const watches=require('../.test-build/travel/services/nearby-watch.js');
 watches.replaceNearbyWatch([]);t.after(()=>watches.replaceNearbyWatch([]));
 const requests=[];
 t.mock.method(service,'api',async(url,method,body)=>{
   if(url.endsWith('/place-label'))return {version:1,available:false,code:'PLACE_NOT_CONFIGURED'};
   if(url.endsWith('/me'))return {id:'owner'};
   if(url.endsWith('/places'))return {items:[]};
   requests.push(body);
   return {turn:'turn'+requests.length,answer:'回答',start:'2026-12-02T07:00:00+08:00',end:'2026-12-02T09:00:00+08:00'};
 });
 const {p}=host('travel/trip');p.onLoad({lat:'39.9',lon:'116.4'});
 await p.ask();
 const grosbeak={id:'avibase-507C9379',name:'黑尾蜡嘴雀'},swan={id:'avibase-46B54DB1',name:'黑天鹅'};
 p.addWatch({detail:grosbeak});assert.equal(p.data.answer,null);
 await p.ask();assert.equal(requests[1].species,grosbeak.id);assert.match(requests[1].question,/黑尾蜡嘴雀/);assert.equal(requests[1].parentTurn,null);
 p.addWatch({detail:swan});p.setData({radius:50,question:'带孩子怎么走？'});await p.ask();
 assert.deepEqual(requests[2].speciesIds,[grosbeak.id,swan.id]);assert.equal(requests[2].question,'带孩子怎么走？');assert.equal(requests[2].parentTurn,null);
 p.removeWatch(tap('id',grosbeak.id));assert.equal(p.data.answer,null);assert.equal(p.data.species,swan.id);
 p.allBirds();assert.deepEqual(p.data.watchBirds,[]);
 await p.openHistory(tap('id',requests[2].requestId));p.onShow();
 assert.deepEqual(p.data.watchBirds.map(bird=>bird.id),[grosbeak.id,swan.id]);assert.equal(p.data.radius,50);
 await p.ask();assert.equal(requests[3].parentTurn,'turn3');assert.deepEqual(requests[3].speciesIds,requests[2].speciesIds);
});
