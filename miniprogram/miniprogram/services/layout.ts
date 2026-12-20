import { round2 } from './numbers';

export interface WindowGeometry {
  windowWidth:number;windowHeight:number;screenWidth?:number;screenHeight?:number;screenTop?:number;statusBarHeight?:number;
  safeArea?:{left?:number;right?:number;top?:number;bottom:number};
}
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
const clamp=(n:number,max:number)=>Math.max(0,Math.min(max,n));

/** Insets inside this app window, not necessarily the complete physical screen. */
export function windowSafeInsets(w:WindowGeometry){
  const width=finite(w.windowWidth)?Math.max(0,w.windowWidth):0,height=finite(w.windowHeight)?Math.max(0,w.windowHeight):0;
  const screen=finite(w.screenHeight)&&w.screenHeight>0?w.screenHeight:height;
  const area=w.safeArea?{left:w.safeArea.left??0,right:w.safeArea.right??width,top:w.safeArea.top??0,bottom:w.safeArea.bottom}:null;
  if(!area||![area.left,area.right,area.top,area.bottom].every(finite)||area.left<0||area.top<0||area.right<=area.left||area.bottom<=area.top||area.bottom>screen)return {left:0,right:0,bottom:0};
  // Older clients without screenTop retain their physical-screen fallback.
  const edge=finite(w.screenTop)&&w.screenTop>=0?Math.min(screen,w.screenTop+height):screen;
  const fullWidth=!finite(w.screenWidth)||w.screenWidth<=width+1;
  return {left:fullWidth?clamp(area.left,width):0,right:fullWidth?clamp(width-area.right,width):0,bottom:clamp(edge-area.bottom,height)};
}

export function windowHeader(w:WindowGeometry,capsule:{left:number;top:number;bottom:number}|null){
  const offset=finite(w.screenTop)&&w.screenTop>=0?w.screenTop:0,insets=windowSafeInsets(w);
  const safe=w.safeArea,top=safe?.top;
  const fallback=finite(top)&&top>=offset&&top-offset<=96&&top<(safe?.bottom??0)&&
    (!finite(w.screenWidth)||Math.abs(w.screenWidth-w.windowWidth)<=1)?top-offset:undefined;
  const status=finite(w.statusBarHeight)&&w.statusBarHeight>=0?Math.max(0,w.statusBarHeight-offset):fallback;
  const metrics=headerMetrics(w.windowWidth,status,capsule?{...capsule,top:capsule.top-offset,bottom:capsule.bottom-offset}:null);
  return {...metrics,left:18+insets.left,right:Math.max(metrics.right,16+insets.right)};
}

export function headerMetrics(width:number,statusBarHeight:number|undefined,capsule:{left:number;top:number;bottom:number}|null){
  const status=typeof statusBarHeight==='number'&&Number.isFinite(statusBarHeight)&&statusBarHeight>=0?statusBarHeight:24;
  // Rotation can briefly return the old portrait capsule inside a wider window.
  const valid=!!capsule&&[capsule.left,capsule.top,capsule.bottom].every(Number.isFinite)&&capsule.left>=width/2&&capsule.left<width&&capsule.top>=status&&capsule.top-status<=32&&capsule.bottom>capsule.top&&capsule.bottom-capsule.top<=60;
  return {status,headerHeight:valid?Math.max(status+44,capsule!.bottom+Math.max(4,capsule!.top-status)):status+44,
    right:valid?Math.max(0,Math.min(width-48,width-capsule!.left+10)):16};
}
export function layout(focused = false) {
  const info = wx.getWindowInfo();
  let capsule=null;try{capsule=wx.getMenuButtonBoundingClientRect();}catch{/* Some desktop windows have no capsule. */}
  const {headerHeight}=windowHeader(info,capsule);
  const tabHeight = 66 + windowSafeInsets(info).bottom;
  return { headerHeight, tabHeight, width: info.windowWidth, height: Math.max(0,info.windowHeight - headerHeight - (focused ? 0 : tabHeight)) };
}

export const EDITOR_CHROME_HEIGHT = 144; // 44 name row + 60 toolbar + 28 caption + 12 spacing.

export function editorPanes(height: number, documentHeight: number) {
  const minimumControls = Math.min(190, Math.max(64, (height - EDITOR_CHROME_HEIGHT) * .45));
  const stageHeight = round2(Math.max(0, Math.min(documentHeight, height * .48, height - EDITOR_CHROME_HEIGHT - minimumControls)));
  return { stageHeight, controlsHeight: round2(Math.max(0, height - EDITOR_CHROME_HEIGHT - stageHeight)) };
}

/** DevTools keeps the simulated foreground alive when the desktop is idle. */
export function isSimulator(){
  try{return wx.getDeviceInfo?.()?.platform==='devtools';}catch{return false;}
}
