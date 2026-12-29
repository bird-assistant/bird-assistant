'use strict';
// Match the mini-program's JournalPlayback v1 references. No copied audio paths in the book settings.
const BookMix=(()=>{
 let current='',pageKey='',rows=[],prefs={},counter=0,apply=null;
 const playing=new Map();
 const key=t=>JSON.stringify([t.pageId,t.elementId]);
 const music=()=>prefs.soundtrack&&key(prefs.soundtrack);
 const send=obj=>native.bookAudio(JSON.stringify(obj));
 function stop(k){
  const id=playing.get(k);
  if(!id)return;
  playing.delete(k);send({action:'stop',key:id});
 }
 function clear(){
  if(playing.size&&native.bookAudio)send({action:'clear'});
  playing.clear();refresh();
 }
 function reset(){clear();current='';pageKey='';rows=[];apply=null;}
 function collect(d){
  const tracks=[];
  PaperKit.journalPages(d).forEach((p,i)=>p.elements.forEach(e=>{
   if(e.type==='audio'&&e.media)tracks.push({pageId:p.id,elementId:e.id,e,page:i+1});
  }));
  return tracks;
 }
 function bind(d,index,source){
  const id=source+'|'+d.id;
  if(id!==current){
   reset();current=id;
   prefs=JSON.parse(JSON.stringify(d.playback||{version:1,mode:'single'}));
  }
  rows=collect(d);
  if(index!==pageKey)for(const k of playing.keys())if(k!==music())stop(k);
  pageKey=index;
  for(const k of playing.keys())if(!rows.some(t=>key(t)===k))stop(k);
 }
 function entry(d,index,source){
  bind(d,index,source);
  if(!rows.length)return '';
  requestAnimationFrame(refresh);
  return '<div class="mix-entry">'+row('mix:panel','配乐与播放',rows.length+' 段声音 · '+(prefs.mode==='single'?'单轨':'叠播'),'mic')+
   '<button data-act="mix:clear" class="mix-active" hidden></button></div>';
 }
 function refresh(){
  document.querySelectorAll('[data-mix-track]').forEach(el=>{
   const t=rows[+el.dataset.mixTrack];
   const on=!!t&&playing.has(key(t));
   el.textContent=on?'停止':'播放';el.setAttribute('aria-pressed',on);
  });
  const active=$('.mix-active');
  if(active){active.hidden=!playing.size;active.textContent='正在播放 '+playing.size+' 路 · 全部停止';}
 }
 function play(t){
  if(!t)return;
  const k=key(t),e=t.e,m=e.media,s=k===music()?prefs.soundtrack:null;
  if(playing.has(k)){stop(k);refresh();return;}
  if(m.muted||s&&s.volume===0)return toast('该片段已静音');
  if(!native.bookAudio)return playJournalPart(e);
  if(prefs.mode==='single')clear();
  if(playing.size>=3)return toast('最多同时播放三路声音，请先停止一路');
  const id='mix'+(++counter);
  playing.set(k,id);
  send({action:'play',key:id,src:e.src,start:Math.round(m.start*1000),end:Math.round(m.end*1000),
   loop:!!(s?s.loop:m.loop),volume:s?s.volume:1});
  refresh();
 }
 function direct(e){
  if(e.type==='video'){
   if(prefs.mode==='single')clear();
   return playJournalPart(e);
  }
  const t=rows.find(x=>x.page===pageKey+1&&x.elementId===e.id);
  if(t)play(t);else playJournalPart(e);
 }
 const title=t=>'第 '+t.page+' 页 · '+(t.e.media.title||'录音');
 function panel(){
  const editable=!!apply;
  const picked=rows.findIndex(r=>key(r)===music()),s=prefs.soundtrack;
  sheet('配乐与播放',editable?'配乐可以跨页播放。保存后在阅读页点按播放。':'翻页会停止本页录音，整本配乐可以继续播放。',
   '<div class="mix-panel"><div class="mix-rail">'+
   ['single','layered'].map((v,i)=>'<button data-act="mix:'+v+'" aria-pressed="'+(prefs.mode===v)+'">'+(i?'叠播 · 最多三路':'单轨')+'</button>').join('')+
   '</div>'+(editable?'<label>整本配乐<select id="mix-track"><option value="-1">无配乐</option>'+
   rows.map((t,i)=>'<option value="'+i+'"'+(i===picked?' selected':'')+'>'+esc(title(t))+'</option>').join('')+
   '</select></label><div id="mix-settings"><label>音量 <input type="range" id="mix-level" min="0" max="100" value="'+Math.round(100*(s?s.volume:.5))+'"><output></output></label>'+
   '<label>循环播放<input type="checkbox" id="mix-loop"'+(!s||s.loop?' checked':'')+'></label></div>':'')+
   (s&&picked===-1?'<p>配乐片段已移除</p>':'')+
   '<div class="mix-tracks">'+rows.map((t,i)=>'<div><span>'+esc(title(t))+
    '<small>'+esc((Math.round((t.e.media.end-t.e.media.start)*10)/10)+' 秒'+(t.e.media.muted?' · 静音':''))+'<b></b></small></span><button data-act="mix:track,'+i+'" data-mix-track="'+i+'"></button></div>').join('')+'</div>'+
   (editable?btn('mix:save','保存播放设置'):btn('mix:clear','停止全部','secondary'))+'</div>');
  const content=$('.mix-panel');
  if(!editable)overlay.querySelector('[data-act=close] span').textContent='收起';
  if(editable){
   const update=()=>{
    const t=rows[+$('#mix-track').value];
    const volume=+$('#mix-level').value;
    $('#mix-settings').hidden=!t;content.querySelector('output').textContent=volume+'%';
    if(t)prefs.soundtrack={pageId:t.pageId,elementId:t.elementId,volume:volume/100,loop:$('#mix-loop').checked};
    else delete prefs.soundtrack;
    mark();
   };
   content.oninput=()=>{clear();update();};
   update();
  }
  mark();refresh();
 }
 function mark(){
  document.querySelectorAll('[data-mix-track]').forEach(button=>{
   const t=rows[+button.dataset.mixTrack];
   button.parentElement.querySelector('b').textContent=music()===key(t)?' · 配乐':'';
  });
 }
 function edit(d,index,save){bind(d,index,'edit');apply=save;panel();}
 function close(){
  if(!$('.mix-panel'))return;
  if(apply)reset();
 }
 function act(value){
  const [op,id]=value.split(',');
  if(op==='panel')return panel();
  if(op==='clear')return clear();
  if(op==='track')return play(rows[+id]);
  if(op==='save'&&apply){
   const save=apply,settings=JSON.parse(JSON.stringify(prefs));
   closeSheet();save(settings);return;
  }
  if(op==='single'||op==='layered'){
   clear();prefs.mode=op;
   for(const b of document.querySelectorAll('.mix-rail button'))b.setAttribute('aria-pressed',b.dataset.act==='mix:'+op);
  }
 }
 function finish(id,error){
  for(const [k,v] of playing)if(id===v){
   playing.delete(k);refresh();if(error)toast('这段声音暂时无法播放');return;
  }
 }
 return {entry,edit,act,direct,close,reset,finish,has:d=>collect(d).length>0||!!d.playback};
})();
