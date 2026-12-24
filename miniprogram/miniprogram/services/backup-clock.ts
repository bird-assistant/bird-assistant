import {spaceStorage} from './local-space';
let timer:ReturnType<typeof setTimeout>|undefined,cycle=0;
const consent='bird-assistant.account-backup.v1';
export function backupClock(visible:boolean){
  const token=++cycle;
  if(timer!==undefined)clearTimeout(timer);
  if(!visible||typeof require.async!=='function')return;
  const tick=async()=>{
    if(token!==cycle)return;
    try{
      if(!spaceStorage.getStorageSync(consent))return;
      const service=await require.async('../field/services/account-backup.js');
      await service.checkAutomatically(()=>token===cycle);
    }catch{/* A missing package, offline launch or removed preference must not interrupt startup. */}
    if(token===cycle)timer=setTimeout(tick,15*60*1000);
  };
  timer=setTimeout(tick,12000);
}
