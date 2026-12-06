import {bookAudioGroup} from '../services/book-audio';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {JournalElement} from '../../services/journal-model';
import {clipDuration,validJournalClip} from '../../services/journal-media-model';
import {claimJournalPlayback,releaseJournalPlayback} from '../services/media-session';
type MediaEvent=WechatMiniprogram.CustomEvent<{currentTime?:number;value?:number}>;
type PlaybackState={audio:WechatMiniprogram.InnerAudioContext|null;generation:number;session:number;current:number;stop:(()=>void)|null;lastTick:number};
const players=new WeakMap<object,PlaybackState>();
function state(owner:object){let value=players.get(owner);if(!value){value={audio:null,generation:0,session:0,current:0,stop:null,lastTick:0};players.set(owner,value);}return value;}
Component({
 properties:{clip:{type:Object,value:null},group:{type:String,value:''},trackKey:{type:String,value:''}},
 data:{...themeData(),ready:false,playing:false,hasPlayed:false,videoSession:0,error:'',position:'0:00',duration:'0:00',range:'',percent:0,panelHeight:540,bodyHeight:440,compact:false,top:88},
 observers:{clip(){this.reset();}},
 lifetimes:{attached(){bindTheme(this);this.reset();},detached(){this.stop();players.delete(this);unbindTheme(this);}},
 pageLifetimes:{hide(){this.stop();},resize(){this.fit();}},
 methods:{
  fit(){const w=wx.getWindowInfo(),top=(Number.isFinite(w.statusBarHeight)?w.statusBarHeight!:24)+48,panelHeight=Math.max(100,Math.min(600,w.windowHeight-top-12));this.setData({top,panelHeight,bodyHeight:Math.max(44,panelHeight-(w.windowHeight<450?74:94)),compact:w.windowHeight<450});},
  reset(){this.stop();this.fit();const e=this.data.clip as unknown as JournalElement|null,ready=!!e&&validJournalClip(e.type,e.media),s=state(this);s.current=ready?e!.media!.start:0;s.lastTick=0;this.setData({ready,hasPlayed:false,videoSession:++s.session,error:ready?'':'片段格式暂不可读。',position:'0:00',range:ready?clipDuration(e!.media!.start)+'—'+clipDuration(e!.media!.end):'',duration:ready?clipDuration(e!.media!.end-e!.media!.start):'0:00',percent:0});},
  stop(){const s=state(this),c=(this.data.clip as unknown as JournalElement|null)?.media;if(s.audio&&this.data.playing&&Number.isFinite(s.audio.currentTime)&&c)s.current=Math.max(c.start,Math.min(c.end,s.audio.currentTime));s.generation++;const stop=s.stop;s.stop=null;if(stop){if(this.data.group)bookAudioGroup(this.data.group)?.releaseVideo(stop);else releaseJournalPlayback(stop);}const audio=s.audio;s.audio=null;try{audio?.stop();audio?.destroy();}catch{}try{wx.createVideoContext?.('journal-media-video',this).pause();}catch{}this.setData({playing:false});},
  close(){this.stop();this.triggerEvent('close');},noop(){},
  toggle(){if(!this.data.ready)return;if(this.data.playing){this.stop();return;}const e=this.data.clip as unknown as JournalElement,c=e.media!,s=state(this),generation=++s.generation;if(s.current>=c.end-.04||s.current<c.start)s.current=c.start;const stop=()=>this.stop();s.stop=stop;try{if(this.data.group){const group=bookAudioGroup(this.data.group);if(!group)throw Error('group unavailable');group.claimVideo(this.data.trackKey,stop);}else claimJournalPlayback(stop);}catch{this.failed();return;}this.setData({playing:true,hasPlayed:true,error:''});
   if(e.type==='video'){wx.nextTick(()=>{if(generation!==state(this).generation)return;try{const video=wx.createVideoContext('journal-media-video',this);video.seek(s.current);video.play();}catch{this.failed();}});return;}
   try{const audio=wx.createInnerAudioContext();s.audio=audio;audio.autoplay=false;audio.loop=false;audio.volume=c.muted?0:1;audio.startTime=s.current;audio.onError(()=>{if(generation===state(this).generation)this.failed();});audio.onTimeUpdate(()=>{if(generation===state(this).generation)this.updateTime(audio.currentTime);});audio.onEnded(()=>{if(generation===state(this).generation)this.ended();});audio.onPlay(()=>{if(generation===state(this).generation)this.setData({playing:true});});audio.src=e.src;audio.play();}catch{this.failed();}
  },
  updateTime(time:number){const e=this.data.clip as unknown as JournalElement|null,c=e?.media;if(!c||!Number.isFinite(time))return;const s=state(this);s.current=Math.max(c.start,Math.min(c.end,time));if(e?.type==='video'&&time<c.start-.1&&this.data.playing){try{wx.createVideoContext('journal-media-video',this).seek(c.start);}catch{}return;}if(time>=c.end-.04&&this.data.playing){this.ended();return;}if(Date.now()-s.lastTick<450)return;s.lastTick=Date.now();this.setData({position:clipDuration(s.current-c.start),percent:Math.max(0,Math.min(100,(s.current-c.start)/(c.end-c.start)*100))});},
  seek(event:MediaEvent){const c=(this.data.clip as unknown as JournalElement|null)?.media,value=Number(event.detail.value);if(!this.data.ready||!c||!Number.isFinite(value)||value<0||value>1000)return;const time=c.start+(c.end-c.start)*value/1000;state(this).current=time;this.setData({position:clipDuration(time-c.start),percent:value/10});try{state(this).audio?.seek(time);}catch{this.failed();}},
  currentVideo(event?:MediaEvent){return this.data.ready&&(this.data.clip as unknown as JournalElement|null)?.type==='video'&&(!event||Number(event.currentTarget.dataset.session)===this.data.videoSession);},
  videoTime(event:MediaEvent){if(this.currentVideo(event))this.updateTime(Number(event.detail.currentTime));},
  videoPlay(event?:MediaEvent){if(!this.currentVideo(event))return;const s=state(this),stop=s.stop||(()=>this.stop());s.stop=stop;try{if(this.data.group){const group=bookAudioGroup(this.data.group);if(!group)throw Error('group unavailable');group.claimVideo(this.data.trackKey,stop);}else claimJournalPlayback(stop);}catch{this.failed();return;}this.setData({playing:true,hasPlayed:true,error:''});},
  videoPause(event?:MediaEvent){if(this.currentVideo(event)){const stop=state(this).stop;if(stop){if(this.data.group)bookAudioGroup(this.data.group)?.releaseVideo(stop);else releaseJournalPlayback(stop);}this.setData({playing:false});}},
  ended(event?:MediaEvent){if(event&&!this.currentVideo(event))return;const e=this.data.clip as unknown as JournalElement|null,c=e?.media;if(!c)return;const s=state(this);if(c.loop&&this.data.playing){s.current=c.start;const audio=s.audio;if(audio){audio.seek(c.start);audio.play();}else try{const video=wx.createVideoContext('journal-media-video',this);video.seek(c.start);video.play();}catch{this.failed();}this.setData({position:'0:00',percent:0});}else{this.stop();s.current=c.end;this.setData({position:clipDuration(c.end-c.start),percent:100});}},
  failed(event?:MediaEvent){if(event&&!this.currentVideo(event))return;this.stop();this.setData({error:'片段暂不能播放，原文件仍保留。可返回后重试或换用受支持的编码。'});}
 }
});
