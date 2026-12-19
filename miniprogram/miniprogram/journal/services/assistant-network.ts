import {openWritingSession} from '../../services/writing-network';
import {forgetBusinessSession} from '../../services/vision-network';
import {AssistBrief} from './assistant-plan';

/** No media upload, automatic retries or provider key. Cancellation settles the local waiter. */
export function requestAssist(brief:AssistBrief){
 let active=true,task:WechatMiniprogram.RequestTask|undefined,rejectJob:(error:Error)=>void=()=>{},timer=0;
 const result=new Promise<unknown>((resolve,reject)=>{
  rejectJob=reject;const finish=(error:Error|null,value?:unknown)=>{if(!active)return;active=false;clearTimeout(timer);error?reject(error):resolve(value);};
  timer=setTimeout(()=>{finish(Error('页面助手超时。'));try{task?.abort();}catch{}},45000);
  void(async()=>{
   try{const session=await openWritingSession();if(!active)return;
    if(session.capabilities.editorAssistanceVersion!==1)throw Error('页面调整服务暂不可用，请稍后重试。');
    if(brief.context&&session.capabilities.editorContextVersion!==1)throw Error('暂不支持参考页与补充说明，请取消后重试。');
    if(brief.version===3&&session.capabilities.editorGoalVersion!==1)throw Error('暂不支持写作目标，请改用「自定要求」或本地排版。');
    task=wx.request({url:session.origin+'/api/v1/journal/edit-suggestions',method:'POST',timeout:25000,header:{Authorization:'Bearer '+session.token},data:brief,
     success:r=>{if(!active)return;if(r.statusCode===200){finish(null,r.data);return;}if(r.statusCode===401)forgetBusinessSession(session.origin,session.token);const messages:Record<number,string>={401:'登录已过期，请重新登录后再试。',404:'页面调整服务暂不可用。',413:'本次页面范围过大，请减少所选元素。',422:'页面范围或设置无效，请重新选择。',429:'写作服务繁忙或额度已用完，请稍后再试。',502:'页面建议核验失败。',503:'页面助手暂不可用。',504:'页面建议超时。'};finish(Error(messages[r.statusCode]||'页面建议请求失败。'));},
     fail:()=>finish(Error('页面助手连接失败，请检查网络。'))});
   }catch(error){finish(error instanceof Error?error:Error('页面助手尚未就绪。'));}
  })();
 });
 return {result,cancel(){if(!active)return;active=false;clearTimeout(timer);rejectJob(Error('已停止等待，迟到建议不会采用。'));try{task?.abort();}catch{}}};
}
