import {api,sessionRevision} from '../../services/community';
import {checkedOnlineBook,onlineBook,OnlineBook,requireOnlineBooks} from './online-books';
export const PUBLIC_BOOK_ROOT='/api/v1/community/book-publications';
export type Publication={status:'private'|'pending'|'approved'|'rejected'|'withdrawn';revision?:string;submitted?:string;reviewed?:string;reason?:string};
export function bookPublication(value:unknown):Publication{
 if(value===undefined)return {status:'private'};
 const p=value as Publication;
 if(!p||!['private','pending','approved','rejected','withdrawn'].includes(p.status)||p.status!=='private'&&(!/^bookreview_[0-9a-f]{32}$/.test(p.revision||'')||!Number.isFinite(Date.parse(p.submitted||''))||typeof p.reason!=='string'||p.reason.length>300))throw Error('公开状态暂不可读，请刷新。');
 return p;
}
export function publicBookState(meta:OnlineBook){const p=bookPublication(meta.publication);return {publicStatus:p.status,publicStatusLabel:({private:'仅定向共享',pending:'公开审核中',approved:'已公开',rejected:'公开未通过',withdrawn:'已停止公开'})[p.status],publicReason:p.reason||'',canSubmitPublic:meta.owned&&meta.available&&!['approved','pending'].includes(p.status),canStopPublic:meta.owned&&['approved','pending'].includes(p.status)};}
export async function requirePublicBooks(){const cap=await requireOnlineBooks();if(cap?.publicPublishing!==true||cap?.publicReview!==1)throw Error('当前服务尚未提供整本公开审核；定向共享与整本文件仍可使用。');}
export async function publicBookList(offset=0){await requirePublicBooks();const response=await api(PUBLIC_BOOK_ROOT+'?offset='+offset);if(!Array.isArray(response?.items)||response.items.length>20||typeof response.more!=='boolean')throw Error('公开整本列表暂不可读。');const items:OnlineBook[]=response.items.map((row:any)=>{const meta=checkedOnlineBook(row);if(meta.public!==true||!meta.available)throw Error('公开整本状态尚未确认。');return meta;});return {items,more:response.more};}
export async function setPublicBook(meta:OnlineBook,publish:boolean){if(!meta.owned||!meta.available||!meta.sha256)throw Error('只有作者可以操作当前完整版本。');const revision=sessionRevision();await requirePublicBooks();if(revision!==sessionRevision())throw Error('社区账号已变化，请重新打开。');const changed=checkedOnlineBook(await api(PUBLIC_BOOK_ROOT+'/'+meta.id,publish?'POST':'DELETE',publish?{sha256:meta.sha256,consent:true}:undefined));if(sessionRevision()!==revision||changed.id!==meta.id||!changed.owned||publish&&!['pending','approved'].includes(bookPublication(changed.publication).status)||!publish&&changed.public===true)throw Error('公开操作结果尚未确认，请刷新。');return changed;}
const safeCard={title:'羽迹 · 鸟友手帐',path:'/journal/network/index?mode=public',imageUrl:'/assets/covers/waterside.jpg'};
/** Never share a private-page screenshot/title as the platform timeout fallback. */
export function publicBookCard(id:string){const revision=sessionRevision();let timer:ReturnType<typeof setTimeout>;const promise=Promise.race([onlineBook(id).then(meta=>meta.public===true&&meta.available&&sessionRevision()===revision?{...safeCard,title:meta.title.slice(0,80)||safeCard.title,path:'/journal/received/index?remote='+meta.id}:safeCard).catch(()=>safeCard),new Promise<typeof safeCard>(resolve=>{timer=setTimeout(()=>resolve(safeCard),2400);})]).finally(()=>clearTimeout(timer));return {...safeCard,promise};}
export async function reportPublicBook(id:string,reason:string){const text=reason.trim().slice(0,300);if(!text)throw Error('请填写举报说明。');const result=await api(PUBLIC_BOOK_ROOT+'/'+id+'/reports','POST',{reason:text});if(result?.received!==true)throw Error('举报结果未确认，请稍后重试。');}

export const PUBLIC_REPORT_REASONS=['包含个人隐私','可能侵权','不适宜内容'];
