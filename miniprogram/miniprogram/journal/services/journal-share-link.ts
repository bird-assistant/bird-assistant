/** Share approved publication references, never local paths, private message IDs or credentials. */
export function journalShareCard(publication:string,index:number,title:string,image=''){
 const fallback={title:'羽迹 · 记录观鸟时光',path:'/pages/home/index'};
 if(!publication||publication.length>128||!Number.isInteger(index)||index<0||index>8)return fallback;
 return {title:('手帐 · '+(title.trim()||'鸟友分享')).slice(0,80),path:'/journal/shared/index?publication='+encodeURIComponent(publication)+'&index='+index,...(/^https:\/\//.test(image)?{imageUrl:image}:{})};
}
export function sharedPublicationPages(value:any){
 if(value?.visibility!=='public'||value?.status&&value.status!=='approved')throw Error('这份分享已移除、撤回或不可见。');
 return (Array.isArray(value.gallery)?value.gallery:[]).slice(0,9).map((page:any,index:number)=>({index,kind:page?.kind,image:typeof page?.image==='string'?page.image:'',label:typeof page?.label==='string'?page.label.slice(0,100):'手帐页'})).filter((page:{kind:string;image:string})=>page.kind==='journal'&&!!page.image);
}
