export const delivery082Kinds=['helpHome','helpSearch','helpEmpty','helpArticle','helpLong','helpKeyboard','helpPressed','helpError','askEmpty','askPick','askPreview','askBusy','askAnswer','askInsufficient','askError','askSaved','askKeyboard','askPressed','repairChoices','repairReview','repairInterrupted','repairBusy','repairError','repairDone','repairHealthy','repairPressed','tourHome','tourJournal','tourCommunity','tourProfile','tourMissing','tourPressed','tourHomeFilters','tourJournalTools','tourJournalReceived','tourCommunityDrafts','tourCommunityMessages','tourProfileShortcuts'];
export function delivery082Fixture(kind,defaults,module,width,height,profile,project,personalFixture){
 const text='清晨沿湖畔慢慢走，看到一只鸟停在树枝上。鸟种仍不确定，还需要核对。',longTitle='从清晨的湖畔到傍晚的林缘，把每一个还不确定的细节留下来，留待以后继续核对';
 if(kind.startsWith('help')){const path='field/help/index',s=module('field/services/usage-guide'),data={...defaults(path),rows:s.USAGE_GUIDE,tourRows:Object.entries(module('services/walkthrough').TOURS).map(([id,t])=>({id,name:t.name,done:id==='journal',icon:{home:'location',journal:'pen',community:'chat',profile:'people'}[id]}))};
  if(['helpArticle','helpLong'].includes(kind)){data.article=structuredClone(s.guideArticle(kind==='helpLong'?'backup':'notes-ai'));if(kind==='helpLong')data.article.title=longTitle+'：怎样保存一份可以恢复的完整原件备份';}
  if(kind==='helpSearch'||kind==='helpKeyboard'){data.query='备份';data.rows=s.guideSearch(data.query);}
  if(kind==='helpEmpty'){data.query='没有匹配的记录';data.rows=[];}
  if(kind==='helpError')data.error='导览完成记录暂不可读，原记录保留；仍可重新开始导览。';
  const p=project(path,data,width,height,'resize');if(kind==='helpKeyboard'){p._keyboardHeight=Math.min(260,height*.4);p.setData({keyboardOpen:true});p.resize();}return {path,data:p.data};
 }
 if(kind.startsWith('ask')){const path='field/note-ai/index',data={...defaults(path),question:'这几篇记录中，哪些信息仍需要补充和核对？',rows:Array.from({length:kind==='askEmpty'?0:3},(_,i)=>({id:'fixture-'+i,title:i===0?longTitle:['湖畔的早晨','林缘的声音','准备下一次出发'][i%3],excerpt:text,when:'2026-12-07 08:00',selected:i===0})),selected:kind==='askEmpty'?[]:['fixture-0'],preview:[],total:3};
  if(!['askEmpty','askPick'].includes(kind))data.preview=[{id:'fixture-0',sourceId:'n1',title:longTitle,text:Array.from(text.repeat(60)).slice(0,1600).join(''),truncated:true,chars:1600}];
  if(kind==='askPreview')data.sourceOpen='n1';
  if(kind==='askBusy')data.busy=true;
  if(['askAnswer','askInsufficient','askSaved','askPressed'].includes(kind)){data.answer={version:1,requestId:'controlled-fixture',answer:'记录明确写下了鸟的位置与当时的观察，但鸟种仍不确定。可以继续补充你确实看清的外形，并保留不确定的判断。不要把未记录的天气、日期或鸣叫补写成事实。',citations:[{sourceId:'n1',quote:'鸟种仍不确定，还需要核对'}],insufficient:kind==='askInsufficient',warnings:kind==='askInsufficient'?['当前文字不足以确认具体鸟种。']:[]};data.scrollTarget='ask-answer-card';data.answerQuestion=data.question;data.citations=[{id:'n1',title:longTitle,quote:'鸟种仍不确定，还需要核对'}];}
  if(kind==='askError')data.error='随手问接口尚未部署，原笔记仍保留。你选择的范围仍在页面上，可稍后重试。';
  if(kind==='askSaved'){data.savedId='controlled-new-note';data.notice='已另存为新笔记，原笔记未修改。';}
  const p=project(path,data,width,height,'resize');if(kind==='askKeyboard'){p._keyboardHeight=Math.min(260,height*.4);p.setData({keyboardOpen:true});p.resize();}return {path,data:p.data};
 }
 if(kind.startsWith('repair')){const path='journal/repair/index',data={...defaults(path),archives:2,inspection:{options:[{key:'index-1.json',label:'已提交副本',revision:14,count:28,pending:false},{key:'index-0.json.pending',label:'待提交副本',revision:15,count:29,pending:true}],interrupted:kind==='repairInterrupted',message:'选择一份完整目录，核对文件后再确认。较旧目录可能没有最近的记录；所有修复前字节都会保留。'},selected:'index-1.json'};
  if(['repairReview','repairInterrupted','repairPressed'].includes(kind))data.plan={label:kind==='repairInterrupted'?'继续上次已确认的修复 · 版本 15':'已提交副本 · 版本 14',items:28,missing:1,changed:2,snapshots:3,resuming:kind==='repairInterrupted'};
  if(kind==='repairInterrupted'){data.inspection.message='上次修复尚未结束，先核对副本再继续。';data.inspection.options=[{key:'resume',label:'继续上次已确认的修复',revision:15,count:28,pending:true}];data.selected='resume';}
  if(kind==='repairBusy'){data.busy=true;data.status='正在核对 18 / 28 份原件…';}
  if(kind==='repairError')data.error='原件在确认后变化，目录未覆盖。请保留当前文件，重新检查后再决定。';
  if(kind==='repairDone'){data.inspection=null;data.notice='管理目录已恢复。修复前副本保留在本机，原件没有移动或删除。缺失或已变化的文件仍保留原记录，需要分别核对。';}
  if(kind==='repairHealthy'){data.inspection.options=[];data.inspection.message='目前未发现目录损坏，无需修复。可以返回素材列表继续核对文件。';}
  return {path,data:project(path,data,width,height,'resize').data};
 }
 const tour=kind.startsWith('tourHome')?'home':kind.startsWith('tourCommunity')?'community':kind.startsWith('tourProfile')?'profile':'journal',stepIndex={tourHomeFilters:1,tourJournalTools:1,tourJournalReceived:2,tourCommunityDrafts:1,tourCommunityMessages:2,tourProfileShortcuts:1}[kind]||0,s=module('services/walkthrough'),step=s.TOURS[tour].steps[stepIndex];let path,data,tab=true;
 if(tour==='profile'){const f=personalFixture('personalHome',width,height);path=f.path;data=f.data;const art=['/assets/covers/woodland.jpg','/assets/covers/waterside.jpg'];data.gallery=data.gallery.map((x,i)=>({...x,path:art[i%2]}));data.records=data.records.map((x,i)=>({...x,imagePath:art[i%2]}));data.showcase.items=data.showcase.items.map((x,i)=>({...x,image:art[i%2]}));}
 else if(tour==='home'){path='components/field-map/index';data={...defaults(path,true),...module('services/map-presentation').mapPanes(width,height-160),nativeActive:true,headerHeight:88};}
 else if(tour==='community'){path='pages/community/index';data=project(path,{...defaults(path),view:'feed'},width,height,'resizeFeed').data;}
 else{path='pages/journal/index';data=project(path,{...defaults(path),view:'home'},width,height,'resizeEditor').data;}
 const overlay={...defaults('components/field-overlay/index',true),visible:true,note:{enabled:false,expanded:false}},metrics=module('services/layout').headerMetrics(width,profile.statusBarHeight??24,{left:width-96,top:(profile.statusBarHeight??24)+6,bottom:(profile.statusBarHeight??24)+38});
 const tourState={...defaults('components/walkthrough-overlay/index',true),shown:true,session:1,index:stepIndex,total:s.TOURS[tour].steps.length,title:step.title,body:step.body,...s.walkthroughGeometry({left:20,top:metrics.headerHeight+15,width:44,height:44},width,height,metrics.headerHeight,profile.safeBottom||0),viewWidth:width,viewHeight:height};
 tourState.ready=true;return {path,data,tab,overlay,tourState,tourSelector:kind==='tourMissing'?'#does-not-exist':step.selector,tourFallback:step.fallback||'',tourReveal:!!step.reveal};
}
