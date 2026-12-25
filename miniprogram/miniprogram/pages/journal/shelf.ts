import {spaceStorage} from '../../services/local-space';
import {expireJournalForwards} from '../../services/journal-forward';
import {privateSpace} from '../../services/local-space';
import {hub,sessionRevision} from '../../services/community';
import {softHaptic} from '../../services/touch-feedback';
import {showAppModal} from '../../services/app-dialogs';
import {releaseJournalFonts} from '../../services/journal-fonts';
import {nativeDeadline} from '../../services/native-deadline';
import {journalFirstPage,journalPages,journalPageDocument} from '../../services/journal-book';
import {discardJournalOutput,isJournalQuotaError,retireLargeCovers} from '../../services/journal-output-storage';
import {textStyleView,TextPart} from '../../services/journal-text';

import {EditorViewport} from '../../services/editor-viewport';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';

import {JournalBackground,backgroundProjection} from '../../services/journal-background';

import {verifyCapture} from '../../services/canvas-png';
import {journalCoverDocument,previewLetters,previewWithoutLetters,PreviewLetters} from '../../services/journal-cover';



import {journalTextColors,journalSelectableFonts} from '../../services/journal-appearance';
import {beginSheetDrag,moveSheetDrag,endSheetDrag,resetSheetDrag} from '../../services/sheet-gesture';
import {journalMetadataRows} from '../../services/journal-metadata';
import {journalBorderColors} from '../../services/journal-photo';
import {paperCloudBounds,paperDrag,paperSharePose,paperDeletePose,paperFlock,PAPER_HOLD_MS,PAPER_HOLD_SLOP} from '../../services/paper-gesture';
import {installAdaptiveSheets,fitAdaptiveSheets,stopAdaptiveSheets} from '../../services/adaptive-sheets';
import {JOURNAL_PREVIEW_RENDERER,readJournalShelf,readJournalPreview,rememberCover,captureCover,prepareThumbnailDocument,ShelfRow} from '../../services/journal-shelf';
import {journalThumbnail} from '../../services/journal-thumbnail';

import {renderJournal} from '../../services/journal-render';
import { selectTab,syncNavigation } from '../../services/tabs';
import {layout, EDITOR_CHROME_HEIGHT,windowSafeInsets} from '../../services/layout';
import {journalWorkspace,journalDeckLayout,journalDeckPose,journalDeckDots,journalThumbnailSize} from '../../services/journal-workspace';

import {errorText} from '../../services/media';
import { photoCrop } from '../../services/crop';
import { previewQueue } from '../../services/journal-preview';
import {JournalAiSuggestion,startJournalAi} from '../../services/journal-ai';

import {journalLibrary} from '../../services/journal-library';
import {editorHistory,restoreEditorHistory,saveJournalState} from '../../services/journal-storage';
import {readWritingHistory} from '../../services/writing-history';
import {ratioLocks} from '../../services/journal-resize';
import { papers, paperColors } from '../../services/journal-paper';


import { getCanvas } from '../../services/canvas';

