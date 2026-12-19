const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function environment(){
 const saved=new Map(),files=new Map(),deleted=[];
 const fileSystem={accessSync(path){if(!files.has(path)&&!path.endsWith('/display-media-cache/'))throw Error('ENOENT');},mkdirSync(){},writeFileSync:(path,data)=>files.set(path,Buffer.from(data)),statSync:path=>({isFile:()=>true,size:files.get(path)?.length||0}),unlinkSync:path=>{deleted.push(path);files.delete(path);},writeFile(o){files.set(o.filePath,Buffer.from(o.data,o.encoding));o.success?.({});},copyFile(o){files.set(o.destPath,files.get(o.srcPath));o.success?.({});},saveFile(o){files.set('/user/saved.jpg',Buffer.from('photo'));o.success?.({savedFilePath:'/user/saved.jpg'});}};
 global.wx={env:{USER_DATA_PATH:'/user'},getStorageSync:key=>structuredClone(saved.get(key)||''),setStorageSync:(key,value)=>saved.set(key,structuredClone(value)),removeStorageSync:key=>saved.delete(key),getStorageInfoSync:()=>({keys:[...saved.keys()],currentSize:1}),getFileSystemManager:()=>fileSystem,base64ToArrayBuffer:value=>Uint8Array.from(Buffer.from(value,'base64')).buffer,
 getWindowInfo:()=>({windowWidth:390,windowHeight:844,statusBarHeight:24,safeArea:{bottom:820}}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62}),nextTick:fn=>fn(),canIUse:()=>false,setNavigationBarTitle(){},pageScrollTo(){},showToast(){},hideKeyboard(){}};
 return {saved,files,deleted,fileSystem};
}
function host(name,component=false){let d;global[component?'Component':'Page']=value=>d=value;const path=require.resolve('../.test-build/'+(name==='pages/journal'?'journal/editor':name)+'/index.js');delete require.cache[path];require(path);const patches=[],p={data:{...Object.fromEntries(Object.entries(d.properties||{}).map(([key,v])=>[key,v.value])),...structuredClone(d.data)},events:[],setData(value,done){patches.push(value);Object.assign(this.data,value);done?.();},triggerEvent(...value){this.events.push(value);}};for(const[k,v]of Object.entries(component?d.methods:d))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);return {p:component?p:registerPage(p),d,patches};}
const tap=(key,value)=>({currentTarget:{dataset:{[key]:value}}});

