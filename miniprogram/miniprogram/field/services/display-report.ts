import {APP_VERSION} from '../../services/build';
import {windowHeader,windowSafeInsets,WindowGeometry} from '../../services/layout';

type RecordValue=Record<string,unknown>;
const object=(value:unknown):RecordValue=>value&&typeof value==='object'&&!Array.isArray(value)?value as RecordValue:{};
const number=(v:unknown,max=10000)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max?v:null;
const text=(v:unknown)=>typeof v==='string'?Array.from(v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'')).slice(0,80).join(''):'';
function read(fn:()=>unknown){try{return object(fn());}catch{return {};}}

/** Explicit local diagnostics: whitelist display/device fields; no account, files, location or network. */
export function displayReport(theme:string){
  const win=read(()=>wx.getWindowInfo()),device=read(()=>wx.getDeviceInfo()),base=read(()=>wx.getAppBaseInfo());
  const safe=object(win.safeArea),capsule=read(()=>wx.getMenuButtonBoundingClientRect());
  const w:WindowGeometry={windowWidth:number(win.windowWidth)||0,windowHeight:number(win.windowHeight)||0,
    screenWidth:number(win.screenWidth)??undefined,screenHeight:number(win.screenHeight)??undefined,
    screenTop:number(win.screenTop)??undefined,statusBarHeight:number(win.statusBarHeight)??undefined,
    safeArea:number(safe.bottom)!==null?{left:number(safe.left)??undefined,right:number(safe.right)??undefined,top:number(safe.top)??undefined,bottom:number(safe.bottom)!}:undefined};
  const cap=[capsule.left,capsule.top,capsule.bottom].every(v=>number(v)!==null)?{left:number(capsule.left)!,top:number(capsule.top)!,bottom:number(capsule.bottom)!}:null;
  return {schema:'bird-display-v1',appVersion:APP_VERSION,
    device:{brand:text(device.brand),model:text(device.model),system:text(device.system),platform:text(device.platform)},
    client:{version:text(base.version),SDKVersion:text(base.SDKVersion),theme:theme==='dark'?'dark':theme==='light'?'light':'unknown',fontSizeSetting:number(base.fontSizeSetting,100)},
    window:{width:number(win.windowWidth),height:number(win.windowHeight),screenWidth:number(win.screenWidth),screenHeight:number(win.screenHeight),screenTop:number(win.screenTop),pixelRatio:number(win.pixelRatio,20),statusBarHeight:number(win.statusBarHeight)},
    safeArea:{left:number(safe.left),right:number(safe.right),top:number(safe.top),bottom:number(safe.bottom)},
    insets:windowSafeInsets(w),headerHeight:windowHeader(w,cap).headerHeight};
}
export type DisplayReport=ReturnType<typeof displayReport>;

