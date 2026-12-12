import {encodeCameraFrame,cameraEncoding,EncodedCameraFrame,warmCameraEncoder} from './canvas-readback';
import {BufferedFrame,CAPTURE_LIMITS,CaptureMode,CaptureWindow,frameQuality} from './capture-window';

/** One native listener shared by sparse local replay and optional online detection. */
export class CameraBuffer {
  readonly policy:CaptureWindow;
  private listener?:WechatMiniprogram.CameraFrameListener;
  private timer?:ReturnType<typeof setInterval>;
  private stopped=false;
  private sequence=0;
  private slowUntil=0;
  private lastEncoded=-Infinity;
  private lastArrival=0;
  private listening=false;private stoppingListener=false;private nextReadAt=0;private listenerEpoch=0;
  private pumpTimer?:ReturnType<typeof setTimeout>;private listenerDeadline?:ReturnType<typeof setTimeout>;
  private stats={received:0,blocked:0,samples:0,worker:0,native:0,fallback:0,nativeStarts:0,nativeStops:0,lateCallbacks:0,maxPrepareMs:0,maxEncodeMs:0,maxCallbackMs:0,maxGapMs:0};
  constructor(private camera:WechatMiniprogram.CameraContext,private canvas:WechatMiniprogram.Canvas,mode:CaptureMode,
    private update:(kind:'tick'|'burst'|'expired',frames:BufferedFrame[],remaining:number)=>void,
    private raw:(frame:WechatMiniprogram.OnCameraFrameCallbackResult)=>EncodedCameraFrame|Promise<EncodedCameraFrame|undefined>|void,private failed:(message:string)=>void,private blocked:()=>boolean=()=>false,
    private sampling:{paced?:boolean;online?:()=>boolean;onlineDelay?:()=>number|null}={}){this.policy=new CaptureWindow(mode,Date.now());}
  start(){
    if(this.stopped||this.listener)return;
    try{
      warmCameraEncoder();
      this.listener=this.camera.onCameraFrame(frame=>this.frame(frame));
      this.listen();
      if(this.stopped)return;
      this.timer=setInterval(()=>{const now=Date.now(),event=this.policy.tick(now);this.update(event||'tick',this.policy.selected(),this.policy.remaining(now));if(event==='expired')this.stop(false);},250);
    }catch{this.fail('此设备暂不支持片段取样；原图快门和相册导入仍可使用。');}
  }
  trigger(){const accepted=!this.stopped&&this.policy.trigger(Date.now());if(accepted&&this.policy.bursting)this.wake();return accepted;}
  /** The production Page opts into native pacing; continuous hosts remain supported. */
  wake(){if(this.stopped||!this.sampling.paced)return;this.nextReadAt=Date.now();if(!this.listening&&!this.stoppingListener)this.scheduleRead();}
  private scheduleRead(){
    if(this.stopped||!this.sampling.paced)return;
    if(this.pumpTimer)clearTimeout(this.pumpTimer);
    this.pumpTimer=setTimeout(()=>{this.pumpTimer=undefined;this.listen();},Math.max(0,this.nextReadAt-Date.now()));
  }
  private listen(){
    if(this.stopped||!this.listener||this.listening||this.stoppingListener)return;
    if(this.sampling.paced&&this.blocked()){this.nextReadAt=Date.now()+250;this.scheduleRead();return;}
    this.listening=true;this.stats.nativeStarts++;const epoch=++this.listenerEpoch;
    const failed=()=>{if(epoch===this.listenerEpoch&&this.listening&&!this.stoppingListener)this.fail('此设备暂不支持片段取样；原图快门和相册导入仍可使用。');};
    try{
      if(this.sampling.paced)this.listenerDeadline=setTimeout(()=>this.fail('相机片段暂未返回；原图快门和相册导入仍可使用。'),4000);
      const started=this.listener.start({fail:failed}) as unknown as {catch?:(failed:()=>void)=>unknown}|undefined;
      started?.catch?.(failed);
    }catch{failed();}
  }
  private restListener(at:number){
    this.listening=false;this.stoppingListener=true;this.listenerEpoch++;if(this.listenerDeadline)clearTimeout(this.listenerDeadline);
    const local=this.policy.bursting?200:this.policy.mode==='wait'?500:1000;
    const online=this.sampling.onlineDelay?.(),delay=this.sampling.online?.()?(online==null?250:Number.isFinite(online)?Math.max(250,online):Infinity):Infinity;
    this.nextReadAt=at+Math.min(local,delay);
    let settled=false;const done=()=>{if(settled)return;settled=true;if(this.listenerDeadline)clearTimeout(this.listenerDeadline);this.listenerDeadline=undefined;this.stoppingListener=false;if(!this.stopped)this.scheduleRead();};
    const failed=()=>{if(settled||this.stopped)return;settled=true;this.stoppingListener=false;this.listening=true;this.fail('片段取样暂不可用；原图快门和相册导入仍可使用。');};
    this.listenerDeadline=setTimeout(failed,4000);this.stats.nativeStops++;
    try{const result=this.listener?.stop({success:done,fail:failed}) as unknown as {then?:(ok:()=>void,fail:()=>void)=>unknown}|undefined;result?.then?.(done,failed);}catch{failed();}
  }
  private frame(frame:WechatMiniprogram.OnCameraFrameCallbackResult){
    if(this.stopped)return;const started=Date.now();this.stats.received++;
    if(this.sampling.paced&&(!this.listening||this.stoppingListener)){this.stats.lateCallbacks++;return;}
    if(this.lastArrival)this.stats.maxGapMs=Math.max(this.stats.maxGapMs,started-this.lastArrival);this.lastArrival=started;
    if(this.sampling.paced)this.restListener(started);
    if(!this.stopped)try{this.consume(frame);}finally{this.stats.maxCallbackMs=Math.max(this.stats.maxCallbackMs,Date.now()-started);}
  }
  private consume(frame:WechatMiniprogram.OnCameraFrameCallbackResult){
    if(this.blocked()){this.stats.blocked++;return;}
    // Online transport applies its own backpressure, independent of local replay retention.
    const now=Date.now(),shared=this.raw(frame);
    if(!this.policy.due(now)||!shared&&cameraEncoding(this.canvas)||now<this.slowUntil&&now-this.lastEncoded<1000)return;
    this.policy.markSample(now);this.lastEncoded=now;
    const width=Math.floor(frame.width),height=Math.floor(frame.height);
    if(!(width>1&&height>1)||width*height>2*1024*1024||frame.data.byteLength!==width*height*4)return;
    try{
      const quality=frameQuality(frame.data,width,height);if(quality.score<=0)return;
      const accept=(value:EncodedCameraFrame|undefined)=>{if(this.stopped||!value)return;this.stats.samples++;if(value.encoder==='worker-jpeg')this.stats.worker++;else if(value.native===true)this.stats.native++;if(value.native===false)this.stats.fallback++;this.stats.maxPrepareMs=Math.max(this.stats.maxPrepareMs,value.prepareMs||0);this.stats.maxEncodeMs=Math.max(this.stats.maxEncodeMs,value.encodeMs||0);if(value.image.byteLength<=CAPTURE_LIMITS.frameBytes)this.policy.add({id:'buffer-'+now+'-'+(++this.sequence),at:now,...value,...quality});if(!shared&&(value.prepareMs??value.encodeMs??0)>100)this.slowUntil=Date.now()+2000;};
      if(shared){if(shared instanceof Promise)void shared.then(value=>{if(value?.width===width&&value.height===height)accept(value);},()=>{});else if(shared.width===width&&shared.height===height)accept(shared);return;}
      const encoded=encodeCameraFrame(this.canvas,frame,.72,384,()=>!this.stopped);if(encoded instanceof Promise)void encoded.then(accept,()=>{if(!this.stopped)this.fail('片段取样暂不可用，原图快门和已有照片仍保留。');});else accept(encoded);
    }catch{this.fail('片段取样暂不可用，原图快门和已有照片仍保留。');}
  }
  private fail(message:string){if(this.stopped)return;this.stop();this.failed(message);}
  stop(clear=true){
    const active=!this.stopped;this.stopped=true;this.listenerEpoch++;if(this.timer)clearInterval(this.timer);this.timer=undefined;
    if(this.pumpTimer)clearTimeout(this.pumpTimer);if(this.listenerDeadline)clearTimeout(this.listenerDeadline);this.pumpTimer=undefined;this.listenerDeadline=undefined;
    if(active&&this.listener&&(!this.sampling.paced||this.listening)&&!this.stoppingListener)try{this.stats.nativeStops++;const stopped=this.listener.stop({fail:()=>{}}) as unknown as {catch?:(failed:()=>void)=>unknown}|undefined;stopped?.catch?.(()=>{});}catch{}
    this.listener=undefined;this.listening=false;
    if(active&&this.stats.received)try{wx.setStorageSync?.('bird-assistant.camera-buffer-diagnostic.v1',{at:new Date().toISOString(),mode:this.policy.mode,paced:!!this.sampling.paced,...this.stats});}catch{}
    if(clear)this.policy.clear();
  }
}
