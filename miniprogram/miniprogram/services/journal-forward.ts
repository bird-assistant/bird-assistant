import {sessionRevision,sessionState} from './community';
import {discardJournalOutput} from './journal-output-storage';
import {navigate} from './navigation';
import {uid} from './journal-model';

export type JournalPageForward={path:string;title:string;revision:number};
const pending=new Map<string,{page:JournalPageForward;expires:number;timer:number}>();
function cancel(token:string){
  const entry=pending.get(token);
  if(!entry)return;
  pending.delete(token);clearTimeout(entry.timer);discardJournalOutput(entry.page.path);
}
// Own the retained, disposable PNG until the recipient selector takes it.
// Only a one-time handle travels through the page stack.
export function forwardJournalPage(page:JournalPageForward){
  if(page.revision!==sessionRevision()||sessionState()!=='active')throw Error('请先登录羽迹，再发送手帐。');
  const token=uid();
  pending.set(token,{page,expires:Date.now()+60000,timer:setTimeout(()=>cancel(token),60000)});
  navigate({url:'/field/social/index?screen=forward&page='+encodeURIComponent(token),fail:()=>cancel(token)});
}
export function takeJournalPage(token:string){
  const entry=pending.get(token);
  if(!entry)return null;
  if(entry.expires<=Date.now()||entry.page.revision!==sessionRevision()||sessionState()!=='active'){
    cancel(token);return null;
  }
  pending.delete(token);clearTimeout(entry.timer);return entry.page;
}

export function expireJournalForwards(){
  const now=Date.now(),revision=sessionRevision();
  for(const pair of pending){
    const token=pair[0],entry=pair[1];
    if(now>=entry.expires||entry.page.revision!==revision)cancel(token);
  }
}
