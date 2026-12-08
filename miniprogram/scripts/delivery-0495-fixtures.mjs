import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {delivery080Fixture} from './delivery-0480-fixtures.mjs';
import {delivery082Fixture} from './delivery-0482-fixtures.mjs';
import {delivery086Fixture} from './delivery-0486-fixtures.mjs';
const require=createRequire(import.meta.url),ts=require('typescript');
export const delivery095Kinds=['recoverStart','recoverChosen','recoverReports','recoverPending','recoverPlan','recoverWarning','recoverHeld','recoverBusy','recoverError','recoverDone','recoverLong','recoverDetails','recoverConfirm','shelfFiles','shelfManage','shelfRecycle','shelfTrash','shelfTrashManage','shelfLegacy','shelfEmpty','shelfError','shelfBusy','shelfCopy','shelfPreview','shelfDetails','journalRepairStart','journalRepairPlan','encounterRecoveryEntry'];
function confirmation(plan){const path='encounter/repair/index.ts',source=ts.createSourceFile(path,readFileSync(new URL('../miniprogram/'+path,import.meta.url),'utf8'),ts.ScriptTarget.Latest,true);let expression;function visit(n){if(ts.isMethodDeclaration(n)&&n.name.getText(source)==='repair'){const find=c=>{if(ts.isCallExpression(c)&&c.expression.getText(source)==='showAppModal')expression=c.arguments[0];ts.forEachChild(c,find);};find(n);}ts.forEachChild(n,visit);}visit(source);if(!expression)throw Error('Missing current-source repair confirmation');return Function('plan','return ('+expression.getText(source)+')')(plan);}
export function delivery095Fixture(kind,defaults,module,width,height,profile,project){
 if(kind==='encounterRecoveryEntry'){const f=delivery086Fixture('encounterUnavailable',defaults,module,width,height,profile,project);f.data.error='相遇目录校验失败，原件与旧记录保留。请检查与修复目录。';return f;}
 if(kind.startsWith('journalRepair'))return delivery082Fixture(kind==='journalRepairPlan'?'repairReview':'repairChoices',defaults,module,width,height,profile,project);
 if(kind.startsWith('shelf')){
  const from=({shelfFiles:'storageActive',shelfManage:'storageActive',shelfRecycle:'storageRecycled',shelfTrash:'storageOriginals',shelfTrashManage:'storageCollision',shelfLegacy:'storageLegacy',shelfEmpty:'storageEmpty',shelfError:'storageError',shelfBusy:'storageSend',shelfCopy:'storageCopy',shelfPreview:'storagePhoto',shelfDetails:'storageActive'})[kind],f=delivery080Fixture(from,defaults,module,width,height,profile,project);
  if(kind==='shelfManage')f.data.manageId='controlled-audio';if(kind==='shelfTrashManage')f.data.manageId='controlled-original';if(kind==='shelfDetails')f.data.detailsOpen=true;return f;
 }
 const path='encounter/repair/index',inspection={options:[{key:'state-1.json',label:'已保存的目录',revision:14,reports:2,sources:3,pending:false,draft:true},{key:'state-0.json.pending',label:'待提交的目录',revision:15,reports:2,sources:4,pending:true,draft:true},{key:'reports',label:'保留草稿，找回未列出的报告',revision:14,reports:3,sources:3,pending:false,draft:true}],interrupted:false,archives:1,unlisted:1,unreadableReports:0,message:'选择一份完整记录，再核对原件。较旧目录可能缺少最近编辑；未收录的文件继续留在原处。'},data={...defaults(path),ready:true,account:'当前鸟友号 · a1b2c3',inspection,selected:''};
 const plan={label:'已保存的目录 · 版本 14',reports:2,sources:3,missing:0,changed:0,missingReports:0,changedReports:0,draft:true,snapshots:3,resuming:false};
 if(kind==='recoverChosen')data.selected='state-1.json';
 if(kind==='recoverReports'){inspection.options=[{...inspection.options[2],label:'只找回完整报告 · 不恢复草稿',draft:false}];data.selected='reports';}
 if(kind==='recoverPending'){inspection.interrupted=true;inspection.options=[{...inspection.options[1],key:'resume',label:'继续上次已确认的修复'}];inspection.message='上次修复尚未结束，先重验副本，再继续。';data.selected='resume';}
 if(['recoverPlan','recoverWarning','recoverConfirm'].includes(kind)){data.selected='state-1.json';data.plan=plan;}
 if(kind==='recoverWarning'||kind==='recoverConfirm')Object.assign(plan,{missing:1,changed:1,missingReports:1,changedReports:0,draft:false});
 if(kind==='recoverHeld')data.held=2;
 if(kind==='recoverBusy')Object.assign(data,{busy:true,selected:'state-1.json',progress:'正在核对 2 / 3 份原件…'});
 if(kind==='recoverError')data.error='原件在确认后变化，目录没有覆盖。请保留当前文件，重新检查后再决定。';
 if(kind==='recoverDone')Object.assign(data,{inspection:null,completed:true,notice:'相遇管理目录已恢复，原件与报告没有移动或删除。修复前目录字节仍在本机，尚未另存到外部。'});
 if(kind==='recoverLong'){inspection.options[2].label='保留所选的草稿，找回从清晨湖畔到傍晚林缘一直未能收录进目录的完整相遇报告';inspection.unreadableReports=2;data.error='有两份报告暂不可读，原件继续保留。'+('未按文件名猜测归属。'.repeat(8));}
 if(kind==='recoverDetails')data.details=true;
 const f={path,data:project(path,data,width,height,'resize').data};
 if(kind==='recoverConfirm'){const dialogs=module('services/app-dialogs');let dialog;const host=dialogs.bindAppDialogs(v=>{if(v)dialog=v;});host.show();void dialogs.showAppModal(confirmation(plan));host.hide();f.overlay=project('components/field-overlay/index',{...defaults('components/field-overlay/index',true),visible:true,note:{enabled:false},dialog,dialogValue:''},width,height,'fitDialog',true).data;}
 return f;
}
