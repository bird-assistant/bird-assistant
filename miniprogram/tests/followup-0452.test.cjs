require('./helpers/app-dialog-host.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const model=require('../.test-build/services/journal-model.js');
const book=require('../.test-build/services/journal-book.js');
const ink=require('../.test-build/services/journal-ink.js');
const recovery=require('../.test-build/services/journal-recovery.js');
const vault=require('../.test-build/services/protected-local-data.js');
const tap=id=>({currentTarget:{dataset:{id}}});
const tick=()=>new Promise(setImmediate);
function environment(extra={}){const store=new Map();global.wx={canIUse:()=>false,getStorageSync:k=>structuredClone(store.get(k)??''),setStorageSync:(k,v)=>store.set(k,structuredClone(v)),removeStorageSync:k=>store.delete(k),getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62,left:290}),pageScrollTo(){},nextTick:fn=>fn(),showToast(){},...extra};return store;}
function loadPage(path,extra={}){environment(extra);let def;global.Page=d=>def=d;const file=require.resolve('../.test-build/'+path+'/index.js');delete require.cache[file];require(file);const p={data:structuredClone(def.data),setData(values,done){Object.assign(this.data,values);done?.();}};for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);p.onLoad?.({});return p;}
function editor(extra={}){const p=loadPage('journal/editor',extra);p.openDocument(model.makeJournal([],'Recovery and ink'),true);return p;}
function component(path,props={}){let def;global.Component=d=>def=d;const file=require.resolve('../.test-build/'+path+'/index.js');delete require.cache[file];require(file);const defaults=Object.fromEntries(Object.entries(def.properties||{}).map(([k,v])=>[k,v.value??(v===Number?0:v===String?'':v===Boolean?false:undefined)]));const p={data:{...defaults,...structuredClone(def.data||{}),...props},events:[],setData(v){Object.assign(this.data,v);},triggerEvent(name,value){this.events.push({name,value});}};for(const[k,v]of Object.entries(def.methods))p[k]=v.bind(p);return {p,def};}
const stroke=(id='s1',tool='pen')=>({id,tool,color:'#285b49',width:4,points:[[20,20],[100,100],[150,90]]});