test('close and member buttons have no ancestor that captures touchstart as a sheet drag',()=>{
 let grips=0,closes=0;const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(dir+'/'+e.name):e.name.endsWith('.wxml')?[dir+'/'+e.name]:[]);
 for(const path of walk('miniprogram')){const stack=[];for(const match of fs.readFileSync(path,'utf8').matchAll(/<!--[\s\S]*?-->|<\/?[\w-]+\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)){const token=match[0];if(token.startsWith('<!--'))continue;if(token.startsWith('</')){stack.pop();continue;}if(/class="sheet-grab"/.test(token)){grips++;assert.match(token,/(?:catch|bind)touchstart="(?:sheet|record)DragStart"/);}
 if(token.includes('class="sheet-grab"')&&token.includes('catchtap=')){
   assert.match(token,/aria-role="button"/);assert.match(token,/aria-label="[^"]+"/);
   assert.ok(token.includes('data-dismiss="collapseList"')||token.includes('catchtap="'+token.match(/data-dismiss="(\w+)"/)[1]+'"'));closes++;
 }
 if(token.startsWith('<button')&&(/aria-label="关闭|bindtap="close|bindtap="selectSettingsTab/.test(token))){closes++;assert.ok(stack.every(parent=>!parent.includes('catchtouchstart="sheetDragStart"')),path+' '+token);}
 if(!token.endsWith('/>'))stack.push(token);}}
 assert.ok(grips>=12);assert.ok(closes>=25);
});

test('choice/calendar close dispatches, page close handlers and group Members remain operable',()=>{
 environment();for(const component of ['choice-sheet','date-calendar','color-picker']){const {p}=host((component==='color-picker'?'journal/':'components/')+component,true);p.data.open=true;p.close();assert.equal(p.events.at(-1)[0],'close');}
 const {p}=host('journal/editor');for(const [flag,method] of [['libraryToolsOpen','closeLibraryTools'],['calendarOpen','closeCalendar'],['shareOpen','closeShare'],['layersOpen','closeLayers'],['templateOpen','closeTemplates']]){p.data[flag]=true;p[method]();assert.equal(p.data[flag],false,method);}
 const social=host('field/social').p;social.data.settingsOpen=true;social.selectSettingsTab(tap('tab','members'));assert.equal(social.data.groupSettingsTab,'members');social.closeSettings();assert.equal(social.data.settingsOpen,false);
 const forum=host('pages/community').p;forum.data.journalPicker=true;forum.data.busy=true;const generation=forum._composeGeneration;forum.closeJournals();assert.equal(forum.data.journalPicker,false);assert.equal(forum.data.busy,false);assert.ok(forum._composeGeneration>generation);
});

test('a tap on the independent drag grip emits no translation update or dismissal',()=>{
 environment();const {beginSheetDrag,endSheetDrag}=require('../.test-build/services/sheet-gesture.js');const writes=[],p={data:{sheetDragStyle:''},setData:v=>writes.push(v),close(){assert.fail('tap dismissed');}};beginSheetDrag(p,{currentTarget:{dataset:{dismiss:'close'}},touches:[{clientX:30,clientY:50}]});endSheetDrag(p);assert.equal(writes.length,0);
});

test('direct PNG export validates the backing IHDR and native under-sized capture is rejected',async()=>{
 const e=environment(),header=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]).copy(header);header.writeUInt32BE(1440,16);header.writeUInt32BE(1920,20);
 const capture=require('../.test-build/services/canvas-png.js');const path=await capture.backingPng({width:1440,height:1920,toDataURL:()=> 'data:image/png;base64,'+header.toString('base64')});assert.deepEqual(e.files.get(path),header);assert.deepEqual(capture.pngSize(header),{width:1440,height:1920});assert.equal(capture.pngSize(Buffer.from('not an image')),null);
 await assert.rejects(capture.backingPng({width:1,height:1,toDataURL:()=> 'data:image/png;base64,'+header.toString('base64')}),/画布尺寸/);
 wx.getImageInfo=o=>o.success({width:384,height:512});await assert.rejects(capture.verifyCapture(path,1440,1920),/预览生成失败/);wx.getImageInfo=o=>o.success({width:1440,height:1920});await capture.verifyCapture(path,1440,1920);assert.equal(e.saved.get('bird-assistant.capture-diagnostic.v1').height,1920);
});

test('journal bitmap re-renders source elements at native pixel density and releases the backing allocation',async t=>{
 environment();const canvas=require('../.test-build/services/canvas.js'),render=require('../.test-build/services/journal-render.js'),capture=require('../.test-build/services/canvas-png.js');const scales=[],node={width:0,height:0,getContext:()=>({scale:(...v)=>scales.push(v)})};let request;
 t.mock.method(canvas,'getCanvas',async(_page,_id,width,height)=>{request={width,height};Object.assign(node,request);return node;});t.mock.method(render,'renderJournal',async(c,d)=>assert.equal(d.title,'Original'));t.mock.method(canvas,'exportCanvas',async()=>'/result.png');t.mock.method(capture,'verifyCapture',async(path,w,h)=>assert.deepEqual([path,w,h],['/result.png',1440,1920]));
 assert.equal(await require('../.test-build/services/journal-bitmap.js').journalBitmap({},'#canvas',{width:900,height:1200,title:'Original'}),'/result.png');assert.deepEqual(request,{width:1440,height:1920});assert.deepEqual(scales,[[1.6,1.6]]);assert.equal(node.width,1);
});

