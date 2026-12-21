import {navigate} from '../../services/navigation';

/** Reuse only the adjacent delivery form for this exact book. Preserve its draft and permissions. */
export function switchBookDelivery(kind:'received'|'network',id:string){
  if(!id)return;
  const route='journal/'+kind+'/index';
  const stack=typeof getCurrentPages==='function'?getCurrentPages():[];
  const previous=stack[stack.length-2];
  if(previous?.route===route&&previous.options?.share===id){
    wx.navigateBack({delta:1,fail:()=>wx.showToast({title:'返回失败，请重试',icon:'none'})});
    return;
  }
  navigate({url:'/'+route+'?share='+encodeURIComponent(id)});
}
