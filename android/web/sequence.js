'use strict';
// Move only on the photo grip. The text and the rest of the sheet still
// scroll normally. Releasing or cancelling commits at most one order change.
const Sequence=(()=>{
 function mount(el,items,apply){
  if(!el||items.length<2)return;
  const rows=Array.from(el.querySelectorAll('.sequence-row'));
  const sheet=el.closest('.sheet');
  const sort=el.querySelector('.sequence-sort');
  const keys=items.map(r=>r.date?r.date+' '+(r.observedTime||'23:59'):'z');
  if(sort){
   sort.hidden=new Set(keys).size===1;
   sort.onclick=()=>{
    const byTime=items.map((_,i)=>i).sort((a,b)=>keys[a].localeCompare(keys[b])||a-b);
    if(byTime.every((i,n)=>i===n))return toast('已经按时间排好了');
    apply(byTime,'已按观察时间从早到晚排列');
   };
  }
  for(const [from,node] of rows.entries()){
   const grip=node.querySelector('.sequence-grip');
   let start=null,raf=0;
   const stop=cancel=>{
    if(!start)return;
    const {at}=start;
    start=null;cancelAnimationFrame(raf);
    for(const entry of rows){entry.classList.remove('lifted');entry.style.transform='';}
    if(cancel||at===from||!el.isConnected||!node.isConnected)return;
    const next=rows.map((_,i)=>i);next.splice(at,0,...next.splice(from,1));
    apply(next,'已移至第 '+(at+1)+' 张');
   };
   const draw=()=>{
    raf=0;
    if(!start||!node.isConnected||!el.isConnected)return stop(true);
    const s=start,bounds=sheet.getBoundingClientRect();
    const edge=42;
    const nudge=Math.max(-12,Math.min(12,Math.round(
      (Math.min(0,s.y-bounds.top-edge)+Math.max(0,s.y-bounds.bottom+edge))*.38)));
    const before=sheet.scrollTop;
    if(nudge)sheet.scrollTop+=nudge;
    const delta=s.y-s.origin+sheet.scrollTop-s.scroll;
    const y=Math.max(s.tops[0]-s.tops[from],Math.min(s.tops[rows.length-1]-s.tops[from],delta));
    const center=s.tops[from]+s.heights[from]/2+y;
    let at=from;
    while(at>0&&center<s.tops[at]-3)at--;
    while(at<rows.length-1&&center>s.tops[at+1]+3)at++;
    if(s.at!==at)Outing.hit();
    s.at=at;
    rows.forEach((r,i)=>{
     const offset=i===from?y:i>from&&i<=at?-s.heights[from]:i<from&&i>=at?s.heights[from]:0;
     r.style.transform=offset?'translateY('+offset+'px)':'';
    });
    if(sheet.scrollTop!==before)raf=requestAnimationFrame(draw);
   };
   grip.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||!node.isConnected)return;
    capturePaper(grip,e);
    const bounds=rows.map(r=>r.getBoundingClientRect());
    start={id:e.pointerId,y:e.clientY,origin:e.clientY,scroll:sheet.scrollTop,at:from,
     tops:bounds.map(r=>r.top),heights:bounds.map(r=>r.height)};
    node.classList.add('lifted');
   };
   grip.onpointermove=e=>{
    if(!start||e.pointerId!==start.id)return;
    start.y=e.clientY;
    if(!raf)raf=requestAnimationFrame(draw);
   };
   grip.onpointerup=e=>{
    if(!start||e.pointerId!==start.id)return;
    cancelAnimationFrame(raf);start.y=e.clientY;draw();stop(false);
   };
   grip.onlostpointercapture=grip.onpointercancel=()=>stop(true);
   paperTouches(grip);
  }
 }
 return {mount};
})();
