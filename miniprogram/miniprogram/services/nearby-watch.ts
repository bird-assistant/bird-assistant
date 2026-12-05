export type WatchBird={id:string;name:string};
let birds:WatchBird[]=[];
export function nearbyWatch(){return birds.map(bird=>({...bird}));}
export function replaceNearbyWatch(selected:WatchBird[]){
  birds=[];
  for(const bird of selected)watchNearby(bird);
  return nearbyWatch();
}
export function watchNearby(bird:WatchBird){
  if(!bird.id||!bird.name)return nearbyWatch();
  if(birds.length<5&&!birds.some(row=>row.id===bird.id))birds=[...birds,bird];
  return nearbyWatch();
}
export function unwatchNearby(id:string){birds=birds.filter(row=>row.id!==id);return nearbyWatch();}

export function nearbyEvidence(items:any[],radius:number){
  return items.filter(row=>typeof row.km==='number'&&row.km<=radius).map(row=>({
    ...row,placeName:row.placeName||'公开观测区域',distance:row.km+' 公里',latest:row.latest||'日期未注明'
  }));
}
export function departureScene(hour:number){
  return hour>=5&&hour<9?'dawn':hour>=9&&hour<17?'day':hour>=17&&hour<19?'dusk':'night';
}
