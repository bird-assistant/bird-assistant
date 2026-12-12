import {faultSummary} from './diagnostics';
/** App-owned choices and confirmations are rendered by the visible page, never by a native sheet. */
export interface AppDialog {
  id:number;kind:'modal'|'sheet';title:string;content:string;options:string[];
  editable:boolean;value:string;placeholder:string;confirmText:string;cancelText:string;showCancel:boolean;danger:boolean;thumbnails:string[];descriptions:string[];icons:string[];
}
type SheetOptions=WechatMiniprogram.ShowActionSheetOption&{title?:string;content?:string;thumbnails?:string[];descriptions?:string[];icons?:string[]};
type Host={render:(dialog:AppDialog|null)=>void};
type Pending={host:Host;dialog:AppDialog;finish:(value:number|string|null,hidden:boolean)=>void};
let active:Host|undefined,current:Pending|undefined,sequence=0;
const queue:Pending[]=[];
function invoke<T>(callback:((value:T)=>unknown)|undefined,value:T){try{const reply=callback?.(value);if(reply&&typeof (reply as PromiseLike<unknown>).then==='function')Promise.resolve(reply).catch(error=>faultSummary('app-dialog-callback',error));}catch(error){faultSummary('app-dialog-callback',error);}}
function next(){if(current||!active)return;const index=queue.findIndex(item=>item.host===active);if(index<0)return;current=queue.splice(index,1)[0];active.render(current.dialog);}
function close(value:number|string|null,hidden=false){const item=current;if(!item)return;current=undefined;item.host.render(null);try{item.finish(value,hidden);}finally{next();}}
export function bindAppDialogs(render:Host['render']){
  const host={render};
  return {show(){active=host;next();},hide(){if(active===host)active=undefined;const pending=queue.filter(item=>item.host===host);for(const item of pending)queue.splice(queue.indexOf(item),1);if(current?.host===host)close(null,true);for(const item of pending)item.finish(null,true);render(null);},respond(id:number,value:number|string|null){if(active===host&&current?.host===host&&current.dialog.id===id)close(value);}};
}
function dialog(kind:AppDialog['kind'],options:WechatMiniprogram.ShowModalOption|SheetOptions):AppDialog{
  const modal=options as WechatMiniprogram.ShowModalOption;
  const sheet=options as SheetOptions;
  return {id:++sequence,kind,title:modal.title||'请选择',content:modal.content||'',options:[...(sheet.itemList||[])],thumbnails:sheet.thumbnails||[],descriptions:sheet.descriptions||[],icons:sheet.icons||[],editable:!!modal.editable,value:modal.editable?modal.content||'':'',placeholder:modal.placeholderText||'',confirmText:modal.confirmText||'确定',cancelText:modal.cancelText||'取消',showCancel:modal.showCancel!==false,danger:/删除|清空|丢弃|移除|注销|清除|不可撤销/.test((modal.title||'')+(modal.confirmText||''))||!!modal.confirmColor&&/^#(?:a|b|c|d|e|f)/i.test(modal.confirmColor)};
}
function submit(value:AppDialog,finish:Pending['finish']){if(!active){finish(null,true);return;}queue.push({host:active,dialog:value,finish});next();}
export function showAppModal(options:WechatMiniprogram.ShowModalOption):Promise<WechatMiniprogram.ShowModalSuccessCallbackResult>{
  return new Promise(resolve=>submit(dialog('modal',options),(value,hidden)=>{const result={confirm:value!==null,cancel:value===null,content:typeof value==='string'?value:'',errMsg:hidden?'appModal:fail page hidden':'appModal:ok'};if(hidden)invoke(options.fail,{errMsg:result.errMsg});else invoke(options.success,result);invoke(options.complete,result);resolve(result);}));
}
export function showAppActionSheet(options:SheetOptions):Promise<WechatMiniprogram.ShowActionSheetSuccessCallbackResult>{
  return new Promise(resolve=>submit(dialog('sheet',options),(value,hidden)=>{const result={tapIndex:typeof value==='number'?value:-1,errMsg:hidden?'appActionSheet:fail page hidden':value===null?'appActionSheet:fail cancel':'appActionSheet:ok'};if(result.tapIndex<0)invoke(options.fail,{errMsg:result.errMsg});else invoke(options.success,result);invoke(options.complete,result);resolve(result);}));
}
