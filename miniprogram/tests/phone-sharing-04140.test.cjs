const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const {environment,build,host,journal,service,tap}=require('./helpers/received-books.cjs');

test('editor stick follows the drag, returns to centre and only toggles on tap',()=>{
 environment();
 const page=host('journal/editor'),point=(clientX,clientY)=>({touches:[{clientX,clientY}]});
 Object.assign(page.data,{overview:false,selectedId:'one',inspectorTab:'text',canvasWidth:600,stageWidth:300,shownHeight:800,stageHeight:400,focusX:0,focusY:0});
 page.panStart(point(0,0));page.panMove(point(46,46));
 assert.equal(page.data.focusX,150);assert.equal(page.data.focusY,200);
 assert.ok(Math.abs(Math.hypot(page.data.padX,page.data.padY)-10)<.02);
 page.panEnd();assert.deepEqual([page.data.padX,page.data.padY,page.data.padHeld,page.data.panMode],[0,0,false,false]);
 page.panStart(point(0,0));page.panEnd();assert.equal(page.data.panMode,true);
 page.background();assert.equal(page.data.selectedId,'one');
 page.panStart(point(0,0));page.panCancel();page.panEnd();assert.equal(page.data.panMode,true);
 page.panStart(point(0,0));page.panEnd();assert.equal(page.data.panMode,false);
});

test('only a public post can supply a forwarding deep link, never local notes or book grants',()=>{
 environment();const p=host('field/social');Object.assign(p.data,{screen:'forward',forwardShare:{kind:'publication',id:'a+b',title:'鸟讯'}});
 assert.equal(p.onShareAppMessage().path,'/field/hub/index?screen=record&id=a%2Bb');
 for(const values of [{forwardText:'我的笔记'},{forwardText:'',forwardBook:{id:'book_secret'}},{forwardBook:null,screen:'chat'}]){
   Object.assign(p.data,values);assert.equal(p.onShareAppMessage().path,'/pages/home/index');
 }
});

test('network permission is reversible during setup but immutable during publication',()=>{
 environment();const p=host('journal/network');
 p.exportPermission(tap('value','yes'));assert.equal(p.data.allowExport,true);
 p.exportPermission(tap('value','no'));assert.equal(p.data.allowExport,false);
 p.data.busy=true;p.exportPermission(tap('value','yes'));assert.equal(p.data.allowExport,false);
 p.data.busy=false;p.data.ready={id:'a'};p.exportPermission(tap('value','yes'));assert.equal(p.data.allowExport,false);
});

test('cancelling a send preserves the same generated file until reset',async()=>{
 environment();const p=host('journal/received'),seen=[];
 Object.assign(p.data,{view:'send',hasReady:true});p._readyPath='/user/book';
 p.shareFile=async path=>{seen.push(path);if(seen.length===1)throw {errMsg:'shareFileMessage:fail cancel'};};
 await p.resend();assert.equal(p.data.error,'');assert.match(p.data.notice,/取消/);assert.equal(p.data.hasReady,true);
 await p.resend();assert.deepEqual(seen,['/user/book','/user/book']);assert.match(p.data.notice,/微信处理/);
 p.resetExport();await p.resend();assert.equal(seen.length,2);assert.equal(p.data.hasReady,false);
});

test('marker crest families keep an explicit fallback',()=>{
 const {birdFrame}=build('travel/services/map-icons');
 assert.deepEqual(['树麻雀','白鹭','黑天鹅','普通翠鸟','未知'].map(birdFrame),['tit','egret','swan','kingfisher','watch']);
});

test('retry oversized video from the original, then export, reimport and compare the clip bytes',async()=>{
 const e=environment(),s=build('journal/services/media-import'),book=service(),d=journal();
 const sample=process.env.BIRD_VIDEO_FIXTURE?fs.readFileSync(process.env.BIRD_VIDEO_FIXTURE):Buffer.from('....ftypisom'+'.'.repeat(109));
 const original='/user/large.mp4',stat=e.f.statSync,attempts=[];
 e.files.set(original,Buffer.from('original'));e.files.set('/user/output.mp4',sample);
 e.f.statSync=p=>p===original||p==='/user/first.mp4'?{size:32*1024*1024,isFile:()=>true}:stat(p);
 e.f.copyFile=o=>{e.files.set(o.destPath,Buffer.from(e.files.get(o.srcPath)));o.success({});};
 wx.chooseMedia=o=>o.success({tempFiles:[{tempFilePath:original}]});
 wx.getVideoInfo=o=>o.success({duration:1.417,width:o.src===original?3840:128,height:o.src===original?2160:96});
 wx.compressVideo=o=>{attempts.push(o);o.success({tempFilePath:attempts.length===1?'/user/first.mp4':'/user/output.mp4'});};
 const clip=await s.pickJournalMedia('video',()=>true);
 assert.deepEqual(attempts.map(o=>o.src),[original,original]);assert.ok(attempts[1].bitrate<attempts[0].bitrate);
 assert.equal(e.files.get(original).toString(),'original');assert.deepEqual(e.files.get(clip.src),sample);
 d.elements.push(clip);const saved=build('services/journal-book').syncJournalPages(d);
 const out=await book.exportReadOnlyJournal(saved,'鸟友'),imported=await book.importReadOnlyJournal(out.path),open=await book.openReadOnlyJournal(imported.id);
 const item=build('services/journal-book').journalPages(open.document).flatMap(p=>p.elements).find(x=>x.type==='video');
 assert.deepEqual(e.files.get(item.src),sample);
 if(process.env.BIRD_VIDEO_OUTPUT)fs.writeFileSync(process.env.BIRD_VIDEO_OUTPUT,e.files.get(item.src));
});