test('versioned avatar cache deduplicates in flight, survives module reload and clears only its own files',async()=>{
 const e=environment(),module=require.resolve('../.test-build/services/display-media-cache.js');delete require.cache[module];let cache=require(module);cache.setDisplayMediaOwner('me');let finish,loads=0;const source=()=>{loads++;return new Promise(r=>finish=r);};const first=cache.cachedDisplayMedia('group-avatar:g:v1',source),second=cache.cachedDisplayMedia('group-avatar:g:v1',source);assert.equal(first,second);finish(Uint8Array.from([255,216,255,217]).buffer);const path=await first;assert.equal(loads,1);assert.ok(e.files.has(path));
 delete require.cache[module];cache=require(module);cache.setDisplayMediaOwner('me');assert.equal(await cache.cachedDisplayMedia('group-avatar:g:v1',()=>assert.fail('warm avatar downloaded')),path);
 e.files.set('/user/original.jpg',Buffer.from('original'));cache.clearDisplayMediaCache();assert.ok(!e.files.has(path));assert.ok(e.files.has('/user/original.jpg'));
});

test('avatar cache rejects late account writes and bounds simultaneous equal-time entries to 32',async()=>{
 const e=environment(),cache=require('../.test-build/services/display-media-cache.js');cache.setDisplayMediaOwner('a');let finish;const pending=cache.cachedDisplayMedia('group-avatar:g:old',()=>new Promise(r=>finish=r));cache.setDisplayMediaOwner('b');finish(Uint8Array.from([255,216,255,217]).buffer);await assert.rejects(pending,/账号已切换/);assert.equal(cache.displayMediaCacheInfo().files,0);
 for(let i=0;i<35;i++){const path=await cache.cachedDisplayMedia('group-avatar:g:'+i,async()=>Uint8Array.from([255,216,255,217]).buffer);assert.ok(e.files.has(path));}assert.equal(cache.displayMediaCacheInfo().files,32);assert.equal([...e.files.keys()].filter(p=>p.includes('/display-media-cache/')).length,32);cache.setDisplayMediaOwner('');assert.equal(cache.displayMediaCacheInfo().files,0);
});

test('identity UI reads coalesce, refresh after a write invalidation and never cross a session revision',async()=>{
 environment();const {cachedIdentity,invalidateIdentity}=require('../.test-build/services/identity-cache.js');invalidateIdentity();let loads=0,finish;const source=()=>{loads++;return new Promise(r=>finish=r);};const first=cachedIdentity(1,source),second=cachedIdentity(1,source);assert.equal(first,second);finish({id:'a'});await first;assert.equal((await cachedIdentity(1,()=>assert.fail('warm read'))).id,'a');assert.equal(loads,1);invalidateIdentity();assert.equal((await cachedIdentity(1,async()=>({id:'updated'}))).id,'updated');assert.equal((await cachedIdentity(2,async()=>({id:'other'}))).id,'other');
});

test('local check-in is account-scoped and idempotent across month boundaries without awarding XP',()=>{
 environment();const local=require('../.test-build/services/local-checkins.js');local.localCheckIn('me','2026-11-29');local.localCheckIn('me','2026-11-30');const value=local.localCheckIn('me','2026-12-01');assert.equal(value.streak,3);assert.equal(local.localCheckIn('me','2026-12-01').total,3);assert.equal(local.localCheckInSummary('other','2026-12-01').total,0);assert.equal(local.localCheckInSummary('me','2026-12-03').streak,0);assert.equal(local.localCheckInSummary('me','2026-12-03').best,3);assert.ok(!('xp' in value));assert.throws(()=>local.localCheckIn('me','2026-02-30'),/日期无效/);
});

test('null rejection from a user picker or live task shutdown is owned without an unhandled rejection',async()=>{
 environment();const {nativeOperation}=require('../.test-build/services/native-deadline.js');await assert.rejects(nativeOperation(()=>Promise.reject(null),'选择未完成'),/选择未完成/);const {LiveVision}=require('../.test-build/services/vision-live.js'),live=new LiveVision({}, {},()=> 'quick',()=>{},()=>{},()=>{});let closed=0,stopped=0;live.listener={stop:o=>{stopped++;return Promise.reject(null);}};live.socket={close:o=>{closed++;return Promise.reject(null);}};live.stop();live.stop();await tick();assert.equal(closed,1);assert.equal(stopped,1);
});

