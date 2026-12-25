import {currentOwner,checkOwner,invalidateMismatchedOwner,restartSpace,switchingSpace,privateSpace} from './local-space';
import { RecognitionResponse, RecognitionTransport, recognitionFailure } from './recognition';
import {nativeDeadline} from './native-deadline';

export const VISION_ORIGIN = 'https://api.auroraliu.cn:8080';
export const LOCAL_VISION_SETTING = 'bird-assistant.vision.devtools-local.v1';
const LOOPBACK = 'http://127.0.0.1:18000';
export interface VisionConnection {origin:string; header:Record<string,string>;}
const cached=new Map<string,{connection:VisionConnection;expires:number}>();
const authenticating=new Map<string,Promise<VisionConnection>>();
let authenticationEpoch=0;

function endpoint():string {
  const override = wx.getExtConfigSync?.()?.visionOrigin;
  // Public HTTPS is the normal path on every client. Local SSH is an explicit developer opt-in.
  if (!override && wx.getDeviceInfo?.().platform === 'devtools' && wx.getStorageSync?.(LOCAL_VISION_SETTING) === true) return LOOPBACK;
  const origin = override || VISION_ORIGIN;
  if (typeof origin === 'string' && /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin)) return origin;
  throw new Error('请配置小程序的 HTTPS 视觉服务地址。');
}

class LoginReset extends Error {}
function requestJson(url:string, method:'POST'|'DELETE'|'GET', header:Record<string,string>, data?:object,connection?:VisionConnection):Promise<any> {
  return nativeDeadline((resolve,reject)=>wx.request({url,method,header,data,timeout:15000,
    success:res=>{
      if(res.statusCode>=200 && res.statusCode<300) return resolve(res.data);
      if(res.statusCode===401&&connection)forgetConnection(connection);
      reject(recognitionFailure({statusCode:res.statusCode,data:JSON.stringify(res.data),header:res.header}));
    }, fail:error=>reject(url.endsWith('/vision/auth/wechat')&&/ERR_CONNECTION_RESET|ECONNRESET/i.test(error.errMsg)
      ? new LoginReset('登录连接中断，请重试。')
      :new Error(/domain list|不在.*合法域名/i.test(error.errMsg)
      ? '网络请求被拦截，请检查域名配置。'
      : url.startsWith('http://127.0.0.1:') ? '本机视觉联调未连接，请检查开发隧道是否已启动。'
      : '视觉服务连接失败，请检查网络后重试。'))}),17000,'服务授权响应超时，请重试。','service-request');
}

async function login(origin:string):Promise<{connection:VisionConnection;expires:number}> {
  let reply;
  if(origin===LOOPBACK){
    reply=await requestJson('http://127.0.0.1:18001/login','POST',{'X-Bird-DevTools':'vision'});
  }else{
    const code=await nativeDeadline<string>((resolve,reject)=>wx.login({timeout:10000,
      success:value=>resolve(value.code),fail:()=>reject(new Error('微信登录失败，请重试。'))}),12000,'微信登录响应超时，请重试。','wechat-login');
    reply=await requestJson(origin+'/api/v1/vision/auth/wechat','POST',{}, {code});
  }
  if(typeof reply?.access_token!=='string'||!Number.isFinite(reply.expires_in)||reply.expires_in<=0) throw new Error('视觉服务授权失败。');
  const connection={origin,header:{Authorization:'Bearer '+reply.access_token}};
  // Verify the server principal once per newly issued token before a private upload.
  if(currentOwner()&&origin===businessOrigin()){
    const account=await requestJson(origin+'/api/v1/community/account','GET',connection.header);
    if(invalidateMismatchedOwner(account?.id,origin)){
      forgetConnection();
      restartSpace();
      throw Error('登录账号已变化，本机资料归属需重新核对。');
    }
    checkOwner(account?.id,origin);
  }
  return {connection,expires:Date.now()+(reply.expires_in-30)*1000};
}

function connect(origin:string,refresh=false):Promise<VisionConnection>{
  if(switchingSpace())return Promise.reject(Error('正在切换账号，请重新打开羽迹。'));
  const saved=cached.get(origin);
  if(!refresh&&saved&&Date.now()<saved.expires)return Promise.resolve(saved.connection);
  if(refresh)cached.delete(origin);
  const existing=authenticating.get(origin);if(existing)return existing;
  const epoch=authenticationEpoch;
  const pending=login(origin).catch(error=>{
    if(!(error instanceof LoginReset)||epoch!==authenticationEpoch)throw error;
    // A login code may already have been redeemed. Only retry with a fresh one.
    return login(origin);
  }).then(value=>{
    if(epoch!==authenticationEpoch)throw new Error('登录状态已变化，请重新开始。');
    cached.set(origin,value);
    // Only developer configuration can select another origin; keep the memory cache bounded.
    while(cached.size>4)cached.delete(cached.keys().next().value!);
    return value.connection;
  }).finally(()=>{if(authenticating.get(origin)===pending)authenticating.delete(origin);});
  authenticating.set(origin,pending);return pending;
}
export async function connectVision():Promise<VisionConnection>{
  if(!privateSpace())throw Error('请先登录羽迹。');
  return connect(endpoint());
}
export function forgetConnection(expected?:VisionConnection){
  if(!expected){cached.clear();authenticating.clear();authenticationEpoch++;return;}
  if(cached.get(expected.origin)?.connection===expected)cached.delete(expected.origin);
}
/** A reply owns only the session it actually sent, including during a refresh. */
export function forgetBusinessSession(origin:string,token:string){
  if(cached.get(origin)?.connection.header.Authorization==='Bearer '+token)cached.delete(origin);
}
export async function authenticatedOwner(connection:VisionConnection):Promise<string>{
  const account=await requestJson(connection.origin+'/api/v1/community/account','GET',connection.header);
  return account?.id;
}
export async function connectBusiness(refresh=false,signIn=false):Promise<VisionConnection>{
  if(!privateSpace()&&!signIn)throw Error('请先登录羽迹。');
  return connect(businessOrigin(),refresh);
}

