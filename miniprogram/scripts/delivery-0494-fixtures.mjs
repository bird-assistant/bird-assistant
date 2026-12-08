import {delivery093Fixture} from './delivery-0493-fixtures.mjs';
import {delivery085Fixture} from './delivery-0485-fixtures.mjs';
import {delivery088Fixture} from './delivery-0488-fixtures.mjs';
export const delivery094Kinds=['assistStart','assistScope','assistGoal','assistContext','assistSend','assistReview','assistBusy','assistKeyboard','assistPressed','localStart','localSelected','localWide','localSquare','localStory','localIssues','localBusy','localStale','mediaStart','mediaDetails','mediaPrepared','mediaPending','mediaKeyboard','mediaSent','mediaViewer','mediaError','backupStart','backupRestore','backupSaved','backupHeld','backupBusy','backupError','backupLong','helpGoals','helpOriginals','helpMedia'];
/** Controlled content through current compiled model/controller/sizing functions. No provider or native claim. */
export function delivery094Fixture(kind,defaults,module,width,height,profile,project){
 if(kind==='helpMedia')return delivery085Fixture('studioGuide',defaults,module,width,height,profile,project);
 if(kind==='helpGoals')return delivery093Fixture('goalHelp',defaults,module,width,height,profile,project);
 if(kind==='helpOriginals')return delivery088Fixture('originalsGuide',defaults,module,width,height,profile,project);
 if(kind.startsWith('assist')||kind.startsWith('local')){
  const name=({assistStart:'goalPicker',assistScope:'goalPicker',assistGoal:'goalConcise',assistContext:'goalPicker',assistSend:'goalSend',assistReview:'goalReview',assistBusy:'goalPicker',assistKeyboard:'goalKeyboard',assistPressed:'goalPicker',localStart:'layoutOverview',localSelected:'layoutSelected',localWide:'layoutWide',localSquare:'layoutSquare',localStory:'layoutStory',localIssues:'layoutUnavailable',localBusy:'layoutBusy',localStale:'layoutStale'})[kind];
  const f=delivery093Fixture(name,defaults,module,width,height,profile,project),a=f.data.assistant;
  if(kind.startsWith('assist')){a.setupPreview=module('journal/services/assistant-layouts').assistantSetupPreview(f.document);a.scopeOpen=kind==='assistScope';a.contextOpen=kind==='assistContext';a.goalOpen=kind==='assistGoal';if(kind==='assistContext'){a.referencePages=module('journal/services/assistant-context').assistReferencePages(f.document);const p=a.referencePages.find(p=>p.available);if(p){p.selected=true;a.referenceSelected=1;}a.notes='鸟种仍待确认；不要从照片推断具体日期或地点。';}if(kind==='assistBusy'){a.busy=true;a.notice='已明确确认本次发送范围；原稿保留。';}}
  else{a.layoutUnavailable=a.layoutOptions.filter(o=>!o.valid).length;a.layoutLabel=a.layoutOptions.find(o=>o.id===a.layoutChosen)?.label||'当前排版';a.layoutSettingsOpen=kind==='localStory';a.layoutIssuesOpen=kind==='localIssues';}
  return f;
 }
 if(kind.startsWith('media')){
  const name=({mediaStart:'studioPost',mediaDetails:'studioPost',mediaPrepared:'studioPrepared',mediaPending:'studioPending',mediaKeyboard:'studioKeyboard',mediaSent:'studioSent',mediaViewer:'studioViewer',mediaError:'studioError'})[kind];
  const f=delivery085Fixture(name,defaults,module,width,height,profile,project);
  if(kind==='mediaDetails'||kind==='mediaPrepared')f.data.detailPath=f.data.items[0]?.path||'';
  return f;
 }
 const name=({backupStart:'originalsStudio',backupRestore:'originalsPreview',backupSaved:'originalsImported',backupHeld:'originalsHeld',backupBusy:'originalsBusy',backupError:'originalsCorrupt',backupLong:'originalsLong'})[kind];
 const f=delivery088Fixture(name,defaults,module,width,height,profile,project);f.data.tab=['backupRestore','backupError','backupLong'].includes(kind)?'restore':['backupSaved','backupHeld'].includes(kind)?'saved':'backup';
 if(kind==='backupSaved'){f.data.imported=false;f.data.notice='本机副本可校验和查看，外部文件仍需另存并核对。';}
 return f;
}
