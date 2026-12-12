import { RecognitionCandidate, RecognitionError, RecognitionResult } from './recognition';
import type { LiveFrame } from './vision-live';
import {overlaps} from './capture-review';

export type ReviewReason = 'below_similarity_threshold'|'ambiguous_candidates'|'species_backend_disabled';
type ReviewJob = {result:Promise<RecognitionResult>;cancel():void};
type Target = {after:number;pending:boolean;candidates?:RecognitionCandidate[];photoAt?:number};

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
    for(const track of frame.tracks){
      if(track.appearance==='confirmed')current.set(track.id,this.targets.get(track.id)??{after:0,pending:false});
      else if(track.appearance==='lost'){const prior=this.targets.get(track.id);if(prior)current.set(track.id,prior);}
    }
    this.targets=current;
    const now=Date.now();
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
          if(target.candidates && target.photoAt===undefined)found.set(id,target.candidates);
        }
        if(found.size || !targets.some(entry=>this.targets.get(entry.id)===entry.target))finish(found);
      };
      const timer=setTimeout(()=>finish(new Map()),20000);
      this.shutterWaiters.add(check);
    });
  }

  private matchResult(eligible:Set<number>,photoAt?:number){
    const anchors=this.frame!.tracks.filter(track=>track.appearance!=='lost').map(track=>({
      id:track.id,box:track.box,target:this.targets.get(track.id)
    }));
    return (result:RecognitionResult)=>{
      let changed=false;
      for(const subject of result.subjects){
        if(subject.state!=='candidate' || subject.candidates[0]?.scoreType!=='dongniao_confidence')continue;
        const matches=anchors.filter(anchor=>overlaps(anchor.box,subject.box));
        if(matches.length!==1)continue;
        const {id,box,target}=matches[0];
        if(!eligible.has(id) || !target || this.targets.get(id)!==target)continue;
        if(result.subjects.some(other=>other!==subject && overlaps(box,other.box)))continue;
        if(target.photoAt!==undefined && (photoAt===undefined || photoAt<target.photoAt))continue;
        target.candidates=subject.candidates;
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
      if(candidates){
        const top=candidates[0];
        return {...track,state:'candidate',model:'懂鸟',scope:'',catalogVersion:'',candidates,label:track.appearance==='lost'?`${top.name}（预测）`:`${top.name} · ${top.scoreText}`};
      }
      if(target?.pending)return {...track,label:'懂鸟辨认中'};
      return track;
    });
    this.display({...this.frame,tracks},refresh);
  }

  clear(){
    const job=this.job;
    this.job=undefined;
    this.frame=undefined;
    this.targets.clear();
    for(const check of this.shutterWaiters)check();
    job?.cancel();
  }
}
