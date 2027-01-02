import {spaceStorage,checkOwner} from '../../services/local-space';
import {sessionRevision,sessionState} from '../../services/community';
import {businessOrigin} from '../../services/vision-network';
import {localRepository,isSampleObservation} from '../../services/repository';
import {protectedDirectory} from '../../services/protected-local-data';
import {readJournals,uid} from '../../services/journal-model';
import {readSavedPlaces} from '../../services/saved-places';
import {readPostDrafts} from '../../services/post-draft';
import {notesArchive} from './notes-backup';
import {SyncHash,syncTextHash} from './media-sha256';
import {planBackup,streamPlan,inspectLocalBackup} from './local-backup';
import {accountRequest,SyncScope,SyncWork,SYNC_CHUNK,SYNC_MAX,syncFileDigest} from './editable-sync';

const root='/api/v1/community/account-backup',key='bird-assistant.account-backup.v1';
type Copy={id:string;created:string;bytes:number;sha256:string};
type Receipt={owner:string;origin:string;head:string;signature:string;counts:number[];created:string;lastCheck:number;warning:string};
type Work=SyncWork&{automatic?:boolean};
export const cadence=15*60*1000;
const archiveId=(v:string)=>/^arc_[a-f0-9]{32}$/.test(v);
function checked(row:Copy){
  if(!row||!archiveId(row.id)||!Number.isSafeInteger(row.bytes)||row.bytes<16||row.bytes>SYNC_MAX||
    !/^[a-f0-9]{64}$/.test(row.sha256)||!Number.isFinite(Date.parse(row.created)))throw Error('云端备份目录不完整。');
  return row;
}
export async function directory(work:Work={}){
  const scope:SyncScope={owner:'',name:'',origin:businessOrigin(),revision:sessionRevision()};
  const account=await accountRequest(scope,'/api/v1/community/account','GET',undefined,work);
  if(!/^bird_[0-9a-f]{32}$/.test(account?.id)||!account.profile)throw Error('请先登录原鸟友号。');
  checkOwner(account.id,scope.origin);
  scope.owner=account.id;scope.name=String(account.profile.nickname||account.birdNumber||'当前鸟友');
  const value=await accountRequest(scope,root,'GET',undefined,work);
  if(value?.version!==1||value.owner!==scope.owner||!Array.isArray(value.items)||value.items.length>2)throw Error('当前服务暂不支持账号备份。');
  return {scope,items:value.items.map(checked) as Copy[]};
}
type Directory=Awaited<ReturnType<typeof directory>>;
function local(){
  const journals=readJournals(),observations=localRepository().list().filter(o=>!isSampleObservation(o)),
    posts=readPostDrafts(),places=readSavedPlaces(),{notes,folders}=notesArchive();
  const counts=[journals,observations,posts,places,notes,folders].map(list=>list.length);
  if(!counts.some(Boolean))throw Error('本机暂无可备份的资料，保留云端副本。');
  return {counts,signature:syncTextHash(JSON.stringify([journals,observations,posts,places,notes,folders])),
    ids:journals.map(j=>j.id),observationIds:observations.map(o=>o.id)};
}
export function preference():Receipt|null{
  const v=spaceStorage.getStorageSync(key) as Receipt;
  return v&&archiveId(v.head)&&v.origin===businessOrigin()&&Array.isArray(v.counts)&&v.counts.length===6&&
    v.counts.every(n=>Number.isSafeInteger(n)&&n>=0)&&typeof v.owner==='string'?v:null;
}
export function disableAuto(){spaceStorage.removeStorageSync(key);}
export function removeTransfer(path:string){
  if(!path.startsWith(protectedDirectory()+'/exports/')&&!path.startsWith(protectedDirectory()+'/account-transfer/'))return;
  try{wx.getFileSystemManager().unlinkSync(path);}catch{/* Only this task's staging file. */}
}
export function assertAccount(scope:SyncScope){
  checkOwner(scope.owner,scope.origin);
  if(sessionRevision()!==scope.revision||sessionState()==='out'||scope.origin!==businessOrigin())throw Error('账号或服务已变化，请重新打开备份。');
}
export async function forget(scope:SyncScope,id:string,work:Work){
  assertAccount(scope);if(!archiveId(id))throw Error('副本编号无效。');
  await accountRequest(scope,root+'/'+id,'DELETE',undefined,work);
  if(preference()?.owner===scope.owner)disableAuto();
}
let transferring=false;
export async function upload(dir:Directory,enable:boolean,work:Work={}){
  if(transferring)throw Error('正在备份，请稍后再试。');
  const {scope,items}=dir,base=items[0]?.id||'',pref=preference();
  assertAccount(scope);
  const current=()=> (!work.current||work.current())&&(!work.automatic||!!pref&&preference()?.head===pref.head);
  const task={...work,current};
  transferring=true;
  try{
    const state=local();
    if(work.automatic){
      if(!pref||pref.owner!==scope.owner||pref.head!==base||state.counts.some((n,i)=>n<pref.counts[i]))
        throw Error('资料数量减少或云端版本已变化，请检查副本再手动备份。');
      if(state.signature===pref.signature)return false;
    }
    // The server retains two complete account snapshots. Never submit parts
    // as separate versions or rotate a complete snapshot out for a subset.
    let plan;
    try{plan=planBackup(state.ids,{...task,includePosts:true,observationIds:state.observationIds});}
    catch(e){if(e instanceof RangeError)throw Error('账号备份包含全部资料，超过单份限制。未上传。请在下方用「扫码传到电脑」自动分批。');throw e;}
    const before=new SyncHash(),sent=new SyncHash();
    await streamPlan(plan,task,async b=>{assertAccount(scope);before.update(b);await new Promise<void>(r=>setTimeout(r,0));});
    const digest={bytes:plan.bytes,sha256:before.hex()};
    if(local().signature!==state.signature)throw Error('资料已变化，下次再备份。');
    const begin=await accountRequest(scope,root,'POST',{base,bytes:digest.bytes,sha256:digest.sha256},task);
    if(!archiveId(begin?.id))throw Error('未取得云端备份编号。');
    const route=root+'/'+begin.id;
    await streamPlan(plan,task,async(part,i)=>{
      assertAccount(scope);sent.update(part);
      work.progress?.('正在上传私人备份 '+(i+1)+' / '+Math.ceil(digest.bytes/SYNC_CHUNK));
      const ok=await accountRequest(scope,route+'/part/'+i,'PUT',{data:wx.arrayBufferToBase64(part.buffer as ArrayBuffer)},task);
      if(ok?.position!==i)throw Error('未确认备份分片。');
    });
    if(sent.hex()!==digest.sha256||local().signature!==state.signature)throw Error('本机内容有变动，未提交新版本。');
    const head=checked(await accountRequest(scope,route+'/complete','POST',{},task));
    if(head.id!==begin.id||head.bytes!==digest.bytes||head.sha256!==digest.sha256)throw Error('云端回执不匹配，请重新检查。');
    if(enable&&current())spaceStorage.setStorageSync(key,{owner:scope.owner,origin:scope.origin,head:head.id,created:head.created,
      signature:state.signature,counts:state.counts,lastCheck:Date.now(),warning:''});
    else if(!work.automatic&&pref)disableAuto();
    return true;
  }finally{transferring=false;}
}
export async function download(scope:SyncScope,copy:Copy,work:Work={}){
  assertAccount(scope);checked(copy);
  const fs=wx.getFileSystemManager(),folder=protectedDirectory()+'/account-transfer',path=folder+'/'+uid()+'.birdbackup';
  try{fs.mkdirSync(folder,true);}catch{}
  try{
    fs.writeFileSync(path,new ArrayBuffer(0));
    for(let at=0,i=0;at<copy.bytes;at+=SYNC_CHUNK,i++){
      const part=await accountRequest(scope,root+'/'+copy.id+'/part/'+i,'GET',undefined,work);
      if(part?.position!==i||typeof part.data!=='string'||part.data.length>349528)throw Error('云端分片目录不完整。');
      const bytes=wx.base64ToArrayBuffer(part.data);
      if(bytes.byteLength!==Math.min(SYNC_CHUNK,copy.bytes-at))throw Error('云端文件长度不符。');
      fs.appendFileSync(path,bytes);
      work.progress?.('正在下载并校验 '+(i+1)+' / '+Math.ceil(copy.bytes/SYNC_CHUNK));
    }
    if((await syncFileDigest(path,scope,work)).sha256!==copy.sha256)throw Error('云端文件校验失败，未导入。');
    return {path,info:inspectLocalBackup(path)};
  }catch(e){removeTransfer(path);throw e;}
}
export async function checkAutomatically(visible:()=>boolean){
  const pref=preference();
  if(!pref||!visible()||transferring||sessionState()!=='active'||Date.now()-pref.lastCheck<cadence)return;
  const current=()=>visible()&&sessionState()==='active'&&preference()?.owner===pref.owner&&preference()?.head===pref.head;
  const result=(warning:string)=>{if(current())spaceStorage.setStorageSync(key,{...pref,lastCheck:Date.now(),warning});};
  try{
    const wifi=await new Promise<boolean>(resolve=>{
      const t=setTimeout(()=>resolve(false),4000);
      wx.getNetworkType({success:r=>{clearTimeout(t);resolve(r.networkType==='wifi');},fail:()=>{clearTimeout(t);resolve(false);}});
    });
    if(!wifi||!current())return;
    const task={current,automatic:true},dir=await directory(task);
    if(dir.scope.owner!==pref.owner||!current())return;
    if(!await upload(dir,true,task))result('');
  }catch{result('自动备份暂停，请检查网络、可用空间和最新副本。');}
}
