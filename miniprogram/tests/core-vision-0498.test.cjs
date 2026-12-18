const {test}=require('node:test'),assert=require('node:assert/strict');
const {LiveVision,trackOverlays,liveProgressText,overlay}=require('../.test-build/services/vision-live.js');
const parse=s=>Object.fromEntries([...s.matchAll(/(left|top|width|height):([\d.]+)px/g)].map(m=>[m[1],Number(m[2])]));
const intersects=(a,b)=>a.left<b.left+b.width&&a.left+a.width>b.left&&a.top<b.top+b.height&&a.top+a.height>b.top;
test('multiple labels avoid every visible bird, other labels and the camera controls',()=>{
 const tracks=[{id:9,label:'候选 · 欧亚喜鹊',box:{x1:.4,y1:.4,x2:.65,y2:.52}},{id:10,label:'候选 · 灰喜鹊',box:{x1:.6,y1:.35,x2:.8,y2:.5}},{id:11,label:'正在确认目标',box:{x1:.1,y1:.7,x2:.2,y2:.8}}];
 for(const [w,h] of [[320,480],[390,650],[430,740],[940,580]]){
  const bounds={top:110,bottom:h-100},projected=trackOverlays(tracks,1000,1000,w,h,bounds),boxes=projected.filter(t=>t.style!=='display:none').map(t=>parse(t.style)),labels=[];
  for(const track of projected){if(track.labelStyle==='display:none')continue;const label=parse(track.labelStyle);assert.ok(label.top>=bounds.top&&label.top+label.height<=bounds.bottom);assert.ok(label.left>=8&&label.left+label.width<=w-8);assert.ok(boxes.every(box=>!intersects(label,box)));assert.ok(labels.every(other=>!intersects(label,other)));labels.push(label);}
  assert.ok(labels.length);assert.match(projected[0].labelText,/9 · 候选/);
 }
});
test('a crowded full-frame bird retains its true box while its label stays in the clue panel',()=>{
 const p=trackOverlays([{id:1,label:'候选',box:{x1:0,y1:0,x2:1,y2:1}}],390,650,390,650)[0];assert.equal(p.style,'left:0px;top:0px;width:390px;height:650px');assert.equal(p.labelStyle,'display:none');
 for(const values of [[0,100,100,100],[100,NaN,100,100]])assert.equal(overlay({x1:0,y1:0,x2:1,y2:1},...values),'display:none');
});
test('frame progress separates no transmission, upload, server receipt and a no-bird result',t=>{
 let request,now=10000;const stages=[],failures=[];t.mock.method(Date,'now',()=>now);
 global.wx={request:o=>{request=o;return {abort(){}};},base64ToArrayBuffer:()=>Uint8Array.from([255,216,255,217]).buffer};
 const canvas={width:2,height:2,getContext:()=>({createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),putImageData(){}}),toDataURL:()=>'data:image/jpeg;base64,/9j/2Q=='};
 const live=new LiveVision({},canvas,()=>'quick',()=>{},()=>{},e=>failures.push(e),true,s=>stages.push(s));live.ready=true;live.connection={origin:'http://127.0.0.1',header:{}};
 try{
  assert.equal(liveProgressText(live.diagnostics()),'尚未发送画面');live.acceptFrame({width:2,height:2,data:new ArrayBuffer(16)});assert.equal(stages.at(-1).phase,'uploading');assert.equal(stages.at(-1).sent,1);assert.equal(stages.at(-1).accepted,0);request.success({statusCode:202,data:'',header:{}});assert.equal(stages.at(-1).phase,'processing');assert.match(liveProgressText(stages.at(-1)),/等待检测/);
  const progress={...stages.at(-1),phase:'result',returned:1,detected:0};assert.match(liveProgressText(progress),/已返回 1 帧 · 0 个目标/);assert.ok(!JSON.stringify(live.diagnostics()).includes('image'));assert.deepEqual(failures,[]);
 }finally{live.stop();}
});
test('invalid frame buffers cannot be encoded or uploaded and receive an actionable failure',()=>{
 for(const frame of [{width:2,height:2,data:new ArrayBuffer(4)},{width:Infinity,height:2,data:new ArrayBuffer(4)},{width:20000,height:20000,data:new ArrayBuffer(4)}]){
  let failed='',encoded=false;global.wx={};const live=new LiveVision({}, {toDataURL(){encoded=true;}},()=>'quick',()=>{},()=>{},message=>failed=message,true);live.ready=true;live.connection={origin:'http://127.0.0.1',header:{}};live.acceptFrame(frame);assert.equal(encoded,false);assert.match(failed,/相机画面数据不完整/);assert.equal(live.diagnostics().sent,0);
 }
});
test('an early WebSocket result implies server receipt even before the HTTP acknowledgment',()=>{
 assert.match(liveProgressText({phase:'result',sent:1,accepted:0,returned:1,detected:1}),/云端已收 1 帧 · 已返回 1 帧 · 1 个目标/);
});

test('camera control bounds clip only the display and preserve raw detector coordinates',()=>{
 const raw={id:1,label:'候选',box:{x1:0,y1:0,x2:1,y2:1}},before=structuredClone(raw);
 const p=trackOverlays([raw],390,650,390,650,{top:120,bottom:480})[0];assert.equal(p.style,'left:0px;top:120px;width:390px;height:360px');assert.deepEqual(raw,before);assert.equal(p.labelStyle,'display:none');
});
