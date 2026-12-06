// Controlled projections of production templates; not native storage, playback or share evidence.
export const delivery080Kinds=['storageActive','storageProtected','storageRecycled','storageLegacy','storageOriginals','storageCollision','storageEmpty','storageError','storageSend','storageCopy','storagePressed','storagePhoto'];
export function delivery080Fixture(kind,defaults,module,width,height,profile,project){
 const path='journal/storage/index',p=project(path,defaults(path),width,height,'resize'),d=p.data;
 Object.assign(d,{originalSize:'18.32 MiB',recycledSize:'2.14 MiB',total:3,trashCount:2,rows:[
  {id:'controlled-photo',name:'清晨湖边的照片原件',kind:'photo',kindLabel:'图片原件',size:'4.28 MiB',date:'2026-12-06',state:'active',reason:'原稿或恢复记录仍在使用',canOpen:true},
  {id:'controlled-audio',name:'林缘的鸣声片段',kind:'audio',kindLabel:'音频原件',size:'1.04 MiB',date:'2026-12-06',state:'active',reason:'已登记，可先移到回收站',canOpen:true,canRecycle:true},
  {id:'controlled-book',name:'沿着水岸走的一本手帐 · 独立阅读副本',kind:'book',kindLabel:'收到的整本',size:'12.12 MiB',date:'2026-12-06',state:'active',reason:'可阅读或另存独立副本',canSend:true,canRecycle:true}
 ]});
 if(kind==='storageProtected')d.rows=d.rows.slice(0,1);
 if(kind==='storageRecycled')Object.assign(d,{mode:'recycled',total:1,rows:[{...d.rows[1],state:'recycled',reason:'回收站仍占空间，可恢复；永久删除前请确认备份',canOpen:false,canRecycle:false,canRestore:true,canPurge:true}]});
 if(kind==='storageLegacy')Object.assign(d,{mode:'legacy',retained:17,total:1,rows:[{...d.rows[0],reason:'已找到原稿来源；核对完整字节后可登记，不改变原位置',canOpen:false,canAdopt:true}]});
 if(kind==='storageOriginals'||kind==='storageCollision')Object.assign(d,{mode:'journals',trash:[{id:'controlled-original',title:'从清晨到傍晚，沿着水岸慢慢走的一本手帐',created:'2026-12-06',pages:4,exists:kind==='storageCollision'}]});
 if(kind==='storageEmpty')Object.assign(d,{rows:[],total:0,originalSize:'0 B',recycledSize:'0 B',trashCount:0});
 if(kind==='storageError')Object.assign(d,{problem:'有目录副本暂不可读，整理已暂停，已有文件继续保留。',error:'文件在确认后发生变化，请重新核对；原件未改动。',rows:d.rows.map(r=>({...r,canRecycle:false,canSend:false}))});
 if(kind==='storageSend')Object.assign(d,{sharing:true,status:'正在核验并等待系统发送返回…',rows:[{...d.rows[2],canRecycle:false,canSend:false,reason:'系统发送结果待确认，文件继续保留'}]});
 if(kind==='storageCopy')Object.assign(d,{copies:[{id:'controlled-pending',name:'中断前的照片副本',live:false}],notice:'复制未确认完成。原文件和未核对副本仍保留，可稍后核对。'});
 if(kind==='storagePhoto')Object.assign(d,{previewImage:'/assets/samples/field-0.png',previewTitle:'清晨湖边的照片原件'});
 return {path,data:d};
}
