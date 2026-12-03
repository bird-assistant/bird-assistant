export type InkPoint=[number,number];
export type JournalStroke={id:string;tool:'pen'|'marker';color:string;width:number;softness?:number;points:InkPoint[]};
export const INK_STROKE_LIMIT=64;
export function validJournalInk(value:unknown,width:number,height:number){
 if(value==null)return true;if(!Array.isArray(value)||value.length>INK_STROKE_LIMIT)return false;
 return new Set(value.map(s=>s?.id)).size===value.length&&value.every(s=>s&&typeof s.id==='string'&&s.id.length>0&&s.id.length<120&&['pen','marker'].includes(s.tool)&&/^#[0-9a-f]{6}$/i.test(s.color)&&Number.isFinite(s.width)&&s.width>=1&&s.width<=48&&(s.softness==null||Number.isFinite(s.softness)&&s.softness>=0&&s.softness<=1)&&Array.isArray(s.points)&&s.points.length>0&&s.points.length<=256&&s.points.every((p:unknown)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[1]>=0&&p[0]<=width&&p[1]<=height));
}
/** Midpoint quadratic curves remain inside the sampled polyline's convex hull. */
export function inkCurve(points:InkPoint[]){
 const curves:Array<{control:InkPoint;end:InkPoint}>=[];
 for(let i=1;i<points.length-1;i++){const a=points[i],b=points[i+1];curves.push({control:a,end:[(a[0]+b[0])/2,(a[1]+b[1])/2]});}
 return curves;
}
/** Nested coverage bands approximate a feathered edge without per-pixel work or a large blur surface. */
export function inkLayers(stroke:JournalStroke){
 const soft=Math.max(0,Math.min(1,stroke.softness||0)),target=stroke.tool==='marker'?.26:1;
 if(soft<.02)return [{width:stroke.width,alpha:target}];
 const scales=[1+soft*.5,1+soft*.25,1,1-soft*.2,1-soft*.4],coverage=[.035,.13,.42,.78,1];let previous=0;
 return scales.map((scale,i)=>{const cumulative=target*coverage[i],alpha=(cumulative-previous)/(1-previous);previous=cumulative;return {width:Math.max(.2,stroke.width*scale),alpha};});
}
export function drawJournalInk(ctx:WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D,strokes:JournalStroke[]=[]){
 for(const stroke of strokes){const first=stroke.points[0];if(!first)continue;const curves=inkCurve(stroke.points),last=stroke.points[stroke.points.length-1];ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=stroke.color;ctx.fillStyle=stroke.color;
  for(const layer of inkLayers(stroke)){ctx.globalAlpha=layer.alpha;ctx.lineWidth=layer.width;ctx.beginPath();
   if(stroke.points.length>1){ctx.moveTo(first[0],first[1]);if(typeof ctx.quadraticCurveTo==='function')for(const curve of curves)ctx.quadraticCurveTo(curve.control[0],curve.control[1],curve.end[0],curve.end[1]);else for(const p of stroke.points.slice(1,-1))ctx.lineTo(p[0],p[1]);ctx.lineTo(last[0],last[1]);ctx.stroke();}
   else {ctx.arc(first[0],first[1],layer.width/2,0,Math.PI*2);ctx.fill();}
  }ctx.restore();
 }
}
export function inkHit(stroke:JournalStroke,point:InkPoint,radius=12){
 const limit=radius+stroke.width*(1+(stroke.softness||0)*.5)/2,limit2=limit*limit;
 const hit=(a:InkPoint,b:InkPoint)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return (point[0]-a[0]-t*dx)**2+(point[1]-a[1]-t*dy)**2<=limit2;};
 let previous=stroke.points[0];if(stroke.points.length===1)return hit(previous,previous);
 for(const curve of inkCurve(stroke.points)){const start=previous;for(let i=1;i<=4;i++){const t=i/4,u=1-t,next:InkPoint=[u*u*start[0]+2*u*t*curve.control[0]+t*t*curve.end[0],u*u*start[1]+2*u*t*curve.control[1]+t*t*curve.end[1]];if(hit(previous,next))return true;previous=next;}}
 return hit(previous,stroke.points[stroke.points.length-1]);
}
export function appendInkPoint(points:InkPoint[],point:InkPoint){
 const last=points[points.length-1];if(last&&Math.hypot(last[0]-point[0],last[1]-point[1])<1)return;
 if(points.length>=256){for(let i=points.length-2;i>0;i-=2)points.splice(i,1);}points.push(point);
}
