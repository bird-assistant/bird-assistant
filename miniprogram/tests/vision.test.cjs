const {test}=require('node:test');
const assert=require('node:assert/strict');
const {LiveVision,overlay,frozenResult}=require('../.test-build/services/vision-live.js');
const {historicalFields,jpegMetadata}=require('../.test-build/services/photo-context.js');
const {photoBytes}=require('../.test-build/services/vision-network.js');
const {LiveReview}=require('../.test-build/services/live-review.js');

const left={x1:0,y1:.1,x2:.4,y2:.8},right={x1:.6,y1:.1,x2:1,y2:.8};
const reviewed={rank:1,name:'灰蓝山雀',score:.87,scoreType:'dongniao_confidence',scoreText:'懂鸟 87.0%'};
const flushReview=()=>new Promise(resolve=>setImmediate(resolve));

test('live GPU events trigger a single second pass on the same JPEG and keep the reviewed moving target',async t=>{
  const network=require('../.test-build/services/vision-network.js'),session='vs_live';
  let message,reply;const displayed=[],uploads=[];
  global.wx={getSetting:async()=>({authSetting:{}}),connectSocket:()=>({onMessage:callback=>message=callback,onClose(){},onError(){},close(){}})};
  t.mock.method(network,'connectVision',async()=>({origin:'https://test.invalid',header:{}}));
  t.mock.method(network,'sessionRequest',async()=>({session_id:session,websocket_path:`/api/v1/vision/sessions/${session}/events`}));
  t.mock.method(network,'photoTransport',(_connection,image,fields)=>({upload(_request,success){uploads.push({image,fields});reply=success;return {abort(){}};}}));
  const live=new LiveVision({}, {},()=>'quick',()=>{},frame=>displayed.push(frame),assert.fail,true);
  const send=payload=>message({data:JSON.stringify({session_id:session,...payload})});
  let sequence=0;
  const raw={track_id:1,state:'confirmed',visibility:'detected',bbox:left,recognizable:true,species:{state:'candidate',stability:'stable',candidates:[{species_id:'shrike',scientific_name:'Lanius excubitor',common_name_zh:'灰伯劳',score_type:'relative_similarity',score:.6}],decision:{accepted:true,top_similarity:.32,min_similarity:.2,margin:.04,min_margin:.01}}};
  function frame(tracks){
    const id='frame-'+(++sequence),image=new ArrayBuffer(sequence);
    live.pending={id,capturedAt:new Date().toISOString(),image};
    send({type:'vision.frame.result',frame_id:id,image_width:320,image_height:480,tracks});
    return image;
  }
  try{
    await live.start();send({type:'vision.session.started'});
    frame([raw]);assert.equal(uploads.length,0);
    const uncertain={...raw,track_id:9,bbox:right,species:{...raw.species,stability:'held'}};
    const image=frame([raw,uncertain]);assert.equal(uploads[0].image,image);
    assert.equal(uploads[0].fields.live_review_reason,'ambiguous_candidates');
    const moved={...uncertain,bbox:{...right,x1:.54}};frame([raw,moved]);assert.equal(uploads.length,1);
    const payload=structuredClone(require('./fixtures/recognition.json').photo);
    const candidate={...payload.candidates[0],common_name_zh:reviewed.name,score:.87,score_type:reviewed.scoreType};
    Object.assign(payload,{model:{name:'懂鸟',backend:'dongniao'},policy:{reason:'ambiguous_candidates'},candidates:[candidate],subjects:[{rank:1,state:'candidate',reason:'dongniao_review',bbox:right,candidates:[candidate]}]});
    reply({statusCode:200,data:JSON.stringify(payload)});await flushReview();
    for(const current of [displayed.at(-1), (frame([raw,moved]),displayed.at(-1))]){
      assert.match(current.tracks[0].label,/灰伯劳/);assert.equal(current.tracks[1].label,'灰蓝山雀 · 懂鸟 87.0%');
      assert.deepEqual(current.tracks[1].box,moved.bbox);assert.equal(frozenResult(current).subjects[1].reason,'dongniao_review');
    }
    assert.equal(uploads.length,1);
    frame([]);frame([raw]);assert.match(displayed.at(-1).tracks[0].label,/灰伯劳/);
  }finally{live.stop();}
});

