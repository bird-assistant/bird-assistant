'use strict';
// Multi-photo (up to 4) + audio (up to 1) local encounter corroboration, independent reports, and directory repair.
// Separate native scales only; never merges incompatible scores or auto-confirms species.
const Encounter=(()=>{
 let seq=0, loaded=false, loading=false, busyMsg='', errMsg='', noticeMsg='';
 let healthy=true, problemMsg='', usage={bytes:0,files:0}, reportsList=[], savedId='';
 let draftObj=null, activeId='', historyOpen=false, obsPickerOpen=false;
 let onlineJob=null, onlineCancel=false;
 let repairData=null, repairKey='', repairPlan=null, repairDone='', repairBusy=false;
 const waiters=new Map();

 const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
 const fmtBytes=n=>n>=1048576?(n/1048576).toFixed(1)+' MiB':Math.max(1,Math.ceil(n/1024))+' KiB';
 const blankDraft=()=>({version:1,title:'',note:'',linked:false,sources:[]});
 const sciNorm=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();

 function bridge(op,args={}){
  if(!native.encounter)return fallbackBridge(op,args);
  return new Promise((resolve,reject)=>{
   const id=++seq;
   waiters.set(id,{resolve,reject});
   try{native.encounter(op,JSON.stringify(args),id);}
   catch(e){waiters.delete(id);reject(e);}
  });
 }

 // Lightweight fallback when running UI tests with a minimal synthetic bridge.
 function fallbackBridge(op,args){
  const key='yuji_encounter_fallback_v1';
  const load=()=>{try{return JSON.parse(localStorage.getItem(key)||'null')||{healthy:true,problem:'',usage:{bytes:0,files:0},index:{version:1,revision:0,draft:null,reports:[]},reports:{}};}catch{return {healthy:true,problem:'',usage:{bytes:0,files:0},index:{version:1,revision:0,draft:null,reports:[]},reports:{}};}};
  const save=s=>{try{localStorage.setItem(key,JSON.stringify(s));}catch{}};
  const st=load();
  if(op==='load')return Promise.resolve({healthy:st.healthy,problem:st.problem,usage:st.usage,index:st.index});
  if(op==='saveDraft'){st.index.draft=args.draft;st.index.revision=(st.index.revision||0)+1;save(st);return Promise.resolve({healthy:true,problem:'',usage:st.usage,index:st.index});}
  if(op==='saveReport'){
   const snap=Object.assign({},args.draft,{sources:args.draft.sources.filter(s=>s.selected)});
   const rec={version:1,id:args.id,created:new Date().toISOString(),title:(args.draft.title||'').trim()||'这次相遇的线索',draft:snap};
   st.reports[args.id]=rec;
   st.index.reports=[{id:rec.id,created:rec.created,title:rec.title,count:snap.sources.length},...st.index.reports.filter(r=>r.id!==args.id)].slice(0,20);
   if(!args.preserveDraft)st.index.draft=args.draft;
   st.index.revision=(st.index.revision||0)+1;save(st);
   return Promise.resolve({report:rec,state:{healthy:true,problem:'',usage:st.usage,index:st.index}});
  }
  if(op==='readReport')return st.reports[args.id]?Promise.resolve(st.reports[args.id]):Promise.reject(Error('找不到该报告'));
  if(op==='deleteReport'){delete st.reports[args.id];st.index.reports=st.index.reports.filter(r=>r.id!==args.id);save(st);return Promise.resolve({healthy:true,problem:'',usage:st.usage,index:st.index});}
  if(op==='scanOrphans')return Promise.resolve({count:0,bytes:0,items:[]});
  if(op==='cleanOrphans')return Promise.resolve({removed:0,state:{healthy:true,problem:'',usage:st.usage,index:st.index}});
  if(op==='inspectDirectory')return Promise.resolve({healthy:st.healthy,options:[],archives:0,unlisted:0,unreadableReports:0,usage:st.usage,message:'相遇管理目录完整，无需修复。'});
  if(op==='clearAll'){try{localStorage.removeItem(key);}catch{}return Promise.resolve({ok:true});}
  return Promise.reject(Error('当前测试环境不支持此原生操作'));
 }

 function localAnalysisToResult(a){
  if(!a||typeof a!=='object')return null;
  const toCands=ranks=>Array.isArray(ranks)?ranks.slice(0,5).filter(r=>Array.isArray(r)&&birds[r[0]]).map((r,idx)=>({
   rank:idx+1,speciesId:'local:'+r[0],name:birds[r[0]][0],scientificName:birds[r[0]][1],
   score:Number((r[1]/256).toFixed(4)),scoreType:'local_score',mapped:true
  })):[];
  const subjects=Array.isArray(a.targets)&&a.targets.length?a.targets.map((t,i)=>{
   const cands=toCands(t.ranks);
   return {
    rank:i+1,state:cands.length?'candidate':'unknown',reason:'',
    box:{x1:t.x,y1:t.y,x2:Math.min(1,t.x+t.w),y2:Math.min(1,t.y+t.h)},
    candidates:cands
   };
  }):[];
  const topCands=subjects.length?subjects[0].candidates:toCands(a.ranks);
  return {
   kind:'photo',analysisId:'local-'+uid(),state:topCands.length?'candidate':'unknown',reason:'',
   model:{name:'本机离线模型 (MobileNet)',backend:'litert-local'},
   candidates:topCands,subjects
  };
 }

 function onlineResultToStandard(r,kind){
  const normCand=(c,idx)=>{
   const latin=c.latin||c.scientificName||'';
   const idxHit=birds.findIndex(b=>(latin&&sciNorm(b[1])===sciNorm(latin))||b[0]===c.name);
   const speciesId=c.speciesId||(idxHit>=0?'local:'+idxHit:(latin?'sci:'+sciNorm(latin):null));
   return {
    rank:c.rank||idx+1,
    speciesId,
    name:c.name||(idxHit>=0?birds[idxHit][0]:'待鉴定'),
    scientificName:latin||(idxHit>=0?birds[idxHit][1]:''),
    score:typeof c.score==='number'?c.score:0,
    scoreType:c.type||c.scoreType||(kind==='audio'?'birdnet_confidence':'dongniao_confidence'),
    mapped:Boolean(speciesId&&latin)
   };
  };
  const candidates=Array.isArray(r.candidates)?r.candidates.slice(0,5).map(normCand):[];
  const subjects=Array.isArray(r.subjects)?r.subjects.slice(0,12).map((s,i)=>{
   const cands=Array.isArray(s.candidates)?s.candidates.slice(0,5).map(normCand):[];
   const b=s.box||{x1:0,y1:0,x2:1,y2:1};
   return {rank:s.rank||i+1,state:cands.length?'candidate':'unknown',reason:s.reason||'',box:b,candidates:cands};
  }):[];
  return {
   kind,analysisId:r.analysisId||'online-'+uid(),state:r.state==='candidate'?'candidate':'unknown',reason:'',
   model:{name:r.model||(kind==='audio'?'BirdNET':'云端模型'),backend:'server-bound'},
   candidates,subjects
  };
 }

 function nativeScale(c){
  if(c.scoreType==='local_score')return '本机分值 '+(c.score*100).toFixed(1);
  if(c.scoreType==='dongniao_confidence')return '懂鸟评分 '+(c.score*100).toFixed(1)+'%';
  if(c.scoreType==='relative_similarity')return '相似度 '+c.score.toFixed(2);
  if(c.scoreType==='birdnet_confidence')return 'BirdNET评分 '+c.score.toFixed(2);
  if(c.scoreType==='manual')return '人工标注';
  return '独立分值 '+c.score.toFixed(2);
 }

 function activeResult(s){return s.onlineResult||s.localResult||null;}

 function selectedCandidates(s){
  if(s.kind==='audio'){
   const res=activeResult(s);
   if(res&&res.state==='candidate'&&res.candidates.length)return res.candidates;
   if(s.manualBird&&s.manualBird.name){
    return [{rank:1,speciesId:'manual:'+sciNorm(s.manualBird.latin||s.manualBird.name),
     name:s.manualBird.name,scientificName:s.manualBird.latin||'',score:1,scoreType:'manual',mapped:true}];
   }
   return [];
  }
  const res=activeResult(s);
  if(!res)return [];
  if(res.subjects&&res.subjects.length){
   const t=res.subjects.find(x=>x.rank===s.target);
   return t&&t.state==='candidate'?t.candidates:[];
  }
  return res.state==='candidate'?res.candidates:[];
 }

 function iou(a,b){
  if(!a||!b)return 0;
  const area=v=>Math.max(0,(v.x2-v.x1)*(v.y2-v.y1));
  const over=Math.max(0,Math.min(a.x2,b.x2)-Math.max(a.x1,b.x1))*Math.max(0,Math.min(a.y2,b.y2)-Math.max(a.y1,b.y1));
  const denom=area(a)+area(b)-over;
  return denom>0?over/denom:0;
 }

 function targetSuggestion(anchor,other){
  if(!anchor||!other||anchor.id===other.id||anchor.kind!=='photo'||other.kind!=='photo')return null;
  if(!anchor.sessionId||anchor.sessionId!==other.sessionId||!anchor.capturedAt||!other.capturedAt)return null;
  const dt=Math.abs(Date.parse(anchor.capturedAt)-Date.parse(other.capturedAt));
  if(!Number.isFinite(dt)||dt>10000)return null;
  const ar=activeResult(anchor), or=activeResult(other);
  const a=ar&&ar.subjects&&ar.subjects.find(t=>t.rank===anchor.target);
  if(!a||!or||!or.subjects||!or.subjects.length)return null;
  const matches=or.subjects.filter(b=>iou(a.box,b.box)>=.35);
  if(matches.length!==1||ar.subjects.filter(b=>iou(b.box,matches[0].box)>=.35).length!==1)return null;
  return {rank:matches[0].rank,reason:'同一取景会话、10 秒内、双向唯一重叠；请仍核对是否同一目标。'};
 }

 function combineEvidence(sources,linked){
  const chosen=sources.filter(s=>s.selected);
  const flags=[], duplicates=[], missingTargets=[], failures=[], unique=[], seen=new Map();
  const eligible=chosen.filter(s=>{
   if(s.error){failures.push(s.id);return false;}
   const hasData=Boolean(activeResult(s)||(s.kind==='audio'&&s.manualBird&&s.manualBird.name));
   if(!hasData){failures.push(s.id);return false;}
   return true;
  });
  const parents=eligible.map((_,i)=>i);
  const root=i=>parents[i]===i?i:(parents[i]=root(parents[i]));
  for(let i=0;i<eligible.length;i++){
   const s=eligible[i], keys=['orig:'+s.originalSha];
   if(s.uploadSha)keys.push('up:'+s.uploadSha);
   if(s.onlineResult&&s.onlineResult.analysisId)keys.push('ana:'+s.onlineResult.analysisId);
   for(const k of keys){
    if(seen.has(k)){const a=root(i),b=root(seen.get(k));parents[Math.max(a,b)]=Math.min(a,b);}
    else seen.set(k,i);
   }
  }
  for(let i=0;i<eligible.length;i++){
   const s=eligible[i], first=root(i);
   if(first!==i){duplicates.push({id:s.id,duplicateOf:eligible[first].id});continue;}
   unique.push(s);
   const res=activeResult(s);
   if(s.kind==='photo'&&res&&res.subjects&&res.subjects.length&&!res.subjects.some(t=>t.rank===s.target))
    missingTargets.push(s.id);
  }
  const photos=unique.filter(s=>s.kind==='photo').length, audio=unique.filter(s=>s.kind==='audio').length;
  if(failures.length)flags.push('partial_or_unbound');
  if(duplicates.length)flags.push('duplicate_sources');
  if(missingTargets.length)flags.push('target_selection_required');

  const rows=new Map();
  if(linked&&!missingTargets.length){
   for(const s of unique){
    const own=new Set(), res=activeResult(s);
    for(const c of selectedCandidates(s).slice(0,5)){
     const key=sciNorm(c.scientificName)||c.name;
     if(!key||own.has(key))continue;
     own.add(key);
     let row=rows.get(key);
     if(!row){row={key,name:c.name,scientificName:c.scientificName||'',visualFrames:0,visualTop:0,audio:false,supports:[],label:''};rows.set(key,row);}
     if(s.kind==='photo'){row.visualFrames++;if(c.rank===1)row.visualTop++;}
     else row.audio=true;
     row.supports.push({
      source:s.id,name:s.name,target:s.kind==='photo'?s.target:null,rank:c.rank,
      score:c.score,scale:nativeScale(c),model:res&&res.model?res.model.name:'人工标注',
      bound:Boolean(s.binding)
     });
    }
   }
  }
  const medRank=r=>{
   const a=r.supports.filter(v=>v.target!==null).map(v=>v.rank).sort((x,y)=>x-y);
   return a.length?a[Math.floor(a.length/2)]:10000;
  };
  const ordered=Array.from(rows.values()).sort((a,b)=>
   b.visualFrames-a.visualFrames||b.visualTop-a.visualTop||Number(b.audio)-Number(a.audio)||medRank(a)-medRank(b)||a.key.localeCompare(b.key)
  );
  for(const row of ordered){
   row.label=row.visualFrames>1?(row.audio?'多帧出现；声音中也有此候选':'多帧出现'):
    row.visualFrames?(row.audio?'一帧出现；声音中也有此候选':'仅一帧视觉线索'):'仅声音线索';
  }
  const photoTops=unique.filter(s=>s.kind==='photo').map(s=>selectedCandidates(s).find(c=>c.rank===1)).filter(Boolean).map(c=>sciNorm(c.scientificName)||c.name);
  const mixedTops=new Set(photoTops).size>1;
  if(mixedTops)flags.push('visual_top_disagreement');
  if(audio&&photoTops.length&&!ordered.some(r=>r.visualFrames>0&&r.audio))flags.push('audio_has_no_visual_overlap');

  let status='no-evidence', summary='尚未加入可核对的识别线索；可先勾选照片或录音。';
  if(!chosen.length){status='no-evidence';summary='请勾选本次相遇的照片（最多 4 张）与录音（最多 1 段）。';}
  else if(!linked){status='unlinked';summary='先逐帧核对目标并确认关联，再生成跨素材对照线索。';}
  else if(missingTargets.length){status='needs-targets';summary='多目标照片需要逐帧明确选择要比较的鸟。';}
  else if(mixedTops){status='conflict';summary='不同照片的首位候选不一致，共同候选仍需人工复核。';}
  else if(ordered.some(r=>r.visualFrames>1&&r.audio)){status='cross-modal-overlap';summary='多帧视觉候选相互支持，声音中也有此候选；还不能自动认定是图中个体鸣叫。';}
  else if(ordered.some(r=>r.visualFrames>1)){status='visual-agreement';summary='多帧包含共同视觉候选；相邻连拍帧不等于独立证据。';}
  else if(ordered.length){status='single-modality';summary='目前仅包含单帧或单一模态线索，可继续补充照片或录音对照。';}

  const flagText={
   partial_or_unbound:'尚无识别结果或出错的素材未计入对照',
   duplicate_sources:'重复原件已按 SHA-256 自动去重，只计一次',
   target_selection_required:'部分多目标照片尚需点选要比较的鸟',
   visual_top_disagreement:'不同照片的首位候选不一致，请人工核对',
   audio_has_no_visual_overlap:'声音候选与画面候选无交集（可能是画面外的鸟在鸣叫）'
  };
  return {
   version:1,policy:'separate-native-scales',automaticConfirmation:false,audioScope:'encounter',
   linked,status,summary,warning:flags.map(f=>flagText[f]||f).join('；'),
   rows:ordered,flags,duplicates,missingTargets,failures,photos,audio
  };
 }

 function applyState(st){
  if(!st)return;
  healthy=st.healthy!==false;
  problemMsg=st.problem||'';
  usage=st.usage||{bytes:0,files:0};
  const idx=st.index||{};
  reportsList=Array.isArray(idx.reports)?idx.reports:[];
  draftObj=idx.draft?idx.draft:blankDraft();
  if(!Array.isArray(draftObj.sources))draftObj.sources=[];
  if(!draftObj.sources.some(s=>s.id===activeId))activeId=(draftObj.sources.find(s=>s.selected)||draftObj.sources[0]||{}).id||'';
 }

 async function ensureLoaded(){
  if(loading)return;
  loading=true;errMsg='';
  try{
   const st=await bridge('load');
   applyState(st);loaded=true;
  }catch(e){errMsg=e.message||'相遇目录读取失败';}
  finally{loading=false;if(page==='encounter')render();}
 }

 async function persist(){
  if(!loaded||!healthy||!draftObj)return true;
  try{
   const st=await bridge('saveDraft',{draft:draftObj});
   applyState(st);return true;
  }catch(e){errMsg=e.message||'草稿保存失败';if(page==='encounter')render();return false;}
 }

 function touchDraft(){
  if(!draftObj)draftObj=blankDraft();
  draftObj.linked=false;
  savedId='';
 }

 async function openFromIdentify(){
  const d=data.draft;
  if(!d||(!d.photo&&!d.sound))return enter();
  await ensureLoaded();
  if(!healthy){enter();return;}
  const addItems=[];
  const sess='draft-'+(d.photo||'aud');
  const nowIso=new Date().toISOString();
  busyMsg='正在核验并保留当前识别素材…';go('encounter');
  try{
   if(d.photo){
    const kept=await bridge('preserve',{kind:'photo',path:d.photo,analyze:true});
    const localRes=localAnalysisToResult(kept.analysis||{photo:kept.path,targets:d.targets||[],ranks:d.ranks||[]});
    const target=localRes&&localRes.subjects.length===1?localRes.subjects[0].rank:null;
    const chosen=draftObj.sources.filter(s=>s.selected&&s.kind==='photo').length<4;
    if(!draftObj.sources.some(s=>s.originalSha===kept.sha)){
     const item={
      id:'src-'+uid(),kind:'photo',name:d.name||'识别照片',path:kept.path,
      bytes:kept.bytes,originalSha:kept.sha,uploadSha:'',selected:chosen,
      target,localResult:localRes,onlineResult:d.onlinePhoto?onlineResultToStandard(d.onlinePhoto,'photo'):null,
      binding:null,error:'',capturedAt:nowIso,sessionId:sess
     };
     draftObj.sources.push(item);activeId=item.id;addItems.push(item);
    }
   }
   if(d.sound&&d.sound.src){
    const kept=await bridge('preserve',{kind:'audio',path:d.sound.src,analyze:false});
    const chosen=draftObj.sources.filter(s=>s.selected&&s.kind==='audio').length<1;
    if(!draftObj.sources.some(s=>s.originalSha===kept.sha)){
     const item={
      id:'src-'+uid(),kind:'audio',name:'鸟鸣选段',path:kept.path,
      bytes:kept.bytes,originalSha:kept.sha,uploadSha:'',selected:chosen,
      startMs:d.sound.startMs||0,endMs:d.sound.endMs||d.sound.durationMs||0,durationMs:d.sound.durationMs||0,
      target:null,localResult:null,
      onlineResult:d.sound.online?onlineResultToStandard(d.sound.online,'audio'):null,
      manualBird:d.sound.bird||null,binding:null,error:'',capturedAt:nowIso,sessionId:sess
     };
     draftObj.sources.push(item);if(!activeId)activeId=item.id;addItems.push(item);
    }
   }
   if(addItems.length){touchDraft();await persist();noticeMsg='已将 '+addItems.length+' 份素材保留并加入相遇对照。';}
   else noticeMsg='当前素材已在相遇对照草稿中。';
  }catch(e){errMsg=e.message||'加入素材失败';}
  finally{busyMsg='';if(page==='encounter')render();}
 }

 function enter(){
  errMsg='';noticeMsg='';obsPickerOpen=false;
  go('encounter');
  void ensureLoaded();
 }

 function enterRepair(){
  repairData=null;repairKey='';repairPlan=null;repairDone='';errMsg='';noticeMsg='';
  go('encounterRepair');
  void scanDirectory();
 }

 async function scanDirectory(){
  repairBusy=true;errMsg='';if(page==='encounterRepair')render();
  try{
   repairData=await bridge('inspectDirectory');
  }catch(e){errMsg=e.message||'目录检查失败';}
  finally{repairBusy=false;if(page==='encounterRepair')render();}
 }

 function statusPill(report){
  const map={
   'cross-modal-overlap':['多模态交叉支持','ok'],
   'visual-agreement':['多帧视觉一致','ok'],
   'conflict':['候选存在分歧','err'],
   'needs-targets':['需逐帧选目标','warn'],
   'unlinked':['待确认关联','warn'],
   'single-modality':['单模态线索',''],
   'no-evidence':['待加入素材','']
  };
  const [label,cls]=map[report.status]||['核对中',''];
  return `<span class="enc-pill ${cls}">${esc(label)}</span>`;
 }

 function renderSourceDetail(s,selected){
  if(!s)return '<div class="enc-stage-box"><p>还没有加入素材。可以从相册添加最多 4 张照片、现场录制或导入 1 段鸟鸣，也可以直接导入已有本机观察。</p></div>';
  const res=activeResult(s);
  const anchor=selected.find(x=>x.kind==='photo'&&x.target!==null&&x.id!==s.id);
  const suggestion=anchor?targetSuggestion(anchor,s):null;
  const shaShort=s.originalSha?s.originalSha.slice(0,12):'—';
  let body='';
  if(s.kind==='photo'){
   const subjects=res&&res.subjects?res.subjects:[];
   const markers=subjects.map(t=>
    `<button data-act="enc:target,${t.rank}" aria-label="选择目标 ${t.rank}" aria-pressed="${s.target===t.rank}" `+
    `style="left:${t.box.x1*100}%;top:${t.box.y1*100}%;width:${(t.box.x2-t.box.x1)*100}%;height:${(t.box.y2-t.box.y1)*100}%">`+
    `<span hidden>${t.rank}</span></button>`
   ).join('');
   const chips=subjects.length?`<div class="enc-chips">${subjects.map(t=>
    btn('enc:target,'+t.rank,'目标 '+t.rank+(t.candidates[0]?' · '+t.candidates[0].name:''),'chip'+(s.target===t.rank?' on':''))
   ).join('')}</div>`:'';
   const cands=selectedCandidates(s).slice(0,3);
   body=`<div class="enc-photo-wrap"><div class="target-frame"><img src="${esc(s.path)}" alt="${esc(s.name)}">${markers}</div></div>`+
    chips+
    (suggestion&&s.target!==suggestion.rank?`<div class="enc-banner ok"><b>跨帧目标建议：目标 ${suggestion.rank}</b><br>${esc(suggestion.reason)}<div class="top">${btn('enc:suggest,'+suggestion.rank,'采纳目标 '+suggestion.rank,'secondary')}</div></div>`:'')+
    (cands.length?`<div class="box top">${cands.map(c=>`<div class="enc-row"><div class="enc-row-top"><b>${esc(c.name)}</b><small>${esc(nativeScale(c))}</small></div><small>${esc(c.scientificName||'未提供学名')} · ${esc(res&&res.model?res.model.name:'')}</small></div>`).join('')}</div>`:
     `<p class="top">${subjects.length&&!s.target?'请先点选上方一个鸟类目标框查看候选。':'暂无可靠候选，可尝试在线复核或更换更清晰的照片。'}</p>`);
  }else{
   const spanText=s.endMs>s.startMs?((s.startMs/1000).toFixed(2)+' – '+(s.endMs/1000).toFixed(2)+' 秒'):'整段录音';
   const cands=selectedCandidates(s).slice(0,3);
   body=`<div class="rec-proof"><small>录音范围 · ${esc(spanText)}</small>`+
    `<b>${esc(s.manualBird?('人工标注：'+s.manualBird.name):s.onlineResult?'已获取 BirdNET 线索':'仅本机保留')}</b>`+
    `<small>录音代表本次相遇中听到的声音，不能自动认定为照片中个体发声。</small></div>`+
    `<div class="enc-actions-grid">${btn('enc:listen','试听 / 选段','secondary','mic')}${btn('enc:tagAudio','手动标注鸟名','secondary','search')}</div>`+
    (cands.length?`<div class="box top">${cands.map(c=>`<div class="enc-row"><div class="enc-row-top"><b>${esc(c.name)}</b><small>${esc(nativeScale(c))}</small></div><small>${esc(c.scientificName||'')}</small></div>`).join('')}</div>`:'');
  }
  return `<div class="enc-stage-box">
   <div class="between"><b>${esc(s.name)}</b><span class="enc-pill">${s.kind==='photo'?'照片':'录音'} · ${fmtBytes(s.bytes||0)}</span></div>
   <small>原件 SHA-256：${esc(shaShort)} · ${s.binding?'已绑定本次在线结果':s.localResult?'本机离线结果':'仅保留原件'}</small>
   ${s.error?'<div class="enc-banner err">'+esc(s.error)+'</div>':''}
   ${body}
   <div class="enc-actions-grid top">
    ${btn('enc:exportOrig,save','另存原件','secondary','storage')}
    ${btn('enc:exportOrig,share','分享原件','secondary','share')}
   </div>
   ${btn('enc:remove,'+s.id,'从本次草稿移出（原件仍保留）','danger top')}
  </div>`;
 }

 function screen(){
  const d=draftObj||blankDraft();
  const sources=d.sources||[];
  const selected=sources.filter(s=>s.selected);
  const photoCnt=selected.filter(s=>s.kind==='photo').length;
  const audioCnt=selected.filter(s=>s.kind==='audio').length;
  const active=sources.find(s=>s.id===activeId)||selected[0]||sources[0]||null;
  const report=combineEvidence(sources,!!d.linked);

  const headBar=bar('相遇对照',circle('enc:repair','storage','相遇目录修复'));
  if(!healthy){
   return headBar+`<div class="enc-banner err"><b>相遇管理目录需要检查与修复</b><br>${esc(problemMsg||'检测到未完成的目录写入或校验异常，原件与独立报告均已完整保留。')}</div>`+
    btn('enc:repair','前往目录检查与修复','primary top','storage');
  }

  const strip=sources.length?`<div class="enc-strip ${sources.length>3?'many':''}" role="region" aria-label="相遇素材">${sources.map(s=>{
   const stText=s.error?'需核对':s.binding?'在线已绑定':s.localResult?'本机已识别':s.manualBird?'已标注':'已保留';
   return `<div class="enc-card${active&&active.id===s.id?' active':''}">
    <button class="enc-card-pick" aria-pressed="${active&&active.id===s.id}" data-act="enc:select,${s.id}">
     ${s.kind==='photo'?`<img class="enc-thumb" src="${esc(s.path)}" alt="">`:`<div class="enc-thumb">${icon('mic',26)}</div>`}
     <span class="enc-card-name">${esc(s.name)}</span>
     <span class="enc-card-sub">${esc(stText)}</span>
    </button>
    <div class="enc-card-bar">${btn('enc:toggle,'+s.id,s.selected?'已选 ✓':'加入对照',s.selected?'primary':'secondary')}</div>
   </div>`;
  }).join('')}</div>`:'';

  const obsList=obsPickerOpen?`<div class="enc-stage-box"><div class="between"><b>从已有本机观察导入</b>${btn('enc:obsClose','收起','secondary')}</div>`+
   (records().filter(r=>r.photo||(r.sound&&r.sound.src)).slice(0,20).map(r=>
    row('enc:importObs,'+r.id,r.name||'待辨认',[r.date,r.photo?'照片':'',r.sound?'录音':''].filter(Boolean).join(' · '),'journal',r.photo)
   ).join('')||'<p class="top">暂无可导入的照片或录音观察。</p>')+'</div>':'';

  const ledger=!sources.length?'':`<div class="enc-ledger">
   <div class="between"><h3>跨素材对照结论</h3>${statusPill(report)}</div>
   <p class="top">${esc(report.summary)}</p>
   ${report.warning?'<div class="enc-banner warn">'+esc(report.warning)+'</div>':''}
   <div class="enc-actions-grid">
    ${btn('enc:link',d.linked?'解除目标关联':'确认目标关联',d.linked?'secondary':'primary')}
    ${btn('enc:online',onlineJob?'正在在线复核…':'在线绑定复核','secondary','focus')}
   </div>
   ${onlineJob?btn('enc:cancelOnline','停止本次在线等待','danger top'):''}
   ${report.rows.length?`<div class="top">${report.rows.map((r,idx)=>
    `<div class="enc-row">
     <div class="enc-row-top"><b>${esc(r.name)}</b><span class="enc-pill ok">${esc(r.label)}</span></div>
     <small>${esc(r.scientificName||'')} · ${r.visualFrames} 帧视觉${r.audio?' + 声音':''}</small>
     <div class="enc-supports">${r.supports.map(sp=>
      `<div class="enc-support-item">${esc(sp.name)}${sp.target?' 目标'+sp.target:''} · #${sp.rank} · ${esc(sp.scale)} · ${esc(sp.model)}</div>`
     ).join('')}</div>
     ${btn('enc:adopt,'+idx,'带回新建观察草稿','secondary top','edit')}
    </div>`
   ).join('')}</div>`:''}
  </div>`;

  const reportsDrawer=historyOpen?`<div class="enc-stage-box">
   <div class="between"><b>独立相遇报告（${reportsList.length} / 20）</b>${btn('enc:reports','收起','secondary')}</div>
   <small>已保留原件占用：${fmtBytes(usage.bytes||0)}（${usage.files||0} 份）。移出报告不会删除原件。</small>
   ${reportsList.length?reportsList.map(r=>
    `<div class="enc-rep-card"><div class="between"><b>${esc(r.title)}</b><small>${esc((r.created||'').slice(0,10))} · ${r.count} 份素材</small></div>
     <div class="enc-actions-grid top">
      ${btn('enc:openRep,'+r.id,'打开快照','secondary')}
      ${btn('enc:exportRep,'+r.id+',save','另存 JSON','secondary')}
      ${btn('enc:exportRep,'+r.id+',share','分享 JSON','secondary')}
      ${btn('enc:delRep,'+r.id,'移出报告','danger')}
     </div></div>`
   ).join(''):'<p class="top">尚未保存独立相遇报告。</p>'}
   ${btn('enc:orphans','扫描并清理未引用原件','secondary top','storage')}
  </div>`:'';

  return headBar+
   `<div class="enc-head-meta">
    <span class="enc-pill">照片 ${photoCnt} / 4</span>
    <span class="enc-pill">录音 ${audioCnt} / 1</span>
    ${savedId?'<span class="enc-pill ok">已保存独立报告</span>':''}
    ${btn('enc:reports',(historyOpen?'收起报告 ':'报告 ')+reportsList.length,'enc-rep-btn')}
   </div>`+
   (busyMsg?'<div class="enc-banner ok">'+esc(busyMsg)+'</div>':'')+
   (errMsg?'<div class="enc-banner err">'+esc(errMsg)+'</div>':'')+
   (noticeMsg?'<div class="enc-banner ok">'+esc(noticeMsg)+'</div>':'')+
   reportsDrawer+
   `<div class="enc-add-grid">
    ${btn('enc:pickPhoto','照片','','image')}
    ${btn('enc:recordAudio','现场录音','','mic')}
    ${btn('enc:pickAudio','导入录音','','storage')}
    ${btn('enc:obsOpen','本机观察','','journal')}
   </div>`+
   obsList+strip+renderSourceDetail(active,selected)+ledger+
   `<div class="enc-stage-box">
    <label for="encTitle">相遇标题（仅本机保留）</label>
    <input id="encTitle" maxlength="100" placeholder="例如：圆明园清晨荷塘" value="${esc(d.title||'')}">
    <label for="encNote">相遇笔记（不随在线识别上传）</label>
    <textarea id="encNote" rows="3" maxlength="2000" placeholder="记录生境、行为或存疑点…">${esc(d.note||'')}</textarea>
    <div class="enc-actions-grid top">
     ${btn('enc:saveRep','保存独立报告','primary','check')}
     ${savedId?btn('enc:exportRep,'+savedId+',save','另存报告 JSON','secondary','share'):btn('enc:newDraft','另开相遇草稿','secondary')}
    </div>
    ${savedId?btn('enc:newDraft','另开相遇草稿（旧报告保留）','secondary top'):''}
   </div>`;
 }

 function repairScreen(){
  const headBar=bar('相遇目录修复',circle('enc:repairScan','refresh','重新检查'));
  const d=repairData;
  return headBar+
   '<p>仅检查并修复本机相遇管理目录（<code>state-0/1.json</code>），绝不移动或删除照片、录音原件与独立报告。修复前会逐字节归档旧目录。</p>'+
   (errMsg?'<div class="enc-banner err">'+esc(errMsg)+'</div>':'')+
   (repairDone?'<div class="enc-banner ok">'+esc(repairDone)+'</div>':'')+
   (repairBusy?'<div class="enc-banner ok">正在核对目录与原件字节…</div>':'')+
   (d?`<div class="enc-kv">
     <div><small>目录状态</small><b>${d.healthy?'完整正常':'需要修复'}</b></div>
     <div><small>未列出报告</small><b>${d.unlisted||0} 份</b></div>
     <div><small>不可读报告</small><b>${d.unreadableReports||0} 份</b></div>
     <div><small>修复前归档</small><b>${d.archives||0} 组</b></div>
    </div>
    <div class="enc-banner ${d.healthy?'ok':'warn'}">${esc(d.message||'')}</div>
    ${(d.options||[]).map(o=>`<div class="enc-rep-card${repairKey===o.key?' chosen':''}">
     <div class="between"><b>${esc(o.label)}</b><span class="enc-pill">版本 ${o.revision}</span></div>
     <small>${o.reports} 份报告 · ${o.sources} 份草稿素材 · ${o.draft?'含草稿':'无草稿'}</small>
     <div class="top">${btn('enc:repairPick,'+o.key,repairKey===o.key?'已选此副本':'选择此副本',repairKey===o.key?'primary':'secondary')}</div>
    </div>`).join('')}
    ${repairKey&&!repairPlan?btn('enc:repairPrep','核对原件与报告字节','primary top'):''}
    ${repairPlan?`<div class="enc-stage-box">
     <h3>核对结果 · ${esc(repairPlan.label)}</h3>
     <div class="enc-kv">
      <div><small>涵盖报告 / 原件</small><b>${repairPlan.reports} / ${repairPlan.sources}</b></div>
      <div><small>原件缺失 / 变化</small><b>${repairPlan.missing} / ${repairPlan.changed}</b></div>
      <div><small>报告缺失 / 变化</small><b>${repairPlan.missingReports} / ${repairPlan.changedReports}</b></div>
      <div><small>待归档旧目录</small><b>${repairPlan.snapshots} 份</b></div>
     </div>
     ${btn('enc:repairAsk','保留旧目录并修复','primary top','check')}
    </div>`:''}
    ${btn('enc:orphans','扫描未引用原件','secondary top','storage')}`:'');
 }

 async function addPreservedAudio(srcPath,startMs,endMs,durationMs,removeTmp){
  busyMsg='正在核验并保留录音原件…';if(page==='encounter')render();
  try{
   const kept=await bridge('preserve',{kind:'audio',path:srcPath,analyze:false});
   if(removeTmp&&native.remove)native.remove(srcPath);
   const canSelect=draftObj.sources.filter(s=>s.selected&&s.kind==='audio').length<1;
   const item={
    id:'src-'+uid(),kind:'audio',name:'现场录音',path:kept.path,bytes:kept.bytes,originalSha:kept.sha,
    uploadSha:'',selected:canSelect,startMs:startMs||0,endMs:endMs||durationMs||0,durationMs:durationMs||0,
    target:null,localResult:null,onlineResult:null,manualBird:null,binding:null,error:'',
    capturedAt:new Date().toISOString(),sessionId:'enc-'+uid()
   };
   draftObj.sources.push(item);activeId=item.id;
   touchDraft();await persist();noticeMsg='录音原件已按 SHA-256 核验并保留。';
  }catch(e){errMsg=e.message||'录音保存失败';}
  finally{busyMsg='';if(page==='encounter')render();}
 }

 async function runOnlineAnalyze(){
  if(onlineJob||!draftObj)return;
  const chosen=draftObj.sources.filter(s=>s.selected);
  if(!chosen.length)return toast('请先勾选至少 1 份素材');
  if(!native.recognizeOnline)return toast('当前环境暂不支持在线复核');
  onlineCancel=false;
  onlineJob={total:chosen.length,done:0};
  errMsg='';noticeMsg='';busyMsg='正在核对账号相遇能力…';render();
  try{
   const caps=await bridge('capabilities');
   if(onlineCancel)return;
   const principal=caps&&caps.principal_sha256;
   if(!principal||!/^[a-f0-9]{64}$/.test(principal))throw Error('无法核对当前账号标识，未上传素材');
   for(let i=0;i<chosen.length;i++){
    if(onlineCancel)break;
    const s=chosen[i];
    busyMsg=`正在在线复核 ${i+1} / ${chosen.length} · ${s.name}`;render();
    try{
     const args=s.kind==='photo'?{photo:s.path}:{src:s.path,startMs:s.startMs||0,endMs:s.endMs||s.durationMs||15000};
     const reply=await new Promise((resolve,reject)=>{
      const tid=90000+(++seq);
      waiters.set('online:'+tid,{resolve,reject});
      native.recognizeOnline(s.kind,JSON.stringify(args),tid);
     });
     if(onlineCancel)break;
     if(reply.error===401){SocialUI.expire();throw Error('鸟友号会话已失效，请重新连接');}
     if(reply.error||!reply.result)throw Error(reply.message||'在线复核失败（'+(reply.error||'网络异常')+'）');
     const r=reply.result, ev=r.evidence;
     if(!ev||ev.principal_sha256!==principal)throw Error('返回结果账号指纹不匹配，已忽略');
     s.onlineResult=onlineResultToStandard(r,s.kind);
     s.binding=ev;s.uploadSha=ev.source_sha256||'';s.error='';
     if(s.kind==='photo'&&s.onlineResult.subjects.length===1)s.target=s.onlineResult.subjects[0].rank;
    }catch(e){
     s.error=e.message||'在线复核失败';
    }
    await persist();
   }
   noticeMsg=onlineCancel?'已停止在线等待，已完成的绑定结果已保留。':'所选素材在线绑定复核完成，请逐帧核对目标并确认关联。';
  }catch(e){
   errMsg=e.message||'在线复核未完成';
  }finally{
   onlineJob=null;busyMsg='';if(page==='encounter')render();
  }
 }

 let frameObserver;
 function bind(){
  if(frameObserver)frameObserver.disconnect();
  const frame=$('.enc-photo-wrap .target-frame');
  if(frame){
   const place=()=>{if(frame.isConnected)Recognition.placeNumbers(frame);};
   frame.querySelector('img').addEventListener('load',place,{once:true});
   if(window.ResizeObserver){
    frameObserver=new ResizeObserver(place);
    frameObserver.observe(frame);
   }
   place();
  }
  const t=$('#encTitle'), n=$('#encNote');
  if(t)t.oninput=()=>{if(draftObj){draftObj.title=t.value.slice(0,100);savedId='';void persist();}};
  if(n)n.oninput=()=>{if(draftObj){draftObj.note=n.value.slice(0,2000);savedId='';void persist();}};
 }

 function handleNative(type,value){
  if(type.startsWith('enc')&&/^enc\d+$/.test(type)){
   const id=Number(type.slice(3)), w=waiters.get(id);
   if(!w)return true;
   waiters.delete(id);
   try{
    const parsed=JSON.parse(value);
    if(parsed.error)w.reject(Error(parsed.message||String(parsed.error)));
    else w.resolve(parsed.result!==undefined?parsed.result:parsed);
   }catch(e){w.reject(Error('响应格式无效'));}
   return true;
  }
  if(type.startsWith('onlineRec')){
   const w=waiters.get('online:'+type.slice(9));
   if(!w)return false;
   waiters.delete('online:'+type.slice(9));
   try{w.resolve(JSON.parse(value));}catch{w.resolve({error:0});}
   return true;
  }
  if(type==='encRecord'){
   try{
    const item=JSON.parse(value);
    void addPreservedAudio(item.src,item.startMs,item.endMs,item.durationMs,true);
   }catch{}
   return true;
  }
  if(type==='encSound'){
   try{
    const item=JSON.parse(value);
    const s=draftObj&&draftObj.sources.find(x=>x.path===item.src);
    if(s){
     s.startMs=item.startMs;s.endMs=item.endMs;s.durationMs=item.durationMs;
     s.onlineResult=null;s.binding=null;s.uploadSha='';
     touchDraft();void persist();if(page==='encounter')render();
    }
   }catch{}
   return true;
  }
  if(type==='encExport'){
   toast(value==='saved'?'文件已另存':value==='cancel'?'已取消另存':'导出失败，请换一个保存位置');
   return true;
  }
  if(type==='encMedia'){
   busyMsg='';
   try{
    const res=JSON.parse(value);
    if(res.cancel){if(page==='encounter')render();return true;}
    if(res.error){errMsg=res.error;if(page==='encounter')render();return true;}
    const kept=res.kept;
    if(!draftObj)draftObj=blankDraft();
    if(draftObj.sources.length>=24){errMsg='草稿最多暂存 24 份素材';render();return true;}
    const canSelect=draftObj.sources.filter(s=>s.selected&&s.kind===res.kind).length<(res.kind==='photo'?4:1);
    const localRes=res.kind==='photo'?localAnalysisToResult(res.analysis):null;
    const target=localRes&&localRes.subjects.length===1?localRes.subjects[0].rank:null;
    const durMs=Number(res.durationMs)||0;
    const item={
     id:'src-'+uid(),kind:res.kind,name:res.kind==='photo'?'照片 '+(draftObj.sources.filter(x=>x.kind==='photo').length+1):'导入录音',
     path:kept.path,bytes:kept.bytes,originalSha:kept.sha,uploadSha:'',selected:canSelect,
     startMs:0,endMs:res.kind==='audio'?Math.min(durMs,60000):0,durationMs:durMs,target,localResult:localRes,onlineResult:null,manualBird:null,
     binding:null,error:'',capturedAt:new Date().toISOString(),sessionId:'enc-pick'
    };
    draftObj.sources.push(item);activeId=item.id;
    touchDraft();void persist();noticeMsg='原件已按 SHA-256 核验并保留。';
   }catch(e){errMsg='读取所选素材失败';}
   if(page==='encounter')render();
   return true;
  }
  return false;
 }

 async function act(arg){
  const parts=arg.split(','), key=parts[0], a=parts[1], b=parts[2];
  closeSheet();
  if(key==='open')return enter();
  if(key==='fromIdentify')return void openFromIdentify();
  if(key==='repair')return enterRepair();
  if(key==='repairScan')return void scanDirectory();
  if(key==='repairPick'){repairKey=a;repairPlan=null;render();return;}
  if(key==='repairPrep'){
   repairBusy=true;errMsg='';render();
   try{const res=await bridge('prepareRepair',{key:repairKey});repairPlan=res.result||res;}
   catch(e){errMsg=e.message||'核对失败';}
   finally{repairBusy=false;render();}
   return;
  }
  if(key==='repairAsk'&&repairPlan){
   return sheet('保留旧目录并修复？',
    `${repairPlan.label}，含 ${repairPlan.reports} 份报告、${repairPlan.sources} 份原件引用。缺失原件 ${repairPlan.missing}、变化原件 ${repairPlan.changed}。修复前会逐字节备份旧目录，绝不删除任何原件或报告。`,
    btn('enc:repairGo','确认归档并修复','primary'));
  }
  if(key==='repairGo'&&repairKey){
   repairBusy=true;errMsg='';render();
   try{
    const res=await bridge('applyRepair',{key:repairKey});
    const payload=res.result||res;
    repairDone=payload.notice||'相遇管理目录已修复。';
    if(payload.state)applyState(payload.state);
    repairKey='';repairPlan=null;
    repairData=await bridge('inspectDirectory');
   }catch(e){errMsg=e.message||'修复失败，旧目录与原件均保留';}
   finally{repairBusy=false;render();}
   return;
  }
  if(key==='reports'){historyOpen=!historyOpen;render();return;}
  if(key==='obsOpen'){obsPickerOpen=true;render();return;}
  if(key==='obsClose'){obsPickerOpen=false;render();return;}
  if(key==='pickPhoto'||key==='pickAudio'||key==='recordAudio'){
   if(!draftObj||draftObj.sources.length>=24)return toast('草稿最多暂存 24 份素材');
   errMsg='';noticeMsg='';
   if(!native.encounter)return toast('当前测试环境不支持文件选择');
   native.encounter(key,'{}',0);return;
  }
  if(key==='importObs'){
   const rec=records().find(r=>r.id===a);
   if(!rec||!draftObj)return;
   obsPickerOpen=false;busyMsg='正在从本机观察复制并核验原件…';render();
   try{
    let added=0;
    if(rec.photo){
     const kept=await bridge('preserve',{kind:'photo',path:rec.photo,analyze:true});
     const canSel=draftObj.sources.filter(s=>s.selected&&s.kind==='photo').length<4;
     const localRes=localAnalysisToResult(kept.analysis);
     const item={
      id:'src-'+uid(),kind:'photo',name:rec.name||'观察照片',path:kept.path,bytes:kept.bytes,originalSha:kept.sha,
      uploadSha:'',selected:canSel,target:localRes&&localRes.subjects.length===1?localRes.subjects[0].rank:null,
      localResult:localRes,onlineResult:null,binding:null,error:'',capturedAt:new Date().toISOString(),sessionId:'obs-'+rec.id
     };
     draftObj.sources.push(item);activeId=item.id;added++;
    }
    if(rec.sound&&rec.sound.src){
     const kept=await bridge('preserve',{kind:'audio',path:rec.sound.src,analyze:false});
     const canSel=draftObj.sources.filter(s=>s.selected&&s.kind==='audio').length<1;
     const item={
      id:'src-'+uid(),kind:'audio',name:(rec.name||'观察')+' · 录音',path:kept.path,bytes:kept.bytes,originalSha:kept.sha,
      uploadSha:'',selected:canSel,startMs:rec.sound.startMs||0,endMs:rec.sound.endMs||rec.sound.durationMs||0,
      durationMs:rec.sound.durationMs||0,target:null,localResult:null,onlineResult:null,manualBird:rec.sound.bird||null,
      binding:null,error:'',capturedAt:new Date().toISOString(),sessionId:'obs-'+rec.id
     };
     draftObj.sources.push(item);if(!activeId)activeId=item.id;added++;
    }
    if(added){touchDraft();await persist();noticeMsg='已导入 '+added+' 份观察原件。';}
   }catch(e){errMsg=e.message||'导入失败';}
   finally{busyMsg='';render();}
   return;
  }
  if(key==='select'){activeId=a;render();return;}
  if(key==='toggle'){
   const s=draftObj&&draftObj.sources.find(x=>x.id===a);if(!s)return;
   if(s.selected){s.selected=false;touchDraft();await persist();render();return;}
   const lim=s.kind==='photo'?4:1;
   if(draftObj.sources.filter(x=>x.selected&&x.kind===s.kind).length>=lim)
    return toast(s.kind==='photo'?'一次最多勾选 4 张照片':'一次最多勾选 1 份录音');
   s.selected=true;touchDraft();await persist();render();return;
  }
  if(key==='target'||key==='suggest'){
   const s=draftObj&&draftObj.sources.find(x=>x.id===activeId);
   if(!s)return;
   s.target=Number(a);touchDraft();await persist();render();return;
  }
  if(key==='remove'){
   if(!draftObj)return;
   draftObj.sources=draftObj.sources.filter(s=>s.id!==a);
   if(activeId===a)activeId=(draftObj.sources[0]||{}).id||'';
   touchDraft();await persist();render();return;
  }
  if(key==='listen'){
   const s=draftObj&&draftObj.sources.find(x=>x.id===activeId&&x.kind==='audio');
   if(!s||!native.reviewSound)return toast('当前环境暂不支持音频试听');
   native.reviewSound(s.path,s.startMs||0,s.endMs||0,false);return;
  }
  if(key==='tagAudio'){
   sheet('手动标注录音中的鸟','仅标记本次相遇听到的声音，不自动认定为图中个体。',
    '<input id="encHeard" type="search" placeholder="输入鸟名或学名" aria-label="听到的鸟名"><div id="encHeardList"></div>'+
    btn('enc:clearAudioTag','撤回声音标注','secondary top'));
   const field=$('#encHeard'),list=$('#encHeardList');
   field.oninput=()=>{
    const q=field.value.trim().toLowerCase();
    list.innerHTML=birds.map((rowBird,idx)=>[rowBird,idx]).filter(([rb])=>rb.slice(0,3).join(' ').toLowerCase().includes(q))
     .slice(0,12).map(([rb,idx])=>row('enc:setAudioTag,'+idx,rb[0],rb[1])).join('')||'<p>未找到，试试学名。</p>';
   };
   field.oninput();field.focus();return;
  }
  if(key==='setAudioTag'||key==='clearAudioTag'){
   const s=draftObj&&draftObj.sources.find(x=>x.id===activeId&&x.kind==='audio');
   if(!s)return;
   const bird=key==='setAudioTag'?birds[Number(a)]:null;
   s.manualBird=bird?{name:bird[0],latin:bird[1]}:null;
   touchDraft();await persist();render();return;
  }
  if(key==='link'){
   if(!draftObj)return;
   if(draftObj.linked){draftObj.linked=false;await persist();render();return;}
   return sheet('确认本次目标关联？',
    '你勾选的各照片框将作为同一视觉目标进行跨帧对照。录音只代表本次相遇中听到的声音，不能自动认定为照片中个体发声；相邻连拍帧也不等于独立证据。',
    btn('enc:linkGo','确认并对照','primary'));
  }
  if(key==='linkGo'){
   if(!draftObj)return;
   draftObj.linked=true;savedId='';await persist();render();return;
  }
  if(key==='online'){
   if(onlineJob)return toast('正在等待在线复核返回…');
   const chosen=draftObj?draftObj.sources.filter(s=>s.selected):[];
   if(!chosen.length)return toast('请先勾选至少 1 份照片或录音');
   if(!online)return sheet('在线绑定复核需先联网','离线本机识别已就绪。如需调用云端照片复核与 BirdNET 鸟鸣识别，请先允许本次联网并连接鸟友号。',btn('chat','前往联网设置','primary'));
   if(!SocialUI.own())return sheet('需要连接鸟友号','在线绑定复核需校验鸟友号身份指纹（SHA-256），仅上传已勾选素材的去元数据副本。',btn('so:account','连接鸟友号','primary'));
   const pc=chosen.filter(s=>s.kind==='photo').length, ac=chosen.filter(s=>s.kind==='audio').length;
   return sheet('在线复核已选相遇线索？',
    `仅上传已勾选的 ${pc} 张照片去元数据副本与 ${ac} 份录音选段至识别服务；相遇标题与笔记不上传。各模型分值独立显示，不会混成概率。`,
    btn('enc:onlineGo','确认上传复核','primary'));
  }
  if(key==='onlineGo')return void runOnlineAnalyze();
  if(key==='cancelOnline'){onlineCancel=true;busyMsg='';render();return;}
  if(key==='saveRep'){
   if(!draftObj||!draftObj.sources.some(s=>s.selected))return toast('请至少勾选 1 份素材再保存独立报告');
   busyMsg='正在逐份校验原件 SHA-256 并保存报告…';errMsg='';render();
   try{
    const rid='rep-'+uid();
    const res=await bridge('saveReport',{id:rid,draft:draftObj,preserveDraft:false});
    const payload=res.result||res;
    if(payload.state)applyState(payload.state);
    savedId=(payload.report&&payload.report.id)||rid;
    noticeMsg='独立相遇报告与所选原件已保留在本机。保存不会自动确认鸟种或公开。';
   }catch(e){errMsg=e.message||'保存报告失败';}
   finally{busyMsg='';render();}
   return;
  }
  if(key==='openRep'){
   try{
    const res=await bridge('readReport',{id:a});
    const rep=res.result||res;
    draftObj=rep.draft;activeId=(draftObj.sources[0]||{}).id||'';
    savedId=rep.id;historyOpen=false;noticeMsg='已打开独立报告快照；编辑会另存为新报告。';
   }catch(e){errMsg=e.message||'读取报告失败';}
   render();return;
  }
  if(key==='delRep'){
   return sheet('移出这份独立报告？','仅移出此报告索引与 JSON 快照，已保留的照片与录音原件不会删除。',
    btn('enc:delRepGo,'+a,'移出报告','danger'));
  }
  if(key==='delRepGo'){
   try{
    const res=await bridge('deleteReport',{id:a});
    applyState(res.result||res);if(savedId===a)savedId='';
    noticeMsg='报告已移出，原件继续保留。';
   }catch(e){errMsg=e.message||'移出失败';}
   render();return;
  }
  if(key==='exportRep'){
   if(!native.encounter)return toast('当前测试环境不支持文件导出');
   try{await bridge('export',{kind:'report',target:a,share:b==='share'});}
   catch(e){errMsg=e.message||'导出失败';render();}
   return;
  }
  if(key==='exportOrig'){
   const s=draftObj&&draftObj.sources.find(x=>x.id===activeId);
   if(!s||!native.encounter)return toast('当前测试环境不支持原件导出');
   try{await bridge('export',{kind:'original',target:s.path,share:a==='share'});}
   catch(e){errMsg=e.message||'导出失败';render();}
   return;
  }
  if(key==='newDraft'){
   return sheet('另开一份相遇草稿？','已保存的独立报告与原件均继续留在本机。',btn('enc:newDraftGo','另开草稿','primary'));
  }
  if(key==='newDraftGo'){
   draftObj=blankDraft();activeId='';savedId='';noticeMsg='已开启新的相遇草稿。';
   await persist();render();return;
  }
  if(key==='orphans'){
   try{
    const res=await bridge('scanOrphans');
    const scan=res.result||res;
    if(!scan.count)return toast('没有未引用的相遇原件可清理');
    return sheet('清理未引用的相遇原件？',
     `检测到 ${scan.count} 份原件（${fmtBytes(scan.bytes)}）不再被当前草稿或任何独立报告引用。删除前会再次校验 SHA-256；已引用原件不会受影响。`,
     btn('enc:orphansGo','确认清理未引用原件','danger'));
   }catch(e){errMsg=e.message||'扫描失败';render();}
   return;
  }
  if(key==='orphansGo'){
   try{
    const res=await bridge('cleanOrphans');
    const payload=res.result||res;
    if(payload.state)applyState(payload.state);
    noticeMsg=`已安全清理 ${payload.removed||0} 份未引用原件，已引用原件保持完好。`;
   }catch(e){errMsg=e.message||'清理中止，已保护原件';}
   render();return;
  }
  if(key==='adopt'){
   const report=combineEvidence((draftObj&&draftObj.sources)||[],!!(draftObj&&draftObj.linked));
   const rowItem=report.rows[Number(a)];
   if(!rowItem)return;
   if(data.draft)return sheet('已有未保存的观察草稿','先完成或放弃现有观察草稿，再从相遇对照带回新记录。',btn('resume','查看现有草稿','primary'));
   const note=[draftObj.note||'',`[相遇对照] ${rowItem.label}`].filter(Boolean).join('\n');
   if(patch({draft:Object.assign(fresh(),{
    name:rowItem.name,latin:rowItem.scientificName||'',note:note.slice(0,600),
    place:(draftObj.title||'').slice(0,64)
   })})){
    toast('已带回新建观察草稿，请核对后保存');go('edit');
   }
  }
 }

 function clearAll(){
  loaded=false;draftObj=blankDraft();reportsList=[];activeId='';savedId='';
  if(native.encounter)try{native.encounter('clearAll','{}',0);}catch{}
 }

 return {screen,repairScreen,act,bind,handleNative,clearAll,combineEvidence,targetSuggestion,nativeScale};
})();
