// Production templates/controllers and actual dialog options. Controlled metadata, not hosted/native evidence.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const ts=createRequire(import.meta.url)('typescript');
export const delivery083Kinds=['webOwner','webReader','webPending','webPublic','webRejected','webExpired','webUnavailable','webError','webBusy','webPaired','webKeyboard','webLong','webPressed','webPairConsent','webPublicConsent','webStopConsent','webEndConsent','webDialogPressed'];
function options(needle,state,stop){const file='journal/web/index.ts',source=ts.createSourceFile(file,readFileSync(new URL('../miniprogram/'+file,import.meta.url),'utf8'),ts.ScriptTarget.Latest,true);let arg;function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(source)==='showAppModal'&&n.arguments[0]?.getText(source).includes(needle))arg=n.arguments[0];ts.forEachChild(n,visit);}visit(source);if(!arg)throw Error('Missing production confirmation '+needle);return Function('state','code','stop','return ('+arg.getText(source)+')')(state,'2ABC-3DEF',stop);}
export function delivery083Fixture(kind,defaults,module,width,height,profile,project){
 const path='journal/web/index',state={version:1,id:'book_'+'a'.repeat(32),reader:'bird_'+'b'.repeat(32),readerName:'林间拾羽',title:'水岸手帐 · 从清晨的湖畔到傍晚的林缘',sha256:'c'.repeat(64),owned:kind!=='webReader',allowExport:false,communityPublic:true,publicationRevision:'bookreview_'+'d'.repeat(32),webPublication:{status:'private'},url:'https://reading.example.com/reading/book_'+'a'.repeat(32),sessions:2,sessionMinutes:30,author:'林间拾羽'};
 if(kind==='webReader'){state.communityPublic=false;state.publicationRevision='';}
 if(['webPending','webPublic','webRejected','webExpired','webStopConsent'].includes(kind))state.webPublication={status:{webPending:'pending',webPublic:'approved',webRejected:'rejected',webExpired:'expired',webStopConsent:'approved'}[kind],revision:'webreview_'+'e'.repeat(32),publicationRevision:state.publicationRevision,submitted:'2026-12-07T00:00:00Z',reviewed:'',reason:kind==='webRejected'?'请先核对手帐中的个人联系方式、拍摄位置与照片权利，再提交新的网页公开审核。':''};
 if(kind==='webLong'){state.title='在清晨的湖畔到傍晚的林缘慢慢行走，把每一段还没有确认的细节留下，等待下一次相遇'.repeat(3);state.readerName='一位有着很长昵称的林间水岸观察者';state.webPublication={status:'rejected',reason:'需要核对这一整本中的隐私、拍摄地点与原件信息。'.repeat(12)};}
 const data={...defaults(path),state,...module('journal/services/web-reading').webLabels(state),code:'2ABC-3DEF'};
 if(kind==='webUnavailable'){data.state=null;data.error='当前服务尚未配置网页阅读域名，仍可在小程序中阅读或按作者允许保存整本文件。';}
 if(kind==='webError')data.error='阅读码已过期或不属于本书，请在对应网页重新生成。';
 if(kind==='webBusy')data.busy=true;
 if(kind==='webPaired')data.notice='已确认本次阅读，请回到刚才的网页。可在下方结束本书在当前账号下的网页会话。';
 const p=project(path,data,width,height,'resize');if(kind==='webKeyboard'){p.data.keyboard=Math.min(260,height*.4);p.resize();}
 let overlay;
 if(kind.endsWith('Consent')||kind==='webDialogPressed'){const dialogModule=module('services/app-dialogs');let dialog;const h=dialogModule.bindAppDialogs(v=>{if(v)dialog=v;});h.show();const needle=(kind==='webPairConsent'||kind==='webDialogPressed')?'确认这次网页阅读':kind==='webEndConsent'?'结束本书的网页会话':'停止向网页公开';void dialogModule.showAppModal(options(needle,state,kind==='webStopConsent'));h.hide();overlay={...defaults('components/field-overlay/index',true),visible:true,note:{enabled:false},dialog,dialogValue:''};overlay=project('components/field-overlay/index',overlay,width,height,'fitDialog',true).data;}
 return {path,data:p.data,overlay};
}
