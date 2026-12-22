import { RecognitionCandidate, RecognitionError, RecognitionResult } from './recognition';
import type { LiveFrame } from './vision-live';
import {overlaps} from './capture-review';

export type ReviewReason = 'below_similarity_threshold'|'ambiguous_candidates'|'species_backend_disabled';
type ReviewJob = {result:Promise<RecognitionResult>;cancel():void};
const REVIEW_LIFETIME=6500;
type Target = {revision?:number;box:LiveFrame['tracks'][number]['box'];seen:number;since:number;species:string;after:number;pending:boolean;candidates?:RecognitionCandidate[];photoAt?:number};

export class LiveReview {
  private targets=new Map<number,Target>();
  private frame?:LiveFrame;
  private job?:ReviewJob;
  private next=0;
  private shutterWaiters=new Set<()=>void>();

  constructor(private submit:(image:ArrayBuffer,reason:ReviewReason)=>ReviewJob,
              private display:(frame:LiveFrame,refresh:boolean)=>void){}

  receive(frame:LiveFrame){
    this.frame=frame;
    const current=new Map<number,Target>();
    const now=Date.now();
    for(const track of frame.tracks){
      const prev=this.targets.get(track.id);
      // A server id can outlive the animal. Keep a brief occlusion, but reject a jump,
      // a new confident local ID, a long absence or an indefinitely reused prediction.
      const top=track.candidates[0];
      const species=top?.speciesId||top?.scientificName||top?.name||'';
      const continuous=prev&&prev.revision===track.appearanceRevision&&now-prev.seen<=4500&&
        overlaps(prev.box,track.box)&&!(species&&prev.species&&species!==prev.species);
      if(track.appearance==='confirmed'){
        const target=prev&&continuous?prev:{box:track.box,seen:now,since:now,species,revision:track.appearanceRevision,after:0,pending:false};
        // Let a result expire without erasing the request cooldown on a stable bird.
        if(target.candidates && now-target.since>=REVIEW_LIFETIME){
          target.candidates=undefined;
          target.photoAt=undefined;
        }
        target.box=track.box;target.seen=now;
        if(species)target.species=species;
        current.set(track.id,target);
      }else if(track.appearance==='lost'&&prev&&continuous&&!prev.pending&&now-prev.seen<=1100)current.set(track.id,prev);
    }
    if(this.job&&![...current.values()].some(target=>target.pending)){
      const old=this.job;this.job=undefined;old.cancel();
    }
    this.targets=current;
    if(!this.job && now>=this.next){
      const eligible=frame.tracks.filter(track=>{
        const target=current.get(track.id);
        return track.appearance==='confirmed' && track.reviewReason && target && !target.candidates && now>=target.after;
      });
      if(eligible.length){
        this.next=now+5000;
        for(const track of eligible)current.get(track.id)!.pending=true;
        const apply=this.matchResult(new Set(eligible.map(track=>track.id)));
        const job=this.submit(frame.image,eligible[0].reviewReason!);
        this.job=job;
        void job.result.then(result=>{if(this.job===job)apply(result);},error=>{
          if(this.job===job && error instanceof RecognitionError && error.code==='PHOTO_REVIEW_BUSY'){
            this.next=Date.now()+Math.max(60,error.retryAfterSeconds??0)*1000;
          }
        }).finally(()=>{
          if(this.job!==job)return;
          this.job=undefined;
          for(const track of eligible){
            const target=current.get(track.id)!;
            target.pending=false;
            target.after=Date.now()+20000;
          }
          this.render(true);
        });
      }
    }
    this.render(false);
  }

  photoFeedback(maxAge:number){
    const now=Date.now();
    if(!this.frame || now-Date.parse(this.frame.capturedAt)>maxAge || !this.targets.size)return;
    const apply=this.matchResult(new Set(this.targets.keys()),now);
    return (result:RecognitionResult)=>{if(apply(result))this.render(true);};
  }

  pendingPhotoReview(){
    const targets:Array<{id:number;target:Target}>=[];
    for(const {id,appearance} of this.frame?.tracks??[]){
      const target=this.targets.get(id);
      if(appearance==='confirmed' && target && !target.candidates)targets.push({id,target});
    }
    if(!targets.length)return;
    return new Promise<Map<number,RecognitionCandidate[]>>(resolve=>{
      const finish=(found:Map<number,RecognitionCandidate[]>)=>{
        clearTimeout(timer);
        this.shutterWaiters.delete(check);
        resolve(found);
      };
      const check=()=>{
        const found=new Map<number,RecognitionCandidate[]>();
        for(const {id,target} of targets){
          if(this.targets.get(id)===target && target.candidates && target.photoAt===undefined)found.set(id,target.candidates);
        }
        if(found.size || !targets.some(entry=>this.targets.get(entry.id)===entry.target))finish(found);
      };
      const timer=setTimeout(()=>finish(new Map()),20000);
      this.shutterWaiters.add(check);
    });
  }

  private matchResult(eligible:Set<number>,photoAt?:number){
    const submitted=Date.now();
    const anchors=this.frame!.tracks.filter(track=>track.appearance!=='lost').map(track=>({
      id:track.id,box:track.box,target:this.targets.get(track.id)
    }));
    return (result:RecognitionResult)=>{
      if(Date.now()-submitted>=REVIEW_LIFETIME)return false;
      let changed=false;
      for(const subject of result.subjects){
        if(subject.state!=='candidate' || subject.candidates[0]?.scoreType!=='dongniao_confidence')continue;
        const matches=anchors.filter(anchor=>overlaps(anchor.box,subject.box));
        if(matches.length!==1)continue;
        const {id,box,target}=matches[0];
        if(!eligible.has(id) || !target || this.targets.get(id)!==target||Date.now()-target.seen>4500)continue;
        if(result.subjects.some(other=>other!==subject && overlaps(box,other.box)))continue;
        if(target.photoAt!==undefined && (photoAt===undefined || photoAt<target.photoAt))continue;
        target.candidates=subject.candidates;target.since=submitted;
        target.photoAt=photoAt;
        changed=true;
      }
      return changed;
    };
  }

  private render(refresh:boolean){
    for(const check of this.shutterWaiters)check();
    if(!this.frame)return;
    const tracks=this.frame.tracks.map(track=>{
      const target=this.targets.get(track.id), candidates=target?.candidates;
      if(candidates && target && Date.now()-target.since<REVIEW_LIFETIME){
        const top=candidates[0];
        return {...track,state:'candidate',model:'懂鸟',scope:'',catalogVersion:'',candidates,label:track.appearance==='lost'?`${top.name}（预测）`:`${top.name} · ${top.scoreText}`};
      }
      if(target?.pending)return {...track,label:'懂鸟辨认中'};
      return track;
    });
    this.display({...this.frame,tracks},refresh);
  }

  // The provider's cooldown survives a scene change, reconnect or stale frame.
  clear(){
    const job=this.job;
    this.job=undefined;
    this.frame=undefined;
    this.targets.clear();
    for(const check of this.shutterWaiters)check();
    job?.cancel();
  }
}
