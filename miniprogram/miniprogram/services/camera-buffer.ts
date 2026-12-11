import {encodeCameraFrame,cameraEncoding,EncodedCameraFrame} from './canvas-readback';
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
  private stats={received:0,blocked:0,samples:0,native:0,fallback:0,maxPrepareMs:0,maxEncodeMs:0,maxCallbackMs:0,maxGapMs:0};
  constructor(private camera:WechatMiniprogram.CameraContext,private canvas:WechatMiniprogram.Canvas,mode:CaptureMode,
    private update:(kind:'tick'|'burst'|'expired',frames:BufferedFrame[],remaining:number)=>void,
    private raw:(frame:WechatMiniprogram.OnCameraFrameCallbackResult)=>EncodedCameraFrame|Promise<EncodedCameraFrame|undefined>|void,private failed:(message:string)=>void,private blocked:()=>boolean=()=>false){this.policy=new CaptureWindow(mode,Date.now());}
  start(){
    try{
      this.listener=this.camera.onCameraFrame(frame=>this.frame(frame));
      const started=this.listener.start({fail:()=>this.fail('此设备暂不支持片段取样；原图快门和相册导入仍可使用。')}) as unknown as {catch?:(failed:()=>void)=>unknown}|undefined;
      started?.catch?.(()=>this.fail('此设备暂不支持片段取样；原图快门和相册导入仍可使用。'));
      if(this.stopped)return;
      this.timer=setInterval(()=>{const now=Date.now(),event=this.policy.tick(now);this.update(event||'tick',this.policy.selected(),this.policy.remaining(now));if(event==='expired')this.stop(false);},250);
    }catch{this.fail('此设备暂不支持片段取样；原图快门和相册导入仍可使用。');}
  }
  trigger(){return !this.stopped&&this.policy.trigger(Date.now());}
  private frame(frame:WechatMiniprogram.OnCameraFrameCallbackResult){
    if(this.stopped)return;const started=Date.now();if(this.stats.received)this.stats.maxGapMs=Math.max(this.stats.maxGapMs,started-this.lastArrival);this.lastArrival=started;this.stats.received++;try{this.consume(frame);}finally{this.stats.maxCallbackMs=Math.max(this.stats.maxCallbackMs,Date.now()-started);}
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
      const accept=(value:EncodedCameraFrame|undefined)=>{if(this.stopped||!value)return;this.stats.samples++;if(value.native===true)this.stats.native++;if(value.native===false)this.stats.fallback++;this.stats.maxPrepareMs=Math.max(this.stats.maxPrepareMs,value.prepareMs||0);this.stats.maxEncodeMs=Math.max(this.stats.maxEncodeMs,value.encodeMs||0);if(value.image.byteLength<=CAPTURE_LIMITS.frameBytes)this.policy.add({id:'buffer-'+now+'-'+(++this.sequence),at:now,...value,...quality});if(!shared&&(value.prepareMs??value.encodeMs??0)>100)this.slowUntil=Date.now()+2000;};
      if(shared){if(shared instanceof Promise)void shared.then(value=>{if(value?.width===width&&value.height===height)accept(value);},()=>{});else if(shared.width===width&&shared.height===height)accept(shared);return;}
      const encoded=encodeCameraFrame(this.canvas,frame,.72,384,()=>!this.stopped);if(encoded instanceof Promise)void encoded.then(accept,()=>{if(!this.stopped)this.fail('片段取样暂不可用，原图快门和已有照片仍保留。');});else accept(encoded);
    }catch{this.fail('片段取样暂不可用，原图快门和已有照片仍保留。');}
  }
  private fail(message:string){if(this.stopped)return;this.stop();this.failed(message);}
  stop(clear=true){if(!this.stopped&&this.stats.received)try{wx.setStorageSync?.('bird-assistant.camera-buffer-diagnostic.v1',{at:new Date().toISOString(),mode:this.policy.mode,...this.stats});}catch{}this.stopped=true;if(this.timer)clearInterval(this.timer);this.timer=undefined;try{const stopped=this.listener?.stop({fail:()=>{}}) as unknown as {catch?:(failed:()=>void)=>unknown}|undefined;stopped?.catch?.(()=>{});}catch{}this.listener=undefined;if(clear)this.policy.clear();}
}
