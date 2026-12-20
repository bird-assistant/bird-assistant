const {test}=require('node:test');
const assert=require('node:assert/strict');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const model=require('../.test-build/services/journal-model.js');
const {journalThumbnail}=require('../.test-build/services/journal-thumbnail.js');
const {renderJournal}=require('../.test-build/services/journal-render.js');
const {photoAppearance}=require('../.test-build/services/journal-photo.js');
const meta=require('../.test-build/services/photo-metadata.js');
const jm=require('../.test-build/services/journal-metadata.js');
const {forumThreads}=require('../.test-build/services/forum.js');
const tap=(key,value)=>({currentTarget:{dataset:{key,value}}});
function page(t){
 t.mock.timers.enable({apis:['setTimeout']});
 global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({left:290,top:30,bottom:62}),getStorageSync:()=>'',setStorageSync(){},nextTick:f=>f(),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};
 let def;global.Page=v=>def=v;const file=require.resolve('../.test-build/journal/editor/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(def.data),setData(v,done){Object.assign(this.data,v);done?.();},getTabBar:()=>({setData(){}})};
 for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 registerPage(p);p.onLoad();p._active=true;return p;
}
const photo=()=>model.makeJournal([{id:'original',src:'wxfile://photo',sample:false,persisted:true,label:'Observation'}],'Original');
test('per-photo border, color, shadow and integer corners are undoable and survive a document round trip',t=>{
 const p=page(t),d=photo();p.openDocument(d,true);const id=d.elements.find(e=>e.type==='photo').id;p.data.selectedId=id;p.refresh();
 for(const[key,value]of [['borderWidth','8'],['borderColor','#285b49'],['photoShadow','lift'],['cornerRadius','5']])p.appearance(tap(key,value));
 assert.equal(p.data.selected.cornerRadius,5);assert.equal(p.data.selected.borderColor,'#285b49');assert.ok(model.validJournal(JSON.parse(JSON.stringify(p.data.doc))));
 const before=structuredClone(p.data.doc);p.appearance(tap('cornerRadius','5.5'));assert.deepEqual(p.data.doc,before);p.undo();assert.equal(p.data.selected.cornerRadius,undefined);p.redo();assert.equal(p.data.selected.cornerRadius,5);
 const preview=journalThumbnail(p.data.doc,1200).elements.find(e=>e.id===id);assert.match(preview.photoStyle,/0 0 0 8px #285b49/);assert.match(preview.clipStyle,/border-radius:12.5px/);
 const live=p.data.renderElements.find(e=>e.id===id);assert.ok(live.photoStyle.includes('#285b49'));assert.ok(live.clipStyle.includes(String(12.5*p.data.drawScale)));
 for(const patch of [{cornerRadius:6},{cornerRadius:-1},{cornerRadius:1.5},{borderWidth:NaN},{borderColor:'url(bad)'},{photoShadow:'unknown'}]){const bad=structuredClone(p.data.doc);Object.assign(bad.elements.find(e=>e.id===id),patch);assert.equal(model.validJournal(bad),false);}
});
test('canvas export clips rounded media, draws the chosen frame and casts the same shadow as its preview',async()=>{
 const d=photo();d.paper='plain';const e=d.elements.find(e=>e.type==='photo');d.elements=[e];Object.assign(e,{borderWidth:8,borderColor:'#285b49',cornerRadius:5,photoShadow:'lift'});
 const calls=[],ctx={save(){},restore(){},translate(){},rotate(){},fillRect(){},beginPath(){calls.push(['path']);},moveTo(){},lineTo(){},quadraticCurveTo(...args){calls.push(['curve',...args]);},closePath(){},fill(){calls.push(['frame',this.fillStyle,this.shadowBlur,this.shadowOffsetY]);},clip(){calls.push(['clip']);},drawImage(){calls.push(['image']);}};
 const canvas={getContext:()=>ctx,createImage(){return {width:600,height:450,set src(v){this.onload();}};}};await renderJournal(canvas,d);
 assert.deepEqual(calls.find(v=>v[0]==='frame'),['frame','#285b49',24,10]);assert.ok(calls.find(v=>v[0]==='curve'));assert.ok(calls.findIndex(v=>v[0]==='clip')<calls.findIndex(v=>v[0]==='image'));
 assert.equal(photoAppearance(e,d).radius,12.5);assert.equal(photoAppearance(model.element('photo'),d).border,6);
});
function contextTiff(little=true){
 const b=Buffer.alloc(1024),v=new DataView(b.buffer,b.byteOffset,b.byteLength),w16=(p,n)=>v.setUint16(p,n,little),w32=(p,n)=>v.setUint32(p,n,little);
 b.write(little?'II':'MM');w16(2,42);w32(4,8);w16(8,4);
 function entry(p,tag,type,count,value){w16(p,tag);w16(p+2,type);w32(p+4,count);if(type===3)w16(p+8,value);else w32(p+8,value);}
 entry(10,306,2,20,200);b.write('2026:11:29 06:42:10\0',200);
 const author=Buffer.from('Baguette 周\0');entry(22,315,2,author.length,260);author.copy(b,260);
 entry(34,34853,4,1,300);entry(46,34665,4,1,400);
 w16(300,4);entry(302,1,2,2,0);b.write('N\0',310);entry(314,2,5,3,650);entry(326,3,2,2,0);b.write('E\0',334);entry(338,4,5,3,674);
 for(const[start,parts]of [[650,[40,5,24]],[674,[116,18,0]]])parts.forEach((n,i)=>{w32(start+i*8,n);w32(start+i*8+4,1);});
 w16(400,2);entry(402,34855,3,1,640);entry(414,37386,5,1,600);w32(600,500);w32(604,1);
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
}
test('journal-only extraction reads date, author and validated GPS; camera sharing still omits all context',()=>{
 for(const little of [true,false]){
  const input=contextTiff(little),shared=meta.parsePhotoMetadata(input);assert.equal(shared.context,undefined);assert.doesNotMatch(JSON.stringify(shared),/Baguette|WGS84|latitude/);
  const local=meta.parsePhotoMetadata(input,{journalContext:true});assert.deepEqual(local.context,{capturedAt:'2026-11-29 06:42:10',photographer:'Baguette 周',latitude:40.09,longitude:116.3});
  const saved=jm.journalPhotoMetadata(local);assert.ok(jm.validJournalPhotoMetadata(saved));assert.equal(saved.extracted.focal,'500 mm');assert.equal(saved.extracted.iso,'640');assert.equal(saved.extracted.device,undefined);
  assert.equal(jm.metadataText(saved,['iso','focal']),'ISO：640\n焦距：500 mm');assert.doesNotMatch(jm.metadataText(saved,['iso']),/40.09/);
  assert.equal(meta.cleanLocalMetadata(local).context,undefined);
  assert.ok(jm.validJournalPhotoMetadata(jm.journalPhotoMetadata({state:'ready',format:'jpeg',hasExif:true,camera:{make:'M'.repeat(100),model:'C'.repeat(100)}})));
 }
 const bad=new DataView(contextTiff());bad.setUint32(654,0,true);assert.equal(meta.parsePhotoMetadata(bad.buffer,{journalContext:true}).context.latitude,undefined);
});
test('metadata insertion preserves other text fonts and can be undone as one edit',t=>{
 const p=page(t),d=photo(),image=d.elements.find(e=>e.type==='photo'),target=d.elements[1];target.font='hand';target.title='';target.text='My observation';target.y=80;target.maxLines=0;
 image.photoMetadata={state:'ready',extracted:{iso:'800',focal:'600 mm'},manual:{}};p.openDocument(d,true);p.data.selectedId=image.id;p.data.metadataTarget=target.id;p.data.metadataKeys=['iso','focal'];p.refresh();p.insertPhotoMetadata();
 const edited=p.data.doc.elements.find(e=>e.id===target.id);assert.equal(edited.font,'hand');assert.match(edited.text,/My observation\nISO：800\n焦距：600 mm/);p.undo();assert.equal(p.data.doc.elements.find(e=>e.id===target.id).text,'My observation');
});
test('appending metadata cannot grow a text box into a photo or overwrite the existing text on failure',t=>{
 const p=page(t),d=photo(),image=d.elements.find(e=>e.type==='photo'),target=d.elements[1];target.title='';target.text='Observation';target.y=200;target.maxLines=0;target.w=420;image.x=target.x;image.y=target.y+model.textLayout(target,d).height+5;
 image.photoMetadata={state:'ready',extracted:{iso:'800',focal:'600 mm'},manual:{}};p.openDocument(d,true);p.data.selectedId=image.id;p.data.metadataTarget=target.id;p.data.metadataKeys=['iso','focal'];p.refresh();const before=structuredClone(p.data.doc);p.insertPhotoMetadata();assert.deepEqual(p.data.doc,before);assert.match(p.data.error,/放不下/);assert.equal(p._past.length,0);
});
test('late photo metadata cannot overwrite a different selected photo or journal',async t=>{
 const p=page(t);let read;global.wx.getFileSystemManager=()=>({getFileInfo:o=>read=o,unlink(){}});const d=photo(),image=d.elements.find(e=>e.type==='photo');p.openDocument(d,true);p.data.selectedId=image.id;p.refresh();const job=p.loadPhotoMetadata();p.openDocument(model.makeJournal([],'New journal'),true);read.fail({});await job;assert.equal(p.data.doc.title,'New journal');assert.equal(p.data.doc.elements.some(e=>e.photoMetadata),false);
});
test('reading photo details leaves the saved document and export fingerprint unchanged, and provisional dimensions stay unknown',async t=>{
 const p=page(t),d=photo(),image=d.elements.find(e=>e.type==='photo');p.openDocument(d,false);p.data.selectedId=image.id;p.refresh();
 assert.equal(p.data.metadataRows.find(f=>f.key==='resolution').value,'');
 const before=model.journalFingerprint(p.data.doc);const bytes=contextTiff();global.wx.getFileSystemManager=()=>({getFileInfo:o=>o.success({size:bytes.byteLength}),readFile:o=>o.success({data:bytes}),unlink(){}});
 await p.loadPhotoMetadata();assert.equal(model.journalFingerprint(p.data.doc),before);assert.equal(p.data.dirty,false);assert.equal(p.data.metadataRows.find(f=>f.key==='iso').value,'640');
 p.imageLoaded({currentTarget:{dataset:{id:image.id}},detail:{width:600,height:450}});assert.equal(model.journalFingerprint(p.data.doc),before);assert.equal(p.data.metadataRows.find(f=>f.key==='resolution').value,'600 × 450 px');
});
test('reply trees follow each parent, start collapsed and cap indentation, and handle cycles without dropping replies',()=>{
 const replies=Array.from({length:9},(_,i)=>({id:'r'+i,parentId:i?'r'+(i-1):'',publicName:'Bird '+i,body:'Reply '+i,created:'2026-11-29T00:0'+i+':00Z'}));
 const groups=forumThreads(replies);assert.equal(groups.length,1);assert.deepEqual(groups[0].children.map(c=>c.depth),[1,2,3,4,5,6,7,8]);assert.equal(groups[0].hiddenCount,8);assert.equal(groups[0].children[2].previewVisible,false);assert.equal(groups[0].children[7].parentId,'r7');assert.equal(groups[0].children[7].indent,2);
 const cycle=forumThreads([{id:'b',parentId:'a'},{id:'a',parentId:'b'},{id:'c',parentId:'b'},{id:'orphan',parentId:'missing'}]);assert.deepEqual(cycle.flatMap(g=>[g.root.id,...g.children.map(c=>c.id)]).sort(),['a','b','c','orphan']);
 const deep=forumThreads(Array.from({length:2000},(_,i)=>({id:String(i),parentId:i?String(i-1):''})));assert.equal(deep[0].children.length,1999);
});
