import {profileFrames} from './profile-portraits';
import {downloadMemberCover,imageUrl,recentOwnerCover} from './community';

export const profileThemes = [{id:'forest',name:'苔绿'},{id:'lake',name:'湖蓝'},{id:'sunset',name:'暮霞'}];
export const profileTags = ['湿地观鸟','林间漫步','城市观鸟','鸟类摄影','手帐记录','观鸟新手'];
export const profileStatuses = ['', '正在观鸟', '整理手帐', '等待鉴定'];
export {profileFrames} from './profile-portraits';
export interface Layout {
  frame?:string;
  theme:string; landscape:string; focus:number; cover:string|null; coverPhoto?:string|null; works:string[]; tags:string[]; status:string;
}
export interface Work {id:string; title:string; image?:string; date?:string; speciesName?:string; speciesId?:string}
export interface CoverPreset {id:string; name:string; image:string; thumb:string}
export interface Presentation {layout:Layout; coverImage:string; items:Work[]; coverNotice?:string}
export function profileImageUrl(path?:string):string {
  const url=imageUrl(path);
  return url && path?.startsWith('/api/v1/community/publications/profile-covers/') ? url+'?framing=2' : url;
}
export function freshLayout():Layout {
  return {theme:'forest',landscape:'woodland',focus:25,cover:null,works:[],tags:[],status:''};
}
export function present(raw?:Partial<Presentation>):Presentation {
  const layout={...freshLayout(),...raw?.layout};
  if(layout.frame!==''&&!profileFrames.some(b=>b.id===layout.frame))delete layout.frame;
  return {layout,coverImage:profileImageUrl(raw?.coverImage),
    items:(raw?.items || []).map(item=>({...item,image:imageUrl(item.image)}))};
}
export async function loadPresentation(member:string,raw?:Partial<Presentation>):Promise<Presentation>{
  const display=present(raw);
  if(display.layout.coverPhoto){
    try{display.coverImage=await downloadMemberCover(member,display.layout.coverPhoto);}
    catch(error){
      const local=recentOwnerCover(member,display.layout.coverPhoto,error);
      display.coverImage=local;
      display.coverNotice=local?'暂时显示本机封面':'封面照片暂时无法加载';
    }
  }
  return display;
}
export function previewLayout(layout:Layout, catalogue:Work[],albumPhoto='',presets:CoverPreset[]=[]):Presentation {
  const lookup = new Map(catalogue.map(item=>[item.id,item]));
  const preset=presets.find(item=>item.id===layout.landscape);
  return {layout,items:layout.works.map(id=>lookup.get(id)).filter((item):item is Work=>!!item),
    coverImage:albumPhoto || lookup.get(layout.cover || '')?.image || preset?.image || ''};
}
