// Controlled source states. These are not deployed-service, native WeChat or phone evidence.
import {delivery069Fixture} from './delivery-0469-fixtures.mjs';
export const delivery070Kinds=['bookDiscussionEdit','bookDiscussionPreview','bookDiscussionLong','bookDiscussionKeyboard','bookDiscussionPending','bookDiscussionReceipt','bookDiscussionUnavailable','bookDiscussionOlder','bookDiscussionStorageError','bookDiscussionBusy','bookDiscussionConsent','feedBook','feedBookPressed','feedBookUnavailable','feedBookLogin','threadBook','threadBookUnavailable','networkBookPost','legacyTripFailure'];
export function delivery070Fixture(kind,defaults,module,width,height,profile,project){
 const id='book_'+'a'.repeat(32),card=module('services/forum').forumBook({id,title:'荷清园，沿着水岸慢慢走',available:true,pages:8,allowExport:false}),post=module('services/forum').forumPost({id:'post_'+'d'.repeat(32),title:'把水岸的一天，留在八页手帐里',body:'从晨光里的水鸟，到傍晚最后一声啼鸣。\n\n这本手帐记录了走走停停的一天，也想听听你们的发现。',anonymous:false,publicName:'林间拾羽',updatedAt:'2026-12-05T02:13Z',channel:'post',visibility:'public',book:card,likes:3,replyCount:0,gallery:[],speciesTags:[]});
 if(kind==='legacyTripFailure'){const path='field/trip/index';return {path,data:{...defaults(path),error:'出行顾问打开失败，已有咨询记录仍保留。请重试或返回地图。'}};}
 if(kind==='networkBookPost'){const r=delivery069Fixture('publicApproved',defaults,module,width,height,profile,project);r.data.supportsPosts=true;return r;}
 if(kind.startsWith('feedBook')||kind.startsWith('threadBook')){
  if(kind.endsWith('Unavailable'))post.book=module('services/forum').forumBook({...card,available:false});if(kind.endsWith('Login'))post.book=module('services/forum').forumBook({...card,available:false,loginRequired:true});
  if(kind.startsWith('feedBook')){const path='pages/community/index',data={...defaults(path),view:'feed',remotePosts:[post]};return {path,data:project(path,data,width,height,'resizeFeed').data,tab:true};}
  const path='field/hub/index';return {path,data:{...defaults(path),screen:'record',hubTitle:'帖子详情',id:post.id,mapDetail:false,record:post,recordGallery:[],photo:'',replyThreads:[]}};
 }
 const path='journal/discussion/index',data={...defaults(path),available:true,title:post.title,body:post.body,book:card,draftNotice:'介绍已保存在本机。'};
 if(kind==='bookDiscussionLong'){data.title='沿着水岸慢慢走：从晨光到傍晚，在荷清园与不同鸟友的一百字整本手帐介绍'.repeat(3).slice(0,100);data.body=('停下来，观察水面上的光。\n\n').repeat(90).slice(0,2000);data.book={...card,title:'荷清园的每一个清晨和傍晚，与水鸟相遇后留下的整本手帐'.repeat(8)};}
 if(kind==='bookDiscussionPreview'||kind==='bookDiscussionConsent'){data.phase='preview';data.preview={id:'preview_'+'c'.repeat(32),title:post.title,body:post.body,publicName:'林间拾羽',book:card};}
 if(kind==='bookDiscussionPending'){data.pending=true;data.error='网络响应中断，暂未确认上次提交的结果。';}
 if(kind==='bookDiscussionReceipt'){data.phase='receipt';data.receipt={id:post.id,channel:'post',status:'pending'};data.notice='已确认上次提交，没有重复发布。';}
 if(kind==='bookDiscussionUnavailable'||kind==='bookDiscussionOlder'){data.available=false;data.book=null;data.error=kind==='bookDiscussionOlder'?'当前服务尚未提供整本讨论帖；原有整本共享仍可使用。':'这本手帐已不处于当前账号的公开状态。已有介绍和提交记录仍保留。';}
 if(kind==='bookDiscussionStorageError')data.draftNotice='介绍未能保存；当前文字仍保留，请检查可用空间。';
 if(kind==='bookDiscussionBusy'){data.busy=true;data.loading=true;}
 if(kind==='bookDiscussionKeyboard'){data.keyboard=Math.min(260,height*.42);data.focusTarget='discussion-body';}
 const r={path,data:project(path,data,width,height,'resize').data};
 if(kind==='bookDiscussionConsent'){const dialog=module('services/app-dialogs');let projected;const handle=dialog.bindAppDialogs(v=>{if(v)projected=v;});handle.show();const page=project(path,data,width,height,'resize');page._active=true;page._draft={};page._run=0;page._revision=module('services/community').sessionRevision();void page.submit();handle.hide();if(!projected)throw Error('Actual production consent did not project');r.overlay={...defaults('components/field-overlay/index',true),visible:true,dialog:projected,dialogValue:''};}
 return r;
}
