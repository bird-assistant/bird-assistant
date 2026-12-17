const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {environment,build}=require('./helpers/received-books.cjs');
const {sequence,resize,readStrip}=build('journal/services/loop-frames');
const {encodeGif}=build('journal/services/loop-gif'),{loopMethods,loopData,cancelLoop,checkLoop}=build('journal/services/loop-export');
const active={current:()=>true},tap=data=>({currentTarget:{dataset:data}});
const element=()=>({id:'video',type:'video',src:'wxfile://usr/journal-clips/held.mp4',
 media:{version:1,start:.2,end:.6,duration:1,muted:false,loop:false,title:'样本',format:'mp4'}});
const host=()=>({...loopMethods,data:{...loopData,doc:{id:'j',elements:[element()]},view:'editor',selectedId:'video',voiceState:'idle'},setData(patch){Object.assign(this.data,patch)}});
function native({fps=10,width=12,height=8,available=8}={}){
 environment();let frame=0;
 const calls=[],files=new Map();wx.env={USER_DATA_PATH:'wxfile://usr'};
 const decoder={on(){},off(){},async start(opts){calls.push(['start',opts])},async seek(ms){calls.push(['seek',ms])},
  async stop(){calls.push(['stop'])},async remove(){calls.push(['remove'])},
  getFrameData(){if(frame>=available)throw Error('fixture exhausted');
   const data=new Uint8Array(width*height*4);data.fill((++frame)*21);return {width,height,data:data.buffer}}};
 wx.getVideoInfo=o=>o.success({fps,duration:o.src.includes('synthetic')?.6:1,orientation:'up',width,height});
 wx.createVideoDecoder=()=>decoder;
 wx.getFileSystemManager=()=>({accessSync(){throw Error('ENOENT')},writeFileSync(path,data){files.set(path,data)},
  unlinkSync(path){calls.push(['remove-file',path]);files.delete(path)},readFileSync:p=>files.get(p)});
 return {decoder,calls,files};
}
test('boomerang reverses through interior frames only, forward keeps order and GIF has infinite repeats',async()=>{
 assert.deepEqual(sequence(4,true),[0,1,2,3,2,1]);assert.deepEqual(sequence(4,false),[0,1,2,3]);
 const {calls}=native(),strip=await readStrip(element(),active);
 assert.equal(strip.frames.length,4);
 assert.deepEqual(calls.slice(1),[['seek',200],['stop'],['remove']]);
 assert.equal(calls[0][1].abortAudio,true);
 const gif=Buffer.from(await encodeGif(strip,true,active));
 assert.equal(gif.toString('ascii',0,6),'GIF89a');assert.equal(gif.at(-1),59);
 assert.ok(gif.includes(Buffer.from('NETSCAPE2.0')));
 assert.equal(gif.toString('hex').split('21f904040a0000002c').length-1,6);
});
test('orientations and rectangular portrait scaling are consistent without double rotation',()=>{
 const data=Uint8Array.from([1,2,3,4,5,6,7,8].flatMap(v=>[v,v,v,255])).buffer;
 const turn=(dir,w=4)=>resize({width:4,height:2,data},dir,w);
 assert.deepEqual([...turn('right').pixels.filter((_,i)=>i%4===0)],[5,1,6,2,7,3,8,4]);
 assert.equal(turn('right').height,4);assert.equal(turn('right',2).height,2);
 assert.equal(turn('up-mirrored').pixels[0],4);assert.equal(turn('left').pixels[0],4);
 const full=resize({width:1080,height:1920,data:new ArrayBuffer(1080*1920*4)},'up',1080);
 assert.deepEqual([full.width,full.height],[226,400]);
 assert.throws(()=>resize({width:32,height:20,data},'up',32),/格式/);
});
test('invalid and remote clips do not call the decoder. A lost page or malformed frame always releases it',async()=>{
 const {calls,decoder}=native();
 await assert.rejects(readStrip({...element(),src:'https://example.org/user.mp4'},active),/本机/);
 await assert.rejects(readStrip({...element(),type:'audio'},active),/本机/);
 assert.equal(calls.length,0);
 decoder.getFrameData=()=>({width:10,height:4,data:new ArrayBuffer(0)});
 await assert.rejects(readStrip(element(),active),/格式/);
 assert.deepEqual(calls.slice(-2),[['stop'],['remove']]);
});
test('making a GIF never sends it or writes the source. Changing the selection discards only the copy',async()=>{
 const {calls,files}=native(),p=host(),draft=JSON.stringify(p.data.doc);
 await p.prepareLoop(tap({format:'gif'}));assert.equal(p.data.loopReady,'gif',p.data.loopStatus);
 assert.equal(files.size,1);const name=[...files.keys()][0];
 assert.match(name,/bird-loop-.*\.gif$/);
 p.data.selectedId='other';checkLoop(p);assert.equal(files.size,0);
 assert.equal(p.data.loopReady,'');assert.equal(JSON.stringify(p.data.doc),draft);
 assert.deepEqual(calls.filter(r=>r[0]==='remove-file'),[['remove-file',name]]);
});
test('late decoder startup and a repeated tap cannot publish an abandoned output',async()=>{
 const {calls,decoder,files}=native(),p=host();let ready;
 decoder.start=()=>new Promise(r=>{ready=r});
 const a=p.prepareLoop(tap({format:'gif'}));await new Promise(setImmediate);
 await p.prepareLoop(tap({format:'gif'}));p.stopLoop();ready();await a;
 assert.equal(files.size,0);assert.equal(p.data.loopBusy,false);assert.deepEqual(calls,[['stop'],['remove']]);
});
test('OS handoff retains only its own copy until the share callback has settled',async()=>{
 const {files}=native(),p=host();let share;
 wx.shareFileMessage=opts=>{share=opts};
 await p.prepareLoop(tap({format:'gif'}));const sending=p.deliverLoop();
 assert.ok(files.has(share.filePath));cancelLoop(p);assert.equal(files.size,1);share.success({});await sending;
 assert.equal(files.size,0);assert.equal(p.data.loopStatus,'');
});
test('unsupported MP4 offers GIF without touching the journal or running a decoder',async()=>{
 const {calls}=native(),p=host();wx.createMediaRecorder=undefined;
 await p.prepareLoop(tap({format:'mp4'}));assert.match(p.data.loopStatus,/GIF/);assert.deepEqual(calls,[]);
});
test('WebGL recorder consumes the correct strip, writes a silent copy and releases on success',async()=>{
 const {calls,files}=native(),p=host(),drawn=[],events={},path='wxfile://tmp/synthetic.mp4';
 const gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,getError:()=>0,NO_ERROR:0,
  texImage2D:(...args)=>drawn.push(args.at(-1)[0])},{get:(t,k)=>t[k]??(()=>{})});
 wx.createOffscreenCanvas=()=>({getContext:()=>gl});
 wx.createMediaRecorder=(_,opt)=>({on(n,cb){events[n]=cb},off(){},async start(){assert.equal(opt.fps,10);events.start()},
  async requestFrame(render){render()},async stop(){files.set(path,Uint8Array.from([0,0,0,24,102,116,121,112,0,0,0,0]).buffer);events.stop({tempFilePath:path})},
  async destroy(){calls.push(['destroy'])}});
 await p.prepareLoop(tap({format:'mp4'}));assert.equal(p.data.loopReady,'mp4',p.data.loopStatus);
 assert.deepEqual(drawn,[21,42,63,84,63,42]);assert.deepEqual(calls.at(-1),['destroy']);
 let saved;wx.saveVideoToPhotosAlbum=o=>{saved=o.filePath;o.success({})};
 await p.deliverLoop();assert.equal(saved,path);cancelLoop(p);assert.equal(files.size,0);
});
test('only a selected video gets export settings and native lifecycle drops pending work',()=>{
 const ui=fs.readFileSync('miniprogram/journal/editor/index.wxml','utf8'),code=fs.readFileSync('miniprogram/journal/editor/index.ts','utf8');
 assert.match(ui,/selected.type === 'video'\}\}" class="loop-tools"/);
 for(const name of ['onHide','onUnload'])assert.ok(code.includes(name+'(){cancelLoop(this)'));
});

test('only trusted decoder paths and disposable recorder paths are admitted',()=>{
 const {localClip}=build('journal/services/loop-frames');native();
 for(const bad of ['https://tmp.example.com/a','wxfile://usr/../a','https://tmp/%2e%2e/a','file:///etc/passwd','cloud://test','//example.org'])assert.equal(localClip(bad),false);
 for(const durable of ['wxfile://usr/held.mp4','https://store/held']){assert.ok(localClip(durable));assert.equal(localClip(durable,true),false)}
 for(const temp of ['wxfile://tmp/loop','wxfile://tmp_abcdef.mp4','http://tmp/clip'])assert.ok(localClip(temp,true));
});
test('uncertain storage access never overwrites or deletes the target',async()=>{
 const {calls,files}=native(),p=host(),fs=wx.getFileSystemManager();fs.accessSync=()=>{throw Error('permission denied')};
 wx.getFileSystemManager=()=>fs;
 await p.prepareLoop(tap({format:'gif'}));assert.equal(p.data.loopReady,'');assert.equal(files.size,0);
 assert.ok(!calls.some(x=>x[0]==='remove-file'));
});
