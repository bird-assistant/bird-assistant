import {JournalDocument,compositionName} from '../../services/journal-model';
import {journalThumbnail} from '../../services/journal-thumbnail';
import {AssistContext,AssistProposal,assistElements,prepareAssist,applyAssist,assertAssistOriginal,ASSIST_LIMIT} from './assistant-plan';

export type AssistLayoutOption={id:string;label:string;detail:string;valid:boolean;changed:boolean;error:string;duplicate:string;proposal:AssistProposal|null};
export type AssistLayouts={context:AssistContext;options:AssistLayoutOption[];stories:{id:string;label:string}[]};
export function emptyLocalLayouts(){return {layoutOpen:false,layoutBusy:false,layoutOptions:[] as any[],layoutStories:[] as any[],layoutStoryId:'',layoutChosen:'current',layoutReady:false,layoutTab:'after',layoutBefore:null as any,layoutAfter:null as any,layoutSettingsOpen:false,layoutIssuesOpen:false,layoutUnavailable:0,layoutLabel:'当前排版'};}
export function assistPreviewHeight(document:JournalDocument,width=350){const safeWidth=Number.isFinite(width)?Math.max(144,width):350;return Math.max(56,Math.min(220,(safeWidth-86)/(document.width/document.height)));}
/** One bounded, local thumbnail on setup; complex ink stays on the editor canvas. */
export function assistantSetupPreview(document:JournalDocument){
 if(document.elements.length>24)return null;
 const preview=journalThumbnail(document,Math.min(128,96/(document.width/document.height)));
 return JSON.stringify(preview).length<=40000?preview:null;
}
/** Current-page-only and entirely local. Never collect context excerpts or call a provider. */
export function prepareAssistLayouts(document:JournalDocument,storyId=''):AssistLayouts{
 const ids=assistElements(document).map(e=>e.id),photos=document.elements.filter(e=>e.type==='photo');
 if(ids.length>ASSIST_LIMIT)throw Error('当前页超过24个可编辑元素，暂不提供整页自动对比；可继续手动排版。');
 if(!photos.length)throw Error('构图对比需要至少一张当前页照片；仍可手动调整文字。');
 const context=prepareAssist(document,'仅在本机对比当前整页排版，保留文字、字体、纸张、颜色与原件。',ids,false,true),headers=new Set(document.elements.filter(e=>e.type==='text'&&!e.photoId&&!e.flowPosition).slice(0,2).map(e=>e.id));
 const stories=document.elements.filter(e=>e.type==='text'&&!e.photoId&&e.id!==document.headingId&&!headers.has(e.id)&&!!(e.text||e.title).trim()).map(e=>({id:e.id,label:Array.from(e.title||e.text).slice(0,40).join('')}));
 if(storyId&&!stories.some(e=>e.id===storyId))throw Error('所选独立正文已经变化，请重新比较。');
 const options:AssistLayoutOption[]=[{id:'current',label:'当前排版',detail:'原稿对照，不新增修改。',valid:true,changed:false,error:'',duplicate:'',proposal:null}],seen=new Map<string,string>([[JSON.stringify(journalThumbnail(document,180)),'当前排版']]);
 const variants=[1,2,...(photos.length<=2?[3]:[])].map(variant=>({id:'variant-'+variant,label:compositionName({...document,variant}),detail:'保留当前风格、文字位置与照片取景参数；比较照片框与图注位置。',changes:[{kind:'page',variant}]}));
 const lanes=storyId?['after-photos','left-of-photos','right-of-photos'].map((position,i)=>({id:'story-'+position,label:['正文下置','左文右图','左图右文'][i],detail:'仅移动你选择的独立正文；不改写文字或字体。',changes:[{kind:'page',variant:document.variant},{kind:'textPosition',id:storyId,position}]})):[];
 for(const candidate of [...variants,...lanes]){
  const proposal:AssistProposal={version:1,requestId:context.brief.requestId,summary:'本机确定性排版，不是AI输出。',warnings:[],changes:candidate.changes};
  try{const result=applyAssist(document,context,proposal,proposal.changes.map((_,i)=>i)),signature=JSON.stringify(journalThumbnail(result.document,180)),duplicate=seen.get(signature)||'';options.push({...candidate,proposal,valid:true,changed:result.changed&&!duplicate,error:'',duplicate});if(!duplicate)seen.set(signature,candidate.label);
  }catch(error){options.push({...candidate,proposal,valid:false,changed:false,error:error instanceof Error?error.message:'当前内容放不下此排版。',duplicate:''});}
 }
 return {context,options,stories};
}
export function assistLayoutRows(plan:AssistLayouts){return plan.options.map(({id,label,detail,valid,changed,error,duplicate})=>({id,label,detail,valid,changed,error,duplicate}));}
export function projectAssistLayout(document:JournalDocument,plan:AssistLayouts,id:string,height=200){
 const option=plan.options.find(e=>e.id===id);if(!option||!option.valid)throw Error('此排版未通过当前页空间检查，请选择其他方案。');
 // Recheck the original even for the baseline. A stale preview must not look freshly validated.
 assertAssistOriginal(document,plan.context);const proposed=option.proposal?applyAssist(document,plan.context,option.proposal,option.proposal.changes.map((_,i)=>i)).document:document;
 return {before:journalThumbnail(document,height),after:journalThumbnail(proposed,height),ready:option.changed&&!option.duplicate};
}
