import {OccurrenceArea} from './occurrence-map';
import {mapPalette} from '../../services/map-style';
type Cell={latitude:number;longitude:number;records:number;names:string[]};
/** Bin disclosed public area centres, preserving counts. This is not an encounter probability. */
export function occurrenceDensity(areas:OccurrenceArea[],theme='light',layer=theme){
 const valid=areas.filter(a=>Number.isFinite(a.latitude)&&Math.abs(a.latitude)<89&&Number.isFinite(a.longitude)&&Math.abs(a.longitude)<=180&&Number.isSafeInteger(a.records)&&a.records>0).slice(0,250);
 const latitude=valid[0]?.latitude||0,cos=Math.max(.15,Math.cos(latitude*Math.PI/180));let step=.02,cells=new Map<string,Cell>();
 for(let pass=0;pass<16;pass++){
  cells=new Map();for(const area of valid){const y=Math.floor(area.latitude/step),x=Math.floor(area.longitude/(step/cos)),id=y+','+x,old=cells.get(id);if(old){old.records+=area.records;old.names.push(area.name);}else cells.set(id,{latitude:y*step,longitude:x*step/cos,records:area.records,names:[area.name]});}
  if(cells.size<=80)break;step*=2;
 }
 const band=(n:number)=>n>=20?3:n>=5?2:n>=2?1:0;
 const fills=mapPalette(theme).density,strokeColor=mapPalette(layer).densityStroke;
 const polygons=[...cells.values()].map((cell,id)=>({id,points:[{latitude:Math.max(-89.99,cell.latitude),longitude:Math.max(-180,cell.longitude)},{latitude:Math.min(89.99,cell.latitude+step),longitude:Math.max(-180,cell.longitude)},{latitude:Math.min(89.99,cell.latitude+step),longitude:Math.min(180,cell.longitude+step/cos)},{latitude:cell.latitude,longitude:Math.min(180,cell.longitude+step/cos)}],fillColor:fills[band(cell.records)],strokeColor,strokeWidth:1,zIndex:1}));
 return {polygons,cells:[...cells.values()],cellKm:Math.round(step*1110)/10,records:valid.reduce((sum,a)=>sum+a.records,0)};
}
