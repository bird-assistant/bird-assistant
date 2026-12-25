import {sessionKey,privateSpace,lockLocalSpace,removeSpaceTicket,revokeBackupConsent,spaceStorage,managedSpace} from './local-space';
import {cachedIdentity,invalidateIdentity} from './identity-cache';
import {cachedDisplayMedia,setDisplayMediaOwner} from './display-media-cache';
import type {PostImage} from './post-media';
import {nativeDeadline} from './native-deadline';
import {clearPrivatePreviews,ObservationPhoto,privateJpegFile,requestPhotoBytes} from './observation-photo';
import {navigate} from './navigation';
import {readMapView} from './map-view';
import {PhotoDetails} from './photo-details';
import {businessOrigin,connectBusiness,forgetConnection,sendImage,VisionConnection} from './vision-network';

export const community='/api/v1/community';
export type Method='GET'|'POST'|'PUT'|'DELETE';
export interface Point {latitude:number;longitude:number;system:'GCJ-02'|'WGS84'}
export interface Draft {reference:string;path:string;storedMedia?:string;species:string|null;speciesName:string;analysis:string|null;target:number|null;
  date:string;time:string;note:string;place:string;point:Point|null;device:string;}
type Compose={originDraft?:string;title:string;body:string;photo:string;sourceId?:string;speciesTags?:Array<{id:string;name:string}>;manualCamera?:PhotoDetails;attachments?:PostImage[]};
let compose:Compose|null=null;
export function setCompose(value:Compose){compose=value;}
export function takeCompose(){const result=compose;compose=null;return result;}
type MapFocus={latitude:number;longitude:number;species:string;speciesLabel:string;scope:number;scale:number;focusLabel:string};
let focus:MapFocus|null=null;
export function openMap(point:{latitude:number;longitude:number},species='',speciesLabel='所有鸟种',scope=0,options={scale:11,precisionLabel:'公开区域，非精确拍摄点'}){focus={latitude:point.latitude,longitude:point.longitude,species,speciesLabel,scope,scale:readMapView()?.scale??12,focusLabel:options.precisionLabel};wx.switchTab({url:'/pages/home/index',fail:()=>{focus=null;wx.showToast?.({title:'地图未能打开，请重试',icon:'none'});}});}
export function takeMapFocus(){const result=focus;focus=null;return result;}
let draft:Draft|null=null;
export function setDraft(value:Draft){draft=value;}
export function getDraft(){return draft;}
export function key(){return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
const socialScreens = ['account','friends','member','inbox','chat','groups','group','forward','blocked'];
let forumTab='';
let bylineEpoch=0;
export function bylineRevision(){return bylineEpoch;}
export function invalidateByline(){bylineEpoch++;}
let submitted:{draft:string;revision:number}|undefined;
export function markForumSubmission(draft:string){submitted={draft,revision:sessionRevision()};}
export function takeForumSubmission(){
  const last=submitted;submitted=undefined;
  return last?.revision===sessionRevision()?last.draft:'';
}
export function takeForumTab(){const tab=forumTab;forumTab='';return tab;}
export function hub(screen:string,id=''){
  if(!id&&['mine','bookmarks'].includes(screen)){forumTab=screen;wx.switchTab({url:'/pages/community/index',fail:()=>{forumTab='';wx.showToast?.({title:'讨论页未能打开，请重试。',icon:'none'});}});return;}
  const page=socialScreens.includes(screen)?'social':'hub';
  navigate({url:'/field/'+page+'/index?screen='+encodeURIComponent(screen)+'&id='+encodeURIComponent(id)});
}
let revision=0;
let logoutPending=false;
export function sessionRevision(){return revision;}
export function sessionState(){
  if(logoutPending||!privateSpace())return 'out';
  try{return wx.getStorageSync?.(sessionKey)||(managedSpace()?'out':'');}catch{return 'out';}
}
export async function forumSelf(){
  const active=sessionRevision();
  if(sessionState()!=='active')return null;
  const user=await cachedIdentity(active,()=>api(community+'/account'));
  if(active!==sessionRevision()||!user?.profile||!user.id)return null;
  return {id:user.id,avatar:user.profile.avatar||'letter',frame:user.profile.frame||''};
}
export function setSession(active:boolean){
  revision++;savedCover=undefined;
  clearPrivatePreviews();invalidateIdentity();setDisplayMediaOwner('');
  compose=null;draft=null;focus=null;submitted=undefined;forumTab='';
  // Invalidate the old session even if the device cannot persist the logout.
  logoutPending=true;
  if(!active){
    forgetConnection();
    revokeBackupConsent();
    try{spaceStorage.removeStorageSync('bird-assistant.map-view.v1');}catch{}
    lockLocalSpace();
    try{removeSpaceTicket();}catch{/* The separate session flag also closes the library. */}
  }
  try{
    wx.setStorageSync(sessionKey,active?'active':'out');
    if(managedSpace()&&wx.getStorageSync(sessionKey)!==(active?'active':'out'))throw Error('登录状态写入失败。');
    logoutPending=false;
  }catch(error){if(active)forgetConnection();throw error;}
}
function ensureSession(){if(sessionState()==='out')throw new Error('请到「我的 → 鸟友号与隐私」重新登录。');}

function failure(status:number,body:any){
  const code=body?.error?.code;
  const reasons:Record<string,string>={TRIP_TIME:'请选择未来七天内尚未结束的出发时段。',
    TRIP_NOT_CONFIGURED:'云端出行顾问尚待管理员配置 API 密钥。',TRIP_PROVIDER_AUTH:'管理员需要检查云端模型密钥与权限。',
    TRIP_PROVIDER_BUSY:'云端模型额度或并发已满，请稍后重试。',TRIP_OUTPUT:'建议核验未通过，请重试。',
    TRIP_PROVIDER:'云端模型暂时无法回答，请稍后重试。',TRIP_TIMEOUT:'云端响应超时，可以重新提交。',
    TRIP_EXPIRED:'对话已过期，点击「新咨询」重新提问。',TRIP_IN_PROGRESS:'上次提问仍在处理，请稍后重试。',
    TRIP_QUOTA:'本小时出行咨询额度已用完，请稍后再试。',MAP_LOCATION_RESTRICTED:'地图发布需要有位置、已确认且允许公开位置的鸟种。可单独发布讨论。',
    AVATAR_CHANGED:'群头像已在别处更新，请重新打开裁切后保存。',AVATAR_SQUARE_REQUIRED:'请先把群头像裁切为正方形。',HANDLE_TAKEN:'鸟友号已被使用，请换一个。',INVALID_HANDLE:'鸟友号需为 3–24 位，以英文字母开头，只能用字母和数字，至少含一位数字。',FRIENDS_ONLY:'请先成为好友。',REGISTRATION_REQUIRED:'请先登录羽迹。',
    MOVIE_CONSENT:'请先确认视频制作与上传范围。',MOVIE_UNAVAILABLE:'视频制作服务尚未启用或暂不可用。',MOVIE_QUOTA:'视频导出空间或制作次数已达上限，请先整理最近制作。',MOVIE_BUSY:'制作服务繁忙，请稍后重试。',MOVIE_RESTART:'请调整原稿后重新开始制作。',MOVIE_INPUT_EXPIRED:'视频准备已结束，请取消旧记录后重新开始。',MOVIE_NOT_FOUND:'视频制作记录已过期或当前账号不可访问。',MOVIE_NOT_READY:'视频尚未制作完成。',BOOK_BUSY:'整本校验正忙，请稍后重试。',BOOK_IN_PROGRESS:'当前版本正在校验，请稍后刷新。',BOOK_QUOTA:'在线共享空间或本小时准备次数已达上限，请稍后重试或整理自己的共享。',BOOK_OWNER_ONLY:'只有作者可以授予新的整本访问权限。',BOOK_FORMAT:'整本文件校验失败。',BOOK_CHANGED:'这次共享已结束或内容已变化，请重新准备。',BOOK_INCOMPLETE:'整本文件尚未上传完整，请重试。',BOOK_CHUNK_ORDER:'片段顺序未确认，请重新准备。',BOOK_COLLECTION_FULL:'整本收录已满，请先移出不再需要的引用。',
    UNKNOWN_BIRD_REQUIRED:'请选择未知鸟种的社区讨论帖。',SPECIES_REQUIRED:'请选择名录中的鸟种。',POLL_CLOSED:'楼主已采纳鸟种。请刷新查看结果。',
    INVALID_IMAGE:'请选择 JPEG、PNG 或 WebP 照片。',MESSAGE_UNAVAILABLE:'当前无法向该用户发送消息。'};
  return Object.assign(new Error(reasons[code]||({401:'微信登录已失效。',403:'当前账号没有此权限。',404:'内容已撤回或不可见。',409:'内容已变化，请刷新后重试。',413:'照片超过上传大小限制。',422:'请检查必填项和坐标。',429:'操作频繁，请稍后重试。'} as Record<number,string>)[status]||'服务连接失败，请重试。'),{statusCode:status,code:typeof code==='string'?code:'BUSINESS_REQUEST_FAILED'});
}
export async function api(path:string,method:Method='GET',data?:object,options:{publicRead?:boolean;binaryBook?:boolean}={}):Promise<any>{
  const binary=options.binaryBook===true&&method==='GET'&&/^\/api\/v1\/community\/books\/book_[0-9a-f]{32}\/windows\/\d+$/.test(path);
  const publicRead=options.publicRead===true&&/^\/api\/v1\/community\/publications\/[^/]+$/.test(path);
  const guestMap=method==='GET'&&path==='/api/v1/map/observations'&&sessionState()==='out';
  if(guestMap){
    if((data as {scope?:string}|undefined)?.scope==='mine')ensureSession();
    data={...data,scope:'public'};
  }
  const guest=method==='GET' && (guestMap || publicRead || path.startsWith('/api/v1/species') || (path===community+'/posts' && data && 'species' in data) || (sessionState()==='out' && (path===community+'/posts'||path===community+'/external'||path.startsWith(community+'/publications/'))));
  const started=sessionRevision();
  const checkOwner=()=>{
    if(guest)return;
    if(started!==sessionRevision())throw new Error('账号已切换，请重新打开页面。');
    ensureSession();
  };
  for(const refresh of [false,true]){
    checkOwner();
    const connection=guest?{origin:businessOrigin(),header:{}}:await connectBusiness(refresh);
    checkOwner();
    const timeout=(path==='/api/v1/map/trip-plan'||path==='/api/v1/map/find-birds'||/^\/api\/v1\/community\/books\/book_[0-9a-f]{32}\/complete$/.test(path))?60000:15000;
    const reply=await nativeDeadline<{statusCode:number;data:any}>((resolve,reject)=>wx.request({url:connection.origin+path,
      method,data,header:connection.header,...(binary?{responseType:'arraybuffer' as const}:{}),timeout,success:resolve,fail:()=>reject(new Error('网络连接失败，请重试。'))}),timeout+2000,'网络响应超时，请重试。');
    checkOwner();
    if(guestMap&&reply.statusCode===401)throw Error('请登录羽迹查看地图，或稍后重试。');
    if(guestMap&&reply.statusCode===200){
      const layer=reply.data as {items?:{visibility:string}[];clusters?:{visibility:string}[]};
      for(const rows of [layer?.items,layer?.clusters])if(rows&&(!Array.isArray(rows)||rows.some(r=>r?.visibility!=='public')))throw Error('地图数据范围无法核对。');
    }
    if(reply.statusCode>=200&&reply.statusCode<300){if(method!=='GET'&&path.startsWith(community+'/account'))invalidateIdentity();return reply.data;}
    if(reply.statusCode!==401||refresh)throw failure(reply.statusCode,reply.data);
  }
}
const mediaPath = community + '/media';
const photoLimit = 24 * 1024 * 1024;
type UploadReply = { statusCode: number; data: string };

async function readOriginal(path: string): Promise<ArrayBuffer> {
  const files = wx.getFileSystemManager();
  const unreadable = () => new Error('微信无法读取这张照片。请从相册重新选择原图。');
  const size = await new Promise<number>((resolve, reject) => files.getFileInfo({
    filePath: path, success: info => resolve(info.size), fail: () => reject(unreadable())
  }));
  if (size > photoLimit) throw new Error('照片超过 24 MB，请选择较小照片。');
  if (!size) throw unreadable();
  return new Promise((resolve, reject) => files.readFile({
    filePath: path,
    success: result => {
      if (typeof result.data === 'string' || result.data.byteLength !== size) reject(unreadable());
      else resolve(result.data);
    },
    fail: () => reject(unreadable())
  }));
}

function requestPhoto(connection: VisionConnection, endpoint:string, original: ArrayBuffer, fields:Record<string,string>): Promise<UploadReply> {
  return new Promise((resolve, reject) => sendImage(connection, endpoint, 'file', original, fields, resolve, error => {
    const detail = error.errMsg || '';
    if (/domain list|合法域名/i.test(detail)) reject(new Error('照片请求被拦截，请检查网络设置。'));
    else if (/timeout|timed out/i.test(detail)) reject(new Error('照片上传超时，请切换网络后重试。'));
    else if (/ssl|tls|certificate/i.test(detail)) reject(new Error('照片上传失败。'));
    else reject(new Error('照片上传时网络连接失败，请检查网络后重试。'));
  }));
}

async function uploadCommunityImage(path: string, endpoint:string, fields:Record<string,string>) {
  ensureSession();
  let original: ArrayBuffer | undefined;
  const session=sessionRevision();
  const check=()=>{if(session!==sessionRevision())throw new Error('账号已切换，请重新选择照片。');};
  for (const refresh of [false, true]) {
    check();
    const connection = await connectBusiness(refresh);
    check();
    let reply: UploadReply;
    if (original) reply = await requestPhoto(connection, endpoint, original, fields);
    else {
      try {
        reply = await nativeDeadline<UploadReply>((resolve, reject) => wx.uploadFile({
          url: connection.origin + endpoint, name: 'file', filePath: path, formData:fields,
          header: connection.header, timeout: 60000, success: resolve, fail: reject
        }),70000,'照片上传超时。','community-photo-upload');
      } catch (error) {
        const detail = String((error as {errMsg?: string})?.errMsg || '');
        if (/cancel/i.test(detail)) throw new Error('照片上传已取消。');
        if (/auth deny|permission denied|privacy/i.test(detail)) throw new Error('微信未授权上传，请检查小程序的隐私授权后重试。');
        original = await readOriginal(path);check();
        reply = await requestPhoto(connection, endpoint, original, fields);
      }
    }
    check();
    if (reply.statusCode === 401 && !refresh) continue;
    let data;
    try { data = JSON.parse(reply.data); } catch { data = null; }
    if (reply.statusCode !== 201) throw failure(reply.statusCode, data);
    return data;
  }
  throw new Error('请重新登录');
}
export async function uploadPhoto(path: string): Promise<{id: string; camera: Record<string, string>}> {
  const result=await uploadCommunityImage(path,mediaPath,{});
  if(typeof result?.id!=='string' || !result.id)throw new Error('上传凭证无效，请重试。');
  return result;
}
// Keep only the owner's current temporary selection in memory. Never persist the original
// (which may have EXIF) as a substitute for the server's sanitized JPEG.
let savedCover:{revision:number;owner:string;version:string;path:string}|undefined;
export async function saveAlbumCover(path:string,layout:object,owner=''){
  const active=sessionRevision();
  const serialized=JSON.stringify(layout).replace(/[^\x00-\x7f]/g,letter=>'\\u'+letter.charCodeAt(0).toString(16).padStart(4,'0'));
  const result=await uploadCommunityImage(path,community+'/account/showcase/cover',{layout:serialized});
  invalidateIdentity();
  if(!result?.layout?.coverPhoto)throw new Error('封面保存结果异常，请重试。');
  if(active===sessionRevision()&&owner)savedCover={revision:active,owner,version:result.layout.coverPhoto,path};
  return String(result.layout.coverPhoto);
}
export function recentOwnerCover(member:string,version:string,error:unknown){
  const local=savedCover,status=(error as {statusCode?:number})?.statusCode;
  if(!local||local.owner!==member||local.version!==version||local.revision!==sessionRevision()||
    sessionState()!=='active'||(status&&status<500))return '';
  try{wx.getFileSystemManager().accessSync(local.path);return local.path;}catch{return '';}
}
export async function downloadMemberCover(member:string,version:string){return cachedDisplayMedia('member-cover:'+member+':'+version,()=>fetchMemberCover(member,version));}
export function downloadPortrait(key:string){
  if(!/^portrait:[0-9a-f]{32}$/.test(key))return Promise.reject(new Error('头像标识无效'));
  return cachedDisplayMedia('member-portrait:'+key,()=>fetchMemberCover('',key.slice(9),true));
}
async function fetchMemberCover(member:string,version:string,portrait=false){
  const revision=sessionRevision();
  const check=()=>{ensureSession();if(revision!==sessionRevision())throw new Error('羽迹账号已切换。');};
  const endpoint=portrait?community+'/portraits/'+version:community+'/members/'+encodeURIComponent(member)+'/cover/'+encodeURIComponent(version);
  for(const refresh of [false,true]){
    check();
    const {origin,header}=await connectBusiness(refresh);
    check();
    // Same authenticated byte transport as chat photos and group portraits.
    const reply=await requestPhotoBytes(origin+endpoint,header);
    check();
    if(reply.statusCode===401&&!refresh)continue;
    if(reply.statusCode!==200)throw failure(reply.statusCode,null);
    const bytes=new Uint8Array(reply.data);
    if(bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)
      throw new Error(portrait?'头像照片不完整。':'封面照片不完整。');
    return reply.data;
  }
  throw new Error('请重新登录');
}
export async function privatePhoto(id:string):Promise<ObservationPhoto>{
  return authenticatedPhoto('/api/v2/observations/'+encodeURIComponent(id)+'/photo');
}
export function chatPhoto(message:string){return authenticatedPhoto(community+'/chat-media/'+encodeURIComponent(message));}
export function chatThumbnail(message:string){return authenticatedPhoto(community+'/chat-media/'+encodeURIComponent(message)+'/thumbnail');}
async function authenticatedPhoto(endpoint:string):Promise<ObservationPhoto>{
  const revision=sessionRevision();
  const checkSession=()=>{ensureSession();if(revision!==sessionRevision())throw new Error('羽迹账号已切换。');};
  for(const refresh of [false,true]){
    checkSession();
    const {origin,header}=await connectBusiness(refresh);
    checkSession();
    const url=origin+endpoint;
    const reply=await requestPhotoBytes(url,header);
    checkSession();
    if(reply.statusCode===401&&!refresh)continue;
    if(reply.statusCode!==200)throw failure(reply.statusCode,null);
    return privateJpegFile(reply.data);
  }
  throw failure(401,null);
}
export {imageUrl} from './publication-photo';
