import {sessionRevision} from '../../services/community';
import {JournalDocument,JournalElement} from '../../services/journal-model';
import {journalPages} from '../../services/journal-book';
import {JournalPlayback,validJournalPlayback} from '../../services/journal-playback';
import {validJournalClip,clipDuration} from '../../services/journal-media-model';
import {claimJournalPlayback,releaseJournalPlayback} from './media-session';

export type BookTrack = {key: string; pageId: string; page: number; element: JournalElement};
export function bookTracks(d: JournalDocument): BookTrack[] {
  return journalPages(d).reduce<BookTrack[]>((all,page,index) => all.concat(page.elements.filter(e => ['audio','video'].includes(e.type) && validJournalClip(e.type,e.media)).map(element => ({key:JSON.stringify([page.id,element.id]),pageId:page.id,page:index+1,element}))),[]);
}
export const trackKey = (p: {pageId:string;elementId:string}) => JSON.stringify([p.pageId,p.elementId]);
export const playbackSettings = (d: JournalDocument): JournalPlayback => validJournalPlayback(d.playback) && d.playback ? JSON.parse(JSON.stringify(d.playback)) : {version:1,mode:'single'};
type Audio = {track:BookTrack;player:WechatMiniprogram.InnerAudioContext;position:number;playing:boolean;timer:ReturnType<typeof setTimeout>|null};
type Video = {key:string;stop:()=>void};
export type BookAudioState = {rows:Array<{key:string;page:number;title:string;type:string;label:string;playing:boolean;position:string;soundtrack:boolean;muted:boolean}>;playing:number;musicPlaying:boolean;notice:string};
let serial = 0;
const groups = new Map<string,BookAudio>();
export function bookAudioGroup(id:string){return groups.get(id);}

