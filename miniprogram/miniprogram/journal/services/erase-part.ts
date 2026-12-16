import {InkPoint,JournalStroke,INK_STROKE_LIMIT,inkCurve} from '../../services/journal-ink';

type Path=InkPoint[];
// Split a polyline at the exact entry/exit points of the eraser disk, including
// long straight strokes where neither sampled endpoint lies inside the disk.
function cut(points:Path,center:InkPoint,r:number):Path[]{
 const result:Path[]=[];
 const inside=(p:InkPoint)=>(p[0]-center[0])**2+(p[1]-center[1])**2<r*r;
 if(points.length===1)return inside(points[0])?[]:[points];
 let piece:Path=inside(points[0])?[]:[points[0]],changed=false;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1],x=a[0]-center[0],y=a[1]-center[1];
  const len=dx*dx+dy*dy,dot=x*dx+y*dy,det=dot*dot-len*(x*x+y*y-r*r);
  const root=Math.sqrt(Math.max(0,det)),enter=Math.max(0,(-dot-root)/len),exit=Math.min(1,(-dot+root)/len);
  if(len>0&&enter+1e-8<exit){
   changed=true;
   if(enter>0)piece.push([a[0]+dx*enter,a[1]+dy*enter]);
   if(piece.length>1)result.push(piece);
   piece=exit<1?[[a[0]+dx*exit,a[1]+dy*exit],b]:[];
  }else if(piece.length)piece.push(b);
 }
 if(!changed)return [points];
 if(piece.length>1)result.push(piece);
 return result;
}
function flatten(path:Path){
 if(path.length<3)return path;
 const points=[path[0]];
 for(const curve of inkCurve(path)){
  const p=points[points.length-1];
  for(let j=1;j<=4;j++){
   const t=j/4,u=1-t;
   points.push([0,1].map(k=>u*u*p[k]+2*t*u*curve.control[k]+t*t*curve.end[k]) as InkPoint);
  }
 }
 points.push(path[path.length-1]);return points;
}
let sequence=0;
export function erasePart(strokes:JournalStroke[],a:InkPoint,b:InkPoint,size:number):JournalStroke[]|null{
 const count=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/Math.max(1,size*.75)));
 const result:JournalStroke[]=[];
 for(const s of strokes){
  const r=size+s.width*(1+(s.softness||0)*.5)/2;
  const left=Math.min(a[0],b[0])-r,right=Math.max(a[0],b[0])+r,top=Math.min(a[1],b[1])-r,bottom=Math.max(a[1],b[1])+r;
  if(s.points.every(p=>p[0]<left)||s.points.every(p=>p[0]>right)||s.points.every(p=>p[1]<top)||s.points.every(p=>p[1]>bottom)){result.push(s);continue;}
  const original=flatten(s.points);let paths=[original];
  for(let i=0;i<=count&&paths.length;i++){
   const center:InkPoint=[a[0]+(b[0]-a[0])*i/count,a[1]+(b[1]-a[1])*i/count],next:Path[]=[];
   for(const path of paths)next.push(...cut(path,center,r));
   paths=next;
  }
  if(paths.length===1&&paths[0]===original){result.push(s);continue;}
  for(let i=0;i<paths.length;i++){
   const path=paths[i],points=path.length<=256?path:Array.from({length:256},(_,j)=>path[Math.round(j*(path.length-1)/255)]);
   result.push({...s,id:i===0?s.id:'rub-'+Date.now().toString(36)+'-'+(++sequence),points});
  }
 }
 if(result.length>INK_STROKE_LIMIT)return null;
 return result.length===strokes.length&&result.every((s,i)=>s===strokes[i])?strokes:result;
}
