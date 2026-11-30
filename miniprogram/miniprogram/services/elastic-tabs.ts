/** A leading edge stretches first; the trailing edge catches up without moving the content. */
export function elasticTabStyle(from:number,to:number,count:number,settled=false,inset=4){
  const size=100/Math.max(1,count),left=(settled?to:Math.min(from,to))*size;
  const width=(settled?1:Math.abs(to-from)+1)*size;
  return `left:calc(${left}% + ${inset}px);width:calc(${width}% - ${inset*2}px)`;
}
