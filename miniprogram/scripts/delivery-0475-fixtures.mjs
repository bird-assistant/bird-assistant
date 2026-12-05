import {delivery074Fixture} from './delivery-0474-fixtures.mjs';
const owner='bird_'+'a'.repeat(32);
export const delivery075Kinds=['storageEntry','storageEmpty','storageFiles','storageLong','storageProtected','storageRecycle','storageRecycleEmpty','storageHeld','storageSending','storageDamaged','storageReferences','storageMissing','storageMore','storageBusy','storageCancelled','storageWriteError','storagePreviewAudio','storagePreviewVideo','storageRecycleConfirm','storageRestoreConfirm','storagePurgeConfirm','storageAcknowledgeConfirm','storageReceipt','storageAccountChanged'];
function row(index,patch={}){return {id:'controlled-'+index,name:['清晨水岸的声音原件.mp3','水岸观察照片.jpg','湖边的短视频.mp4','水岸的声音与照片.birdclip'][index%4],kind:['audio','photo','video','backup'][index%4],bytes:(index%4+1)*1048576,created:'2026-12-05T16:15:00.000Z',state:'active',reason:'可移到回收站，仍可恢复',canRecycle:true,canRestore:false,canPurge:false,canAcknowledge:false,held:false,sizeLabel:(index%4+1)+'.00 MiB',dateLabel:'2026-12-06 00:15（北京时间）',kindLabel:['声音原件','照片原件','视频原件','媒体草稿备份'][index%4],...patch};}
export function delivery075Fixture(kind,defaults,module,width,height,profile,project){
 const r=delivery074Fixture('mixedOne',defaults,module,width,height,profile,project),data=r.data;
 Object.assign(data,{storageOpen:kind!=='storageEntry',storageKnown:kind!=='storageDamaged',storageBusy:false,storageMode:'active',storageItems:Array.from({length:4},(_,i)=>row(i)),storageCount:4,storageMore:false,storageOffset:0,storageOriginalSize:'6.00 MiB',storageBackupSize:'4.00 MiB',storageRecycleSize:'0 B',storageProtected:0,storageUnavailable:0,storageProblem:'',storageNotice:'目录已更新；回收站仍占本机空间。',storageTrackingWarning:'',focusTarget:'forum-storage'});
 if(kind==='storageEntry')data.focusTarget='forum-storage-entry';
 if(['storageEmpty','storageRecycleEmpty','storageDamaged'].includes(kind))Object.assign(data,{storageItems:[],storageCount:0,storageOriginalSize:'0 B',storageBackupSize:'0 B'});
 if(kind==='storageRecycleEmpty')data.storageMode='recycled';
 if(kind==='storageDamaged')data.storageProblem='本机素材目录校验失败，原件与旧目录保留。请稍后重新检查，不会用空目录覆盖。';
 if(kind==='storageReferences'){data.storageProblem='有原稿保护记录暂不可读，整理功能已暂停。文件继续保留。';data.storageItems=data.storageItems.map(v=>({...v,canRecycle:false,reason:data.storageProblem}));}
 if(kind==='storageLong'){data.storageItems=[row(3,{name:'水岸的声音与照片 — This is a long original backup filename, preserved without changing the source or permissions'.slice(0,100)}),row(1,{name:'连续观察照片，保留尚未确认的细节和原始内容'.repeat(4).slice(0,100)})];data.storageCount=2;}
 if(kind==='storageProtected'){data.storageItems=data.storageItems.map(v=>({...v,canRecycle:false,reason:'草稿、原稿或恢复记录仍在使用'}));data.storageProtected=4;}
 if(['storageRecycle','storageRestoreConfirm','storagePurgeConfirm'].includes(kind)){data.storageMode='recycled';data.storageItems=[row(3,{state:'recycled',reason:'回收站仍占空间，可恢复或明确删除',canRecycle:false,canRestore:true,canPurge:true}),row(1,{state:'recycled',reason:'草稿或恢复记录仍在使用；可以恢复',canRecycle:false,canRestore:true,canPurge:false})];data.storageCount=2;data.storageRecycleSize='6.00 MiB';}
 if(['storageHeld','storageSending','storageAcknowledgeConfirm'].includes(kind)){data.storageItems=[row(3,{reason:kind==='storageSending'?'系统仍在使用，继续保留':'系统发送结果待确认，继续保留',canRecycle:false,held:true,canAcknowledge:kind!=='storageSending'})];data.storageCount=1;data.storageProtected=1;}
 if(kind==='storageSending')Object.assign(data,{storageBusy:true,storageSending:true,storageNotice:'请在系统文件界面继续；可停止本页等待，文件仍会保留到实际回调。'});
 if(kind==='storageMissing'){data.storageItems=['missing','collision','changed'].map((state,i)=>row(i,{state,canRecycle:false,reason:state==='missing'?'未找到文件，记录继续保留':state==='collision'?'原位置与回收站都有文件，未改动任何一份':'文件大小已变化，未改动文件'}));data.storageCount=3;data.storageUnavailable=3;data.storageOriginalSize='0 B';data.storageBackupSize='0 B';}
 if(kind==='storageMore'){data.storageItems=Array.from({length:20},(_,i)=>row(i,{name:'第 '+(i+1)+' 份水岸素材与备份'}));data.storageCount=25;data.storageMore=true;data.storageOriginalSize='37.00 MiB';data.storageBackupSize='24.00 MiB';}
 if(kind==='storageBusy')Object.assign(data,{storageBusy:true,storageNotice:'正在分块核验本机文件与引用记录…'});
 if(kind==='storageCancelled')data.storageNotice='本次等待已停止，请重新检查文件位置；系统发送仍需在原界面确认。';
 if(kind==='storageWriteError')data.storageTrackingWarning='素材占用记录尚未写入；原件继续保留，草稿可照常保存。未纳入整理的文件不会被这里删除。';
 if(kind==='storageReceipt'){data.storageItems=data.storageItems.slice(0,3);data.storageCount=3;data.storageBackupSize='0 B';data.storageRecycleSize='4.00 MiB';data.storageNotice='已移到本机回收站，仍可恢复。';}
 if(kind==='storagePreviewAudio'||kind==='storagePreviewVideo'){const video=kind==='storagePreviewVideo';data.clip=null;data.storagePreview={kind:video?'video':'audio',path:video?process.env.BIRD_LAYOUT_VIDEO||'':'/controlled/source.mp3',name:video?'受控本机视频.mp4':'本机声音原件.mp3',duration:video?9.6:23.2,bytes:1048576,width:video?1280:0,height:video?720:0};data.focusTarget='forum-storage-preview';if(video)r.playerStates={local:{loaded:true,path:process.env.BIRD_LAYOUT_VIDEO||'',videoHeight:190}};}
 const p=project(r.path,data,width,height,'resize');p._active=true;p._owner=owner;p._revision=module('services/community').sessionRevision();
 if(kind==='storageAccountChanged'){p.accountChanged(-1);data.focusTarget='';}
 if(['storageRecycleConfirm','storageRestoreConfirm','storagePurgeConfirm'].includes(kind)){const action=kind==='storagePurgeConfirm'?'purge':kind==='storageRestoreConfirm'?'restore':'recycle';r.overlay=dialog(defaults,module,()=>module('services/app-dialogs').showAppModal(p.storageConfirmation({id:'controlled-3',name:row(3).name,bytes:4194304,action})));}
 if(kind==='storageAcknowledgeConfirm')r.overlay=dialog(defaults,module,()=>p.storageAcknowledge({currentTarget:{dataset:{id:'controlled-3'}}}));
 r.data=p.data;return r;
}
function dialog(defaults,module,open){let value;const host=module('services/app-dialogs').bindAppDialogs(v=>{if(v)value=v;});host.show();void open();host.hide();if(!value)throw Error('Production storage confirmation did not project');return {...defaults('components/field-overlay/index',true),visible:true,dialog:value,dialogValue:''};}
