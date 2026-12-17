import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {SpeechCapture,SpeechState} from '../../services/speech-capture';
import {startTranscription} from '../../services/transcription-network';
type Control={active:boolean;hidden:boolean;generation:number;startX:number;send:boolean;released:boolean;capture:SpeechCapture|null;job:ReturnType<typeof startTranscription>|null};
const controls=new WeakMap<object,Control>();
function control(host:object){let c=controls.get(host);if(!c){c={active:true,hidden:false,generation:0,startX:0,send:false,released:false,capture:null,job:null};controls.set(host,c);}return c;}
Component({
  properties:{headerInset:{type:Number,value:68},entryHidden:{type:Boolean,value:false},disabled:{type:Boolean,value:false},acceptedId:{type:String,value:''}},
  data:{...themeData(),open:false,state:'idle' as SpeechState,busy:false,direction:'insert',clipPath:'',error:'',proposalId:'',transcript:''},
  observers:{acceptedId(value:string){if(value&&value===this.data.proposalId)this.stopWork();}},
  lifetimes:{attached(){bindTheme(this);},created(){control(this);},detached(){unbindTheme(this);control(this).active=false;this.stopWork();}},
  pageLifetimes:{hide(){control(this).hidden=true;this.stopWork();},show(){control(this).hidden=false;}},
  methods:{
    block(){},
    start(event:WechatMiniprogram.TouchEvent){if(!this.data.entryHidden)this.beginHold(event);},
    startFromComposer(event:WechatMiniprogram.TouchEvent){if(this.data.entryHidden)this.beginHold(event);},
    beginHold(event:WechatMiniprogram.TouchEvent){const c=control(this);if(!c.active||c.hidden||this.data.open||event.touches.length!==1||this.data.disabled||this.data.busy||this.data.state!=='idle')return;c.startX=event.touches[0]?.clientX||0;c.send=false;c.released=false;wx.hideKeyboard?.();this.setData({open:true,error:'',direction:'insert',clipPath:'',proposalId:'',transcript:''});this.triggerEvent('visibility',{open:true});
      if(!c.capture)c.capture=new SpeechCapture(state=>{if(c.active&&!c.hidden)this.setData({state});},clip=>{if(c.active&&!c.hidden){this.setData({clipPath:clip.path});if(c.released)void this.transcribe();}},error=>{if(c.active&&!c.hidden)this.setData({error});});c.capture.start();
    },
    move(event:WechatMiniprogram.TouchEvent){const c=control(this);if(!c.active||c.hidden||!this.data.open||this.data.busy)return;if(event.touches.length!==1){this.cancelGesture();return;}const dx=(event.touches[0]?.clientX??c.startX)-c.startX,direction=dx< -65?'cancel':dx>65?'send':'insert';c.send=direction==='send';c.capture?.setCancelled(direction==='cancel');if(direction!==this.data.direction)this.setData({direction});},
    end(){const c=control(this);if(!c.active||c.hidden||!this.data.open||this.data.busy)return;c.released=true;const cancel=this.data.direction==='cancel'||this.data.state==='starting';c.capture?.release(cancel);if(cancel)this.stopWork();else if(this.data.clipPath&&!this.data.busy&&!this.data.transcript)void this.transcribe();},
    cancelGesture(){control(this).capture?.release(true);this.stopWork();},
    async transcribe(){const c=control(this);if(!c.active||c.hidden||!this.data.clipPath||this.data.busy)return;const generation=++c.generation,send=c.send,id='dictation-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),job=startTranscription(this.data.clipPath,id,true);c.job=job;this.setData({busy:true,error:''});
      try{const transcript=await job.result;if(!c.active||c.hidden||generation!==c.generation||!this.data.open)return;this.setData({transcript,proposalId:id,busy:false,error:'内容过长时，可复制转写文字，关闭后整理草稿。'});this.triggerEvent('confirm',{id,text:transcript,send});}
      catch(error){if(c.active&&!c.hidden&&generation===c.generation)this.setData({error:error instanceof Error?error.message:'转写未完成，原有文字仍保留。'});}
      finally{if(c.active&&generation===c.generation){c.job=null;this.setData({busy:false});}}
    },
    retry(){const c=control(this);if(!c.active||c.hidden||!this.data.open||this.data.busy)return;c.send=false;if(this.data.transcript){this.triggerEvent('confirm',{id:this.data.proposalId,text:this.data.transcript,send:false});}else void this.transcribe();},
    copy(){const c=control(this);if(c.active&&!c.hidden&&this.data.open&&this.data.transcript)wx.setClipboardData({data:this.data.transcript});},
    stopWork(){const c=control(this);c.generation++;c.job?.cancel();c.job=null;c.capture?.dispose();c.capture=null;c.send=false;if(c.active)this.setData({open:false,busy:false,state:'idle',direction:'insert',error:'',clipPath:'',transcript:'',proposalId:''});if(c.active&&!c.hidden)this.triggerEvent('visibility',{open:false});}
  }
});
