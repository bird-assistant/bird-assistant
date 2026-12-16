const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let floating;
function setup(entries=[]){const store=new Map(entries);global.wx={getStorageSync:k=>store.get(k),setStorageSync:(k,v)=>store.set(k,structuredClone(v)),getAppBaseInfo:()=>({theme:'light'})};return store;}
function fresh(path){const id=require.resolve('../.test-build/'+path+'.js');delete require.cache[id];return require(id);}
const input=(body)=>({title:'',body,tags:[],pinned:false,observationId:''});
afterEach(()=>floating?.flushFloatingNote());
test('selecting an older note flushes the current session and continues editing the original ID',()=>{
 setup();const notes=fresh('services/field-notes');const older=notes.saveFieldNote('older',{...input('旧正文'),title:'我的旧标题',folderId:'lake',location:{name:'岸边',latitude:40,longitude:116}},0);
 floating=fresh('services/floating-note');floating.expandFloatingNote(true);floating.editFloatingNote('未保存的新发现');assert.equal(floating.openFloatingFieldNote(older.id),true);
 assert.equal(floating.floatingNoteState().id,'older');assert.equal(floating.floatingNoteState().title,'我的旧标题');assert.equal(floating.floatingNoteState().enabled,true);floating.editFloatingNote('旧笔记继续写');floating.flushFloatingNote();
 const all=notes.readFieldNotes();assert.equal(all.length,2);assert.ok(all.some(n=>n.body==='未保存的新发现'));const edited=all.find(n=>n.id==='older');assert.equal(edited.revision,2);assert.equal(edited.folderId,'lake');assert.equal(edited.location.name,'岸边');assert.equal(edited.body,'旧笔记继续写');
});
test('failed saves or opt-in writes cannot replace the current note with an older one',()=>{
 setup();const notes=fresh('services/field-notes');notes.saveFieldNote('older',input('旧正文'),0);floating=fresh('services/floating-note');floating.expandFloatingNote(true);floating.editFloatingNote('不能丢');wx.setStorageSync=()=>{throw Error('quota');};assert.equal(floating.openFloatingFieldNote('older'),false);assert.equal(floating.floatingNoteState().body,'不能丢');setup();floating.flushFloatingNote();
});
test('deleted notes are not loaded into the floating editor and minimized notes refresh external edits',()=>{
 setup();const notes=fresh('services/field-notes'),older=notes.saveFieldNote('older',input('旧正文'),0);floating=fresh('services/floating-note');floating.openFloatingFieldNote(older.id);floating.expandFloatingNote(false);const changed=notes.saveFieldNote(older.id,input('完整页面的修改'),older.revision);floating.expandFloatingNote(true);assert.equal(floating.floatingNoteState().body,'完整页面的修改');notes.trashFieldNote(older.id,changed.revision);assert.throws(()=>floating.openFloatingFieldNote(older.id),/回收站/);assert.equal(notes.readFieldNotes()[0].body,'完整页面的修改');
});
test('bottom-left resize preserves the top-right anchor and bounds both axes',()=>{
 setup();floating=fresh('services/floating-note');const v={width:900,height:1000,top:88,bottom:90},start={x:450,y:180,width:304,height:324};
 for(const dx of [-1000,-80,40,1000])for(const dy of [-1000,-30,80,1000]){const p=floating.resizeNote(v,start,dx,dy);assert.equal(p.x+p.width,754);assert.equal(p.y,180);assert.ok(p.width>=240&&p.width<=520);assert.ok(p.height>=220&&p.height<=v.height-v.bottom-start.y-4);assert.ok(p.x>=12&&p.y+p.height<=v.height-v.bottom-4);}
});
test('preferred window size persists but keyboard and short windows only temporarily fit it',()=>{
 const store=setup();floating=fresh('services/floating-note');floating.expandFloatingNote(true);const v={width:900,height:1000,top:88,bottom:90};floating.resizeFloatingNote(v,{x:100,y:150,width:480,height:600});assert.equal(store.get('bird-assistant.companion-size.v1').height,600);
 const short={width:320,height:360,top:88,bottom:90},fit=floating.floatingNotePlacement(short);assert.ok(fit.width<=296&&fit.height===174);assert.ok(fit.x>=12&&fit.y===92);assert.equal(floating.floatingNoteState().size.height,600);
 delete require.cache[require.resolve('../.test-build/services/floating-note.js')];floating=require('../.test-build/services/floating-note.js');floating.floatingNoteState();assert.equal(floating.noteBounds(v,true).width,480);assert.equal(floating.noteBounds({...v,keyboard:600},true).height,304);assert.equal(floating.noteBounds(v,true).height,600);
});
function sizing(){const module={exports:{}};vm.runInNewContext(fs.readFileSync('miniprogram/components/field-overlay/panel-resize.wxs','utf8'),{module,Math});const state={},calls=[],styles=[],classes=new Set();const panel={getDataset:()=>({x:'40',y:'160',width:'304',height:'324',right:'344',minWidth:'240',maxWidth:'332',minHeight:'220',maxHeight:'578'}),setStyle:v=>styles.push(v),addClass:v=>classes.add(v),removeClass:v=>classes.delete(v)};const owner={getState:()=>state,selectComponent:()=>panel,callMethod:(name,value)=>calls.push({name,value})};const event=(x,y)=>({touches:[{clientX:x,clientY:y}],changedTouches:[{clientX:x,clientY:y}]});return {api:module.exports,owner,event,calls,styles,classes,panel};}
test('120 resize frames stay in the view layer with only start/end bridge calls',()=>{
 const s=sizing();s.api.start(s.event(40,484),s.owner);for(let n=1;n<=120;n++)s.api.move(s.event(40-n,484+n),s.owner);assert.equal(s.calls.length,1);assert.equal(s.calls[0].name,'beginPanelResize');s.api.end(s.event(-80,604),s.owner);assert.equal(s.calls.length,2);const p=s.calls[1];assert.equal(p.name,'finishPanelResize');assert.equal(p.value.x+p.value.width,344);assert.equal(p.value.width,332);assert.equal(p.value.height,444);
 assert.equal(s.styles.at(-2).height,(p.value.height-137)+'px');assert.equal(s.styles.at(-1).height,(p.value.height-182)+'px');
});
test('resize cancellation clears sizing ownership and all temporary view styles',()=>{
 const s=sizing();s.api.start(s.event(40,484),s.owner);s.api.move(s.event(-20,540),s.owner);s.api.cancel(s.event(-20,540),s.owner);assert.equal(s.calls.at(-1).name,'cancelPanelResize');s.api.reset(1,0,s.owner,s.panel);assert.equal(s.classes.size,0);assert.equal(s.styles.at(-3).width,'');assert.equal(s.styles.at(-1).height,'');
});
test('tapping the resize grip does not save a temporary keyboard-fitted size as the preference',()=>{
 const s=sizing();s.api.start(s.event(40,484),s.owner);s.api.move(s.event(42,485),s.owner);s.api.end(s.event(42,485),s.owner);assert.equal(s.calls.at(-1).name,'cancelPanelResize');assert.equal(s.calls.some(c=>c.name==='finishPanelResize'),false);
});
test('folder rename and removal preserve notes and reject stale or duplicate names',()=>{
 const store=setup(),folders=fresh('services/note-folders'),notes=fresh('services/field-notes'),one=folders.createNoteFolder('湖边'),two=folders.createNoteFolder('路线');const n=notes.saveFieldNote('n',{...input('原文'),folderId:one.id},0);folders.renameNoteFolder(one.id,'水岸',one.name);assert.throws(()=>folders.renameNoteFolder(one.id,'新名',one.name),/已变化/);assert.throws(()=>folders.renameNoteFolder(one.id,two.name,'水岸'),/同名/);const before=structuredClone(store.get('bird-assistant.field-notes.v1'));folders.removeNoteFolder(one.id,'水岸');assert.deepEqual(store.get('bird-assistant.field-notes.v1'),before);assert.equal(notes.readFieldNotes()[0].revision,n.revision);assert.equal(folders.readNoteFolders().length,1);
});
test('folder write failure retains the complete folder collection',()=>{
 const store=setup(),folders=fresh('services/note-folders'),f=folders.createNoteFolder('湖边'),before=structuredClone(store.get('bird-assistant.note-folders.v1'));wx.setStorageSync=()=>{throw Error('quota');};assert.throws(()=>folders.removeNoteFolder(f.id,f.name),e=>e.name==='ProtectedWriteError'&&e.cause?.message==='quota');assert.deepEqual(store.get('bird-assistant.note-folders.v1'),before);
});
function page(){floating=fresh('services/floating-note');let d;global.Page=v=>d=v;fresh('field/notes/index');const host={data:structuredClone(d.data),setData:v=>Object.assign(host.data,v)};for(const [k,v]of Object.entries(d))if(k!=='data')host[k]=typeof v==='function'?v.bind(host):structuredClone(v);return host;}
test('removed-folder notes are reachable under unfiled and opening recycle clears the old folder filter',()=>{
 setup();const f=fresh('services/note-folders'),n=fresh('services/field-notes'),folder=f.createNoteFolder('湖边');n.saveFieldNote('kept',{...input('保留原文'),folderId:folder.id},0);f.removeNoteFolder(folder.id,folder.name);const p=page();p.data.folder='unfiled';p.reload();assert.equal(p.data.rows[0].id,'kept');assert.equal(p.data.rows[0].folderName,'未分类');p.data.folder='removed';p.toggleTrash();assert.equal(p.data.folder,'');assert.equal(p.data.trash,true);p.onUnload();
});
test('row options choose an explicit older note and recycle actions never auto-open deleted text',async()=>{
 setup();const n=fresh('services/field-notes');n.saveFieldNote('old',input('继续写旧笔记'),0);const p=page();const dialogs=require('../.test-build/services/app-dialogs.js');let shown;const controller=dialogs.bindAppDialogs(d=>shown=d);controller.show();p.rowOptions({currentTarget:{dataset:{id:'old'}}});assert.equal(shown.options[0],'在浮窗继续写');controller.respond(shown.id,0);assert.equal(p.data.screen,'list');assert.equal(p.data.note,null);assert.equal(p.data.floatingEnabled,true);
 const current=require('../.test-build/services/floating-note.js').floatingNoteState();assert.equal(current.id,'old');assert.equal(current.expanded,true);controller.hide();p.onUnload();
});
