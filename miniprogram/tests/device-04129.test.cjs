const {test}=require('node:test'),assert=require('node:assert/strict');
const {build,fresh,environment,host,tap}=require('./helpers/received-books.cjs');
const model=build('services/journal-model'),writing=build('journal/services/journal-writing');
const quota={errMsg:'copyFile:fail the maximum size of the file storage limit is exceeded'};
const photos=()=>[0,1].map(i=>({id:'p'+i,src:'/user/photo-'+i+'.jpg',label:'照片 '+(i+1),width:i?3000:4000,height:i?4000:3000,selected:true,persisted:true,sample:false}));
const set=()=>{const e=environment();Object.assign(wx,{getStorageInfoSync:()=>({keys:[...e.store.keys()]}),removeStorageSync:k=>e.store.delete(k),getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,safeArea:{bottom:820}})});return e;};
test('retire only unreferenced legacy previews above budget, preserving active files and both source stores',()=>{
 const {files,dirs,store}=set(),o=fresh('services/journal-output-storage'),dir='/user/journal-previews';
 dirs.add(dir);const names=['old','held','source'].map(x=>dir+'/'+x+'.png');
 for(const path of [...names,'/user/canvas-safe.png','/user/original.jpg'])files.set(path,Buffer.alloc(800000));
 store.set('other-draft',{path:names[2]});o.retainJournalOutput(names[1]);o.retireLargeCovers();
 assert.ok(!files.has(names[0]));for(const path of [names[1],names[2],'/user/canvas-safe.png','/user/original.jpg'])assert.ok(files.has(path));o.releaseJournalOutput(names[1]);
});
test('observation checksum failure blocks derivative cleanup',()=>{
 const {files,dirs}=set(),o=fresh('services/journal-output-storage');
 dirs.add('/user/journal-previews');const p='/user/journal-previews/stale.png';files.set(p,Buffer.alloc(11));
 files.set('/user/bird-assistant-originals/records-0.json',Buffer.from(JSON.stringify({version:1,revision:1,values:{},checksum:1415952421,observations:[],observationChecksum:0})));
 assert.equal(o.reclaimJournalOutputs(true).removed,0);assert.ok(files.has(p));
});
for(const full of [false,true])test('shelf keeps temporary covers out of permanent storage, quota='+full,async t=>{
 const {store,writes,f}=set(),p=host('pages/journal'),d=model.makeJournal([],'Old journal'),row={id:d.id,title:d.title,ratio:d.ratio,updatedAt:d.updatedAt,revision:'v1'};
 store.set('bird-assistant.journal.preview.v1.'+d.id,d);p._active=true;p.scheduleDeckThumbnail=()=>{};
 p._documents=[row];p.data.deckSlots=[{...row,index:0}];let native=0,draws=0,copies=0,removed=[];
 f.unlinkSync=path=>removed.push(path);f.copyFile=()=>{copies++;throw quota};
 wx.canvasToTempFilePath=o=>{native++;assert.equal(o.fileType,'jpg');if(full)o.fail(quota);else o.success({tempFilePath:'wxfile://tmp/image.jpg'});};
 const canvas={getContext:()=>({scale(){}}),toDataURL:()=>draws===2?'x'.repeat(98000):'data:image/jpeg;base64,QUJD'};
 t.mock.method(build('services/canvas'),'getCanvas',async()=>canvas);
 t.mock.method(build('services/journal-render'),'renderJournal',async()=>{draws++;return {fontsReady:true};});
 await p.prepareDeckThumbnail();await p.prepareDeckThumbnail();
 assert.equal(native,1);assert.equal(copies,0);assert.equal(writes.length,0);assert.equal(draws,full?3:1);
 assert.equal(p.data.deckThumbnails[d.id],full?'data:image/jpeg;base64,QUJD':'wxfile://tmp/image.jpg');
 p.thumbnailFailed({currentTarget:{dataset:{id:d.id,path:'expired'}}});assert.ok(p._sessionCovers[d.id]);
 if(full){p.thumbnailFailed({currentTarget:{dataset:{id:d.id,path:p.data.deckThumbnails[d.id]}}});assert.equal(p._sessionCovers[d.id],undefined);assert.equal(p.data.deckReady[d.id],'');}
 else {p.trimCovers([]);assert.equal(p.data.deckThumbnails[d.id],undefined);}assert.deepEqual(removed,full?[]:['wxfile://tmp/image.jpg']);
});
test('browsing all nine combinations has no full paper copies, final quota falls back without discarding photos',async t=>{
 set();const p=host('journal/editor');let calls=0,opened;p._catalog=photos();p._active=true;
 t.mock.method(build('journal/services/journal-presets'),'prepareJournalPreset',async()=>{calls++;throw quota;});
 p.setData({flowHeight:760,journalWindowWidth:390,view:'setup',assets:p._catalog});
 for(const style of ['minimal','magazine','nature'])for(const ratio of ['3:4','1:1','4:3']){p.setData({ratio,style});p.projectSetup();assert.ok(p.data.setupPreview);}
 assert.equal(calls,0);p.openDocument=d=>opened=d;await p.generate();assert.equal(calls,1);
 assert.match(opened.backgroundImage.src,/^\/journal\/assets\/papers\//);assert.ok(opened.backgroundImage.persisted);assert.match(p.data.error,/空间/);
 assert.deepEqual(opened.elements.filter(p=>p.type==='photo').map(p=>p.src),photos().map(p=>p.src));
});
test('brush and browse projections share physical paper size and preserve native stroke coordinates',()=>{
 set();const p=host('journal/editor'),d=model.makeJournal(photos(),'Old journal');d.strokes=[{id:'s',color:'#285b49',width:3,points:[[15,25],[380,510]]}];
 p.setData({view:'editor',doc:d,editorHeight:690,editorSafeBottom:20,scale:.39,stageWidth:351,overview:true,inspectorTab:'page'});
 p.refresh();const before=JSON.stringify(d.strokes),height=p.data.shownHeight;
 for(const tab of ['ink','page','ink','decor','ink','element']){
   p.inspector(tap('id',tab));assert.ok(Math.abs(p.data.drawScale*p.data.paperScale*d.height-height)<.05);
   if(tab==='ink'){assert.equal(p.data.paperScale,1);assert.ok(p.data.docHeight<=p.data.stageHeight+.01);}
   assert.equal(JSON.stringify(p.data.doc.strokes),before);
 }
});
test('the creation footer accepts the preview including user direction on a policy-3 response',async t=>{
 set();const p=host('journal/editor');p._active=true;p._catalog=photos();
 p.setData({view:'setup',style:'minimal',ratio:'4:3',assets:p._catalog,flowHeight:710,journalWindowWidth:390,editorHeight:660,scale:.36,stageWidth:324});
 p.projectSetup();p.scheduleSave=()=>{};p.persistDraft=async()=>true;
 await p.generateFromPhotos();
 p.setData({prompt:'第二张作主图，左右排列，不旋转。'});
 const ai=build('services/journal-ai');t.after(()=>ai.installJournalAiTransport(null));
 ai.installJournalAiTransport({generate:input=>({cancel(){},result:Promise.resolve({version:1,requestId:input.requestId,title:'枝头',body:'鸟停在枝上。',design:{style:'nature',variant:1},captions:input.images.map(i=>({id:i.id,text:'枝条'}))})})});
 await p.prepareAi();assert.ok(p.data.aiPagePreview,p.data.error);
 const expect=writing.applyJournalWriting(p.data.doc,p._aiContext,p.data.aiSuggestion,true).document;
 p.applyAi({currentTarget:{dataset:{}}});assert.equal(p.data.ai,false);const prints=p.data.doc.elements.filter(e=>e.type==='photo');
 assert.deepEqual(prints,expect.elements.filter(e=>e.type==='photo'));assert.ok(prints[1].x<prints[0].x);assert.ok(prints.every(e=>e.rotation===0));
});
test('calendar requests its optional catalog only on an explicit capability',async t=>{
 set();t.mock.method(build('services/appearance'),'appearanceState',()=>({calendar:'auto'}));
 for(const version of [undefined,0,1]){
   const lib=fresh('services/calendar-library'),calls=[];wx.request=o=>{calls.push(o.url);o.success({statusCode:200,data:{calendarBackgrounds:version}});};
   await lib.refreshCalendarLibrary();await lib.refreshCalendarLibrary();
   assert.equal(calls.length,version===1?2:1);assert.ok(calls[0].endsWith('/community/capabilities'));
 }
});
test('rapid double tap opens inbox once and a failed request can be retried immediately',t=>{
 set();const previous=global.getCurrentPages;t.after(()=>{global.getCurrentPages=previous;});const top={route:'pages/community/index'};global.getCurrentPages=()=>[top];
 let list=[];wx.navigateTo=o=>list.push(o);
 const {navigate}=fresh('services/navigation'),open=()=>navigate({url:'/field/social/index?screen=inbox&id='});
 open();open();assert.equal(list.length,1);list[0].fail({errMsg:'failed'});open();assert.equal(list.length,2);
});
test('preserve generic fault history, throttle only repeated quota or missing webview reports',()=>{
 set();const diag=build('services/diagnostics');for(let i=0;i<3;i++)diag.faultSummary('save',quota);diag.faultSummary('route','routeDone with a webviewId 12 is not found');
 assert.deepEqual(JSON.parse(diag.diagnosticText()).faults.map(f=>f.kind),['页面切换','文件空间不足']);
});
test('DevTools storage report separates key-value limits, deduplicates paths and never prints private names',async()=>{
 const script=require('node:fs').readFileSync(require('node:path').join(__dirname,'../scripts/storage-devtools.js'),'utf8');
 const fs={
  stat:({path,recursive,success})=>success({stats:[{path:'/journal-previews/private.png',stats:{isFile:()=>true,size:12}},{path:'/private',stats:{isFile:()=>false,size:200}}]}),
  getSavedFileList:({success})=>success({fileList:[{filePath:'/user/journal-previews/private.png',size:12},{filePath:'/user/bird-assistant-originals/secret.jpg',size:42}]})
 };
 const run=()=>require('node:vm').runInNewContext(script,{wx:{getStorageInfoSync:()=>({keys:['secret'],limitSize:10240,currentSize:100}),env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>fs},console:{log:(...args)=>assert.doesNotMatch(args.join(''),/secret|private|user|\.jpg|\.png/)},setTimeout,clearTimeout});
 const r=await run();assert.equal(r.bytes,54);assert.equal(r.files,2);assert.equal(r.groups.originals.bytes,42);assert.equal(r.groups.legacyCovers.files,1);assert.equal(r.keyValueKiB.limit,10240);
 fs.stat=({fail})=>fail({errMsg:'secret'});assert.equal((await run()).inventory,'unavailable');
});
test('forum attachment order uses horizontal chevrons and prevents moves outside the row',()=>{
 const wxml=require('node:fs').readFileSync(require('node:path').join(__dirname,'../miniprogram/pages/community/index.wxml'),'utf8');
 const row=wxml.split('<view class="compose-order">')[1].split('</view>')[0];
 assert.match(row,/data-delta="-1"[^>]*disabled="[^"]*index === 0[^>]*><art-icon kind="chevron" rotate="90"/);
 assert.match(row,/data-delta="1"[^>]*disabled="[^"]*index === attachments.length-1[^>]*><art-icon kind="chevron" rotate="-90"/);
});