test('reply draft media survives reload per owner and rejects oversized selections without overwriting',()=>{
 environment();const drafts=require('../.test-build/field/services/reply-drafts.js'),draft={post:'post',body:'',species:'',speciesName:'',parentId:'root',parentName:'Bird',reference:'retry',images:['/user/saved.jpg']};drafts.saveReplyDraft('me',draft);assert.deepEqual(drafts.readReplyDraft('me','post'),draft);assert.equal(drafts.readReplyDraft('other','post'),null);assert.throws(()=>drafts.saveReplyDraft('me',{...draft,images:['1','2','3','4']}),/3张/);assert.deepEqual(drafts.readReplyDraft('me','post').images,draft.images);
});

test('photo-only nested reply retries reuse uploaded media and keep the thread and draft after failure',async t=>{
 environment();const service=require('../.test-build/services/community.js');service.setSession(true);const {p}=host('field/hub');Object.assign(p.data,{screen:'record',id:'post',self:'me',body:'',replyImages:['/user/photo.jpg'],replyTarget:{id:'parent',name:'Bird'},record:{features:{threadedReplies:true,replyMedia:true},replies:[]}});p._replyOwner='me';p._replyRevision=service.sessionRevision();p.load=async()=>{};let uploads=0,fail=true;const sent=[];t.mock.method(service,'uploadPhoto',async path=>{uploads++;return {id:'media',camera:{}};});t.mock.method(service,'api',async(path,method,data)=>{sent.push(data);if(fail)throw Error('offline');return{id:'reply'};});
 await p.action(tap('op','reply'));assert.deepEqual(p.data.replyImages,['/user/photo.jpg']);assert.equal(p.data.replyTarget.id,'parent');assert.equal(p.data.busy,false);fail=false;await p.action(tap('op','reply'));assert.equal(uploads,1);assert.deepEqual(sent[1].media,['media']);assert.equal(sent[1].parentId,'parent');assert.equal(sent[1].reference,sent[0].reference);assert.equal(p.data.replyImages.length,0);assert.equal(p.data.pendingReplies[0].mediaCount,1);
});

test('older hosted services retain a photo reply locally instead of discarding it or silently sending text only',async t=>{
 environment();const service=require('../.test-build/services/community.js');service.setSession(true);const {p}=host('field/hub');Object.assign(p.data,{screen:'record',id:'post',self:'me',body:'Words',replyImages:['saved.jpg'],record:{features:{threadedReplies:true}}});t.mock.method(service,'uploadPhoto',()=>assert.fail('unsupported upload'));await p.action(tap('op','reply'));assert.match(p.data.error,/暂不支持发送回复照片/);assert.equal(p.data.body,'Words');assert.deepEqual(p.data.replyImages,['saved.jpg']);
});


test('a native picker returning only a null rejection releases the real composer, and async callback errors reach fail',async()=>{
 environment();wx.chooseImage=()=>Promise.reject(null);const {p}=host('pages/community');p.data.body='Keep my words';p.attach();await tick();assert.equal(p.data.picking,false);assert.equal(p.data.body,'Keep my words');assert.match(p.data.error,/照片选择失败/);
 const {nativeCallbacks}=require('../.test-build/services/native-deadline.js');let failed=0;nativeCallbacks(options=>{options.success({});},{success:async()=>{throw null;},fail:()=>failed++},'test-async-picker');await tick();assert.equal(failed,1);
});


test('a session change clears in-memory reply photos and uploaded IDs before restoring another account',()=>{
 environment();const service=require('../.test-build/services/community.js');service.setSession(true);const {p}=host('field/hub');p._sessionSeen=service.sessionRevision();p.load=async()=>{};p.data.replyImages=['private-a.jpg'];p._replyUploads=new Map([['private-a.jpg','media-a']]);service.setSession(false);p.onShow();assert.deepEqual(p.data.replyImages,[]);assert.equal(p._replyUploads.size,0);
});


test('an optional avatar-cache write failure preserves the freshly downloaded source and never deletes it',async()=>{
 const e=environment(),cache=require('../.test-build/services/display-media-cache.js');cache.setDisplayMediaOwner('quota');e.files.set('/user/current.jpg',Buffer.from([255,216,255,217]));wx.setStorageSync=()=>{throw Error('quota');};const result=await cache.cachedDisplayMedia('member-cover:me:v1',async()=>'/user/current.jpg');assert.equal(result,'/user/current.jpg');assert.ok(e.files.has(result));assert.ok(!e.deleted.includes(result));
});
