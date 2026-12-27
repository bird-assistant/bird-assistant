// Run against painted controls. A centred line box can still have a zero-height
// font run when system-ui falls through to the CJK fallback on a WebView.
() => {
 const ctx=document.createElement('canvas').getContext('2d'),issues=[];
 let labels=0,paired=0,flat=0,maxGap=0;
 const mid=(r)=>r.top+r.height/2;
 for(const b of document.querySelectorAll('button,.bar h2, .chip, .brand')){
  const br=b.getBoundingClientRect();
  if (!br.width||b.closest('[hidden]')||br.height<2)continue;
  const tag=b.dataset.act||b.className||b.innerText.slice(0,12);
  const parts=Array.from(b.children);
  const simple=parts.length<3&&!parts.some(c=>!c.matches('svg,img,span')||(c.matches('span')&&c.children.length));
  if(!simple||!b.textContent.trim()||!/[一-龥]/.test(b.textContent))continue;
  const span=parts.find(c=>c.tagName==='SPAN')||b;
  const t=Array.from(span.childNodes).find(c=>c.nodeType===3&&c.data.trim());
  if(!t)continue;
  const r=document.createRange(); r.selectNodeContents(t);
  const boxes=Array.from(r.getClientRects()).filter(r=>r.width>0);
  if(!boxes.length)continue;
  const style=getComputedStyle(span);
  labels++;
  if(boxes.some(x=>x.height<=1))flat++;
  if(boxes.length!==1||style.textOverflow==='ellipsis')continue;
  const box=boxes[0],svg=parts.find(c=>c.matches('svg,img'));
  const flag=(kind,n)=>issues.push([tag,kind,Math.round(n*10)/10]);
  if(box.width>br.width+2)flag('wide',box.width-br.width);
  if(!svg||!svg.getBoundingClientRect().width||getComputedStyle(b).flexDirection!=='row')continue;
  const ir=svg.getBoundingClientRect();
  if(ir.right>box.left+1)continue;
  ctx.font=[style.fontWeight,style.fontSize,style.fontFamily].join(' ');
  const m=ctx.measureText(t.data.trim());
  const baseline=box.top+(box.height+m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2;
  const delta=baseline-(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2-mid(ir);
  if(!isFinite(delta))continue;
  paired++;maxGap=Math.max(maxGap,Math.abs(delta));
  if(Math.abs(delta)>2.6)flag('icon',delta);
  if(['primary','secondary'].some(k=>b.classList.contains(k))&&Math.abs(mid(ir)-mid(br))>2.1)flag('row',mid(ir)-mid(br));
 }
 return {labels,paired,flat,maxGap,issues};
}
