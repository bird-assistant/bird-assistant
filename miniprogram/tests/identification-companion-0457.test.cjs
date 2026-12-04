const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const {bindAppDialogs,showAppModal,showAppActionSheet}=require('../.test-build/services/app-dialogs.js');
let host;
afterEach(()=>{host?.hide();host=null;});
test('custom dialogs serialize choices, preserve editable text and settle once even if a callback throws',async(t)=>{
 const shown=[];host=bindAppDialogs(value=>shown.push(value));host.show();let selected=0,callbackText;
 const modal=showAppModal({title:'重命名',content:'旧名',editable:true,success:r=>{callbackText=r.content;}});
 const sheet=showAppActionSheet({itemList:['第一帧','第二帧'],success:r=>{selected=r.tapIndex;}});
 const first=shown.at(-1);assert.equal(first.kind,'modal');assert.equal(first.value,'旧名');host.respond(first.id,'湖边札记');assert.equal((await modal).confirm,true);assert.equal(callbackText,'湖边札记');
 const next=shown.at(-1);assert.equal(next.kind,'sheet');host.respond(first.id,0);assert.equal(shown.at(-1).id,next.id);host.respond(next.id,1);assert.equal((await sheet).tapIndex,1);assert.equal(selected,1);assert.equal(shown.at(-1),null);let faults=0;t.mock.method(require('../.test-build/services/diagnostics.js'),'faultSummary',()=>faults++);const broken=showAppModal({success(){throw Error('injected callback fault');}}),following=showAppActionSheet({itemList:['继续']});host.respond(shown.at(-1).id,'');assert.equal((await broken).confirm,true);assert.equal(faults,1);assert.equal(shown.at(-1).kind,'sheet');host.respond(shown.at(-1).id,0);assert.equal((await following).tapIndex,0);
});
test('leaving a page cancels queued dialogs without running old-page success actions',async()=>{
 host=bindAppDialogs(()=>{});host.show();let success=0,fail=0;
 const first=showAppModal({success:()=>success++,fail:()=>fail++}),next=showAppActionSheet({itemList:['删除'],success:()=>success++,fail:()=>fail++});host.hide();
 assert.equal((await first).confirm,false);assert.equal((await next).tapIndex,-1);assert.equal(success,0);assert.equal(fail,2);
});
test('a sheet cancel cannot be mistaken for selecting its first item',async()=>{
 let shown;host=bindAppDialogs(value=>shown=value);host.show();let success=0;
 const job=showAppActionSheet({itemList:['删除'],success:()=>success++});host.respond(shown.id,null);assert.equal((await job).tapIndex,-1);assert.equal(success,0);
});
const {reviewTargets,targetNames}=require('../.test-build/services/review-targets.js');
test('strict native canvas hosts fall back to the documented one-argument context without disabling capture',()=>{
 const {readbackContext}=require('../.test-build/services/canvas-readback.js'),context={};let calls=0;const canvas={getContext(kind){assert.equal(this,canvas);assert.equal(kind,'2d');calls++;if(arguments.length>1)throw Error('strict native arguments');return context;}};assert.equal(readbackContext(canvas),context);assert.equal(calls,2);
 const browser={getContext(kind,options){assert.equal(this,browser);assert.equal(options.willReadFrequently,true);return context;}};assert.equal(readbackContext(browser),context);
});
const box={x1:.1,y1:.2,x2:.3,y2:.4};
const result={analysisId:'frame-a',kind:'photo',subjects:[{rank:1,box,state:'candidate',candidates:[{rank:1,name:'黑天鹅'}]},{rank:2,box,state:'candidate',candidates:[{rank:1,name:'鸳鸯'}]}]};
test('multi-bird review binds confirmations to both analysis and target, including two birds of the same species',()=>{
 const confirmations=[{rank:1,analysis:'frame-a',name:'黑天鹅'},{rank:2,analysis:'old-frame',name:'鸳鸯'}];const view=reviewTargets(result,confirmations,2);
 assert.equal(view.activeSubject.rank,2);assert.equal(view.activeSubject.confirmedName,'');assert.equal(view.reviewSubjects[0].confirmedName,'黑天鹅');assert.equal(view.confirmedTargetCount,1);
 assert.equal(targetNames([...confirmations,{rank:2,analysis:'frame-a',name:'黑天鹅'}],'frame-a'),'黑天鹅');
 assert.equal(reviewTargets({...result,analysisId:'frame-b'},confirmations,2).confirmedTargetCount,0);
});
test('a photo with two confirmed species counts as one observation and two bird species',()=>{
 const {observationStats}=require('../.test-build/services/repository.js');const record={id:'photo',imagePath:'wxfile://pond.jpg',birdName:'黑天鹅、鸳鸯',analysis:result,targetConfirmations:[{rank:1,analysis:'frame-a',name:'黑天鹅'},{rank:2,analysis:'frame-a',name:'鸳鸯'},{rank:3,analysis:'old',name:'树麻雀'}]};assert.deepEqual(observationStats([record],[]),{observationCount:1,speciesCount:2,favoriteCount:0});
});
test('bounded review previews retain the correct letterboxed coordinate plane in portrait, landscape and split panes',()=>{
 const {reviewPhotoFit}=require('../.test-build/services/media-review.js');
 for(const [w,h,iw,ih] of [[282,520,900,1600],[354,650,1600,900],[460,720,900,1600]]){const p=reviewPhotoFit(w,h,iw,ih);assert.ok(p.previewHeight<=300);assert.ok(p.reviewPhotoWidth<=w);assert.ok(p.reviewPhotoHeight<=p.previewHeight);assert.ok(Math.abs(p.reviewPhotoWidth/p.reviewPhotoHeight-iw/ih)<1e-8);assert.equal(p.reviewPhotoLeft*2+p.reviewPhotoWidth,w);}
});
test('small tracking-box labels remain readable outside the box and inside the cropped viewport',()=>{
 const {trackLabel}=require('../.test-build/services/vision-live.js');const style=trackLabel({x1:.75,y1:.4,x2:.78,y2:.43},1000,1000,390,650);
 assert.match(style,/max-width:190px/);const left=Number(/left:([\d.]+)/.exec(style)[1]);assert.ok(left>=12&&left+190<=378);
 assert.equal(trackLabel({x1:0,y1:0,x2:.1,y2:.1},1600,900,320,650),'display:none');
});
test('floating notes clamp to usable bounds and dock only on an edge or a deliberate horizontal swipe',()=>{
 const {placeNote,dockNote}=require('../.test-build/services/floating-note.js');const v={width:390,height:844,top:88,bottom:100};
 const p=placeNote(v,true,-100,1000);assert.equal(p.x,12);assert.ok(p.y+p.height<=744);
 assert.equal(dockNote(v,{x:40,y:150},{x:50,y:300},300),'');assert.equal(dockNote(v,{x:40,y:150},{x:-40,y:155},300),'left');
 assert.equal(dockNote(v,{x:40,y:150},{x:110,y:155},300),'right');
});
test('a floating-note quota failure keeps the text and permits retry into the existing history',()=>{
 const storage=new Map();let broken=true;global.wx={getStorageSync:k=>storage.get(k),setStorageSync(k,v){if(broken)throw Error('quota');storage.set(k,structuredClone(v));}};
 const notes=require('../.test-build/services/floating-note.js');notes.expandFloatingNote(true);notes.editFloatingNote('湖边有两只黑天鹅');assert.equal(notes.flushFloatingNote(),false);assert.equal(notes.floatingNoteState().body,'湖边有两只黑天鹅');assert.ok(notes.floatingNoteState().error);
 broken=false;assert.equal(notes.flushFloatingNote(),true);assert.equal(require('../.test-build/services/field-notes.js').readFieldNotes()[0].body,'湖边有两只黑天鹅');notes.finishFloatingNote();assert.equal(notes.floatingNoteState().body,'');
});
test('a note edited in history cannot be overwritten by a stale floating editor; save-copy preserves both',()=>{
 const storage=new Map();global.wx={getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,structuredClone(v))};
 const floating=require('../.test-build/services/floating-note.js'),notes=require('../.test-build/services/field-notes.js');floating.expandFloatingNote(true);floating.editFloatingNote('浮窗的第一版');assert.equal(floating.flushFloatingNote(),true);const first=notes.readFieldNotes()[0];notes.saveFieldNote(first.id,{...first,body:'历史页面的新内容'},first.revision);
 floating.editFloatingNote('浮窗仍在继续写');assert.equal(floating.flushFloatingNote(),false);assert.match(floating.floatingNoteState().error,/别处更改/);assert.equal(notes.readFieldNotes()[0].body,'历史页面的新内容');floating.copyFloatingNote();assert.deepEqual(notes.readFieldNotes().map(n=>n.body).sort(),['历史页面的新内容','浮窗仍在继续写'].sort());floating.finishFloatingNote();
});
test('opening the keyboard shrinks and lifts a floating note above it without losing the drag handle',()=>{
 const {placeNote}=require('../.test-build/services/floating-note.js');const p=placeNote({width:390,height:844,top:88,bottom:100,keyboard:360},true,200,500);assert.ok(p.y>=100);assert.ok(p.y+p.height<=844-360);assert.ok(p.height>=156);
});
test('the docked companion opens on touch release, distinguishes dragging and accepts a fresh tap after docking',t=>{
 const storage=new Map();
 global.wx={getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24}),
   getStorageSync:key=>storage.get(key),setStorageSync:(key,value)=>storage.set(key,structuredClone(value))};
 let definition;
 global.Component=value=>{definition=value;};
 const component=require.resolve('../.test-build/components/field-overlay/index.js');
 delete require.cache[component];require(component);
 const overlay={...definition.methods,data:structuredClone(definition.data),setData(value){Object.assign(this.data,value);}};
 definition.lifetimes.attached.call(overlay);
 t.after(()=>definition.lifetimes.detached.call(overlay));
 const touch=(clientX,clientY)=>({touches:[{clientX,clientY}],changedTouches:[{clientX,clientY}]});
 overlay.dragStart(touch(370,390));overlay.dragMove(touch(374,393));overlay.dragEnd(touch(374,393));
 assert.equal(overlay.data.note.expanded,true);
 overlay.inputNote({detail:{value:'湖边的鸟'}});overlay.collapse();
 overlay.dragStart(touch(370,390));overlay.dragMove(touch(25,401));overlay.dragEnd(touch(25,401));
 overlay.expand();
 assert.equal(overlay.data.note.expanded,false);assert.equal(overlay.data.note.side,'left');
 overlay.dragStart(touch(25,401));overlay.dragEnd(touch(25,401));
 assert.equal(overlay.data.note.expanded,true);assert.equal(overlay.data.note.body,'湖边的鸟');
 overlay.saveNote();assert.equal(overlay.data.note.expanded,false);
 overlay.dragStart(touch(25,401));overlay.dragCancel();overlay.expand();
 assert.equal(overlay.data.note.expanded,false);
});
function page(){let definition;global.Page=v=>definition=v;const file=require.resolve('../.test-build/pages/identify/index.js');delete require.cache[file];require(file);const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const [k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);return p;}
test('two birds keep independent selections and the community draft refers only to the active target',()=>{
 global.wx={getStorageSync:()=>'',getDeviceInfo:()=>({model:'test'})};const p=page(),asset=p.addEvidence('pond.jpg','photo','album');const analysis={...result,candidates:[],subjects:result.subjects.map((s,i)=>({...s,candidates:[{...s.candidates[0],speciesId:['black-swan','mandarin-duck'][i]}]}))};asset.analysis=analysis;p.setData({analysis});
 p.selectCandidate(1,1);p.selectCandidate(2,1);assert.equal(p.data.birdName,'黑天鹅、鸳鸯');assert.equal(p.data.confirmedTargetCount,2);assert.equal(p.data.activeSubject.confirmedName,'鸳鸯');assert.equal(p.draftObservation().species,'mandarin-duck');assert.equal(p.draftObservation().target,2);
 p.clearCandidate();assert.equal(p.data.birdName,'黑天鹅');assert.equal(p.data.confirmedTargetCount,1);assert.equal(p.data.activeSubject.confirmedName,'');assert.equal(p.draftObservation().species,null);
 p.chooseReviewTarget({currentTarget:{dataset:{rank:1}}});assert.equal(p.draftObservation().species,'black-swan');p.changeName({detail:{value:'自己填写的鸟名'}});assert.equal(p.draftObservation().species,null);assert.equal(p.data.confirmedTargetCount,0);
});
test('the custom fragment chooser retains every chosen frame before releasing the memory buffer',t=>{
 global.wx={getStorageSync:()=>'',arrayBufferToBase64:b=>Buffer.from(b).toString('base64'),getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844}),pageScrollTo(){}};
 const cache=require('../.test-build/services/frame-cache.js');let copies=0;t.mock.method(cache,'storeFrame',()=>`wxfile://frame-${++copies}.jpg`);let shown;host=bindAppDialogs(d=>shown=d);host.show();const p=page();p._bufferFrames=[{id:'one',at:Date.now(),image:new ArrayBuffer(5),width:640,height:426},{id:'two',at:Date.now()+1000,image:new ArrayBuffer(5),width:640,height:426}];p._bufferResults=new Map();p.reviewBuffer();assert.equal(shown.title,'复核片段');assert.equal(shown.options.length,3);assert.equal(shown.thumbnails.length,3);host.respond(shown.id,null);assert.equal(p._bufferFrames.length,2);assert.equal(copies,0);
 p.reviewBuffer();host.respond(shown.id,0);assert.equal(p.data.assets.length,2);assert.equal(p.data.currentId,p.data.assets[0].id);assert.equal(p._bufferFrames.length,0);assert.equal(p.data.view,'review');assert.equal(copies,2);
});
