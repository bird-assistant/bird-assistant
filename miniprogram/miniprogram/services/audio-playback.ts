import {claimJournalPlayback,releaseJournalPlayback} from './media-session';
/** One local player per owning view. Stopping clears ownership before native callbacks fire. */
export class LocalAudioPlayback {
  private player:WechatMiniprogram.InnerAudioContext|null=null;
  private path='';
  private playing=false;
  private stopOwned=()=>this.stop();
  constructor(private failed:()=>void,private changed?:(state:{playing:boolean;current:number;duration:number})=>void){}
  private publish(){const player=this.player;this.changed?.({playing:this.playing,current:Math.max(0,Number(player?.currentTime)||0),duration:Math.max(0,Number(player?.duration)||0)});}
  play(path:string){
    this.stop();if(!path)return;
    try{claimJournalPlayback(this.stopOwned);const player=wx.createInnerAudioContext();this.player=player;player.src=path;
      this.path=path;
      player.onEnded(()=>{if(this.player===player)this.stop();});
      player.onError(()=>{if(this.player!==player)return;this.stop();this.failed();});
      player.onCanplay?.(()=>{if(this.player===player)this.publish();});
      player.onTimeUpdate?.(()=>{if(this.player===player)this.publish();});
      player.onPlay?.(()=>{if(this.player===player){this.playing=true;this.publish();}});
      player.onPause?.(()=>{if(this.player===player){this.playing=false;this.publish();}});
      player.play();this.playing=true;this.publish();
    }catch{this.stop();this.failed();}
  }
  toggle(path:string){if(!this.player||this.path!==path){this.play(path);return;}try{if(this.playing){this.player.pause();this.playing=false;releaseJournalPlayback(this.stopOwned);}else{claimJournalPlayback(this.stopOwned);this.player.play();this.playing=true;}this.publish();}catch{this.stop();this.failed();}}
  seek(seconds:number){const player=this.player,duration=Number(player?.duration);if(player&&Number.isFinite(seconds)&&duration>0){player.seek(Math.max(0,Math.min(duration,seconds)));this.publish();}}
  stop(){releaseJournalPlayback(this.stopOwned);const player=this.player;this.player=null;this.path='';this.playing=false;this.publish();if(!player)return;try{player.stop();}catch{}try{player.destroy();}catch{}}
}
