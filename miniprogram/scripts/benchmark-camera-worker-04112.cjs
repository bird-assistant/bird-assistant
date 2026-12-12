// Real Node worker transport and the shipped encoder; not phone preview FPS.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{Worker}=require('node:worker_threads'),{performance}=require('node:perf_hooks');
const codec=path.resolve(__dirname,'../miniprogram/workers/jpeg-encoder.js'),{encodeRgbaToJpeg}=require(codec);
const dir=path.resolve(process.argv[2]||'.test-output/camera-worker-04112');fs.mkdirSync(dir,{recursive:true});
function rgba(w,h){const p=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;p[i]=Math.round(x/(w-1)*255);p[i+1]=Math.round(y/(h-1)*255);p[i+2]=(x^y)&255;p[i+3]=255;}return p;}
async function run(){
 const cases=[[640,480],[1280,720],[720,1280],[1920,1080]],images=cases.map(([w,h])=>({w,h,p:rgba(w,h)})),rounds=2;
 const baseline=[];let ticks=0;const beat=setInterval(()=>ticks++,2);let start=performance.now();
 for(let r=0;r<rounds;r++)for(const image of images)baseline.push(Buffer.from(encodeRgbaToJpeg(image.p,image.w,image.h,.90)));
 const inlineMs=performance.now()-start,inlineTicks=ticks;
 const worker=new Worker(`const {parentPort,workerData}=require('node:worker_threads');global.worker={onMessage:fn=>parentPort.on('message',fn),postMessage:(msg,tr)=>parentPort.postMessage(msg,tr)};require(workerData);`,{eval:true,workerData:codec});
 let total=0,identical=0,peakInputBytes=0;start=performance.now();ticks=0;
 try{for(let r=0;r<rounds;r++)for(const image of images){const buffer=image.p.buffer.slice(0);peakInputBytes=Math.max(peakInputBytes,buffer.byteLength);const reply=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('worker deadline')),15000);worker.once('message',msg=>{clearTimeout(timer);worker.off('error',reject);resolve(msg);});worker.once('error',reject);worker.postMessage({type:'encode',id:total,width:image.w,height:image.h,quality:.90,rgba:buffer},[buffer]);});assert.equal(reply.ok,true,reply.error);assert.equal(reply.id,total);assert.equal(reply.width,image.w);assert.equal(reply.height,image.h);assert.equal(buffer.byteLength,0);const jpeg=Buffer.from(reply.jpeg);assert.deepEqual(jpeg,baseline[total]);identical++;fs.writeFileSync(path.join(dir,'frame-'+total+'.jpg'),jpeg);total++;}}
 finally{await worker.terminate();clearInterval(beat);}
 const report={scope:'Real Node background worker/transfer with shipped JPEG encoder. Host elapsed time/heartbeat, not native FPS or device thermals.',frames:total,quality:.90,cases,byteIdenticalPairs:identical,inlineMs:Math.round(inlineMs),inlineHeartbeatTicks:inlineTicks,workerMs:Math.round(performance.now()-start),workerHeartbeatTicks:ticks,maxInFlight:1,peakInputBytes};
 assert.ok(ticks>0);assert.equal(identical,cases.length*rounds);fs.writeFileSync(path.join(dir,'pressure.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
