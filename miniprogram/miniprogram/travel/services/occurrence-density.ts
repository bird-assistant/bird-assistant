import {OccurrenceArea,occurrenceMarkers} from './occurrence-map';
import {mapPalette} from '../../services/map-style';
type Cell={latitude:number;longitude:number;records:number;names:string[];areaIds:string[]};
/** Bin disclosed public area centres, preserving counts. This is not an encounter probability. */
export function occurrenceDensity(areas:OccurrenceArea[],theme='light',layer=theme,selected=''){
 const valid=areas.filter(a=>Number.isFinite(a.latitude)&&Math.abs(a.latitude)<89&&Number.isFinite(a.longitude)&&Math.abs(a.longitude)<=180&&Number.isSafeInteger(a.records)&&a.records>0).slice(0,250);
 const latitude=valid[0]?.latitude||0,cos=Math.max(.15,Math.cos(latitude*Math.PI/180));let step=.02,cells=new Map<string,Cell>();
 for(let pass=0;pass<16;pass++){
  cells=new Map();for(const area of valid){const y=Math.floor(area.latitude/step),x=Math.floor(area.longitude/(step/cos)),id=y+','+x,old=cells.get(id);if(old){old.records+=area.records;old.names.push(area.name);old.areaIds.push(area.id);}else cells.set(id,{latitude:y*step,longitude:x*step/cos,records:area.records,names:[area.name],areaIds:[area.id]});}
  if(cells.size<=80)break;step*=2;
 }
 const band=(n:number)=>n>=20?3:n>=5?2:n>=2?1:0;
 const fills=mapPalette(theme).density,strokeColor=mapPalette(layer).densityStroke;
 // Keep the aggregation bins but render bounded circular symbols at disclosed centres.
 const byId=new Map(valid.map(a=>[a.id,a]));
 const polygons=[...cells.values()].map((cell,id)=>{
   const group=cell.areaIds.map(k=>byId.get(k)!).filter(Boolean);
   // Use precisely the same representative as densityLocators, including selection.
   const center=group.find(a=>a.id===selected)||group[0];
   const lat=center.latitude,lon=center.longitude;
   const r=step*(.21+.043*band(cell.records));
   const points=Array.from({length:24},(_,i)=>{
     const t=2*Math.PI*i/24;
     return {latitude:Math.max(-89.99,Math.min(89.99,lat+r*Math.sin(t))),longitude:Math.max(-180,Math.min(180,lon+r*Math.cos(t)/cos))};
   });
   return {id,points,fillColor:fills[band(cell.records)],strokeColor,strokeWidth:1,zIndex:1};
 });
 return {polygons,cells:[...cells.values()],cellKm:Math.round(step*1110)/10,records:valid.reduce((sum,a)=>sum+a.records,0)};
}

/** Keep a real disclosed point and its stable list index for each occupied cell.
 * Selecting another area in that cell moves its locator, never the search origin. */
export function densityLocators(areas:OccurrenceArea[],cells:Cell[],selected:string,theme:string){
 const byArea=new Map<string,Cell>(),seen=new Set<Cell>();
 for(const cell of cells)for(const id of cell.areaIds)byArea.set(id,cell);
 const birdsByArea=new Map(areas.map(area=>[area.id,area.birds]));
 let detail='';
 const all=occurrenceMarkers(areas,selected,theme),markers=[];
 for(let i=0;i<all.length;i++){
  const marker=all[i];
  const area=areas[i],cell=byArea.get(area.id),focused=area.id===selected;
  if(cell){
   if(seen.has(cell)||(!focused&&cell.areaIds.includes(selected)))continue;
   seen.add(cell);
  }
  const ids=cell?.areaIds??[area.id],names=new Set<string>();
  for(const id of ids)for(const bird of birdsByArea.get(id)??[])names.add(bird.name);
  const summary=(cell?'本格':'此区域')+' '+(cell?.records??area.records)+' 条 · '+ids.length+' 个区域';
  if(focused)detail=summary+' · '+[...names].join('、');
  const size=focused?26:20;
  markers.push({...marker,width:size,height:size,callout:{...marker.callout,content:summary,display:focused?'ALWAYS':'BYCLICK',fontSize:12,padding:5}});
 }
 return {markers,detail};
}
