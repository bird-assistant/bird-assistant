/** Set a final rectangle once. The host interpolates its edges from the current
 * presentation, including on a reversal. A delayed rear edge gives the stretch.
 * Width cannot shrink below one cell or push the leading edge outside the rail.
 * With reduced motion the same rectangle takes effect in the first paint. */
export function elasticTabStyle(from:number,to:number,count:number,settled=false,inset=4){
 const n=Number.isFinite(count)?Math.max(1,Math.floor(count)):1;
 const cell=(i:number)=>Number.isFinite(i)?Math.max(0,Math.min(n-1,Math.floor(i))):0;
 const a=cell(from),b=cell(to),x=Math.max(0,inset);
 const delay=settled||a===b?0:Math.abs(a-b)>1?108:88;
 return 'left:calc('+(b*100/n)+'% + '+x+'px);right:calc('+((n-b-1)*100/n)+'% + '+x+'px);width:auto;min-width:calc('+(100/n)+'% - '+(2*x)+'px);--edge-l:'+(b>a?delay:0)+'ms;--edge-r:'+(b<a?delay:0)+'ms';
}
type ElasticHost={data:Record<string,any>;setData:(patch:Record<string,unknown>)=>void;_unloaded?:boolean};
const movements=new WeakMap<object,Map<string,{settled:string;at:number}>>();
/** A second tap during travel should never wait for an edge already at its destination. */
export function elasticDestination(host:ElasticHost,field:string,from:number,to:number,count:number){
 const active=movements.get(host)||new Map<string,{settled:string;at:number}>();movements.set(host,active);
 const previous=active.get(field),at=Date.now(),settled=elasticTabStyle(to,to,count,true);
 active.set(field,{settled,at});
 return previous&&at-previous.at>=0&&at-previous.at<290?settled:elasticTabStyle(from,to,count);
}
export function moveElasticTab(host:ElasticHost,field:string,from:number,to:number,count:number){
 if(host._unloaded)return;
 host.setData({[field]:elasticDestination(host,field,from,to,count)});
}
export function clearElasticTabs(host:ElasticHost,field?:string){
 const active=movements.get(host);if(!active)return;
 for(const entry of active){
  const name=entry[0],value=entry[1].settled;if(field&&name!==field)continue;
  active.delete(name);
  if(!host._unloaded&&host.data[name]!==value)host.setData({[name]:value});
 }
 if(!active.size)movements.delete(host);
}
