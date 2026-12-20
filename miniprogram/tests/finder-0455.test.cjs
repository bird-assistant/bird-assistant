require('./helpers/app-dialog-host.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const api=require('../.test-build/services/community.js');
const watch=require('../.test-build/travel/services/nearby-watch.js');
function environment(){global.wx={canIUse:()=>false,getStorageSync:()=>'',getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24,safeArea:{bottom:810}}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62,left:290}),hideKeyboard(){},showToast(){}};watch.replaceNearbyWatch([]);}
function component(path,extra={}){let definition;global.Component=d=>definition=d;const file=require.resolve('../.test-build/'+path+'/index.js');delete require.cache[file];require(file);const props=Object.fromEntries(Object.entries(definition.properties||{}).map(([key,v])=>[key,v.value??(v===Number?0:v===Boolean?false:v===String?'':undefined)]));const p={data:{...props,...structuredClone(definition.data||{}),...extra},events:[],setData(values){Object.assign(this.data,values);},triggerEvent(name,detail){this.events.push({name,detail});}};for(const [key,fn]of Object.entries(definition.methods))p[key]=fn.bind(p);if(path==='components/species-search'){definition.lifetimes.attached.call(p);Object.assign(p.data,extra);}require('./helpers/sheet-events-04109.cjs')(p,definition.methods,extra.open??true);return {p,definition};}
const tick=()=>new Promise(setImmediate);
test('real species-search selection follows the finder WXML event binding, adds one target and retrieves its records',async t=>{
 environment();const requests=[];t.mock.method(api,'api',async(url,method,query)=>{if(url.endsWith('/place-label'))return {version:1,available:false,code:'PLACE_NOT_CONFIGURED'};requests.push({url,method,query});return {items:[{latitude:40.01,longitude:116.01,placeName:'颐和园',count:2,latest:'2026-12-01'}]};});
 const {p:finder,definition}=component('travel/components/bird-finder',{height:600,centerLatitude:40,centerLongitude:116,intent:{}});definition.lifetimes.attached.call(finder);
 try{finder.toggleSearch();const source=fs.readFileSync('miniprogram/travel/components/bird-finder/index.wxml','utf8'),tag=source.match(/<species-search\b[^>]*>/)[0];
 const {p:search}=component('components/species-search',{matches:[{id:'swan',name:'大天鹅',scientific:'Cygnus cygnus'}],query:'天鹅'});
 search.triggerEvent=(name,detail)=>{const handler=tag.match(new RegExp('bind'+name+'="([^"]+)"'))?.[1];if(handler)finder[handler]({detail});};
 search.select({currentTarget:{dataset:{id:'swan'}}});await tick();assert.deepEqual(finder.data.birdIds,['swan']);assert.equal(finder.data.birds[0].name,'大天鹅');assert.equal(finder.data.searchOpen,false);assert.equal(requests.length,1);assert.match(requests[0].url,/species\/swan\/places$/);assert.equal(requests[0].query.latitude,40);assert.equal(search.data.query,'');
 }finally{definition.lifetimes.detached.call(finder);watch.replaceNearbyWatch([]);}
});
test('target additions keep the five-bird bound, reject duplicates and removals allow a replacement',async()=>{
 environment();let notices=0;wx.showToast=()=>notices++;const {p}=component('travel/components/bird-finder',{_active:true});p.load=async()=>{};
 for(let i=0;i<5;i++)p.addBird({detail:{id:String(i),name:'鸟'+i}});
 p.addBird({detail:{id:'0',name:'鸟0'}});assert.equal(p.data.birds.length,5);p.addBird({detail:{id:'6',name:'鸟6'}});assert.equal(p.data.birds.length,5);assert.equal(notices,1);
 p.removeBird({currentTarget:{dataset:{id:'2'}}});p.addBird({detail:{id:'6',name:'鸟6'}});assert.deepEqual(p.data.birdIds,['0','1','3','4','6']);watch.replaceNearbyWatch([]);
});
test('origin choices use the in-app sheet, cancel without changing the fixed origin and route all three choices',()=>{
 environment();wx.showActionSheet=()=>assert.fail('native action sheet must not be opened');const {p}=component('travel/components/bird-finder',{_active:true,origin:{latitude:40,longitude:116}});
 p.chooseOrigin();assert.equal(p.data.originOpen,true);p.closeOrigin();assert.deepEqual(p.data.origin,{latitude:40,longitude:116});assert.equal(p.events.length,0);
 for(const value of [0,1,2]){p.chooseOrigin();p.originChanged({detail:{value}});assert.equal(p.data.originOpen,false);}
 assert.deepEqual(p.events.map(e=>[e.name,e.detail?.kind]),[['originrequest',undefined],['chooseorigin','gps'],['chooseorigin','manual']]);p.data._active=false;p.originChanged({detail:{value:1}});assert.equal(p.events.length,3);
});
test('finder resize caps contained search results and keeps origin sheet above the safe-area tab and raised scan circle',()=>{
 environment();const {p}=component('travel/components/bird-finder',{height:414});p.fit();assert.equal(p.data.searchLimit,54);assert.equal(p.data.sheetBottom,132);p.data.height=690;p.fit();assert.equal(p.data.searchLimit,216);
 const {p:search}=component('components/species-search',{maxResultsHeight:54,matches:Array.from({length:8},(_,i)=>({id:String(i)}))});search.resizeResults();assert.equal(search.data.availableHeight,54);assert.equal(search.data.listHeight,54);
 wx.getWindowInfo=()=>({windowWidth:780,windowHeight:360});const {p:sheet,definition}=component('components/choice-sheet',{open:true,options:['a','b','c'],descriptions:['one','two','three'],subtitle:'Fixed origin',maxBody:210,bottomOffset:98});definition.observers['open, options, title, subtitle'].call(sheet,true,sheet.data.options,210);assert.equal(sheet.data.bodyHeight,70);
});
