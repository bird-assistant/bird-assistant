import {spaceStorage} from '../../services/local-space';
export interface ReplyDraft {post:string;body:string;species:string;speciesName:string;parentId:string;parentName:string;reference:string;images?:string[];}
const key=(owner:string)=>'bird-assistant.reply-drafts.v1.'+encodeURIComponent(owner);
function read(owner:string):ReplyDraft[]{
  if(!owner||owner.length>160)throw new Error('请先加载社区账号。');
  const value=spaceStorage.getStorageSync(key(owner));if(value===''||value==null)return [];
  const fields=['post','body','species','speciesName','parentId','parentName','reference'];
  if(value.version!==1||!Array.isArray(value.items)||value.items.length>80||!value.items.every((v:any)=>v&&fields.every(k=>typeof v[k]==='string'&&v[k].length<=(k==='body'?2000:160)))
    ||value.items.some((v:any)=>v.images!=null&&(!Array.isArray(v.images)||v.images.length>3||!v.images.every((path:unknown)=>typeof path==='string'&&path.length<=1200)))
    ||new Set(value.items.map((v:ReplyDraft)=>v.post)).size!==value.items.length)throw new Error('回复草稿读取失败。');
  return value.items.map((v:ReplyDraft)=>({...v,...(v.images?{images:[...v.images]}:{})}));
}
export function readReplyDraft(owner:string,post:string){return read(owner).find(v=>v.post===post)||null;}
export function saveReplyDraft(owner:string,draft:ReplyDraft){
  const items=read(owner),rest=items.filter(v=>v.post!==draft.post);
  if(!draft.body&&!draft.species&&!draft.parentId&&!draft.images?.length){spaceStorage.setStorageSync(key(owner),{version:1,items:rest});return;}
  if(rest.length>=80)throw new Error('已有80篇帖子的回复草稿，请先整理后再保存。');
  if(draft.body.length>2000||['post','species','speciesName','parentId','parentName','reference'].some(k=>String(draft[k as keyof ReplyDraft]).length>160))throw new Error('回复草稿超出长度限制。');
  if(draft.images&&(!Array.isArray(draft.images)||draft.images.length>3||draft.images.some(path=>typeof path!=='string'||path.length>1200)))throw new Error('回复最多附加3张照片。');
  spaceStorage.setStorageSync(key(owner),{version:1,items:[{...draft,...(draft.images?{images:[...draft.images]}:{})},...rest]});
}
