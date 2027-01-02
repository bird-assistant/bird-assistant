'use strict';
// Build editable pages on detached documents. Layout calculations are local.
// The writing service receives aliases and image shape, never document ids.
const StoryBook=(()=>{
 const P=PaperKit;
 const photos=d=>d.elements.filter(e=>e.type==='photo');
 const heading=d=>P.journalHeading(d);
 function page(asset,name,body,ratio,style,look={},preferred='auto'){
  const leaf=P.makeJournal([{...asset,label:''}],name,ratio,style);
  leaf.elements=leaf.elements.filter(e=>!e.photoId);
  const first=P.copy(leaf);
  if(!P.composePage(first,look,true))throw Error('无法排入这张照片，请调整画幅。');
  const h=heading(first);
  h.text=body;h.maxLines=0;
  let best,score=-1;
  // Select the largest readable print, taking the actual paragraph height,
  // photo aspect and rotated print bounds into account.
  for(const layout of [undefined,'side','stack']){
   const d=P.copy(first);
   if(!P.composePage(d,{...look,layout,creation:true}))continue;
   const p=photos(d)[0],t=heading(d),rad=Math.abs(p.rotation*Math.PI/180);
   const dx=(p.w*Math.cos(rad)+p.h*Math.sin(rad))/2,dy=(p.h*Math.cos(rad)+p.w*Math.sin(rad))/2;
   const cx=p.x+p.w/2,cy=p.y+p.h/2;
   if(cx-dx<0||cx+dx>d.width||cy-dy<0||cy+dy>d.height||P.textLayout(t,d).overflow||
     (cx+dx>t.x&&cx-dx<t.x+t.w&&cy+dy>t.y&&cy-dy<t.y+t.h))continue;
   // When adding prose, rank usable photo area after aspect fitting.
   // Keep the empty starter layout identical so untouched older books
   // still match the edit-protection check in canExpand.
   const source=p.iw>0&&p.ih>0?p.iw/p.ih:p.w/p.h;
   const fit=Math.min(source*p.h/p.w,p.w/(p.h*source));
   const area=p.w*p.h*(body.trim()?(.25+.75*fit):1);
   const side=p.x>=t.x+t.w-1;
   if(preferred==='side'&&!side||preferred==='stack'&&side)continue;
   if(area>score){best=d;score=area;}
  }
  if(!best)throw Error('内页文字放不下，请缩短这一页的文字或更换画幅。');
  return P.journalPages(best)[0];
 }
 function build(cover,assets,title,ratio,style,look={}){
  const pages=P.journalPages(cover);
  for(const item of assets)pages.push(page(item,item.label||title,item.body||'',ratio,style,look));
  return {...cover,version:2,pages,coverPageId:pages[0].id,activePageId:pages[0].id};
 }
 function canExpand(book,leaf){
  if(!photos(leaf).length||!P.managedPage(leaf))return false;
  if(book.version===1||book.pages.length===1)return true;
  if(book.activePageId!==book.coverPageId||book.pages[0].id!==book.coverPageId||
    book.pages.length!==photos(leaf).length+1)return false;
  // Existing pages may have been moved or decorated. Only replace an untouched
  // starter page, and never one with handwriting, an added object or a crop.
  return photos(leaf).every((p,i)=>{
   const inner=book.pages[i+1],items=photos(inner),h=heading(inner);
   if(items.length!==1||items[0].src!==p.src||!h||h.text.trim()||!P.managedPage(inner)||
     inner.backgroundImage||(inner.strokes||[]).length)return false;
   // Reconstruct a blank leaf with the same local title. IDs are random.
   // Include typography, layer order, color, crop, rotation and geometry.
   try{
    const ref=page({src:p.src,width:p.iw,height:p.ih,persisted:p.persisted},h.title,'',book.ratio,inner.style);
    const stamp=d=>JSON.stringify([d.background,d.paper,d.variant,d.elements],
     (k,v)=>k==='id'?undefined:v);
    return stamp(ref)===stamp(inner);
   }catch{return false;}
  });
 }
 function expand(book,leaf,answer){
  if(!canExpand(book,leaf))throw Error('内页已编辑，未改动其他页面。');
  const pages=P.journalPages(book);
  const fresh=pages.length===1;
  const changed=[];
  for(const [i,p] of photos(leaf).entries()){
   if(!answer.ids.includes(p.id))continue;
   const caption=(answer.result.captions||[]).find(c=>c.id===p.id);
   if(!caption)continue;
   const body=caption.note||caption.text;
   if(fresh){
    const next=page({src:p.src,width:p.iw,height:p.ih,persisted:p.persisted},
      caption.note?caption.text:'观察手记 '+(i+1),body,leaf.ratio,leaf.style);
    pages.push(next);changed.push(next.id);
   }else{
    const inner=P.journalPageDocument(book,pages[i+1].id);
    const h=heading(inner);h.text=body;h.maxLines=0;
    if(!P.composePage(inner,{creation:true})||P.textLayout(h,inner).overflow)
     throw Error('第 '+(i+2)+' 页放不下，请缩短说明。');
    // Retain the original page identity, photo crop, custom title and style.
    const id=pages[i+1].id;
    pages[i+1]={...P.journalPages(inner)[0],id};changed.push(id);
   }
  }
  if(!changed.length)throw Error('这次没有逐图说明，可仅应用封面或重新生成。');
  if(pages.length>P.JOURNAL_PAGE_LIMIT)throw Error('页数超出限制。');
  const next={...book,version:2,pages,coverPageId:pages[0].id,activePageId:pages[0].id};
  return {next,changed};
 }
 return {page,build,canExpand,expand};
})();