test('late review cannot tag a replacement, an overlapping bird, or supersede a matched shutter photo',async()=>{
  for(const scenario of ['replacement','overlap','photo']){
    let finish,current;
    const review=new LiveReview(()=>({result:new Promise(resolve=>finish=resolve),cancel(){}}),frame=>current=frame);
    const target={id:1,box:left,appearance:'confirmed',state:'unknown',candidates:[],reviewReason:'below_similarity_threshold',label:'GPU'};
    const frame={tracks:[target],image:new ArrayBuffer(1),capturedAt:new Date().toISOString()};
    if(scenario==='overlap')frame.tracks.push({...target,id:2});
    review.receive(frame);
    const result={subjects:[{box:left,state:'candidate',candidates:[reviewed]}]};
    if(scenario==='replacement'){review.receive({...frame,tracks:[]});review.receive(frame);}
    if(scenario==='photo')review.photoFeedback(2800)({subjects:[{box:left,state:'candidate',candidates:[{...reviewed,name:'高清照片候选'}]}]});
    finish(result);await flushReview();
    assert.equal(current.tracks[0].label,scenario==='photo'?'高清照片候选 · 懂鸟 87.0%':'GPU');review.clear();
  }
});

test('quota errors keep GPU results and delay the next external call',async t=>{
  const {RecognitionError}=require('../.test-build/services/recognition.js');
  let now=1000,calls=0,current;t.mock.method(Date,'now',()=>now);
  const review=new LiveReview(()=>{calls++;return {result:Promise.reject(new RecognitionError('PHOTO_REVIEW_BUSY','', '',null)),cancel(){}};},frame=>current=frame);
  const frame={tracks:[{id:1,box:left,appearance:'confirmed',state:'unknown',label:'GPU',candidates:[],reviewReason:'below_similarity_threshold'}]};
  review.receive(frame);await flushReview();assert.equal(current.tracks[0].label,'GPU');
  now+=59999;review.receive(frame);assert.equal(calls,1);
  now+=1;review.receive(frame);assert.equal(calls,2);await flushReview();review.clear();
});

test('a shutter can receive a later decision on its own continuous track, even if the request starts after the tap',async()=>{
  let finish;
  const review=new LiveReview(()=>({result:new Promise(resolve=>finish=resolve),cancel(){}}),()=>{});
  const track={id:8,box:left,appearance:'confirmed',state:'candidate',candidates:[]};
  review.receive({tracks:[track]});const abandoned=review.pendingPhotoReview();review.receive({tracks:[]});
  assert.equal((await abandoned).size,0);
  review.receive({tracks:[track]});const waiting=review.pendingPhotoReview();
  review.receive({tracks:[{...track,reviewReason:'ambiguous_candidates'}]});
  finish({subjects:[{box:left,state:'candidate',candidates:[reviewed]}]});
  assert.deepEqual((await waiting).get(8),[reviewed]);review.clear();
});

test('a past location grant cannot attach coordinates to a new live session',async t=>{
 const network=require('../.test-build/services/vision-network.js');
 let inspected=0,called=0,body;
 global.wx={getSetting:async()=>{inspected++;return {authSetting:{'scope.userLocation':true}};},getLocation:async()=>{called++;return {latitude:40,longitude:116,accuracy:8};}};
 t.mock.method(network,'connectVision',async()=>({origin:'https://test.invalid',header:{}}));
 t.mock.method(network,'sessionRequest',async(_connection,_endpoint,method,data)=>{if(method==='POST')body=data;throw Error('stop after request');});
 const live=new LiveVision({},null,()=>'fast',()=>{},()=>{},()=>{});
 await live.start();assert.deepEqual(body,{observation_mode:'live'});assert.equal(inspected,0);assert.equal(called,0);
});

test('even a stalled permission bridge cannot stall opening the live session',async t=>{
 const network=require('../.test-build/services/vision-network.js');let opened=false;
 global.wx={getSetting:()=>new Promise(()=>{})};
 t.mock.method(network,'connectVision',async()=>({origin:'https://test.invalid',header:{}}));
 t.mock.method(network,'sessionRequest',async()=>{opened=true;throw Error('stop after request');});
 const live=new LiveVision({},null,()=>'fast',()=>{},()=>{},()=>{});
 const task=live.start();await flushReview();assert.equal(opened,true);await task;
});

