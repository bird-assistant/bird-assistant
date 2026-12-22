const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {build,environment,host,service,tap}=require('./helpers/received-books.cjs');
const j=build('services/journal-model'),book=build('services/journal-book'),format=build('services/journal-text');
const ai=build('services/journal-ai'),fonts=build('services/journal-fonts'),output=build('services/journal-render');
const {journalFontCatalog}=build('services/journal-font-catalog');
const {applyJournalWriting}=build('journal/services/journal-writing');

function page(){
 const d=j.makeJournal([],'湖边','4:3');
 d.paper='plain';d.elements=[d.elements[1]];
 const e=d.elements[0];
 e.title='春风';e.text='白鹭';e.textStyleLinked=false;
 format.applyTextStyle(e,{font:'brush',fontSize:49,bold:true,color:'#214535',textAlign:'center'},'title');
 format.applyTextStyle(e,{font:'hand',fontSize:21,italic:true,underline:true,color:'#233857',textAlign:'right'},'body');
 return j.fit(d);
}

test('independent title and body styles survive duplicate, edit and read-only archive opening',async()=>{
 environment();
 const d=book.addJournalPage(page(),true);
 format.applyTextStyle(d.elements[0],{font:'cursive'},'title');
 format.applyTextStyle(d.elements[0],{font:'running'},'body');
 const styles=doc=>book.journalPages(doc).map(p=>p.elements.map(e=>[e.titleStyle,e.bodyStyle,e.textStyleLinked]));
 const original=styles(d);
 assert.deepEqual(original.map(p=>p[0].slice(0,2).map(s=>s.font)),[['brush','hand'],['cursive','running']]);
 const s=service(),out=await s.exportReadOnlyJournal(d,'鸟友');
 const received=await s.openTransientReadOnlyJournal(out.path);
 try{assert.deepEqual(styles(received.document),original);}finally{received.release();}
});

