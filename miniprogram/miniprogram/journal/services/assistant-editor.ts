import {elasticTabStyle,moveElasticTab,clearElasticTabs} from '../../services/elastic-tabs';
import {sessionRevision} from '../../services/community';
import {softHaptic} from '../../services/touch-feedback';
import {journalFingerprint} from '../../services/journal-model';
import {journalPageId} from '../../services/journal-book';
import {journalThumbnail} from '../../services/journal-thumbnail';
import {loadJournalFont} from '../../services/journal-fonts';
import {AssistContext,AssistProposal,assistElements,prepareAssist,parseAssist,applyAssist,assertAssistOriginal,assistRows,assistSendRows,ASSIST_LIMIT} from './assistant-plan';
import {assistReferencePages,REFERENCE_LIMIT} from './assistant-context';
import {requestAssist} from './assistant-network';
import {assistGoalChoices,assistLengthChoices} from './assistant-goals';
import {AssistLayouts,emptyLocalLayouts,prepareAssistLayouts,assistLayoutRows,projectAssistLayout,assistPreviewHeight,assistantSetupPreview} from './assistant-layouts';

type Host=any;
type Runtime={sequence:number;session:number;context:AssistContext|null;proposal:AssistProposal|null;job:ReturnType<typeof requestAssist>|null;layouts:AssistLayouts|null};
const runtimes=new WeakMap<object,Runtime>();
function runtime(host:Host){let r=runtimes.get(host);if(!r){r={sequence:0,session:sessionRevision(),context:null,proposal:null,job:null,layouts:null};runtimes.set(host,r);}return r;}
export function emptyAssistant(){return {...emptyLocalLayouts(),setupPreview:null as any,scopeOpen:false,contextOpen:false,examplesOpen:false,goalChoices:assistGoalChoices,lengthChoices:assistLengthChoices,goalOpen:false,goalTask:'custom',goalLabel:'自定要求',goalDetail:assistGoalChoices[0].detail,goalLimit:240,keepTypography:true,instructions:'',notes:'',referencePages:[] as any[],referenceSelected:0,referenceOpen:'',sendReview:false,sendExpanded:false,sendRows:[] as any[],sendText:false,sourceIndex:-1,elements:[] as any[],includeText:false,allowPageLayout:false,canLayout:false,total:0,selected:0,busy:false,loadingFonts:false,error:'',notice:'',summary:'',warnings:[] as string[],rows:[] as any[],chosen:0,reviewed:false,requiresReview:false,ready:false,previewTab:'after',beforePreview:null as any,afterPreview:null as any};}
export const assistantEditorData={aiModeIndicatorStyle:elasticTabStyle(0,0,2,true),aiMode:'write',assistant:emptyAssistant()};
function set(host:Host,patch:Record<string,unknown>){const delta:Record<string,unknown>={};for(const key of Object.keys(patch))delta['assistant.'+key]=patch[key];host.setData(delta);}
function previewHeight(host:Host){return assistPreviewHeight(host.data.doc,host.data.journalSplit?host.data.inspectorWidth||320:host.data.drawerWidth||host.data.journalWindowWidth||350);}
function active(host:Host,r:Runtime,sequence=r.sequence){return host._active!==false&&host.data.ai&&host.data.aiMode==='adjust'&&r.sequence===sequence&&r.session===sessionRevision();}
function clearPlan(host:Host){const r=runtime(host);r.sequence++;r.job?.cancel();r.job=null;r.context=null;r.proposal=null;r.layouts=null;set(host,{...emptyLocalLayouts(),sendReview:false,sendExpanded:false,sendRows:[],sourceIndex:-1,busy:false,loadingFonts:false,error:'',notice:'',summary:'',warnings:[],rows:[],chosen:0,reviewed:false,requiresReview:false,ready:false,beforePreview:null,afterPreview:null});}
export function resetAssistant(host:Host){clearElasticTabs(host,'aiModeIndicatorStyle');const r=runtimes.get(host);if(r){r.sequence++;r.job?.cancel();runtimes.delete(host);}if(host.data.aiMode!=='write'||host.data.assistant?.summary||host.data.assistant?.instructions||host.data.assistant?.notes||host.data.assistant?.layoutOpen||host.data.assistant?.elements?.length||host.data.assistant?.goalTask&&host.data.assistant.goalTask!=='custom')host.setData({aiModeIndicatorStyle:elasticTabStyle(0,0,2,true),aiMode:'write',assistant:emptyAssistant()});}
export function suspendAssistant(host:Host){const r=runtimes.get(host);if(!r)return;const pending=!!r.job;r.sequence++;r.job?.cancel();r.job=null;r.layouts=null;set(host,{...emptyLocalLayouts(),sendReview:false,busy:false,loadingFonts:false,ready:false,...(pending?{notice:'已停止等待，原稿仍保留。'}:{})});}
export function resumeAssistant(host:Host){const r=runtimes.get(host);if(!r||host.data.aiMode!=='adjust')return;if(r.session!==sessionRevision()){resetAssistant(host);host.setData({ai:false});return;}if(r.context&&r.proposal)void projectAssistant(host);}
async function projectAssistant(host:Host){
 const r=runtime(host),sequence=++r.sequence,context=r.context,proposal=r.proposal,d=host.data.doc;if(!context||!proposal||!d)return;
 const chosen=host.data.assistant.rows.filter((row:any)=>row.selected).map((row:any)=>row.index);set(host,{chosen:chosen.length,ready:false,loadingFonts:false,error:'',requiresReview:chosen.some((i:number)=>proposal.changes[i]?.kind==='text'),reviewed:false});
 if(!chosen.length){set(host,{beforePreview:journalThumbnail(d,180,host),afterPreview:null});return;}
 try{
  const applied=applyAssist(d,context,proposal,chosen);if(!applied.changed){set(host,{notice:'所选设置与原稿相同，当前没有可应用的更改。',beforePreview:journalThumbnail(d,180,host),afterPreview:journalThumbnail(applied.document,180,host)});return;}
  if(applied.fonts.length){set(host,{loadingFonts:true});const loaded=await Promise.all(applied.fonts.map(font=>loadJournalFont(font,'webview',host)));if(!active(host,r,sequence))return;if(loaded.some(ok=>!ok))throw Error('建议字体尚未加载，未允许应用；可取消该字体项后重试。');}
  if(!active(host,r,sequence))return;if(context.before!==journalFingerprint(host.data.doc)||context.pageId!==journalPageId(host.data.doc))throw Error('原稿或当前页已变化，请重新生成。');
  const available=previewHeight(host);
  set(host,{ready:true,loadingFonts:false,notice:'',beforePreview:journalThumbnail(d,available,host),afterPreview:journalThumbnail(applied.document,available,host)});
 }catch(error){if(active(host,r,sequence))set(host,{ready:false,loadingFonts:false,afterPreview:null,error:error instanceof Error?error.message:'页面预览未完成，原稿仍保留。'});}
}
async function compareLocalLayouts(host:Host,storyId='',replace=false){
 const r=runtime(host);try{if(replace){if(!r.layouts)return;assertAssistOriginal(host.data.doc,r.layouts.context);}clearPlan(host);const sequence=++r.sequence;set(host,{layoutOpen:true,layoutBusy:true,layoutStoryId:storyId});
  await new Promise(resolve=>setTimeout(resolve,0));if(!active(host,r,sequence))return;
  const plan=prepareAssistLayouts(host.data.doc,storyId);if(!active(host,r,sequence))return;r.layouts=plan;const preview=projectAssistLayout(host.data.doc,plan,'current',previewHeight(host));set(host,{layoutBusy:false,layoutOptions:assistLayoutRows(plan),layoutStories:plan.stories,layoutBefore:preview.before,layoutAfter:preview.after,layoutChosen:'current',layoutReady:false,layoutUnavailable:plan.options.filter(o=>!o.valid).length});
 }catch(error){if(active(host,r))set(host,{layoutBusy:false,layoutReady:false,error:error instanceof Error?error.message:'本机排版对比未完成，原稿仍保留。'});}
}
export const assistantEditorMethods={
 chooseAiMode(this:Host,event:WechatMiniprogram.TouchEvent){
  const mode=String(event.currentTarget.dataset.mode);if(!['write','adjust'].includes(mode)||mode===this.data.aiMode||!this.data.doc)return;
  if(mode==='write'){resetAssistant(this);moveElasticTab(this,'aiModeIndicatorStyle',1,0,2);return;}
  moveElasticTab(this,'aiModeIndicatorStyle',0,1,2);
  this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;this._aiContext=null;this.selectComponent?.('#journal-speech')?.stopWork?.();this.setData({aiMode:'adjust',aiBusy:false,aiSuggestion:null,error:''});
  const all=assistElements(this.data.doc),preferred=all.find(e=>e.id===this.data.selectedId),visible=all.slice(0,80);if(preferred&&!visible.some(e=>e.id===preferred.id))visible.splice(visible.length-1,1,preferred);
  this.setData({assistant:{...emptyAssistant(),setupPreview:assistantSetupPreview(this.data.doc),referencePages:assistReferencePages(this.data.doc),total:all.length,canLayout:all.length<=ASSIST_LIMIT,elements:visible.map((e,i)=>({...e,selected:preferred?e.id===preferred.id:i<ASSIST_LIMIT})),selected:preferred?1:Math.min(ASSIST_LIMIT,all.length),notice:all.length>80?'先列出80项；可在画布选中其他元素，再重新打开助手。':''}});const r=runtime(this);r.session=sessionRevision();
 },
 async assistantAction(this:Host,event:WechatMiniprogram.CustomEvent<{action:string;id?:string;index?:number;value?:string}>){
  const {action,id,index,value}=event.detail,r=runtime(this);if(!active(this,r))return;
  if(['scopeOpen','contextOpen','examplesOpen','layoutSettingsOpen','layoutIssuesOpen'].includes(action)){set(this,{[action]:!this.data.assistant[action]});return;}
  if(action==='cancel'){r.sequence++;r.job?.cancel();r.job=null;set(this,{sendReview:false,busy:false,loadingFonts:false,ready:false,notice:'已停止等待，迟到建议不会采用。'});return;}
  if(action==='goalOpen'){set(this,{goalOpen:!this.data.assistant.goalOpen});return;}
  if(action==='goal'){
   const choice=assistGoalChoices.find(g=>g.id===id);if(!choice||choice.id===this.data.assistant.goalTask)return;clearPlan(this);set(this,{goalTask:choice.id,goalLabel:choice.label,goalDetail:choice.detail,goalLimit:choice.limit});softHaptic();return;
  }
  if(action==='goalLimit'){const limit=Number(value);if(!assistLengthChoices.includes(limit)||limit===this.data.assistant.goalLimit)return;clearPlan(this);set(this,{goalLimit:limit});return;}
  if(action==='typography'){clearPlan(this);set(this,{keepTypography:!this.data.assistant.keepTypography});return;}
  if(action==='layoutCompare'){await compareLocalLayouts(this);return;}
  if(action==='layoutBack'){clearPlan(this);return;}
  if(action==='layoutStory'){if(this.data.assistant.layoutBusy)return;await compareLocalLayouts(this,id||'',true);return;}
  if(action==='layoutTab'){set(this,{layoutTab:value==='before'?'before':'after'});return;}
  if(action==='layoutChoose'){
   if(!r.layouts||this.data.assistant.layoutBusy)return;const switched=id!==this.data.assistant.layoutChosen;try{const result=projectAssistLayout(this.data.doc,r.layouts,String(id),previewHeight(this));set(this,{layoutChosen:id,layoutLabel:r.layouts.options.find(o=>o.id===id)?.label||'所选构图',layoutBefore:result.before,layoutAfter:result.after,layoutReady:result.ready,layoutTab:'after',error:''});if(switched)softHaptic();}catch(error){set(this,{layoutReady:false,error:error instanceof Error?error.message:'此方案不能应用。'});}return;
  }
  if(action==='layoutApply'){
   if(!r.layouts||this.data.assistant.layoutBusy||!this.data.assistant.layoutReady)return;
   try{this.finishAdjustment();this.endTextEdit();const option=r.layouts.options.find(e=>e.id===this.data.assistant.layoutChosen);if(!option?.valid||!option.changed||option.duplicate||!option.proposal)return;const result=applyAssist(this.data.doc,r.layouts.context,option.proposal,option.proposal.changes.map((_,i)=>i));if(!result.changed)return;const before=this.before();this.closeMedia?.();this.setData({doc:result.document,ai:false,aiMode:'write',error:'',overview:true});this.commit(before);resetAssistant(this);softHaptic();}catch(error){set(this,{layoutReady:false,error:error instanceof Error?error.message:'本机排版未应用，原稿仍保留。'});}return;
  }
  if(action==='instructions'){clearPlan(this);set(this,{instructions:String(value||'').slice(0,1200)});return;}
  if(action==='example'){clearPlan(this);set(this,{instructions:String(value||'').slice(0,1200)});return;}
  if(action==='notes'){clearPlan(this);set(this,{notes:Array.from(String(value||'')).slice(0,1000).join('')});return;}
  if(action==='referenceOpen'){if(!this.data.assistant.referencePages.some((p:any)=>p.id===id&&p.available))return;set(this,{referenceOpen:this.data.assistant.referenceOpen===id?'':id});return;}
  if(action==='reference'){
   const state=this.data.assistant,target=state.referencePages.find((p:any)=>p.id===id);if(!target?.available)return;
   if(!target.selected&&state.referenceSelected>=REFERENCE_LIMIT){set(this,{error:'最多选择3页参考文字，请先取消其他参考页。'});return;}
   clearPlan(this);const pages=state.referencePages.map((p:any)=>p.id===id?{...p,selected:!p.selected}:p);set(this,{referencePages:pages,referenceSelected:pages.filter((p:any)=>p.selected).length});return;
  }
  if(action==='sendExpanded'){set(this,{sendExpanded:!this.data.assistant.sendExpanded});return;}
  if(action==='backToScope'){clearPlan(this);return;}
  if(action==='source'){if(!Number.isInteger(index)||!this.data.assistant.rows.some((row:any)=>row.index===index&&row.sources.length))return;set(this,{sourceIndex:this.data.assistant.sourceIndex===index?-1:index});return;}
  if(action==='element'||action==='all'){
   clearPlan(this);const state=this.data.assistant,all=action==='all',turnOn=state.selected!==Math.min(ASSIST_LIMIT,state.elements.length);let count=0;
   const elements=state.elements.map((e:any)=>{const selected=all?turnOn&&count++<ASSIST_LIMIT:e.id===id?!e.selected:e.selected;return {...e,selected};});
   const selected=elements.filter((e:any)=>e.selected).length;if(selected>ASSIST_LIMIT){set(this,{error:'本次最多选择24项，请先取消其他元素。'});return;}set(this,{elements,selected,allowPageLayout:false});return;
  }
  if(action==='text'||action==='layout'){clearPlan(this);const key=action==='text'?'includeText':'allowPageLayout';if(action==='layout'&&(!this.data.assistant.canLayout||this.data.assistant.selected!==this.data.assistant.total)){set(this,{error:'整页布局需要先选择当前页全部可编辑元素，最多24项。'});return;}set(this,{[key]:!this.data.assistant[key]});return;}
  if(action==='review'){set(this,{reviewed:!this.data.assistant.reviewed});return;}
  if(action==='preview'){set(this,{previewTab:value==='before'?'before':'after'});return;}
  if(action==='change'){if(!Number.isInteger(index)||!this.data.assistant.rows.some((row:any)=>row.index===index))return;set(this,{rows:this.data.assistant.rows.map((row:any)=>row.index===index?{...row,selected:!row.selected}:row)});await projectAssistant(this);return;}
  if(action==='generate'){
   if(this.data.assistant.busy||this.data.assistant.loadingFonts)return;clearPlan(this);const d=this.data.doc,state=this.data.assistant;
   try{r.context=prepareAssist(d,state.instructions,state.elements.filter((e:any)=>e.selected).map((e:any)=>e.id),state.includeText,state.allowPageLayout,{notes:state.notes,ids:state.referencePages.filter((p:any)=>p.selected).map((p:any)=>p.id)},state.goalTask==='custom'?undefined:{task:state.goalTask,maxBodyChars:state.goalLimit,keepTypography:state.keepTypography});set(this,{sendReview:true,sendRows:assistSendRows(r.context.brief),sendText:r.context.brief.includeText||!!r.context.brief.context,notice:'尚未发送。请核对本次文字与设置清单。'});
   }catch(error){set(this,{error:error instanceof Error?error.message:'请重新选择页面范围。'});}return;
  }
  if(action==='send'){
   if(!this.data.assistant.sendReview||this.data.assistant.busy||this.data.assistant.loadingFonts||!r.context)return;
   const context=r.context;
   try{if(context.before!==journalFingerprint(this.data.doc)||context.pageId!==journalPageId(this.data.doc))throw Error('原稿、参考页或当前页已变化，请重新核对发送范围。');
    const sequence=++r.sequence;r.session=sessionRevision();set(this,{sendReview:false,busy:true,notice:'已按确认范围请求建议；不发送图片、音视频、原文件或未选页面。'});
    const job=requestAssist(context.brief);r.job=job;
    try{const raw=await job.result;if(!active(this,r,sequence)||r.job!==job)return;const proposal=parseAssist(raw,context.brief);if(context.before!==journalFingerprint(this.data.doc)||context.pageId!==journalPageId(this.data.doc))throw Error('生成期间原稿或参考页已变化，请重新生成。');r.proposal=proposal;r.job=null;set(this,{busy:false,summary:proposal.summary,warnings:proposal.warnings,notice:proposal.changes.length?'':'本次未提出可应用修改，原稿保持。',rows:assistRows(this.data.doc,proposal,proposal.changes.map((_,i)=>i),context.brief),chosen:proposal.changes.length});if(proposal.changes.length)await projectAssistant(this);
    }catch(error){if(active(this,r,sequence))set(this,{busy:false,error:error instanceof Error?error.message:'页面建议未完成，原稿仍保留。'});}finally{if(r.job===job){r.job=null;if(active(this,r,sequence))set(this,{busy:false});else if(r.session!==sessionRevision()&&this._active!==false){resetAssistant(this);this.setData({ai:false});}}}
   }catch(error){set(this,{busy:false,sendReview:false,error:error instanceof Error?error.message:'请重新选择页面范围。'});}return;
  }
  if(action==='apply'){
   const state=this.data.assistant;if(!r.context||!r.proposal||!state.ready||state.busy||state.loadingFonts)return;if(state.requiresReview&&!state.reviewed){set(this,{error:'请先核对新增文字与观察事实，再应用。'});return;}
   try{this.finishAdjustment();this.endTextEdit();const d=this.data.doc,applied=applyAssist(d,r.context,r.proposal,state.rows.filter((row:any)=>row.selected).map((row:any)=>row.index));if(!applied.changed){set(this,{notice:'当前没有实际更改，原稿保持。'});return;}const before=this.before();this.closeMedia?.();this.setData({doc:applied.document,ai:false,aiMode:'write',error:'',overview:true});this.commit(before);resetAssistant(this);
   }catch(error){set(this,{ready:false,error:error instanceof Error?error.message:'页面修改未应用，原稿仍保留。'});}return;
  }
 }
};
