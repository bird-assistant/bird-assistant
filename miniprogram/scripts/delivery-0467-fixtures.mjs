// Controlled layout fixtures. These do not prove deployed service, native codecs or device performance.
import {readFileSync} from 'node:fs';
import {delivery066Fixture} from './delivery-0466-fixtures.mjs';
import {delivery065Fixture} from './delivery-0465-fixtures.mjs';
export const delivery067Kinds=['networkPublish','networkExportAllowed','networkBusy','networkReady','networkOwned','networkCollected','networkUnavailable','networkEmpty','networkOlder','networkLong','networkError','remoteReader','remoteExportAllowed','remoteCollected','remoteChecking','remoteRevoked','remoteCopyError','remoteLongTitle','remoteMedia','bookForward','bookForwardSelected','bookChat','bookChatUnavailable','badgeRecorded'];
export function delivery067Fixture(kind,defaults,module,width,height,profile,project){
 const id='book_'+'a'.repeat(32),title='荷清园，沿着水岸慢慢走';
 if(kind==='badgeRecorded'){const result=delivery066Fixture('badgeEarned',defaults,module,width,height,profile,project);const p=project(result.path,result.data,width,height,'resizeChrome');p.data.record.catalog=p.data.record.catalog.map(row=>({...row,earnedAt:row.earned?'2026-12-05T02:13:00Z':null,earnedAtSource:row.earned?'event':'unrecorded'}));p.openBadge({currentTarget:{dataset:{name:'初次记录'}}});return{path:result.path,data:p.data};}
 if(kind.startsWith('network')){
  const path='journal/network/index',publish=['networkPublish','networkExportAllowed','networkBusy','networkReady'].includes(kind),p=project(path,{...defaults(path),mode:publish?'publish':kind==='networkOwned'?'owned':'collected',available:true,documentTitle:title,documentPages:2,title:publish?'共享整本手帐':'在线整本手帐'},width,height,'resize');
  const row={id,title,available:true,owned:kind==='networkOwned',pages:2,ownerName:'林间拾羽',dateLabel:'2026-12-05 10:13'};
  if(publish){p.data.allowExport=kind==='networkExportAllowed';if(kind==='networkBusy')Object.assign(p.data,{busy:true,uploading:true,progress:63,status:'正在上传 5 / 8 段'});if(kind==='networkReady')Object.assign(p.data,{ready:row,notice:'在线版本已就绪；选择鸟友并确认发送后才授予访问。'});}
  else if(kind==='networkOlder')Object.assign(p.data,{available:false,error:'当前服务尚未提供在线整本共享；仍可使用「整本文件」发送与收录。'});
  else if(kind==='networkError')p.data.error='网络暂未连接，收录列表尚未读取。请稍后重试，已有文件仍保留。';
  else if(kind==='networkUnavailable')p.data.rows=[{id,title:'共享手帐已不可访问',available:false,collected:true,dateLabel:''}];
  else if(kind!=='networkEmpty'){p.data.rows=kind==='networkLong'?Array.from({length:20},(_,i)=>({...row,id:id+i,title:'从清晨水岸到傍晚林缘：长标题的观鸟手帐与慢慢积累的小发现 · '+(i+1),ownerName:'有着很长昵称的校园水鸟观察者'})):[row];p.data.more=kind==='networkLong';}
  return{path,data:p.data};
 }
 if(kind.startsWith('remote')){
  const result=kind==='remoteMedia'?delivery066Fixture('receivedMediaReader',defaults,module,width,height,profile,project):delivery065Fixture(kind==='remoteLongTitle'?'receivedReaderLongTitle':'receivedReader',defaults,module,width,height,profile,project);
  Object.assign(result.data,{remoteMode:true,remoteChecking:false,remoteCanExport:kind==='remoteExportAllowed',remoteCollected:kind==='remoteCollected',remoteNotice:'在线整本 · 每次打开与返回时检查权限',author:'林间拾羽'});
  if(kind==='remoteChecking'||kind==='remoteRevoked')Object.assign(result.data,{title:'共享的整本手帐',author:'',items:[],preview:null,zoomPreview:null,pages:0,busy:kind==='remoteChecking',remoteChecking:kind==='remoteChecking',status:kind==='remoteChecking'?'正在读取 2 / 8 段':'',error:kind==='remoteRevoked'?'作者已停止共享，或当前账号已没有访问权限。':''});
  if(kind==='remoteCopyError')Object.assign(result.data,{remoteCanExport:true,remoteNotice:'当前权限不允许保存这份副本。在线收录引用仍保留。'});
  if(process.env.BIRD_LAYOUT_STAGE_METRICS&&result.document&&result.data.pages){const metrics=JSON.parse(readFileSync(process.env.BIRD_LAYOUT_STAGE_METRICS,'utf8'))[kind+'|'+width+'|'+height];if(metrics){const p=project(result.path,result.data,width,height,'resize');Object.assign(p.data,{stageWidth:metrics.width,stageHeight:metrics.height});p._document=result.document;p._pages=module('services/journal-book').journalPages(result.document);p._bookId='received-controlled-online';p._active=false;p.project(false);result.data=p.data;}}
  return result;
 }
 const path='field/social/index',forward=kind.startsWith('bookForward'),peer={id:'peer',nickname:'林间散步',avatar:'finch',handle:'forest_reader',relationship:'friends'},p=project(path,{...defaults(path),screen:forward?'forward':'chat',pageTitle:forward?'共享整本手帐':'林间散步',ready:true,active:true,registered:true,self:'me',id:'peer',member:{profile:peer,relationship:'friends',canMessage:true},accepted:[peer,{...peer,id:'peer2',nickname:'清晨观鸟',avatar:'water'}],groups:[{id:'group',name:'校园水鸟观察',state:'joined',memberCount:12}],forwardBook:forward?{id,title}:null,forwardTarget:kind==='bookForwardSelected'?{kind:'chat',id:'peer',name:'林间散步'}:null,forwardShare:null,forwardText:'',lines:forward?[]:[{id:'book-card',sender:'peer',nickname:'林间散步',avatar:'finch',body:'[整本手帐]',separator:'今天 10:13',clock:'10:13',created:'2026-12-05T02:13:00Z',card:{kind:'book',id,title:kind==='bookChatUnavailable'?'共享手帐已不可访问':title,available:kind!=='bookChatUnavailable',hasPhoto:false},cardIcon:'journal',cardLabel:'整本手帐',reactionRows:[]}],text:''},width,height,'resizeSocial');p.data.headerHeight=p.data.socialHeaderHeight;return{path,data:p.data};
}
