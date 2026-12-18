import {nativeEffect} from './native-deadline';
import { NavigationPage, syncNavigation } from './tabs';

type Destination=WechatMiniprogram.NavigateToOption;
type StackPage={route?:string;options?:Record<string,string|undefined>;data?:Record<string,unknown>};
function identity(url:string){
  const parts=url.replace(/^\//,'').split('?'),params=new Map<string,string>();
  for(const part of (parts[1]||'').split('&')){if(!part)continue;const at=part.indexOf('=');params.set(decodeURIComponent(at<0?part:part.slice(0,at)),decodeURIComponent(at<0?'':part.slice(at+1)));}
  return parts[0]+'?'+Array.from(params).sort((a,b)=>a[0].localeCompare(b[0])).map(pair=>encodeURIComponent(pair[0])+'='+encodeURIComponent(pair[1]||'')).join('&');
}
function pageIdentity(page:StackPage){return identity('/'+page.route+'?'+Object.entries(page.options||{}).map(pair=>encodeURIComponent(pair[0])+'='+encodeURIComponent(pair[1]||'')).join('&'));}
function replaceable(page:StackPage|undefined){
  // Editors, pickers, replies and in-progress operations retain their back stack.
  if(page?.route==='field/social/index')return !page.data?.editing&&!page.data?.working&&!page.data?.text&&!page.data?.groupName&&['friends','member','inbox','chat','groups','group','blocked'].includes(String(page.data?.screen||page.options?.screen));
  return page?.route==='field/hub/index'&&['record','species','library','external','feed','mine','bookmarks','observations','growth'].includes(String(page.data?.screen||page.options?.screen))&&!page.data?.body;
}

// A second tap can arrive before WeChat has installed the first page in the stack.
const transitions=new WeakMap<object,{target:string;at:number}>();
/** Reuse read-only destinations and bound related-detail chains below WeChat's ten-page limit. */
export function navigate(options:Destination):void{
  const pages:StackPage[]=typeof getCurrentPages==='function'?getCurrentPages():[],target=identity(options.url),top=pages[pages.length-1];
  const fail:NonNullable<Destination['fail']>=error=>{options.fail?.(error);nativeEffect(fail=>wx.showToast?.({title:'页面未能打开，请返回一页后重试',icon:'none',fail}),'navigation-toast');};
  // Event-channel pickers always get a fresh page and a fresh channel.
  if(!options.events&&!options.success){
    for(let i=pages.length-1;i>=0;i--){if(pageIdentity(pages[i])!==target)continue;if(i===pages.length-1)return;if(!pages.slice(i+1).every(replaceable))break;nativeEffect(failure=>wx.navigateBack({delta:pages.length-1-i,fail:failure}),'navigate-back',fail);return;}
  }
  if(pages.length>=9&&replaceable(top)&&!options.events&&!options.success){
    nativeEffect(failure=>wx.redirectTo({url:options.url,fail:failure}),'navigate-redirect',fail);return;
  }
  if(top&&target.startsWith('field/social/index?')&&!options.events&&!options.success){
    const last=transitions.get(top),at=Date.now();
    if(last?.target===target&&at-last.at<600)return;
    const ticket={target,at};transitions.set(top,ticket);
    nativeEffect(failure=>wx.navigateTo({...options,fail:failure}),'navigate-open',e=>{
      if(transitions.get(top)===ticket)transitions.delete(top);
      fail(e);
    });return;
  }
  nativeEffect(failure=>wx.navigateTo({...options,fail:failure}),'navigate-open',fail);
}

/** Scroll positioning is optional UI work; a detached bridge must not reject into global navigation. */
export function scrollPage(options:WechatMiniprogram.PageScrollToOption):void{
  nativeEffect(fail=>wx.pageScrollTo({...options,fail}),'page-scroll',options.fail);
}

export function resetPageScroll(page: NavigationPage): void {
  syncNavigation(page);
  const reset=()=>scrollPage({scrollTop:0,duration:0});
  if(wx.nextTick)wx.nextTick(reset);else reset();
}
