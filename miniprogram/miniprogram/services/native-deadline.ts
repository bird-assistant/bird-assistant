import {faultSummary} from './diagnostics';
type NativeThenable={then:(resolve:undefined,reject:(error:unknown)=>void)=>unknown};
/** Some bridges return a rejected Promise even when callbacks were supplied. Own both channels. */
function observe(task:unknown,reject:(error:unknown)=>void){
  if(task&&typeof (task as NativeThenable).then==='function')(task as NativeThenable).then(undefined,reject);
}
function nativeError(error:unknown,message:string){return error==null?new Error(`${message.replace(/超时/g,'失败')}`):error;}
/** User-driven pickers must not time out while the user is choosing. */
export function nativeOperation<T>(start:(resolve:(value:T)=>void,reject:(error:unknown)=>void)=>unknown,message:string,stage='native-operation'):Promise<T>{
  return new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(value:T)=>{if(!settled){settled=true;resolve(value);}};
    const fail=(error:unknown)=>{if(!settled){settled=true;const normalized=nativeError(error,message);if(!/cancel/i.test(String((error as {errMsg?:string})?.errMsg||'')))faultSummary(stage,error);reject(normalized);}};
    try{observe(start(finish,fail),fail);}catch(error){fail(error);}
  });
}
export function nativeEffect(start:(fail:(error:unknown)=>void)=>unknown,stage:string,onFail?:(error:WechatMiniprogram.GeneralCallbackResult)=>void):void{
  let failed=false;
  const fail=(error:unknown)=>{if(failed)return;failed=true;const normalized=nativeError(error,'操作未完成，请重试'),errMsg=normalized instanceof Error?normalized.message:String((normalized as {errMsg?:string})?.errMsg||'原生操作未完成');if(!/cancel/i.test(errMsg))faultSummary(stage,error);try{onFail?.({errMsg});}catch(handlerError){faultSummary('native-recovery',handlerError);}};
  try{observe(start(fail),fail);}catch(error){fail(error);}
}
/** Own returned bridge and async-callback promises at callback-based picker sites. */
export function nativeCallbacks<F extends (options:any)=>unknown>(start:F,options:NonNullable<Parameters<F>[0]>,stage:string){
  const original=options as {success?:(value:unknown)=>unknown;fail?:(error:WechatMiniprogram.GeneralCallbackResult)=>unknown};
  nativeEffect(fail=>start.call(wx,{...options,fail,success:(value:unknown)=>{try{const result=original.success?.(value);observe(result,fail);return result;}catch(error){fail(error);}}}),stage,error=>{observe(original.fail?.(error),failure=>faultSummary('native-recovery',failure));});
}
export type FuzzyLocationResult=WechatMiniprogram.GetFuzzyLocationSuccessCallbackResult&{accuracy?:number};
/** Call wx.getFuzzyLocation via callbacks while tolerating Promise-returning bridges/mocks. */
export function fuzzyLocation(type:'gcj02'|'wgs84'='gcj02'):Promise<FuzzyLocationResult>{
  return new Promise((resolve,reject)=>{
    const result=wx.getFuzzyLocation({type,success:resolve,fail:reject}) as unknown as Promise<FuzzyLocationResult>|undefined;
    if(result&&typeof result.then==='function')void result.then(resolve,reject);
  });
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
