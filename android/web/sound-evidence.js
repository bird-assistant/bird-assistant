'use strict';
// A recording is an independent, user-labelled clue. It never supplies model scores.
const SoundEvidence=(()=>{
 let pending=null;
 const time=n=>(n/1000).toFixed(3);
 const range=s=>time(s.startMs)+' – '+time(s.endMs)+' 秒';
 const photoNames=d=>Array.from(new Set(Object.values(d.confirmedTargets||{}).map(x=>x.name)));
 function summary(d,readonly=false){
  const s=d.sound;
  if(!s)return '';
  return row(readonly?'aud:listen':'aud:open',s.bird?'听到 · '+s.bird.name:'鸟鸣选段',
   range(s)+(s.bird?' · 手动标注':' · 仅本机'),'mic');
 }
 function open(){
  const d=data.draft,s=d.sound;
  if(!s)return begin('audio');
  const seen=photoNames(d);
  const visual=seen.length?seen.join('、'):d.photo?'待核对':'没有照片';
  const heard=s.bird?s.bird.name+'（手动）':'未标注';
  const conflict=s.bird&&seen.length&&!seen.includes(s.bird.name);
  sheet('图声对照',conflict?'图声判断不同，请分别核对。录音中的鸟可能不在画面里。':'录音仅在本机试听，当前未接通鸟鸣模型。',
   `<div class="rec-proof"><small>${d.videoFrame?'视频 '+time(d.videoFrame.timeUs/1000)+' 秒':'画面'} · ${esc(visual)}</small>
    <b>声音 · ${esc(heard)}</b><small>${range(s)}</small></div>`+
   '<div class="pairs">'+btn('aud:trim','试听选段','secondary')+btn('aud:name','标注鸟名','secondary')+'</div>'+
   (!d.photo&&!d.id?btn('aud:photo','加入照片对照','secondary top','image'):'')+
   (s.bird?btn('aud:use','用声音标注记录','primary top'):'')+
   (seen.length?btn('aud:visual','用画面判断记录','secondary top'):'')+
   btn('aud:neither','都不采用，记为待辨认','secondary top')+
   btn('aud:remove','移除录音选段','danger top'));
 }
 function lookup(){
  sheet('手动标注听到的鸟','选定后仍需决定是否用于观察记录。',
   '<input id="heard" type="search" placeholder="鸟名或学名" aria-label="听到的鸟名"><div id="heardList"></div>'+
   btn('aud:clear','撤回声音标注','secondary top'));
  const field=$('#heard'),list=$('#heardList');
  field.oninput=()=>{
   const q=field.value.trim().toLowerCase();
   list.innerHTML=birds.map((b,i)=>[b,i]).filter(([b])=>b.slice(0,3).join(' ').toLowerCase().includes(q))
    .slice(0,12).map(([b,i])=>row('aud:tag,'+i,b[0],b[1])).join('')||'<p>未找到，试试学名。</p>';
  };
  field.oninput();field.focus();
 }
 function begin(kind){
  const d=data.draft;
  pending={kind,d};
  busy=true;
  if(kind==='trim'||kind==='listen'){
   const s=(kind==='listen'?byId(current):d).sound;
   native.reviewSound(s.src,s.startMs,s.endMs,kind==='listen');
  }else native.photo(kind==='photo'?'album':'audio');
 }
 function result(type,value){
  const request=pending;
  if(type==='error'||type==='cancel'){pending=null;return false;}
  if(type!=='sound'&&!(type==='photo'&&request&&request.kind==='photo'))return false;
  busy=false;pending=null;
  const item=JSON.parse(value),d=data.draft;
  const file=type==='photo'?item.photo:item.imported?item.src:'';
  if(!request||request.d!==d||(type==='sound'&&(request.kind!==(item.imported?'audio':'trim')||
    !item.imported&&(!d||!d.sound||item.src!==d.sound.src)))){
   if(file)native.remove(file);
   toast('草稿已变化，未应用这次选择');return true;
  }
  if(type==='photo'){
   if(d.photo||!draft(item)){native.remove(file);return true;}
   page='identify';render();return true;
  }
  const before=d&&d.sound;
  const sound={src:item.src,startMs:item.startMs,endMs:item.endMs,durationMs:item.durationMs};
  if(before&&before.startMs===item.startMs&&before.endMs===item.endMs)sound.bird=before.bird;
  const change=withoutOldName(d,sound);
  if(!patch({draft:Object.assign({},d||fresh(),change)})){if(file)native.remove(file);return true;}
  if(d)render();else go('edit');
  open();return true;
 }
 function withoutOldName(d,sound){
  if(d&&d.adoptedSound&&(!sound||!sound.bird||!d.sound||!d.sound.bird||sound.bird.name!==d.sound.bird.name))
   return {sound,name:'',latin:'',adoptedSound:false};
  return {sound};
 }
 function act(arg){
  if(page==='edit'&&!saveForm())return;
  closeSheet();
  const [key,id]=arg.split(','),d=data.draft;
  if(['trim','listen','photo'].includes(key))return begin(key);
  if(key==='open')return open();
  if(key==='name')return lookup();
  if(key==='remove')return sheet('移除这段录音？','原始文件会保留在原位置。',btn('aud:drop','移除选段','danger'));
  if(key==='drop'){
   if(draft(withoutOldName(d,null)))render();
   return;
  }
  if(key==='tag'||key==='clear'){
   const b=birds[Number(id)];
   const sound=Object.assign({},d.sound,{bird:b?{name:b[0],latin:b[1]}:null});
   if(draft(withoutOldName(d,sound))){render();open();}
   return;
  }
  if(key==='visual')return Recognition.finish();
  if(key==='neither'||key==='use'){
   const b=key==='use'?d.sound.bird:{name:'待辨认',latin:''};
   if(draft({name:b.name,latin:b.latin,adoptedSound:key==='use'}))Recognition.edit();
  }
 }
 // Release only after a successful write. Native code also checks journal and shelf references.
 function release(before,after){
  if(!before)return;
  const removed=new Set();
  const prev=before.draft&&before.draft.sound,next=after.draft&&after.draft.sound;
  if(prev&&(!next||prev.src!==next.src))removed.add(prev.src);
  if(before.records!==after.records){
   for(const r of before.records)if(r.sound)removed.add(r.sound.src);
  }
  if(!removed.size)return;
  if(next)removed.delete(next.src);
  for(const r of after.records)if(r.sound)removed.delete(r.sound.src);
  for(const path of removed)native.remove(path);
 }
 return {summary,act,result,begin,release};
})();
