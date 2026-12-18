// From the client root, after npm run verify. Synthetic pixels at the replay encoder's output dimensions.
// Uses the actual JPEG codec and capture policy. No camera, worker bridge, resizing, inference or uploads.
const {CaptureWindow,CAPTURE_LIMITS,frameQuality}=require(process.cwd()+'/.test-build/services/capture-window.js');
const {encodeRgbaToJpeg}=require(process.cwd()+'/miniprogram/workers/jpeg-encoder.js');
const assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
function run(mode,ms,shutterEvery,noise){
 const width=384,height=288,c=new CaptureWindow(mode,0);
 let seed=324267,peak=0,total=0,largest=0,afterTrigger=0,both=0;
 const times=[];
 for(let at=0;at<ms;at+=100){
  if(c.tick(at)==='burst'){
   const chosen=c.selected().map(f=>f.at);
   if(chosen.some(x=>x<=at-5000)&&chosen.some(x=>x>at-5000))both++;
   c.discardSelected();
  }
  if(shutterEvery&&at&&at%shutterEvery===0&&(mode==='wait'||!afterTrigger)){c.trigger(at);afterTrigger++}
  if(!c.due(at))continue;
  const data=new Uint8Array(width*height*4);
  for(let p=0;p<data.length;p+=4){
   const t=(p/4+at)%width,light=(p/4/width|0)%160;
   for(let k=0;k<3;k++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    data[p+k]=noise?seed>>>24:Math.min(255,(light+(t*(k+1)%82)+(seed>>>28)));
   }
   data[p+3]=255;
  }
  const q=frameQuality(data.buffer,width,height),start=performance.now();
  const image=encodeRgbaToJpeg(data,width,height,.72);
  times.push(performance.now()-start);
  c.markSample(at);c.add({id:String(at),at,width,height,image,...q});
  peak=Math.max(peak,c.bytes);largest=Math.max(largest,image.byteLength);total+=image.byteLength;
  assert(c.bytes<=CAPTURE_LIMITS.bytes);
 }
 if(mode==='quick')assert.equal(c.tick(ms),'expired');
 const final=c.bytes;c.clear();assert.equal(c.bytes,0);
 assert.equal(both,mode==='wait'?afterTrigger:0);
 times.sort((a,b)=>a-b);
 return {mode,synthetic:noise?'noise':'textured gradient',seconds:ms/1000,intervalMs:shutterEvery,presses:afterTrigger,burstsWithBothSides:both,samples:times.length,totalEncodedBytes:total,largestFrameBytes:largest,peakReplayBytes:peak,finalReplayBytes:final,afterClearBytes:c.bytes,hostP95CodecMs:+times[Math.floor(times.length*.95)].toFixed(2)};
}
console.log(JSON.stringify([run('quick',60000,0,false),run('quick',60000,5000,false),run('wait',300000,0,false),run('wait',300000,15000,true)],null,2));