// Count production controller work under the same deterministic input.
// Supply a separately compiled older checkout as argv[2] for the comparison.
const assert=require('node:assert/strict'),path=require('node:path'),{mock}=require('node:test');
const dir=path.resolve(process.argv[2]||path.resolve(__dirname,'..'));
const {environment,host}=require(path.join(dir,'tests/helpers/received-books.cjs'));
const S=require(path.join(dir,'tests/helpers/camera-pump-04110.cjs'));
function drag(){
  environment();
  const p=host('pages/identify');
  let requests=0;
  p._camera={setZoom(o){requests++;o.success({zoom:o.zoom});}};
  Object.assign(p.data,{demo:false,cameraReady:true,zoomOpen:true,maxZoom:10,zoomProfile:'pura70proplus',zoomWidth:333,paused:false});
  p.updateZoomView(1);
  const patches=[];
  p.setData=(v,cb)=>{patches.push(v);Object.assign(p.data,v);cb?.();};
  const finger=x=>({touches:[{clientX:x,clientY:50}]});
  for(const start of [340,10,340,10]){
    p.zoomStart(finger(start));
    for(let i=1;i<=120;i++)p.zoomMove(finger(start+(start>10?-1:1)*330*i/120));
    p.zoomEnd();
  }
  assert.equal(p.data.zoom,1);
  return {moves:480,requests,patches:patches.length,scaleWrites:patches.filter(p=>p.zoomTicks||p.zoomShortcuts).length,jsonBytes:patches.reduce((n,p)=>n+Buffer.byteLength(JSON.stringify(p)),0)};
}
function trial(mode,at=0,online=false,iosIdle=false){
 const cleanup=[],f=S.host({mock,after:fn=>cleanup.push(fn)});
 const {CameraBuffer}=S.cameraModule();
 let updates=0,peakBytes=0,before=false,after=false,expired=false;
 const e=new CameraBuffer(f.camera,f.canvas,mode,(event,selection)=>{
   updates++;
   if(event==='expired')expired=true;
   if(event==='burst'){
     before=selection.some(p=>p.at<=at+10000);
     after=selection.some(p=>p.at>at+10000);
   }
 },()=>{},v=>f.errors.push(v),()=>false,{paced:true,online:()=>online,onlineDelay:()=>online?250:null,idleNoFrame:iosIdle});
 try{
   e.start();
   for(let step=0;step<60;step++){
     if(at&&step*1000===at)assert.ok(e.trigger());
     f.setScene(step);f.pump(1000);peakBytes=Math.max(peakBytes,e.policy.bytes);
   }
   f.tick(1);
   if(mode==='quick')assert.ok(expired);
   if(mode==='wait'&&at&&!iosIdle)assert.ok(before&&after);
   assert.deepEqual(f.errors,[]);
   e.stop();
   assert.equal(e.policy.bytes,0);assert.equal(f.isActive(),false);
   return {mode,triggerAtMs:at||null,online,iosIdle,nativeCallbacks:f.delivered,localCanvasWrites:f.puts.length,updates,peakSampledFrames:peakBytes/100,before,after,expired};
 }finally{e.stop();mock.timers.reset();}
}
console.log(JSON.stringify({version:require(path.join(dir,'package.json')).version,
  scope:'Controlled 30 Hz source, 60 virtual seconds per case, 100-byte mock JPEGs. Zoom uses immediate native acknowledgements. JSON payload sizes exclude protocol overhead. This does not measure phone FPS, temperatures or power.',
  drag:drag(),cases:[trial('quick'),trial('quick',5000),trial('wait'),trial('wait',5000),trial('quick',5000,true),trial('wait',0,false,true)]},null,2));
