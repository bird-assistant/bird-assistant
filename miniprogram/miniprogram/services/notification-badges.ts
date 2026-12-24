import {spaceStorage} from './local-space';
import {readIdentity} from './birder-identity';
import {api,community,sessionRevision,sessionState} from './community';
import {localCheckInSummary} from './local-checkins';
import {beijingDate} from './observation-context';
import {checkedSummary,CheckInSummary} from './profile-activity';
import {localActivity,localGroups,localInbox} from './social-local';

export type Attention={posts:boolean;messages:boolean;requests:boolean;activity:boolean;checkIn:boolean;badges:boolean;any:boolean};
const empty=():Attention=>({posts:false,messages:false,requests:false,activity:false,checkIn:false,badges:false,any:false});
let owner='',revision=-1,epoch=0,at=0,day='',state=empty();
let directUnread=false,groupUnread=false,friendRequests=false,groupInvites=false;
let postIds:string[]=[],pendingActivity:string[]=[],earnedBadgeIds:string[]=[];
let pending:Promise<void>|null=null;
const listeners=new Set<(value:Attention)=>void>();
const seenKey=(id:string)=>'bird-assistant.activity-seen.v1.'+id;
const postsKey=(id:string)=>'bird-assistant.posts-seen.v1.'+id;
function emit(){state.any=state.messages||state.requests||state.activity||state.checkIn||state.badges;for(const listener of listeners)listener({...state});}
function reset(){epoch++;owner='';revision=sessionRevision();pending=null;at=0;day='';postIds=[];pendingActivity=[];earnedBadgeIds=[];directUnread=groupUnread=friendRequests=groupInvites=false;state=empty();emit();}
export function attentionSnapshot(){if(revision!==sessionRevision()||sessionState()!=='active')return empty();return {...state};}
export function watchAttention(listener:(value:Attention)=>void){listeners.add(listener);listener(attentionSnapshot());return ()=>listeners.delete(listener);}
export function invalidateAttention(){at=0;}
function seen(id:string,key=seenKey):string[]{try{const value=spaceStorage.getStorageSync(key(id));return Array.isArray(value)?value.filter(v=>typeof v==='string').slice(-200):[];}catch{return [];}}
function activityKeys(items:any[],identifications:any[]=[]){return [...items.map(item=>typeof item.id==='string'?'reply:'+item.id:''),...identifications.map(item=>typeof item.id==='string'?'poll:'+item.id+':'+String(item.result||item.updated||''):'')].filter(Boolean);}
export function acknowledgeActivity(id:string,items:any[],identifications:any[]=[]){
  if(id!==owner||revision!==sessionRevision()||sessionState()!=='active')return;
  const keys=[...new Set([...seen(id),...activityKeys(items,identifications)])].slice(-200);
  try{spaceStorage.setStorageSync(seenKey(id),keys);}catch{/* Notification receipts never block reading content. */}
  const known=new Set(keys);state.activity=pendingActivity.some(key=>!known.has(key));emit();
}
/** Only the successfully displayed latest feed acknowledges posts, never messages. */
export async function acknowledgePosts(items:any[]){
  const session=sessionRevision();if(sessionState()!=='active')return;
  const account=await readIdentity();if(session!==sessionRevision()||sessionState()!=='active'||!account?.id)return;
  const id=account.id,keys=[...new Set([...seen(id,postsKey),...items.map(item=>item?.id).filter((value:unknown):value is string=>typeof value==='string'&&!!value)])].slice(-200);
  try{spaceStorage.setStorageSync(postsKey(id),keys);}catch{return;}
  if(owner===id&&revision===session){const known=new Set(keys);state.posts=postIds.some(key=>!known.has(key));emit();}
}
export function updateCheckInAttention(id:string,value:CheckInSummary){
  if(id!==owner||revision!==sessionRevision()||sessionState()!=='active')return;
  const summary=checkedSummary(value);if(summary.today!==beijingDate())return;
  day=summary.today;state.checkIn=!summary.checkedIn&&!calendarSeen(id,day);emit();
}

