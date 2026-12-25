import {nativeDeadline} from './native-deadline';
import {currentOwner,privateSpace,spaceStorage} from './local-space';

const preference='bird-assistant.live-area.v1';
type Position={latitude:number;longitude:number};
const unavailable=()=>new Error('无法获取大致位置，请手动选点。');

/** One callback or Promise result. No precise fallback or continuous tracking. */
export async function fuzzyLocation(type:'gcj02'|'wgs84'='gcj02',budget=9000):Promise<Position>{
  const point=await nativeDeadline<Position>((resolve,reject)=>{
    if(typeof wx.getFuzzyLocation!=='function')return reject(unavailable());
    const task=wx.getFuzzyLocation({type,success:resolve,fail:reject}) as unknown as Promise<Position>|undefined;
    if(typeof task?.then==='function')void task.then(resolve,reject);
  },budget,'模糊定位超时，请手动选点。','coarse-area');
  if(!point||!Number.isFinite(point.latitude)||Math.abs(point.latitude)>90||
    !Number.isFinite(point.longitude)||Math.abs(point.longitude)>180)throw unavailable();
  return {latitude:point.latitude,longitude:point.longitude};
}

export function liveAreaEnabled(){
  try{return !!currentOwner()&&privateSpace()&&spaceStorage.getStorageSync(preference)===true;}
  catch{return false;}
}
export async function setLiveArea(enable:boolean,current:()=>boolean){
  const owner=currentOwner();
  if(!owner||!current())throw unavailable();
  if(enable){
    await nativeDeadline<void>((done,fail)=>{
      const task=wx.authorize({scope:'scope.userFuzzyLocation',success:()=>done(),fail}) as unknown as Promise<void>|undefined;
      if(typeof task?.then==='function')void task.then(done,fail);
    },20000,'授权超时，请重试。','area-permission');
  }
  if(!current()||currentOwner()!==owner)return;
  if(enable)spaceStorage.setStorageSync(preference,true);
  else spaceStorage.removeStorageSync(preference);
  if(liveAreaEnabled()!==enable)throw unavailable();
}

/** The map grant alone cannot opt a user in. Never prompt from a live camera. */
export async function liveArea(active:()=>boolean):Promise<Partial<Position>>{
  const owner=currentOwner();
  const current=()=>active()&&owner===currentOwner()&&liveAreaEnabled();
  if(!current())return {};
  try{
    const allowed=await nativeDeadline<boolean>((done,fail)=>{
      const check=(res:WechatMiniprogram.GetSettingSuccessCallbackResult)=>done(res?.authSetting?.['scope.userFuzzyLocation']===true);
      const task=wx.getSetting({success:check,fail}) as unknown as Promise<WechatMiniprogram.GetSettingSuccessCallbackResult>|undefined;
      if(typeof task?.then==='function')void task.then(check,fail);
    },300,'无法核对定位权限。','area-check');
    if(!allowed||!current())return {};
    const p=await fuzzyLocation('wgs84',900);
    if(current())return {latitude:Math.round(p.latitude*10)/10,longitude:Math.round(p.longitude*10)/10};
  }catch{/* Without a hint the classifier uses its full candidate set. */}
  return {};
}