function surface(){
 const calls=[];
 const ctx=new Proxy({measureText(){return {width:16}}},{get:(o,k)=>k in o?o[k]:(...args)=>calls.push([k,...args])});
 return {canvas:{getContext:()=>ctx},calls};
}
function decode(){environment();wx.base64ToArrayBuffer=s=>Uint8Array.from(Buffer.from(s,'base64')).buffer;}
test('five shipped faces and the Song alias paint real outlines with no native font registration',async t=>{
 decode();
 const folder=fs.existsSync(path.resolve(__dirname,'../design/journal-fonts/typography/assets/yujisong.part-00.br'))?'design/journal-fonts':'miniprogram';
 const root=path.resolve(__dirname,'..',folder);
 const files=fs.readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.br'));
 const reads=new Set();
 t.mock.method(fonts,'fontSource',async(key,i)=>{
  const name=journalFontCatalog[key].family.toLowerCase()+'.part-'+String(i).padStart(2,'0')+'.br';
  assert.ok(!reads.has(name));reads.add(name);
  const bytes=zlib.brotliDecompressSync(fs.readFileSync(path.join(root,files.find(f=>path.basename(f)===name))));
  return 'url("data:font/ttf;base64,'+bytes.toString('base64')+'")';
 });
 const d=page(),{canvas,calls}=surface();
 d.elements=['brush','hand','serif','running','cursive','fangsong'].map((font,i)=>j.element('text',{text:'春春',font,w:400,x:50,y:25+i*90,fontSize:40,bold:true,italic:true,underline:true}));
 d.elements.push(j.element('text',{text:'🦆',font:'brush'}));
 assert.equal((await output.renderJournal(canvas,d)).fontsReady,true);
 const count=k=>calls.filter(c=>c[0]===k).length;
 assert.equal(reads.size,5);
 assert.equal(count('fill'),12);
 assert.ok(count('bezierCurveTo')>0&&count('quadraticCurveTo')>0);
 assert.equal(count('transform'),6);assert.equal(count('stroke'),18);
 delete wx.base64ToArrayBuffer;wx.arrayBufferToBase64=b=>Buffer.from(b).toString('base64');
 reads.clear();const legacy=surface();await output.renderJournal(legacy.canvas,d);
 assert.deepEqual(legacy.calls,calls);
 assert.deepEqual(calls.filter(c=>c[0]==='fillText').map(c=>c[1]),['🦆']);
});
test('unavailable or corrupt font data cannot silently replace handwriting on an exported page',async t=>{
 decode();const {canvas,calls}=surface();
 const read=t.mock.method(fonts,'fontSource',async()=>'');
 await assert.rejects(output.renderJournal(canvas,page()),/字体/);
 read.mock.mockImplementation(async()=>'url("data:font/ttf;base64,AA==")');
 await assert.rejects(output.renderJournal(canvas,page()),/字体/);assert.equal(calls.length,0);
});
function editor(t,n,ratio){
 environment();wx.getWindowInfo=()=>({windowWidth:400,windowHeight:882,statusBarHeight:34,screenHeight:882,safeArea:{bottom:850}});
 const p=host('journal/editor');p._active=true;p.scheduleSave=()=>{};p.persistDraft=async()=>true;
 t.mock.method(fonts,'prepareJournalFonts',async()=>true);
 t.after(()=>ai.installJournalAiTransport(null));
 p._catalog=Array.from({length:n},(_,i)=>({id:'p'+i,src:'/user/photo-'+i+'.jpg',source:'album',label:'',notes:'',width:1280,height:853,selected:true,persisted:true,sample:false}));
 p.setData({assets:p._catalog,view:'setup',ratio,style:'nature',title:'冬日来客',setupFont:'brush',setupInk:'#1e3652',flowHeight:802,journalWindowWidth:400,editorHeight:802,scale:368/900,stageWidth:368});
 return p;
}
test('linked caption uses one photo, compact retry is manual, and application leaves all other boxes alone',async t=>{
 const p=editor(t,4,'3:4');p.openDocument(p.starterDocument(),true);
 const d=p.data.doc,c=d.elements.find(e=>e.photoId);
 p.data.selectedId=c.id;p.refresh();p.openAi();
 const sent=[];
 ai.installJournalAiTransport({generate(input){
  sent.push(input);return {cancel(){},result:Promise.resolve(sent.length===1?{}:{version:1,requestId:input.requestId,title:'',body:'长尾微翘',design:{style:'nature',variant:1}})};
 }});
 const before=structuredClone(d);
 await p.prepareAi();assert.equal(sent.length,1);assert.equal(p.data.aiRetry,true,p.data.error);
 assert.deepEqual(sent[0].images.map(v=>v.id),[c.photoId]);assert.equal(sent[0].purpose,'照片说明');assert.equal(sent[0].maxChars,20);
 assert.ok(JSON.parse(sent[0].prompt).captionLimit<=Math.floor(c.w/format.textStyle(c,'body').fontSize));
 assert.deepEqual(d,before);
 await p.prepareAi();assert.ok(JSON.parse(sent[1].prompt).compact);assert.equal(sent.length,2);
 const result=applyJournalWriting(d,p._aiContext,p.data.aiSuggestion).document;
 assert.equal(result.elements.find(e=>e.id===c.id).text,'长尾微翘');
 assert.deepEqual(result.elements.filter(e=>e.id!==c.id),before.elements.filter(e=>e.id!==c.id));
 assert.throws(()=>applyJournalWriting({...d,title:'另一页'},p._aiContext,p.data.aiSuggestion),/修改/);
 p.setData({error:'旧提示',aiRetry:true});p.closeAi();assert.equal(p.data.error,'');assert.equal(p.data.aiRetry,false);
});
test('three-image AI preview follows edits and window changes, retaining selected artwork, ink and title font',async t=>{
 const p=editor(t,3,'4:3'),d=p.starterDocument();
 d.backgroundImage=build('services/journal-background').newJournalBackground('/user/paper.jpg',900,675,true);
 d.paper='plain';p.openDocument(d,true);p.openAi();
 p.setData({aiCreation:true,purpose:3,placement:2,aiDestination:'overview',aiIncludeTitle:true,aiIncludeCaptions:true});
 ai.installJournalAiTransport({generate(input){return {cancel(){},result:Promise.resolve({version:1,requestId:input.requestId,title:'枝头',body:'喜鹊在树上。水面泛起一道浅浅的波纹。',
 design:{style:'minimal',paper:'mist',variant:1,lead:input.images.at(-1).id,layout:'stack',prints:input.images.map(({id})=>({id,size:76,rotation:-5,anchor:'start'}))},
 captions:input.images.map(({id})=>({id,text:'长尾微翘'}))})}}});
 await p.prepareAi();const first=p.data.aiPagePreview;assert.ok(first,p.data.error);
 const update=(key,value)=>p.editAiSuggestion({...tap('key',key),detail:{value}});
 update('title','一池新绿');assert.match(JSON.stringify(p.data.aiPagePreview),/一池新绿/);
 update('body','');assert.ok(p.data.aiPagePreview);assert.match(p.data.error,/正文/);
 assert.throws(()=>applyJournalWriting(d,p._aiContext,p.data.aiSuggestion,true),/正文/);
 update('body','湖面泛起了波纹。');assert.equal(p.data.error,'');
 p._editorViewport=new (build('services/editor-viewport').EditorViewport)();
 p._editorViewport.measure(wx.getWindowInfo());p._editorViewport.keyboardChanged(340,wx.getWindowInfo());p.previewDesign();
 assert.ok(p.data.aiPagePreview.height<first.height);
 const result=applyJournalWriting(d,p._aiContext,p.data.aiSuggestion,true).document;
 assert.equal(result.title,'冬日来客');assert.equal(result.paper,d.paper);assert.deepEqual(result.backgroundImage,d.backgroundImage);
 const heading=result.elements.find(e=>e.id===result.headingId);
 assert.equal(heading.titleStyle.font,'brush');assert.equal(heading.bodyStyle.font,'hand');assert.equal(heading.titleStyle.color,'#1e3652');
 const photos=result.elements.filter(e=>e.type==='photo');
 assert.ok(photos[2].w>photos[0].w*1.6&&photos.every(e=>Math.abs(e.rotation)<=2));
 assert.equal(result.elements.filter(e=>e.type==='text').some(e=>j.textLayout(e,result).overflow),false);
 const markup=fs.readFileSync(path.resolve(__dirname,'../miniprogram/journal/editor/index.wxml'),'utf8');
 const section=markup.slice(markup.indexOf('class="ai-sheet '));
 assert.ok(section.indexOf('ai-pinned-preview')>0&&section.indexOf('ai-pinned-preview')<section.indexOf('<scroll-view'));
});
test('Chinese terminal punctuation moves with the last word, retaining explicit line breaks',()=>{
 assert.deepEqual(j.textLines('湖水清澈。\n鸟飞',80,20),['湖水','清澈。','鸟飞']);
});
test('web reader font ranges and hashes match all 48 client assets',()=>{
 const {journalFontFiles}=build('services/journal-assets-index');
 const script=fs.readFileSync(path.resolve(__dirname,'../../backend/src/bird_business/book_web/render.js'),'utf8');
 const entries=Array.from(script.matchAll(/\[(\d+), (\d+), "(Yuji\w+)", "([a-f0-9]{64}-Yuji\w+\.[ot]tf)"\]/g),m=>[+m[1],+m[2],m[3],m[4]]);
 const expected=Object.values(journalFontCatalog).flatMap(face=>face.ranges.map(([low,high],i)=>{
  const family=face.family+'S'+i,sha=journalFontFiles[face.root][i][1];
  return [low,high,family,sha+'-'+family+(face.root==='typography'?'.otf':'.ttf')];
 }));
 assert.equal(entries.length,48);assert.deepEqual(entries.sort(),expected.sort());
});