import {JournalAsset,JournalDocument,JournalElement,Snapshot,journalContent,journalFingerprint,readJournals,snapshot} from '../../services/journal-model';
import {navigate} from '../../services/navigation';
import {subscribeJournalChanges} from '../../services/journal-events';
type Touch=WechatMiniprogram.TouchEvent;
type Input=WechatMiniprogram.CustomEvent<{value:string}>;
function defineShelf<D extends WechatMiniprogram.Page.DataOption,C extends WechatMiniprogram.Page.CustomOption>(value:WechatMiniprogram.Page.Options<D,C>){return value;}
export const journalShelfDefinition = defineShelf({
sheetDragStart(event:WechatMiniprogram.TouchEvent){beginSheetDrag(this,event);},
sheetDragMove(event:WechatMiniprogram.TouchEvent){moveSheetDrag(this,event);},
sheetDragEnd(){endSheetDrag(this);},
sheetDragCancel(){resetSheetDrag(this);},
data:{...themeData(),deckLetters:{} as Record<string,PreviewLetters>,shareLetters:[] as PreviewLetters,sheetLeaving:'',undoJournalKey:'',inkTool:'pen',inkColor:'#285b49',inkWidth:4,inkSoftness:65,inkColors:['#285b49','#252f2a','#a45c45','#365c79','#e1b845','#8c648f','#187f83','#cc6744','#778847','#eee2bc','#ffffff','#161717'],bookPageOverflow:false,backgroundOpen:false,backgroundPicking:false,backgroundError:'',backgroundDraft:null as JournalBackground|null,backgroundPreview:null as (NonNullable<ReturnType<typeof backgroundProjection>>&{width:number;height:number})|null,backgroundLayer:null as ReturnType<typeof backgroundProjection>,textPart:'body' as TextPart,textFormat:textStyleView(undefined,'body'),fontLoading:'',fontError:'',editorScrollTarget:'',editorKeyboardOpen:false,colorOpen:false,paletteColor:'#285b49',paletteTitle:'选择颜色',selectionPaused:false,metadataBusy:false,metadataOpen:false,metadataKeys:['iso','focal','exposure','aperture'],metadataTarget:'',metadataTargetLabel:'新增文字框',metadataRows:[] as Array<ReturnType<typeof journalMetadataRows>[number]&{chosen:boolean}>,borderColors:journalBorderColors,photoCorners:[0,1,2,3,4,5],photoBorders:[0,2,4,6,8,12],paperBirds:paperFlock(()=>.5),...journalWorkspace(390,650),writingConnection:'',writingProbeBusy:false,writingProbeStatus:'',fonts:journalSelectableFonts,textColors:journalTextColors,setupStageHeight:240,setupCompact:false,inspectorMotionTab:'',inspectorMotionStyle:'',inspectorTab:'page',editorFocus:false,setupPreview:null as ReturnType<typeof journalThumbnail>|null,deckPitch:182.5,deckPaperWidth:250,deckCurrent:null as ReturnType<typeof journalLibrary>[number]|null,deckLaneWidth:340,sheetDragStyle:'',homeHeight:600,homeCompact:false,homeTiny:false,libraryToolsOpen:false,sharePageIndex:0,sharePageIsCover:true,sharePreviewBusy:false,sharePreviewError:'',sharePageCount:1,shareStatus:'',filterOpen:false,filterField:'',filterOptions:[] as string[],filterSelected:0,filterTitle:'',calendarOpen:false,calendarTarget:'library',calendarFrom:'',calendarTo:'',paperVisualId:'',paperPhase:'',paperCloudTop:140,paperCloudHeight:208,deckHeight:340,deckPreviewHeight:333.33,deckArrival:'',sharePreviewWidth:120,sharePreviewHeight:160,deckDots:[] as ReturnType<typeof journalDeckDots>,deckPerspective:1500,deckSlots:[] as Array<ReturnType<typeof journalLibrary>[number]&{slot:number;index:number;pose:string;shade:number}>,deckOffset:0,deckSettling:false,paperArmedId:'',paperDragDown:false,paperDragUp:false,paperDragProgress:0,paperFog:0,paperDragStyle:'',paperDragAction:'',shareFromGesture:false,shareOpen:false,shareId:'',shareTitle:'',shareRatio:'',shareBitmap:'',sharePreview:null as ReturnType<typeof journalThumbnail>|null,shareError:'',resumeRow:null as ShelfRow|null,deckThumbnails:{} as Record<string,string>,deckReady:{} as Record<string,string>,previewErrors:{} as Record<string,boolean>,sheetHeights:{} as Record<string,number>,deckPreviews:{} as Record<string,ReturnType<typeof journalThumbnail>>,libraryText:'',libraryFrom:'',libraryTo:'',libraryOrder:0,libraryOrders:['最近修改','创建时间'],libraryRatio:0,libraryRatios:['全部比例','3:4','1:1','4:3'],libraryRows:[] as ReturnType<typeof journalLibrary>,deckIndex:0,libraryTotal:0,aiDestination:'new',aiDestinations:[{id:'new',name:'新增文字框'},{id:'selected',name:'所选文本框'},{id:'overview',name:'页首概述'}],aiSelectedAvailable:false,aiIncludeTitle:false,aiIncludeCaptions:false,aiPhotoCount:0,aiTargetLabel:'',aiCaptionPreviews:[] as Array<{id:string;label:string;text:string;note?:string}>,aiHistoryOpen:false,aiHistory:[] as ReturnType<typeof readWritingHistory>,aiHistoryNotice:'',templateWidth:150,saveStatus:'',ratioLocks,ratioMode:'current',pixels:{w:0,h:0,fontSize:0},papers,paperColors,paperSource:'',templateOpen:false,templateOptions:[] as Array<{id:number;name:string;photos:Array<{src:string;style:string;imageStyle:string}>}>,composition:'',aiBusy:false,aiSuggestion:null as JournalAiSuggestion|null,backgroundSelected:false,layersOpen:false,selectedName:'',numberEditing:'',numberDrafts:{} as Record<string,string>,cropOpen:false,cropDraft:null as JournalElement|null,cropPreview:null as (ReturnType<typeof photoCrop>&{width:number;height:number})|null,editorChromeHeight:EDITOR_CHROME_HEIGHT,maxWidth:900,maxHeight:1200,assetImageHeight:114,from:'',to:'',unknown:true,picked:[] as JournalAsset[],period:0,periods:['自选素材','每日','每周','每月','每年'],includeNotes:false,aiPhotos:[] as Array<{id:string;src:string;label:string;selected:boolean}>,exporting:false,editorHeight:650,controlsHeight:200,overview:true,paperScale:1,paperLeft:0,shownHeight:400,view:'home',headerTitle:'羽迹',drafts:[] as ReturnType<typeof journalLibrary>,assets:[] as JournalAsset[],source:'observations',chosen:0,title:'沿着鸟鸣，慢慢走',ratio:'3:4',style:'nature',styles:[{id:'nature',name:'自然留白'},{id:'magazine',name:'纸上故事'},{id:'minimal',name:'极简图鉴'}],ratios:['3:4','1:1','4:3'],doc:null as JournalDocument|null,renderElements:[] as Array<Record<string,unknown>>,selected:null as JournalElement|null,labels:[] as Array<{id:string;label:string}>,selectedId:'',canUndo:false,canRedo:false,dirty:false,focusX:0,canvasWidth:320,stageWidth:320,stageHeight:390,docHeight:427,focusY:0,headerHeight:88,scale:1,error:'',busy:false,ai:false,inputMode:'text',prompt:'',purpose:0,purposes:['观察正文','鸟类介绍','分享文案','照片手帐','概述与总结','照片说明'],placement:1,placements:['照片区上方','照片区下方','自由放置','照片区左侧','照片区右侧'],speechApplied:'',bundleSummary:'',exportPath:''},
_paletteContext:null as {doc:string;element:string;key:string}|null,
_metadataGeneration:0,
_past:[] as Snapshot[],
_future:[] as Snapshot[],
_drag:null as {before:Snapshot;x:number;y:number;element:JournalElement;resize:boolean}|null,
_editBefore:null as Snapshot|null,
_adjustment:null as {before:Snapshot;key:string;id:string}|null,
_previews:null as ReturnType<typeof previewQueue>|null,
_aiJob:null as ReturnType<typeof startJournalAi>|null,
_aiGeneration:0,
_aiOriginSelection:'',
_documents:[] as ShelfRow[],
_paperTouch:null as {x:number;y:number;lastX:number;lastY:number;id:string;active:boolean;started:number}|null,
_paperSuppressTap:false,
_deckSlideTimer:0 as ReturnType<typeof setTimeout>,
_deckWidth:360,
_deckMeasureGeneration:0,
_paperDeleteX:0,
_paperDeleteY:170,
_paperShareY:-180,
_paperOrigin:500,
_paperCardHeight:320,
_paperCardWidth:280,
_paperFog:0,
_paperCloudBottom:300,
_paperFlightTimer:0 as ReturnType<typeof setTimeout>,
_paperFlightGeneration:0,
_paperHoldTimer:0 as ReturnType<typeof setTimeout>,
_paperViewport:900,
_paperLatest:null as ReturnType<typeof paperDrag>|null,
_paperPreviews:null as ReturnType<typeof previewQueue>|null,
_shareGeneration:0,
_shareBefore:'',
_shareSnapshot:null as JournalDocument|null,
_thumbTimer:0 as ReturnType<typeof setTimeout>,
_thumbGeneration:0,
_thumbBusy:false,
_sessionCovers:{} as Record<string,{path:string;revision:string;renderer:string;diskRenderer?:string}>,
trimCovers(keep:string[]=[]){
    let changed=false;
    // The five visible slots own temporary files. Revisit older cards from the bounded disk cache.
    for(const id of Object.keys(this._sessionCovers)){const v=this._sessionCovers[id];
      if(keep.includes(id)&&this._documents.some(d=>d.id===id&&d.revision===v.revision))continue;
      changed=true;delete this._sessionCovers[id];delete this.data.deckLetters[id];discardJournalOutput(v.path);
      if(this.data.deckThumbnails[id]===v.path){
        const source=this._documents.find(d=>d.id===id&&d.revision===v.revision);
        const stored=source?.thumbnail;
        if(source&&v.diskRenderer!==undefined)source.thumbnailRenderer=v.diskRenderer;
        if(stored)this.data.deckThumbnails[id]=stored;else delete this.data.deckThumbnails[id];
      }
      if(this.data.deckReady[id]===v.path)delete this.data.deckReady[id];
    }
    for(const id of Object.keys(this.data.deckLetters)){
      if(!keep.includes(id)&&!this._sessionCovers[id]){delete this.data.deckLetters[id];changed=true;}
    }
    return changed;
  },
_failedPhotos:null as Map<string,string>|null,
_failedCovers:null as Map<string,string>|null,
_autosave:0 as unknown as ReturnType<typeof setTimeout>,
_saveJob:null as Promise<boolean>|null,
_revision:0,
_savedRevision:-1,
_savedDocumentId:'',
_deletingJournal:'',
_active:true,
  _trashRun:0,
  _trashPending:false,
  _shelfCommitting:false,
  _arrivalTimer:0 as ReturnType<typeof setTimeout>,
  _undoSide:'right',
  _undoUntil:0,
  _sheetExit:0 as ReturnType<typeof setTimeout>,
  _undoTimer:0 as ReturnType<typeof setTimeout>,
  loadJournalShare(){
    return nativeDeadline<typeof import('../../journal/services/shelf-share')>((resolve,reject)=>require.async('../../journal/services/shelf-share.js').then(resolve,reject),8000,'分享工具暂未载入，请重试。');
  },
  _sharePreviewSequence:0,_shareLetterCache:{} as Record<string,PreviewLetters>,_shareBitmaps:{} as Record<string,string>,_sharePreviewWorking:false,
  clearShareBitmap(){this._sharePreviewSequence++;for(const path of Object.values(this._shareBitmaps))discardJournalOutput(path);this._shareBitmaps={};this._shareLetterCache={};},
  async renderSharePreview(){
    const seq=++this._sharePreviewSequence,generation=this._shareGeneration,document=this._shareSnapshot;
    if(!document||!this.data.shareOpen)return;
    const key=[generation,this.data.sharePageIndex,this.data.sharePreviewWidth,this.data.sharePreviewHeight].join('-');
    const cached=this._shareBitmaps[key];
    if(cached){this.setData({shareBitmap:cached,shareLetters:this._shareLetterCache[key]||[],sharePreviewBusy:false,sharePreviewError:''});return;}
    this.setData({shareBitmap:'',sharePreviewBusy:true,sharePreviewError:''});if(this._sharePreviewWorking)return;this._sharePreviewWorking=true;
    const current=()=>this._active&&this.data.shareOpen&&generation===this._shareGeneration&&seq===this._sharePreviewSequence;
    try{const module=await this.loadJournalShare();if(!current())return;
      const page=journalPages(document)[this.data.sharePageIndex];
      const labels=page?await previewLetters(journalPageDocument(document,page.id),this):[];
      if(!current())return;
      const path=await module.preview(this,document,this.data.sharePageIndex,this.data.sharePreviewWidth,this.data.sharePreviewHeight,!!labels.length);if(!current()){discardJournalOutput(path);return;}this._shareBitmaps={...this._shareBitmaps,[key]:path};this._shareLetterCache[key]=labels;
      const keys=Object.keys(this._shareBitmaps);
      if(keys.length>5){discardJournalOutput(this._shareBitmaps[keys[0]]);delete this._shareBitmaps[keys[0]];delete this._shareLetterCache[keys[0]];}
      this.setData({shareBitmap:path,shareLetters:labels});}
    catch{if(current())this.setData({sharePreviewError:'预览生成失败，请重试。'});}
    finally{this._sharePreviewWorking=false;if(current())this.setData({sharePreviewBusy:false});else if(this._active&&this.data.shareOpen&&this._shareSnapshot)void this.renderSharePreview();}
  },
  changeSharePage(event:Touch){
    if(this.data.exporting||!this.data.shareOpen||!this._shareSnapshot)return;
    const delta=Number(event.currentTarget.dataset.delta),pages=journalPages(this._shareSnapshot),index=this.data.sharePageIndex+delta;
    if(![-1,1].includes(delta)||index<0||index>=pages.length)return;
    this.setData({sharePageIndex:index,sharePageIsCover:pages[index].id===(this._shareSnapshot.coverPageId||pages[0].id),sharePreview:journalThumbnail(journalPageDocument(this._shareSnapshot,pages[index].id),this.data.sharePreviewHeight)});void this.renderSharePreview();
  },
  loadJournalTrash(){
    type Trash=typeof import('../../journal/services/journal-trash');
    return nativeDeadline<Trash>((resolve,reject)=>require.async('../../journal/services/journal-trash.js').then(resolve,reject),8000,'回收站暂时无法连接，请稍后重试。');
  },
  offerJournalUndo(key:string){
      this.clearJournalUndo();
      this.setData({undoJournalKey:key});
      this._undoUntil=Date.now()+3000;
      this._undoTimer=setTimeout(()=>this.clearJournalUndo(),3000);
  },
  clearJournalUndo(){
    clearTimeout(this._undoTimer);this._undoUntil=0;
    if(this.data.undoJournalKey)this.setData({undoJournalKey:''});
  },
  async undoJournal(event:Touch){
    const key=this.data.undoJournalKey;
    if(!key||event.currentTarget.dataset.id!==key||this._trashPending||Date.now()>=this._undoUntil)return;
    this.clearJournalUndo();
    const run=++this._trashRun;this._trashPending=true;
    try{
      const trash=await this.loadJournalTrash();
      if(!this._active||this._trashRun!==run)return;
      const token=trash.prepareJournalTrash(key,'restore');
      this._shelfCommitting=true;
      let restored;
      try{restored=trash.applyJournalTrash(token);}finally{this._shelfCommitting=false;}
      this.loadDrafts('restore-'+this._undoSide,restored.id);
    }catch(e){if(this._trashRun===run)void showAppModal({title:'恢复未完成',content:errorText(e),showCancel:false});}
    finally{if(this._trashRun===run)this._trashPending=false;}
  },
_assetPickToken:0,
_backgroundPick:0,
_backgroundContext:'',
_backgroundGesture:null as {draft:JournalBackground;x:number;y:number;distance:number;count:number;fx:number;fy:number}|null,
_backgroundFrame:null as {left:number;top:number}|null,
holdSheet(){},
_scrollTop:0,
_catalog:[] as JournalAsset[],
_writingProbe:0,
_editorViewport:null as EditorViewport|null,
_editorKeyboardListener:null as ((event:{height:number})=>void)|null,
_editorInputId:'',
openJournalSync(){wx.navigateTo({url:'/field/sync/index'});},
openJournalCollection(){wx.navigateTo({url:'/journal/collection/index'});},
loadDrafts(arrival='',focusId=''){
    // applyJournalTrash synchronously invalidates the shelf. Publish the next
    // slot and clear the departing face in one render after the write succeeds.
    if(this._shelfCommitting)return;
    try{
    this._documents=readJournalShelf();const id=spaceStorage.getStorageSync('bird-assistant.journal.last.v1');
    this.setData({resumeRow:this._documents.find(row=>row.id===id)||(typeof id==='string'&&id?{id,title:'上次编辑的手帐',ratio:'',updatedAt:'',revision:'',cover:'',thumbnail:''}:null),drafts:journalLibrary(this._documents,{text:'',ratio:'',order:'updated',from:'',to:''}),libraryTotal:this._documents.length});this.filterLibrary(false,arrival,focusId);
  }catch(e){this.setData({error:errorText(e)});}},
filterLibrary(reset=true,arrival='',focusId=''){
    if(!arrival&&!(this._trashPending&&this.data.paperPhase==='hidden'))this.closePaperAction();
    const d=this.data,rows=journalLibrary(this._documents,{text:d.libraryText,ratio:d.libraryRatio?d.libraryRatios[d.libraryRatio]:'',order:d.libraryOrder===1?'created':'updated',from:d.libraryFrom,to:d.libraryTo});
    const thumbnails:Record<string,string>={};for(const row of this._documents){
      const cached=this._sessionCovers[row.id];
      if(cached?.revision!==row.revision&&(this.data.deckThumbnails[row.id]!==row.thumbnail||!row.overlay))delete this.data.deckLetters[row.id];
      if(cached?.revision===row.revision){thumbnails[row.id]=cached.path;row.thumbnailRenderer=cached.renderer;}
      else if(row.thumbnail&&(row.ratio==='3:4'||row.thumbnailRenderer===JOURNAL_PREVIEW_RENDERER))thumbnails[row.id]=row.thumbnail;
    }
    this.setData({libraryRows:rows,deckThumbnails:thumbnails,previewErrors:{},deckIndex:reset?0:Math.min(this.data.deckIndex,Math.max(0,rows.length-1))});const restored=focusId?rows.findIndex(r=>r.id===focusId):-1;
    this.projectDeck(restored<0?undefined:restored,!!focusId,focusId&&restored<0?'':arrival);
  },
projectDeck(nextIndex?:number,settled=false,arrival=''){
    this._thumbGeneration++;if(this.data.view!=='home')return;
    const index=Math.max(0,Math.min(nextIndex??this.data.deckIndex,this.data.libraryRows.length-1)),offset=settled?0:this.data.deckOffset;
    const start=Math.max(0,index-2),pitch=this.data.deckPitch||220,oldIds=new Set(this.data.deckSlots.map(row=>row.id));
    const slots=this.data.libraryRows.slice(start,index+3).map((row,i)=>{
      const slot=i+start-index;
      // Replay the same pitch and perspective as a swipe on the side that lost a neighbour.
      const restore=arrival.startsWith('restore-'),side=arrival.endsWith('right')?1:-1;
      const shift=!!arrival&&side*slot>=(restore?1:0);
      const previous=slot+(restore?-side:side);
      const transformAt=(position:number)=>journalDeckPose(position,0,pitch).split(';')[0].slice(10);
      const arc=shift?';--from-pose:'+transformAt(previous)+';--mid-pose:'+transformAt((previous+slot)/2)+';--from-alpha:'+(previous===0?1:.9)+';--from-shade:'+(previous===0?0:.26):'';
      return {...row,index:i+start,slot,shift,pose:journalDeckPose(slot,offset,pitch)+arc,shade:Math.min(1,Math.abs(slot+offset/pitch))*.26};
    });
    const evicted=this.trimCovers(slots.map(r=>r.id));
    const ready={...this.data.deckReady};
    for(const row of slots){
      if(!oldIds.has(row.id)&&ready[row.id]!==this.data.deckThumbnails[row.id])delete ready[row.id];
      const record=this._documents.find(d=>d.id===row.id);
      if(record?.overlay&&record.thumbnail&&record.thumbnail===this.data.deckThumbnails[row.id]&&!this.data.deckLetters[row.id])void this.restoreCoverType(record);
    }
    this._deckWidth=this.data.deckLaneWidth||pitch;
    const entering=arrival?{paperPhase:'',paperVisualId:'',paperDragStyle:'',paperDragDown:false,paperDragAction:'',paperDragProgress:0,paperFog:0,deckArrival:slots.length?arrival:''}: {};
    this.setData({...entering,deckIndex:index,deckOffset:offset,...(settled?{deckSettling:false}:{}),...(evicted?{deckLetters:this.data.deckLetters,deckThumbnails:this.data.deckThumbnails}:{}),deckCurrent:this.data.libraryRows[index]||null,deckDots:journalDeckDots(index,this.data.libraryRows.length,offset,pitch),deckSlots:slots,deckReady:ready,deckPreviews:{}});
    if(arrival){
      clearTimeout(this._arrivalTimer);
      this._arrivalTimer=setTimeout(()=>{if(this._active){this.setData({deckArrival:''});this.fitDeck();}},arrival.startsWith('restore-')?590:370);
    }
    this.scheduleDeckThumbnail(90);if(wx.nextTick)wx.nextTick(()=>this.fitDeck());
  },
moveDeck(offset:number,settling=false){this.setData({deckOffset:offset,deckSettling:settling,deckDots:journalDeckDots(this.data.deckIndex,this.data.libraryRows.length,offset,this.data.deckPitch),deckSlots:this.data.deckSlots.map(row=>({...row,pose:journalDeckPose(row.slot,offset,this.data.deckPitch),shade:Math.min(1,Math.abs(row.slot+offset/this.data.deckPitch))*.26}))});},
fitDeck(){
    if(this.data.view!=='home'||this._paperTouch||this.data.deckSettling||this.data.deckArrival||(this.data.paperPhase&&this.data.paperPhase!=='hidden')||typeof wx.createSelectorQuery!=='function')return;
    const measurement=++this._deckMeasureGeneration;
    wx.createSelectorQuery().select('.journal-deck-frame').boundingClientRect(rect=>{
      if(measurement!==this._deckMeasureGeneration||!this._active||this._paperTouch||this.data.deckSettling||this.data.deckArrival||(this.data.paperPhase&&this.data.paperPhase!=='hidden')||this.data.view!=='home')return;
      const box=rect as WechatMiniprogram.BoundingClientRectCallbackResult;if(!box||!Number.isFinite(box.height)||box.height<=0)return;
      const metrics=journalDeckLayout(box.width||this.data.journalWindowWidth,box.height);
      if(metrics.deckHeight!==this.data.deckHeight||metrics.deckPaperWidth!==this.data.deckPaperWidth||metrics.deckLaneWidth!==this.data.deckLaneWidth){this.setData(metrics);this._deckWidth=metrics.deckLaneWidth;this.moveDeck(0);}
    }).exec();
  },
_coverTypeJobs:{} as Record<string,boolean>,
async restoreCoverType(row:ShelfRow){
    if(this._coverTypeJobs[row.revision])return;
    this._coverTypeJobs[row.revision]=true;
    try{
      const doc=readJournalPreview(row.id);
      const labels=doc?await previewLetters(journalCoverDocument(doc),this):[];
      if(!this._active||!this._documents.some(d=>d.id===row.id&&d.revision===row.revision)||row.thumbnail!==this.data.deckThumbnails[row.id]||!this.data.deckSlots.some(d=>d.id===row.id))return;
      if(labels.length)this.setData({deckLetters:{...this.data.deckLetters,[row.id]:labels}});
      else {row.thumbnailRenderer='';this.scheduleDeckThumbnail();}
    }catch{row.thumbnailRenderer='';this.scheduleDeckThumbnail();}
    finally{delete this._coverTypeJobs[row.revision];}
  },
scheduleDeckThumbnail(delay=90){
    clearTimeout(this._thumbTimer);if(!this._active||this.data.view!=='home'||this.data.paperPhase||this._paperTouch||this.data.deckSettling)return;
    const metadata=new Map(this._documents.map(row=>[row.id,row]));
    const pending=this.data.deckSlots.some(row=>(!this.data.deckThumbnails[row.id]||metadata.get(row.id)?.thumbnailRenderer!==JOURNAL_PREVIEW_RENDERER)&&!this.data.previewErrors[row.id]);
    if(pending)this._thumbTimer=setTimeout(()=>void this.prepareDeckThumbnail(),delay);
  },
async prepareDeckThumbnail(){
    if(!this._active||this.data.view!=='home'||this._thumbBusy||this.data.paperPhase)return;
    if(this._paperTouch||this.data.deckSettling)return;
    const rows=this.data.deckSlots.map(row=>({row,distance:Math.abs(row.index-this.data.deckIndex)})).sort((a,b)=>a.distance-b.distance).map(entry=>entry.row);
    const metadata=new Map(this._documents.map(row=>[row.id,row]));
    const row=rows.find(row=>{const cached=metadata.get(row.id);return (!this.data.deckThumbnails[row.id]||cached?.thumbnailRenderer!==JOURNAL_PREVIEW_RENDERER)&&!this.data.previewErrors[row.id];});if(!row)return;
    const source=metadata.get(row.id);let document:JournalDocument|null=null;
    try{document=readJournalPreview(row.id);}catch{/* Mark this row, then continue with its neighbors. */}
    if(!source||!document){this.setData({previewErrors:{...this.data.previewErrors,[row.id]:true}});this.scheduleDeckThumbnail();return;}
    this._thumbBusy=true;let release=()=>{},canvas:WechatMiniprogram.Canvas|undefined,temporary='';
    try{
      const cover=journalCoverDocument(document),size=journalThumbnailSize(cover.width,cover.height,3);
      const prepared=await prepareThumbnailDocument(cover,Math.max(size.width,size.height)).catch(e=>{
        if(!isJournalQuotaError(e))throw e;
        return {document:cover,release(){}};
      });release=prepared.release;
      if(!this._active||this.data.view!=='home'||this._paperTouch||this.data.deckSettling)return;
      // A time-limited WebView load may finish after Canvas has already succeeded.
      // Recompose that revision as soon as the page owns the same glyphs as the reader.
      let late=false,canvasOnly=false;
      const labels=await previewLetters(cover,this,()=>{
        late=true;
        const rowNow=this._documents.find(r=>r.id===row.id&&r.revision===source.revision);
        if(!rowNow)return;
        rowNow.thumbnailRenderer='';
        const entry=this._sessionCovers[row.id];
        if(entry?.revision===source.revision)entry.renderer='';
        if(this._active&&!this._thumbBusy)this.scheduleDeckThumbnail();
      },()=>{canvasOnly=true;});
      if(!this._active||this.data.view!=='home'||!this.data.deckSlots.some(slot=>slot.id===row.id))return;
      const scene=labels.length?previewWithoutLetters(prepared.document):prepared.document;
      const scale=size.height/cover.height;
      canvas=await getCanvas(this,'#journal-thumbnail-export',size.width,size.height);canvas.getContext('2d').scale(scale,scale);
      const rendered=await renderJournal(canvas,scene,{allowFontFallback:true,owner:this}),renderer=rendered.fontsReady?JOURNAL_PREVIEW_RENDERER:JOURNAL_PREVIEW_RENDERER+'-fallback';
      // Only verified font-ready covers may enter the persistent, clearable cache.
      try{
        if(typeof wx.canvasToTempFilePath!=='function')throw Error('no-bridge');
        temporary=await captureCover(canvas,size.width,size.height);
        await verifyCapture(temporary,size.width,size.height);
      }catch(e){
        if(!canvas.toDataURL)throw e;
        discardJournalOutput(temporary);temporary='';
        let data='';
        for(const w of [360,216,120]){
          canvas.width=w;canvas.height=Math.round(w*cover.height/cover.width);canvas.getContext('2d').scale(w/cover.width,w/cover.width);
          await renderJournal(canvas,scene,{allowFontFallback:true,owner:this});
          data=canvas.toDataURL('image/jpeg',.65);
          if(data.length<=88000&&/^data:image\/(jpeg|png);base64,./.test(data))break;
          data='';
        }
        if(!data)throw e;
        temporary=data;
      }
      const current=this._documents.find(d=>d.id===row.id);
      if(!this._active||this.data.view!=='home'||current?.revision!==source.revision||!this.data.deckSlots.some(d=>d.id===row.id))return;
      const old=this._sessionCovers[row.id],path=temporary;temporary='';
      this._sessionCovers[row.id]={path,revision:source.revision,renderer,diskRenderer:old?.revision===source.revision?old.diskRenderer??'':current.thumbnailRenderer||''};
      current.thumbnailRenderer=late?'':renderer;if(late)this._sessionCovers[row.id].renderer='';
      if(rendered.fontsReady&&!late&&!canvasOnly){
        const disk=rememberCover(row.id,source.revision,path,size.height,!!labels.length);
        if(disk){this._sessionCovers[row.id].diskRenderer=JOURNAL_PREVIEW_RENDERER;current.thumbnail=disk;current.overlay=!!labels.length;}
      }
      this.setData({deckLetters:{...this.data.deckLetters,[row.id]:labels},deckThumbnails:{...this.data.deckThumbnails,[row.id]:path},previewErrors:{...this.data.previewErrors,[row.id]:!rendered.fontsReady}});
      if(old&&old.path!==path)discardJournalOutput(old.path);
      if(!rendered.fontsReady)void rendered.fontJob?.then(ok=>{
        if(ok&&this._active&&this._sessionCovers[row.id]?.path===path){this.setData({previewErrors:{...this.data.previewErrors,[row.id]:false}});this.scheduleDeckThumbnail();}
      });
    }catch(error){console.warn('[journal-deck] preview failed');if(this._active)this.setData({previewErrors:{...this.data.previewErrors,[row.id]:true}});}
    finally{discardJournalOutput(temporary);release();if(canvas){canvas.width=1;canvas.height=1;}this._thumbBusy=false;this.scheduleDeckThumbnail();}
  },
thumbnailLoaded(e:Touch){const id=String(e.currentTarget.dataset.id),path=String(e.currentTarget.dataset.path||'');if(this._active&&this.data.view==='home'&&this.data.deckSlots.some(row=>row.id===id)&&path&&this.data.deckThumbnails[id]===path){this.setData({deckReady:{...this.data.deckReady,[id]:path}});}},
thumbnailFailed(e:Touch){const id=String(e.currentTarget.dataset.id),path=e.currentTarget.dataset.path;if(path&&this.data.deckThumbnails[id]!==path)return;
    const entry=this._sessionCovers[id],row=this._documents.find(d=>d.id===id);
    const stored=!!row?.thumbnail&&row.thumbnail===path;
    if(stored&&row){row.thumbnail='';row.thumbnailRenderer='';row.overlay=false;}
    delete this.data.deckLetters[id];
    if(entry){discardJournalOutput(entry.path);delete this._sessionCovers[id];}
    this.setData({deckReady:{...this.data.deckReady,[id]:''},previewErrors:{...this.data.previewErrors,[id]:!stored},deckLetters:this.data.deckLetters,deckThumbnails:{...this.data.deckThumbnails,[id]:''}});this.scheduleDeckThumbnail();},
retryThumbnail(e:Touch){const id=String(e.currentTarget.dataset.id),row=this._documents.find(item=>item.id===id);if(row)row.thumbnailRenderer='';this.setData({previewErrors:{...this.data.previewErrors,[id]:false}});this.projectDeck();},
librarySearch(e:Input){this.setData({libraryText:e.detail.value});this.filterLibrary();},
openJournalStorage(){if(this.data.busy||this.data.exporting)return;this.closeLibraryTools();navigate({url:'/journal/storage/index'});},
stopSheetExit(){
  clearTimeout(this._sheetExit);
  if(this.data.sheetLeaving)this.setData({sheetLeaving:''});
},
dismissShare(){if(this.data.shareOpen&&!this.data.exporting)this.exitJournalSheet('share');},
dismissLibraryTools(){if(this.data.libraryToolsOpen)this.exitJournalSheet('filters');},
exitJournalSheet(which:'share'|'filters'){
  if(this.data.sheetLeaving)return;
  this.setData({sheetLeaving:which});
  this._sheetExit=setTimeout(()=>{
    if(!this._active||this.data.sheetLeaving!==which)return;
    if(which==='share')this.closeShare();else this.closeLibraryTools();
  },185);
},
openLibraryTools(){this.stopSheetExit();this.closePaperAction();this.setData({libraryToolsOpen:true});syncNavigation(this);},
closeLibraryTools(){this.stopSheetExit();this.setData({libraryToolsOpen:false});syncNavigation(this);},
openJournalChoice(e:Touch){
    this.closePaperAction();const field=String(e.currentTarget.dataset.key),d=this.data;
    const sets:Record<string,{title:string;options:string[];selected:number}>={libraryOrder:{title:'手帐排序',options:d.libraryOrders,selected:d.libraryOrder},libraryRatio:{title:'画布比例',options:d.libraryRatios,selected:d.libraryRatio},period:{title:'整理类型',options:d.periods,selected:d.period},purpose:{title:'这次写什么',options:d.purposes,selected:d.purpose},placement:{title:'文字放在哪里',options:d.placements,selected:d.placement},editorRatio:{title:'画布比例',options:d.ratios,selected:d.ratios.indexOf(d.doc?.ratio||'3:4')},editorStyle:{title:'手帐风格',options:d.styles.map(item=>item.name),selected:d.styles.findIndex(item=>item.id===d.doc?.style)}};
    const set=sets[field];if(!set)return;this.setData({filterOpen:true,filterField:field,filterTitle:set.title,filterOptions:set.options,filterSelected:set.selected});syncNavigation(this);
  },
closeJournalChoice(){this.setData({filterOpen:false});syncNavigation(this);},
openCalendar(e:Touch){this.closePaperAction();const target=e.currentTarget.dataset.target==='assets'?'assets':'library';this.setData({calendarOpen:true,calendarTarget:target,calendarFrom:target==='library'?this.data.libraryFrom:this.data.from,calendarTo:target==='library'?this.data.libraryTo:this.data.to});syncNavigation(this);},
closeCalendar(){this.setData({calendarOpen:false});syncNavigation(this);},
libraryChoice(e:Input){const key=String(e.currentTarget.dataset.key);if(key==='libraryOrder'||key==='libraryRatio')this.setData({[key]:Number(e.detail.value)});else if(key==='libraryFrom'||key==='libraryTo')this.setData({[key]:e.detail.value});this.filterLibrary();},
clearLibraryFilters(){this.setData({libraryText:'',libraryFrom:'',libraryTo:'',libraryOrder:0,libraryRatio:0});this.filterLibrary();},
deckChange(e:WechatMiniprogram.CustomEvent<{current:number}>){const index=e.detail.current;if(Number.isInteger(index)&&index>=0&&index<this.data.libraryRows.length&&index!==this.data.deckIndex){this.closePaperAction();this.setData({deckIndex:index});this.projectDeck();}},
deckCard(e:Touch){if(this._paperSuppressTap){this._paperSuppressTap=false;return;}if(this.data.deckSettling||this.data.paperPhase)return;const index=Number(e.currentTarget.dataset.index);if(index!==this.data.deckIndex)this.slideDeck(Math.sign(index-this.data.deckIndex));else this.openDraft(e);},
chooseDeckDot(e:Touch){const index=Number(e.currentTarget.dataset.index);if(this.data.paperPhase||this.data.deckSettling||!Number.isInteger(index)||index<0||index>=this.data.libraryRows.length||index===this.data.deckIndex)return;this.setData({deckIndex:index});this.projectDeck();},
slideDeck(direction:number){
    const next=this.data.deckIndex+direction;if(this.data.deckSettling||next<0||next>=this.data.libraryRows.length)return;
    this.moveDeck(-direction*this.data.deckPitch,true);
    clearTimeout(this._deckSlideTimer);this._deckSlideTimer=setTimeout(()=>{
      if(!this._active||this.data.view!=='home')return;
      this.projectDeck(next,true);
    },220);
  },
settleDeck(){
    this.moveDeck(0,true);clearTimeout(this._deckSlideTimer);
    this._deckSlideTimer=setTimeout(()=>{if(this._active){this.projectDeck(this.data.deckIndex,true);}},220);
  },
deckTouchStart(e:Touch){
    clearTimeout(this._paperHoldTimer);this._paperSuppressTap=false;
    const touch=e.touches[0],id=String(e.currentTarget.dataset.id);
    if(e.touches.length!==1){this.closePaperAction();return;}
    if(!touch||this._trashPending||this.data.deckArrival||(this.data.paperPhase&&this.data.paperPhase!=='armed')||this.data.deckSettling||id!==this.data.libraryRows[this.data.deckIndex]?.id||this.data.busy||this.data.exporting||this.data.shareOpen)return;
    clearTimeout(this._thumbTimer);
    const active=this.data.paperArmedId===id;
    this._paperTouch={x:touch.clientX,y:touch.clientY,lastX:touch.clientX,lastY:touch.clientY,id,active,started:Date.now()};
    if(active){this._paperSuppressTap=true;return;}
    const pending=this._paperTouch;
    this._paperHoldTimer=setTimeout(()=>{if(this._paperTouch===pending&&Math.hypot(pending.lastX-pending.x,pending.lastY-pending.y)<=PAPER_HOLD_SLOP)this.startDeckGesture(e);},PAPER_HOLD_MS);
  },
startDeckGesture(e:Touch){
    const start=this._paperTouch,id=String(e.currentTarget.dataset.id);
    if(!this._active||this.data.view!=='home'||!start||start.id!==id||start.active||Date.now()-start.started<PAPER_HOLD_MS||id!==this.data.libraryRows[this.data.deckIndex]?.id||this.data.busy||this.data.shareOpen)return;
    start.active=true;softHaptic();start.x=start.lastX;start.y=start.lastY;this._paperViewport=wx.getWindowInfo?.().windowHeight||900;
    this._paperSuppressTap=true;this._paperLatest=null;
    this.setData({paperArmedId:id,paperDragStyle:'',paperDragAction:'',paperDragDown:false,paperDragUp:false,paperDragProgress:0,paperFog:0});
    this.setData({paperBirds:paperFlock(),paperVisualId:id,paperPhase:'armed',paperFog:0},()=>this.measurePaperTargets(id));
  },
measurePaperTargets(id:string){
    if(this.data.paperArmedId!==id)return;
    if(typeof wx.createSelectorQuery==='function'){
      // Measure the resting cover before applying the first upward transform.
      wx.createSelectorQuery().select('.library-heading').boundingClientRect()
        .select('.library-shelf-links').boundingClientRect()
        .select('.deck-active .deck-card').boundingClientRect().select('.paper-bin').boundingClientRect().exec(results=>{
          if(this.data.paperArmedId!==id)return;
          const rows=results as Array<WechatMiniprogram.BoundingClientRectCallbackResult|null>,heading=rows[0],controls=rows[1],box=rows[2],bin=rows[3];
          const cloud=paperCloudBounds(this.data.headerHeight,heading?.bottom||0,controls?.bottom||0,box?.top||0,this.data.homeTiny),core=cloud.bottom;
          this._paperCloudBottom=core;
          this.setData({paperCloudTop:cloud.top,paperCloudHeight:cloud.height});
          if(!box)return;
          const window=wx.getWindowInfo(),safe=windowSafeInsets(window).bottom,origin=box.top+box.height*.6;
          this._paperOrigin=origin;this._paperCardHeight=box.height;this._paperCardWidth=box.width;
          this._paperDeleteX=bin?bin.left+bin.width/2-box.left-box.width/2:0;this._paperDeleteY=bin?bin.top+12-origin:window.windowHeight-124-safe-origin;this._paperShareY=core-36-origin;
        });
    }
  },
deckTouchMove(e:Touch){
    const start=this._paperTouch,touch=e.touches[0];if(!start)return;
    if(e.touches.length!==1||!touch){this.closePaperAction();return;}
    start.lastX=touch.clientX;start.lastY=touch.clientY;
    const dx=touch.clientX-start.x,dy=touch.clientY-start.y;
    if(!start.active){
      if(Math.hypot(dx,dy)>PAPER_HOLD_SLOP){clearTimeout(this._paperHoldTimer);this._paperSuppressTap=true;}
      if(Math.abs(dx)>Math.abs(dy)*1.25){
        const edge=dx>0?this.data.deckIndex===0:this.data.deckIndex===this.data.libraryRows.length-1;
        this.moveDeck(Math.max(-this.data.deckPitch,Math.min(this.data.deckPitch,dx*(edge?.22:.85))));
      }
      return;
    }
    const drag=paperDrag(dx,dy,this._paperViewport);if(drag.cancel){this.returnPaper();return;}
    if(drag.down)drag.style=paperDeletePose(drag.progress,this._paperDeleteX,this._paperDeleteY,this._paperCardWidth,this._paperCardHeight);
    // Reserve the final flight for release, even after reaching the gesture threshold.
    const distance=Math.max(100,Math.abs(this._paperShareY));
    // The pose reserves its first 13% for fog. Move the card from the first drag.
    const lift=dy<0 ? .13+.87*Math.min(.96,-dy/distance) : 0;
    const share=paperSharePose(lift,this._paperOrigin,this._paperCardWidth,this._paperCardHeight,this.data.paperCloudTop,this._paperCloudBottom);if(drag.up)drag.style=share.style;if(dy<0&&!drag.up)drag.style='';
    this._paperFog=drag.up?Math.max(share.fog*Math.min(1,-dy/24),Math.min(.35,-dy/120)):0;this._paperLatest=drag;
    if(!this._paperPreviews)this._paperPreviews=previewQueue(()=>{const latest=this._paperLatest;if(latest&&this.data.paperArmedId)this.setData({paperFog:this._paperFog,paperDragStyle:latest.style,paperDragAction:latest.action,paperDragDown:latest.down,paperDragUp:latest.up,paperDragProgress:latest.progress});},20);
    this._paperPreviews.request();
  },
deckTouchEnd(event?:Touch){
    clearTimeout(this._paperHoldTimer);const start=this._paperTouch;
    if(!start?.active){
      this._paperTouch=null;if(!start)return;
      const dx=start.lastX-start.x,dy=start.lastY-start.y,step=dx<0?1:-1,next=this.data.deckIndex+step;
      if(Math.hypot(dx,dy)<=PAPER_HOLD_SLOP){this.projectDeck();return;}
      if(Math.abs(dx)>=Math.max(54,this._deckWidth*.16)&&Math.abs(dx)>Math.abs(dy)*1.3&&next>=0&&next<this.data.libraryRows.length)this.slideDeck(step);
      else this.settleDeck();return;
    }
    // A quick flick can end between native move events. Only armed upward releases
    // can finish from changedTouches. Deletion always requires the full measured drag.
    const end=event?.changedTouches?.[0];
    if(end&&Number.isFinite(end.clientY)&&Number.isFinite(end.clientX)){
      const release=paperDrag(end.clientX-start.x,end.clientY-start.y,this._paperViewport);
      if(release.cancel){this.returnPaper();return;}
      if(release.action==='share'&&this._paperLatest?.action!=='delete')this._paperLatest=release;
      else if(this._paperLatest?.action!==release.action)this._paperLatest=null;
    }
    // Never flush paperDrag's generic release transform over a measured pose.
    this._paperPreviews?.cancel();const action=this._paperLatest?.action||'',id=start.id;this._paperTouch=null;this._paperSuppressTap=true;
    if(action)this.departPaper(id,action);
    else {this._paperLatest=null;this.setData({paperDragStyle:'',paperDragAction:'',paperDragDown:false,paperDragUp:false,paperDragProgress:0,paperFog:0});}
  },
cancelPaper(){if(this._trashPending||this.data.shareOpen||this.data.paperPhase.startsWith('depart-'))return;if(this.data.paperArmedId||this.data.paperPhase)this.returnPaper();else this.closePaperAction();},
departPaper(id:string,action:'share'|'delete'){
    this._paperPreviews?.cancel();const token=++this._paperFlightGeneration;
    this.setData({paperArmedId:'',paperVisualId:id,paperPhase:'depart-'+action,paperFog:action==='share'?1:0,paperDragAction:action,paperDragDown:action==='delete',paperDragStyle:action==='delete'?paperDeletePose(1,this._paperDeleteX,this._paperDeleteY,this._paperCardWidth,this._paperCardHeight,true).replace('opacity:1','opacity:0'):paperSharePose(1,this._paperOrigin,this._paperCardWidth,this._paperCardHeight,this.data.paperCloudTop,this._paperCloudBottom,true).style});
    clearTimeout(this._paperFlightTimer);this._paperFlightTimer=setTimeout(()=>{
      if(!this._active||token!==this._paperFlightGeneration)return;if(this.data.view!=='home'){this.closePaperAction();return;}
      this.setData({paperPhase:'hidden'});const event={currentTarget:{dataset:{id}}} as unknown as Touch;
      if(action==='share')this.shareJournal(event,true);else this.deleteJournal(event,true);
    },360);
  },
returnPaper(){
    this._paperSuppressTap=false;clearTimeout(this._paperFlightTimer);this._paperFlightGeneration++;this._paperTouch=null;this._paperLatest=null;this._paperPreviews?.cancel();
    if(!this.data.paperVisualId){this.closePaperAction();return;}
    this.setData({paperArmedId:'',paperPhase:'returning',paperDragAction:'',paperDragDown:false,paperDragUp:false,paperDragProgress:0,paperFog:0,paperDragStyle:'',deckSettling:false,deckOffset:0});
    this._paperFlightTimer=setTimeout(()=>{if(this._active){this.setData({paperPhase:'',paperVisualId:''});this.scheduleDeckThumbnail();}},340);
  },
closePaperAction(){
    clearTimeout(this._arrivalTimer);if(this.data.deckArrival)this.setData({deckArrival:''});
    clearTimeout(this._paperHoldTimer);clearTimeout(this._deckSlideTimer);clearTimeout(this._paperFlightTimer);this._paperFlightGeneration++;this._paperPreviews?.cancel();this._paperTouch=null;this._paperLatest=null;this._paperSuppressTap=false;
    if(this.data.deckSettling||this.data.deckOffset)this.moveDeck(0);
    if(this.data.paperArmedId||this.data.paperDragStyle||this.data.paperPhase)this.setData({paperArmedId:'',paperVisualId:this.data.shareOpen&&this.data.shareFromGesture&&this.data.view==='home'?this.data.shareId:'',paperPhase:this.data.shareOpen&&this.data.shareFromGesture&&this.data.view==='home'?'hidden':'',paperDragStyle:'',paperDragAction:'',paperDragDown:false,paperDragUp:false,paperDragProgress:0,paperFog:0});
    this.scheduleDeckThumbnail();
  },
closeShare(){this.clearShareBitmap();this.stopSheetExit();this._shareGeneration++;this._shareSnapshot=null;const open=this.data.shareOpen,gesture=this.data.shareFromGesture;if(open)this.setData({shareOpen:false,shareFromGesture:false,sharePreview:null,shareBitmap:'',shareError:'',shareStatus:''});if(gesture||this.data.paperPhase==='hidden')this.returnPaper();syncNavigation(this);},
sharePreviewFailed(){this.clearShareBitmap();this.setData({shareBitmap:'',sharePreviewBusy:false,sharePreviewError:'页面预览暂不可读，可重试。'});},
shareBookOnline(){if(!this.data.shareOpen||this.data.exporting)return;const id=this.data.shareId;this.closeShare();navigate({url:'/journal/network/index?share='+encodeURIComponent(id)});},
shareBookFile(){if(!this.data.shareOpen||this.data.exporting)return;const id=this.data.shareId;this.closeShare();navigate({url:'/journal/received/index?share='+encodeURIComponent(id)});},
sharePdf(){if(!this.data.shareOpen||this.data.exporting)return;const id=this.data.shareId;this.closeShare();navigate({url:'/journal/reader/index?id='+encodeURIComponent(id)+'&export=pdf'});},
chooseShare(e:Touch){const destination=Number(e.currentTarget.dataset.destination);if(this.data.shareOpen&&[0,1,2,3].includes(destination))void this.shareJournalImage(this.data.shareId,destination);},
deckImageFailed(e:Touch){const id=String(e.currentTarget.dataset.doc),partId=String(e.currentTarget.dataset.id),preview=this.data.deckPreviews[id],part=preview?.elements.find(e=>e.id===partId);if(!part?.src)return;const key=id+':'+partId;(this._failedCovers||(this._failedCovers=new Map())).set(key,part.src);this.setData({deckPreviews:{...this.data.deckPreviews,[id]:{...preview,elements:preview.elements.map(e=>e.id===partId?{...e,src:''}:e)}}});},
coverFailed(e:Touch){const id=String(e.currentTarget.dataset.id),row=this.data.libraryRows.find(row=>row.id===id);if(row?.cover&&this._failedCovers?.get(id)!==row.cover){(this._failedCovers||(this._failedCovers=new Map())).set(id,row.cover);this.filterLibrary(false);}},
deleteJournal(e?:Touch,fromGesture=false){
    const id=String(e?.currentTarget?.dataset?.id||this.data.doc?.id||'');if(!id||this.data.busy||this.data.exporting){if(fromGesture)this.returnPaper();return;}this.confirmDeleteJournal(id);
  },
_inspectorTimer:0 as unknown as ReturnType<typeof setTimeout>,
openJournalMore(e:Touch){this.closePaperAction();const id=String(e.currentTarget.dataset.id||this.data.doc?.id||this.data.deckCurrent?.id||'');if(!id)return;this._moreJournalId=id;this.setData({filterOpen:true,filterField:'journalMore',filterTitle:'手帐操作',filterOptions:['分享手帐','重命名','删除手帐'],filterSelected:-1});syncNavigation(this);},
_moreJournalId:'',
noop(){},

  _unsubscribeJournal:null as (()=>void)|null,
  onLoad(){bindTheme(this,true);installAdaptiveSheets(this,()=>this.data.libraryToolsOpen||this.data.shareOpen);this._failedCovers=new Map();this._coverTypeJobs={};this._sessionCovers={};this._documents=[];setTimeout(()=>{if(this._active)retireLargeCovers();},80);this._unsubscribeJournal=subscribeJournalChanges(()=>{if(this._active)this.loadDrafts();});this.resizeEditor();},
  onShow(){expireJournalForwards();bindTheme(this,true);this._active=true;this.closePaperAction();this.resizeEditor();this.setData({view:'home',doc:null,filterOpen:false,calendarOpen:false,libraryToolsOpen:false,exporting:false});this.loadDrafts();selectTab(this,1);if(this.data.shareOpen)void this.renderSharePreview();},
  onHide(){if(this.trimCovers(this.data.deckSlots.map(row=>row.id)))this.setData({deckLetters:this.data.deckLetters,deckThumbnails:this.data.deckThumbnails,deckReady:this.data.deckReady});this.clearShareBitmap();this.stopSheetExit();this._active=false;this._trashRun++;this._trashPending=false;this.clearJournalUndo();this._shareGeneration++;this._thumbGeneration++;this.closePaperAction();clearTimeout(this._thumbTimer);resetSheetDrag(this);this.setData({filterOpen:false,calendarOpen:false,libraryToolsOpen:false,exporting:false});},
  onUnload(){releaseJournalFonts(this);this._active=false;this._unsubscribeJournal?.();this._unsubscribeJournal=null;this.onHide();this.trimCovers();unbindTheme(this);stopAdaptiveSheets(this);},
  onResize(){
    const interrupted=!!this._paperTouch||this._paperSuppressTap;
    if(!this._trashPending&&this.data.paperPhase!=='hidden')this.closePaperAction();
    // Some WebViews finish the pre-resize touch with a tap on the rebuilt card.
    this._paperSuppressTap=interrupted;
    this.resizeEditor();this.projectDeck();fitAdaptiveSheets(this);
  },
  resizeEditor(){const box=layout(),workspace=journalWorkspace(box.width,box.height);this.setData({...workspace,homeHeight:Math.max(0,box.height),homeCompact:!workspace.journalSplit||box.height<560,homeTiny:box.height<340,headerHeight:box.headerHeight});},
  newJournal(){if(this.data.busy||this.data.exporting)return;
    if(!privateSpace()){hub('account');return;}this.closePaperAction();navigate({url:'/journal/editor/index?action=new'});},
  sample(event?:Touch){if(this.data.busy||this.data.exporting)return;this.closePaperAction();navigate({url:'/journal/editor/index?action=sample&count='+(Number(event?.currentTarget.dataset.count)||2)});},
  openDraft(event:Touch){if(this.data.busy||this.data.exporting)return;const id=String(event.currentTarget.dataset.id||'');if(id)navigate({url:'/journal/editor/index?action=open&id='+encodeURIComponent(id)});},
  openReader(event:Touch){if(this.data.busy||this.data.exporting)return;const id=String(event.currentTarget.dataset.id||'');if(id)navigate({url:'/journal/reader/index?id='+encodeURIComponent(id)});},
  resume(){if(this.data.resumeRow)this.openDraft({currentTarget:{dataset:{id:this.data.resumeRow.id}}} as unknown as Touch);},
  back(){if(this.data.shareOpen)this.dismissShare();else if(this.data.libraryToolsOpen)this.dismissLibraryTools();else if(this.data.calendarOpen)this.closeCalendar();else this.closeJournalChoice();},
  backgroundFailed(){this.setData({shareError:'背景预览读取失败。'});},
  shareJournal(event?:Touch,fromGesture=false){
    if(this.data.busy||this.data.exporting){if(fromGesture)this.returnPaper();return;}if(!fromGesture)this.closePaperAction();
    const id=String(event?.currentTarget?.dataset?.id||'');if(!id){if(fromGesture)this.returnPaper();return;}
    try{const doc=readJournals().find(item=>item.id===id);if(!doc)throw new Error('手帐未找到，请重新打开。');this.clearShareBitmap();this._shareGeneration++;this._shareSnapshot=journalContent(doc);this._shareBefore=journalFingerprint(doc);
      const bitmap='',first=journalFirstPage(doc),viewport=wx.getWindowInfo(),ratio=doc.width/doc.height,width=Math.min(82,(viewport.windowWidth-78)*.32,viewport.windowHeight*.108*ratio,88*ratio),height=width/ratio;
      this.setData({paperVisualId:fromGesture?id:'',paperPhase:fromGesture?'hidden':'',shareFromGesture:fromGesture,shareOpen:true,shareId:id,shareTitle:doc.title,shareRatio:doc.ratio,shareBitmap:bitmap,sharePreviewWidth:width,sharePreviewHeight:height,sharePreview:journalThumbnail(first,height),sharePageIndex:0,sharePageIsCover:doc.version===1||journalPages(doc)[0].id===doc.coverPageId,sharePageCount:journalPages(doc).length,shareError:'',shareStatus:''});syncNavigation(this);void this.renderSharePreview();
    }catch(error){this.setData({error:errorText(error)});if(fromGesture)this.returnPaper();}
  },
  async shareJournalImage(id:string,destination:number){
    if(this.data.busy||this.data.exporting||![0,1,2,3].includes(destination))return;
    const generation=this._shareGeneration,revision=sessionRevision();this.setData({exporting:true,shareError:''});
    try{const module=await this.loadJournalShare();if(!this._active||generation!==this._shareGeneration||destination===3&&revision!==sessionRevision())return;this.data.exporting=false;await module.shareImage(this as unknown as import('../../journal/services/shelf-share').ShareHost,id,destination);}
    catch(error){if(this._active&&generation===this._shareGeneration)this.setData({shareError:errorText(error)});}
    finally{if(generation===this._shareGeneration)this.setData({exporting:false});}
  },
  renameJournal(event?:Touch){const id=String(event?.currentTarget?.dataset?.id||''),doc=readJournals().find(item=>item.id===id);if(!doc||this.data.busy)return;showAppModal({title:'手帐名称',editable:true,content:doc.title,placeholderText:'给这份手帐起个名字',success:reply=>{if(!reply.confirm)return;const name=reply.content?.trim();if(!name||Array.from(name).length>80){wx.showToast({title:'名称需为1–80字',icon:'none'});return;}try{const current=readJournals().find(item=>item.id===id);if(!current)return;const before=snapshot(current,''),history=restoreEditorHistory(current);current.title=name;saveJournalState(current,editorHistory([...history.past,before],[],history.selected));this.loadDrafts();}catch(error){this.setData({error:errorText(error)});}}});},
  async confirmDeleteJournal(id:string){
    if(!this._active||this._trashPending||this.data.busy||this.data.exporting||!id)return;
    const held=this.data.paperPhase==='hidden'&&this.data.paperVisualId===id;
    const from=this.data.deckIndex;
    const direction=from+1<this.data.libraryRows.length?'right':'left';
    let removed=false;
    const run=++this._trashRun;this._trashPending=true;
    try{
      const trash=await this.loadJournalTrash();
      if(!this._active||this._trashRun!==run)return;
      const token=trash.prepareJournalTrash(id,'recycle');
      const reply=await showAppModal({title:'删除手帐？',content:'「'+token.title+'」将移入回收站，可稍后恢复。',confirmText:'删除',confirmColor:'#a94e45',cancelText:'取消'});
      if(!reply.confirm||!this._active||this._trashRun!==run)return;
      this._shelfCommitting=true;
      let result;
      try{result=trash.applyJournalTrash(token);}finally{this._shelfCommitting=false;}
      if(!result.trashId)return;
      removed=true;
      this.loadDrafts(direction);
      this._undoSide=direction;
      this.offerJournalUndo(result.trashId);
    }catch(e){if(this._trashRun===run)void showAppModal({title:'删除未完成',content:errorText(e),showCancel:false});}
    finally{
      if(this._trashRun===run){
        this._trashPending=false;
        if(!removed&&held&&this._active&&this.data.paperVisualId===id)this.returnPaper();
      }
    }
  },
  chooseJournalChoice(event:Input){const value=Number(event.detail.value),field=this.data.filterField;this.closeJournalChoice();if(!Number.isInteger(value)||value<0)return;if(field==='journalMore'){const id=this._moreJournalId,tap={currentTarget:{dataset:{id}}} as unknown as Touch;if(value===0)this.shareJournal(tap);else if(value===1)this.renameJournal(tap);else if(value===2)this.deleteJournal(tap);return;}if(field==='libraryOrder'||field==='libraryRatio'){this.setData({[field]:value});this.filterLibrary();}},
  calendarChange(event:WechatMiniprogram.CustomEvent<{from:string;to:string}>){this.setData({libraryFrom:event.detail.from,libraryTo:event.detail.to});this.filterLibrary();this.closeCalendar();},

});