test('photo cleanup releases compression output after read errors and preserves the original',async()=>{
  const deleted=[];
  global.wx={getImageInfo:async()=>({width:400,height:300}),getFileSystemManager:()=>({unlinkSync:path=>deleted.push(path),readFile:options=>options.fail()})};
  for(const path of ['temp.jpg','original.jpg']){
    wx.compressImage=async()=>({tempFilePath:path});await assert.rejects(photoBytes('original.jpg'));
  }
  assert.deepEqual(deleted,['temp.jpg']);
});

test('next live upload waits from acknowledgment and a limited frame preserves the overlay',t=>{
  let now=10000,request;
  t.mock.method(Date,'now',()=>now);
  global.wx={request:options=>{request=options;return {abort(){}};},base64ToArrayBuffer:()=>new ArrayBuffer(2)};
  const canvas={width:2,height:2,getContext:()=>({createImageData:()=>({data:new Uint8Array(16)}),putImageData(){}}),toDataURL:()=>'data:image/jpeg;base64,AA=='};
  const notices=[];
  const live=new LiveVision({},canvas,()=>'fast',(...args)=>notices.push(args),()=>{},()=>{});
  live.ready=true;live.connection={origin:'https://test.invalid',header:{}};
  const frame={width:2,height:2,data:new ArrayBuffer(16)};
  try{
    live.frame(frame);now+=180;
    request.success({statusCode:202,data:'',header:{}});
    assert.ok(live.next>=now+500);
    live.clearFrame();now=live.next;live.frame(frame);
    request.success({statusCode:429,data:'{}',header:{'Retry-After':'2'}});
    assert.ok(live.next>=now+2000);
    assert.equal(notices.at(-1)[1],true);
  }finally{live.stop();}
});

test('photo uploads preserve distant detail within both server limits',async()=>{
  const attempts=[];
  global.wx={getImageInfo:async()=>({width:3000,height:4000}),
    compressImage:async options=>{attempts.push(options);return {tempFilePath:'encoded'};},
    getFileSystemManager:()=>({readFile:options=>options.success({data:new ArrayBuffer(attempts.length===1?6*1024*1024+1:10)})})};
  assert.equal((await photoBytes('original')).byteLength,10);
  assert.deepEqual(attempts.map(item=>item.quality),[92,75]);
  for(const item of attempts){
    assert.equal(item.src,'original');
    assert.ok(item.compressedHeight>3000);
    assert.ok(item.compressedHeight*item.compressedWidth<=3840*2160);
  }
});

test('center-cropped preview clips boxes and hides out-of-frame tracks',()=>{
  assert.equal(overlay({x1:.25,y1:0,x2:.75,y2:1},200,100,100,100),'left:0px;top:0px;width:100px;height:100px');
  assert.equal(overlay({x1:0,y1:0,x2:.1,y2:1},200,100,100,100),'display:none');
});

test('freezing a frame never promotes a lost track or an unknown candidate',()=>{
  const track={id:1,appearance:'confirmed',state:'unknown',candidates:[{scoreType:'relative_similarity'}]};
  const result=frozenResult({id:'frame-1',tracks:[track,{...track,id:2,appearance:'lost',state:'candidate'}]});
  assert.equal(result.state,'unknown');assert.equal(result.subjects.length,1);assert.equal(result.candidates.length,0);
  assert.equal(result.subjects[0].candidates.length,1);
});

test('historical photo never borrows current time or location and accepts zero-valued coordinates',()=>{
  const unknown=historicalFields('','','','');assert.equal(unknown.capture_time_precision,'unknown');assert.equal(unknown.latitude,undefined);
  const date=historicalFields('2026-04-01','','0','0');assert.equal(date.capture_time_precision,'date');assert.equal(date.longitude,'0');
  assert.throws(()=>historicalFields('','','','12'));assert.throws(()=>historicalFields('','','unknown','12'));
  assert.deepEqual(jpegMetadata(Uint8Array.from([255,216,255,225,0,1]).buffer),{});
});
