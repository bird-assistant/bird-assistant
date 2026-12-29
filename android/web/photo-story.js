'use strict';
// Build the mini-program brief from the active page only. The model sees
// short public aliases. No device ids, source paths or implicit journal text.
const PhotoStory=(()=>{
 const P=PaperKit;
 function canExpand(book,leaf,photos){
  return P.journalPages(book).length===1&&photos.length>0&&photos.length<=4&&P.managedPage(leaf);
 }
 function brief(s,picks,prompt,expand){
  if(expand&&(!canExpand(s.book,s.leaf,s.photos)||picks.length!==s.photos.length))
   throw Error('逐图成页需要勾选封面全部照片。');
  const safe=P.copy(s.leaf);
  const ids=picks.map(p=>p.id);
  // Renumber unselected images too, to avoid collisions with imported ids.
  const mapping=new Map(s.photos.map((p,i)=>[p.id,ids.includes(p.id)?'p'+ids.indexOf(p.id):'skip'+i]));
  const alias=id=>mapping.get(id);
  for(const e of safe.elements){
   if(e.type==='photo')e.id=alias(e.id);
   else if(e.type==='text'){
    if(e.photoId)e.photoId=alias(e.photoId);
    // The page geometry still matters for measuring available space.
    // The private text fields are stripped before serialization below.
   }
  }
  const options={destination:'overview',selectedId:'',placement:0,includeTitle:true,
   includeCaptions:!!picks.length,purpose:'照片手帐',prompt,photoIds:ids.map(alias)};
  let plan;
  try{
   plan=P.journalWritingBrief(safe,options).input;
  }catch(e){
   // Long private captions are deliberately excluded from this request.
   if(!String(e.message).includes('合计过长'))throw e;
   for(const el of safe.elements)if(el.type==='text'){el.title='';el.text='';}
   plan=P.journalWritingBrief(safe,options).input;
  }
  const spec=JSON.parse(plan.prompt);
  delete spec.existingText;delete spec.selectedNotes;
  spec.layoutPlan.ratio=s.ratio;
  spec.layoutPlan.captionMaxChars=16;
  spec.layoutPlan.detailPages=expand;
  if(expand)delete spec.compact;
  plan.prompt=JSON.stringify(spec);
  if(plan.prompt.length>2000)throw Error('请缩短写作要求后再试。');
  plan.images=ids.map((_,i)=>({id:'p'+i,label:'照片 '+(i+1)}));
  return plan;
 }
 function parse(payload,raw,picks,prompt){
  const result=P.parseJournalSuggestion(raw,payload),ids=picks.map(p=>p.id);
  if(picks.length&&JSON.stringify(raw.imageReceipt)!==JSON.stringify(payload.images.map(m=>m.id)))
   throw Error('回复没有确认所选照片，未采用。');
  const local=id=>ids[payload.images.findIndex(row=>row.id===id)];
  if(result.design.lead)result.design.lead=local(result.design.lead);
  for(const item of [...(result.design.prints||[]),...(result.captions||[])])item.id=local(item.id);
  const directions=P.photoDirections(prompt,ids);
  if(directions.tilt===0)for(const item of result.design.prints||[])item.rotation=0;
  const expand=JSON.parse(payload.prompt).layoutPlan.detailPages;
  if(expand){
   if((result.captions||[]).length!==ids.length)throw Error('图注未覆盖所有照片。原稿已保留，请重新生成。');
   result.captions.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));
  }
  return {result,ids,directions,expand,limit:payload.maxChars};
 }
 function project(s,expand){
  const {result,ids,directions}=s.answer;
  const source=P.copy(s.leaf);
  if(expand){
   if(!s.answer.expand||!canExpand(s.book,s.leaf,s.photos))throw Error('封面已变化，请重新生成。');
   // Inner pages exist only in the detached proof. Use the original photos
   // in source order, never the possibly different order in the reply.
   const pages=P.journalPages(s.book);
   for(const photo of s.photos){
    const caption=result.captions.find(c=>c.id===photo.id);
    if(!caption||!caption.text.trim())throw Error('请保留每张照片的图注。');
    const inner=P.makeJournal([{src:photo.src,width:photo.iw,height:photo.ih,persisted:true,label:''}],
     caption.text,s.leaf.ratio,result.design.style);
    inner.elements=inner.elements.filter(e=>!e.photoId);
    if(!P.composePage(inner,{},true))throw Error('这一页放不下，请缩短图注。');
    pages.push(P.journalPages(inner)[0]);
   }
   Object.assign(source,{version:2,pages,activePageId:pages[0].id,coverPageId:pages[0].id});
  }
  const context={docId:source.id,pageId:P.journalPageId(source),before:P.journalFingerprint(source),
   destination:'overview',placement:0,includeTitle:!!result.title.trim(),includeCaptions:true,
   photoIds:ids,purpose:'照片手帐',directions};
  const d=P.applyJournalWriting(source,context,result,!!s.photos.length).document;
  if(expand){
   for(const page of d.pages.slice(1)){
    const head=page.elements.find(e=>e.id===page.headingId);
    if(!head||!head.text.trim())throw Error('内页没有生成，可改用「采用图文」只调整封面。');
   }
   P.syncJournalPages(d);
  }
  return d;
 }
 return {canExpand,brief,parse,project};
})();
