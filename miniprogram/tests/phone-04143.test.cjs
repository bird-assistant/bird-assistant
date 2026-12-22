const {test}=require('node:test'),assert=require('node:assert/strict');
const {build,environment,host}=require('./helpers/received-books.cjs');
const model=build('services/journal-model'),online=build('journal/services/online-books');
const community=build('services/community'),{checksum}=build('services/protected-local-data');
function setup(){
 const e=environment();community.setSession(true);wx.nextTick=f=>f();
 wx.getWindowInfo=()=>({windowWidth:360,windowHeight:780,screenHeight:780,statusBarHeight:24,safeArea:{bottom:760}});
 wx.getMenuButtonBoundingClientRect=()=>({left:260,top:30,bottom:62});return e;
}
function clip(type){
 const format=type==='video'?'mp4':'mp3',duration=type==='video'?3:4.44;
 return model.element(type,{src:'/user/test.'+format,media:{version:1,title:'',format,duration,start:0,end:duration,loop:false,muted:false,...(type==='video'?{poster:'/user/poster.jpg'}:{})}});
}
test('cover compression never probes playable originals or optional posters as photos',async()=>{
 setup();const doc=model.makeJournal([],'水岸','4:3');
 doc.elements.push(model.element('photo',{src:'/user/still.jpg'}),clip('video'),clip('audio'));
 const before=structuredClone(doc),probes=[];
 wx.compressImage=()=>assert.fail('small photo does not need compression');
 wx.getImageInfo=o=>{probes.push(o.src);o.success({width:320,height:240});};
 const cover=await build('services/journal-shelf').prepareThumbnailDocument(doc);
 assert.deepEqual(probes,['/user/still.jpg']);assert.deepEqual(doc,before);
 assert.equal(cover.document.elements.at(-1).src,'/user/test.mp3');cover.release();
});
test('a sound clip over a video adds a track but no white control overlay to the movie',async t=>{
 setup();const d=model.makeJournal([],'荷塘','4:3'),renders=[];
 d.elements.push(clip('video'),clip('audio'));
 t.mock.method(build('services/journal-bitmap'),'journalBitmap',async(h,s,page)=>{renders.push(page);return '/user/layer.png';});
 const f=await build('journal/services/movie-input').prepareMovieInput(d,{},{current:()=>true});
 assert.equal(f.plan.seconds,5);assert.equal(renders.length,1);assert.ok(renders[0].elements.every(x=>!x.media));
 assert.deepEqual(f.document.elements.map(e=>e.type),['video','audio']);f.release();
});
test('inline playback pauses, resumes, and falls back only for an active session',()=>{
 setup();let plays=0,pauses=0,opened=0;
 wx.createVideoContext=()=>({play(){plays++;},pause(){pauses++;},seek(){}});
 const p=host('journal/media-player',true);p.triggerEvent=name=>{if(name==='fallback')opened++;};
 p.setData({clip:clip('video'),inline:true});p.reset();p.toggle();
 const old={currentTarget:{dataset:{session:p.data.videoSession}}};
 assert.ok(p.data.playing);p.toggle();assert.ok(!p.data.playing&&pauses);p.toggle();assert.equal(plays,2);
 p.failed(old);assert.equal(opened,0);assert.ok(p.data.playing);p.failed();assert.equal(opened,1);assert.ok(!p.data.playing);
});
test('prompt examples do not overwrite user input and opacity ignores old selections',()=>{
 setup();const p=host('journal/editor'),d=model.makeJournal([],'湖边'),e=clip('video');d.elements.push(e);
 p.setData({doc:d,selectedId:e.id,ai:true,aiCreation:true,aiPhotoCount:3,prompt:''});p.usePromptExample();assert.match(p.data.prompt,/第二张作为主图/);
 p.setData({aiFocused:'writing-prompt'});p.prompt({detail:{value:'保留我的文字'}});p.usePromptExample();
 assert.equal(p.data.prompt,'保留我的文字');assert.equal(p.data.aiScroll,'writing-prompt');
 let commits=0;p.before=()=>({});p.commit=()=>commits++;
 const slide=(id,value)=>p.opacityChanged({detail:{value},currentTarget:{dataset:{id}}});
 slide('old',81);slide(e.id,21);slide(e.id,83);assert.equal(commits,1);assert.equal(e.opacity,.83);
});
for(const scenario of ['success','corrupt','revoked','short','extra','wrong index'])test('binary book windows / '+scenario,async t=>{
 const e=setup(),size=online.ONLINE_CHUNK,id='book_'+'b'.repeat(32);
 const raw=Buffer.concat(Array.from({length:9},(_,i)=>Buffer.alloc(i===8?401:size,i+1)));
 const meta={id,title:'手帐',state:'ready',bytes:raw.length,checksum:checksum(raw),allowExport:false,owned:false,reader:'bird_'+'c'.repeat(32),ownerName:'鸟友',created:'2026-12-01',pages:2,clips:0,chunkBytes:size,chunks:9,nextChunk:9,collected:false,available:true,sha256:'a'.repeat(64),binaryWindow:4};
 const requests=[];let pending=0,peak=0,checked=0;
 t.mock.method(community,'api',async(path,method,data,options)=>{
  if(path.endsWith(id)){checked++;if(scenario==='revoked')throw Error('withdrawn');return meta;}
  assert.ok(options.binaryBook);assert.match(path,/\/windows\//);const n=Number(path.split('/').pop());requests.push(n);
  peak=Math.max(peak,++pending);await new Promise(r=>setTimeout(r,n?1:8));pending--;
  const parts=[];
  for(let i=n;i<Math.min(9,n+4);i++){
   const b=raw.subarray(i*size,(i+1)*size),header=Buffer.alloc(12);
   header.writeUInt32LE(scenario==='wrong index'?0:i);header.writeUInt32LE(b.length,4);header.writeUInt32LE(scenario==='corrupt'?0:checksum(b),8);parts.push(header,b);
  }
  if(scenario==='extra')parts.push(Buffer.alloc(1));
  const x=Buffer.concat(parts);return Uint8Array.from(scenario==='short'?x.subarray(0,x.length-1):x).buffer;
 });
 const attempt=online.downloadOnlineBook(id,{current:()=>true},meta);
 if(scenario==='success'){
  const f=await attempt;assert.deepEqual(e.files.get(f.path),raw);assert.deepEqual(requests,[0,4,8]);assert.equal(checked,1);f.release();
 }else await assert.rejects(attempt,/片段|withdrawn/);
 assert.equal(peak,2);assert.ok(![...e.files.keys()].some(k=>k.includes('/fetch-')));
});
test('trip heading uses forecast time, prioritises rain, and leaves unknown hours neutral',()=>{
 const {forecastSymbol}=build('travel/services/trip-plan');
 assert.equal(forecastSymbol({hour:'08:00',rain:0}),'sun');
 assert.equal(forecastSymbol({hour:'19:00',rain:null}),'moon');
 assert.equal(forecastSymbol({hour:'21:00',rain:.2}),'rain');
 assert.equal(forecastSymbol(undefined),'');assert.equal(forecastSymbol({hour:'unknown',rain:null}),'');
});
