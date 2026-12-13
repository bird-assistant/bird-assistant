const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {environment,host,build}=require('./helpers/received-books.cjs');
test('journal image import and full checksum accept foreign buffers and exactly offset views',async()=>{
 const e=environment(),p='/outside/photo.jpg',src=Buffer.alloc(270000,21);src.set([255,216,255]);e.files.set(p,src);
 e.f.copyFile=({srcPath,destPath,success})=>{e.files.set(destPath,Buffer.from(e.files.get(srcPath)));success();};
 const read=e.f.readFileSync.bind(e.f);
 e.f.readFileSync=(path,enc,at=0,len)=>{
  if(enc)return read(path,enc,at,len);
  const part=e.files.get(path).subarray(at,len?at+len:undefined);
  if(len===64)return vm.runInNewContext('Uint8Array.from(bytes).buffer',{bytes:[...part]});
  return Buffer.concat([Buffer.from([7]),part,Buffer.from([8])]).subarray(1,1+part.length);
 };
 const saved=await build('journal/services/journal-originals').preserveJournalImage(p);
 assert.deepEqual(e.files.get(saved),src);assert.deepEqual(e.files.get(p),src);
 e.f.readFileSync=()=>new ArrayBuffer(1);
 assert.throws(()=>build('journal/services/journal-file-io').journalFileBytes(p,0,64),/未完整读取/);
});
test('new journal geometry differs across all styles at all three ratios for one through six photos',()=>{
 const model=build('services/journal-model');
 for(const ratio of ['3:4','1:1','4:3'])for(let n=1;n<=6;n++){
  const signatures=new Set();
  for(const style of ['nature','magazine','minimal']){
   const d=model.makeJournal(Array.from({length:n},(_,i)=>({id:'a'+i,src:'pic'+i,label:'片段 '+i,notes:'',sample:true,selected:true,width:900,height:550})),'湖边',ratio,style);
   const photos=d.elements.filter(e=>e.type==='photo');
   assert.equal(photos.length,n);
   signatures.add(JSON.stringify(photos.map(p=>[p.x,p.y,p.w,p.h])));
   for(const p of photos){assert.ok(p.w>=65&&p.h>=65&&p.x>=0&&p.x+p.w<=d.width+.01&&p.y+p.h<=d.height+.01);const c=d.elements.find(e=>e.photoId===p.id);assert.ok(c.y>=p.y+p.h-.01&&c.y+c.h<=d.height+.01);}
  }
  assert.equal(signatures.size,3,ratio+' '+n);
 }
});
test('a replaced save notice gets five seconds and a detached component cannot fire',t=>{
 environment();t.mock.timers.enable({apis:['setTimeout']});
 let def;global.Component=x=>def=x;build('journal/editor/notice/index');
 const p={data:{message:'自动保存未完成'},setData(patch){Object.assign(this.data,patch)},...def.methods};
 def.lifetimes.attached.call(p);t.mock.timers.tick(4900);assert.equal(p.data.visible,true);
 p.data.message='下一个提示';def.observers.message.call(p);t.mock.timers.tick(4999);assert.equal(p.data.visible,true);
 t.mock.timers.tick(1);assert.equal(p.data.visible,false);assert.equal(p.data.message,'下一个提示');
 p.showNotice();def.lifetimes.detached.call(p);t.mock.timers.tick(5500);assert.equal(p.data.visible,true);
});
test('every shipped native slider has a small consistent thumb',()=>{
 let count=0;
 for(const file of fs.readdirSync('miniprogram',{recursive:true}).filter(p=>p.endsWith('.wxml'))){
  for(const m of fs.readFileSync('miniprogram/'+file,'utf8').matchAll(/<slider\b(?:[^">]|"[^"]*")*>/g)){
   assert.match(m[0],/block-size="16"/,file);count++;
  }
 }
 assert.ok(count>=20);
});