test('an interrupted protected-file replacement retains both complete snapshots and preserves the original error cause',()=>{
 const files=new Map();let fail=false;
 environment({env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>({accessSync(path){if(!files.has(path))throw Error('ENOENT');},statSync:path=>({size:Buffer.byteLength(files.get(path))}),readFileSync:path=>files.get(path),mkdirSync(){},writeFileSync(path,data){if(fail){files.set(path,'partial');throw Error('file storage limit exceeded');}files.set(path,data);},renameSync(from,to){files.set(to,files.get(from));files.delete(from);},unlinkSync:path=>files.delete(path)})});
 vault.commitProtectedData({journals:[]});vault.commitProtectedData({journals:[{id:'previous'}]});const before=new Map(files);fail=true;
 assert.throws(()=>vault.commitProtectedData({journals:[{id:'new'}]}),error=>error instanceof vault.ProtectedWriteError&&/limit/.test(error.cause.message));assert.deepEqual(files,before);assert.deepEqual(vault.readProtectedData('journals',()=>true),[{id:'previous'}]);
});
test('verified independent recovery survives a new read, carries Undo/Redo and can be promoted then removed',()=>{
 const store=environment(),d=model.makeJournal([],'Newest words'),before=model.snapshot(d,'');d.elements[1].text='unsaved latest';const history={version:1,past:[before],future:[],selected:''};
 const saved=recovery.saveJournalRecovery(d,history);assert.equal(typeof store.get('bird-assistant.journal.recovery.v1.'+d.id),'string');assert.equal(recovery.pendingJournalRecovery(d.id),true);const read=model.readJournals();assert.equal(read[0].elements[1].text,'unsaved latest');assert.equal(read[0].editHistory.past.length,1);
 require('../.test-build/services/journal-storage.js').saveJournalState(saved,history);assert.equal(recovery.pendingJournalRecovery(d.id),false);assert.equal(model.readJournals()[0].elements[1].text,'unsaved latest');
});
test('recovery rejects silent writes and corrupt original collections remain protected',()=>{
 environment({setStorageSync(){}});const d=model.makeJournal([],'Keep');assert.throws(()=>recovery.saveJournalRecovery(d,{version:1,past:[],future:[],selected:''}),/核验/);
 const store=environment();store.set(model.JOURNAL_KEY,'malformed original collection');assert.throws(()=>model.readJournals(),/读取/);assert.equal(store.get(model.JOURNAL_KEY),'malformed original collection');
});
test('reading from the editor receives the latest snapshot even while every durable write fails',async()=>{
 let destination='';const p=editor({setStorageSync(){throw Error('quota');},navigateTo:o=>destination=o.url});p.addText();p.data.doc.elements.at(-1).text='Current unsaved words';const current=model.journalContent(p.data.doc);await p.readJournal();assert.match(destination,/\/journal\/reader\/index/);const draft=require('../.test-build/journal/services/journal-reader-draft.js').takeReaderDraft(p.data.doc.id);assert.equal(draft.elements.at(-1).text,'Current unsaved words');assert.deepEqual(draft,current);await tick();assert.equal(p.data.dirty,true);p.onUnload();
});
test('ink is page-owned, one gesture is one Undo, erasing and Redo restore the exact vectors',()=>{
 const p=editor();p.inspector(tap('ink'));assert.equal(p.data.selectedId,'');assert.equal(p.data.overview,true);const owner=p.data.doc.id+'/'+book.journalPageId(p.data.doc),before=p._past.length;
 p.inkChange({detail:{owner,stroke:stroke(),remove:[]}});assert.equal(p._past.length,before+1);assert.deepEqual(p.data.doc.strokes,[stroke()]);p.undo();assert.equal(p.data.doc.strokes,undefined);p.redo();assert.deepEqual(p.data.doc.strokes,[stroke()]);
 p.inkChange({detail:{owner,stroke:null,remove:['s1']}});assert.deepEqual(p.data.doc.strokes,[]);p.undo();assert.equal(p.data.doc.strokes[0].id,'s1');p.applyPageChange('add');assert.equal(p.data.doc.strokes,undefined);p.inkChange({detail:{owner,stroke:stroke('late'),remove:[]}});assert.equal(p.data.doc.strokes,undefined);p.onUnload();
});
test('page duplication copies independent strokes, ratio changes rescale them and every export view retains them',()=>{
 let d=model.makeJournal([],'Ink');d.strokes=[stroke()];const first=book.journalPageId(d),copy=book.addJournalPage(d,true);assert.notEqual(copy.strokes[0].id,'s1');copy.strokes[0].points[0][0]=400;assert.equal(book.journalPageDocument(copy,first).strokes[0].points[0][0],20);
 model.changeJournalRatio(d,'1:1');const resized=d;assert.ok(resized.strokes[0].points[1][1]<100);assert.equal(ink.validJournalInk(resized.strokes,resized.width,resized.height),true);
 const preview=require('../.test-build/services/journal-thumbnail.js').journalThumbnail(d,200);assert.deepEqual(preview.strokes,d.strokes);assert.equal(preview.inkWidth,d.width);assert.equal(model.validJournal(d),true);
});
test('malformed strokes are rejected; eraser segments and bounded point collection handle long gestures',()=>{
 const s=stroke();assert.equal(ink.inkHit(s,[60,60],2),true);assert.equal(ink.inkHit(s,[300,300],2),false);assert.equal(ink.validJournalInk([s],900,1200),true);
 for(const bad of [{...s,points:[[NaN,3]]},{...s,points:[[901,1]]},{...s,width:49},{...s,tool:'html'}])assert.equal(ink.validJournalInk([bad],900,1200),false);
 const points=[];for(let i=0;i<2000;i++)ink.appendInkPoint(points,[i,i]);assert.ok(points.length<=256);assert.deepEqual(points.at(-1),[1999,1999]);assert.deepEqual(points[0],[0,0]);
});
test('ink pointer coordinates use the actual scaled canvas box; page switches and multitouch cancel drafts',()=>{
 let canvas;const context=new Proxy({}, {get:()=>()=>{},set:()=>true});canvas={width:0,height:0,getContext:()=>context};environment({createSelectorQuery:()=>{const q={in:()=>q,select:()=>q,fields:()=>q,exec:fn=>fn([{node:canvas,width:450,height:600,left:25,top:40}])};return q;}});
 const {p,def}=component('journal/journal-ink',{width:900,height:1200,scale:.5,active:true,owner:'d/p',tool:'marker',color:'#285b49',size:18});def.lifetimes.ready.call(p);
 const touch=(x,y)=>({touches:[{clientX:x,clientY:y}],changedTouches:[{clientX:x,clientY:y}]});p.start(touch(35,50));p.end(touch(75,90));const committed=p.events[0].value;assert.deepEqual(committed.stroke.points[0],[20,20]);assert.deepEqual(committed.stroke.points.at(-1),[100,100]);assert.equal(committed.stroke.tool,'marker');
 p.start(touch(40,50));p.data.owner='d/other';def.observers['strokes,width,height,scale,active,owner,tool,color,size,softness'].call(p);p.end(touch(70,80));assert.equal(p.events.length,1);
 p.start(touch(40,50));p.move({touches:[{clientX:40,clientY:50},{clientX:70,clientY:80}]});p.end(touch(70,80));assert.equal(p.events.length,1);def.lifetimes.detached.call(p);
});
test('ink export uses the same marker alpha, rounded stroke path and isolated drawing state',async t=>{
 const calls=[],ctx=new Proxy({}, {get:(_,key)=>(...args)=>calls.push([key,...args]),set:(_,key,value)=>{calls.push(['set',key,value]);return true;}});ink.drawJournalInk(ctx,[stroke('marker','marker')]);assert.ok(calls.some(c=>c[0]==='set'&&c[1]==='globalAlpha'&&c[2]===.26));assert.ok(calls.some(c=>c[0]==='quadraticCurveTo'&&c[1]===100&&c[2]===100));assert.equal(calls[0][0],'save');assert.equal(calls.at(-1)[0],'restore');
});
test('delete badges target the clicked page, require confirmation and Undo restores cover, order and active content',()=>{
 let modal;const p=editor({showModal:o=>modal=o});p.applyPageChange('add');p.applyPageChange('add');const before=structuredClone(p.data.doc),first=book.journalPages(before)[0].id,active=book.journalPageId(before);p.removePage(tap(first));assert.equal(p.data.pageCount,3);modal.success({confirm:false});assert.equal(p.data.pageCount,3);p.removePage(tap(first));modal.success({confirm:true});assert.equal(p.data.pageCount,2);assert.equal(book.journalPageId(p.data.doc),active);assert.equal(p.data.doc.coverPageId,book.journalPages(p.data.doc)[0].id);p.undo();assert.deepEqual(p.data.doc,before);p.redo();assert.equal(p.data.pageCount,2);p.onUnload();
});
test('a delayed delete confirmation cannot delete a page in a different document',()=>{
 let modal;const p=editor({showModal:o=>modal=o});p.applyPageChange('add');p.removePage(tap(book.journalPages(p.data.doc)[0].id));p.openDocument(model.makeJournal([],'Other'),false);modal.success({confirm:true});assert.equal(p.data.pageCount,1);assert.equal(p.data.doc.title,'Other');p.onUnload();
});
test('the page scrollbar follows measured overflow, changes only at the boundary and has no per-pixel bridge handler',()=>{
 const p=editor();let content=280,patches=0;const set=p.setData;p.setData=function(v){if('bookPageOverflow'in v)patches++;set.call(this,v);};global.wx.createSelectorQuery=()=>{const q={in:()=>q,select:()=>q,boundingClientRect:()=>q,exec:fn=>fn([{width:300},{width:content}])};return q;};p.updateBookTracks(2);assert.equal(p.data.bookPageOverflow,false);content=620;p.updateBookTracks(8);assert.equal(p.data.bookPageOverflow,true);p.updateBookTracks(8);assert.equal(patches,1);content=280;p.updateBookTracks(2);assert.equal(p.data.bookPageOverflow,false);
 const source=fs.readFileSync('miniprogram/journal/editor/index.wxml','utf8');assert.match(source,/show-scrollbar="\{\{bookPageOverflow\}\}"/);assert.doesNotMatch(source,/bindscroll="book|book-action-scroll|book-track/);assert.match(source,/catchtap="removePage"/);p.onUnload();
});
test('brush selection preserves its actual font ID in the inspector',()=>{
 const text=require('../.test-build/services/journal-text.js');const e=model.element('text',{font:'brush',text:'冬日清华园'});assert.equal(text.textStyleView(e,'body').font,'brush');assert.equal(text.textStyleView({...e,font:'fangsong'},'body').font,'serif');
});
test('fixed finder origin is independent of later map pans and only map selection is offered',async t=>{
 const api=require('../.test-build/services/community.js');let gps=0;environment({getLocation:o=>{gps++;o.success({latitude:41,longitude:117});}});t.mock.method(api,'api',async()=>({items:[]}));
 const {p,def}=component('travel/components/bird-finder',{height:600,centerLatitude:40,centerLongitude:116,intent:{}});def.lifetimes.attached.call(p);assert.deepEqual(p.data.origin,{latitude:40,longitude:116});p.data.centerLatitude=42;assert.equal(p.data.origin.latitude,40);assert.equal(gps,0);p.chooseOrigin();assert.equal(p.data.originOpen,true);p.originChanged({detail:{value:1}});assert.equal(gps,0);assert.equal(p.events.at(-1).name,'chooseorigin');assert.equal(p.events.at(-1).value.kind,'manual');assert.equal(p.data.origin.latitude,40);def.lifetimes.detached.call(p);await tick();
});
test('AI finder sends selected targets, date, time and fixed origin; stale suggestions cannot repopulate a new search',async t=>{
 const today=require('../.test-build/services/observation-context.js').beijingDate(),api=require('../.test-build/services/community.js'),pending=[];environment();t.mock.method(api,'api',(url,method,body)=>new Promise(resolve=>pending.push({url,method,body,resolve})));const {p}=component('travel/components/bird-finder',{_active:true,birds:[{id:'duck',name:'鸳鸯'}],origin:{latitude:40,longitude:116},date:today,time:'08:30',radius:30});
 const job=p.askAi();assert.equal(pending[0].url,'/api/v1/map/find-birds-capabilities');pending[0].resolve({version:1,configured:true});await tick();assert.equal(pending[1].url,'/api/v1/map/find-birds');assert.deepEqual(pending[1].body,{version:1,latitude:40,longitude:116,date:today,startHour:8,startMinute:30,radius:30,speciesIds:['duck']});p.invalidateAdvice();pending[1].resolve({version:1,items:[{id:'late'}],sources:[],summary:'old'});await job;assert.deepEqual(p.data.advice,[]);assert.equal(p.data.adviceBusy,false);
});
test('account-scoped shared collection stores references and never adds another author journal to the local editable deck',async t=>{
 const community=require('../.test-build/services/community.js'),identity=require('../.test-build/services/birder-identity.js');const store=environment();let id='one';t.mock.method(identity,'readIdentity',async()=>({id}));t.mock.method(community,'sessionRevision',()=>1);const requests=[];t.mock.method(community,'api',async(...args)=>{requests.push(args);return {};});const shared=require('../.test-build/journal/services/shared-journals.js');
 await shared.collectSharedJournal({source:'publication',id:'p1',index:0,title:'鸟友作品'});assert.equal(requests[0][1],'PUT');assert.equal((await shared.sharedJournalRefs()).length,1);assert.equal(store.has(model.JOURNAL_KEY),false);id='two';assert.deepEqual(await shared.sharedJournalRefs(),[]);await shared.collectSharedJournal({source:'message',id:'m2',index:0,title:'私信分享'});assert.equal(requests.length,1);assert.equal(store.has(model.JOURNAL_KEY),false);
});
test('a share whose original is removed fails read-only and exposes no authoring action',async t=>{
 const community=require('../.test-build/services/community.js');const p=loadPage('journal/shared');p._id='gone';p._active=true;t.mock.method(community,'api',async()=>({gallery:[]}));await p.load();assert.match(p.data.error,/移除/);assert.equal(p.data.image,'');const source=fs.readFileSync('miniprogram/journal/shared/index.wxml','utf8');assert.doesNotMatch(source,/bindtap="(edit|save|openDocument)"/);assert.match(source,/只读/);p.onUnload();
});

test('red dots clear only the calendar or activity actually visited and retain other pending modules',async t=>{
 const community=require('../.test-build/services/community.js'),identity=require('../.test-build/services/birder-identity.js');environment();t.mock.method(community,'sessionRevision',()=>7);t.mock.method(community,'sessionState',()=> 'active');t.mock.method(identity,'readIdentity',async()=>({id:'me',profile:{nickname:'me'}}));const today=require('../.test-build/services/observation-context.js').beijingDate();
 t.mock.method(community,'api',async path=>path.endsWith('/inbox')?{items:[{peer:'unread',unread:1}]}:path.endsWith('/activity')?{items:[{id:'a'},{id:'b'}],identifications:[]}:path.endsWith('/checkins')?{today,checkedIn:false,streak:0,total:0,days:[]}: {items:[]});
 const file=require.resolve('../.test-build/services/notification-badges.js');delete require.cache[file];const attention=require(file);await attention.refreshAttention();assert.equal(attention.notificationTargets().calendar,true);assert.equal(attention.notificationTargets().chat,true);attention.acknowledgeCalendar();assert.equal(attention.attentionSnapshot().checkIn,false);assert.equal(attention.attentionSnapshot().messages,true);attention.acknowledgeActivity('me',[{id:'a'}]);assert.equal(attention.attentionSnapshot().activity,true);attention.acknowledgeActivity('me',[{id:'b'}]);assert.equal(attention.attentionSnapshot().activity,false);assert.equal(attention.attentionSnapshot().messages,true);
});


test('manual origin survives the picker hiding its child and ignores a result after the finder closes',async()=>{
 let choose;environment({navigateTo:o=>{choose=o.events.point;}});const {p}=component('travel/components/field-map',{finderOpen:true,finderIntent:{point:{latitude:40,longitude:116}}});p.selectComponent=()=>null;
 p.finderChooseOrigin({detail:{kind:'manual',point:{latitude:40,longitude:116}}});p.data._visible=false;choose({latitude:41,longitude:117,name:'我的选点'});await tick();assert.equal(p.data.finderIntent.point.latitude,41);assert.equal(p.data.finderIntent.originLabel,'我的选点');
 p.data._visible=true;p.finderChooseOrigin({detail:{kind:'manual',point:{latitude:41,longitude:117}}});p.queueLoad=()=>{};p.finderClose();choose({latitude:42,longitude:118,name:'Late'});await tick();assert.equal(p.data.finderIntent.point.latitude,41);
});

test('choosing the current map origin reads the native map center after a pan',async()=>{
 environment({createMapContext:()=>({getCenterLocation:o=>o.success({latitude:42,longitude:118})})});const {p}=component('travel/components/field-map',{finderOpen:true,_visible:true,latitude:40,longitude:116});let actual;p.selectComponent=()=>({setOrigin:(point,label)=>actual={point,label}});await p.finderOrigin();assert.deepEqual(actual,{point:{latitude:42,longitude:118},label:'选定的地图中心'});
});

test('font application survives the native tap event being recycled while the font loads',async t=>{
 const fonts=require('../.test-build/services/journal-fonts.js');let release;t.mock.method(fonts,'loadJournalFont',()=>new Promise(resolve=>release=resolve));const p=editor();p.select(tap(p.data.doc.elements.find(e=>e.type==='text').id));const event={currentTarget:{dataset:{key:'font',value:'brush'}}},job=p.chooseTextFont(event);event.currentTarget=null;release(true);await job;assert.equal(p.data.textFormat.font,'brush');assert.equal(p.data.fontLoading,'');p.onUnload();
});
test('the synchronous close checkpoint preserves a verified recovery when the protected write fails',()=>{
 const store=new Map(),p=editor({getStorageSync:k=>structuredClone(store.get(k)??''),setStorageSync(k,v){if(k===model.JOURNAL_KEY)throw Error('quota');store.set(k,structuredClone(v));}});p.addText();assert.equal(p.data.doc.elements.at(-1).text,'');p.data.doc.elements.at(-1).text='湖边的记录';assert.equal(p.cacheEditorState(),true);assert.equal(p.data.dirty,false);assert.equal(p.data.saveStatus,'已保留恢复草稿');assert.equal(model.readJournals()[0].elements.at(-1).text,'湖边的记录');p.onUnload();
});
test('failed protected and recovery writes offer an explicit editor exit without silently discarding changes',async()=>{
 let modal,exits=0;const p=editor({setStorageSync(){throw Error('quota');},showModal:o=>modal=o,navigateBack:()=>exits++});p.addText();const current=structuredClone(p.data.doc);p.back();await tick();assert.equal(exits,0);assert.equal(p.data.dirty,true);assert.equal(modal.confirmText,'继续编辑');modal.success({confirm:true});assert.equal(exits,0);assert.deepEqual(p.data.doc,current);const settled=modal;settled.success({confirm:false});assert.equal(exits,0);p.back();await tick();assert.notEqual(modal,settled);modal.success({confirm:false});assert.equal(exits,1);p.onUnload();
});

test('publication details open journal attachments in the shared reader and ordinary photos retain photo selection',()=>{
 let destination='';const p=loadPage('field/hub',{setNavigationBarTitle(){},navigateTo:o=>destination=o.url});p.data.record={id:'public-book'};p.data.recordGallery=[{kind:'journal',image:'j.png'},{kind:'photo',image:'p.png'}];p.selectRecordImage({currentTarget:{dataset:{index:0}}});assert.equal(destination,'/journal/shared/index?publication=public-book&index=0');p.releaseRecordPhoto=()=>{};p.selectRecordImage({currentTarget:{dataset:{index:1}}});assert.equal(p.data.photo,'p.png');assert.equal(destination,'/journal/shared/index?publication=public-book&index=0');p.onUnload();
});
