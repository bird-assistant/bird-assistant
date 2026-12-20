import {businessOrigin} from '../../services/vision-network';
import {api,sessionRevision} from '../../services/community';
export type AdministrativeLabel={label:string;district:string;precision:'province'|'city'|'district';source:string;retrievedAt:string};
type LabelState='available'|'unavailable'|'unconfigured'|'unsupported';
type Lookup={state:LabelState;value:AdministrativeLabel|null;cached:boolean};
const pending=new Map<string,Promise<Lookup>>(),cache=new Map<string,{until:number;result:Lookup}>();
// A missing endpoint is scoped to the current server and login. A missing label is local to a point.
let route={scope:'',until:0,latest:0},sequence=0;
function readable(s:any,max:number){return typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\x00-\x1f]/.test(s);}
export function checkedPlaceLabel(value:any):AdministrativeLabel|null{
 if(value?.available===false&&value.version===1)return null;
 if(value?.version!==1||value.available!==true||value.scope!=='selected-centre'||!readable(value.label,320)||
    !['province','city','district'].includes(value.precision)||typeof value.district!=='string'||
    (value.precision==='district'||value.district!=='')&&!readable(value.district,100)||
    !readable(value.source?.provider,100)||typeof value.source?.retrievedAt!=='string'||!Number.isFinite(Date.parse(value.source.retrievedAt)))
   throw Object.assign(Error('区县结果暂不可读，所选地点仍保留。'),{code:'PLACE_INVALID'});
 return {label:value.label.trim(),district:value.district.trim(),precision:value.precision,source:value.source.provider.trim(),retrievedAt:value.source.retrievedAt};
}
type Centre={latitude:number;longitude:number;system?:string};
export async function queryPlaceLabel(point:Centre,force=false):Promise<Lookup>{
 const system=point.system||'GCJ-02';
 if(!Number.isFinite(point.latitude)||Math.abs(point.latitude)>90||!Number.isFinite(point.longitude)||Math.abs(point.longitude)>180||!['GCJ-02','WGS84'].includes(system))throw Error('请选择有效的地图位置。');
 const scope=businessOrigin()+'|'+sessionRevision(),key=scope+'|'+point.latitude.toFixed(6)+'|'+point.longitude.toFixed(6)+'|'+system;
 if(route.scope!==scope)route={scope,until:0,latest:0};
 const current=pending.get(key);if(current)return current;
 const old=cache.get(key);
 if(!force&&old&&old.until>Date.now())return {...old.result,cached:true};
 if(!force&&route.until>Date.now())return {state:'unsupported',value:null,cached:true};
 cache.delete(key);
 const id=++sequence,owner=route;
 const job=(async():Promise<Lookup>=>{
  try{
   const raw=await api('/api/v1/map/place-label','POST',{latitude:point.latitude,longitude:point.longitude,system});
   if(id>=owner.latest){owner.latest=id;owner.until=0;}
   const value=checkedPlaceLabel(raw),result:Lookup={value,state:value?'available':raw.code==='PLACE_NOT_CONFIGURED'?'unconfigured':'unavailable',cached:false};
   if(owner===route){
    cache.set(key,{until:Date.now()+(value?21600000:300000),result});
    while(cache.size>40)cache.delete(cache.keys().next().value!);
   }
   return result;
  }catch(error){
   if((error as {statusCode?:number}).statusCode!==404)throw error;
   if(id>=owner.latest){owner.latest=id;owner.until=Date.now()+60000;}
   return {state:'unsupported',value:null,cached:false};
  }
 })();
 pending.set(key,job);
 try{return await job;}finally{pending.delete(key);}
}
export async function lookupPlaceLabel(point:Centre,force=false){return (await queryPlaceLabel(point,force)).value;}
export function areaFeedback(result:Lookup){
 if(result.value)return '';
 if(result.state==='unsupported')return result.cached?'区县服务暂不可用，已暂停自动查询':'当前服务不支持区县查询';
 if(result.state==='unconfigured')return '区县服务尚未配置';
 return result.cached?'上次查询未找到区县':'所选中心暂无区县资料';
}
export function areaFailure(error:any){
 if(error?.code==='PLACE_INVALID')return '区县结果格式有误';
 if(error?.statusCode===401||error?.statusCode===403)return '当前账号无法查询区县';
 if(error?.statusCode===429)return '查询频繁，请稍后重试';
 if(error?.statusCode===503)return '区县服务正忙';
 return '区县暂未取得，已保留中心';
}
export const coarseSelection=(name:string)=>/^(当前地图中心|我的位置附近|所选地图区域|地图中心|当前位置|附近|还未选择起点)$/.test(name);
