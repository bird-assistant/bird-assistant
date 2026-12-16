import type {RecognitionCandidate, RecognitionResult, RecognitionSubject} from './recognition';

type Box = RecognitionSubject['box'];

export function overlaps(first:Box, second:Box){
  const width=Math.max(0, Math.min(first.x2,second.x2)-Math.max(first.x1,second.x1));
  const height=Math.max(0, Math.min(first.y2,second.y2)-Math.max(first.y1,second.y1));
  const area=(box:Box)=>(box.x2-box.x1)*(box.y2-box.y1);
  return width*height >= .25*(area(first)+area(second)-width*height);
}

function summarize(result:RecognitionResult, subjects:RecognitionSubject[]):RecognitionResult {
  const reviewed=subjects.filter(subject=>subject.candidates[0]?.scoreType==='dongniao_confidence');
  const others=subjects.filter(subject=>!reviewed.includes(subject));
  const ordered=new Map<string,RecognitionCandidate>();
  for(const subject of [...reviewed,...others]){
    if(subject.state!=='candidate')continue;
    for(const candidate of subject.candidates){
      const key=candidate.speciesId||candidate.scientificName;
      if(!ordered.has(key))ordered.set(key,candidate);
    }
  }
  const fromLive=reviewed.some(subject=>subject.fromLiveReview);
  const name=others.length?'联合识别 · 懂鸟参与':fromLive?'懂鸟 · 拍摄时的取景结果':'懂鸟 · 照片识别';
  return {...result,subjects,state:'candidate',model:{name,backend:others.length?'mixed':'dongniao'},
    candidates:Array.from(ordered.values(),(candidate,index)=>({...candidate,rank:index+1}))};
}

export function shutterReview(frame:RecognitionResult, late?:Map<number,RecognitionCandidate[]>){
  const subjects=frame.subjects.map(subject=>{
    const candidates=late?.get(subject.rank)??subject.candidates;
    if(candidates[0]?.scoreType!=='dongniao_confidence')return subject;
    return {...subject,state:'candidate' as const,reason:'dongniao_review',fromLiveReview:true,candidates};
  });
  if(!subjects.some(subject=>subject.fromLiveReview))return;
  return summarize(frame,subjects);
}

export function reconcilePhoto(previous:RecognitionResult|undefined, photo:RecognitionResult):RecognitionResult {
  if(!previous || previous.kind!=='photo' || photo.kind!=='photo')return photo;
  // A fresh photo request supersedes previous photo predictions. Only shutter-time
  // evidence may contribute to its first review. Keep an explicit source ID.
  if(previous.reason!=='live_frame'&&!previous.subjects.some(s=>s.fromLiveReview))return photo;
  const reviewed=previous.subjects.filter(subject=>(subject.fromLiveReview||previous.reason==='live_frame')&&subject.state==='candidate' && subject.candidates[0]?.scoreType==='dongniao_confidence');
  if(!reviewed.length)return photo;
  if(photo.example)return previous;
  const usedRanks=new Set(reviewed.map(subject=>subject.rank));
  const subjects:RecognitionSubject[]=reviewed.map(subject=>{
    const matching=photo.subjects.filter(other=>overlaps(subject.box,other.box));
    const match=matching.length===1 && previous.subjects.filter(other=>overlaps(other.box,matching[0].box)).length===1;
    return {...subject,sourceAnalysis:subject.sourceAnalysis||previous.analysisId,fromLiveReview:!!subject.fromLiveReview || previous.reason==='live_frame',box:match?matching[0].box:subject.box};
  });
  let nextRank=Math.max(0,...usedRanks,...photo.subjects.map(subject=>subject.rank))+1;
  for(const subject of photo.subjects){
    if(reviewed.some(other=>overlaps(other.box,subject.box)))continue;
    const rank=usedRanks.has(subject.rank)?nextRank++:subject.rank;
    usedRanks.add(rank);
    subjects.push({...subject,rank,fromLiveReview:false});
  }
  return summarize({...photo,frameContext:previous.frameContext},subjects);
}

export function captureTitle(result?:RecognitionResult){
  const top=result?.candidates[0];
  if(!top)return '待鉴定';
  return top.scoreType==='dongniao_confidence'?`${top.name} · ${top.scoreText}`:'可能是'+top.name;
}
