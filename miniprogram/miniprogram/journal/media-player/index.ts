import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {JournalElement} from '../../services/journal-model';
import {clipDuration,validJournalClip} from '../../services/journal-media-model';
import {claimJournalPlayback,releaseJournalPlayback} from '../services/media-session';
type PlaybackState={audio:WechatMiniprogram.InnerAudioContext|null;generation:number;stop:(()=>void)|null;lastTick:number};
const players=new WeakMap<object,PlaybackState>();
function state(owner:object){let value=players.get(owner);if(!value){value={audio:null,generation:0,stop:null,lastTick:0};players.set(owner,value);}return value;}
Component({
 properties:{clip:{type:Object,value:null}},
 data:{...themeData(),ready:false,playing:false,error:'',position:'0:00',duration:'0:00',percent:0,panelHeight:540,bodyHeight:440,compact:false,top:88},
 observers:{clip(){this.reset();}},
 lifetimes:{attached(){bindTheme(this);this.reset();},detached(){this.stop();players.delete(this);unbindTheme(this);}},
 pageLifetimes:{hide(){this.stop();},resize(){this.fit();}},
 methods:{
  fit(){const w=wx.getWindowInfo(),top=(Number.isFinite(w.statusBarHeight)?w.statusBarHeight!:24)+48,panelHeight=Math.max(100,Math.min(600,w.windowHeight-top-12));this.setData({top,panelHeight,bodyHeight:Math.max(44,panelHeight-(w.windowHeight<450?74:94)),compact:w.windowHeight<450});},
  reset(){this.stop();this.fit();const e=this.data.clip as unknown as JournalElement|null,ready=!!e&&validJournalClip(e.type,e.media);this.setData({ready,error:ready?'':'片段格式暂不可读。',position:ready?clipDuration(e!.media!.start):'0:00',duration:ready?clipDuration(e!.media!.end-e!.media!.start):'0:00',percent:0});},
  stop(){state(this).generation++;const stop=state(this).stop;state(this).stop=null;if(stop)releaseJournalPlayback(stop);const audio=state(this).audio;state(this).audio=null;try{audio?.stop();audio?.destroy();}catch{}try{wx.createVideoContext?.('journal-media-video',this).pause();}catch{}this.setData({playing:false});},
  close(){this.stop();this.triggerEvent('close');},noop(){},
  toggle(){if(!this.data.ready)return;if(this.data.playing){this.stop();return;}const e=this.data.clip as unknown as JournalElement,c=e.media!,generation=++state(this).generation;const stop=()=>this.stop();state(this).stop=stop;claimJournalPlayback(stop);this.setData({playing:true,error:''});
   if(e.type==='video'){wx.nextTick(()=>{if(generation!==state(this).generation)return;try{const video=wx.createVideoContext('journal-media-video',this);video.seek(c.start);video.play();}catch{this.failed();}});return;}
   try{const audio=wx.createInnerAudioContext();state(this).audio=audio;audio.autoplay=false;audio.loop=false;audio.volume=c.muted?0:1;audio.startTime=c.start;audio.onError(()=>{if(generation===state(this).generation)this.failed();});audio.onTimeUpdate(()=>{if(generation===state(this).generation)this.updateTime(audio.currentTime);});audio.onEnded(()=>{if(generation===state(this).generation)this.ended();});audio.onPlay(()=>{if(generation===state(this).generation)this.setData({playing:true});});audio.src=e.src;audio.play();}catch{this.failed();}
  },
  updateTime(time:number){const e=this.data.clip as unknown as JournalElement|null,c=e?.media;if(!c||!Number.isFinite(time))return;if(e?.type==='video'&&time<c.start-.1&&this.data.playing){try{wx.createVideoContext('journal-media-video',this).seek(c.start);}catch{}return;}if(time>=c.end-.04&&this.data.playing){this.ended();return;}if(Date.now()-state(this).lastTick<450)return;state(this).lastTick=Date.now();this.setData({position:clipDuration(Math.max(c.start,time)),percent:Math.max(0,Math.min(100,(time-c.start)/(c.end-c.start)*100))});},
  videoTime(event:WechatMiniprogram.CustomEvent<{currentTime:number}>){this.updateTime(event.detail.currentTime);},
  videoPlay(){const e=this.data.clip as unknown as JournalElement;if(!e?.media)return;const stop=state(this).stop||(()=>this.stop());state(this).stop=stop;claimJournalPlayback(stop);this.setData({playing:true,error:''});},
  videoPause(){this.setData({playing:false});},
  ended(){const e=this.data.clip as unknown as JournalElement|null,c=e?.media;if(!c)return;if(c.loop&&this.data.playing){const audio=state(this).audio;if(audio){audio.seek(c.start);audio.play();}else try{const video=wx.createVideoContext('journal-media-video',this);video.seek(c.start);video.play();}catch{this.failed();}this.setData({position:clipDuration(c.start),percent:0});}else{this.stop();this.setData({position:clipDuration(c.end),percent:100});}},
  failed(){this.stop();this.setData({error:'片段暂不能播放，原文件仍保留。可返回后重试或换用受支持的编码。'});}
 }
});
