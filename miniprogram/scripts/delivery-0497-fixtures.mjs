import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {delivery072Fixture} from './delivery-0472-fixtures.mjs';
import {delivery085Fixture} from './delivery-0485-fixtures.mjs';
import {delivery082Fixture} from './delivery-0482-fixtures.mjs';
const require=createRequire(import.meta.url),ts=require('typescript');
export const delivery097Kinds=['forumRepairStart','forumRepairChosen','forumRepairPending','forumRepairPlan','forumRepairWarning','forumRepairHeld','forumRepairHealthy','forumRepairMissing','forumRepairBusy','forumRepairError','forumRepairLong','forumRepairDone','forumRepairDetails','forumRepairConfirm','mediaDirectoryEntry','studioDirectoryEntry','helpMediaRepair'];
export const journalGesture097Kinds=['journalArmed','journalDelete','journalUp','journalUpEarly','journalFirst','journalLast','journalEmpty','journalMissingPreview','journalPending','journalShareSquare','journalShareLandscape','journalShareGesture'];
function confirmation(plan){
 const path='field/forum-repair/index.ts',source=ts.createSourceFile(path,readFileSync(new URL('../miniprogram/'+path,import.meta.url),'utf8'),ts.ScriptTarget.Latest,true);let expression;
 function visit(n){if(ts.isMethodDeclaration(n)&&n.name.getText(source)==='repair'){const find=c=>{if(ts.isCallExpression(c)&&c.expression.getText(source)==='showAppModal')expression=c.arguments[0];ts.forEachChild(c,find);};find(n);}ts.forEachChild(n,visit);}visit(source);
 if(!expression)throw Error('Missing current-source forum repair confirmation');return Function('plan','return ('+expression.getText(source)+')')(plan);
}
export function delivery097Fixture(kind,defaults,module,width,height,profile,project,personal){
 if(kind==='helpMediaRepair'){const f=delivery082Fixture('helpArticle',defaults,module,width,height,profile,project,personal);f.data.article=structuredClone(module('field/services/usage-guide').guideArticle('repair'));return f;}
 if(kind==='mediaDirectoryEntry'){const f=delivery072Fixture('clipPostAudio',defaults,module,width,height,profile,project,personal);f.data.ready=false;f.data.error='素材目录暂不可读，原件与草稿继续保留。';f.data.storageOpen=true;f.data.storageKnown=false;f.data.storageProblem='目录校验失败，请检查与修复。';return f;}
 if(kind==='studioDirectoryEntry'){const f=delivery085Fixture('studioPost',defaults,module,width,height,profile,project,personal);f.data.ready=false;f.data.error='媒体服务暂不可用，原件与草稿继续保留。';f.data.storageWarning='原稿已保存；本机文件清单稍后可重新登记，原件继续保留。';return f;}
 const path='field/forum-repair/index',inspection={options:[{key:'index-0.json',label:'已保存的素材目录',revision:14,items:12,pending:false},{key:'index-1.json.pending',label:'待提交的素材目录',revision:15,items:13,pending:true}],interrupted:false,healthy:false,archives:1,message:'较旧目录可能缺少最近登记，文件继续保留。'},data={...defaults(path),ready:true,account:'当前鸟友号 · a1b2c3',inspection,selected:''};
 const plan={label:'已保存的素材目录 · 版本 14',items:12,originals:8,backups:2,recycled:2,missing:0,changed:0,collisions:0,snapshots:3,resuming:false};
 if(kind==='forumRepairChosen')data.selected='index-0.json';
 if(kind==='forumRepairPending'){inspection.interrupted=true;inspection.options=[{key:'resume',label:'继续上次已确认的修复',revision:16,items:12,pending:true}];inspection.message='上次修复未完成，先重新核对，再继续。';data.selected='resume';}
 if(['forumRepairPlan','forumRepairWarning','forumRepairConfirm'].includes(kind)){data.selected='index-0.json';data.plan=plan;}
 if(kind==='forumRepairWarning'||kind==='forumRepairConfirm')Object.assign(plan,{missing:1,changed:1,collisions:1});
 if(kind==='forumRepairHeld')data.held=2;
 if(kind==='forumRepairHealthy'){inspection.healthy=true;inspection.options=[];inspection.message='当前目录可读取，暂时不需要修复。原件与独立备份仍需妥善保留。';}
 if(kind==='forumRepairMissing'){inspection.options=[];inspection.message='没有可用于修复的完整候选。不会按文件名猜测原件归属，现有文件继续保留。';}
 if(kind==='forumRepairBusy')Object.assign(data,{busy:true,selected:'index-0.json',progress:'正在核对 8 / 12 份文件记录…'});
 if(kind==='forumRepairError')data.error='文件在确认后发生变化，目录没有覆盖。请保留当前文件，重新检查。';
 if(kind==='forumRepairLong')data.error='目录核对未完成。'+('网络或本机记录暂不可读，原件与旧目录继续保留；重新检查后再决定。'.repeat(9));
 if(kind==='forumRepairDone')Object.assign(data,{completed:true,inspection:null,notice:'素材管理目录已恢复。草稿、帖子、原件与备份没有移动或删除；修复前目录仅保存在本机，还不是外部备份。'});
 if(kind==='forumRepairDetails')data.details=true;
 const f={path,data:project(path,data,width,height,'resize').data};
 if(kind==='forumRepairConfirm'){const dialogs=module('services/app-dialogs');let dialog;const host=dialogs.bindAppDialogs(v=>{if(v)dialog=v;});host.show();void dialogs.showAppModal(confirmation(plan));host.hide();f.overlay=project('components/field-overlay/index',{...defaults('components/field-overlay/index',true),visible:true,note:{enabled:false},dialog,dialogValue:''},width,height,'fitDialog',true).data;}
 return f;
}
