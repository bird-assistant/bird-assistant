import {spaceStorage} from './local-space';
import {calendarDate} from './calendar';
import {beijingDate} from './observation-context';
import {checkedSummary,CheckInSummary} from './profile-activity';
const prefix='bird-assistant.local-checkins.v1.';
function dates(owner:string){if(!owner)throw new Error('请先登录后签到');const saved=spaceStorage.getStorageSync(prefix+owner);if(saved===''||saved==null)return [] as string[];if(!Array.isArray(saved)||!saved.every(day=>typeof day==='string'&&calendarDate(day)))throw new Error('签到记录读取失败。');return [...new Set(saved as string[])].sort();}
export function localCheckInSummary(owner:string,today=beijingDate()):CheckInSummary{
 if(!calendarDate(today))throw new Error('签到日期无效');const days=dates(owner).filter(day=>day<=today),known=new Set(days);let best=0,run=0,previous='';
 for(const day of days){const before=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);run=before===previous?run+1:1;best=Math.max(best,run);previous=day;}
 let cursor=known.has(today)?today:new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10),streak=0;
 while(known.has(cursor)){streak++;cursor=new Date(Date.parse(cursor+'T00:00:00Z')-86400000).toISOString().slice(0,10);}
 return checkedSummary({version:1,today,checkedIn:known.has(today),streak,best,total:days.length,days:days.slice(-31)});
}
export function localCheckIn(owner:string,today=beijingDate()){if(!calendarDate(today))throw new Error('签到日期无效');const days=dates(owner);if(!days.includes(today))spaceStorage.setStorageSync(prefix+owner,[...days,today].sort());return localCheckInSummary(owner,today);}
