const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
function environment(){const saved=new Map();global.wx={canIUse:()=>false,getStorageSync:k=>saved.get(k)||'',setStorageSync:(k,v)=>saved.set(k,structuredClone(v)),getWindowInfo:()=>({windowWidth:390,windowHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62}),nextTick:fn=>fn(),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};return saved;}
function host(path,component=false){let d;global[component?'Component':'Page']=value=>d=value;const file=require.resolve('../.test-build/'+(path==='pages/journal'?'journal/editor':path)+'/index.js');delete require.cache[file];require(file);const p={data:structuredClone(d.data),setData(value,done){Object.assign(this.data,value);done?.();}};for(const[k,v]of Object.entries(component?d.methods:d))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);return component?p:registerPage(p);}
const tap=(key,value)=>({currentTarget:{dataset:{[key]:value}}});

test('restored map preview actually schedules the current region and preserves retry',t=>{
 environment();const source=require('../.test-build/travel/services/map-preview.js'),calls=[];t.mock.method(source,'mapPreview',()=>({schedule:(query,force)=>calls.push({query,force}),close(){}}));
 const p=host('travel/components/field-map',true);p.data.total=3;p.data._query={species:'sparrow',minLatitude:40};p.startPreview();p.refreshPreview();p.data.previewState='error';p.openPreview();assert.equal(calls.length,2);assert.deepEqual(calls[0].query,p.data._query);assert.equal(calls[1].force,true);
 p.data.listOpen=true;p.refreshPreview();assert.equal(calls.length,2,'a hidden preview does not fetch over the result list');
});
test('locating the same preview/row again restarts the row pulse and keeps the native map zoom',async()=>{
 environment();wx.createMapContext=()=>({getScale:options=>options.success({scale:14.5})});const p=host('travel/components/field-map',true),points=[],row={id:'bird',speciesName:'样例',displayLocation:{latitude:40,longitude:116},visibility:'public'};p.focusMap=point=>points.push(point);p.data.mapPreview=row;p.data.selected=[row];await p.locatePreview();await p.locatePreview();await p.focusRecord(tap('id',row.id));assert.equal(p.data.locatePulse,3);assert.equal(points.length,3);assert.ok(points.every(point=>point.scale===14.5&&point.latitude===40&&point.longitude===116));assert.equal(p.data.recordFocusLocked,true);
});
test('arming and tiny upward motion have no fog; completed paper is hidden inside the bounded core',()=>{
 const {paperSharePose,paperCloudBounds}=require('../.test-build/services/paper-gesture.js');
 for(const tiny of [false,true])for(const height of [100,260,500,800]){
  const cloud=paperCloudBounds(88,148,190,220,tiny);assert.equal(cloud.top,88);assert.ok(cloud.top+cloud.height>=190&&cloud.top+cloud.height<220);assert.ok(cloud.bottom>148&&cloud.bottom<cloud.top+cloud.height);
  let prior=0;for(let i=0;i<=100;i++){const p=i/100,pose=paperSharePose(p,420,280,height,cloud.top,cloud.bottom);assert.ok(pose.fog>=prior);prior=pose.fog;if(p<=.06)assert.equal(pose.fog,0);if(pose.style.endsWith('opacity:0'))assert.ok(pose.top>=cloud.top-1e-7&&pose.bottom<=cloud.bottom+1e-7);}
  const end=paperSharePose(1,420,280,height,cloud.top,cloud.bottom);assert.equal(end.fog,1);assert.ok(end.scale<=.22);assert.match(end.style,/rotateX\(48deg\)/);assert.match(end.style,/opacity:0$/);
 }
});
test('button share keeps the deck; swipe share stays hidden across a native return and restores on close',t=>{
 environment();t.mock.timers.enable({apis:['setTimeout']});const p=host('journal/editor'),doc=require('../.test-build/services/journal-model.js').makeJournal([],'Unchanged');p.data.doc=doc;p.data.view='home';p._active=true;
 p.shareJournal(tap('id',doc.id));assert.equal(p.data.shareOpen,true);assert.equal(p.data.shareFromGesture,false);assert.equal(p.data.paperVisualId,'');assert.equal(p.data.paperPhase,'');p.closeShare();assert.equal(p.data.paperPhase,'');
 p.shareJournal(tap('id',doc.id),true);assert.equal(p.data.shareFromGesture,true);assert.equal(p.data.paperPhase,'hidden');p.closePaperAction();assert.equal(p.data.paperPhase,'hidden');p.closeShare();assert.equal(p.data.paperPhase,'returning');t.mock.timers.tick(340);assert.equal(p.data.paperPhase,'');assert.equal(p.data.shareFromGesture,false);
});
test('inbox indicator stretches in both directions, settles, and cancels its pending animation on hide',t=>{
 environment();t.mock.timers.enable({apis:['setTimeout']});const p=host('field/social');p._visible=true;p.inboxTab(tap('tab','activity'));assert.match(p.data.inboxIndicatorStyle,/right:calc\(0% \+ 4px\).*--edge-l:88ms/);t.mock.timers.tick(130);assert.match(p.data.inboxIndicatorStyle,/left:calc\(50%/);p.inboxTab(tap('tab','messages'));assert.match(p.data.inboxIndicatorStyle,/left:calc\(0% \+ 4px\).*--edge-r:0ms/);p.stop();t.mock.timers.tick(200);assert.match(p.data.inboxIndicatorStyle,/left:calc\(0%/);assert.match(p.data.inboxIndicatorStyle,/min-width:calc\(50% - 8px\).*--edge-r:0ms/);
});
test('catalogue rail keeps the target below the fixed header and ignores a late previous selection',t=>{
 environment();const callbacks=[],scrolls=[];wx.createSelectorQuery=()=>({in(){return this;},selectAll(){return this;},boundingClientRect(){return this;},selectViewport(){return this;},scrollOffset(){return this;},exec(fn){callbacks.push(fn);}});t.mock.method(require('../.test-build/services/navigation.js'),'scrollPage',value=>scrolls.push(value.scrollTop));const p=host('field/hub');Object.assign(p.data,{screen:'library',hubHeaderHeight:88,atlas:{flat:false,index:[{id:'first'},{id:'last'}]}});p.selectAtlasOrder(tap('id','first'));p.selectAtlasOrder(tap('id','last'));callbacks[0]([[{id:'atlas-order-first',top:300},{id:'atlas-order-last',top:600}],{scrollTop:800}]);assert.deepEqual(scrolls,[]);callbacks[1]([[{id:'atlas-order-first',top:50},{id:'atlas-order-last',top:200}],{scrollTop:800}]);assert.deepEqual(scrolls,[902]);p.selectAtlasOrder(tap('id','unknown'));assert.equal(p.data.atlasActive,'last');
});
test('all calendar months, including future years and image-error fallback, use an existing local asset',()=>{
 environment();const {calendarSpotlight}=require('../.test-build/services/calendar-spotlight.js');for(const year of [2026,2027,2028])for(let m=1;m<=12;m++){const scene=calendarSpotlight(year+'-'+String(m).padStart(2,'0')+'-01');assert.ok(fs.existsSync('miniprogram'+scene.image));assert.ok(scene.title.includes('月'));}
 const p=host('pages/profile');p.data.month='2027-01-01';p.data.calendarSpotlight=calendarSpotlight(p.data.month);p.calendarImageError();assert.equal(p.data.calendarSpotlight.image,'/assets/covers/woodland.jpg');const current=p.data.calendarSpotlight;p.calendarImageError();assert.equal(p.data.calendarSpotlight,current);
});

function attention(t,responder){environment();let active=true,revision=1,id='me';const api=require('../.test-build/services/community.js'),identity=require('../.test-build/services/birder-identity.js');t.mock.method(api,'sessionState',()=>active?'active':'out');t.mock.method(api,'sessionRevision',()=>revision);t.mock.method(identity,'readIdentity',async()=>({id,profile:{nickname:id}}));t.mock.method(api,'api',responder);const file=require.resolve('../.test-build/services/notification-badges.js');delete require.cache[file];const service=require(file);return{service,setAccount(value){id=value;revision++;},logout(){active=false;revision++;}};}
const responses=(path)=>path.endsWith('/checkins')?Promise.reject(new Error('old server')):Promise.resolve({items:[]});
test('attention reads coalesce, retain muted-conversation preferences and acknowledge only viewed activity',async t=>{
 const calls=[],env=attention(t,async path=>{calls.push(path);if(path.endsWith('/inbox'))return{items:[{peer:'quiet',unread:5}]};if(path.endsWith('/activity'))return{items:[{id:'reply-1'}]};return responses(path);});
 require('../.test-build/services/social-local.js').saveConversationPrefs('me','chat','quiet',{quiet:true});const a=env.service.refreshAttention(),b=env.service.refreshAttention();assert.equal(a,b);await a;
 assert.equal(calls.length,7);assert.equal(env.service.attentionSnapshot().messages,false);assert.equal(env.service.attentionSnapshot().activity,true);assert.equal(env.service.attentionSnapshot().checkIn,true);await env.service.refreshAttention();assert.equal(calls.length,7);
 env.service.acknowledgeActivity('other',[{id:'reply-1'}]);assert.equal(env.service.attentionSnapshot().activity,true);env.service.acknowledgeActivity('me',[{id:'reply-1'}]);assert.equal(env.service.attentionSnapshot().activity,false);
 env.service.invalidateAttention();await env.service.refreshAttention();assert.equal(env.service.attentionSnapshot().activity,false);
});
test('a missing groups endpoint cannot hide a new direct message or friend request',async t=>{
 const env=attention(t,async path=>{if(path.endsWith('/groups'))throw new Error('unavailable');if(path.endsWith('/inbox'))return{items:[{peer:'bird',unread:1}]};if(path.endsWith('/friends'))return{items:[{id:'friend',relationship:'incoming'}]};return responses(path);});await env.service.refreshAttention();assert.equal(env.service.attentionSnapshot().messages,true);assert.equal(env.service.attentionSnapshot().requests,true);
});
test('a late attention response from the previous account cannot repopulate the next account dot',async t=>{
 let release;const env=attention(t,path=>path.endsWith('/inbox')?new Promise(resolve=>release=resolve):responses(path));const work=env.service.refreshAttention();await new Promise(setImmediate);env.logout();await env.service.refreshAttention();release({items:[{peer:'secret',unread:20}]});await work;assert.deepEqual(env.service.attentionSnapshot(),{posts:false,messages:false,requests:false,activity:false,checkIn:false,badges:false,any:false});
});

test('viewing the latest posts clears only those posts and preserves an unread chat',async t=>{
 let posts=[{id:'new-post'}];const env=attention(t,async path=>path.endsWith('/posts')?{items:posts}:path.endsWith('/inbox')?{items:[{peer:'bird',unread:1}]}:responses(path));
 await env.service.refreshAttention();assert.equal(env.service.attentionSnapshot().posts,true);assert.equal(env.service.attentionSnapshot().messages,true);
 await env.service.acknowledgePosts(posts);assert.equal(env.service.attentionSnapshot().posts,false);assert.equal(env.service.attentionSnapshot().messages,true);
 posts=[{id:'newer-post'},{id:'new-post'}];env.service.invalidateAttention();await env.service.refreshAttention();assert.equal(env.service.attentionSnapshot().posts,true);
 await env.service.acknowledgePosts([{id:'new-post'}]);assert.equal(env.service.attentionSnapshot().posts,true);
 env.setAccount('other');await env.service.refreshAttention();assert.equal(env.service.attentionSnapshot().posts,true,'post receipts belong to their account');
});
test('late forum acknowledgements cannot clear the next account and an outage retains the post dot',async t=>{
 let fail=false;const env=attention(t,async path=>{if(path.endsWith('/posts')){if(fail)throw Error('offline');return{items:[{id:'unread'}]};}return responses(path);});
 await env.service.refreshAttention();fail=true;env.service.invalidateAttention();await env.service.refreshAttention();assert.equal(env.service.attentionSnapshot().posts,true);
 let release;t.mock.method(require('../.test-build/services/birder-identity.js'),'readIdentity',()=>new Promise(resolve=>release=resolve));const pending=env.service.acknowledgePosts([{id:'unread'}]);env.logout();release({id:'me',profile:{nickname:'me'}});await pending;assert.equal(env.service.attentionSnapshot().posts,false);assert.equal(wx.getStorageSync('bird-assistant.posts-seen.v1.me'),'','a stale receipt is never written');
});

test('share fog fully covers the heading by first contact, including a cover immediately below it',()=>{
 const {paperSharePose,PAPER_HOLD_MS}=require('../.test-build/services/paper-gesture.js');
 assert.equal(PAPER_HOLD_MS,1000);
 for(const height of [120,400,800]){
  // Hold total height constant as the feather grows.
  const at=p=>paperSharePose(p,500,280,height,100,100+180*.61/.76);
  assert.equal(at(.06).fog,0);assert.ok(at(.1).fog>0&&at(.1).fog<1);
  if(height===120)assert.ok(at(.27).fog<1);
  assert.equal(at(.28).fog,1);assert.equal(at(1).fog,1);
  for(const gap of [2,8,16,48,100])for(let step=0;step<=100;step++){
    const pose=paperSharePose(step/100,310+gap+height*.6,280,height,100,280);
    const y=Number(pose.style.match(/translateY\(([-.0-9]+)px/)[1]);
    const angle=Number(pose.style.match(/ rotate\(([-.0-9]+)deg/)[1])*Math.PI/180;
    const upper=310+gap+height*.6+y-(height*.6*Math.cos(angle)+140*Math.abs(Math.sin(angle)))*pose.scale;
    if(upper<=310)assert.equal(pose.fog,1);
  }
  let prior=0;for(let i=0;i<=100;i++){const pose=at(i/100);assert.ok(pose.fog>=prior);prior=pose.fog;if(pose.style.endsWith('opacity:0'))assert.ok(pose.top>=100-1e-7&&pose.bottom<=280+1e-7);}
 }
});
