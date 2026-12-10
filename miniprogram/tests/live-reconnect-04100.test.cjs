const {test}=require('node:test');
const assert=require('node:assert/strict');
const {LiveVision}=require('../.test-build/services/vision-live.js');

function fixture(t){
 const network=require('../.test-build/services/vision-network.js');
 const sockets=[],uploads=[],failures=[],statuses=[],frames=[];
 global.wx={getSetting:async()=>({authSetting:{}}),base64ToArrayBuffer:()=>new ArrayBuffer(4),connectSocket(){
  const socket={onMessage(f){this.message=f;},onClose(f){this.closed=f;},onError(f){this.error=f;},close(){}};
  sockets.push(socket);return socket;
 }};
 t.mock.method(network,'connectVision',async()=>({origin:'http://127.0.0.1:18001',header:{}}));
 t.mock.method(network,'sessionRequest',async()=>({session_id:'reconnect',websocket_path:'/api/v1/vision/sessions/reconnect/events'}));
 t.mock.method(network,'sendImage',(_connection,_path,_field,_image,fields,success,fail)=>{
  const upload={fields,success,fail,aborted:0,abort(){this.aborted++;fail({errMsg:'abort'});}};uploads.push(upload);return upload;
 });
 const canvas={width:2,height:2,getContext:()=>({createImageData:()=>({data:new Uint8Array(16)}),putImageData(){}}),toDataURL:()=>'data:image/jpeg;base64,AA=='};
 const live=new LiveVision({},canvas,()=>'quick',s=>statuses.push(s),f=>frames.push(f),e=>failures.push(e),true);
 const send=(socket,data)=>socket.message({data:JSON.stringify({session_id:'reconnect',...data})});
 const started=()=>send(sockets.at(-1),{type:'vision.session.started'});
 const frame=()=>live.acceptFrame({width:2,height:2,data:new ArrayBuffer(16)});
 return {live,sockets,uploads,failures,statuses,frames,send,started,frame};
}

test('reconnect aborts the interrupted upload and immediately admits a fresh camera frame',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:10000});const f=fixture(t);
 try{
  await f.live.start();f.started();f.frame();assert.equal(f.uploads.length,1);
  f.sockets[0].error();assert.equal(f.uploads[0].aborted,1);assert.deepEqual(f.failures,[]);
  t.mock.timers.tick(1000);f.started();f.frame();assert.equal(f.uploads.length,2);
  const current=f.uploads[1];current.success({statusCode:202,data:'',header:{}});
  f.send(f.sockets[1],{type:'vision.frame.result',frame_id:current.fields.frame_id,image_width:2,image_height:2,tracks:[]});
  assert.equal(f.frames.length,1);assert.deepEqual(f.failures,[]);
 }finally{f.live.stop();}
});

test('late old-upload failures, errors and acknowledgments cannot kill or clear the recovered request',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:10000});const f=fixture(t);
 try{
  await f.live.start();f.started();f.frame();const old=f.uploads[0];
  f.sockets[0].closed();t.mock.timers.tick(1000);f.started();
  // The new camera frame must not depend on the old request ever replying.
  f.frame();const current=f.uploads.at(-1);assert.notEqual(current,old);
  const before=f.live.diagnostics();
  old.fail({errMsg:'late network failure'});
  for(const statusCode of [202,429,500])old.success({statusCode,data:'{}',header:{}});
  assert.deepEqual(f.failures,[]);assert.deepEqual(f.live.diagnostics(),before);
  current.success({statusCode:202,data:'',header:{}});
  f.send(f.sockets.at(-1),{type:'vision.frame.result',frame_id:current.fields.frame_id,image_width:2,image_height:2,tracks:[]});
  assert.equal(f.frames.length,1);
 }finally{f.live.stop();}
});

test('stopping with an upload ignores its later callbacks and releases that request once',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:10000});const f=fixture(t);
 await f.live.start();f.started();f.frame();const upload=f.uploads[0];
 f.live.stop();f.live.stop();const progress=f.live.diagnostics(),statuses=f.statuses.length;
 upload.success({statusCode:429,data:'{}',header:{}});upload.fail({errMsg:'late'});
 assert.equal(upload.aborted,1);assert.deepEqual(f.failures,[]);assert.equal(f.statuses.length,statuses);assert.deepEqual(f.live.diagnostics(),progress);
});

test('a genuine failure of the current upload still stops recognition with an actionable error',async t=>{
 for(const kind of ['network','server']){
  const f=fixture(t);await f.live.start();f.started();f.frame();
  if(kind==='network')f.uploads[0].fail({errMsg:'offline'});
  else f.uploads[0].success({statusCode:500,data:'{}',header:{}});
  assert.equal(f.failures.length,1);assert.ok(f.failures[0]);assert.equal(f.live.stopped,true);f.live.stop();
  t.mock.restoreAll();
 }
});

test('a synchronous upload acknowledgment does not leave a completed request blocking new frames',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:10000});const f=fixture(t);
 const network=require('../.test-build/services/vision-network.js');
 t.mock.method(network,'sendImage',(_connection,_path,_field,_image,_fields,success)=>{
  success({statusCode:202,data:'',header:{}});return {abort(){assert.fail('completed request aborted');}};
 });
 try{
  await f.live.start();f.started();f.frame();assert.equal(f.live.diagnostics().accepted,1);
  f.send(f.sockets[0],{type:'vision.frame.result',frame_id:'frame-1',image_width:2,image_height:2,tracks:[]});
  t.mock.timers.tick(1000);f.frame();assert.equal(f.live.diagnostics().accepted,2);
 }finally{f.live.stop();}
});

test('reconnecting a stable wait-mode target takes a fresh frame without inheriting its four-second pause',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:10000});const f=fixture(t);f.live.mode=()=>'wait';
 const bird={track_id:1,state:'confirmed',visibility:'detected',bbox:{x1:.2,y1:.2,x2:.8,y2:.8},recognizable:true,species:{state:'unavailable',candidates:[]}};
 try{
  await f.live.start();f.started();
  for(let i=0;i<6;i++){
   if(i)t.mock.timers.tick(4000);f.frame();const upload=f.uploads.at(-1);
   upload.success({statusCode:202,data:'',header:{}});
   f.send(f.sockets.at(-1),{type:'vision.frame.result',frame_id:upload.fields.frame_id,image_width:2,image_height:2,tracks:[bird]});
  }
  assert.equal(f.uploads.length,6);f.sockets[0].error();t.mock.timers.tick(1000);f.started();f.frame();
  assert.equal(f.uploads.length,7);assert.deepEqual(f.failures,[]);
 }finally{f.live.stop();}
});