export function businessOrigin():string{
  const origin=wx.getExtConfigSync?.()?.visionOrigin || VISION_ORIGIN;
  if(typeof origin!=='string'||!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin))throw new Error('业务服务地址无效');
  return origin;
}

export function sessionRequest(connection:VisionConnection,path:string,method:'POST'|'DELETE',data?:object){
  return requestJson(connection.origin+path,method,connection.header,data,connection);
}

function ascii(value:string):Uint8Array {return Uint8Array.from(value,letter=>letter.charCodeAt(0));}

export function sendImage(connection:VisionConnection,path:string,field:'frame'|'image'|'file',image:ArrayBuffer,fields:Record<string,string>,success:(response:RecognitionResponse)=>void,fail:(error:WechatMiniprogram.GeneralCallbackResult)=>void){
  const bytes=new Uint8Array(image);
  const boundary='BirdForm'+Math.random().toString(36).slice(2)+Date.now();
  const format=bytes[0]===137?'png':bytes[0]===82?'webp':'jpeg';
  let prefix='';
  for(const key of Object.keys(fields)) prefix+='--'+boundary+'\r\nContent-Disposition: form-data; name="'+key+'"\r\n\r\n'+fields[key]+'\r\n';
  prefix+='--'+boundary+'\r\nContent-Disposition: form-data; name="'+field+'"; filename="bird.'+format+'"\r\nContent-Type: image/'+format+'\r\n\r\n';
  const head=ascii(prefix),tail=ascii('\r\n--'+boundary+'--\r\n');
  const body=new Uint8Array(head.length+bytes.length+tail.length);
  body.set(head);body.set(bytes,head.length);body.set(tail,head.length+bytes.length);
  const header={...connection.header,'Content-Type':'multipart/form-data; boundary='+boundary};
  if(field==='image')Object.assign(header,{'X-Bird-Photo-Review':'1'});
  return wx.request({url:connection.origin+path,method:'POST',header,
    data:body.buffer,timeout:field==='file'?60000:45000,dataType:'text',success:res=>{
      if(res.statusCode===401)forgetConnection(connection);
      success({statusCode:res.statusCode,data:String(res.data),header:res.header});
    },fail});
}

function photoPromise<T>(task:unknown,resolve:(value:T)=>void,reject:(error:unknown)=>void){
  const promise=task as Promise<T>|undefined;
  if(promise&&typeof promise.then==='function')promise.then(resolve,reject);
  return task;
}
export async function photoBytes(path:string):Promise<ArrayBuffer> {
  const info=await nativeDeadline<WechatMiniprogram.GetImageInfoSuccessCallbackResult>((resolve,reject)=>{
    const task=wx.getImageInfo({src:path,success:resolve,fail:reject});
    return photoPromise(task,resolve,reject);
  },8000,'照片读取超时，请重试。','recognition-photo-info');
  if(!Number.isFinite(info.width)||!Number.isFinite(info.height)||info.width<=0||info.height<=0)throw new Error('照片尺寸无效，请重新选择。');
  const scale=Math.min(1,Math.sqrt(3840*2160/(info.width*info.height)));
  for(const quality of [92,75]){
    let abandoned=false;
    const compressed=await nativeDeadline<WechatMiniprogram.CompressImageSuccessCallbackResult>((resolve,reject)=>{
      const completed=(value:WechatMiniprogram.CompressImageSuccessCallbackResult)=>{if(abandoned){if(value.tempFilePath&&value.tempFilePath!==path)try{wx.getFileSystemManager().unlinkSync(value.tempFilePath);}catch{}return;}resolve(value);};
      const task=wx.compressImage({src:path,quality,
      compressedWidth:Math.max(1,Math.floor(info.width*scale)),
      compressedHeight:Math.max(1,Math.floor(info.height*scale)),success:completed,fail:reject});
      return photoPromise(task,completed,reject);
    },12000,'照片处理超时，请重试。','recognition-photo-compress').catch(error=>{abandoned=true;throw error;});
    const files=wx.getFileSystemManager();
    try {
      const image=await nativeDeadline<ArrayBuffer>((resolve,reject)=>files.readFile({
        filePath:compressed.tempFilePath,
        success:res=>typeof res.data==='string'?reject(new Error('图片读取失败，请重新选择。')):resolve(res.data),
        fail:()=>reject(new Error('图片读取失败，请重新选择。'))}),8000,'照片处理超时，请重试。','recognition-photo-bytes');
      if(image.byteLength<=6*1024*1024)return image;
    } finally {
      if(compressed.tempFilePath && compressed.tempFilePath!==path){
        try { files.unlinkSync(compressed.tempFilePath); } catch {}
      }
    }
  }
  throw new Error('图片过大，请裁剪后重试。');
}

export function photoTransport(connection:VisionConnection,image:ArrayBuffer,fields:Record<string,string>):RecognitionTransport {
  return {upload:(request,success,fail)=>sendImage(connection,request.path,'image',image,fields,success,fail)};
}
