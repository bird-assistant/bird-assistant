import {forumThreads} from '../../services/forum';
export const REPLY_ROOT_BATCH=10,REPLY_CHILD_BATCH=6;
/** Keep the presentation graph iterative; only requested rows populate this presentation window. */
export function replyWindow(value:any[],rootLimit=REPLY_ROOT_BATCH,childLimits:Record<string,number>={}){
 const all=forumThreads(value),limit=Number.isFinite(rootLimit)?Math.max(0,Math.floor(rootLimit)):REPLY_ROOT_BATCH;
 const threads=all.slice(0,limit).map(thread=>{
  const requested=childLimits[thread.id],count=Number.isFinite(requested)?Math.max(0,Math.min(thread.children.length,Math.floor(requested))):0;
  return {...thread,children:thread.children.slice(0,count),childCount:thread.children.length,hiddenCount:thread.children.length-count};
 });
 return {threads,total:all.length,remaining:Math.max(0,all.length-threads.length)};
}
