import {mapPalette} from '../../services/map-style';
import {WatchBird} from '../../services/nearby-watch';
import {clusterMarker} from '../../services/map-presentation';

export interface OccurrencePlace {id:string;placeName?:string;km:number;records:number;latest?:string;displayLocation:{latitude:number;longitude:number};}
export interface OccurrenceRow extends WatchBird {places:OccurrencePlace[];error:string;limited:boolean;}
export interface OccurrenceArea {id:string;name:string;latitude:number;longitude:number;km:number;distance:string;records:number;latest:string;birds:WatchBird[];birdLabel:string;band:string;}
const point=(p:OccurrencePlace['displayLocation'])=>p&&Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=90&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180;

/** The API groups approved public records by their already disclosed area. */
export function occurrenceAreas(rows:OccurrenceRow[],radius:number,only=''):OccurrenceArea[]{
  const areas=new Map<string,OccurrenceArea>(),seen=new Set<string>();
  for(const row of rows.slice(0,5)){
    if(row.error||only&&only!==row.id)continue;
    for(const place of row.places.slice(0,50)){
      if(!point(place.displayLocation)||!Number.isFinite(place.km)||place.km<0||place.km>radius||!Number.isSafeInteger(place.records)||place.records<1)continue;
      const p=place.displayLocation,id=p.latitude+','+p.longitude,key=row.id+'/'+id;
      if(seen.has(key))continue;seen.add(key);
      const latest=/^\d{4}-\d{2}-\d{2}$/.test(place.latest||'')?place.latest!:'';
      let area=areas.get(id);
      if(!area){area={id,name:place.placeName||'公开观测区域',...p,km:place.km,distance:place.km+' 公里',records:0,latest:'',birds:[],birdLabel:'',band:''};areas.set(id,area);}
      area.records+=place.records;area.birds.push({id:row.id,name:row.name});if(latest>area.latest)area.latest=latest;
    }
  }
  return [...areas.values()].map(area=>({...area,birdLabel:area.birds.map(b=>b.name).join('、'),latest:area.latest||'日期未注明',band:area.records>=20?'20条以上':area.records>=5?'5–19条':'1–4条'})).sort((a,b)=>a.km-b.km||b.records-a.records||a.id.localeCompare(b.id));
}
/** Same centered count badges as the home map; the callout stays readable before PNG readiness. */
export function occurrenceMarkers(areas:OccurrenceArea[],selected='',theme='light'){
  const palette=mapPalette(theme);
  return areas.map((area,i)=>({...clusterMarker({...area,count:area.records},i,4,theme),id:5000+i,width:44,height:44,zIndex:area.id===selected?4:3,
    callout:{content:area.records+' 条',display:'ALWAYS' as const,padding:8,borderRadius:16,fontSize:14,color:palette.count,bgColor:palette.publicFill}}));
}
export function occurrenceCircles(areas:OccurrenceArea[],selected='',theme='light'){
  const colour=mapPalette(theme).ripple;
  return areas.map(area=>({latitude:area.latitude,longitude:area.longitude,radius:900,strokeWidth:area.id===selected?2:1,color:colour+(area.id===selected?'BD':'40'),fillColor:colour+(area.id===selected?'24':'0F')}));
}
export function occurrenceDates(days:number,today:string){
  if(![0,7,30,90,365].includes(days)||!/^\d{4}-\d{2}-\d{2}$/.test(today)||!Number.isFinite(Date.parse(today)))throw new Error('请选择有效的观察日期范围。');
  return {endDate:today,...(days?{startDate:new Date(Date.parse(today+'T00:00:00Z')-(days-1)*86400000).toISOString().slice(0,10)}:{})};
}
