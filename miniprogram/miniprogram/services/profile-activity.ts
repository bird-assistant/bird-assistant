import {calendarCells,calendarDate} from './calendar';
import {beijingDate} from './observation-context';

export interface CheckInSummary {version:1;today:string;checkedIn:boolean;streak:number;best:number;total:number;days:string[];}
const previous=(day:string)=>new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
export function streakSummary(days:string[],today=beijingDate()){
  const sorted=Array.from(new Set(days.filter(day=>calendarDate(day)&&day<=today))).sort(),known=new Set(sorted);let best=0,run=0,last='';
  for(const day of sorted){run=previous(day)===last?run+1:1;best=Math.max(best,run);last=day;}
  let cursor=known.has(today)?today:previous(today),streak=0;while(known.has(cursor)){streak++;cursor=previous(cursor);}
  return {streak,best,total:sorted.length,hasToday:known.has(today)};
}
export function observationActivity(records:Array<{observedDate?:string|null;sample?:boolean}>,today=beijingDate()){
  const counts:Record<string,number>={};for(const item of records){const day=item.observedDate;if(!item.sample&&day&&calendarDate(day)&&day<=today)counts[day]=(counts[day]||0)+1;}
  return {days:Object.keys(counts).sort(),counts,...streakSummary(Object.keys(counts),today)};
}
export function observationCells(month:string,counts:Record<string,number>,checkIns:string[]=[]){return calendarCells(month).map(cell=>({...cell,marked:!!counts[cell.value],count:counts[cell.value]||0,checkedIn:checkIns.includes(cell.value)}));}
export function checkedSummary(value:unknown):CheckInSummary{
  const v=value as CheckInSummary;if(!v||v.version!==1||!calendarDate(v.today)||typeof v.checkedIn!=='boolean'||![v.streak,v.best,v.total].every(n=>Number.isSafeInteger(n)&&n>=0)||v.best<v.streak||v.total<v.best||!Array.isArray(v.days)||v.days.length>31||v.days.some(d=>!calendarDate(d)||d>v.today)||new Set(v.days).size!==v.days.length||v.checkedIn!==v.days.includes(v.today))throw new Error('签到结果暂时无法读取，请稍后重试。');return v;
}
