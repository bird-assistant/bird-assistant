import {sessionRevision} from './community';
import {navigate} from './navigation';

type Origin={latitude?:number;longitude?:number};
type Place={latitude:number;longitude:number;name:string;address:string;approximate?:boolean};

/** Pass the initial viewport through a private channel, never a URL or a device fix. */
export function pickMapPoint(origin:Origin={},allowName=true,areaOnly=false):Promise<Place>{
  const revision=sessionRevision();
  return new Promise((resolve,reject)=>{
    const cancel=()=>reject(Object.assign(new Error('已取消选点。'),{errMsg:'manual selection:cancel'}));
    navigate({
      url:'/field/picker/index',
      success:result=>result.eventChannel?.emit?.('origin',{latitude:origin.latitude,longitude:origin.longitude,allowName,...(areaOnly?{areaOnly:true}:{})}),
      fail:()=>reject(new Error('地图未能打开，请重试。')),
      events:{
        cancel,
        point(value:Place&{approximate?:boolean}){
          if(value?.approximate&&!areaOnly)return cancel();
          if(revision!==sessionRevision())return cancel();
          if(!value||!Number.isFinite(value.latitude)||Math.abs(value.latitude)>90||
            !Number.isFinite(value.longitude)||Math.abs(value.longitude)>180)return reject(new Error('请重新选择有效的地图位置。'));
          const text=(v:unknown)=>allowName&&typeof v==='string'?v.trim().slice(0,120):'';
          resolve({latitude:value.latitude,longitude:value.longitude,name:text(value.name),address:text(value.address),...(value.approximate?{approximate:true}:{})});
        }
      }
    });
  });
}
