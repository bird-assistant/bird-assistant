/** A page stack and every asynchronous callback in it see at most one owner's files.
 * App installs this scope before starting pages. A change takes effect in a new runtime. */
export const sessionKey='bird-assistant.community.session.v1';
const activeKey='bird-assistant.space.v1',associationKey='bird-assistant.original-owner.v1';
const namespace='yuji1_',legacyFolder='/bird-assistant-originals';
const bindingPath=()=>wx.env.USER_DATA_PATH+legacyFolder+'/owner-v1.json';
type Owner={id:string;origin:string};
type Space=Owner&{legacy:boolean};
let space:Space|null=null,installed=typeof App==='function',locked=false,guestRoot='';
const temporary=new Map<string,unknown>();
const valid=(o:Owner)=>typeof o?.id==='string'&&typeof o.origin==='string'&&/^bird_[0-9a-f]{32}$/.test(o?.id)&&/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(o?.origin);
const same=(a:Owner|null,b:Owner)=>!!a&&a.id===b.id&&a.origin===b.origin;
const bad=()=>Error('本机资料归属暂时无法核对，请保留原件并重新登录。');
const tag=(o:Owner)=>namespace+o.origin.slice(8).replace(':','_')+'_'+o.id;
function persisted(key:string,value:unknown){
  wx.setStorageSync(key,value);
  if(JSON.stringify(wx.getStorageSync(key))!==JSON.stringify(value))throw bad();
}
function association():Owner|null{
  // A surviving file binding also protects originals if WeChat evicts the key mirror.
  const marker=wx.getStorageSync(associationKey);
  if(marker&&!valid(marker))throw bad();
  const fs=wx.getFileSystemManager();
  let raw='';
  try{raw=fs.readFileSync(bindingPath(),'utf8') as string;}
  catch(error){
    const e=error as {errMsg?:string;message?:string};
    if(!/no such file|not exist|ENOENT|不存在/i.test(e.errMsg||e.message||''))throw bad();
    return marker||null;
  }
  const file=JSON.parse(raw);
  if(!valid(file)||(marker&&!same(file,marker)))throw bad();
  return file;
}
export function openLocalSpace(origin:string){
  installed=true;space=null;locked=false;temporary.clear();
  guestRoot=namespace+'guest_'+Date.now().toString(36);
  try{
    const stored=wx.getStorageSync(activeKey);
    if(wx.getStorageSync(sessionKey)==='active'&&valid(stored)&&stored.origin===origin&&typeof stored.legacy==='boolean'){
      if(!stored.legacy||same(association(),stored))space=stored;
    }
  }catch{/* An unreadable record must never open the old unscoped library. */}
  if(space)prepareRoot(space);
}
function prepareRoot(s:Space){
  if(!s.legacy&&wx.env?.USER_DATA_PATH)try{wx.getFileSystemManager().mkdirSync(wx.env.USER_DATA_PATH+'/'+tag(s),true);}catch{/* Device may already have this directory. Writes must still report failure. */}
}
export const managedSpace=()=>installed;
export const switchingSpace=()=>locked;
export const privateSpace=()=>!installed||!!space&&!locked;
export function checkOwner(id:string,origin:string){
  if(installed&&(locked||!space||!same(space,{id,origin})))throw bad();
}
export function currentOwner(){return locked?'':space?.id||'';}
export function legacySelected(){return !locked&&!!space?.legacy;}
export function legacyAvailable(){
  if(!space||locked)return false;
  if(space.legacy)return true;
  const owner=association();
  if(owner)return same(owner,space);
  const keys=wx.getStorageInfoSync().keys;
  if(keys.some(k=>/^bird-assistant\.(journals|journal\.|post-draft|records|field-notes|saved-places|note-folders)/.test(k)))return true;
  const fs=wx.getFileSystemManager();
  for(const folder of [legacyFolder,'/capture-recovery-v1']){
    try{if(fs.readdirSync(wx.env.USER_DATA_PATH+folder).length)return true;}catch{/* An unused folder may not exist. */}
  }
  return false;
}
export function stageSignIn(id:string,origin:string){
  const target={id,origin,legacy:false};
  if(!installed||locked||space||!valid(target))throw bad();
  // Interrupting a write cannot revive a pre-upgrade 'active' flag.
  persisted(sessionKey,'out');
  persisted(activeKey,target);
  prepareRoot(target);
}
export function switchLibrary(){
  if(!space||locked||!legacyAvailable())throw bad();
  const active=wx.getStorageSync(activeKey);
  if(wx.getStorageSync(sessionKey)!=='active'||!same(active,space)||active.legacy!==space.legacy)throw bad();
  if(!space.legacy){
    const owner={id:space.id,origin:space.origin},fs=wx.getFileSystemManager();
    const existing=association();
    if(existing&&!same(existing,owner))throw bad();
    if(!existing){
      try{fs.mkdirSync(wx.env.USER_DATA_PATH+legacyFolder,true);}catch{/* May exist. */}
      const raw=JSON.stringify(owner);
      const pending=bindingPath()+'.pending';
      fs.writeFileSync(pending,raw,'utf8');
      if(fs.readFileSync(pending,'utf8')!==raw)throw bad();
      fs.renameSync(pending,bindingPath());
      if(fs.readFileSync(bindingPath(),'utf8')!==raw)throw bad();
    }
    persisted(associationKey,owner);
  }
  // No merge, copy or deletion. Each library has its own consent and recovery log.
  persisted(activeKey,{...space,legacy:!space.legacy});
  lockLocalSpace();
}
export function revokeBackupConsent(){
  const key='bird-assistant.account-backup.v1';
  if(!installed){try{spaceStorage.removeStorageSync(key);}catch{}return;}
  if(!space||locked)return;
  // The other library may be dormant. Never touch another account's choice.
  for(const suffix of [':',':legacy:']){
    try{wx.removeStorageSync(tag(space)+suffix+key);}catch{}
  }
}
export function invalidateMismatchedOwner(id:string,origin:string){
  // Act only on a well-formed, positive identity change at the same service.
  if(!space||locked||origin!==space.origin||!valid({id,origin})||id===space.id)return false;
  revokeBackupConsent();
  lockLocalSpace();
  try{removeSpaceTicket();}catch{}
  try{persisted(sessionKey,'out');}catch{}
  return true;
}
export function lockLocalSpace(){
  if(!installed)return;
  locked=true;temporary.clear();space=null;
}
export function removeSpaceTicket(){if(installed)wx.removeStorageSync(activeKey);}
export function restartSpace(){
  const path='field/social/index?screen=account';
  const fallback=()=>{
    const warn=()=>wx.showToast?.({title:'请彻底关闭羽迹后重新打开',icon:'none',duration:4000});
    try{wx.reLaunch({url:'/'+path,complete:warn});}catch{warn();}
  };
  try{wx.restartMiniProgram({path,fail:fallback});}catch{fallback();}
}
export function userRoot(){
  const root=wx.env?.USER_DATA_PATH;
  if(!root||!installed||space?.legacy)return root;
  return root+'/'+(space?tag(space):guestRoot);
}
const prefix=()=>!space||space.legacy?'':tag(space)+':';
function scoped(key:string){
  if(installed&&(key.startsWith(namespace)||key===activeKey||key===associationKey||key===sessionKey))throw bad();
  // A legacy account must never inherit consent from the pre-account app.
  if(installed&&space?.legacy&&key==='bird-assistant.account-backup.v1')return tag(space)+':legacy:'+key;
  return prefix()+key;
}
export const spaceStorage={
  getStorageSync(key:string):any{
    if(installed&&!space)return temporary.get(key)??'';
    return wx.getStorageSync(scoped(key));
  },
  setStorageSync(key:string,value:unknown){
    if(locked)throw bad();
    if(installed&&!space){
      if(/^bird-assistant\.(journal\.recovery|post-draft|field-notes|saved-places|note-folders|records|journals|account-backup)/.test(key))throw Error('请先登录羽迹，再保存私人资料。');
      temporary.set(key,value);return;
    }
    wx.setStorageSync(scoped(key),value);
  },
  removeStorageSync(key:string){
    if(installed&&!space){temporary.delete(key);return;}
    if(typeof wx.removeStorageSync==='function')wx.removeStorageSync(scoped(key));
    else wx.setStorageSync(scoped(key),'');
  },
  getStorageInfoSync(){
    const info=wx.getStorageInfoSync(),p=prefix();
    if(!installed)return info;
    const keys=!space?Array.from(temporary.keys()):info.keys.filter(k=>p?k.startsWith(p)&&!k.startsWith(p+'legacy:'):
      !k.startsWith(namespace)&&k!==activeKey&&k!==associationKey&&k!==sessionKey&&k!=='bird-assistant.account-backup.v1'
    ).map(k=>k.slice(p.length));
    return {...info,keys};
  }
};
