/** A leading edge stretches first; the trailing edge catches up without moving the content. */
export function elasticTabStyle(from:number,to:number,count:number,settled=false,inset=4){
  const size=100/Math.max(1,count),left=(settled?to:Math.min(from,to))*size;
  const width=(settled?1:Math.abs(to-from)+1)*size;
  return `left:calc(${left}% + ${inset}px);width:calc(${width}% - ${inset*2}px)`;
}

type ElasticHost={data:Record<string,any>;setData:(patch:Record<string,unknown>)=>void;_unloaded?:boolean};
const movements=new WeakMap<object,Map<string,{timer:ReturnType<typeof setTimeout>;settled:string}>>();
/** Same stretch/catch-up sequence as the forum; a second tap owns the final position. */
export function moveElasticTab(host:ElasticHost,field:string,from:number,to:number,count:number){
 const active=movements.get(host)||new Map();movements.set(host,active);
 const previous=active.get(field);if(previous)clearTimeout(previous.timer);
 const settled=elasticTabStyle(to,to,count,true);host.setData({[field]:elasticTabStyle(from,to,count)});
 const timer=setTimeout(()=>{active.delete(field);if(!host._unloaded)host.setData({[field]:settled});},130);active.set(field,{timer,settled});
}
export function clearElasticTabs(host:ElasticHost,field?:string){
 const active=movements.get(host);if(!active)return;
 for(const entry of active){const name=entry[0],value=entry[1];if(field&&name!==field)continue;clearTimeout(value.timer);active.delete(name);if(!host._unloaded)host.setData({[name]:value.settled});}
}
