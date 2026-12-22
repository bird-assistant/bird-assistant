import {Cluster,mapPixel} from './map-clusters';
import {SavedPlace} from '../../services/saved-places';

/** A badge shares the cluster coordinate. Its native anchor keeps it above/right at every bearing. */
export function bookmarkMarkers(places:SavedPlace[],groups:Cluster[],zoom:number,rotate=0,skew=0){
  const world=256*2**zoom,angle=rotate*Math.PI/180,tilt=Math.cos(Math.min(60,Math.abs(skew))*Math.PI/180);
  const assignments=new Map<number,SavedPlace[]>(),standalone:SavedPlace[][]=[];
  for(const place of places){
    const point=mapPixel(place,zoom);let nearest=-1,best=34*34;
    groups.forEach((group,index)=>{
      const centre=mapPixel(group,zoom);let dx=point.x-centre.x;if(dx>world/2)dx-=world;else if(dx< -world/2)dx+=world;
      const dy=point.y-centre.y,x=dx*Math.cos(angle)+dy*Math.sin(angle),y=(-dx*Math.sin(angle)+dy*Math.cos(angle))*tilt,distance=x*x+y*y;
      if(distance<best){nearest=index;best=distance;}
    });
    if(nearest<0)standalone.push([place]);else assignments.set(nearest,[...(assignments.get(nearest)||[]),place]);
  }
  return [...Array.from(assignments,entry=>({items:entry[1],cluster:entry[0],point:groups[entry[0]]})),...standalone.map(items=>({items,cluster:-1,point:items[0]}))].map((entry,index)=>({
    places:entry.items,cluster:entry.cluster,marker:{id:2147483000+index,latitude:entry.point.latitude,longitude:entry.point.longitude,
      iconPath:entry.cluster>=0?'/assets/icons/map-bookmark-badge.png':'/assets/icons/map-bookmark-gold.png',width:entry.cluster>=0?32:26,height:entry.cluster>=0?40:32,
      anchor:entry.cluster>=0?{x:0,y:1}:{x:.5,y:.5},zIndex:entry.cluster>=0?10:2,
      callout:{content:'收藏 · '+entry.items.map(place=>place.name).join('、'),display:'BYCLICK' as const,padding:6,borderRadius:10,color:'#604400',bgColor:'#fff9e9'},
      ...(entry.items.length>1?{label:{content:String(entry.items.length),color:'#604400',fontSize:10,bgColor:'#fff9e9',borderRadius:5,padding:2,anchorX:10,anchorY:-34}}:{})
    }
  }));
}

/** Retain stable targets for delayed native taps while badges merge/split at another zoom. */
export class BookmarkTargets {
  private next=2000000000;
  private ids=new Map<string,number>();
  private targets=new Map<number,SavedPlace[]>();
  assign(entries:ReturnType<typeof bookmarkMarkers>){
    const current=new Set<number>();
    const markers=entries.map(entry=>{
      const key=JSON.stringify(entry.places.map(place=>place.id).sort());let id=this.ids.get(key);
      if(id===undefined){id=++this.next;this.ids.set(key,id);}
      this.targets.delete(id);this.targets.set(id,entry.places.map(place=>({...place})));current.add(id);
      return {...entry.marker,id};
    });
    for(const entry of this.targets){if(this.targets.size<=Math.max(512,current.size))break;if(!current.has(entry[0]))this.targets.delete(entry[0]);}
    for(const entry of this.ids)if(!this.targets.has(entry[1]))this.ids.delete(entry[0]);
    return markers;
  }
  get(id:number){return this.targets.get(id);}
}


/** Touch coordinates are window CSS pixels. The native map fills the field from
 * x=0, y=headerHeight on phones and wide layouts. Keep the whole action rail on screen. */
export function pinPosition(clientX:number,clientY:number,width:number,height:number,header:number){
  if(![clientX,clientY,width,height,header].every(Number.isFinite)||width<112||height<112)return null;
  const x=Math.round(Math.max(18,Math.min(width-18,clientX)));
  const y=Math.round(Math.max(20,Math.min(height-20,clientY-header)));
  const railX=Math.max(4,Math.min(width-108,x-52));
  return {x,y,railX,railY:y>=78?y-74:Math.min(height-48,y+24)};
}