/** One app-wide owner contains a bounded book mix; other app players can stop it atomically. */
export class BookAudio {
  readonly id = 'journal-mix-'+(++serial);
  private audio = new Map<string,Audio>();
  private video: Video|null = null;
  private tracks: BookTrack[] = [];
  private settings: JournalPlayback = {version:1,mode:'single'};
  private owner = '';
  private page = '';
  private revision = sessionRevision();
  private stopped = false;
  private alive = true;
  private lastTick = 0;
  private notice = '';
  private batching = false;
  private claim = () => this.stopAll();
  constructor(private changed:(value:BookAudioState)=>void) {groups.set(this.id,this);}
  configure(document:JournalDocument,pageId:string) {
    if (!this.alive) return;
    const next=bookTracks(document),settings=playbackSettings(document);this.batching=true;
    if(this.owner!==document.id || this.revision!==sessionRevision()) {
      this.notice='';this.stopAll();this.owner=document.id;this.revision=sessionRevision();
    }
    const changedMode=this.settings.mode!==settings.mode;
    const oldMusic=this.settings.soundtrack?trackKey(this.settings.soundtrack):'';
    const newMusic=settings.soundtrack?trackKey(settings.soundtrack):'';
    if(changedMode)this.stopAll();
    if(oldMusic!==newMusic && oldMusic)this.stopAudio(oldMusic);
    for(const item of this.audio) {const key=item[0],entry=item[1];
      const target=next.find(t=>t.key===key);
      if(!target || target.element.src!==entry.track.element.src || JSON.stringify(target.element.media)!==JSON.stringify(entry.track.element.media))this.stopAudio(key);
      else entry.track=target;
    }
    if(this.video&&!next.some(t=>t.key===this.video!.key))this.stopVideo();
    this.settings=settings;this.tracks=next;
    if(this.page && this.page!==pageId){for(const key of this.audio.keys())if(key!==newMusic)this.stopAudio(key);this.stopVideo();}
    this.page=pageId;
    for(const item of this.audio)try{item[1].player.volume=this.volume(item[1].track);}catch{this.stopAudio(item[0]);this.notice='音量更新未完成，请重试播放。';}
    this.batching=false;this.publish();
  }
  private current(){return this.alive && this.revision===sessionRevision();}
  private volume(t:BookTrack){return t.element.media!.muted?0:this.settings.soundtrack&&trackKey(this.settings.soundtrack)===t.key?this.settings.soundtrack.volume:1;}
  private loop(t:BookTrack){return this.settings.soundtrack&&trackKey(this.settings.soundtrack)===t.key?this.settings.soundtrack.loop:t.element.media!.loop;}
  private publish(tick=false){
    if(!this.alive||this.batching)return;
    if(tick && Date.now()-this.lastTick<500)return;
    this.lastTick=Date.now();const music=this.settings.soundtrack?trackKey(this.settings.soundtrack):'';
    this.changed({rows:this.tracks.map(t=>{const entry=this.audio.get(t.key),c=t.element.media!;return {key:t.key,page:t.page,title:c.title||(t.element.type==='video'?'视频片段':'音频片段'),type:t.element.type,label:clipDuration(c.end-c.start),playing:!!entry?.playing||this.video?.key===t.key,position:clipDuration(Math.max(0,(entry?.position??c.start)-c.start)),soundtrack:t.key===music,muted:c.muted||t.key===music&&this.settings.soundtrack!.volume===0};}),playing:[...this.audio.values()].filter(e=>e.playing).length+(this.video?1:0),musicPlaying:!!this.audio.get(music)?.playing,notice:this.notice});
  }
  private takeSlot(key:string,video=false){
    if(!this.current()){this.stopAll();throw Error('登录身份已变化，请重新打开手帐后播放。');}
    if(this.settings.mode==='single'){
      for(const other of this.audio.keys())if(other!==key)this.stopAudio(other);
      if(this.video?.key!==key)this.stopVideo();
    }
    if(!video&&!this.audio.has(key)&&this.audio.size>=3){
      const paused=[...this.audio].find(item=>!item[1].playing);
      if(paused)this.stopAudio(paused[0]);
      else throw Error('最多同时播放三路音频和一个视频，请先暂停一路音频。');
    }
    claimJournalPlayback(this.claim);
  }
  toggle(key:string){
    const track=this.tracks.find(t=>t.key===key&&t.element.type==='audio');if(!track)return;
    const old=this.audio.get(key);
    if(old?.playing){old.position=Math.max(track.element.media!.start,Math.min(track.element.media!.end,Number(old.player.currentTime)||old.position));old.playing=false;if(old.timer){clearTimeout(old.timer);old.timer=null;}try{old.player.pause();}catch{this.stopAudio(key);}this.releaseIfIdle();this.publish();return;}
    try {
      this.takeSlot(key);this.notice='';
      if(old){old.playing=true;old.timer=setTimeout(()=>{if(!this.current()){this.stopAll();return;}if(this.audio.get(key)!==old)return;this.stopAudio(key);this.notice='片段恢复等待超时，请重试。';this.publish();},10000);old.player.play();this.publish();return;}
      const c=track.element.media!,player=wx.createInnerAudioContext({useWebAudioImplement:false}),entry:Audio={track,player,position:c.start,playing:true,timer:null};this.audio.set(key,entry);
      const active=()=>this.current()&&this.audio.get(key)===entry;
      const failed=()=>{if(this.audio.get(key)!==entry)return;if(!this.current()){this.notice='';this.stopAll();return;}this.stopAudio(key);this.notice='「'+(c.title||'音频片段')+'」未能播放，其他片段与原件保留。';this.publish();};
      entry.timer=setTimeout(()=>{if(active())failed();else this.stopAll();},10000);
      player.autoplay=false;player.loop=false;player.volume=this.volume(track);player.startTime=c.start;
      player.onPlay(()=>{if(!active()){if(this.audio.get(key)===entry)this.stopAll();return;}if(entry.timer){clearTimeout(entry.timer);entry.timer=null;}if(!entry.playing){try{player.pause();}catch{}return;}this.publish();});
      player.onPause(()=>{if(active()){entry.playing=false;this.releaseIfIdle();this.publish();}});
      player.onError(failed);
      player.onTimeUpdate(()=>{
        if(!active()){if(this.audio.get(key)===entry)this.stopAll();return;}
        const time=Number(player.currentTime);if(!Number.isFinite(time))return;
        entry.position=Math.max(c.start,Math.min(c.end,time));
        if(time>=c.end-.04){this.ended(key,entry);return;}this.publish(true);
      });
      player.onEnded(()=>{if(active())this.ended(key,entry);});
      player.src=track.element.src;player.play();this.publish();
    }catch(error){this.stopAudio(key);this.notice=error instanceof Error?error.message:'音频暂不能播放，原件保留。';this.publish();}
  }
  private ended(key:string,entry:Audio){
    if(!entry.playing)return;
    if(this.loop(entry.track)){try{entry.position=entry.track.element.media!.start;entry.player.seek(entry.position);entry.player.play();this.publish();}catch{this.stopAudio(key);this.notice='片段循环未完成，请重试。';this.publish();}}
    else {this.stopAudio(key);this.publish();}
  }
  seek(key:string,percent:number){
    const entry=this.audio.get(key);if(!entry||!Number.isFinite(percent)||percent<0||percent>100)return;
    if(!this.current()){this.stopAll();return;}
    const c=entry.track.element.media!,time=c.start+(c.end-c.start)*percent/100;
    try{entry.player.seek(time);entry.position=time;this.publish();}catch{this.notice='进度调整未完成，原件仍保留。';this.publish();}
  }
  claimVideo(key:string,stop:()=>void){
    if(!this.tracks.some(t=>t.key===key&&t.element.type==='video'))throw Error('当前视频已变化，请重新打开。');
    if(this.video?.stop===stop)return;
    this.takeSlot(key,true);this.stopVideo();this.video={key,stop};this.publish();
  }
  releaseVideo(stop:()=>void){if(this.video?.stop===stop){this.video=null;this.releaseIfIdle();this.publish();}}
  private stopVideo(){const old=this.video;this.video=null;try{old?.stop();}catch{}}
  private stopAudio(key:string){const entry=this.audio.get(key);if(!entry)return;this.audio.delete(key);if(entry.timer)clearTimeout(entry.timer);try{entry.player.stop();}catch{}try{entry.player.destroy();}catch{}this.releaseIfIdle();}
  private releaseIfIdle(){if(!this.video&&![...this.audio.values()].some(e=>e.playing))releaseJournalPlayback(this.claim);}
  stopPage(){const music=this.settings.soundtrack?trackKey(this.settings.soundtrack):'';this.stopVideo();for(const key of this.audio.keys())if(key!==music)this.stopAudio(key);this.publish();}
  stopAll(){if(this.stopped)return;this.stopped=true;this.stopVideo();for(const key of this.audio.keys())this.stopAudio(key);releaseJournalPlayback(this.claim);this.stopped=false;this.publish();}
  destroy(){if(!this.alive)return;this.alive=false;this.stopAll();groups.delete(this.id);}
}