function calendarSeen(id:string,today:string){try{return spaceStorage.getStorageSync('bird-assistant.checkin-seen.v1.'+id)===today;}catch{return false;}}
export function acknowledgeCalendar(){
 if(!owner||revision!==sessionRevision()||sessionState()!=='active')return;
 try{spaceStorage.setStorageSync('bird-assistant.checkin-seen.v1.'+owner,beijingDate());}catch{return;}
 state.checkIn=false;emit();
}
const badgeKey=(id:string)=>'bird-assistant.badges-seen.v1.'+id;
export function updateBadgeAttention(id:string,labels:string[]){
 if(id!==owner||revision!==sessionRevision()||sessionState()!=='active')return;
 earnedBadgeIds=Array.from(new Set(labels.filter(v=>typeof v==='string'&&!!v)));const known=new Set(seen(id,badgeKey));state.badges=earnedBadgeIds.some(label=>!known.has(label));emit();
}
export function acknowledgeCurrentBadges(labels:string[]){acknowledgeBadges(owner,labels);}
export function acknowledgeBadges(id:string,labels:string[]){
 if(id!==owner||revision!==sessionRevision()||sessionState()!=='active')return;
 try{spaceStorage.setStorageSync(badgeKey(id),Array.from(new Set([...seen(id,badgeKey),...labels.filter(v=>typeof v==='string')])).slice(-200));}catch{return;}
 const known=new Set(seen(id,badgeKey));state.badges=earnedBadgeIds.some(label=>!known.has(label));emit();
}
/** Every parent dot points to the concrete destination that still has unread work. */
export function notificationTargets(){if(revision!==sessionRevision()||sessionState()!=='active')return {calendar:false,chat:false,activity:false,publications:false,friends:false,groups:false,badges:false};return {calendar:state.checkIn,chat:state.messages||state.activity,activity:state.activity,publications:state.activity,friends:friendRequests,groups:groupUnread||groupInvites,badges:state.badges};}

/** One coalesced read per minute for all tab bars, paused by their page lifetimes. */
export function refreshAttention():Promise<void>{
  if(revision!==sessionRevision())reset();
  if(sessionState()!=='active'){if(owner||state.any)reset();return Promise.resolve();}
  if(pending)return pending;
  if(at&&Date.now()-at<60000&&day===beijingDate())return Promise.resolve();
  const token=epoch,session=revision,current=()=>token===epoch&&session===sessionRevision()&&sessionState()==='active';
  const work=(async()=>{
    try{
      const account=await readIdentity();if(!current())return;
      if(!account?.profile||typeof account.id!=='string'){state=empty();emit();return;}
      if(owner!==account.id){owner=account.id;state=empty();postIds=[];earnedBadgeIds=[];day='';directUnread=groupUnread=friendRequests=groupInvites=false;emit();}
      const id=owner;
      const replies=await Promise.all(['/inbox','/groups','/friends','/activity','/posts','/me'].map(path=>api(community+path,'GET',path==='/posts'?{limit:30}:undefined).catch(()=>null)));
      if(!current()||owner!==id)return;
      const inbox=replies[0],groups=replies[1],friends=replies[2],activity=replies[3];
      const badgeRecord=replies[5];if(badgeRecord&&Array.isArray(badgeRecord.badges))updateBadgeAttention(id,badgeRecord.badges);
      const posts=replies[4];if(posts){postIds=(posts.items||[]).map((item:any)=>item?.id).filter((id:unknown):id is string=>typeof id==='string'&&!!id);const known=new Set(seen(id,postsKey));state.posts=postIds.some(key=>!known.has(key));}
      const direct=inbox?localInbox(id,inbox.items||[]):null,rooms=groups?localGroups(id,groups.items||[]):null;
      if(direct)directUnread=direct.some(item=>item.unread>0&&!item.quiet&&!item.muted);
      if(rooms){groupUnread=rooms.some(item=>item.state==='joined'&&item.unread>0&&!item.quiet&&!item.muted);groupInvites=rooms.some(item=>item.state==='invited');}
      if(friends)friendRequests=(friends.items||[]).some((item:any)=>item.relationship==='incoming');
      state.messages=directUnread||groupUnread;state.requests=friendRequests||groupInvites;
      if(activity){const known=new Set(seen(id));pendingActivity=activityKeys(localActivity(id,activity.items||[]),activity.identifications||[]);state.activity=pendingActivity.some(key=>!known.has(key));}
      if(day!==beijingDate()){
        try{const summary=checkedSummary(await api(community+'/checkins'));if(current()&&owner===id)updateCheckInAttention(id,summary);}
        catch{if(current()&&owner===id){const summary=localCheckInSummary(id);day=summary.today;state.checkIn=!summary.checkedIn&&!calendarSeen(id,day);}}
      }
      if(current()&&owner===id){at=Date.now();emit();}
    }catch{if(current())at=Date.now();/* Keep known counts during a temporary network outage. */}
  })();
  pending=work;void work.finally(()=>{if(pending===work)pending=null;});return work;
}
