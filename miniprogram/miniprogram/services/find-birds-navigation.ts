import {nativeEffect} from './native-deadline';
export type FindBirdIntent={originLabel?:string;point?:{latitude:number;longitude:number};bird?:{id:string;name:string}};
let pending:FindBirdIntent|null=null;
export function takeFindBirdIntent(){const value=pending;pending=null;return value;}
export function openFindBirds(value:FindBirdIntent={}){pending=value;nativeEffect(fail=>wx.switchTab({url:'/pages/home/index',fail}),'open-bird-finder');}
