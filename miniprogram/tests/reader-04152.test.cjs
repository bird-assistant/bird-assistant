const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {build,environment,journal,service,host}=require('./helpers/received-books.cjs');
const BOOK='book_'+'a'.repeat(32),READER='bird_'+'b'.repeat(32),CHUNK=262144;
const quota=path=>Error('fs_appendFileSync:fail the maximum size of the file storage limit is exceeded, appendFile '+path);
const download=p=>p.includes('/online-books/fetch-');
const view=p=>p.includes('/views/online-');
const scratch=e=>[...e.files.keys()].filter(p=>download(p)||view(p));
async function fixture(t,large=false){
 const e=environment(),doc=journal(),m=build('services/journal-model');
 wx.base64ToArrayBuffer=v=>Uint8Array.from(Buffer.from(v,'base64')).buffer;
 if(large){
  e.files.set('/user/photo.jpg',Buffer.alloc(16*CHUNK,71));
  for(const i of [2,3]){
   const src='/user/photo-'+i+'.jpg';
   e.files.set(src,Buffer.alloc((i===2?16:17)*CHUNK,72+i));
   doc.elements.push(m.element('photo',{src,persisted:true,photoNumber:i}));
  }
 }
 const original=await service().exportReadOnlyJournal(doc,'鸟友');
 const bytes=e.files.get(original.path),checksum=build('services/protected-local-data').checksum;
 const meta={id:BOOK,title:doc.title,state:'ready',bytes:bytes.length,checksum:checksum(bytes),allowExport:true,
  owned:false,reader:READER,ownerName:'鸟友',created:'2026-12-05T01:02:00Z',pages:2,clips:0,chunkBytes:CHUNK,
  chunks:Math.ceil(bytes.length/CHUNK),nextChunk:Math.ceil(bytes.length/CHUNK),collected:false,available:true,
  sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
 const state={reads:0,parts:0,meta,change:()=>{}};
 t.mock.method(build('services/community'),'api',async path=>{
  if(path==='/api/v1/community/books/'+BOOK){state.change(++state.reads);return {...meta};}
  const match=path.match(/\/chunks\/(\d+)$/);assert.ok(match,path);
  const position=Number(match[1]),part=bytes.subarray(position*CHUNK,(position+1)*CHUNK);
  state.parts++;return {position,bytes:part.length,checksum:checksum(part),data:part.toString('base64')};
 });
 const p=host('journal/received');p._active=true;p.initRemote(BOOK);p.project=()=>{};p.scheduleRemote=()=>{};p.measureStage=()=>{};
 t.after(()=>p.releaseRemote());
 return {e,p,state,original,bytes};
}
function pressure(e,limit=Infinity,intercept=()=>{}){
 const append=e.f.appendFileSync,failures=[];
 e.f.appendFileSync=(path,data)=>{
  if(view(path)){
   intercept(path);
   if(scratch(e).reduce((n,f)=>n+e.files.get(f).length,0)+data.byteLength>limit){
    failures.push(path);throw quota(path);
   }
  }
  return append(path,data);
 };
 return failures;
}
test('50 chunks, third photo over quota: one download, exact media, no permanent copy or lost originals',async t=>{
 const {e,p,state,original,bytes}=await fixture(t,true);
 assert.equal(state.meta.chunks,50);
 const failures=pressure(e,21*1024*1024);
 await p.loadRemote();
 assert.equal(failures.length,1);assert.match(failures[0],/media-2\.jpg$/);
 assert.equal(p.data.pages,2,p.data.error);assert.equal(p._remoteFile,null);assert.equal(p.data.remoteQuota,false);
 assert.equal(scratch(e).length,3);
 for(const [i,file] of scratch(e).sort().entries()){
  assert.ok(view(file));assert.ok(e.files.get(file).equals(e.files.get(i?'/user/photo-'+(i+1)+'.jpg':'/user/photo.jpg')));
 }
 assert.equal(service().readOnlyJournals().items.length,0);
 p.pauseRemote();await p.loadRemote();assert.equal(state.parts,50);assert.equal(state.reads,4);
 p.releaseRemote();assert.deepEqual(scratch(e),[]);assert.equal(e.files.get(original.path),bytes);
});
test('a true quota failure shows cache guidance without filesystem paths and a later retry clears it',async t=>{
 const {e,p}=await fixture(t);
 const append=e.f.appendFileSync;
 e.f.appendFileSync=path=>{throw {errMsg:quota(path).message};};
 await p.loadRemote();assert.equal(p.data.remoteQuota,true);assert.equal(p.data.pages,0);
 assert.match(p.data.error,/设置与缓存/);assert.doesNotMatch(p.data.error,/权限|wxfile|\/user|fs_/);
 assert.deepEqual(scratch(e),[]);e.f.appendFileSync=append;
 await p.loadRemote();assert.equal(p.data.remoteQuota,false);assert.equal(p.data.pages,2);assert.ok(p._remoteFile);
});
test('quota on both attempts is bounded and leaves no partial view',async t=>{
 const {e,p}=await fixture(t);const failures=pressure(e,0);
 await p.loadRemote();assert.equal(failures.length,2);assert.equal(p.data.remoteQuota,true);assert.deepEqual(scratch(e),[]);
});
test('an ordinary file cannot be consumed by quota recovery',async t=>{
 const {e,original,bytes}=await fixture(t);pressure(e,0);let disposed=false;
 await assert.rejects(service().openTransientReadOnlyJournal(original.path,{},()=>{disposed=true;}),/storage limit/);
 assert.equal(disposed,false);assert.equal(e.files.get(original.path),bytes);assert.deepEqual(scratch(e),[]);
});
test('leaving during recovery cleans up without publishing',async t=>{
 const {e,p}=await fixture(t);const read=e.f.readFileSync;const failures=pressure(e,0);
 e.f.readFileSync=(path,encoding,offset,count)=>{
  if(failures.length&&download(path)&&offset===0&&!encoding){p.pauseRemote();p._active=false;}
  return read(path,encoding,offset,count);
 };
 await p.loadRemote();assert.equal(p._active,false);assert.equal(p._document,null);assert.deepEqual(scratch(e),[]);
});
test('revocation or a different reader before recovery finishes discards the whole view',async t=>{
 const {e,p,state,bytes}=await fixture(t);pressure(e,bytes.length);state.change=n=>{if(n===3)state.meta.reader='bird_'+'c'.repeat(32);};
 await p.loadRemote();assert.equal(state.reads,3);assert.equal(p.data.remoteQuota,false);
 assert.equal(p.data.pages,0);assert.equal(p._document,null);assert.deepEqual(scratch(e),[]);
});
test('a recovered book can be saved only following fresh consent and a matching grant',async t=>{
 const {e,p,state,bytes}=await fixture(t);pressure(e,bytes.length);await p.loadRemote();assert.equal(p.data.pages,2);
 let confirm=false;t.mock.method(build('services/app-dialogs'),'showAppModal',async()=>({confirm}));
 await p.saveRemoteCopy();assert.equal(state.parts,1);
 confirm=true;state.meta.allowExport=false;
 await p.saveRemoteCopy();assert.equal(state.parts,1);assert.equal(service().readOnlyJournals().items.length,0);
 state.meta.allowExport=true;await p.saveRemoteCopy();assert.equal(state.parts,2);
 assert.equal(service().readOnlyJournals().items.length,1,p.data.remoteNotice);assert.equal(scratch(e).some(download),false);
 p.releaseRemote();assert.deepEqual(scratch(e),[]);
});
test('corrupt media bytes still fail the inner file checksum after a quota retry',async t=>{
 const {e,p,state,bytes}=await fixture(t);
 bytes[bytes.length-5]^=1;state.meta.checksum=build('services/protected-local-data').checksum(bytes);
 state.meta.sha256=crypto.createHash('sha256').update(bytes).digest('hex');
 const failures=pressure(e,bytes.length);
 await p.loadRemote();assert.equal(failures.length,1);assert.equal(p.data.pages,0);assert.match(p.data.error,/校验/);
 assert.equal(p.data.remoteQuota,false);assert.deepEqual(scratch(e),[]);
});
