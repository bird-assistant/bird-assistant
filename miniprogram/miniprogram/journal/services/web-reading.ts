import {api,sessionRevision} from '../../services/community';
import {requireOnlineBooks,ONLINE_BOOK_ROOT} from './online-books';
export type WebPublication={status:'private'|'pending'|'approved'|'rejected'|'withdrawn'|'expired';revision?:string;publicationRevision?:string;submitted?:string;reviewed?:string;reason?:string};
export type WebBook={version:1;id:string;reader:string;readerName:string;title:string;sha256:string;owned:boolean;allowExport:boolean;communityPublic:boolean;publicationRevision:string;webPublication:WebPublication;url:string;sessions:number;sessionMinutes:30;author:string};
export const validWebBookId=(value:string)=>/^book_[a-f0-9]{32}$/.test(value);
const string=(value:unknown,max:number)=>typeof value==='string'&&value.length<=max;
export function webCode(value:string){const code=value.toUpperCase().replace(/[\s-]/g,'');if(!/^[2-9A-HJ-NP-Z]{8}$/.test(code))throw Error('请输入网页上显示的 8 位阅读码，不含字母 I、O 或数字 0、1。');return code.slice(0,4)+'-'+code.slice(4);}
export function checkedWebBook(value:any,id:string):WebBook{
 const state=value?.webPublication;
 if(!validWebBookId(id)||value?.version!==1||value.id!==id||!/^bird_[a-f0-9]{32}$/.test(value.reader||'')||!string(value.readerName,100)||!string(value.title,1000)||!string(value.author,100)||!/^[a-f0-9]{64}$/.test(value.sha256||'')||typeof value.owned!=='boolean'||typeof value.allowExport!=='boolean'||typeof value.communityPublic!=='boolean'||!string(value.publicationRevision,80)||value.publicationRevision&&!/^bookreview_[a-f0-9]{32}$/.test(value.publicationRevision)||!state||!['private','pending','approved','rejected','withdrawn','expired'].includes(state.status)||!Number.isInteger(value.sessions)||value.sessions<0||value.sessions>8||value.sessionMinutes!==30)throw Error('网页阅读信息暂不可读，请刷新后重试。');
 if(state.status!=='private'&&(!/^webreview_[a-f0-9]{32}$/.test(state.revision||'')||!/^bookreview_[a-f0-9]{32}$/.test(state.publicationRevision||'')||!string(state.reason,300)||!Number.isFinite(Date.parse(state.submitted))||state.reviewed&&!Number.isFinite(Date.parse(state.reviewed))))throw Error('网页公开审核状态暂不可读，请刷新。');
 if(value.owned===false&&(state.status!=='private'||value.publicationRevision!==''))throw Error('网页阅读权限信息异常。');
 const secure=new RegExp('^https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?/reading/'+id+'$');
 let dev=false;try{dev=wx.getDeviceInfo().platform==='devtools';}catch{}
 const local=new RegExp('^http://(?:127\\.0\\.0\\.1|localhost)(?::[0-9]{1,5})?/reading/'+id+'$');
 if(!string(value.url,300)||!(secure.test(value.url)||dev&&local.test(value.url)))throw Error('阅读域名尚不可用，请联系服务维护者检查配置。');
 return value as WebBook;
}
function failure(error:unknown):Error{const e=error as {code?:string;message?:string};const messages:Record<string,string>={WEB_NOT_CONFIGURED:'服务尚未配置网页阅读域名，仍可在小程序中阅读。',WEB_CODE_EXPIRED:'阅读码已过期或不属于本书，请在对应网页重新生成。',WEB_CODE_USED:'阅读码已经使用，请在网页重新开始。',WEB_SESSION_LIMIT:'已达到网页会话上限，请先结束不再使用的网页。',WEB_RATE_LIMIT:'操作较多，请稍后重试。',WEB_CONSENT:'当前整本版本或公开权限已变化，请刷新后重新确认。'};return Error(messages[e.code||'']||e.message||'网页阅读结果尚未确认，请刷新。');}
async function request(id:string,suffix:string,method:'GET'|'POST'|'DELETE'='GET',body?:Record<string,unknown>){if(!validWebBookId(id))throw Error('整本地址无效，请从在线手帐重新打开。');try{return await api(ONLINE_BOOK_ROOT+'/'+id+suffix,method,body);}catch(error){throw failure(error);}}
export async function requireWebBooks(){const cap=await requireOnlineBooks();if(cap.journalWebVersion!==1||cap.journalWebConfigured!==true)throw Error('当前服务尚未配置网页阅读，仍可在小程序中阅读或按作者允许保存整本文件。');}
export async function webBook(id:string){const revision=sessionRevision();await requireWebBooks();if(revision!==sessionRevision())throw Error('社区账号已变化，请重新打开。');const state=checkedWebBook(await request(id,'/web'),id);if(revision!==sessionRevision())throw Error('社区账号已变化，请重新打开。');return state;}
export function sameWebBook(a:WebBook,b:WebBook){return a.id===b.id&&a.reader===b.reader&&a.sha256===b.sha256&&a.owned===b.owned&&a.allowExport===b.allowExport&&a.url===b.url&&a.communityPublic===b.communityPublic&&a.publicationRevision===b.publicationRevision&&a.webPublication.status===b.webPublication.status&&a.webPublication.revision===b.webPublication.revision;}
export async function pairWebBook(state:WebBook,code:string){const result=await request(state.id,'/web-pair','POST',{code:webCode(code),sha256:state.sha256,consent:true});if(result?.authorized!==true||!Number.isInteger(result.expiresIn)||result.expiresIn<1||result.expiresIn>1800)throw Error('网页确认结果尚未核对，请刷新查看会话。');}
export async function endWebSessions(id:string){const result=await request(id,'/web-sessions','DELETE');if(result?.ended!==true)throw Error('网页会话结束结果尚未确认，请重试。');}
export async function publishWebBook(state:WebBook,enabled:boolean){if(!state.owned)throw Error('只有作者可以设置网页公开。');return checkedWebBook(await request(state.id,'/web-publication',enabled?'POST':'DELETE',enabled?{sha256:state.sha256,publicationRevision:state.publicationRevision,consent:true}:undefined),state.id);}
export function webLabels(state:WebBook){const status=state.webPublication.status;return {publicLabel:({private:'未向网页公开',pending:'网页公开审核中',approved:'已向网页公开',rejected:'网页公开未通过',withdrawn:'已停止网页公开',expired:'原网页审核已失效'})[status],canStop:state.owned&&['pending','approved'].includes(status),canSubmit:state.owned&&state.communityPublic&&!['pending','approved'].includes(status)};}
