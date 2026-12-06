export const delivery078Kinds=['assistScope','assistBusy','assistReview','assistTextReview','assistAfter','assistBefore','assistMedia','assistPage','assistNoChange','assistError','assistStale','assistFontError','assistLong','assistPressed','assistKeyboard','assistOlderService','assistWriting'];
/** Controlled proposals use compiled scope, parsing, application and preview functions. */
export function delivery078Fixture(kind,defaults,module,width,height,profile,project){
 const m=module('services/journal-model'),core=module('journal/services/assistant-plan'),thumb=module('services/journal-thumbnail'),state=module('journal/services/assistant-editor');
 const d=m.makeJournal([{id:'photo-one',src:'/assets/samples/field-0.png',label:'沿着水岸慢慢走',notes:'不确定的鸟种以后再核对。',sample:true,selected:true}],kind==='assistLong'?'很长的观察手帐名称 · 用于窄屏核对，AI不改写此名称':'水岸的一页 · 受控布局样本');
 const heading=d.elements.find(e=>e.type==='text'&&e.title),photo=d.elements.find(e=>e.type==='photo');d.headingId=heading.id;heading.text='疑似一只鸟，种类仍待确认。';
 const audio=m.element('audio',{id:'sample-audio',x:70,y:1070,w:600,h:70,src:'/controlled-source/water.mp3',persisted:true,media:{version:1,title:'水岸声音 · 受控样本',duration:22,start:1,end:20,loop:true,muted:false,format:'mp3'}});d.elements.push(audio);
 const context=core.prepareAssist(d,'标题居中，照片使用柔和边框，音频关闭循环；保留观察的不确定性。',core.assistElements(d).map(e=>e.id),true,kind==='assistPage');
 let changes=[{kind:'textStyle',id:heading.id,part:'title',style:{textAlign:'center',color:'#354e43'}},{kind:'photoStyle',id:photo.id,style:{cornerRadius:3,photoShadow:'soft'}},{kind:'media',id:audio.id,loop:false}];
 if(kind==='assistTextReview')changes=[{kind:'text',id:heading.id,body:'三只鸟在水岸停留了20分钟。'}];
 if(kind==='assistMedia')changes=[{kind:'media',id:audio.id,start:2,end:18,loop:false,muted:true}];
 if(kind==='assistPage')changes=[{kind:'page',variant:2,paper:'linen',background:'#edf1e8'}];
 if(kind==='assistFontError')changes=[{kind:'textStyle',id:heading.id,part:'both',style:{font:'running'}}];
 if(kind==='assistLong')changes=[{kind:'text',id:heading.id,body:'疑似一只鸟停在水岸树枝上，种类还无法确认。保留这段来自原文的观察，不补写日期、天气、鸣叫或经过。'}];
 if(kind==='assistNoChange')changes=[];
 const proposal=core.parseAssist({version:1,requestId:context.brief.requestId,summary:'受控建议 · 整理当前页的显示与播放设置。请核对每项变化，AI没有验证观察事实。',warnings:kind==='assistTextReview'?['新增数量、时长及不确定性变化需要核对，不能将样本当真实观察。']:[],changes},context.brief),indices=changes.map((_,i)=>i);
 const assistant={...state.emptyAssistant(),instructions:context.brief.instructions,total:context.brief.elements.length,selected:context.brief.elements.length,canLayout:true,includeText:kind==='assistTextReview'||kind==='assistLong',allowPageLayout:kind==='assistPage',elements:core.assistElements(d).map(e=>({...e,selected:true}))};
 const ready=!['assistScope','assistBusy','assistError','assistStale','assistOlderService'].includes(kind);
 if(ready){let after=d,fitError='';if(changes.length)try{after=core.applyAssist(d,context,proposal,indices).document;}catch(error){if(kind!=='assistLong')throw error;fitError=error.message;}Object.assign(assistant,{summary:proposal.summary,warnings:proposal.warnings,rows:core.assistRows(d,proposal,indices),chosen:changes.length,ready:changes.length>0&&!fitError,error:fitError,requiresReview:changes.some(c=>c.kind==='text'),reviewed:false,beforePreview:thumb.journalThumbnail(d,220),afterPreview:fitError?null:thumb.journalThumbnail(after,220),previewTab:kind==='assistBefore'?'before':'after'});}
 if(kind==='assistBusy')Object.assign(assistant,{busy:true,notice:'仅发送所选元数据；不发送图片、音视频或整本手帐。'});
 if(kind==='assistNoChange')assistant.notice='本次未提出可应用修改，原稿保持。';
 if(kind==='assistError')assistant.error='页面建议请求未完成，请检查网络；原稿仍保留。';
 if(kind==='assistStale')assistant.error='原稿或当前页已变化，请重新生成；当前内容未覆盖。';
 if(kind==='assistOlderService')assistant.error='当前写作服务尚未支持页面调整，请维护者更新服务；原有写作与原稿仍保留。';
 if(kind==='assistFontError')Object.assign(assistant,{ready:false,afterPreview:null,error:'建议字体尚未加载，未允许应用；可取消该字体项后重试。'});
 const path='journal/editor/index',p=project(path,{...defaults(path),doc:d,view:'editor',headerTitle:'编辑手帐',ai:true,aiMode:kind==='assistWriting'?'write':'adjust',assistant,selectedId:heading.id,inspectorTab:'element'},width,height,'resizeEditor');p.refresh();
 if(kind==='assistWriting')Object.assign(p.data,{aiPhotoCount:1,aiPhotos:[{id:photo.id,src:photo.src,label:'照片1',selected:true}],prompt:'仅整理所选文字，保留不确定性。',aiSuggestion:{version:1,requestId:'controlled-writing',title:'水岸的一页',body:'一只鸟，种类仍待确认。',design:{style:'nature',variant:1}},aiDestination:'new',aiTargetLabel:'新增文字框 · 照片区下方'});
 if(kind==='assistKeyboard'){const keyboard=Math.min(260,height*.38),viewport=height-keyboard;Object.assign(p.data,{reviewKeyboard:keyboard,sheetHeights:{journal0:module('services/adaptive-sheets').sheetBodyHeight(1800,74,viewport,profile.statusBarHeight||0)}});}
 return {path,data:p.data,document:d};
}
