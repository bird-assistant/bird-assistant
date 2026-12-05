export function forumBook(value:any){if(!value||!/^book_[0-9a-f]{32}$/.test(value.id))return null;const available=value.available===true&&typeof value.title==='string'&&value.title.length<=1000&&Number.isInteger(value.pages)&&value.pages>0&&value.pages<=32&&typeof value.allowExport==='boolean';return available?{id:value.id,available:true,title:value.title,pages:value.pages,allowExport:value.allowExport,loginRequired:false}:{id:value.id,available:false,loginRequired:value.loginRequired===true,title:value.loginRequired===true?'登录后确认整本访问':'整本已不可公开访问'};}
import {readPhotoDetails,readEmbeddedPhotoDetails} from './photo-details';
export function forumTime(value:unknown){
  if(typeof value!=='string'||!value)return '';
  if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
  const stamp=Date.parse(value);return Number.isFinite(stamp)?new Date(stamp+8*3600000).toISOString().slice(0,16).replace('T',' '):'';
}
export function forumPost(row:any){
  const name=typeof row.publicName==='string'&&row.publicName?row.publicName:'鸟友';
  const reactions=Array.isArray(row.reactions)?row.reactions:[];
  const pollPreview=row.poll?.candidates?.slice(0,3).map((bird:{name:string;votes:number})=>`${bird.name} ${bird.votes}票`).join(' · ') || '';
  const details=readPhotoDetails(row.body),embedded=readEmbeddedPhotoDetails(details.body);
  return {...row,book:forumBook(row.book),body:embedded.body,manualCamera:details.camera,embeddedCamera:embedded.camera,publicName:name,initial:Array.from(name)[0],posted:forumTime(row.updatedAt||row.created),
    pollPreview,liked:reactions.includes('like'),favorited:row.bookmarked===true||reactions.includes('bookmark'),
    hasLikes:Number.isInteger(row.likes)&&row.likes>=0,hasReplies:Number.isInteger(row.replyCount)&&row.replyCount>=0,
    likes:Number.isInteger(row.likes)?row.likes:0,replyCount:Number.isInteger(row.replyCount)?row.replyCount:0,reacting:false,likePending:false,bookmarkPending:false};
}
export type ReplyView={id:string;memberId:string;publicName:string;body:string;species:string;parentId:string;replyToName:string;status:string;posted:string;created:string;initial:string;depth:number;indent:number;previewVisible:boolean;likes:number;liked:boolean;pinned:boolean};
export function forumThreads(value:any[]):Array<{id:string;root:ReplyView;children:ReplyView[];hiddenCount:number}>{
  const replies=new Map<string,ReplyView>();
  for(const item of value||[]){if(!item||typeof item.id!=='string'||!item.id)continue;const name=item.publicName||'鸟友';replies.set(item.id,{...item,publicName:name,initial:Array.from(String(name))[0],parentId:item.parentId||'',likes:Number.isInteger(item.likes)&&item.likes>=0?item.likes:0,liked:item.liked===true,pinned:item.pinned===true,status:item.status||'approved',posted:forumTime(item.created),depth:0,indent:0,previewVisible:true});}
  const compare=(a:ReplyView,b:ReplyView)=>String(a.created||'').localeCompare(String(b.created||''))||a.id.localeCompare(b.id);
  // Repair cycles only in the presentation graph. Keep the original parent ID for reply actions.
  const parents=new Map<string,string>();for(const row of replies.values())parents.set(row.id,replies.has(row.parentId)&&row.parentId!==row.id?row.parentId:'');
  const complete=new Set<string>();
  for(const id of replies.keys()){
    const path:string[]=[],seen=new Map<string,number>();let cursor=id;
    while(cursor&&!complete.has(cursor)){
      if(seen.has(cursor)){const root=path.slice(seen.get(cursor)!).sort()[0];parents.set(root,'');break;}
      seen.set(cursor,path.length);path.push(cursor);cursor=parents.get(cursor)||'';
    }
    for(const node of path)complete.add(node);
  }
  const siblings=new Map<string,ReplyView[]>();for(const row of replies.values()){const parent=parents.get(row.id)||'';if(!siblings.has(parent))siblings.set(parent,[]);siblings.get(parent)!.push(row);}
  for(const list of siblings.values())list.sort(compare);
  return (siblings.get('')||[]).map(root=>{
    const children:ReplyView[]=[],stack=(siblings.get(root.id)||[]).map(row=>({row,depth:1})).reverse();
    while(stack.length){
      const {row,depth}=stack.pop()!;row.depth=depth;row.indent=Math.min(2,depth-1);row.replyToName=row.replyToName||replies.get(row.parentId)?.publicName||'';
      row.previewVisible=false;children.push(row);
      const next=siblings.get(row.id)||[];for(let i=next.length-1;i>=0;i--)stack.push({row:next[i],depth:depth+1});
    }
    return {id:root.id,root,children,hiddenCount:children.filter(row=>!row.previewVisible).length};
  });
}
