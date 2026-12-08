import {JournalDocument,JournalElement,journalContent,journalFingerprint,reflowJournalPhotos,textLayout,validJournal} from '../../services/journal-model';
import {journalPageId} from '../../services/journal-book';
import {applyTextStyle,textStyle,validTextStyle} from '../../services/journal-text';
import {validJournalClip} from '../../services/journal-media-model';
import {papers as paperChoices} from '../../services/journal-paper';
import {AssistReferences,prepareAssistReferences} from './assistant-context';
import {AssistGoal,validAssistGoal,assistGoalInstructions,assistGoalSummary} from './assistant-goals';

export const ASSIST_LIMIT=24;
const kinds=['text','photo','audio','video'],positions=['free','before-photos','after-photos','left-of-photos','right-of-photos'];
const papers=['plain','fiber','botanical','pressed','parchment','wash','linen','grid','dots','ruled'];
const styles=['nature','magazine','minimal'];
export type AssistChange={kind:string;id?:string;part?:'title'|'body'|'both';style?:any;body?:string;title?:string;position?:string;start?:number;end?:number;loop?:boolean;muted?:boolean;variant?:number;background?:string;paper?:string};
export type AssistBrief={version:1|2|3;requestId:string;instructions:string;includeText:boolean;allowPageLayout:boolean;page:{ratio:string;style:string;variant:number;paper:string;background:string};elements:any[];context?:AssistReferences;goal?:AssistGoal};
export type AssistExplanation={index:number;reason:string;sources:string[]};
export type AssistProposal={version:1|2|3;requestId:string;summary:string;warnings:string[];changes:AssistChange[];explanations?:AssistExplanation[]};
export type AssistContext={docId:string;pageId:string;before:string;brief:AssistBrief};
function fail(message='页面建议格式或范围不符，原稿仍保留。'):never{throw Error(message);}
const object=(v:any)=>!!v&&typeof v==='object'&&!Array.isArray(v);
const keys=(v:any,allowed:string[])=>object(v)&&Object.keys(v).every(k=>allowed.includes(k));
const number=(v:any,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const text=(v:any,max:number,empty=false)=>typeof v==='string'&&Array.from(v).length<=max&&(empty||!!v.trim());
const color=(v:any)=>typeof v==='string'&&/^#(?:[a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})$/i.test(v);
export function assistElements(d:JournalDocument){return d.elements.filter(e=>kinds.includes(e.type)).map((e,i)=>({id:e.id,type:e.type,label:e.type==='photo'?'照片 '+e.photoNumber:e.type==='audio'?'音频片段 '+(i+1):e.type==='video'?'视频片段 '+(i+1):e.id===d.headingId?'页首标题与概述':e.photoId?'照片说明':'文字框 '+(i+1),excerpt:(e.title||e.text||e.media?.title||'').slice(0,80)}));}
export function prepareAssist(d:JournalDocument,instructions:string,ids:string[],includeText:boolean,allowPageLayout:boolean,references?:{notes:string;ids:string[]},goal?:AssistGoal):AssistContext{
 if(goal!==undefined){if(!validAssistGoal(goal))fail('请选择有效的写作目标、字数与字体范围。');if(!includeText)fail('写作目标需要明确开启发送所选文字；当前尚未发送。');if(!instructions.trim())instructions=assistGoalInstructions(goal);}
 if(!text(instructions,1200)||!ids.length||ids.length>ASSIST_LIMIT||new Set(ids).size!==ids.length)fail('请填写调整要求，选择1–24个当前页元素。');
 const eligible=assistElements(d),elements=ids.map(id=>d.elements.find(e=>e.id===id&&kinds.includes(e.type)));
 if(elements.some(e=>!e))fail('所选元素已经变化，请重新选择。');
 if(goal&&!elements.some(e=>e?.type==='text'))fail('请先选择至少一个当前页文字框，再使用写作目标。');
 if(allowPageLayout&&(ids.length!==eligible.length||!eligible.every(e=>ids.includes(e.id))))fail('整页布局会调整图文位置，请先选择当前页全部可编辑元素。');
 const nodes=elements.map(e=>{const x=e!,role=x.type==='text'?(x.id===d.headingId?'heading':x.photoId?'caption':'text'):x.type;
  if(x.type==='text'&&(x.text.length>2000||x.title.length>200)&&includeText)fail('所选文字较长，请减少文字范围，或关闭发送文字后仅调整样式。');
  if((x.type==='audio'||x.type==='video')&&!validJournalClip(x.type,x.media))fail('片段设置尚不能核验，原稿仍保留。');
  return {id:x.id,type:x.type,role,...(x.type==='text'?{titleStyle:textStyle(x,'title'),bodyStyle:textStyle(x,'body'),position:x.flowPosition||'free',...(includeText?{text:x.text,title:x.title}:{})}:{}),...(x.media?{media:{duration:x.media.duration,start:x.media.start,end:x.media.end,loop:x.media.loop,muted:x.media.muted}}:{})};
 });
 if(nodes.reduce((n,e)=>n+('text'in e?String(e.text||'').length+String(e.title||'').length:0),0)>6000)fail('本次文字合计超过6000字，请减少所选范围。');
 const context=references?prepareAssistReferences(d,references.notes,references.ids):undefined;
 const brief:AssistBrief={version:goal?3:context?2:1,requestId:'edit-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),instructions:instructions.trim(),includeText,allowPageLayout,page:{ratio:d.ratio,style:d.style,variant:d.variant,paper:d.paper||'plain',background:d.background},elements:nodes,...(context?{context}:{}),...(goal?{goal:{...goal}}:{})};
 if(!['3:4','1:1','4:3'].includes(d.ratio)||!styles.includes(d.style)||![1,2,3].includes(d.variant)||!papers.includes(brief.page.paper)||!color(d.background))fail('当前页布局不在助手支持范围，可继续手动编辑。');
 return {docId:d.id,pageId:journalPageId(d),before:journalFingerprint(d),brief};
}
export function parseAssist(value:any,brief:AssistBrief):AssistProposal{
 if(!keys(value,['version','requestId','summary','warnings','changes',...(brief.version>=2?['explanations']:[])])||value.version!==brief.version||value.requestId!==brief.requestId||!text(value.summary,500)||!Array.isArray(value.changes)||value.changes.length>12||!Array.isArray(value.warnings)||value.warnings.length>6||value.warnings.some((w:any)=>!text(w,180)))fail();
 const seen=new Set<string>(),changes:AssistChange[]=[];
 for(const raw of value.changes){
  if(!object(raw)||typeof raw.kind!=='string')fail();
  const c=JSON.parse(JSON.stringify(raw)) as AssistChange,key=c.kind+'|'+(c.id||'')+'|'+(c.part||'');if(seen.has(key))fail();seen.add(key);
  if(c.kind==='page'){
   if(c.variant===3&&brief.elements.filter(e=>e.type==='photo').length>2)fail('三张以上照片请选择构图1或2。');
   if(!brief.allowPageLayout||!keys(c,['kind','style','variant','background','paper'])||Object.keys(c).length<2||c.style!==undefined&&!styles.includes(c.style)||c.variant!==undefined&&![1,2,3].includes(c.variant)||c.background!==undefined&&!color(c.background)||c.paper!==undefined&&!papers.includes(c.paper))fail();
   changes.push(c);continue;
  }
  const target=brief.elements.find(e=>e.id===c.id);if(!target)fail();
  if(c.kind==='text'){
   if(target.type!=='text'||!brief.includeText||!keys(c,['kind','id','body','title'])||c.body===undefined&&c.title===undefined||c.body!==undefined&&!text(c.body,600)||c.title!==undefined&&!text(c.title,40,true))fail();
   if(brief.goal&&c.body!==undefined&&Array.from(c.body).length>brief.goal.maxBodyChars)fail('建议正文超过所选字数上限，原稿仍保留；可调整字数后重新生成。');
  }else if(c.kind==='textStyle'){
   if(target.type!=='text'||!keys(c,['kind','id','part','style'])||!['title','body','both'].includes(c.part||'')||!validTextStyle(c.style)||!Object.keys(c.style).length||c.part!=='title'&&(c.style.fontSize||0)>64||c.style?.fontSize!==undefined&&!Number.isInteger(c.style.fontSize))fail();
   if(brief.goal?.keepTypography){const parts=c.part==='both'?['titleStyle','bodyStyle']:[c.part==='title'?'titleStyle':'bodyStyle'];if(parts.some(part=>['font','fontSize'].some(k=>c.style[k]!==undefined&&c.style[k]!==target[part]?.[k])))fail('建议改变了要求保留的字体或字号，原稿仍保留。');}
  }else if(c.kind==='textPosition'){
   if(!brief.allowPageLayout||target.type!=='text'||target.role==='caption'||!keys(c,['kind','id','position'])||!positions.includes(c.position||''))fail();
  }else if(c.kind==='photoStyle'){
   const s=c.style;if(target.type!=='photo'||!keys(c,['kind','id','style'])||!keys(s,['rotation','cornerRadius','borderWidth','borderColor','photoShadow'])||!Object.keys(s).length||s.rotation!==undefined&&(!number(s.rotation,-180,180)||![-180,-90,0,90,180].includes(s.rotation))||s.cornerRadius!==undefined&&(!number(s.cornerRadius,0,5)||!Number.isInteger(s.cornerRadius))||s.borderWidth!==undefined&&(!number(s.borderWidth,0,12)||!Number.isInteger(s.borderWidth))||s.borderColor!==undefined&&(typeof s.borderColor!=='string'||!/^#[a-f\d]{6}$/i.test(s.borderColor))||s.photoShadow!==undefined&&!['none','soft','lift'].includes(s.photoShadow))fail();
  }else if(c.kind==='media'){
   const m=target.media;if(!m||!['audio','video'].includes(target.type)||!keys(c,['kind','id','start','end','loop','muted'])||Object.keys(c).length<3||c.start!==undefined&&!number(c.start,0,m.duration)||c.end!==undefined&&!number(c.end,0,m.duration)||['loop','muted'].some(k=>(c as any)[k]!==undefined&&typeof(c as any)[k]!=='boolean')||(c.end??m.end)-(c.start??m.start)<.25)fail();
  }else fail();changes.push(c);
 }
 let explanations:AssistExplanation[]|undefined;
 if(brief.version>=2){
  const refs=assistSources(brief),seenIndices=new Set<number>();
  if(!Array.isArray(value.explanations)||value.explanations.length!==changes.length)fail('建议缺少逐项依据，原稿仍保留。');
  explanations=value.explanations.map((e:any)=>{
   if(!keys(e,['index','reason','sources'])||!Number.isInteger(e.index)||e.index<0||e.index>=changes.length||seenIndices.has(e.index)||!text(e.reason,240)||!Array.isArray(e.sources)||!e.sources.length||e.sources.length>6||new Set(e.sources).size!==e.sources.length||e.sources.some((s:any)=>typeof s!=='string'||!refs.some(r=>r.id===s)))fail('建议依据超出本次发送范围，原稿仍保留。');
   seenIndices.add(e.index);return {index:e.index,reason:e.reason,sources:[...e.sources]};
  });
 }
 return {version:brief.version,requestId:brief.requestId,summary:value.summary,warnings:[...value.warnings],changes,...(explanations?{explanations}:{})};
}
export function assertAssistOriginal(document:JournalDocument,context:AssistContext){
 if(context.docId!==document.id||context.pageId!==journalPageId(document)||context.before!==journalFingerprint(document))fail('原稿或当前页已变化，请重新生成；当前内容未覆盖。');
}
/** Work on a copy and retain book identity, source bytes, other pages and one Undo boundary. */
export function applyAssist(document:JournalDocument,context:AssistContext,proposal:AssistProposal,indices:number[]){
 assertAssistOriginal(document,context);
 const parsed=parseAssist(proposal,context.brief);if(!indices.length||new Set(indices).size!==indices.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=parsed.changes.length))fail('请至少保留一项有效修改。');
 const selected=parsed.changes.filter((_,i)=>indices.includes(i)),d=journalContent(document),changedText=new Set<string>();let reflow=false;
 for(const c of selected){
  if(c.kind==='page'){
   if(c.style!==undefined){d.style=c.style;reflow=true;}if(c.variant!==undefined){d.variant=c.variant;reflow=true;}if(c.background!==undefined)d.background=c.background;if(c.paper!==undefined)d.paper=c.paper;continue;
  }
  const e=d.elements.find(e=>e.id===c.id);if(!e)fail();
  if(c.kind==='text'){if(c.body!==undefined)e.text=c.body;if(c.title!==undefined)e.title=c.title;changedText.add(e.id);}
  else if(c.kind==='textStyle'){applyTextStyle(e,c.style,c.part!);changedText.add(e.id);}
  else if(c.kind==='textPosition'){if(e.photoId)fail('照片说明保留照片绑定，不能在此更换位置。');if(c.position==='free')delete e.flowPosition;else e.flowPosition=c.position as JournalElement['flowPosition'];reflow=true;changedText.add(e.id);}
  else if(c.kind==='photoStyle')continue;
  else if(c.kind==='media'){const patch:any={};for(const k of ['start','end','loop','muted'] as const)if(c[k]!==undefined)patch[k]=c[k];const media={...e.media,...patch};if(!validJournalClip(e.type,media))fail();e.media=media;}
 }
 if(reflow){reflowJournalPhotos(d);for(const e of d.elements.filter(e=>e.type==='photo'))e.rotation=document.elements.find(old=>old.id===e.id)!.rotation;}
 for(const c of selected.filter(c=>c.kind==='photoStyle'))Object.assign(d.elements.find(e=>e.id===c.id)!,c.style);
 for(const e of d.elements)if(e.type==='text'&&(reflow||changedText.has(e.id))){const layout=textLayout(e,d);if(layout.overflow)fail('建议文字或字号超出当前页空间，请取消该项、缩短文字或调整布局。');e.h=layout.height;}
 if(d.elements.some(e=>e.type==='photo'&&(e.x<0||e.y<0||e.x+e.w>d.width+.05||e.y+e.h>d.height+.05)))fail('建议布局放不下照片，请取消布局项后重试。');
 // Reject newly covered text/media while retaining intentional overlaps already in the original.
 const old=new Map(document.elements.map(e=>[e.id,e])),content=d.elements.filter(e=>kinds.includes(e.type)),box=(e:JournalElement,doc:JournalDocument)=>({...e,h:e.type==='text'?textLayout(e,doc).height:e.h}),area=(a:JournalElement,b:JournalElement)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
 for(const e of content){const original=old.get(e.id)!;if(e.x===original.x&&e.y===original.y&&e.w===original.w&&box(e,d).h===box(original,document).h)continue;for(const other of content){if(e.id===other.id||e.type==='photo'&&other.type==='photo')continue;if(area(box(e,d),box(other,d))>area(box(original,document),box(old.get(other.id)!,document))+1)fail('建议会遮挡当前页的文字或片段，请取消布局、位置或字号项后重试。');}}
 d.title=document.title;const result=journalContent(d);if(!validJournal(result))fail('建议未通过原稿存储格式检查，当前内容未覆盖。');return {document:result,changed:journalFingerprint(result)!==journalFingerprint(document),textChanged:selected.some(c=>c.kind==='text'),fonts:[...new Set(selected.filter(c=>c.kind==='textStyle'&&c.style.font).map(c=>String(c.style.font)))]};
}
const fontNames:Record<string,string>={sans:'无衬线',serif:'宋体',hand:'手写',brush:'墨韵',running:'行书',cursive:'草书',fangsong:'仿宋',mono:'等宽'};
const values:Record<string,string>={title:'标题',body:'正文',both:'标题与正文',font:'字体',fontSize:'字号',color:'颜色',textAlign:'对齐',bold:'加粗',italic:'斜体',underline:'下划线',rotation:'旋转',cornerRadius:'圆角等级',borderWidth:'边框宽度',borderColor:'边框颜色',photoShadow:'阴影',start:'起点',end:'终点',loop:'循环',muted:'静音',style:'风格',variant:'构图',background:'纸色',paper:'纸张',ratio:'比例',duration:'时长（秒）'};
function description(v:any):string{if(v===true)return '开启';if(v===false)return '关闭';return fontNames[String(v)]||paperChoices.find(p=>p.id===v)?.name||({left:'左对齐',center:'居中',right:'右对齐',free:'自由位置','before-photos':'照片上方','after-photos':'照片下方','left-of-photos':'照片左侧','right-of-photos':'照片右侧',nature:'自然手记',magazine:'纸上杂志',minimal:'简洁图鉴',none:'无',soft:'柔和',lift:'浮起'} as Record<string,string>)[String(v)]||String(v??'未设置');}
function picked(source:any,names:string[]){const value:any={};for(const key of names)value[key]=source[key];return value;}
function fields(v:any){return Object.keys(v).filter(k=>v[k]!==undefined).map(k=>(values[k]||k)+'：'+description(v[k])).join('；');}
export function assistTextChecks(before:string,after:string){
 const warnings:string[]=[],tokens=(s:string):string[]=>s.match(/\d+(?:[.:/-]\d+)*|[一二三四五六七八九十百千万两]+(?:只|分钟|秒|天|米|公里)/g)||[],old=tokens(before),added=[...new Set(tokens(after).filter(value=>!old.includes(value)))];
 if(added.length)warnings.push('建议新增数字或数量表达，请核对：'+added.slice(0,8).join('、'));
 const uncertain=(s:string)=>/可能|疑似|不确定|待确认|无法确认|无法确定|未确认|未确定|尚未确认|暂时无法|\b(?:maybe|possibly|possible|uncertain|unconfirmed|unsure|not sure)\b/i.test(s);
 if(uncertain(before)&&!uncertain(after))warnings.push('原文含不确定性，建议可能弱化了限定；请保留需要的提示。');
 return warnings;
}
export function assistRows(document:JournalDocument,proposal:AssistProposal,selected:number[],brief?:AssistBrief){
 const eligible=assistElements(document);return proposal.changes.map((c,index)=>{const e=document.elements.find(e=>e.id===c.id),label=c.kind==='page'?'当前整页':eligible.find(e=>e.id===c.id)?.label||'当前元素';let before='',after='';
  if(c.kind==='text'){before=[c.title!==undefined?'标题：'+e!.title:'',c.body!==undefined?'正文：'+e!.text:''].filter(Boolean).join('\n');after=[c.title!==undefined?'标题：'+c.title:'',c.body!==undefined?'正文：'+c.body:''].filter(Boolean).join('\n');}
  else if(c.kind==='textStyle'){before=(c.part==='both'?['title','body']: [c.part!]).map(part=>values[part]+' · '+fields(picked(textStyle(e!,part as 'title'|'body'),Object.keys(c.style)))).join('\n');after=(values[c.part!]||'')+' · '+fields(c.style);}
  else if(c.kind==='textPosition'){before=description(e!.flowPosition||'free');after=description(c.position);}
  else if(c.kind==='photoStyle'){before=fields(picked({...e,cornerRadius:e!.cornerRadius??0,borderWidth:e!.borderWidth??6,borderColor:e!.borderColor||'#fffef9',photoShadow:e!.photoShadow||'none'},Object.keys(c.style)));after=fields(c.style);}
  else if(c.kind==='media'){const patch:any={};for(const k of ['start','end','loop','muted'] as const)if(c[k]!==undefined)patch[k]=c[k];before=fields(picked(e!.media,Object.keys(patch)));after=fields(patch);}
  else {const patch:any={};for(const k of ['style','variant','background','paper'] as const)if(c[k]!==undefined)patch[k]=c[k];before=fields(picked(document,Object.keys(patch)));after=fields(patch);}
  const explanation=proposal.explanations?.find(e=>e.index===index),sources=brief?assistSources(brief):[];
  const checks=c.kind==='text'?assistTextChecks(before,after):[];if(c.kind==='text'&&brief?.goal?.task==='bilingual'&&c.body!==undefined&&(!/[\u3400-\u9fff]/.test(c.body)||!/[A-Za-z]/.test(c.body)))checks.push('正文尚未同时出现中文与英文，请核对对照目标；字符检查不能验证翻译质量。');
  return {index,label,kind:c.kind,before:before||'未设置',after,selected:selected.includes(index),textChanged:c.kind==='text',checks,lengthLabel:c.kind==='text'&&c.body!==undefined&&brief?.goal?'正文 '+Array.from(e!.text).length+' → '+Array.from(c.body).length+' 字／上限 '+brief.goal.maxBodyChars:'',reason:explanation?.reason||'',sources:explanation?.sources.map(id=>sources.find(s=>s.id===id)).filter(Boolean)||[]};
 });
}
/** Provider references are matched to captured, user-approved input; they do not verify a claim. */
export function assistSources(brief:AssistBrief){
 return [{id:'instructions',label:'本次调整要求',text:brief.instructions},...(brief.goal?[{id:'goal',label:'本次写作目标',text:assistGoalSummary(brief.goal)}]:[]),...brief.elements.map((e,i)=>({id:'element:'+e.id,label:'所选元素 '+(i+1),text:assistElementDetails(e)})),...(brief.context?.notes?[{id:'notes',label:'我的补充说明',text:brief.context.notes}]:[]),...(brief.context?.pages||[]).map(p=>({id:p.id,label:'第 '+p.number+' 页 · 只读摘录',text:p.text}))];
}
export function assistSendRows(brief:AssistBrief){
 return [{label:'本次调整要求',value:brief.instructions},...(brief.goal?[{label:'本次写作目标',value:assistGoalSummary(brief.goal)}]:[]),{label:'当前页设置',value:fields(brief.page)+'；'+(brief.allowPageLayout?'允许当前页布局':'不允许整页布局')},...brief.elements.map((e,i)=>({label:'所选元素 '+(i+1)+' · '+({text:'文字',photo:'照片',audio:'音频',video:'视频'} as Record<string,string>)[e.type],value:assistElementDetails(e)})),...assistSources(brief).filter(s=>s.id==='notes'||s.id.startsWith('page-')).map(s=>({label:s.label,value:s.text}))];
}

function assistElementDetails(e:any){const types:Record<string,string>={text:'文字',photo:'照片',audio:'音频',video:'视频'},roles:Record<string,string>={heading:'页首标题与概述',text:'文字框',caption:'照片说明',photo:'照片',audio:'音频片段',video:'视频片段'};return ['类型：'+types[e.type]+'；用途：'+roles[e.role],e.type==='text'?'标题样式：'+fields(e.titleStyle)+'\n正文样式：'+fields(e.bodyStyle)+'\n位置：'+description(e.position):'',e.title!==undefined?'标题：'+e.title:'',e.text!==undefined?'正文：'+e.text:'',e.media?'片段：'+fields(e.media):''].filter(Boolean).join('\n');}
