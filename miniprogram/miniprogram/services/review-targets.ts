import type {RecognitionResult} from './recognition';
export interface TargetConfirmation {rank:number;species:string|null;name:string;analysis:string|null;}
export function reviewTargets(result:RecognitionResult|null|undefined,confirmed:TargetConfirmation[]=[],active=0){
  const rows=(result?.kind==='photo'?result.subjects:[]).map(subject=>({...subject,confirmedSpecies:confirmed.find(item=>item.analysis===result?.analysisId&&item.rank===subject.rank)?.species||null,confirmedName:confirmed.find(item=>item.analysis===result?.analysisId&&item.rank===subject.rank)?.name||'',label:subject.candidates[0]?.name||'待鉴定'}));
  const selected=rows.find(subject=>subject.rank===active)||rows[0]||null;
  return {reviewSubjects:rows,activeTargetRank:selected?.rank||0,activeSubject:selected,confirmedTargetCount:rows.filter(row=>row.confirmedName).length};
}
export function targetNames(confirmed:TargetConfirmation[],analysis:string|null){return Array.from(new Set(confirmed.filter(item=>item.analysis===analysis).map(item=>item.name))).join('、');}
