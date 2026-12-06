import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {JournalDocument,JournalElement} from '../../services/journal-model';
import {JournalPlayback} from '../../services/journal-playback';
import {BookAudio,bookTracks,playbackSettings,trackKey} from '../services/book-audio';
const sessions=new WeakMap<object,BookAudio>();
type Action=WechatMiniprogram.TouchEvent;
Component({
 properties:{dock:{type:Boolean,value:false},book:{type:Object,value:null},pageId:{type:String,value:''},editable:{type:Boolean,value:false}},
 data:{...themeData(),opened:false,rows:[] as any[],playing:0,musicPlaying:false,notice:'',settings:{version:1,mode:'single'} as JournalPlayback,musicKey:'',musicTitle:'未选择配乐',musicMissing:false,group:'',videoTrack:null as JournalElement|null,videoKey:'',panelHeight:540,bodyHeight:440,top:80,compact:false},
 observers:{'book,pageId'(){this.sync();}},
 lifetimes:{attached(){bindTheme(this);this.sync();},detached(){sessions.get(this)?.destroy();sessions.delete(this);unbindTheme(this);}},
 pageLifetimes:{hide(){this.stop();},show(){this.sync();},resize(){if(this.data.opened)this.fit();}},
 methods:{
  sync(){const d=this.data.book as unknown as JournalDocument|null;if(!d){sessions.get(this)?.destroy();sessions.delete(this);this.setData({rows:[],playing:0,opened:false,videoTrack:null});return;}
   let session=sessions.get(this);if(!session){session=new BookAudio(value=>this.setData(value));sessions.set(this,session);this.setData({group:session.id});}
   const settings=playbackSettings(d),musicKey=settings.soundtrack?trackKey(settings.soundtrack):'',music=bookTracks(d).find(t=>t.key===musicKey&&t.element.type==='audio');
   this.setData({settings,musicKey,musicTitle:music?.element.media?.title||(musicKey?'配乐原片段已移除':'未选择配乐'),musicMissing:!!musicKey&&!music});session.configure(d,this.data.pageId);
  },
  fit(){const w=wx.getWindowInfo(),top=(w.statusBarHeight||24)+48,panelHeight=Math.max(100,Math.min(680,w.windowHeight-top-12));this.setData({top,panelHeight,bodyHeight:Math.max(44,panelHeight-(w.windowHeight<450?74:94)),compact:w.windowHeight<450});},
  show(){this.fit();this.setData({opened:true});},
  closePanel(){this.setData({opened:false});},noop(){},
  openMedia(id:string){const d=this.data.book as unknown as JournalDocument|null;if(!d)return;const track=bookTracks(d).find(t=>t.pageId===this.data.pageId&&t.element.id===id);if(!track)return;this.playKey(track.key);},
  play(event:Action){this.playKey(String(event.currentTarget.dataset.key));},
  playKey(key:string){const d=this.data.book as unknown as JournalDocument|null,track=d&&bookTracks(d).find(t=>t.key===key);if(!track)return;if(track.element.type==='audio'){this.show();sessions.get(this)?.toggle(key);}else{this.setData({videoTrack:track.element,videoKey:key});}},
  music(){if(this.data.musicKey&&!this.data.musicMissing)sessions.get(this)?.toggle(this.data.musicKey);else this.show();},
  closeVideo(){this.selectComponent?.('#book-video')?.stop?.();this.setData({videoTrack:null,videoKey:''});},
  stopPage(){sessions.get(this)?.stopPage();this.closeVideo();},
  stop(){sessions.get(this)?.stopAll();this.closeVideo();this.setData({opened:false});},
  back(){if(this.data.videoTrack){this.closeVideo();return true;}if(this.data.opened){this.closePanel();return true;}return false;},
  setting(event:Action){if(!this.data.editable)return;const key=String(event.currentTarget.dataset.key),value=String(event.currentTarget.dataset.value||''),current=JSON.parse(JSON.stringify(this.data.settings)) as JournalPlayback;
   if(key==='mode'&&['single','layered'].includes(value))current.mode=value as JournalPlayback['mode'];
   else if(key==='soundtrack'){const d=this.data.book as unknown as JournalDocument,t=bookTracks(d).find(t=>t.key===value&&t.element.type==='audio');if(!t)return;current.soundtrack={pageId:t.pageId,elementId:t.element.id,volume:current.soundtrack?.volume??.5,loop:current.soundtrack?.loop??true};}
   else if(key==='clear')delete current.soundtrack;
   else if(key==='loop'&&current.soundtrack)current.soundtrack.loop=!current.soundtrack.loop;
   else if(key==='volume'&&current.soundtrack&&['0','0.25','0.5','0.75','1'].includes(value))current.soundtrack.volume=Number(value);
   else return;
   this.triggerEvent('settingschange',{settings:current});
  }
 }
});
