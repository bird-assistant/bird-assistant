export const chatReactions=[{id:'like',symbol:'👍',name:'赞'},{id:'love',symbol:'❤️',name:'喜欢'},{id:'laugh',symbol:'😄',name:'开心'},{id:'wow',symbol:'😮',name:'惊喜'},{id:'sad',symbol:'😢',name:'难过'},{id:'bird',symbol:'🐦',name:'小鸟'}];
export type ChatReaction={emoji:string;count:number;mine:boolean};
export type ChatQuote={id:string;available?:boolean;sender?:string;nickname?:string;body?:string;kind?:string};
export type QuoteDraft={id:string;name:string;excerpt:string};
export function reactionRows(value:ChatReaction[]|undefined){return (Array.isArray(value)?value:[]).filter(r=>chatReactions.some(e=>e.id===r.emoji)&&Number.isSafeInteger(r.count)&&r.count>0).map(r=>({...r,...chatReactions.find(e=>e.id===r.emoji)!,countLabel:r.count>99?'99+':String(r.count)}));}
export function forwardLabel(card:{kind:string;contentType?:string}){return ({media:'媒体附件',book:'整本手帐',journal:'手帐',observation:'私人观察',location:'地图位置',post:'讨论帖',discovery:'发现',publication:'公开内容'} as Record<string,string>)[card.contentType||card.kind]||'分享内容';}
export function forwardIcon(card:{kind:string;contentType?:string}){return ({media:'photo',book:'journal',journal:'journal',location:'pin',post:'chat',discovery:'leaf',observation:'leaf'} as Record<string,string>)[card.contentType||card.kind]||'leaf';}
/** A small anchored surface stays clear of the header, keyboard and window edges. */
export function messagePopover(bounds:{left:number;right:number;top:number;bottom:number}|null,width:number,height:number,header:number,own:boolean,emojiOnly:boolean){
  const w=Math.max(1,Math.min(278,width-24)),h=emojiOnly?96:154,minY=Math.max(8,header+8),maxY=Math.max(minY,height-h-12),left=Math.max(12,Math.min(width-w-12,bounds?(own?bounds.right-w:bounds.left):(width-w)/2));
  const above=bounds?bounds.top-h-10:minY,top=Math.max(minY,Math.min(maxY,above>=minY?above:bounds?bounds.bottom+10:minY));return {left,top,width:w};
}
