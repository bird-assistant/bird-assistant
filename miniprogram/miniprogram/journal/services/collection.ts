import type {SharedJournalRef} from './shared-journals';
import {sharedTitle,sharedJournalKey} from './shared-journals';
export type CollectionRow=SharedJournalRef&{key:string;cover:string;author:string;verified:boolean;};
/** Local references remain visible offline; remote rows are accepted only from approved public posts. */
export function projectCollection(refs:SharedJournalRef[],posts:any[],hidden:string[],query='',filter='all'){
 const rows=new Map<string,CollectionRow>(),muted=new Set(hidden);
 for(const ref of refs){const key=sharedJournalKey(ref);if(!muted.has(key))rows.set(key,{...ref,title:ref.source==='message'?sharedTitle(ref.title,true):ref.title,key,cover:'',author:ref.source==='message'?'鸟友私信':'公开分享 · 打开时重新核验',verified:false});}
 for(const post of posts.slice(0,2000)){
  if(!post||post.visibility!=='public'||post.status&&post.status!=='approved'||typeof post.id!=='string')continue;
  for(let index=0;index<Math.min(9,post.gallery?.length||0);index++){
   const media=post.gallery[index];if(media?.kind!=='journal'||typeof media.image!=='string'||!media.image)continue;
   const ref:SharedJournalRef={source:'publication',id:post.id,index,title:String(media.label||post.title||'鸟友手帐').slice(0,100),at:typeof post.created==='string'?post.created:typeof post.updatedAt==='string'?post.updatedAt:''},key=sharedJournalKey(ref),old=rows.get(key);
   if(!muted.has(key))rows.set(key,{...ref,...old,key,cover:media.image,author:String(post.publicName||'鸟友分享').slice(0,100),verified:true});
  }
 }
 const q=query.trim().toLowerCase();return [...rows.values()].filter(r=>(filter==='all'||r.source===filter)&&(!q||(r.title+' '+r.author).toLowerCase().includes(q))).sort((a,b)=>b.at.localeCompare(a.at)||a.key.localeCompare(b.key));
}
export function bookmarkNextPage(value:any,offset:number,limit=20){
 if(value?.pagination!==1)return {more:false,next:offset};
 const next=Number(value.nextOffset),more=value.hasMore===true&&Number.isSafeInteger(next)&&next>offset&&next<=offset+limit&&next<=2000;
 return {more,next:more?next:offset};
}
