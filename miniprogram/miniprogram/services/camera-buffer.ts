import {encodeCameraFrame,cameraEncoding,EncodedCameraFrame,warmCameraEncoder} from './canvas-readback';
import {BufferedFrame,CAPTURE_LIMITS,CaptureMode,CaptureWindow,frameQuality} from './capture-window';
type Thenable={catch?:(f:()=>void)=>unknown};
const callListener=(r:unknown,f:()=>void)=>{(r as Thenable|undefined)?.catch?.(f);};
export class CameraBuffer {
 readonly policy:CaptureWindow;
 private listener?:WechatMiniprogram.CameraFrameListener;
 private timer?:ReturnType<typeof setInterval>;
 private wakeTimer?:ReturnType<typeof setTimeout>;
 private listening=false;private stopped=false;private sequence=0;private slowUntil=0;private lastEncoded=-Infinity;private lastArrival=0;
 private stats={received:0,blocked:0,samples:0,native:0,fallback:0,paused:0,maxPrepareMs:0,maxEncodeMs:0,maxCallbackMs:0,maxGapMs:0};
 constructor(private camera:WechatMiniprogram.CameraContext,private canvas:WechatMiniprogram.Canvas,mode:CaptureMode,
  private update:(kind:'tick'|'burst'|'expired',frames:BufferedFrame[],remaining:number)=>void,
  private raw:(frame:WechatMiniprogram.OnCameraFrameCallbackResult)=>EncodedCameraFrame|Promise<EncodedCameraFrame|undefined>|void,private failed:(message:string)=>void,private blocked:()=>boolean=()=>false,private onlineDelay:()=>number|null=()=>null,private idleNoFrame=false){this.policy=new CaptureWindow(mode,Date.now());}
 start(){
  try{
   warmCameraEncoder();
   if(!this.stayIdle()){this.listener=this.camera.onCameraFrame(frame=>this.frame(frame));this.resume(true);}
   if(this.stopped)return;
   this.timer=setInterval(()=>{const n=Date.now(),e=this.policy.tick(n);this.update(e||'tick',this.policy.selected(),this.policy.remaining(n));if(e==='expired')this.stop(false);},250);
  }catch{this.fail('此设备暂不支持片段取样；原图快门和相册导入仍可使用。');}
 }
 private stayIdle(){return this.idleNoFrame&&this.onlineDelay()===null&&!this.policy.bursting;}
 trigger(){const ok=!this.stopped&&this.policy.trigger(Date.now());if(ok&&!this.stayIdle())this.wake();return ok;}
 wake(){
  if(this.stopped)return;
  if(this.wakeTimer){clearTimeout(this.wakeTimer);this.wakeTimer=undefined;}
  if(this.stayIdle()){if(this.listening&&this.listener){this.listening=false;try{callListener(this.listener.stop({fail:()=>{}}),()=>{});}catch{}}return;}
  if(!this.listener)try{this.listener=this.camera.onCameraFrame(frame=>this.frame(frame));}catch{return;}
  if(!this.blocked())this.resume(false);
 }
 private resume(fatal:boolean){
  if(this.stopped||this.listening||!this.listener)return;this.listening=true;
  const f=()=>{this.listening=false;if(fatal)this.fail('此设备暂不支持片段取样；原图快门和相册导入仍可使用。');};
  try{callListener(this.listener.start({fail:f}),f);}catch{f();}
 }
 private pause(ms:number){
  if(this.stopped||ms<200||!this.listener)return;
  if(this.listening){this.listening=false;this.stats.paused++;try{callListener(this.listener.stop({fail:()=>{}}),()=>{});}catch{}}
  if(this.wakeTimer){clearTimeout(this.wakeTimer);this.wakeTimer=undefined;}
  if(Number.isFinite(ms))this.wakeTimer=setTimeout(()=>{this.wakeTimer=undefined;this.resume(false);},Math.ceil(ms)+15);
 }
 private frame(f:WechatMiniprogram.OnCameraFrameCallbackResult){
  if(this.stopped)return;const s=Date.now();if(this.stats.received)this.stats.maxGapMs=Math.max(this.stats.maxGapMs,s-this.lastArrival);this.lastArrival=s;this.stats.received++;try{this.consume(f,s);}finally{this.stats.maxCallbackMs=Math.max(this.stats.maxCallbackMs,Date.now()-s);}
 }
 private consume(f:WechatMiniprogram.OnCameraFrameCallbackResult,now:number){
  if(this.blocked()){this.stats.blocked++;this.pause(400);return;}
  const due=this.policy.due(now),w=Math.floor(f.width),h=Math.floor(f.height);
  const preQ=due&&w>1&&h>1&&f.data.byteLength===w*h*4?frameQuality(f.data,w,h):null;
  const shared=this.raw(f),ow=this.onlineDelay();
  const local=this.policy.bursting?0:this.policy.mode==='wait'?500:this.stats.samples>=2?4000:1000;
  if(ow!==null&&!this.policy.bursting){if(shared&&due&&preQ&&preQ.score>0){this.policy.markSample(now);this.lastEncoded=now;this.retain(now,preQ,shared);}this.pause(ow);return;}
  if(!due||!shared&&cameraEncoding(this.canvas)||now<this.slowUntil&&now-this.lastEncoded<1000){this.pause(local>0?Math.max(200,local-(now-this.lastEncoded)):0);return;}
  this.policy.markSample(now);this.lastEncoded=now;
  if(shared){if(preQ&&preQ.score>0)this.retain(now,preQ,shared);this.pause(local);return;}
  if(!preQ||preQ.score<=0){this.pause(local);return;}
  try{
   this.pause(local);
   const acc=this.acc(now,preQ,false),enc=encodeCameraFrame(this.canvas,f,.72,384,()=>!this.stopped);
   if(enc instanceof Promise)void enc.then(acc,()=>{if(!this.stopped)this.fail('片段取样暂不可用，原图快门和已有照片仍保留。');});else acc(enc);
  }catch{this.fail('片段取样暂不可用，原图快门和已有照片仍保留。');}
 }
 private retain(now:number,q:{score:number;signature:number[]},shared:EncodedCameraFrame|Promise<EncodedCameraFrame|undefined>){const acc=this.acc(now,q,true);if(shared instanceof Promise)void shared.then(v=>{if(v)acc(v);},()=>{});else acc(shared);}
 private acc(now:number,q:{score:number;signature:number[]},shared:boolean){
  return (v:EncodedCameraFrame|undefined)=>{if(this.stopped||!v)return;this.stats.samples++;if(v.native===true)this.stats.native++;if(v.native===false)this.stats.fallback++;this.stats.maxPrepareMs=Math.max(this.stats.maxPrepareMs,v.prepareMs||0);this.stats.maxEncodeMs=Math.max(this.stats.maxEncodeMs,v.encodeMs||0);if(v.image.byteLength<=CAPTURE_LIMITS.frameBytes)this.policy.add({id:'buffer-'+now+'-'+(++this.sequence),at:now,...v,...q});if(!shared&&(v.prepareMs??v.encodeMs??0)>100)this.slowUntil=Date.now()+2000;};
 }
 private fail(m:string){if(this.stopped)return;this.stop();this.failed(m);}
 stop(clear=true){if(!this.stopped&&this.stats.received)try{wx.setStorageSync?.('bird-assistant.camera-buffer-diagnostic.v1',{at:new Date().toISOString(),mode:this.policy.mode,...this.stats});}catch{}this.stopped=true;if(this.timer)clearInterval(this.timer);this.timer=undefined;if(this.wakeTimer)clearTimeout(this.wakeTimer);this.wakeTimer=undefined;if(this.listening)try{callListener(this.listener?.stop({fail:()=>{}}),()=>{});}catch{}this.listening=false;this.listener=undefined;if(clear)this.policy.clear();}
}
