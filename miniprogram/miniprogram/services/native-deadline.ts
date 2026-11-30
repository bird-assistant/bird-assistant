import {faultSummary} from './diagnostics';
type NativeThenable={then:(resolve:undefined,reject:(error:unknown)=>void)=>unknown};
/** Some bridges return a rejected Promise even when callbacks were supplied. Own both channels. */
function observe(task:unknown,reject:(error:unknown)=>void){
  if(task&&typeof (task as NativeThenable).then==='function')(task as NativeThenable).then(undefined,reject);
}
function nativeError(error:unknown,message:string){return error==null?new Error(message.replace(/超时/g,'未完成')+'（原生接口返回空异常）'):error;}
export function nativeEffect(start:(fail:(error:unknown)=>void)=>unknown,stage:string,onFail?:(error:WechatMiniprogram.GeneralCallbackResult)=>void):void{
  let failed=false;
  const fail=(error:unknown)=>{if(failed)return;failed=true;const normalized=nativeError(error,'操作未完成，请重试'),errMsg=normalized instanceof Error?normalized.message:String((normalized as {errMsg?:string})?.errMsg||'原生操作未完成');if(!/cancel/i.test(errMsg))faultSummary(stage,error);try{onFail?.({errMsg});}catch(handlerError){faultSummary('native-recovery',handlerError);}};
  try{observe(start(fail),fail);}catch(error){fail(error);}
}
/** Native timeout options are not a guarantee that a suspended bridge calls back. */
export function nativeDeadline<T>(start:(resolve:(value:T)=>void,reject:(error:unknown)=>void)=>unknown,milliseconds:number,message:string,stage='native-deadline'):Promise<T>{
  return new Promise((resolve,reject)=>{
    let settled=false,task:unknown;
    const finish=(action:()=>void)=>{if(settled)return;settled=true;clearTimeout(timer);action();};
    const fail=(error:unknown)=>finish(()=>{faultSummary(stage,error);reject(nativeError(error,message));});
    const timer=setTimeout(()=>{fail(new Error(message));try{(task as {abort?:()=>void}|undefined)?.abort?.();}catch{/* The bridge may already be detached. */}},milliseconds);
    try{task=start(value=>finish(()=>resolve(value)),fail);observe(task,fail);}catch(error){fail(error);}
  });
}
