import {beijingDateTime} from '../../services/observation-context';
import {finderUrl} from '../../services/finder-evidence';
const number=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const stamp=(v:any)=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Number.isFinite(Date.parse(v));
export function finderWeather(raw:any){
 const source=typeof raw?.source==='string'?raw.source.slice(0,120):'预报来源未提供',updated=stamp(raw?.updated)?'预报更新于 '+beijingDateTime(raw.updated):'预报更新时间未提供';
 const hours:Array<{id:string;time:string;temperature:string;wind:string;rain:string}>=[],seen=new Set<string>();
 if(raw?.available===true&&Array.isArray(raw.hours))for(const h of raw.hours.slice(0,4)){
  if(!number(h?.temp,-100,70)||!number(h?.wind,0,150))continue;const at=stamp(h.at)?h.at:'',id=at||h.hour;
  if(typeof id!=='string'||seen.has(id)||!at&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(id))continue;seen.add(id);
  hours.push({id,time:at?beijingDateTime(at):id+' · 日期未标注',temperature:h.temp.toFixed(1)+' °C',wind:h.wind.toFixed(1)+' m/s',rain:number(h.rain,0,2000)?h.rain.toFixed(1)+' mm / 1小时':'1小时降水未提供'});
 }
 const available=raw?.available===true&&hours.length>0;
 return {available,source,updated,hours,sourceUrl:finderUrl(raw?.sourceUrl)?raw.sourceUrl:source.includes('MET Norway')?'https://api.met.no/weatherapi/locationforecast/2.0/documentation':'',caption:available?'检索中心附近的区域预报 · 不是现场实测':'所选时段天气暂缺 · 保留天气不确定性',notice:available&&hours.some(h=>h.rain.includes('未提供'))?'部分时段缺少1小时降水数据，不能据此当作无雨。':''};
}
