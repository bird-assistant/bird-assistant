import {nativeDeadline} from './native-deadline';

let loading:Promise<void>|undefined;
/** Shelf and social Canvas calls may precede the first visit to the journal subpackage. */
export function prepareOrnaments(){
  if(loading)return loading;
  if(typeof require.async!=='function')return Promise.resolve();
  loading=nativeDeadline<void>((resolve,reject)=>{
    require.async('../journal/ready.js').then(()=>resolve(),reject);
  },12000,'手帐装饰暂未载入，请重试。原稿仍保留。','journal-art').catch(error=>{
    loading=undefined;
    throw error;
  });
  return loading;
}