test('old forum captures redraw the recorded page only while source and attachment still agree',async t=>{
 environment();const p=host('pages/community');p._visible=true;p.setData({view:'drafts',draftRows:[]});
 const doc=book.addJournalPage(page(),true);
 doc.elements[0].title='第二页';
 const image={id:'i',path:'/user/post.jpg',kind:'journal',journalRenderer:'bitmap-0439',journalId:doc.id,journalPage:2,journalCapturedAt:doc.updatedAt};
 const drafts=build('services/post-draft'),drawn=[],saved=[];
 t.mock.method(j,'readJournals',()=>[structuredClone(doc)]);
 t.mock.method(drafts,'readPostDrafts',()=>[{id:'draft',images:[image]}]);
 t.mock.method(drafts,'replacePostDraftCapture',async(...args)=>saved.push(args));
 let pendingEdit=false;
 t.mock.method(build('services/journal-bitmap'),'journalBitmap',async(_p,_s,d)=>{
  drawn.push(d.elements[0].title);if(pendingEdit)doc.updatedAt='2026-12-21T15:12:42.000Z';return '/user/snapshot.png';
 });
 await p.upgradeDraftCovers();
 assert.deepEqual(drawn,['第二页']);assert.equal(saved.length,1);assert.equal(saved[0][4].journalPage,2);
 for(const change of [{journalPage:3},{journalPage:undefined},{journalCapturedAt:'older'},{journalRenderer:'future'},{journalRenderer:build('services/post-media').JOURNAL_CAPTURE}]){
  const original={...image};p._draftUpgradeTried=new Set();Object.assign(image,change);await p.upgradeDraftCovers();Object.assign(image,original);
 }
 assert.equal(drawn.length,1);
 p._draftUpgradeTried=new Set();pendingEdit=true;await p.upgradeDraftCovers();
 assert.equal(drawn.length,2);assert.equal(saved.length,1);
});
