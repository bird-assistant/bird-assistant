import {FieldNote,readFieldNotes} from '../../services/field-notes';
import {sessionRevision} from '../../services/community';
import {openWritingSession} from '../../services/writing-network';
import {forgetBusinessSession} from '../../services/vision-network';
import {nativeDeadline} from '../../services/native-deadline';
export type NoteSource={id:string;title:string;text:string};
export type NoteQuestionRequest={version:1;requestId:string;question:string;sources:NoteSource[]};
export type NoteAnswer={version:1;requestId:string;answer:string;citations:Array<{sourceId:string;quote:string}>;insufficient:boolean;warnings:string[]};
export type NoteQuestionContext={request:NoteQuestionRequest;account:number;originals:Array<{id:string;fingerprint:string}>};
const serial=(note:FieldNote)=>JSON.stringify({id:note.id,title:note.title,body:note.body,revision:note.revision,deletedAt:note.deletedAt});
const chars=(text:string)=>Array.from(text).length;
export function noteQuestionPreview(ids:string[],items?:FieldNote[]){
 if(ids.length>3||new Set(ids).size!==ids.length)throw Error('每次最多选择三篇不同的笔记。');
 const all=items||readFieldNotes();return ids.map((id,index)=>{const n=all.find(n=>n.id===id&&!n.deletedAt);if(!n||!n.body.trim())throw Error('所选笔记已变化或没有正文，请重新选择。');const text=Array.from(n.body).slice(0,1600).join('');return {id,sourceId:'n'+(index+1),title:n.title||'未命名笔记',text,truncated:chars(n.body)>1600,chars:chars(text)};});
}
export function prepareNoteQuestion(question:string,ids:string[]):NoteQuestionContext{
 const value=question.trim();if(!value||chars(value)>600)throw Error('请写下问题，最多 600 字。');if(!ids.length)throw Error('请先选择要依据的笔记，检查将发送的文字。');
 const account=sessionRevision(),all=readFieldNotes(),preview=noteQuestionPreview(ids,all);
 return {account,originals:ids.map(id=>{const n=all.find(n=>n.id===id&&!n.deletedAt);if(!n)throw Error('笔记已变化，请重新选择。');return {id,fingerprint:serial(n)};}),request:{version:1,requestId:'note-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),question:value,sources:preview.map(n=>({id:n.sourceId,title:n.title,text:n.text}))}};
}
export function noteQuestionCurrent(context:NoteQuestionContext){
 if(context.account!==sessionRevision())return false;try{const all=readFieldNotes();return context.originals.every(o=>{const n=all.find(n=>n.id===o.id);return !!n&&!n.deletedAt&&serial(n)===o.fingerprint;});}catch{return false;}
}
const exact=(v:any,keys:string[])=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
export function checkedNoteAnswer(value:unknown,context:NoteQuestionContext):NoteAnswer{
 const v=value as NoteAnswer,request=context.request;
 if(!exact(v,['version','requestId','answer','citations','insufficient','warnings'])||v.version!==1||v.requestId!==request.requestId||typeof v.answer!=='string'||!v.answer.trim()||chars(v.answer)>1200||typeof v.insufficient!=='boolean'||!Array.isArray(v.citations)||v.citations.length>3||!v.insufficient&&!v.citations.length||!Array.isArray(v.warnings)||v.warnings.length>3||v.warnings.some(w=>typeof w!=='string'||!w.trim()||chars(w)>160)||new Set(v.citations.map(c=>c?.sourceId)).size!==v.citations.length||v.citations.some(c=>!exact(c,['sourceId','quote'])||typeof c.quote!=='string'||chars(c.quote)<1||chars(c.quote)>180||!c.quote.trim()||!request.sources.some(s=>s.id===c.sourceId&&chars(c.quote)>=Math.min(4,chars(s.text.trim()))&&s.text.includes(c.quote))))throw Error('答案或原文引用未通过检查，没有修改笔记。');
 return {...v,citations:v.citations.map(c=>({...c})),warnings:[...v.warnings]};
}
const messages:Record<string,string>={NOT_CONFIGURED:'随手问服务尚未配置，原笔记仍保留。',AUTH_REQUIRED:'登录已过期，请到「我的」确认账号后重试。',AUTH_INVALID:'登录已过期，请到「我的」确认账号后重试。',RATE_LIMITED:'写作服务正忙或额度已用完，请稍后重试。',TIMEOUT:'答案等待超时，原笔记仍保留；请确认后再重试。',INVALID_OUTPUT:'答案或引用未通过检查，原笔记未修改。',PROVIDER_AUTH:'模型授权暂不可用，请维护者检查服务配置。',MODEL_UNAVAILABLE:'当前文字模型尚未启用。'};
/** No excerpt is sent before the caller obtains explicit consent and calls this method. */
export function startNoteQuestion(context:NoteQuestionContext){
 let cancelled=false,task:WechatMiniprogram.RequestTask|undefined,rejectCancel:(error:Error)=>void=()=>{},rejectRequest:(error:Error)=>void=()=>{};
 const cancellation=new Promise<never>((_resolve,reject)=>{rejectCancel=reject;});
 const result=(async()=>{if(!noteQuestionCurrent(context))throw Error('账号或所选笔记已变化，请重新检查。');const session=await openWritingSession();if(cancelled)throw Error('本次等待已取消。');if(!noteQuestionCurrent(context))throw Error('账号或所选笔记已变化，请重新检查。');if(session.capabilities.notesAssistanceVersion!==1)throw Error('当前服务还没有启用随手问，请维护者更新业务服务；原笔记仍保留。');
  const raw=await nativeDeadline<unknown>((resolve,reject)=>{rejectRequest=reject;return task=wx.request({url:session.origin+'/api/v1/journal/note-answers',method:'POST',timeout:25000,header:{Authorization:'Bearer '+session.token},data:context.request,
   success:r=>{if(cancelled){reject(Error('本次等待已取消。'));return;}if(r.statusCode===200){resolve(r.data);return;}if(r.statusCode===401&&context.account===sessionRevision())forgetBusinessSession(session.origin,session.token);const code=String((r.data as {error?:{code?:string}})?.error?.code||'');reject(Error(r.statusCode===404?'随手问接口尚未部署，原笔记仍保留。':messages[code]||'随手问暂未完成，原笔记仍保留。'));},fail:()=>reject(Error(cancelled?'本次等待已取消。':'连接未完成，请检查网络与服务状态；原笔记仍保留。'))});},28000,'随手问响应超时，原笔记仍保留，请重试。','notes-question');
  if(cancelled)throw Error('本次等待已取消。');if(!noteQuestionCurrent(context))throw Error('账号或原文已经变化，旧答案已停止采用，请重新检查。');return checkedNoteAnswer(raw,context);
 })();return {result:Promise.race([result,cancellation]),cancel(){if(cancelled)return;cancelled=true;const error=Error('本次等待已取消，原笔记仍保留。');rejectCancel(error);rejectRequest(error);try{task?.abort();}catch{}}};
}
export function noteAnswerText(answer:NoteAnswer,context:NoteQuestionContext){
 const refs=answer.citations.map(c=>{const s=context.request.sources.find(s=>s.id===c.sourceId)!;return '「'+s.title+'」\n'+c.quote;});
 return ['随手问 · 待核对建议','问题：'+context.request.question,answer.answer,answer.insufficient?'所选文字不足以确认完整答案。':'仅依据本次选中的笔记节选。',...answer.warnings,refs.length?'原文依据\n'+refs.join('\n\n'):'没有可用原文引用；请补充资料后再问。'].join('\n\n');
}
