// Controller/bridge workload in Node. This cannot measure native WeChat FPS.
const {performance}=require('node:perf_hooks'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {setup,studio,localPlayer,journal,input,tap,build,H}=require('../tests/helpers/media-area-04107.cjs');
const quantile=(v,q)=>v.slice().sort((a,b)=>a-b)[Math.min(v.length-1,Math.floor(v.length*q))];
async function main(){
 const typing=[];
 for(let run=0;run<5;run++){
  const e=setup(),p=studio(e),latency=[];let writes=0;const write=e.fs.writeFileSync;e.fs.writeFileSync=(...v)=>{writes++;return write(...v);};
  for(let i=1;i<=1000;i++){const t=performance.now();p.change(input('测'.repeat(i)));latency.push(performance.now()-t);}
  const bridgeBytes=p.patches.reduce((n,v)=>n+Buffer.byteLength(JSON.stringify(v)),0),duringWrites=writes,paintCount=p.patches.filter(v=>'items'in v).length;
  await new Promise(resolve=>setTimeout(resolve,230));
  assert.equal(build('field/services/media-studio').readStudio(H.OWNER).body,'测'.repeat(1000));
  typing.push({edits:1000,bridgePatches:p.patches.length,fullAttachmentRepaints:paintCount,serializedPatchBytes:bridgeBytes,duringInputWrites:duringWrites,afterDebounceWrites:writes,p50Ms:quantile(latency,.5),p95Ms:quantile(latency,.95),maxMs:Math.max(...latency)});p.detach();
 }
 const e=setup(),a=localPlayer(e),b=journal(e),latency=[];let stalePatches=0;
 for(let i=0;i<1000;i++){
  const began=performance.now();await a.play();const old=e.audio.at(-1);old.currentTime=1;old.callbacks.time();b.toggle();
  const at=a.patches.length;old.currentTime=99;old.callbacks.time();old.callbacks.error();old.callbacks.end();stalePatches+=a.patches.length-at;
  b.seek({...tap({session:b.data.videoSession}),detail:{value:i%1001}});b.hide();b.show();latency.push(performance.now()-began);
 }
 a.detach();b.detach();const live=e.audio.filter(v=>v.destroys===0).length;
 const data={kind:'Node production-controller workload; virtual wx bridge/audio contexts',build:process.env.BIRD_MEDIA_AREA_BUILD?'0.4.106 baseline':'0.4.107 candidate',typing,playback:{cycles:1000,createdContexts:e.audio.length,destroyedContexts:e.audio.reduce((n,v)=>n+v.destroys,0),remainingContexts:live,staleCallbackPatches:stalePatches,p50Ms:quantile(latency,.5),p95Ms:quantile(latency,.95),maxMs:Math.max(...latency)},limits:'Host timings and virtual bridge bytes only. No phone, native FPS, thermal, microphone or provider accuracy claim.'};
 if(!process.env.BIRD_MEDIA_AREA_BUILD){assert.equal(live,0);assert.equal(stalePatches,0);assert.ok(typing.every(v=>v.fullAttachmentRepaints===0&&v.duringInputWrites===0));}
 const out=process.argv[2];if(out)fs.writeFileSync(out,JSON.stringify(data,null,2));console.log(JSON.stringify(data));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
