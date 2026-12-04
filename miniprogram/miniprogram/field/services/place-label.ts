import {api,sessionRevision} from '../../services/community';
export type AdministrativeLabel={label:string;district:string;precision:'province'|'city'|'district';source:string;retrievedAt:string};
const pending=new Map<string,Promise<AdministrativeLabel|null>>(),cache=new Map<string,{until:number;value:AdministrativeLabel|null}>();
export function checkedPlaceLabel(value:any):AdministrativeLabel|null{
 if(value?.available===false&&value.version===1)return null;
 if(value?.version!==1||value.available!==true||value.scope!=='selected-centre'||typeof value.label!=='string'||!value.label||value.label.length>320||/[\x00-\x1f]/.test(value.label)||!['province','city','district'].includes(value.precision)||typeof value.district!=='string'||value.district.length>100||value.precision==='district'&&!value.district||typeof value.source?.provider!=='string'||value.source.provider.length>100||!Number.isFinite(Date.parse(value.source?.retrievedAt)))throw Error('区县结果暂不可读，所选地点仍保留。');
 return {label:value.label,district:value.district,precision:value.precision,source:value.source.provider,retrievedAt:value.source.retrievedAt};
}
/** Administrative labels describe the selected centre. They never assert a park or a bird's exact point. */
export function lookupPlaceLabel(point:{latitude:number;longitude:number;system?:string},force=false){
 const system=point.system||'GCJ-02';if(!Number.isFinite(point.latitude)||Math.abs(point.latitude)>90||!Number.isFinite(point.longitude)||Math.abs(point.longitude)>180||!['GCJ-02','WGS84'].includes(system))return Promise.reject(Error('请选择有效的地图位置。'));
 const key=sessionRevision()+'|'+point.latitude.toFixed(6)+'|'+point.longitude.toFixed(6)+'|'+system,old=cache.get(key);if(!force&&old&&old.until>Date.now())return Promise.resolve(old.value);const current=pending.get(key);if(current)return current;
 const job=(async()=>{try{const result=checkedPlaceLabel(await api('/api/v1/map/place-label','POST',{latitude:point.latitude,longitude:point.longitude,system}));cache.set(key,{until:Date.now()+(result?21600000:300000),value:result});while(cache.size>40)cache.delete(cache.keys().next().value!);return result;}catch(error){if((error as {statusCode?:number}).statusCode===404){cache.set(key,{until:Date.now()+300000,value:null});return null;}throw error;}finally{pending.delete(key);}})();pending.set(key,job);return job;
}
export const coarseSelection=(name:string)=>/^(当前地图中心|我的位置附近|所选地图区域|地图中心|当前位置|附近|还未选择起点)$/.test(name);
