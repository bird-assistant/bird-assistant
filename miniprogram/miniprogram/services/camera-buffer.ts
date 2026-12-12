import {encodeCameraFrame,cameraEncoding,EncodedCameraFrame,warmCameraEncoder} from './canvas-readback';
import {BufferedFrame,CAPTURE_LIMITS,CaptureMode,CaptureWindow,frameQuality} from './capture-window';
export interface CameraSamplingOptions {paced?:boolean;online?:()=>boolean;onlineDelay?:()=>number|null;idleNoFrame?:boolean;}
type SamplingArg=CameraSamplingOptions|(()=>number|null);
type Thenable={catch?:(f:()=>void)=>unknown;then?:(ok:()=>void,f:()=>void)=>unknown};
export class CameraBuffer {
 readonly policy:CaptureWindow;
 private listener?:WechatMiniprogram.CameraFrameListener;
 private timer?:ReturnType<typeof setInterval>;
 private deadline?:ReturnType<typeof setTimeout>;
 private started=false;
 private pumpTimer?:ReturnType<typeof setTimeout>;
 private listenerDeadline?:ReturnType<typeof setTimeout>;
 private listening=false;private stoppingListener=false;private stopped=false;
 private nextReadAt=0;private listenerEpoch=0;private sequence=0;private slowUntil=0;private lastEncoded=-Infinity;private lastArrival=0;
 private readonly sampling:CameraSamplingOptions;
 private readonly simpleDuty:boolean;
 private stats={received:0,blocked:0,samples:0,worker:0,native:0,fallback:0,nativeStarts:0,nativeStops:0,lateCallbacks:0,maxPrepareMs:0,maxEncodeMs:0,maxCallbackMs:0,maxGapMs:0};
 constructor(private camera:WechatMiniprogram.CameraContext,private canvas:WechatMiniprogram.Canvas,mode:CaptureMode,
  private update:(kind:'tick'|'burst'|'expired',frames:BufferedFrame[],remaining:number)=>void,
  private raw:(frame:WechatMiniprogram.OnCameraFrameCallbackResult)=>EncodedCameraFrame|Promise<EncodedCameraFrame|undefined>|void,private failed:(message:string)=>void,private blocked:()=>boolean=()=>false,
  sampling:SamplingArg={},idleNoFrame=false){
  this.policy=new CaptureWindow(mode,Date.now());
  this.simpleDuty=typeof sampling==='function';
  this.sampling=typeof sampling==='function'?{paced:true,online:()=>sampling()!==null,onlineDelay:sampling,idleNoFrame}:{...sampling,idleNoFrame:sampling.idleNoFrame??idleNoFrame};
 }
 private stayIdle(){
  return (!this.policy.needsLocalFrames||!!this.sampling.idleNoFrame&&!this.policy.bursting)&&!this.sampling.online?.();
 }
 private clock(){
  if(this.stopped)return;
  const now=Date.now(),event=this.policy.tick(now);
  this.update(event||'tick',this.policy.selected(),this.policy.remaining(now));
  if(event==='expired'){this.stop(false);return;}
  if(this.stopped||!this.sampling.paced||this.simpleDuty)return;
  if(event==='burst'&&this.stayIdle())this.wake();
  this.armDeadline();
 }
 private armDeadline(){
  if(this.deadline)clearTimeout(this.deadline);
  const end=this.policy.tapTime!==undefined?this.policy.tapTime+CAPTURE_LIMITS.burstMs:
    this.policy.mode==='quick'&&!this.policy.expired?this.policy.started+CAPTURE_LIMITS.quickMs:0;
  if(end){
   const left=Math.max(1,end-Date.now());
   const delay=this.policy.bursting?(left%1000||1000):left;
   this.deadline=setTimeout(()=>{this.deadline=undefined;this.clock();},delay);
  }
 }
 start(){
  if(this.stopped||this.started)return;
  this.started=true;
  try{
   if(!this.stayIdle()){
    warmCameraEncoder();
    this.listener=this.camera.onCameraFrame(frame=>this.frame(frame));this.listen();
   }
   if(this.stopped)return;
   // Production: no idle Wait clock, one Quick expiry and one tick per
   // visible countdown second in the five-second Wait burst.
   if(this.sampling.paced&&!this.simpleDuty)this.armDeadline();
   else this.timer=setInterval(()=>this.clock(),250);
  }catch{this.fail('此设备暂不支持片段取样；原图快门和相册导入仍可使用。');}
 }
 trigger(){
  const ok=!this.stopped&&this.policy.trigger(Date.now());
  if(ok){
   if(this.policy.bursting&&this.sampling.paced&&!this.simpleDuty)this.armDeadline();
   if(this.policy.bursting||this.stayIdle())this.wake();
  }
  return ok;
 }
 wake(){
  if(this.stopped)return;
  if(this.stayIdle()){
   if(this.stoppingListener)return; // retain the outstanding stop watchdog
   if(this.listening&&this.listener&&this.sampling.paced&&!this.simpleDuty){
    this.restListener(Date.now(),Infinity);return;
   }
   if(this.pumpTimer){clearTimeout(this.pumpTimer);this.pumpTimer=undefined;}
   if(this.listenerDeadline){clearTimeout(this.listenerDeadline);this.listenerDeadline=undefined;}
   if(this.listening&&this.listener&&!this.stoppingListener){this.listening=false;this.listenerEpoch++;try{this.stats.nativeStops++;(this.listener.stop({fail:()=>{}}) as unknown as Thenable|undefined)?.catch?.(()=>{});}catch{}}
   return;
  }
  if(!this.listener){try{warmCameraEncoder();this.listener=this.camera.onCameraFrame(frame=>this.frame(frame));}catch{return;}}
  if(!this.sampling.paced){if(!this.listening)this.listen();return;}
  if(this.pumpTimer){clearTimeout(this.pumpTimer);this.pumpTimer=undefined;}
  this.nextReadAt=Date.now();
  if(this.simpleDuty){if(!this.listening&&!this.blocked())this.listen();return;}
  if(!this.listening&&!this.stoppingListener)this.scheduleRead();
 }
 private scheduleRead(){
  if(this.stopped||!this.sampling.paced||this.stayIdle())return;
  if(this.pumpTimer)clearTimeout(this.pumpTimer);
  const wait=this.nextReadAt-Date.now();
  if(!Number.isFinite(wait))return;
  this.pumpTimer=setTimeout(()=>{this.pumpTimer=undefined;this.listen();},Math.max(0,wait));
 }
 private listen(){
  if(this.stopped||!this.listener||this.listening||this.stoppingListener||this.stayIdle())return;
  if(this.sampling.paced&&this.blocked()){this.nextReadAt=Date.now()+250;this.scheduleRead();return;}
  this.listening=true;this.stats.nativeStarts++;const epoch=++this.listenerEpoch;
  const failed=()=>{if(epoch===this.listenerEpoch&&this.listening&&!this.stoppingListener)this.fail('此设备暂不支持片段取样；原图快门和相册导入仍可使用。');};
  try{
   if(this.sampling.paced&&!this.simpleDuty)this.listenerDeadline=setTimeout(()=>this.fail('相机片段暂未返回；原图快门和相册导入仍可使用。'),4000);
   const started=this.listener.start({fail:failed}) as unknown as Thenable|undefined;
   started?.catch?.(failed);
  }catch{failed();}
 }
 private restListener(at:number,delayMs:number){
  if(this.simpleDuty){
   if(delayMs<200)return;
   if(this.listening){this.listening=false;this.stats.nativeStops++;try{(this.listener?.stop({fail:()=>{}}) as unknown as Thenable|undefined)?.catch?.(()=>{});}catch{}}
   if(this.pumpTimer){clearTimeout(this.pumpTimer);this.pumpTimer=undefined;}
   if(Number.isFinite(delayMs))this.pumpTimer=setTimeout(()=>{this.pumpTimer=undefined;this.listen();},Math.ceil(delayMs)+15);
   return;
  }
  this.listening=false;this.stoppingListener=true;this.listenerEpoch++;if(this.listenerDeadline)clearTimeout(this.listenerDeadline);
  this.nextReadAt=Number.isFinite(delayMs)?at+delayMs:Infinity;
  let settled=false;const done=()=>{if(settled)return;settled=true;if(this.listenerDeadline)clearTimeout(this.listenerDeadline);this.listenerDeadline=undefined;this.stoppingListener=false;if(!this.stopped)this.scheduleRead();};
  const failed=()=>{if(settled||this.stopped)return;settled=true;this.stoppingListener=false;this.listening=true;this.fail('片段取样暂不可用；原图快门和相册导入仍可使用。');};
  this.listenerDeadline=setTimeout(failed,4000);this.stats.nativeStops++;
  try{const res=this.listener?.stop({success:done,fail:failed}) as unknown as Thenable|undefined;res?.then?.(done,failed);}catch{failed();}
 }
 private frame(f:WechatMiniprogram.OnCameraFrameCallbackResult){
  if(this.stopped)return;const s=Date.now();this.stats.received++;
  if(this.sampling.paced&&!this.simpleDuty&&(!this.listening||this.stoppingListener)){this.stats.lateCallbacks++;return;}
  if(this.lastArrival)this.stats.maxGapMs=Math.max(this.stats.maxGapMs,s-this.lastArrival);this.lastArrival=s;
  if(this.sampling.paced&&!this.simpleDuty){
   const local=this.policy.bursting?200:this.policy.mode==='wait'?500:1000;
   const od=this.sampling.onlineDelay?.(),onlineOn=!!this.sampling.online?.();
   const delay=onlineOn?(od==null?250:Number.isFinite(od)?Math.max(250,od):Infinity):Infinity;
   const nextDelay=onlineOn&&!this.policy.bursting&&od!==undefined?delay:Math.min(local,delay);
   this.restListener(s,nextDelay);
  }
  if(!this.stopped)try{this.consume(f,s);}finally{this.stats.maxCallbackMs=Math.max(this.stats.maxCallbackMs,Date.now()-s);}
 }
 private consume(f:WechatMiniprogram.OnCameraFrameCallbackResult,now:number){
  if(this.blocked()){this.stats.blocked++;if(this.simpleDuty)this.restListener(now,400);return;}
  const shared=this.raw(f),due=this.policy.due(now),w=Math.floor(f.width),h=Math.floor(f.height);
  if(this.simpleDuty){
   const ow=this.sampling.onlineDelay?.()??null,local=this.policy.bursting?0:this.policy.mode==='wait'?500:this.stats.samples>=2?4000:1000;
   const preQ=due&&w>1&&h>1&&f.data.byteLength===w*h*4?frameQuality(f.data,w,h):null;
   if(ow!==null&&!this.policy.bursting){if(shared&&due&&preQ&&preQ.score>0){this.policy.markSample(now);this.lastEncoded=now;this.retain(now,preQ,shared,w,h);}this.restListener(now,ow);return;}
   if(!due||!shared&&cameraEncoding(this.canvas)||now<this.slowUntil&&now-this.lastEncoded<1000){this.restListener(now,local>0?Math.max(200,local-(now-this.lastEncoded)):0);return;}
   this.policy.markSample(now);this.lastEncoded=now;
   if(shared){if(preQ&&preQ.score>0)this.retain(now,preQ,shared,w,h);this.restListener(now,local);return;}
   if(!preQ||preQ.score<=0){this.restListener(now,local);return;}
   try{this.restListener(now,local);const enc=encodeCameraFrame(this.canvas,f,.72,384,()=>!this.stopped&&this.policy.needsLocalFrames),acc=this.acc(now,preQ,false);if(enc instanceof Promise)void enc.then(acc,()=>{if(!this.stopped&&this.policy.needsLocalFrames)this.fail('片段取样暂不可用，原图快门和已有照片仍保留。');});else acc(enc);}
   catch{this.fail('片段取样暂不可用，原图快门和已有照片仍保留。');}
   return;
  }
  if(!due||!shared&&cameraEncoding(this.canvas)||now<this.slowUntil&&now-this.lastEncoded<1000)return;
  this.policy.markSample(now);this.lastEncoded=now;
  if(!(w>1&&h>1)||w*h>2*1024*1024||f.data.byteLength!==w*h*4)return;
  try{
   const q=frameQuality(f.data,w,h);if(q.score<=0)return;
   if(shared){this.retain(now,q,shared,w,h);return;}
   const enc=encodeCameraFrame(this.canvas,f,.72,384,()=>!this.stopped&&this.policy.needsLocalFrames),acc=this.acc(now,q,false);
   if(enc instanceof Promise)void enc.then(acc,()=>{if(!this.stopped&&this.policy.needsLocalFrames)this.fail('片段取样暂不可用，原图快门和已有照片仍保留。');});else acc(enc);
  }catch{this.fail('片段取样暂不可用，原图快门和已有照片仍保留。');}
 }
 private retain(now:number,q:{score:number;signature:number[]},shared:EncodedCameraFrame|Promise<EncodedCameraFrame|undefined>,w:number,h:number){
  const acc=this.acc(now,q,true);
  const ok=(v:EncodedCameraFrame|undefined)=>{if(v&&(this.simpleDuty||v.width===w&&v.height===h))acc(v);};
  if(shared instanceof Promise)void shared.then(ok,()=>{});else ok(shared);
 }
 private acc(now:number,q:{score:number;signature:number[]},shared:boolean){
  return (v:EncodedCameraFrame|undefined)=>{if(this.stopped||!this.policy.needsLocalFrames||!v)return;this.stats.samples++;if(v.encoder==='worker-jpeg')this.stats.worker++;else if(v.native===true)this.stats.native++;if(v.native===false)this.stats.fallback++;this.stats.maxPrepareMs=Math.max(this.stats.maxPrepareMs,v.prepareMs||0);this.stats.maxEncodeMs=Math.max(this.stats.maxEncodeMs,v.encodeMs||0);if(v.image.byteLength<=CAPTURE_LIMITS.frameBytes)this.policy.add({id:'buffer-'+now+'-'+(++this.sequence),at:now,...v,...q});if(!shared&&(v.prepareMs??v.encodeMs??0)>100)this.slowUntil=Date.now()+2000;};
 }
 private fail(m:string){if(this.stopped)return;this.stop();this.failed(m);}
 stop(clear=true){
  const active=!this.stopped;this.stopped=true;this.listenerEpoch++;if(this.timer)clearInterval(this.timer);this.timer=undefined;
  if(this.deadline)clearTimeout(this.deadline);this.deadline=undefined;
  if(this.pumpTimer)clearTimeout(this.pumpTimer);if(this.listenerDeadline)clearTimeout(this.listenerDeadline);this.pumpTimer=undefined;this.listenerDeadline=undefined;
  if(active&&this.listener&&(!this.sampling.paced||this.listening)&&!this.stoppingListener)try{this.stats.nativeStops++;(this.listener.stop({fail:()=>{}}) as unknown as Thenable|undefined)?.catch?.(()=>{});}catch{}
  this.listener=undefined;this.listening=false;
  if(active&&this.stats.received)try{wx.setStorageSync?.('bird-assistant.camera-buffer-diagnostic.v1',{at:new Date().toISOString(),mode:this.policy.mode,paced:!!this.sampling.paced,...this.stats});}catch{}
  if(clear)this.policy.clear();
 }
}
