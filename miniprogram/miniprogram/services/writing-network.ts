import {nativeDeadline} from './native-deadline';
import {faultSummary} from './diagnostics';
import { JournalAiInput,JournalAiError } from './journal-ai';
import { journalGatewayTransport, prepareJournalPhotos } from './journal-gateway';
import { businessOrigin, connectBusiness, forgetBusinessSession } from './vision-network';

export const LOCAL_WRITING_SETTING='bird-assistant.writing.devtools-local.v1';
const LOCAL_WRITING='http://127.0.0.1:18200';
export function usesLocalWriting(){return wx.getDeviceInfo?.().platform==='devtools'&&wx.getStorageSync?.(LOCAL_WRITING_SETTING)===true;}
export function writingConnectionName(){return usesLocalWriting()?'本机联调写作':'在线写作服务';}
export interface WritingCapabilities {version:1;configured:true;textModel:string;imageModel:string;editorAssistanceVersion?:number;editorContextVersion?:number;editorGoalVersion?:number;notesAssistanceVersion?:number;}

function localSession():Promise<string>{
  return nativeDeadline<string>((resolve,reject)=>wx.request({url:LOCAL_WRITING+'/dev/writing/session',method:'POST',
    header:{'X-Bird-DevTools':'writing'},timeout:5000,
    success:reply=>{const data=reply.data as {access_token?:string;expires_in?:number};
      if(reply.statusCode===200&&typeof data?.access_token==='string'&&Number.isFinite(data.expires_in)&&Number(data.expires_in)>0)resolve(data.access_token);
      else reject(new Error('本机写作联调尚未就绪，请检查写作终端，原稿仍保留。'));},
    fail:()=>reject(new Error('本机写作联调未连接，请先启动 writing_dev.py，原稿仍保留。'))}),7000,'本机写作授权超时，原稿仍保留。','writing-local-session');
}

/** No model call and no media preparation before checking the hosted feature. */
export function writingReadiness(origin:string,token:string):Promise<WritingCapabilities>{
  return nativeDeadline<WritingCapabilities>((resolve,reject)=>wx.request({url:origin+'/api/v1/journal/capabilities',method:'GET',timeout:8000,header:{Authorization:'Bearer '+token},
    success:reply=>{
      const capabilities=reply.data as {version?:number;configured?:boolean;textModel?:string;imageModel?:string;editorAssistanceVersion?:number;editorContextVersion?:number;editorGoalVersion?:number;notesAssistanceVersion?:number};
      if(reply.statusCode===200&&capabilities?.version===1&&capabilities.configured===true){const model=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_.-]{1,80}$/.test(v)?v:'已配置模型';resolve({version:1,configured:true,textModel:model(capabilities.textModel),imageModel:model(capabilities.imageModel),editorAssistanceVersion:capabilities.editorAssistanceVersion===1?1:0,editorContextVersion:capabilities.editorContextVersion===1?1:0,editorGoalVersion:capabilities.editorGoalVersion===1?1:0,notesAssistanceVersion:capabilities.notesAssistanceVersion===1?1:0});return;}
      faultSummary('writing-http','HTTP '+reply.statusCode);if(reply.statusCode===401){forgetBusinessSession(origin,token);reject(new JournalAiError('AUTH_REQUIRED','登录已过期，请重试。'));return;}
      reject(new JournalAiError(reply.statusCode===404?'NOT_DEPLOYED':'NOT_CONFIGURED',reply.statusCode===404?'手机写作服务尚未上线，请维护者更新业务服务与写作路由。你的文字和照片仍保留，出行服务可独立使用。':'手机写作服务暂未就绪，请稍后重试；原稿仍保留。'));
    },fail:()=>reject(new JournalAiError('NETWORK','写作服务连接失败，请检查网络或小程序域名配置；原稿仍保留。'))}),10000,'写作服务检查超时，请重试；原稿仍保留。','writing-readiness');
}

/** Inspect the selected route without preparing photos or requesting a generation. */
export async function inspectWritingConnection(){
  if(usesLocalWriting())return {name:writingConnectionName(),...await writingReadiness(LOCAL_WRITING,await localSession())};
  const connection=await connectBusiness();
  return {name:writingConnectionName(),...await writingReadiness(connection.origin,connection.header.Authorization?.replace(/^Bearer /,'')||'')};
}

/** Reuse the business service's user session; no provider secret or second login system. */
export function teamWritingTransport(page:WechatMiniprogram.Page.TrivialInstance) {
  if(usesLocalWriting()){
    return journalGatewayTransport({endpoint:LOCAL_WRITING+'/api/v1/journal/suggestions',localDev:true,
      session:localSession,prepare:(input:JournalAiInput)=>prepareJournalPhotos(page,input)});
  }
  const origin=businessOrigin();
  return journalGatewayTransport({invalidate:token=>forgetBusinessSession(origin,token),endpoint:origin+'/api/v1/journal/suggestions',
    session:async()=>{
      const connection=await connectBusiness();
      if(connection.origin!==origin||businessOrigin()!==origin)throw new Error('写作服务地址已变化，请重新开始；原稿仍保留。');
      const token=connection.header.Authorization?.replace(/^Bearer /,'')||'';await writingReadiness(connection.origin,token);return token;
    },prepare:(input:JournalAiInput)=>prepareJournalPhotos(page,input)});
}

/** The selected writing route and its existing identity; never a provider credential. */
export async function openWritingSession(){
 if(usesLocalWriting()){const token=await localSession();return {origin:LOCAL_WRITING,token,capabilities:await writingReadiness(LOCAL_WRITING,token)};}
 const connection=await connectBusiness(),token=connection.header.Authorization?.replace(/^Bearer /,'')||'';
 if(connection.origin!==businessOrigin())throw Error('写作与登录地址不一致。');
 return {origin:connection.origin,token,capabilities:await writingReadiness(connection.origin,token)};
}
