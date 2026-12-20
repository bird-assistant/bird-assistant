export const delivery063Kinds=['captureRecovery','captureRecoveryLater','captureRecoveryEmpty','captureRecoveryDamaged','collectionOffline','collectionSearch','collectionEmpty','collectionLong'];
export function delivery063Fixture(kind,defaults,module){
 if(kind.startsWith('captureRecovery')){
  const path='field/capture-recovery/index',items=[{id:'one',path:'/assets/samples/live-scene.png',name:'荷清园水岸 · 相机原片.jpg',date:'2026-12-04',state:'ready'},{id:'two',path:'',name:'清晨林间的观察记录.jpg',date:'2026-12-03',state:'retry'},{id:'three',path:'',name:'原素材暂不可读的恢复记录.jpg',date:'2026-12-02',state:'missing'}];
  return {path,data:{...defaults(path),items:kind==='captureRecoveryEmpty'?[]:items,archived:kind==='captureRecoveryLater',damaged:kind==='captureRecoveryDamaged'?1:0,notice:kind==='captureRecovery'?'示例状态 · 原照片未删除，恢复结果仍需真机验证。':''}};
 }
 const path='journal/collection/index',refs=Array.from({length:24},(_,i)=>({source:i%3?'publication':'message',id:'ref-'+i,index:i%3,title:i===5?'用于检查长标题折行的湖边观察手帐与照片集':'林间观察手帐 '+(i+1),at:'2026-12-04T08:'+String(i).padStart(2,'0')+':00Z'}));
 const posts=refs.filter(r=>r.source==='publication').map(r=>({id:r.id,visibility:'public',status:'approved',publicName:'林间散步',gallery:Array.from({length:r.index+1},()=>({kind:'journal',image:'/assets/samples/field-0.png',label:r.title}))}));
 const query=kind==='collectionSearch'?'林间观察手帐 24':'';const rows=module('journal/services/collection').projectCollection(refs,kind==='collectionOffline'?[]:posts,[],query,'all');
 if(kind==='collectionLong')for(const row of rows)if(row.source==='message')row.cover='/assets/covers/woodland.jpg';
 return {path,data:{...defaults(path),items:kind==='collectionEmpty'?[]:rows.slice(0,20),total:kind==='collectionEmpty'?0:rows.length,query,more:kind==='collectionLong',remoteMore:kind==='collectionLong',offline:kind==='collectionOffline',notice:kind==='collectionOffline'?'暂未连接公开收藏，已保留本机收录。打开分享页时会重新检查访问权限。':''}};
}
