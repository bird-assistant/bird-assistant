'use strict';
// Avoid decoding and laying out a whole archive on the UI thread. The
// expanded length is local to the current filter or calendar selection.
const LogList=(()=>{
 const size=32;
 let list=[],shown=0,observer=null,lookup=new WeakMap();
 const windows=new Map();
 let owner='';
 function matches(r,term){
  if(!term)return true;
  let text=lookup.get(r);
  if(text===undefined){
   text=[r.name,r.latin,r.place,r.note,r.date].join(' ').toLowerCase();
   lookup.set(r,text);
  }
  return text.includes(term);
 }
 function row(r){
  const details=[r.date||'日期未知',r.observedTime,Outing.count(r),r.place].filter(Boolean).join(' · ');
  const thumb=r.photo?'<img src="'+esc(tileSource(r.photo))+'" loading="lazy" decoding="async" alt="">':icon('journal');
  return '<button data-act="open:'+esc(r.id)+'" data-hold="logs:menu,'+esc(r.id)+'" aria-description="长按打开观察操作" class="cell log-entry">'+
   thumb+'<div class="body">'+esc(r.name)+'<small>'+esc(details)+'</small></div>'+
   (r.fav?'<span class="saved" aria-label="已珍藏">'+icon('mark',17,true)+'</span>':'')+icon('right',16)+'</button>';
 }
 function unbind(){
  if(observer)observer.disconnect();
  observer=null;list=[];owner='';shown=0;
  if(!records().length){windows.clear();lookup=new WeakMap();}
 }
 function more(){
  if(shown>=list.length)return '';
  return '<button id="more-observations" data-act="logs:more" class="secondary top">继续查看 · '+shown+' / '+list.length+'</button>';
 }
 function html(rows,key){
  unbind();
  owner=page;list=rows;
  const prior=windows.get(owner);
  shown=Math.min(list.length,prior&&prior.key===key?prior.n:size);
  windows.set(owner,{key,n:shown});
  return '<div id="log-stream">'+list.slice(0,shown).map(row).join('')+more()+'</div>';
 }
 function bind(){
  const button=$('#more-observations');
  if(!button||!window.IntersectionObserver)return;
  if(observer)observer.disconnect();
  observer=new IntersectionObserver(entries=>{
   if(button.isConnected&&entries.some(e=>e.isIntersecting))append();
  },{rootMargin:'0px 0px 520px'});
  observer.observe(button);
 }
 function append(){
  const el=$('#more-observations');if(!el||page!==owner)return;
  if(observer)observer.disconnect();
  const start=shown,focused=el===document.activeElement;
  shown=Math.min(list.length,start+size);
  windows.get(owner).n=shown;
  el.outerHTML=list.slice(start,shown).map(row).join('')+more();
  if(focused)$('#log-stream').children[start]?.focus({preventScroll:true});
  bind();
 }
 function act(arg){
  const [key,id]=arg.split(',');
  if(key==='more')return append();
  const r=byId(id);if(!r)return;
  if(key==='menu'){
   Outing.hit();
   return sheet(r.name||'待辨认',[r.date,r.observedTime,Outing.count(r)].filter(Boolean).join(' · '),
    '<div id="log-menu">'+btn('logs:pin,'+id,r.fav?'取消珍藏':'珍藏这条观察','primary','mark')+
    (r.date?btn('logs:date,'+id,'查看同日记录','secondary top','calendar'):'')+
    (r.photo?btn('logs:book,'+id,'用照片做手帐','secondary top','journal'):'')+'</div>');
  }
  if(!$('#log-menu'))return;
  if(key==='pin'){
   if(!favorite(r))return;
   closeSheet();
   if(page==='journal'&&showOnly||page==='home')render(scrollY);
   else{
    const el=[...document.querySelectorAll('.log-entry')].find(v=>v.dataset.act==='open:'+id);
    if(el)el.outerHTML=row(byId(id));
   }
   Outing.hit(true);toast(r.fav?'已取消珍藏':'已加入珍藏');return;
  }
  closeSheet();
  if(key==='date'&&r.date)return Library.act('day,'+r.date);
  if(key==='book'&&r.photo)return Studio.fromPeriod([r],r.date||'观察');
 }
 function favorite(r){
  const linked=data.draft?.id===r.id;
  return patch({draft:linked?{...data.draft,fav:!r.fav}:data.draft,records:records().map(v=>v.id===r.id?{...v,fav:!r.fav}:v)});
 }
 return {act,html,bind,unbind,matches,row,favorite};
})();
