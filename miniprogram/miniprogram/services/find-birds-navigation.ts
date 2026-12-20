import {nativeEffect,nativeDeadline} from './native-deadline';
export type FindBirdIntent={originLabel?:string;point?:{latitude:number;longitude:number};bird?:{id:string;name:string}};
let pending:FindBirdIntent|null=null;
export function pendingFindBirds(){return !!pending;}
export function takeFindBirdIntent(){const value=pending;pending=null;return value;}
export function openFindBirds(value:FindBirdIntent={}){pending=value;nativeEffect(fail=>wx.switchTab({url:'/pages/home/index',fail}),'open-bird-finder');}

/** The legacy entry needs a bounded result so a refused bridge cannot strand it. */
export async function openFindBirdsChecked(value:FindBirdIntent={}){
 const intent={...value};pending=intent;
 try{await nativeDeadline<void>((resolve,reject)=>wx.switchTab({url:'/pages/home/index',success:()=>resolve(),fail:reject}),10000,'地图跳转尚未确认，请重试','open-bird-finder-entry');}
 catch(error){if(pending===intent)pending=null;throw error;}
}
