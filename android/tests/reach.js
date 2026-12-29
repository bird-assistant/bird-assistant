() => {
 const viewport=document.querySelector('#overlay [role=dialog]')||document;
 const blocked=[],occluded=[];
 let sampled=0;
 for(const el of viewport.querySelectorAll('button,input,textarea,select,summary,a[href]')){
  if(el.disabled||el.closest('[hidden],[inert], [aria-hidden=true]'))continue;
  // Closed <details> children can retain their last rectangle until paint.
  const closed=el.closest('details:not([open])');
  if(closed&&!closed.querySelector('summary')?.contains(el))continue;
  const r=el.getBoundingClientRect();
  if(!r.width||!r.height||r.left<-.5||r.top<-.5||r.bottom>innerHeight+.5||r.right>innerWidth+.5)continue;
  const style=getComputedStyle(el);
  if(style.visibility==='hidden'||style.opacity==='0'||style.pointerEvents==='none')continue;
  const x=r.left+r.width/2,y=r.top+r.height/2;
  const top=document.elementFromPoint(x,y);
  sampled++;
  if(el.contains(top))continue;
  const desc=node=>node?(node.dataset.act||node.id||node.className.baseVal||node.className||node.tagName):'outside';
  const note=[desc(el),desc(top?.closest('button,[data-act]')||top),Math.round(x),Math.round(y)];
  // A scrollable row can pass behind the bottom bar. Verify a centered tap
  // after a real scroll, then restore all scroll containers before capture.
  const scroll=[];
  for(let parent=el.parentElement;parent;parent=parent.parentElement){
   if(parent.scrollHeight>parent.clientHeight||parent.scrollWidth>parent.clientWidth)
    scroll.push([parent,parent.scrollLeft,parent.scrollTop]);
  }
  el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
  const b=el.getBoundingClientRect();
  const test=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
  for(const [parent,x,y] of scroll){parent.scrollTop=y;parent.scrollLeft=x;}
  if(el.contains(test))occluded.push(note);
  else blocked.push(note);
 }
 return {sampled,blocked,occluded};
}
