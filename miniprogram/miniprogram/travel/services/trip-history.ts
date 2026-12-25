import {spaceStorage} from '../../services/local-space';
import {finderPoint,FinderAdvice} from './finder-evidence';
import {api,community} from '../../services/community';
import {businessOrigin} from '../../services/vision-network';
import type {TripPlan,TripPoint} from './trip-plan';
import type {WatchBird} from './nearby-watch';

export type TripConditions={point:TripPoint|null;place:string;date:string;hour:number;startMinute?:number;hours:number;radius:number;species:string;speciesLabel:string;watchBirds?:WatchBird[];locationAccuracy?:number;requestedPlace?:FinderAdvice};
export type TripConversation={id:string;updated:string;conditions:TripConditions;turns:{question:string;plan:TripPlan;saved:string}[]};
function storageKey(owner:string){return 'bird-assistant.trip-history.v1.'+encodeURIComponent(owner);}
export async function tripHistoryOwner(){const me=await api(community+'/me');if(typeof me?.id!=='string'||!me.id)throw new Error('未取得当前账号，咨询记录未读取。');return businessOrigin()+'|'+me.id;}
function validConversation(row:TripConversation){
  const c=row?.conditions;
  if(c?.startMinute!==undefined&&(!Number.isInteger(c.startMinute)||c.startMinute<0||c.startMinute>59))return false;
  if(c?.requestedPlace&&((typeof c.requestedPlace.name!=='string'||c.requestedPlace.name.length>240)||((c.requestedPlace.latitude!==undefined||c.requestedPlace.longitude!==undefined)&&!finderPoint(c.requestedPlace))))return false;
  if(c?.locationAccuracy!==undefined&&(!Number.isFinite(c.locationAccuracy)||c.locationAccuracy<=0))return false;
  if(c?.watchBirds!==undefined&&(!Array.isArray(c.watchBirds)||c.watchBirds.length>5||!c.watchBirds.every(bird=>typeof bird?.id==='string'&&!!bird.id&&typeof bird.name==='string'&&!!bird.name)))return false;
  return typeof row?.id==='string'&&!!row.id&&Number.isFinite(Date.parse(row.updated))&&!!c&&typeof c.place==='string'&&typeof c.date==='string'&&typeof c.species==='string'&&typeof c.speciesLabel==='string'&&Number.isInteger(c.hour)&&c.hour>=0&&c.hour<=23&&[1,2,3,4].includes(c.hours)&&[10,30,50,80].includes(c.radius)&&!!c.point&&Number.isFinite(c.point.latitude)&&Math.abs(c.point.latitude)<=90&&Number.isFinite(c.point.longitude)&&Math.abs(c.point.longitude)<=180&&Array.isArray(row.turns)&&row.turns.length>=1&&row.turns.length<=6&&row.turns.every(turn=>typeof turn?.question==='string'&&Number.isFinite(Date.parse(turn.saved))&&typeof turn.plan?.answer==='string'&&typeof turn.plan.turn==='string'&&typeof turn.plan.start==='string'&&typeof turn.plan.end==='string');
}
export function readTripHistory(owner:string):TripConversation[]{
  const stored=spaceStorage.getStorageSync(storageKey(owner));if(stored===''||stored==null)return [];
  if(stored.version!==1||!Array.isArray(stored.items)||stored.items.length>20||!stored.items.every(validConversation))throw new Error('咨询记录读取失败。');
  return JSON.parse(JSON.stringify(stored.items));
}
export function saveTripHistory(owner:string,row:TripConversation){
  const items=readTripHistory(owner).filter(item=>item.id!==row.id);
  spaceStorage.setStorageSync(storageKey(owner),{version:1,items:[{...row,turns:row.turns.slice(-6)},...items].slice(0,20)});
}

export function removeTripHistory(owner:string,id:string){const items=readTripHistory(owner);spaceStorage.setStorageSync(storageKey(owner),{version:1,items:items.filter(row=>row.id!==id)});}
