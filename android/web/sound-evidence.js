'use strict';
// A recording stays local by default. Online BirdNET analysis is explicit opt-in on the chosen segment only.
const SoundEvidence=(()=>{
 let pending=null, onlineSeq=0, audioJob=null, audioError='';
 const time=n=>(n/1000).toFixed(3);
 const range=s=>time(s.startMs)+' – '+time(s.endMs)+' 秒';
 const photoNames=d=>Array.from(new Set(Object.values(d.confirmedTargets||{}).map(x=>x.name)));
 const sameSpan=(a,b)=>a&&b&&a.src===b.src&&a.startMs===b.startMs&&a.endMs===b.endMs;
 const errorText=n=>({
  401:'鸟友号会话已失效，请重新连接',
  403:'当前账号或接口未开放鸟鸣识别',
  408:'音频上传或等待超时，请重试',
  413:'所选音频超过 6 MB 限制，请缩短选段',
  422:'请将选段调整为 1 至 60 秒后重试',
  429:'识别请求较忙，请稍后再试',
  503:'BirdNET 服务暂未就绪，仍可本机试听与手动标注',
  504:'BirdNET 响应超时，请稍后重试'
 }[n]||'在线鸟鸣识别暂不可用，仍可本机试听与手动标注');
 function formatCandidate(c){
  const pct=typeof c.score==='number'?(c.score*100).toFixed(1)+'%':'';
  const win=c.windows?c.windows+' 窗':'';
  return [c.latin,pct?'BirdNET '+pct:'',win].filter(Boolean).join(' · ');
 }
 function summary(d,readonly=false){
  const s=d.sound;
  if(!s)return '';
  const tag=s.bird?(s.bird.source==='birdnet'?' · BirdNET 辅助':' · 手动标注'):
   s.online?' · 已获取 BirdNET 候选':' · 仅本机';
  return row(readonly?'aud:listen':'aud:open',s.bird?'听到 · '+s.bird.name:'鸟鸣选段',
   range(s)+tag,'mic');
 }
 function cloudSection(s){
  if(sameSpan(audioJob,s))return '<div class="rec-cloud"><small>BirdNET 在线识别</small><p>正在上传所选片段…</p>'+btn('aud:stop','停止等待','secondary')+'</div>';
  const res=s.online;
  if(!res)return audioError?'<small class="rec-err">'+esc(audioError)+'</small>':'';
  const list=Array.isArray(res.candidates)?res.candidates.slice(0,3):[];
  const dur=typeof res.durationSeconds==='number'?' · '+res.durationSeconds.toFixed(1)+' 秒':'';
  const rows=list.length?list.map((c,idx)=>row('aud:cloudPick,'+idx,c.name,formatCandidate(c))).join(''):
   '<small>BirdNET 未在所选片段中给出可靠候选，可调整选段或手动标注。</small>';
  const group=res.state!=='candidate'&&list.length?'<details class="rec-weak"><summary>暂无可靠结果 · 人工复核</summary>'+rows+'</details>':rows;
  return `<div class="rec-cloud"><small>声音 · ${esc(res.model||'BirdNET')}${dur}</small>${group}${audioError?'<small class="rec-err">'+esc(audioError)+'</small>':''}<small>仅反映声音模型偏好，不与画面分数合并。</small></div>`;
 }
 function open(){
  const d=data.draft,s=d.sound;
  if(!s)return begin('audio');
  const seen=photoNames(d);
  const visual=seen.length?seen.join('、'):d.photo?'待核对':'没有照片';
  const heard=s.bird?s.bird.name+(s.bird.source==='birdnet'?'（BirdNET）':'（手动）'):
   s.online?(s.online.candidates&&s.online.candidates.length?'已有 BirdNET 候选，待确认':'BirdNET 未给出可靠候选'):'未标注';
  const conflict=s.bird&&seen.length&&!seen.includes(s.bird.name);
  sheet('图声对照',conflict?'图声判断不同，请分别核对。录音中的鸟可能不在画面里。':
   '本机试听与手动标注始终离线可用。如需 BirdNET 识别，可手动上传 1–60 秒选段，分值不会与画面合并。',
   `<div class="rec-proof"><small>${d.videoFrame?'视频 '+time(d.videoFrame.timeUs/1000)+' 秒':'画面'} · ${esc(visual)}</small>
    <b>声音 · ${esc(heard)}</b><small>${range(s)}</small></div>`+
   cloudSection(s)+
   '<div class="pairs">'+btn('aud:trim','试听选段','secondary')+btn('aud:name','标注鸟名','secondary')+'</div>'+
   btn('aud:cloud',sameSpan(audioJob,s)?'正在 BirdNET 识别…':s.online?'重新 BirdNET 识别':'在线鸟鸣识别（BirdNET）','secondary top','mic')+
   (!d.photo&&!d.id?btn('aud:photo','加入照片对照','secondary top','image'):'')+
   (s.bird?btn('aud:use','用声音标注记录','primary top'):'')+
   (seen.length?btn('aud:visual','用画面判断记录','secondary top'):'')+
   btn('aud:neither','都不采用，记为待辨认','secondary top')+
   btn('aud:remove','移除录音选段','danger top'));
 }
 function askCloud(){
  const d=data.draft,s=d&&d.sound;
  if(!s)return;
  if(sameSpan(audioJob,s))return toast('正在等待 BirdNET 返回…');
  if(!native.recognizeOnline)return toast('当前环境暂不支持在线鸟鸣识别');
  const span=s.endMs-s.startMs;
  if(span<1000||span>60000){
   return sheet('先调整鸟鸣选段','在线鸟鸣识别（BirdNET）需要 1 至 60 秒的选段。当前为 '+(span/1000).toFixed(2)+' 秒，请先通过「试听选段」调整范围。',
    btn('aud:trim','去调整选段','primary'));
  }
  if(!online){
   return sheet('在线鸟鸣识别需先联网','本机试听与手动标注可离线使用。如需调用 BirdNET 在线识别，请先允许本次联网并连接鸟友号。',
    btn('chat','前往联网设置','primary'));
  }
  if(!SocialUI.own()){
   return sheet('需要连接鸟友号','在线鸟鸣识别需使用已连接的鸟友号会话，仅上传你明确确认的选段。连接后可通过「继续上次的记录」回到本草稿。',
    btn('so:account','连接鸟友号','primary'));
  }
  sheet('上传所选鸟鸣片段识别？',
   '仅截取并上传 '+range(s)+' 的单声道音频片段至 BirdNET 服务，不上传整段原始录音、标题或笔记。声音分值不会与画面分值合并。',
   btn('aud:cloudGo','确认上传此选段','primary'));
 }
 function startCloud(){
  const d=data.draft,s=d&&d.sound;
  if(!s||!online||!SocialUI.own()||!native.recognizeOnline)return;
  const span=s.endMs-s.startMs;
  if(span<1000||span>60000)return askCloud();
  const id=++onlineSeq*2;
  audioJob={ticket:id,src:s.src,startMs:s.startMs,endMs:s.endMs};
  audioError='';
  toast('正在上传选段至 BirdNET…');
  open();
  try{native.recognizeOnline('audio',JSON.stringify({src:s.src,startMs:s.startMs,endMs:s.endMs}),id);}
  catch{onlineResult('onlineRec'+id,'{}');}
 }
 function onlineResult(type,value){
  if(!audioJob||type!=='onlineRec'+audioJob.ticket)return false;
  const job=audioJob;
  audioJob=null;
  let res={};
  try{res=JSON.parse(value);}catch{}
  if(res.error===401){SocialUI.expire();return true;}
  const d=data.draft,s=d&&d.sound;
  if(!sameSpan(job,s)){
   toast('选段或草稿已变化，已忽略本次在线结果');
   return true;
  }
  if(res.error||!res.result){
   audioError=res.message||errorText(res.error||0);
   toast(audioError);
   if(overlay.querySelector('.rec-proof'))open();
   return true;
  }
  const r=res.result;
  const onlineData={
   model:r.model||'BirdNET',
   state:r.state==='candidate'?'candidate':'unknown',
   analysisId:r.analysisId||'',
   durationSeconds:r.durationSeconds,
   candidates:Array.isArray(r.candidates)?r.candidates.slice(0,3):[],
   evidence:r.evidence||null
  };
  audioError='';
  const nextSound=Object.assign({},s,{online:onlineData});
  if(draft({sound:nextSound})){
   toast(onlineData.state==='candidate'&&onlineData.candidates.length?'BirdNET 已返回候选，请核对':'BirdNET 未给出可靠候选');
   // A late reply must not reopen a dismissed sheet, replace a new dialog,
   // or destroy edits still waiting on the form's autosave timer.
   if(overlay.querySelector('.rec-proof'))open();
   const label=root.querySelector('[data-act="aud:open"].cell');
   if(label)label.outerHTML=summary(data.draft);
  }
  return true;
 }
 function cancelOnline(){audioJob=null;audioError='';}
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
  if(kind==='cameraSound')return;
  if(kind==='trim'||kind==='listen'){
   const s=(kind==='listen'?byId(current):d).sound;
   native.reviewSound(s.src,s.startMs,s.endMs,kind==='listen');
  }else native.photo(kind==='photo'?'album':kind==='record'?'record':'audio');
 }
 function result(type,value){
  const request=pending;
  if(type==='error'||type==='cancel'||type==='micDenied'){pending=null;return false;}
  if(type!=='sound'&&!(type==='photo'&&request&&request.kind==='photo'))return false;
  busy=false;pending=null;
  const item=JSON.parse(value),d=data.draft;
  const file=type==='photo'?item.photo:item.imported?item.src:'';
  const expectedAudio=request&&(request.kind==='audio'||request.kind==='record'||request.kind==='cameraSound');
  if(!request||request.d!==d||(type==='sound'&&(item.imported?!expectedAudio:request.kind!=='trim'||
    !d||!d.sound||item.src!==d.sound.src))){
   if(file)native.remove(file);
   toast('草稿已变化，未应用这次选择');return true;
  }
  if(type==='photo'){
   if(d.photo||!draft(item)){native.remove(file);return true;}
   page='identify';render();return true;
  }
  if(request.kind==='cameraSound'&&d){
   if(file)native.remove(file);
   toast('已有草稿，录音仍在复核素材中');return true;
  }
  const before=d&&d.sound;
  const sound={src:item.src,startMs:item.startMs,endMs:item.endMs,durationMs:item.durationMs};
  if(before&&before.startMs===item.startMs&&before.endMs===item.endMs){
   sound.bird=before.bird;
   if(before.online)sound.online=before.online;
  }else cancelOnline();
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
  if(key==='cloud')return askCloud();
  if(key==='cloudGo')return startCloud();
  if(key==='stop'){cancelOnline();open();return toast('已停止等待。已上传的选段可能仍会被处理。');}
  if(key==='cloudPick'){
   const list=d&&d.sound&&d.sound.online&&d.sound.online.candidates;
   const c=Array.isArray(list)?list[Number(id)]:null;
   if(!c)return;
   const sound=Object.assign({},d.sound,{bird:{name:c.name,latin:c.latin||'',source:'birdnet'}});
   if(draft(withoutOldName(d,sound))){render();open();}
   return;
  }
  if(key==='remove')return sheet('移除这段录音？','原始文件会保留在原位置。',btn('aud:drop','移除选段','danger'));
  if(key==='drop'){
   cancelOnline();
   if(draft(withoutOldName(d,null)))render();
   return;
  }
  if(key==='tag'||key==='clear'){
   const b=key==='tag'?birds[Number(id)]:null;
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
  Studio.release(removed);
 }
 return {summary,act,result,begin,release,onlineResult,cancelOnline};
})();
