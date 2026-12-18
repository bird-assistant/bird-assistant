import {appearanceState} from './appearance';
import {calendarPhotos} from './calendar-photo-catalog';
import {businessOrigin} from './vision-network';
import {nativeDeadline} from './native-deadline';
import {calendarSpotlight} from './calendar-spotlight';
type Photo={id:string;image:string;title:string;caption:string;credit:string;source:string;license:string;months:number[]};
const root='/api/v1/community/calendar-backgrounds';
let art:Promise<boolean>|undefined,origin='',photos:Photo[]=[],updated=0,pending:Promise<void>|undefined;
export function prepareCalendarArt(){
 if(art)return art;
 if(typeof require.async!=='function')return Promise.resolve(false);
 art=nativeDeadline<boolean>((resolve,reject)=>{try{require.async('../calendar-art/ready.js').then(()=>resolve(true),reject);}catch(e){reject(e);}},12000,'日历影像暂未准备完成。').catch(()=>{art=undefined;return false;});return art;
}
function checked(value:unknown):Photo[]{
 if(!value||typeof value!=='object'||(value as {version?:unknown}).version!==1)return [];
 const items=(value as {items?:unknown}).items;if(!Array.isArray(items)||items.length>60)return [];
 return items.filter((item):item is Photo=>!!item&&typeof item==='object'&&['id','image','title','caption','credit','source','license'].every(key=>typeof item[key]==='string'&&item[key].length<=600)&&/^\/api\/v1\/community\/calendar-backgrounds\/cal_[a-f0-9]{32}\/image\?v=[a-f0-9]{16}$/.test(item.image)&&/^https?:\/\//.test(item.source)&&Array.isArray(item.months)&&item.months.length<=12&&item.months.every((n:unknown)=>Number.isInteger(n)&&Number(n)>=1&&Number(n)<=12));
}
/** An old backend, offline request or malformed catalogue leaves bundled art available. */
export function refreshCalendarLibrary(){
 if(appearanceState().calendar!=='auto')return Promise.resolve();const current=businessOrigin();if(current!==origin){origin=current;photos=[];updated=0;pending=undefined;}
 if(pending)return pending;if(updated&&Date.now()-updated<5*60000)return Promise.resolve();
 const get=(path:string)=>nativeDeadline<unknown>((resolve,reject)=>wx.request({url:current+path,method:'GET',timeout:7000,success:r=>r.statusCode===200?resolve(r.data):reject(new Error('calendar catalogue unavailable')),fail:reject}),8000,'日历影像库暂不可用。');
 const job=get('/api/v1/community/capabilities').then(cap=>current===origin&&appearanceState().calendar==='auto'&&(cap as {calendarBackgrounds?:number})?.calendarBackgrounds===1?get(root):null).then(value=>{if(origin===current&&appearanceState().calendar==='auto')photos=checked(value);}).catch(()=>{}).finally(()=>{if(origin===current&&pending===job){updated=appearanceState().calendar==='auto'?Date.now():0;pending=undefined;}});pending=job;return job;
}
export function librarySpotlight(month:string,offset=0){
 const look=appearanceState();if(look.calendar==='pinned'){const p=calendarPhotos.find(p=>p.id===look.photo);if(p)return {...p,title:calendarSpotlight(month).title,pinned:true};}if(look.calendar!=='auto')return calendarSpotlight(month,false,offset);const eligible=photos.filter(item=>!item.months.length||item.months.includes(Number(month.slice(5,7))));
 if(!eligible.length)return calendarSpotlight(month,false,offset);
 const seed=Number(month.slice(0,4))*12+Number(month.slice(5,7))-1,index=(seed+offset)%eligible.length,item=eligible[index];
 return {...item,image:businessOrigin()+item.image,title:calendarSpotlight(month).title};
}
