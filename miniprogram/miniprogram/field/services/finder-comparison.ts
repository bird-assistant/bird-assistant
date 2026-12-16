import {WatchBird} from '../../services/nearby-watch';
import {occurrenceAreas,OccurrenceArea,OccurrenceRow} from './occurrence-map';

export interface ComparisonOptions {
 birds:WatchBird[]; rows:OccurrenceRow[]; radius:number; only:string;
 priorityBird:string; matchAll:boolean; nearFirst:boolean; compareLimit:number;
}
function dated(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return '';
 const d=new Date(value+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value?value:'';
}

/** Compare only the same disclosed areas as the public map. Never merge nearby coordinates
 * or infer absence from a truncated list. Keep per-species dates independent. */
export function comparePublicAreas(state:ComparisonOptions,publicAreas:OccurrenceArea[]){
 const {rows,only,radius,priorityBird,nearFirst}=state;
 const targets=state.birds.filter(b=>!only||b.id===only).slice(0,5);
 const evidence=targets.map(bird=>{
  const row=rows.find(row=>row.id===bird.id);
  const places=new Map((row?occurrenceAreas([row],radius):[]).map(a=>[a.id,dated(a.latest)]));
  return {...bird,places,missing:!row||!!row.error?'未读取':row.limited?'未在前50区':'本期未见记录'};
 });
 const scoped=state.matchAll&&targets.length>1;
 const all=publicAreas.map(area=>{
  const dates:string[]=[];let preferred=false;
  const details=evidence.map(bird=>{
   const latest=bird.places.get(area.id);
   if(latest===undefined)return bird.name+' · '+bird.missing;
   dates.push(latest);if(bird.id===priorityBird)preferred=true;
   return bird.name+' · '+(latest||'日期未注明');
  });
  const oldest=dates.sort()[0]||'';
  return {id:area.id,name:area.name,km:area.km,distance:area.distance,details,preferred,oldest,count:dates.length};
 }).filter(site=>site.count);
 const best=all.reduce((n,s)=>Math.max(s.count,n),0);
 const matches=all.filter(site=>!scoped||site.count===targets.length);
 matches.sort((a,b)=>Number(b.preferred)-Number(a.preferred)||(nearFirst?a.km-b.km:0)||
   b.count-a.count||b.oldest.localeCompare(a.oldest)||a.km-b.km||a.id.localeCompare(b.id));
 const ids=new Set(matches.map(site=>site.id));
 // Marker indices remain in the map's own order. Only sort the displayed list.
 return {areas:publicAreas.filter(area=>ids.has(area.id)),
  comparison:{sites:matches.slice(0,state.compareLimit),total:matches.length,best,targets:targets.length,
   partial:scoped&&!matches.length&&best>0,incomplete:evidence.some(b=>b.missing!=='本期未见记录')}};
}