test('a book can alternate delivery forms without stacking a second copy or opening the wrong title',t=>{
 environment();const calls=[];
 const save=global.getCurrentPages;t.after(()=>{global.getCurrentPages=save;});
 global.getCurrentPages=()=>[{route:'journal/network/index',options:{share:'same'}},{route:'journal/received/index'}];
 wx.navigateBack=o=>calls.push(o.delta);wx.navigateTo=o=>calls.push(o.url);
 const {switchBookDelivery}=build('journal/services/book-delivery');
 switchBookDelivery('network','same');switchBookDelivery('network','different');
 assert.deepEqual(calls,[1,'/journal/network/index?share=different']);
});

test('a queued drag never paints the generic release pose or completes a share before lift',()=>{
 environment();const h=host('pages/journal');
 Object.assign(h,{_paperViewport:882,_paperOrigin:500,_paperShareY:-320,_paperCloudBottom:216,_paperCardHeight:340,_paperCardWidth:250,_paperTouch:{id:'a',active:true,x:50,y:440}});
 Object.assign(h.data,{paperArmedId:'a',paperCloudTop:76});
 const move=dy=>h.deckTouchMove({touches:[{clientX:50,clientY:440-dy}]});
 const actions=[];h.departPaper=(id,action)=>actions.push([id,action]);
 move(14);
 const offset=Number(/translateY\(([^p]+)px/.exec(h.data.paperDragStyle)[1]);
 assert.ok(offset<0&&Math.abs(offset)<=16);
 move(75);assert.equal(actions.length,0);
 h.deckTouchEnd({changedTouches:[{clientX:50,clientY:350}]});
 assert.deepEqual(actions,[['a','share']]);assert.match(h.data.paperDragStyle,/perspective/);
});

test('density ring is centred on the selected disclosed record in a shared cell',()=>{
 const {occurrenceDensity,densityLocators}=build('travel/services/occurrence-density');
 const rows=[1,2].map(i=>({id:'r'+i,latitude:40.001+.001*i,longitude:116.101,records:i,birds:[],name:'水边'}));
 for(const id of ['','r1','r2']){
   const layer=occurrenceDensity(rows,'light','light',id),data=densityLocators(rows,layer.cells,id,'light');
   assert.equal(layer.polygons.length,1);assert.equal(data.markers.length,1);
   for(const axis of ['latitude','longitude']){
     const pts=layer.polygons[0].points;
     const avg=pts.reduce((s,p)=>s+p[axis],0)/pts.length;
     assert.ok(Math.abs(avg-data.markers[0][axis])<1e-8);
   }
 }
});

test('a new note after an empty list cannot consume the last recovery slot',()=>{
 const e=environment(),notes=build('services/field-notes'),archive=build('field/services/notes-backup'),vault=build('services/protected-local-data');
 const write=body=>{const n=notes.blankFieldNote();notes.saveFieldNote(n.id,{...n,body},0);return n.id;};
 const old=write('此前的记录');vault.commitProtectedData({notes:{version:1,items:[]}});
 e.store.clear();const recent=write('新写的一篇');vault.commitProtectedData({places:{version:1,items:[]}});
 e.store.clear();assert.deepEqual(notes.readFieldNotes().map(n=>n.id),[recent]);
 const found=archive.recoverableNotes();assert.deepEqual(found.map(n=>n.id),[old]);
 archive.restoreMissingNotes(found);
 assert.deepEqual(new Set(notes.readFieldNotes().map(n=>n.id)),new Set([old,recent]));
 assert.deepEqual(archive.recoverableNotes(),[]);
});
