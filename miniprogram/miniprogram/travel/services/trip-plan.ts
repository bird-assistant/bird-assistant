import {chinesePlace} from '../../services/place-names';
import type {TripBrief} from './trip-advice';

export type TripPoint={latitude:number;longitude:number};
export type TripPark={id?:string;name:string;point:TripPoint;source:string;km:number};
export type TripStop={relation?:string;id?:string;name:string;point:TripPoint;km:number;count:number;latest:string;seasonal:number;park:TripPark|null;birds:{id:string;name:string;record:string;latest:string;count:number}[]};
export type TripReference={id:string;name:string;kind:'area'|'park';point:TripPoint;km:number;precisionLabel:string};
export type TripVisit={destination:string;name:string;why:string;habitats:string[];watchFor:string[];timing:string;uncertainty:string};
type TripTrace={fallbackReason?:string;recordsReason?:string;collectionMs?:number;planningMs?:number;lookupTimedOut?:boolean};
export type TripPlan={trace?:TripTrace;reasonLabel?:string;stageLabel?:string;engine:string;model:string;turn:string;answer:string;focus:string;start:string;end:string;brief?:TripBrief|null;legacyWarning?:string;
  targetCoverage?:{id:string;name:string;hasRecords:boolean}[];
  sources:{id:string;label:string;url?:string;record?:string}[];guideCards:{id:string;name:string}[];referenceMap?:TripReference[];visits?:TripVisit[];
  communityCards?:{id:string;record:string;title:string;published:string;observed:string;excerpt:string;basis:string}[];
  weatherCards:{symbol?:string;id:string;area:string;available:boolean;source:string;hours:{hour:string;wind:number;temp:number;rain:number|null}[]}[];
  stops:TripStop[];parks:TripPark[];stages:{time:string;action:string}[]};

/** Resolve explicit references only. Never guess an A-number from a card's array position. */
export function publicAreaDirection(origin:TripPoint|null|undefined,point:TripPoint){
 const valid=(p:TripPoint|null|undefined)=>!!p&&Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=90&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180;
 if(!valid(origin)||!valid(point))return '';
 const a=origin!,r=Math.PI/180,lat=a.latitude*r,to=point.latitude*r,delta=(point.longitude-a.longitude)*r;
 if(Math.abs(point.latitude-a.latitude)<1e-8&&Math.abs(point.longitude-a.longitude)<1e-8)return '与检索中心重合的公开区域';
 const angle=Math.atan2(Math.sin(delta)*Math.cos(to),Math.cos(lat)*Math.sin(to)-Math.sin(lat)*Math.cos(to)*Math.cos(delta))*180/Math.PI;
 return '区域中心在'+['北','东北','东','东南','南','西南','西','西北'][Math.round((angle+360)/45)%8]+'侧';
}
function tripDiagnostics(raw:TripPlan){
  const trace=raw.trace;
  let reasonLabel='';
  if(raw.engine==='public-records'){
    if(trace?.fallbackReason==='TRIP_TIMEOUT')reasonLabel='规划超时，先展示查到的公开鸟讯。';
    else if(trace?.recordsReason==='NO_TARGET_SITES')reasonLabel='检索范围内没有目标鸟种的公开地点记录。';
    else if(trace?.recordsReason==='TARGET_MISMATCH')reasonLabel='模型建议偏离目标鸟种，已改用公开鸟讯。';
  }else if(raw.engine==='dashscope'&&trace?.lookupTimedOut===true)reasonLabel='部分资料查询超时，已按现有信息生成建议。';
  const seconds=(ms?:number)=>typeof ms==='number'&&Number.isSafeInteger(ms)&&ms>=0&&ms<3600000?(ms<100?'不足 0.1':(ms/1000).toFixed(1)):'';
  const collect=seconds(trace?.collectionMs),plan=seconds(trace?.planningMs);
  const stageLabel=collect&&plan?'本次生成 · 资料收集 '+collect+' 秒 · 整理建议 '+plan+' 秒':'';
  return {reasonLabel,stageLabel};
}
// Weather data has a local hour and precipitation but no cloud or sky condition.
export function forecastSymbol(first?:{hour:string;rain:number|null}){
  if(!first)return '';
  if(first.rain!=null&&first.rain>0)return 'rain';
  const hour=Number(/^(\d{1,2}):/.exec(first.hour)?.[1]);
  return hour>=0&&hour<24?(hour<6||hour>=18?'moon':'sun'):'';
}
export function presentTrip(raw:TripPlan,origin?:TripPoint|null):TripPlan{
  const names=new Map((raw.sources||[]).map(row=>[row.id,chinesePlace(row.label)]));
  for(const row of raw.referenceMap||[])names.set(row.id,chinesePlace(row.name));
  const text=(value:string)=>value.replace(/\b[AP]\d{1,3}\b/g,id=>names.get(id)||'公开参考区域');
  const brief=raw.brief?{headline:text(raw.brief.headline),reasons:raw.brief.reasons.map(text),watchFor:raw.brief.watchFor.map(text),preparation:raw.brief.preparation.map(text),uncertainty:raw.brief.uncertainty.map(text)}:null;
  return {...raw,...tripDiagnostics(raw),answer:text(raw.answer),brief,sources:raw.sources||[],guideCards:raw.guideCards||[],weatherCards:(raw.weatherCards||[]).map(card=>({...card,symbol:forecastSymbol(card.hours?.[0])})),
    stages:(raw.stages||[]).map(row=>({...row,action:text(row.action)})),
    stops:(raw.stops||[]).map(row=>({...row,name:chinesePlace(row.name),relation:publicAreaDirection(origin,row.point)})),parks:(raw.parks||[]).map(row=>({...row,name:chinesePlace(row.name)})),
    visits:(raw.visits||[]).map(row=>({...row,name:chinesePlace(row.name)})),
    legacyWarning:!raw.referenceMap&&/\b[AP]\d+\b/.test(raw.answer)?'暂未返回精确坐标，请查看下方区域卡片。':''};
}
