import {openWritingSession} from '../../services/writing-network';
import {forgetBusinessSession} from '../../services/vision-network';
import {AssistBrief} from './assistant-plan';

/** No media upload, automatic retries or provider key. Cancellation settles the local waiter. */
export function requestAssist(brief:AssistBrief){
 let active=true,task:WechatMiniprogram.RequestTask|undefined,rejectJob:(error:Error)=>void=()=>{},timer=0;
 const result=new Promise<unknown>((resolve,reject)=>{
  rejectJob=reject;const finish=(error:Error|null,value?:unknown)=>{if(!active)return;active=false;clearTimeout(timer);error?reject(error):resolve(value);};
  timer=setTimeout(()=>{finish(Error('页面助手等待超时，原稿仍保留。'));try{task?.abort();}catch{}},45000);
  void(async()=>{
   try{const session=await openWritingSession();if(!active)return;
    if(session.capabilities.editorAssistanceVersion!==1)throw Error('当前写作服务尚未支持页面调整，请维护者更新服务；原有写作与原稿仍保留。');
    if(brief.context&&session.capabilities.editorContextVersion!==1)throw Error('当前服务尚未支持参考页与补充说明，未发送本次内容。可取消参考范围后使用原有页面调整。');
    if(brief.version===3&&session.capabilities.editorGoalVersion!==1)throw Error('当前服务尚未支持写作目标，未发送本次内容。可选「自定要求」使用原有调整，或使用无需联网的本机排版。');
    task=wx.request({url:session.origin+'/api/v1/journal/edit-suggestions',method:'POST',timeout:25000,header:{Authorization:'Bearer '+session.token},data:brief,
     success:r=>{if(!active)return;if(r.statusCode===200){finish(null,r.data);return;}if(r.statusCode===401)forgetBusinessSession(session.origin,session.token);const messages:Record<number,string>={401:'登录已过期，请重新登录后再试。',404:'页面调整接口尚未部署，原稿仍保留。',413:'本次页面范围过大，请减少所选元素。',422:'页面范围或设置无效，请重新选择。',429:'写作服务繁忙或额度已用完，请稍后再试。',502:'页面建议未通过服务检查，原稿仍保留。',503:'页面助手暂未配置或不可用，原稿仍保留。',504:'页面建议等待超时，原稿仍保留。'};finish(Error(messages[r.statusCode]||'页面建议请求未完成，原稿仍保留。'));},
     fail:()=>finish(Error('页面助手连接未完成，请检查网络；原稿仍保留。'))});
   }catch(error){finish(error instanceof Error?error:Error('页面助手尚未就绪，原稿仍保留。'));}
  })();
 });
 return {result,cancel(){if(!active)return;active=false;clearTimeout(timer);rejectJob(Error('已停止等待，迟到建议不会采用。'));try{task?.abort();}catch{}}};
}
