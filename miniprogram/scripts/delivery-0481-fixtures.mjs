import {delivery080Fixture} from './delivery-0480-fixtures.mjs';
import {delivery079Fixture} from './delivery-0479-fixtures.mjs';
export const delivery081Kinds=['dialogRecycle','dialogPurgeLong','dialogSendLong','dialogRename','dialogKeyboard','dialogOptions','dialogOptionsLong','dialogNotice','dialogPressed','clipAudio','clipVideo','clipError','mixLong','mixPressed','moviePreview','storageMany','storagePhotoLong'];
export function delivery081Fixture(kind,defaults,module,width,height,profile,project){
 const long='从清晨的湖畔到傍晚的林缘，慢慢记下观察与声音的一本很长名称的手帐 · 2026年冬日';
 let f=delivery080Fixture('storageActive',defaults,module,width,height,profile,project);
 if(kind.startsWith('dialog')){
  const options={title:kind==='dialogPurgeLong'?'永久删除这一份回收站文件？':kind==='dialogSendLong'?'发送或另存这份文件？':kind==='dialogRename'||kind==='dialogKeyboard'?'为手帐重新命名':'移到原稿回收站？',content:kind==='dialogRename'||kind==='dialogKeyboard'?long:long+'。原稿、照片和音视频仍保留；完整页面与编辑历史可从回收站恢复。'+(kind==='dialogPurgeLong'?'请核对外部备份，永久删除后无法撤销。'.repeat(8):''),confirmText:kind==='dialogSendLong'?'打开文件发送':kind==='dialogPurgeLong'?'永久删除':'确认',...(kind==='dialogPurgeLong'?{confirmColor:'#b44444'}:{}),editable:['dialogRename','dialogKeyboard'].includes(kind),showCancel:kind!=='dialogNotice'};
  const api=module('services/app-dialogs');let dialog;const binding=api.bindAppDialogs(v=>{if(v)dialog=structuredClone(v);});binding.show();
  if(kind==='dialogOptions'||kind==='dialogOptionsLong')void api.showAppActionSheet({title:'选择原稿的下一步操作',content:'保留所有原件，确认后再整理。',itemList:kind==='dialogOptionsLong'?Array.from({length:8},(_,i)=>long+' · '+(i+1)):['恢复完整原稿','恢复为一份新副本','继续保留，稍后整理'],descriptions:Array.from({length:8},()=> '来源核对后再进行；不会覆盖已有手帐。'),icons:Array.from({length:8},()=> 'folder')});else void api.showAppModal(options);
  binding.hide();const overlay=project('components/field-overlay/index',{...defaults('components/field-overlay/index',true),visible:true,dialog,dialogValue:dialog.value},width,height,'fitDialog',true);
  if(kind==='dialogKeyboard'){const keyboard=profile.ime||Math.min(280,height*.4);if(overlay.keyboardChanged)overlay.keyboardChanged(keyboard);f.data.reviewKeyboard=keyboard;}
  f.overlay=overlay.data;return f;
 }
 if(kind.startsWith('clip')){const m=module('services/journal-model');f.data.previewClip=m.element(kind==='clipVideo'?'video':'audio',{src:'/controlled-source/preview.'+(kind==='clipVideo'?'mp4':'mp3'),persisted:true,media:{version:1,format:kind==='clipVideo'?'mp4':'mp3',title:long,duration:20,start:1,end:15,loop:true,muted:false,poster:'/assets/samples/field-0.png'}});f.playerState={hasPlayed:true,playing:false,percent:30,position:'0:04',...(kind==='clipError'?{error:'暂未能播放，原片段仍保留。请确认本机编码格式后重试。'}:{})};return f;}
 if(kind.startsWith('mix')){f=delivery079Fixture('mixSettings',defaults,module,width,height,profile,project);const p=project('journal/mixer/index',f.mixer,width,height,'fit',true);f.mixer=p.data;f.mixer.rows=f.mixer.rows.map((r,i)=>({...r,title:long+' · '+(i+1)}));return f;}
 if(kind==='moviePreview'){f=delivery079Fixture('movieReady',defaults,module,width,height,profile,project);f.movie=project('journal/movie-panel/index',f.movie,width,height,'fit',true).data;Object.assign(f.movie,{preview:'/controlled-source/movie.mp4',status:'已读取成品，可先预览，再保存相册。'});return f;}
 if(kind==='storageMany'){f.data.rows=Array.from({length:20},(_,i)=>({...f.data.rows[i%3],id:'controlled-'+i,name:long+' · '+(i+1)}));f.data.total=37;f.data.more=true;return f;}
 Object.assign(f.data,{previewImage:'/assets/samples/field-0.png',previewTitle:long});return f;
}
