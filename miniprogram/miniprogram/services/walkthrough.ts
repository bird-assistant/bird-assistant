export type TourId='home'|'journal'|'community'|'profile';
export type TourStep={selector:string;host?:string;fallback?:string;reveal?:boolean;title:string;body:string};
export const TOUR_VERSION=1,TOUR_KEY='bird-assistant.walkthrough.v1';
export const TOURS:Record<TourId,{name:string;route:string;steps:TourStep[]}>= {
 home:{name:'首页地图',route:'pages/home/index',steps:[
  {host:'#map-tour',selector:'.search-row',title:'先选一个参考地点',body:'搜索地点或鸟名，核对结果后再采用。地图中心和你真正的观察位置分开。'},
  {host:'#map-tour',selector:'.filter-button',fallback:'.filters-toggle',title:'筛选公开历史记录',body:'调整日期、鸟种和可见范围。数字是记录条数，不是鸟的数量或实时出现概率。'}]},
 journal:{name:'手帐与收录',route:'pages/journal/index',steps:[
  {selector:'#tour-journal-new',title:'从一份新手帐开始',body:'主动新建后选择照片与版式。手帐原稿可继续编辑，分享图和影片是独立输出。'},
  {selector:'#tour-journal-tools',title:'查找作品与管理原件',body:'这里集中查找、筛选、备份和素材恢复。未知或被引用的原件会保留。'},
  {selector:'#tour-journal-received',title:'阅读收到的整本',body:'收录资料独立于自己的可编辑原稿，可继续阅读、加书签或按允许范围另存。'}]},
 community:{name:'讨论与消息',route:'pages/community/index',steps:[
  {selector:'#tour-forum-new',title:'准备一份公开草稿',body:'发帖前先核对文字、图片和位置，再预览、确认提交。导览不会替你发布。'},
  {selector:'#tour-forum-drafts',title:'草稿留在这台设备',body:'保存和重新打开草稿，核对原图与参数。文件不足时先保留原件和文字。'},
  {selector:'#tour-forum-messages',title:'回复与通知在这里',body:'进入后查看私信、好友申请或讨论通知；红点不等于对方已经收到消息。'}]},
 profile:{name:'我的与本机数据',route:'pages/profile/index',steps:[
  {selector:'#tour-profile-stats',reveal:true,title:'自己的观察足迹',body:'这些统计来自你的记录。未知日期与示例不能冒充真实观察。'},
  {selector:'#tour-profile-shortcuts',reveal:true,title:'常用工具随手可达',body:'长按可以更换快捷入口。完整工具中还有随手记、资料库和备份恢复。'}]}
};
type Session={id:number;tour:TourId;index:number;seen:number[]};
let active:Session|null=null,sequence=0;const listeners=new Set<()=>void>();
const emit=()=>{for(const fn of listeners)fn();};
export function watchWalkthrough(fn:()=>void){listeners.add(fn);return()=>listeners.delete(fn);}
export function walkthroughProgress(){const raw=wx.getStorageSync(TOUR_KEY);if(raw===''||raw==null)return[] as TourId[];if(raw.version!==TOUR_VERSION||!Array.isArray(raw.completed)||raw.completed.some((id:unknown)=>typeof id!=='string'||!Object.prototype.hasOwnProperty.call(TOURS,id))||new Set(raw.completed).size!==raw.completed.length)throw Error('导览完成记录暂不可读，原记录保留；仍可重新开始导览。');return [...raw.completed] as TourId[];}
export function startWalkthrough(id:TourId){if(!Object.prototype.hasOwnProperty.call(TOURS,id))throw Error('导览不存在。');active={id:++sequence,tour:id,index:0,seen:[]};emit();return active.id;}
export function currentWalkthrough(route:string){if(!active||TOURS[active.tour].route!==route)return null;return {...active,seen:[...active.seen],step:TOURS[active.tour].steps[active.index],total:TOURS[active.tour].steps.length};}
export function seeWalkthrough(id:number,index:number){if(active?.id===id&&active.index===index&&!active.seen.includes(index))active.seen.push(index);}
export function stopWalkthrough(id?:number){if(id!==undefined&&active?.id!==id)return;active=null;emit();}
export function stepWalkthrough(id:number,delta:number){
 if(!active||active.id!==id||![-1,1].includes(delta))return '';
 if(active.index+delta<0)return '';
 if(active.index+delta>=TOURS[active.tour].steps.length){const finished=active.seen.length===TOURS[active.tour].steps.length,tour=active.tour;active=null;emit();if(!finished)return '本次已结束。尚有控件未完整显示，可以从使用指南重新开始。';try{const completed=walkthroughProgress();if(!completed.includes(tour))completed.push(tour);wx.setStorageSync(TOUR_KEY,{version:TOUR_VERSION,completed});return '已完成本次导览，可随时从使用指南重看。';}catch{return '导览已完成，但本机完成记录未保存。可以从使用指南重新开始。';}}
 active.index+=delta;emit();return '';
}
export type TourRect={left:number;top:number;width:number;height:number};
/** Fit a real measured target and a readable card; refuse clipped/overlapped targets. */
export function walkthroughGeometry(rect:TourRect|null,width:number,height:number,top:number,bottom:number){
 const margin=24,cardWidth=Math.min(380,Math.max(0,width-24)),usable=Math.max(0,height-top-bottom-16),cardHeight=Math.min(210,usable),base={ready:false,x:0,y:0,w:0,h:0,cardX:Math.max(12,(width-cardWidth)/2),cardY:top+8,cardWidth,cardHeight,arrowX:0,arrowY:0,arrowRotation:180,reason:'控件暂未完整显示。可重试、返回上一步或结束；不会替你操作页面。'};
 if(!rect||![rect.left,rect.top,rect.width,rect.height,width,height,top,bottom].every(Number.isFinite)||rect.width<=0||rect.height<=0)return base;
 const x=Math.max(2,rect.left-5),y=Math.max(top,rect.top-5),w=Math.min(width-2,rect.left+rect.width+5)-x,h=Math.min(height-bottom,rect.top+rect.height+5)-y;
 if(rect.left<0||rect.left+rect.width>width+1||rect.top<top-1||rect.top+rect.height>height-bottom+1)return base;
 const below=height-bottom-(y+h)-margin,above=y-top-margin;
 let cardX=base.cardX,cardY=below>=cardHeight?y+h+margin:above>=cardHeight?y-margin-cardHeight:-1;
 if(cardY<0&&usable>=150){const right=width-(x+w)-24,left=x-24;if(right>=220){cardX=x+w+12;cardY=top+8;}else if(left>=220){cardX=12;cardY=top+8;}else return {...base,reason:'窗口较短，说明卡会遮住控件。请竖屏、放大窗口或结束后从指南重看。'};}
 if(cardY<0)return base;
 const finalWidth=cardX===base.cardX?cardWidth:Math.min(cardWidth,cardX>12?width-cardX-12:x-24);
 return {...base,ready:true,x,y,w,h,cardX,cardY,cardWidth:finalWidth,arrowX:Math.max(12,Math.min(width-30,x+w/2-9)),arrowY:cardY>y?y+h+1:y-20,arrowRotation:cardY>y?180:0,reason:''};
}
