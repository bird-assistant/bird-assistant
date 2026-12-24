import {spaceStorage} from '../../services/local-space';
import {forwardJournalPage} from '../../services/journal-forward';
import {previewPaper} from '../services/journal-presets';
import {composePage,managedPage,inks} from '../../services/journal-model';
import {cancelLoop,checkLoop,loopData,loopMethods} from '../services/loop-export';
import * as shelfShare from '../services/shelf-share';
import {insertOrnament,ornamentGroups} from '../services/insert-ornament';
import {blankText} from '../services/insert-text';
import {sessionRevision} from '../../services/community';
import {assistantEditorData,assistantEditorMethods,resetAssistant,suspendAssistant,resumeAssistant} from '../services/assistant-editor';
import {confirmStaticMedia,hasJournalClips} from '../services/journal-static';
import {mediaEditorData,mediaEditorMethods,editorClipLabel} from '../services/media-editor';
import {showAppModal} from '../../services/app-dialogs';
import {ProtectedWriteError} from '../../services/protected-local-data';
import {queueReaderDraft} from '../services/journal-reader-draft';
import {JournalStroke,validJournalInk,INK_STROKE_LIMIT} from '../../services/journal-ink';
import {saveJournalRecovery,pendingJournalRecovery} from '../../services/journal-recovery';
import {updateJournalShelf} from '../../services/journal-shelf';
import {notifyJournalChanges} from '../../services/journal-events';
import {nativeOperation} from '../../services/native-deadline';
import {journalFirstPage,journalPages,journalPageDocument} from '../../services/journal-book';
import {saveJournalPngs} from '../services/journal-export';
import {discardJournalOutput,releaseJournalOutput,isJournalQuotaError} from '../../services/journal-output-storage';
import {applyTextStyle,resizeTextStyle,textStyle,textStyleView,textTarget,TextPart} from '../../services/journal-text';
import {loadJournalFont,prepareJournalFonts,releaseJournalFonts} from '../../services/journal-fonts';
import {EditorViewport} from '../../services/editor-viewport';
import {bindTheme,unbindTheme} from '../../services/theme';
import {nativeCallbacks,nativeDeadline} from '../../services/native-deadline';
import {JournalBackground,backgroundProjection,newJournalBackground,transformBackground} from '../../services/journal-background';
import {journalMedia} from '../../services/journal-model';
import {journalBitmap} from '../../services/journal-bitmap';
import {addJournalPage,removeJournalPage,moveJournalPage,setJournalCoverPage,switchJournalPage,journalPageId,JOURNAL_PAGE_LIMIT} from '../../services/journal-book';
import {journalPresetOptions,prepareJournalPreset} from '../services/journal-presets';


import {hexColor} from '../../services/color';
import {elasticDestination,elasticTabStyle,moveElasticTab,clearElasticTabs} from '../../services/elastic-tabs';
import {inspectWritingConnection,writingConnectionName} from '../../services/writing-network';
import {journalFonts,journalDecorations,journalFontFamily,journalLineView,journalSelectableFonts} from '../../services/journal-appearance';
import {resetSheetDrag} from '../../services/sheet-gesture';
import {queuePostDraft} from '../../services/draft-navigation';
import {newPostDraft,savePostDraft,postDraftMediaPaths} from '../../services/post-draft';
import {JOURNAL_CAPTURE,postImage} from '../../services/post-media';
import {readJournalPhotoMetadata,journalMetadataRows,metadataText,JournalPhotoMetadata} from '../../services/journal-metadata';
import {photoPresentation,journalSelection} from '../../services/journal-photo';

import {installAdaptiveSheets,fitAdaptiveSheets,stopAdaptiveSheets} from '../../services/adaptive-sheets';

import {journalThumbnail} from '../../services/journal-thumbnail';
import {acceptPickedMedia} from '../../services/media-import';
import {renderJournal} from '../../services/journal-render';
import { selectTab,syncNavigation } from '../../services/tabs';
import {layout,windowSafeInsets} from '../../services/layout';
import {journalWorkspace,journalEditorPanes,editorChrome} from '../../services/journal-workspace';
import { localRepository, isSampleObservation } from '../../services/repository';
import { errorText } from '../../services/media';
import {preserveJournalImage as persistImage} from '../services/journal-originals';
import {prepareJournalTrash,applyJournalTrash} from '../services/journal-trash';
import { photoCrop } from '../../services/crop';
import { previewQueue } from '../../services/journal-preview';
import {startJournalAi,journalAiAvailable,JournalAiError} from '../../services/journal-ai';
import { teamWritingTransport } from '../../services/writing-network';
import {photoDirections,journalWritingBrief,applyJournalWriting,journalHeading,writingDestinationLabel,WritingDestination,JournalWritingContext} from '../services/journal-writing';

import {editorHistory,restoreEditorHistory,saveJournalState} from '../../services/journal-storage';
import {readWritingHistory,rememberWriting,markWritingApplied,deleteWritingRecord,writingInstructions} from '../../services/writing-history';
import {ratioLock,setRatioLock,resizePhoto,resizeOrnament,isOrnament,pixelValues,RatioLock} from '../../services/journal-resize';
import { papers, paperSource } from '../../services/journal-paper';
import { round2, floor2, numberDraft, parseNumberDraft } from '../../services/numbers';
import { clamp } from '../../services/map-model';
import { getCanvas, exportCanvas } from '../../services/canvas';
import { resetPageScroll } from '../../services/navigation';
import {JournalAsset,JournalDocument,JournalElement,Snapshot,positionJournalText,journalContent,copy,element,elementLabel,fit,focusOffset,makeJournal,compositionName,changeJournalRatio,reflowJournalPhotos,journalFingerprint,readJournals,recordHistory,snapshot,textLayout} from '../../services/journal-model';
const photoMetadataCaches=new WeakMap<object,Map<string,JournalPhotoMetadata>>();
type Touch=WechatMiniprogram.TouchEvent;
type Input=WechatMiniprogram.CustomEvent<{value:string}>;
const samples=Array.from({length:4},(_,i)=>({id:'sample-'+i,src:'/assets/samples/field-'+i+'.png',label:['湖边停留','枝头一瞥','待鉴定','林间相遇'][i],notes:'示例插画',sample:true,selected:true,date:'2026-10-21'}));
function projectElement(e:JournalElement,d:JournalDocument,scale:number,owner?:object) {
  const text=e.type==='text'?textLayout(e,d):null;
  return {...e,edgeRight:(d.width-e.x-e.w)*scale,edgeBottom:(d.height-e.y-e.h)*scale,mediaLabel:editorClipLabel(e),...journalSelection(e,d,scale),...(e.type==='photo'?photoPresentation(e,d,scale):{}),fontFamily:journalFontFamily(e.font),...photoCrop(e,scale),label:elementLabel(e,d),left:e.x/d.width*100,top:e.y/d.height*100,width:e.w/d.width*100,height:e.h/d.height*100,fontPx:e.fontSize*scale,rows:text?text.rows.map(r=>({...r,size:r.size*scale,y:r.y*scale,...journalLineView(r,scale,owner)})):[],overflow:!!text?.overflow};
}

import {journalShelfDefinition} from '../../pages/journal/shelf';
export const TEXT_POSITIONS=['left-of-photos','right-of-photos','before-photos','after-photos','free'];
export function textPositionIndex(value?:string){const index=TEXT_POSITIONS.indexOf(value||'free');return index<0?4:index;}
Page({...journalShelfDefinition,...mediaEditorMethods,...loopMethods,...assistantEditorMethods,
data:{...journalShelfDefinition.data,opacityPercent:100,aiKeyboardInset:0,aiViewport:0,aiAvailable:0,aiKeyboardOpen:false,aiFocused:'',panMode:false,padX:0,padY:0,padHeld:false,aiRevision:'',aiRetry:false,drawScale:1,selectedLayer:-1,setupSubtitle:'',photoTexts:{} as Record<string,{heading?:string;body?:string}>,detailPages:false,setupDetails:0,aiCreation:false,aiScroll:'',aiPagePreview:null as ReturnType<typeof journalThumbnail>|null,setupFont:'',setupInk:'',titleFonts:['','hand','brush','serif','sans'],fontLabels:['随版式','手写笔记','墨韵手书','书页宋体','简洁黑体'],pageInks:['',...inks],inkLabels:['随版式','松绿','赭石','靛蓝'],editorSafeBottom:0,mediaGap:12,ornamentGroups,startingPaper:false,checkingPhotos:false,aiDestination:'new' as WritingDestination,...mediaEditorData,...loopData,...assistantEditorData,bookPages:[] as Array<{id:string;number:number;active:boolean;cover:boolean}>,pagePosition:0,pageCount:1,pageIsCover:true,pageLimit:JOURNAL_PAGE_LIMIT,backgroundPresets:journalPresetOptions('3:4'),presetMatchInk:true,presetBusy:''},
_workspaceRoute:false,_aiBlurSequence:0,_aiRestingHeight:0,
_aiContext:null as JournalWritingContext|null,
loadJournalShare(){return Promise.resolve(shelfShare);},
loadJournalTrash(){return Promise.resolve({prepareJournalTrash,applyJournalTrash});},
_aiSessionRevision:0,_aiHistorySession:0,
queuePreview(){if(!this._previews)this._previews=previewQueue(()=>this.renderPreview());this._previews.request();},
flushPendingPreview(){this._previews?.flush();},
renderPreview(){
    const d=this.data.doc;if(!d)return;const id=this.data.cropDraft?.id||this.data.selectedId,index=d.elements.findIndex(e=>e.id===id);if(index<0)return;
    const original=d.elements[index],e=this.data.cropDraft?.id===id?this.data.cropDraft:original;
    fit({...d,elements:[e]});const rendered=projectElement(e,d,this.data.drawScale,this);
    this.data.renderElements[index]=rendered;
    if(this._editBefore&&original.type==='text'&&!this.data.cropDraft){
      const prefix='renderElements['+index+'].';
      // Native input owns its caret during composition. Do not echo its value into the field.
      this.setData({[prefix+'rows']:rendered.rows,[prefix+'height']:rendered.height,
        [prefix+'overflow']:rendered.overflow,selectedName:rendered.label});
      return;
    }
    const patch:Record<string,unknown>={['renderElements['+index+']']:rendered};
    if(this.data.cropDraft){const scale=Math.min(Math.max(100,this.data.journalSplit?this.data.inspectorWidth-44:this.data.stageWidth-44)/e.w,this.cropHeightLimit()/e.h);patch.cropDraft=e;patch.cropPreview={...photoCrop(e,scale),width:round2(e.w*scale),height:round2(e.h*scale)};}
    else {patch.selected=original;patch.pixels=pixelValues(original);patch.dirty=true;patch.exportPath='';}
    this.setData(patch);
  },
onUnload(){cancelLoop(this);this._aiBlurSequence++;this.clearShareBitmap();this._assetPickToken++;this.clearJournalUndo();this._trashRun++;clearElasticTabs(this);resetAssistant(this);this._mediaPick++;this.closeMedia();releaseJournalFonts(this);this._backgroundPick++;if(this._editorKeyboardListener)wx.offKeyboardHeightChange?.(this._editorKeyboardListener);this._editorKeyboardListener=null;this._editorViewport=null;unbindTheme(this);this.closePalette();this.closePaperAction();this._shareGeneration++;clearTimeout(this._thumbTimer);this._thumbGeneration++;stopAdaptiveSheets(this);this._assetPickToken++;this.selectComponent?.('#journal-speech')?.stopWork?.();this._active=false;clearTimeout(this._autosave);this.finishAdjustment();this.endTextEdit();if(this._saveJob)this.cacheEditorState();void this.persistDraft();this._previews?.cancel();this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;},
scheduleSave(){
    this._revision++;clearTimeout(this._autosave);
    if(this.data.saveStatus!=='更改待保存')this.setData({saveStatus:'更改待保存'});
    this._autosave=setTimeout(()=>{void this.persistDraft();},700);
  },
async persistDraft():Promise<boolean>{
    clearTimeout(this._autosave);
    if(this._saveJob){const ok=await this._saveJob;return ok&&this.data.dirty?this.persistDraft():ok;}
    if(!this.data.doc||!this.data.dirty||this._deletingJournal===this.data.doc.id)return true;
    const document=journalContent(this.data.doc),revision=this._revision,history=this.captureEditorHistory();
    this.setData({saveStatus:'正在保存'});
    this._saveJob=(async()=>{
      try{
        const documents=[document,...history.past.map(step=>step.document),...history.future.map(step=>step.document)],failed:string[]=[];
        for(const value of documents)for(const photo of journalMedia(value)){
          if(photo.persisted||photo.src.startsWith('/assets/')||failed.includes(photo.src))continue;
          const previous=photo.src;
          try{
            const durable=await persistImage(previous);
            for(const doc of documents)for(const image of journalMedia(doc))if(image.src===previous){image.src=durable;image.persisted=true;}
            this.rememberMedia(previous,durable);
          }catch(error){if(isJournalQuotaError(error)||journalMedia(document).some(e=>e.src===previous))throw error;failed.push(previous);}
        }
        if(failed.length){history.past=history.past.filter(step=>!journalMedia(step.document).some(e=>failed.includes(e.src)));history.future=history.future.filter(step=>!journalMedia(step.document).some(e=>failed.includes(e.src)));}
        if(this._savedDocumentId===document.id&&this._savedRevision>revision)return true;
        const saved=saveJournalState(document,history);document.updatedAt=saved.updatedAt;
        if(this.data.doc?.id===document.id){this._savedDocumentId=document.id;this._savedRevision=revision;}
        if(failed.length)this.setData({error:'手帐已保存，部分旧素材未能保留。'});
        if(this.data.doc?.id===document.id&&this._revision===revision){
          this.data.doc.updatedAt=document.updatedAt;
          this.setData({dirty:false,saveStatus:'已自动保存',error:this.data.error.startsWith('自动保存未完成')?'':this.data.error});
        }
        if(!this._workspaceRoute)this.loadDrafts();return true;
      }catch(error){
        if(!(error instanceof ProtectedWriteError)){this.setData({saveStatus:'保存未完成',error:`自动保存失败。${errorText(error)}`});return false;}
        try{const recovered=saveJournalRecovery(document,history);if(this.data.doc?.id===document.id)this.data.doc.updatedAt=recovered.updatedAt;this._savedDocumentId=document.id;this._savedRevision=revision;
          if(this.data.doc?.id===document.id&&this._revision===revision)this.setData({dirty:false,saveStatus:'已保留恢复草稿',error:'保存失败，已暂存恢复草稿，请稍后重试。'});
          updateJournalShelf(recovered);notifyJournalChanges();if(!this._workspaceRoute)this.loadDrafts();return true;
        }catch{this.setData({saveStatus:'保存未完成',error:`自动保存失败。${errorText(error)}`});return false;}
      }
    })();
    const ok=await this._saveJob;this._saveJob=null;
    if(ok&&this.data.dirty&&this._active)this._autosave=setTimeout(()=>{void this.persistDraft();},700);
    return ok;
  },
captureEditorHistory(){
    const pending=this._editBefore,changed=pending&&this.data.doc&&journalFingerprint(pending.document)!==journalFingerprint(this.data.doc);
    return editorHistory(changed?[...this._past,pending!]:this._past,changed?[]:this._future,this.data.selectedId);
  },
cacheEditorState(){
    const d=this.data.doc;if(!d||!this.data.dirty||this._deletingJournal===d.id)return false;
    const history=this.captureEditorHistory(),documents=[d,...history.past.map(step=>step.document),...history.future.map(step=>step.document)];
    if(documents.some(doc=>journalMedia(doc).some(e=>!e.persisted&&!e.src.startsWith('/assets/'))))return false;
    try{const saved=saveJournalState(d,history);this._savedDocumentId=d.id;this._savedRevision=this._revision;this.data.doc!.updatedAt=saved.updatedAt;this.data.dirty=false;this.data.saveStatus='已自动保存';if(this._active)this.setData({dirty:false,saveStatus:'已自动保存'});return true;}
    catch(error){if(error instanceof ProtectedWriteError)try{const recovered=saveJournalRecovery(d,history);this._savedDocumentId=d.id;this._savedRevision=this._revision;this.data.doc!.updatedAt=recovered.updatedAt;this.data.dirty=false;this.data.saveStatus='已保留恢复草稿';updateJournalShelf(recovered);notifyJournalChanges();return true;}catch{/* Retain the unsaved state when neither durable route works. */}this.data.saveStatus='保存未完成';this.data.error=`自动保存失败。${errorText(error)}`;return false;}
  },
restoreEditorSession(document:JournalDocument){
    this._past=[];this._future=[];this._savedRevision=-1;this._savedDocumentId=document.id;
    try{const state=restoreEditorHistory(document);this._past=state.past;this._future=state.future;return {selectedId:document.elements.some(e=>e.id===state.selected)?state.selected:'',error:''};}
    catch(error){return {selectedId:'',error:errorText(error)};}
  },
async checkWritingConnection(){if(this.data.writingProbeBusy)return;const generation=++this._writingProbe;this.setData({writingProbeBusy:true,writingConnection:writingConnectionName(),writingProbeStatus:'正在检查连接配置…'});
    try{const result=await inspectWritingConnection();if(this._active&&generation===this._writingProbe)this.setData({writingProbeStatus:result.name+'配置已就绪 · '+result.textModel+' / '+result.imageModel+'。可生成一次建议验证输出。'});}
    catch(error){if(this._active&&generation===this._writingProbe)this.setData({writingProbeStatus:errorText(error)});}
    finally{if(this._active&&generation===this._writingProbe)this.setData({writingProbeBusy:false});}},
openLayers(){this.finishAdjustment();this.endTextEdit();this.setData({layersOpen:true});},
closeLayers(){this.setData({layersOpen:false});},
editorInputFocus(event:WechatMiniprogram.InputFocus){
    const id=String(event.currentTarget.id||'');if(!id)return;
    this._editorViewport?.focus(wx.getWindowInfo());this._editorInputId=id;
    this.revealEditorInput();
  },
editorInputBlur(){
    this._editorInputId='';this._editorViewport?.blur();
    this.endTextEdit();
  },
editorNumberBlur(event:Input){this.editorInputBlur();this.numberCommit(event);},
revealEditorInput(){
    if(!this._editorInputId||this.data.view!=='editor')return;
    const id=this._editorInputId;this.setData({editorScrollTarget:''},()=>wx.nextTick?.(()=>{
      if(this._active&&this._editorInputId===id)this.setData({editorScrollTarget:id});
    }));
  },
onEditorScroll(e:WechatMiniprogram.CustomEvent<{scrollTop:number}>){this._scrollTop=round2(e.detail.scrollTop);},
onLoad(options?:Record<string,string|undefined>){bindTheme(this,true);resetSheetDrag(this);
    this._editorViewport=new EditorViewport();this._editorViewport.measure(wx.getWindowInfo());
    this._editorKeyboardListener=event=>{
      const win=wx.getWindowInfo(),visible=this._editorViewport?.keyboardChanged(event.height,win)??win.windowHeight;
      if(this._active&&(this.data.ai||this.data.aiKeyboardOpen))this.updateAiKeyboard(visible,win,event.height>0);
      if(this.data.aiCreation&&this.data.aiPagePreview)this.previewDesign();
      if(this.data.view==='editor'&&!this.data.ai&&!this.data.cropOpen&&!this.data.aiHistoryOpen){
        this.setData({editorKeyboardOpen:event.height>0});this.resizeEditor();this.revealEditorInput();
      }
    };
    wx.onKeyboardHeightChange?.(this._editorKeyboardListener);installAdaptiveSheets(this,()=>this.data.libraryToolsOpen||this.data.shareOpen||this.data.ai||this.data.aiHistoryOpen||this.data.cropOpen||this.data.backgroundOpen||this.data.layersOpen||this.data.templateOpen,['prompt']);this._failedPhotos=new Map();this._failedCovers=new Map();this.resizeEditor();if(options){this._workspaceRoute=true;if(options.action==='sample')this.sample({currentTarget:{dataset:{count:options.count}}} as unknown as Touch);else if(options.id){const doc=readJournals().find(d=>d.id===options.id);if(doc)this.openDocument(doc,false);else this.setData({error:'这份手帐已不存在，可返回手帐列表。'});}else this.newJournal();}},
onResize(){if(this.data.aiKeyboardOpen){const win=wx.getWindowInfo();this.updateAiKeyboard(this._editorViewport?.measure(win)??win.windowHeight,win,true);}
    this.panCancel();this.finishAdjustment();if(!this._editorInputId)this.endTextEdit();if(this._drag)this.dragEnd();this.closePaperAction();this.resizeEditor();this.revealEditorInput();this.projectDeck();if(this.data.aiCreation&&this.data.aiPagePreview)this.previewDesign();fitAdaptiveSheets(this);},
resizeEditor(){const box=layout(),window=wx.getWindowInfo(),visible=this._editorViewport?.measure(window)??window.windowHeight;
    const focused={...layout(true),height:Math.max(0,visible-box.headerHeight)},workspace=journalWorkspace(box.width,focused.height);
    const editorFocus=this.data.editorFocus&&workspace.journalSplit&&!!this.data.doc&&this.data.doc.width>this.data.doc.height,editorPaneWidth=editorFocus?box.width:workspace.editorPaneWidth;
    const stageWidth=Math.max(1,Math.min(900,editorPaneWidth-(workspace.editorSplit?48:32)));
    this.setData({...workspace,editorFocus,editorPaneWidth,homeHeight:Math.max(0,box.height),homeCompact:!workspace.journalSplit||box.height<560,homeTiny:box.height<340,
      templateWidth:Math.max(80,Math.min(150,Math.floor(((workspace.journalSplit?workspace.inspectorWidth:box.width)-48)/2-22))),headerHeight:box.headerHeight,
      assetImageHeight:workspace.flowImageHeight,editorSafeBottom:windowSafeInsets(window).bottom,editorHeight:focused.height,editorChromeHeight:editorChrome(focused.height),stageWidth,scale:stageWidth/900});this.refresh();this.projectSetup();if(this.data.backgroundOpen){this._backgroundFrame=null;this.projectBackground();}
  },
onShow(){bindTheme(this,true);this.setData({writingConnection:writingConnectionName(),writingProbeBusy:false});this._active=true;resumeAssistant(this);this.closePaperAction();this.resizeEditor();this.setData({filterOpen:false,calendarOpen:false,libraryToolsOpen:false,exporting:false});if(!this._workspaceRoute||this.data.shareOpen)this.loadDrafts();if(this.data.shareOpen){if(this.data.libraryRows.some(row=>row.id===this.data.shareId)||this.data.doc?.id===this.data.shareId)this.setData({paperVisualId:this.data.shareFromGesture?this.data.shareId:'',paperPhase:this.data.shareFromGesture?'hidden':''});else this.closeShare();}if(!this._workspaceRoute)selectTab(this,1);if(this.data.doc&&this.data.view==='editor')this.prepareTextFonts();if(this.data.shareOpen)void this.renderSharePreview();if(this.data.aiCreation&&this.data.aiPagePreview)this.previewDesign();},
onHide(){cancelLoop(this);
  if(this.data.aiKeyboardOpen||this.data.aiFocused){
    this._aiBlurSequence++;this._editorViewport?.blur();
    this._editorViewport?.keyboardChanged(0,wx.getWindowInfo());
    this.setData({aiFocused:'',aiKeyboardInset:0,aiKeyboardOpen:false});
  }
  this.panCancel();this._startGeneration++;this.setData({startingPaper:false});this.clearShareBitmap();this.stopSheetExit();this.clearJournalUndo();this._trashRun++;this._trashPending=false;clearElasticTabs(this);suspendAssistant(this);this.closeMedia();this.closePalette();this._writingProbe++;this.data.writingProbeBusy=false;resetSheetDrag(this);this.setData({inspectorMotionTab:'',inspectorMotionStyle:'',filterOpen:false,calendarOpen:false,libraryToolsOpen:false,exporting:false});this._shareGeneration++;this.closePaperAction();clearTimeout(this._thumbTimer);this._thumbGeneration++;this._active=false;clearTimeout(this._autosave);this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;this.setData({aiBusy:false});this.finishAdjustment();this.endTextEdit();if(this._saveJob)this.cacheEditorState();void this.persistDraft();this.selectComponent?.('#journal-speech')?.stopWork?.();},
chooseJournalChoice(e:WechatMiniprogram.CustomEvent<{value:number}>){const field=this.data.filterField,value=Number(e.detail.value);if(!Number.isInteger(value)||value<0||value>=this.data.filterOptions.length)return;this.closeJournalChoice();
    if(field==='metadataTarget'){const texts=this.data.doc?.elements.filter(e=>e.type==='text')||[],target=value?texts[value-1]:null;this.setData({metadataTarget:target?.id||'',metadataTargetLabel:target?elementLabel(target,this.data.doc!):'新增文字框'});}
    else if(field==='journalMore'){const event={currentTarget:{dataset:{id:this._moreJournalId}}} as unknown as Touch;this._moreJournalId='';if(value===0)void this.shareJournal(event);else if(value===1)this.renameJournal(event);else if(value===2)this.deleteJournal(event);else if(value===3)this.openPlayback();else if(value===4)void this.readJournalMovie();}
    else if(field==='libraryOrder'||field==='libraryRatio'){this.setData({[field]:value});this.filterLibrary();}
    else if(field==='period')this.setData({period:value});
    else if(field==='purpose'||field==='placement')this.aiChoice({currentTarget:{dataset:{key:field}},detail:{value:String(value)}} as unknown as Input);
    else if(field==='editorRatio')this.applyRatio(this.data.ratios[value]);
    else if(field==='editorStyle'&&this.data.doc){const before=this.before(),d=this.data.doc;d.style=this.data.styles[value].id;d.background=d.style==='minimal'?'#ffffff':d.style==='magazine'?'#eee8da':'#f5efdf';if(managedPage(d)){delete d.backgroundImage;const candidate=copy(d);if(composePage(candidate))Object.assign(d,candidate);else reflowJournalPhotos(d);}else reflowJournalPhotos(d);this.setData({selectedId:'',overview:true});this.commit(before);}
  },
calendarChange(e:WechatMiniprogram.CustomEvent<{from:string;to:string}>){if(this.data.calendarTarget==='library'){this.setData({libraryFrom:e.detail.from,libraryTo:e.detail.to});this.filterLibrary();}else{this.setData({from:e.detail.from,to:e.detail.to});this.syncAssets();}this.closeCalendar();},
shareJournal(e?:Touch,fromGesture=false){
    if(this.data.busy||this.data.exporting){if(fromGesture)this.returnPaper();return;}
    if(!fromGesture)this.closePaperAction();this.finishAdjustment();this.endTextEdit();
    const id=String(e?.currentTarget?.dataset?.id||this.data.doc?.id||'');if(!id){if(fromGesture)this.returnPaper();return;}
    try{
      const doc=this.data.doc?.id===id?journalContent(this.data.doc):readJournals().find(item=>item.id===id);if(!doc){this.setData({error:'手帐未找到，请重新打开。'});if(fromGesture)this.returnPaper();return;}
      this.clearShareBitmap();this._shareGeneration++;this._shareSnapshot=journalContent(doc);this._shareBefore=journalFingerprint(doc);
      const bitmap='',first=journalFirstPage(doc),viewport=wx.getWindowInfo(),ratio=doc.width/doc.height,width=Math.min(82,(viewport.windowWidth-78)*.32,viewport.windowHeight*.108*ratio,88*ratio),height=width/ratio;
      this.setData({...(this.data.view==='home'?{paperVisualId:fromGesture?id:'',paperPhase:fromGesture?'hidden':''}:{}),shareFromGesture:fromGesture,shareOpen:true,shareId:id,shareTitle:doc.title,shareRatio:doc.ratio,shareBitmap:bitmap,sharePreviewWidth:width,sharePreviewHeight:height,sharePreview:journalThumbnail(first,height,this),sharePageIndex:0,sharePageIsCover:doc.version===1||journalPages(doc)[0].id===doc.coverPageId,sharePageCount:journalPages(doc).length,shareError:'',shareStatus:''});syncNavigation(this);void this.renderSharePreview();
    }catch(error){this.setData({error:errorText(error)});if(fromGesture)this.returnPaper();}
  },
async shareJournalImage(id:string,destination:number){
    if(this.data.busy||this.data.exporting||![0,1,2,3].includes(destination)||destination===3&&!this.data.shareOpen)return;
    const revision=sessionRevision(),pageIndex=this.data.sharePageIndex||0;
    const generation=this._shareGeneration,current=()=>generation===this._shareGeneration&&this._active;
    this.setData({exporting:true,shareError:'',shareStatus:'',error:''});let output='',keepOutput=false;
    try{
      if(this.data.doc?.id===id&&this.data.dirty&&!await this.persistDraft())throw new Error('手帐保存尚未完成，请先保存后再分享。');
      if(!current())return;
      const document=readJournals().find(item=>item.id===id);if(!document)throw new Error('手帐未找到，请重新打开。');
      if(this.data.shareOpen&&this._shareBefore!==journalFingerprint(document))throw new Error('手帐内容已更新，请关闭分享后重新预览。');
      if(destination===0){
        const result=await saveJournalPngs(document,this,'#journal-export',{current,progress:(i,total)=>{if(current())this.setData({shareStatus:'正在保存第 '+i+' / '+total+' 页'});}});
        if(current()){this.setData({shareStatus:'已保存全部 '+result.saved+' 页 PNG 到相册。'});wx.showToast({title:'已保存 '+result.saved+' 页',icon:'success'});}return;
      }
      if(hasJournalClips(document)&&!await confirmStaticMedia(document)||!current())return;
      output=await journalBitmap(this,'#journal-export',journalPageDocument(document,journalPages(document)[this.data.sharePageIndex||0]?.id));if(!current())return;
      if(destination===3){
        if(!this.data.shareOpen||pageIndex!==(this.data.sharePageIndex||0)||!journalPages(document)[pageIndex])return;
        forwardJournalPage({revision,path:output,title:document.title.slice(0,80)+' · 第 '+(pageIndex+1)+' 页'});
        output='';return;
      }
      if(destination===1){
        const draft=newPostDraft();draft.title=document.title;draft.images=[{...postImage(output,'journal',document.title+' · 第 '+((this.data.sharePageIndex||0)+1)+' 页',document.id),journalPage:(this.data.sharePageIndex||0)+1,journalCapturedAt:document.updatedAt,journalRenderer:JOURNAL_CAPTURE}];
        keepOutput=true;const saved=await savePostDraft(draft);keepOutput=saved.images.some(item=>item.path===output)||postDraftMediaPaths().includes(output);if(!current())return;queuePostDraft(saved.id!);
        wx.switchTab({url:'/pages/community/index',fail:()=>{if(this._active)this.setData({error:'所选手帐页已放入帖子草稿，可从讨论页草稿箱继续。'});}});
      }else if(typeof wx.showShareImageMenu==='function')await nativeOperation<void>((resolve,reject)=>wx.showShareImageMenu({path:output,needShowEntrance:false,success:()=>resolve(),fail:reject}),'图片分享未完成，请重试。','journal-image-share');
      else throw new Error('当前微信版本暂不支持图片分享菜单，可先保存到相册。');
      if(current())this.setData({shareStatus:destination===1?'所选页已加入帖子草稿，可继续分享。':'已返回，可继续选择分享方式。'});
    }catch(error){if(current())this.setData(/cancel/i.test(String((error as {errMsg?:string})?.errMsg||''))?{shareStatus:'已取消，可继续选择分享方式。'}:{shareError:error instanceof Error?error.message:'分享失败。'});}
    finally{if(output){if(keepOutput)releaseJournalOutput(output);else discardJournalOutput(output);}if(this._active){this.setData({exporting:false});syncNavigation(this);}else this.data.exporting=false;}
  },
deleteJournal(e?:Touch,fromGesture=false){
    const id=String(e?.currentTarget?.dataset?.id||this.data.doc?.id||''),doc=this.data.doc?.id===id?this.data.doc:readJournals().find(item=>item.id===id);
    if(!doc||this.data.busy||this.data.exporting){if(fromGesture)this.returnPaper();return;}
    const request=++this._trashRun;
    showAppModal({title:'删除手帐？',content:'「'+doc.title+'」将移入回收站，可稍后恢复。',confirmText:'删除',confirmColor:'#a65e40',success:reply=>{if(this._trashRun!==request||!this._active)return;if(reply.confirm)void this.confirmDeleteJournal(id);else if(fromGesture)this.returnPaper();},fail:()=>{if(fromGesture)this.returnPaper();}});
  },
async confirmDeleteJournal(id:string){
    if(this.data.busy||this.data.exporting||!id)return;const request=++this._trashRun;this._deletingJournal=id;this.setData({busy:true});
    try{
      const index=this.data.libraryRows.findIndex(row=>row.id===id),arrival=index>=0&&index<this.data.libraryRows.length-1?'right':'left';
      const active=this.data.doc?.id===id;if(active){clearTimeout(this._autosave);this.closeAi();this._assetPickToken++;}
      if(active&&this.data.dirty){this._deletingJournal='';this.finishAdjustment();this.endTextEdit();if(!await this.persistDraft())throw Error('素材与最新编辑尚未保存，原稿未移到回收站。');this._deletingJournal=id;}
      if(this._saveJob)await this._saveJob;
      if(request!==this._trashRun||!this._active)return;
      const removed=applyJournalTrash(prepareJournalTrash(id,'recycle'));
      if(removed.trashId&&this._active)this.offerJournalUndo(removed.trashId);
      if(this.data.doc?.id===id){this._past=[];this._future=[];this._editBefore=null;this._adjustment=null;this._drag=null;this._catalog=[];this._previews?.cancel();this.setData({doc:null,view:'home',deckReady:{},headerTitle:'羽迹',dirty:false,selectedId:'',selected:null,renderElements:[],labels:[],canUndo:false,canRedo:false,ai:false,aiSuggestion:null,aiHistory:[],aiPhotos:[],prompt:'',templateOptions:[],layersOpen:false,cropOpen:false,cropDraft:null,templateOpen:false,exportPath:'',saveStatus:'',error:''});}
      this.loadDrafts();this.setData({deckArrival:arrival});clearTimeout(this._paperFlightTimer);this._paperFlightTimer=setTimeout(()=>{if(this._active)this.setData({deckArrival:''});},360);this.setData({error:''});wx.showToast({title:'已移到回收站',icon:'success'});
    }catch(error){this.setData({error:'手帐未移到回收站。'+errorText(error)});this.returnPaper();}
    finally{this._deletingJournal='';this.setData({busy:false});}
  },
canOpenAnother(then?:()=>void){
    if(this.data.busy||this.data.exporting)return false;
    if(this.data.doc&&this.data.dirty){void this.persistDraft().then(ok=>{if(ok)then?.();});return false;}
    return true;
  },
newJournal(){if(!this.canOpenAnother(()=>this.newJournal()))return;this._pickedOrder=[];this._hiddenAssets=[];this._catalog=[];this.setData({checkingPhotos:false,title:'',setupSubtitle:'',photoTexts:{},detailPages:false,view:'picker',headerTitle:'选择素材',assets:[],chosen:0,source:'observations',error:''});this.loadAssets();resetPageScroll(this);},
sample(e?:Touch){if(!this.canOpenAnother(()=>this.sample(e)))return;this._pickedOrder=[];this._hiddenAssets=[];const count=Number(e?.currentTarget.dataset.count)||4;this._catalog=copy(samples).map((a,i)=>({...a,source:'sample',selected:i<count}));this.setData({title:'',setupSubtitle:'',photoTexts:{},detailPages:false,view:'picker',headerTitle:'选择素材',source:'sample',error:''});this.syncAssets();resetPageScroll(this);},
_pickedOrder:[] as string[],_hiddenAssets:[] as string[],
selectedAssets(){const rows=this._catalog.filter(a=>a.selected),ids=new Set(rows.map(a=>a.id));this._pickedOrder=this._pickedOrder.filter(id=>ids.has(id));for(const a of rows)if(!this._pickedOrder.includes(a.id))this._pickedOrder.push(a.id);return this._pickedOrder.map(id=>rows.find(a=>a.id===id)!);},
syncAssets(){const favorites=this.data.source==='collection'?(spaceStorage.getStorageSync('bird-assistant.favorites.v1')||[]):[],d=this.data;this.setData({assets:this._catalog.filter(a=>(d.source==='collection'?favorites.includes(a.id):a.source===d.source)&&(!a.date?d.unknown:(!d.from||a.date>=d.from)&&(!d.to||a.date<=d.to))).map(a=>({...a,shapeLabel:a.width&&a.height?(Math.abs(a.width/a.height-1)<.03?'方形':a.width>a.height?'横幅':'竖幅')+' · '+a.width+'×'+a.height:'尺寸待确认'})),chosen:this.selectedAssets().length,picked:this.selectedAssets()});},
date(e:Input){const key=String(e.currentTarget.dataset.key);if(key==='from'||key==='to'){this.setData({[key]:e.detail.value});this.syncAssets();}},
clearDates(){this.setData({from:'',to:''});this.syncAssets();},
unknown(){this.setData({unknown:!this.data.unknown});this.syncAssets();},
clearSelection(){this._pickedOrder=[];for(const a of this._catalog)a.selected=false;this.syncAssets();},
reorder(e:Touch){if(this.data.checkingPhotos)return;const picked=this.selectedAssets(),delta=Number(e.currentTarget.dataset.delta),i=picked.findIndex(a=>a.id===e.currentTarget.dataset.id),j=i+delta;if(![-1,1].includes(delta)||i<0||j<0||j>=picked.length)return;const previous=this._pickedOrder[i];this._pickedOrder[i]=this._pickedOrder[j];this._pickedOrder[j]=previous;this.syncAssets();},
removeAsset(e:Touch){if(this.data.checkingPhotos)return;const id=String(e.currentTarget.dataset.id);if(!this._catalog.some(a=>a.id===id))return;this._hiddenAssets.push(id);this._catalog=this._catalog.filter(a=>a.id!==id);this.syncAssets();},
period(e:Input){this.setData({period:Number(e.detail.value)});},
photoText(e:Input){
 const {id,part}=e.currentTarget.dataset,a=this.data.assets.find(p=>p.id===id);
 if(!a||!['heading','body'].includes(part))return;
 const texts=this.data.photoTexts;
 this.setData({photoTexts:{...texts,[a.id]:{...texts[a.id],[part]:e.detail.value}}});
 if(part==='heading'||this.data.startingPaper)this.projectSetup();
},
subtitle(e:Input){this.setData({setupSubtitle:e.detail.value});this.projectSetup();},
details(){this.setData({detailPages:!this.data.detailPages});this.projectSetup();},
notes(){this.setData({includeNotes:!this.data.includeNotes});this.projectSetup();},
loadAssets(){try{const records=localRepository().list().filter(r=>!r.mediaKind||r.mediaKind==='photo');for(const r of records)if(!this._hiddenAssets.includes(r.id)&&!this._catalog.some(a=>a.id===r.id))this._catalog.push({id:r.id,src:r.imagePath,label:r.birdName,notes:r.notes,sample:isSampleObservation(r),selected:false,persisted:true,source:'observations',date:r.observedDate||undefined});this.syncAssets();}catch(e){this.setData({error:errorText(e)});}},
source(e:Touch){const source=String(e.currentTarget.dataset.id);this.setData({source});if(source==='sample'&&!this._catalog.some(a=>a.source==='sample'))this._catalog.push(...copy(samples).filter(a=>!this._hiddenAssets.includes(a.id)).map(a=>({...a,source:'sample',selected:false})));if(source==='observations'||source==='collection')this.loadAssets();else this.syncAssets();},
importPhotos(){
    if(this.data.checkingPhotos)return;const count=6-this.data.chosen;if(count<1){wx.showToast({title:'每页先选最多 6 张，可先取消一张',icon:'none'});return;}
    const token=++this._assetPickToken,catalog=this._catalog;
    nativeCallbacks(wx.chooseImage,{count,sizeType:['original'],sourceType:['album'],success:async r=>{
      const active=()=>token===this._assetPickToken&&catalog===this._catalog&&this.data.view==='picker';
      try{const files=await acceptPickedMedia(r.tempFilePaths.map(path=>({path,kind:'photo' as const})),active);if(!active()||!files.length)return;
      const metadata=await Promise.all(files.map(file=>readJournalPhotoMetadata(file.path)));if(!active())return;
      const start=this._catalog.filter(a=>a.source==='album').length;
      this._catalog.push(...files.map((file,i)=>({id:'album-'+Date.now()+'-'+(start+i),src:file.path,label:'片段 '+(start+i+1),notes:'',sample:false,selected:true,source:'album',photoMetadata:metadata[i],date:metadata[i].extracted.capturedAt?.slice(0,10)})));this.setData({source:'album',error:''});this.syncAssets();}catch(error){if(active())this.setData({error:`照片导入失败。${errorText(error)}`});}
    },fail:e=>{if(token===this._assetPickToken&&!/cancel/i.test(e.errMsg))this.setData({error:'照片选择失败。'});}},'media-picker');
  },
previewAsset(e:Touch){
 const a=this._catalog.find(a=>a.id===e.currentTarget.dataset.id);if(!a||a.unavailable)return;
 wx.previewImage({current:a.src,urls:[a.src],fail:()=>this.setData({error:'无法预览这张照片，请检查本机原图。'})});
},
assetFailed(e:WechatMiniprogram.CustomEvent){
 const a=this._catalog.find(a=>a.id===e.currentTarget.dataset.id);if(!a||this.data.view!=='picker')return;
 a.unavailable=true;a.selected=false;this.syncAssets();this.setData({error:'有照片读取失败，请重试或换一张。'});
},
chooseAsset(e:Touch){if(this.data.checkingPhotos)return;const a=this._catalog.find(a=>a.id===e.currentTarget.dataset.id);if(a){if(a.unavailable){a.unavailable=false;this.setData({error:''});this.syncAssets();return;}if(!a.selected&&this.data.chosen>=6){wx.showToast({title:'每页先选最多 6 张，可先取消一张',icon:'none'});return;}a.selected=!a.selected;}this.syncAssets();},
async next(){
 if(this.data.checkingPhotos||!this.data.chosen||this.data.from&&this.data.to&&this.data.from>this.data.to)return;
 const picked=this.selectedAssets();if(!picked.length)return;
 const missing=picked.filter(a=>!a.sample&&(!a.width||!a.height||a.unavailable));
 if(missing.length){
  const token=++this._assetPickToken,catalog=this._catalog;this.setData({checkingPhotos:true,error:''});
  const results=await Promise.all(missing.map(async a=>{
   try{
    const info=await nativeDeadline<WechatMiniprogram.GetImageInfoSuccessCallbackResult>((resolve,reject)=>wx.getImageInfo({src:a.src,success:resolve,fail:reject}),6000,'读取照片尺寸超时','journal-photo-shape');
    return info.width>0&&info.height>0?info:null;
   }catch{return null;}
  }));
  if(token!==this._assetPickToken||catalog!==this._catalog)return;
  this.setData({checkingPhotos:false});
  if(this.data.view!=='picker'||picked.length!==this.data.chosen||picked.some(a=>!a.selected))return;
  for(let i=0;i<missing.length;i++){
   const info=results[i],a=missing[i];
   if(info){a.width=info.width;a.height=info.height;}
   else if(!a.width||!a.height){this.setData({error:'无法读取照片尺寸，请重试或换一张。'});return;}
  }
 }
 this.setData({view:'setup',headerTitle:'风格与比例',assets:this.selectedAssets(),error:''});this.projectSetup();resetPageScroll(this);
},
setting(e:Touch){const key=String(e.currentTarget.dataset.key);if(['ratio','style','setupFont','setupInk'].includes(key))this.setData({[key]:String(e.currentTarget.dataset.id)});this.projectSetup();},
title(e:Input){this.setData({title:e.detail.value});this.projectSetup();},
_startGeneration:0,
starterDocument(preview=false){
    const {style,ratio,title,includeNotes,setupFont:font,setupInk:ink,setupSubtitle,detailPages}=this.data;
    const photos=this.selectedAssets().map(a=>{
      const row=detailPages?this.data.photoTexts[a.id]:null;
      const label=row?.heading?.trim()||(a.source==='album'?a.date||'':a.label);
      return {...a,label,notes:row?.body||(includeNotes?a.notes:'')};
    }),notes=photos.some(a=>a.notes?.trim());
    const separate=detailPages||notes&&photos.some(a=>/\n/.test(a.notes||'')||(a.notes||'').length>(photos.length>4?18:40));
    if(preview)this.data.setupDetails=separate?photos.length:0;
    const page=(items:JournalAsset[],name:string,body:string,withNotes:boolean)=>{
      const original=makeJournal(items,name,ratio,style,1,withNotes),d=copy(original);
      if(body){original.elements[1].text=body;original.elements[1].maxLines=3;}
      if(setupSubtitle.trim())original.elements[0].text=setupSubtitle.trim();
      if(!composePage(d,{font,ink},true))return fit(original);
      if(setupSubtitle.trim())d.elements[0].text=setupSubtitle.trim();
      d.elements[1].text=body;
      if((!body&&!setupSubtitle.trim())||composePage(d,{font,ink}))return d;
      return fit(original);
    };
    const d=page(photos,title||'我的观鸟手帐','',!!notes&&!separate);
    if(!preview&&separate&&photos.length&&photos.length<JOURNAL_PAGE_LIMIT){
      const pages=journalPages(d);
      for(const a of photos){
        const text=a.notes||'';
        const inner=page([{...a,label:''}],a.label||title||'观察记录',text,false);
        inner.elements=inner.elements.filter(e=>!e.photoId);
        pages.push(journalPages(inner)[0]);
      }
      Object.assign(d,{version:2,pages,activePageId:pages[0].id,coverPageId:pages[0].id});
    }
    return d;
},
starterPaper(){
    const photos=this.data.assets||[];
    const id=this.data.style!=='nature'?'':(!photos.length||photos.length===2)?'coastal-tide':photos.length>2?'wetland-mist':this.data.ratio==='4:3'?'mountain-mist':'pine-frost';
    return journalPresetOptions(this.data.ratio).find(p=>p.id===id);
},
projectSetup(){if(this.data.view!=='setup')return;const document=this.starterDocument(true),split=this.data.journalSplit,compact=this.data.flowHeight<400;
    const preset=this.starterPaper();
    if(preset){document.paper='plain';document.backgroundImage={...newJournalBackground(preset.thumb,document.width,document.height),textureOpacity:0};}
    const setupStageHeight=split?this.data.flowHeight:Math.min(370,this.data.flowHeight*.43),paneWidth=split?this.data.journalWindowWidth-Math.max(280,this.data.journalWindowWidth/3):this.data.journalWindowWidth;
    const width=Math.max(1,Math.min(paneWidth-48,480)),height=Math.max(1,Math.min(setupStageHeight-(compact?24:48),width*document.height/document.width));
    this.setData({setupDetails:this.data.setupDetails,setupStageHeight,setupCompact:compact,setupPreview:journalThumbnail(document,height,this)});
    const current=()=>this._active&&this.data.view==='setup'&&this.data.setupPreview?.id===document.id;
    const repaint=()=>{if(current())this.setData({setupPreview:journalThumbnail(document,height,this)});};
    void prepareJournalFonts(document,'webview',this).then(ok=>{if(ok)repaint();});
    if(preset)void previewPaper(preset).then(src=>{
      if(current()&&document.backgroundImage){document.backgroundImage.src=src;repaint();}
    }).catch(()=>{/* The bundled thumbnail stays visible while offline. */});
},
inspector(e:Touch){this.finishAdjustment();this.endTextEdit();const tabs=['page','element','decor','ink'],tab=String(e.currentTarget.dataset.id),from=tabs.indexOf(this.data.inspectorTab),to=tabs.indexOf(tab);if(to<0||from===to)return;this.setData({editorScrollTarget:'',inspectorTab:tab,inspectorMotionTab:tab,inspectorMotionStyle:elasticDestination(this,'inspectorMotionStyle',from,to,4),...(tab==='ink'?{selectedId:'',selected:null,backgroundSelected:false,overview:true,focusX:0,focusY:0}:{} )});if(tab==='ink'||from===3)this.refresh();wx.nextTick?.(()=>{if(this._active&&this.data.inspectorTab===tab&&!this._editorInputId)this.setData({editorScrollTarget:'inspector-start'});});},
openJournalStorage(){this.closeLibraryTools();wx.navigateTo({url:'/journal/storage/index'});},
openJournalMore(e:Touch){this.closePaperAction();const id=String(e.currentTarget.dataset.id||this.data.doc?.id||this.data.deckCurrent?.id||'');if(!id)return;this._moreJournalId=id;this.setData({filterOpen:true,filterField:'journalMore',filterTitle:'手帐操作',filterOptions:['分享手帐','重命名','删除手帐',...(this.data.view==='editor'&&this.data.doc?.id===id?['配乐与播放','制作整本视频']:[])],filterSelected:-1});syncNavigation(this);},
async generate(){
    if(this.data.startingPaper)return;
    this.setData({error:''});
    const doc=this.starterDocument();
    if(journalPages(doc).some(p=>p.elements.some(e=>e.type==='text'&&textLayout(e,doc).overflow))){
      this.setData({error:'这一页的文字放不下。请减少换行、缩短标题或使用分图笔记。'});return;
    }
    doc.period=this.data.periods[this.data.period];
    const preset=this.starterPaper(),snapshot=this.data.setupPreview?.id,run=++this._startGeneration;
    let fallback=false;
    if(preset&&this.data.view==='setup'){
      this.setData({startingPaper:true});
      try{
        const paper=await prepareJournalPreset(preset.id,doc.ratio);
        doc.backgroundImage={...paper,textureOpacity:0};doc.paper='plain';
      }catch(e){
        fallback=true;
        if(isJournalQuotaError(e))doc.backgroundImage={...newJournalBackground(preset.thumb,doc.width,doc.height,true),textureOpacity:0};
      }
      finally{if(run===this._startGeneration)this.setData({startingPaper:false});}
      if(!this._active||this.data.view!=='setup'||snapshot!==this.data.setupPreview?.id||run!==this._startGeneration)return;
    }
    if(doc.version===2)doc.pages![0]=journalPages(doc)[0];
    this.openDocument(doc,true);
    if(fallback)this.setData({error:doc.backgroundImage?'本机空间不足，已用内置预览纸。腾出空间后重选可恢复高清纸笺。':'纸笺加载失败，可在页面背景重选。'});
    return doc.id;
},
async generateFromPhotos(){
    const photos=this.selectedAssets();
    if(!photos.length||photos.length>4){this.setData({error:'根据照片生成手帐，请先选 1–4 张照片。'});return;}
    if(photos.some(a=>a.sample)){this.setData({error:'请使用自己的照片生成手帐。'});return;}
    if(this.data.startingPaper)return;
    const run=this._startGeneration+1,id=await this.generate();
    if(!id||!this._active||this._startGeneration!==run||this.data.doc?.id!==id||this.data.view!=='editor')return;
    this.openAi();
    this.setData({aiCreation:true,aiRetry:false,purpose:3,placement:2,aiDestination:'overview',aiIncludeTitle:true,aiIncludeCaptions:true,aiTargetLabel:'更新页首概述及照片说明 · 手帐名称不变',prompt:''});
  },
openDraft(e:Touch){if(!this.canOpenAnother(()=>this.openDraft(e)))return;const doc=readJournals().find(d=>d.id===e.currentTarget.dataset.id);if(doc)this.openDocument(copy(doc),false);},
assetLoaded(e:WechatMiniprogram.CustomEvent<{width:number;height:number}>){const a=this._catalog.find(a=>a.id===e.currentTarget.dataset.id);if(a&&e.detail.width>0&&e.detail.height>0&&(a.width!==e.detail.width||a.height!==e.detail.height)){a.width=e.detail.width;a.height=e.detail.height;if(this.data.view==='picker')this.syncAssets();}},
openDocument(doc:JournalDocument,dirty:boolean){resetAssistant(this);this.cancelBackground();clearTimeout(this._autosave);if(!dirty&&spaceStorage.setStorageSync){try{spaceStorage.setStorageSync('bird-assistant.journal.last.v1',doc.id);}catch{/* draft data remains independently readable */}}this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;this._aiContext=null;const state=dirty?{selectedId:'',error:''}:this.restoreEditorSession(doc);if(dirty){this._past=[];this._future=[];this._savedRevision=-1;this._savedDocumentId=doc.id;}this._editBefore=null;this._adjustment=null;this._scrollTop=0;this.setData({doc:journalContent(doc),view:'editor',headerTitle:'编辑手帐',editorFocus:false,selectedId:state.selectedId,inspectorTab:state.selectedId?'element':'page',backgroundSelected:false,dirty,ai:false,aiBusy:false,aiSuggestion:null,aiHistoryOpen:false,aiHistory:[],layersOpen:false,overview:true,focusX:0,focusY:0,cropOpen:false,cropDraft:null,numberEditing:'',numberDrafts:{},exportPath:'',error:state.error,saveStatus:dirty?'更改待保存':'已自动保存'});resetPageScroll(this);this.resizeEditor();this.prepareTextFonts();if(dirty)this.scheduleSave();},
refresh(){checkLoop(this);this._previews?.cancel();const d=this.data.doc;if(!d)return;fit(d);const selected=d.elements.find(e=>e.id===this.data.selectedId)||null,scale=this.data.scale;
    const active=journalPageId(d),pages=d.version===2?d.pages!:[{id:active}],bookPages=pages.map((p,i)=>({id:p.id,number:i+1,active:p.id===active,cover:d.version===1||p.id===d.coverPageId}));
    this.updateBookTracks(pages.length);this.setData({playbackPageId:this.data.doc?journalPageId(this.data.doc):'',bookPages,pagePosition:bookPages.findIndex(p=>p.active),pageCount:pages.length,pageIsCover:d.version===1||active===d.coverPageId,backgroundPresets:journalPresetOptions(d.ratio)});
    const editorHeight=this.data.editorHeight||layout(true).height,{stageHeight,controlsHeight,mediaGap}=journalEditorPanes(editorHeight,d.height*scale,this.data.editorSplit,false,this.data.editorSafeBottom),showAll=this.data.overview||this.data.inspectorTab==='ink';
    // Selection, history and property edits must not move the viewport.
    // Render at the displayed scale so the native ink layer and touch coordinates agree.
    const drawScale=showAll?Math.min(scale,stageHeight/d.height):scale*1.32;
    const maxX=Math.max(0,d.width*drawScale-this.data.stageWidth),maxY=Math.max(0,d.height*drawScale-stageHeight);
    const center=this._centerPaper;
    this._centerPaper=false;
    const focusX=showAll?0:clamp(center?(selected?(selected.x+selected.w/2)*drawScale-this.data.stageWidth/2:maxX/2):this.data.focusX,0,maxX);
    const focusY=showAll?0:clamp(center?(selected?focusOffset(selected,drawScale,d.height,stageHeight):maxY/2):this.data.focusY,0,maxY);
    const renderElements=d.elements.map(original=>{
      const e=this.data.cropDraft?.id===original.id?{...original,...this.data.cropDraft}:original;
      return {...projectElement(e,d,drawScale,this),unreadable:this._failedPhotos?.get(e.id)===e.src};
    });
    const crop=this.data.cropDraft,cropScale=crop?Math.min(Math.max(100,this.data.journalSplit?this.data.inspectorWidth-44:this.data.stageWidth-44)/crop.w,this.cropHeightLimit()/crop.h):1;
    const cropPreview=crop?{...photoCrop(crop,cropScale),width:round2(crop.w*cropScale),height:round2(crop.h*cropScale)}:null;
    const shownHeight=d.height*drawScale;
    this.setData({panMode:this.data.panMode&&!showAll&&(maxX>0||maxY>0),selectedLayer:selected?d.elements.indexOf(selected):-1,selectionPaused:!!this._drag||!!this._adjustment,textFormat:textStyleView(selected||undefined,this.data.textPart),metadataRows:selected?.type==='photo'?journalMetadataRows(this.currentPhotoMetadata(selected),selected.photoDimensionsKnown?selected.iw:0,selected.photoDimensionsKnown?selected.ih:0).map(row=>({...row,chosen:this.data.metadataKeys.includes(row.key)})):[],pixels:pixelValues(selected),ratioMode:selected?ratioLock(selected):'current',paperSource:paperSource(d.paper),drawScale,backgroundLayer:backgroundProjection(d,drawScale),doc:d,composition:compositionName(d),renderElements,selected,opacityPercent:Math.round((selected?.opacity??1)*100),selectedName:selected?elementLabel(selected,d):this.data.backgroundSelected?'背景':'',cropPreview,labels:d.elements.map(e=>({id:e.id,label:elementLabel(e,d)})),canUndo:!!this._past.length,canRedo:!!this._future.length,docHeight:d.height*drawScale,stageHeight,controlsHeight,mediaGap,maxWidth:floor2(selected?.ornamentRatioLocked?Math.min(d.width,d.height*(selected.ornamentOriginalRatio||1)):d.width-(selected?.x||0)),maxHeight:floor2(selected?.ornamentRatioLocked?Math.min(d.height,d.width/(selected.ornamentOriginalRatio||1)):d.height-(selected?.y||0)),paperScale:1,paperLeft:Math.max(0,(this.data.stageWidth-d.width*drawScale)/2),canvasWidth:Math.max(this.data.stageWidth,d.width*drawScale),focusX,focusY,shownHeight});if(!this._layoutOptionMotion)this.resetLayoutOptions();
  },
_layoutOptionMotion:false,
resetLayoutOptions(){clearElasticTabs(this,'textPositionIndicatorStyle');clearElasticTabs(this,'textAlignIndicatorStyle');const position=textPositionIndex(this.data.selected?.flowPosition),align=Math.max(0,['left','center','right'].indexOf(this.data.textFormat?.textAlign||'left'));this.setData({textPositionIndicatorStyle:elasticTabStyle(position,position,5,true),textAlignIndicatorStyle:elasticTabStyle(align,align,3,true)});},
moveLayoutOption(field:string,from:number,to:number,count:number,apply:()=>void){this._layoutOptionMotion=true;try{moveElasticTab(this,field,from,to,count);apply();}finally{this._layoutOptionMotion=false;}},
before(){this.finishAdjustment();this.endTextEdit();return snapshot(this.data.doc!,this.data.selectedId);},
updateBookTracks(_count:number){
    if(typeof wx.createSelectorQuery!=='function'||typeof wx.nextTick!=='function')return;
    wx.nextTick(()=>{if(!this._active)return;const query=wx.createSelectorQuery().in(this),viewportQuery=query.select('.book-page-strip');if(typeof viewportQuery.boundingClientRect!=='function')return;
      viewportQuery.boundingClientRect().select('.book-page-row').boundingClientRect().exec(boxes=>{
        if(!this._active)return;const viewport=boxes[0],content=boxes[1];if(!viewport||!content)return;
        const bookPageOverflow=content.width>viewport.width+1;if(bookPageOverflow!==this.data.bookPageOverflow)this.setData({bookPageOverflow});
      });
    });
  },
removePage(e:Touch){
    const d=this.data.doc,id=String(e.currentTarget.dataset.id||'');if(!d||this.data.pageCount<=1||this.data.busy||this.data.exporting||this.data.aiBusy)return;
    const docId=d.id,page=journalPages(d).find(p=>p.id===id);if(!page)return;
    showAppModal({title:'删除这一页？',content:'删除后可用撤销恢复，重做也会保留。',confirmText:'删除',confirmColor:'#a14d44',success:reply=>{if(reply.confirm&&this.data.doc?.id===docId&&journalPages(this.data.doc).some(p=>p.id===id))this.applyPageChange('remove',id);}});
  },
async openJournalSync(){if(!this.data.shareOpen||this.data.exporting||!this.data.doc)return;const id=this.data.shareId;if(this.data.dirty&&!await this.persistDraft())return;if(!this._active||this.data.doc?.id!==id||this.data.shareId!==id)return;this.closeShare();wx.navigateTo({url:'/field/sync/index?journal='+encodeURIComponent(id)});},
async shareBookOnline(){if(!this.data.shareOpen||this.data.exporting||!this.data.doc)return;const id=this.data.shareId;if(this.data.dirty&&!await this.persistDraft())return;if(!this._active||this.data.doc?.id!==id)return;this.closeShare();wx.navigateTo({url:'/journal/network/index?share='+encodeURIComponent(id)});},
async shareBookFile(){if(!this.data.shareOpen||this.data.exporting||!this.data.doc)return;if(this.data.dirty&&!await this.persistDraft())return;const id=this.data.shareId;this.closeShare();wx.navigateTo({url:'/journal/received/index?share='+encodeURIComponent(id)});},
async sharePdf(){if(!this.data.shareOpen||this.data.exporting||!this.data.doc)return;if(this.data.dirty&&!await this.persistDraft())return;const id=this.data.shareId;this.closeShare();wx.navigateTo({url:'/journal/reader/index?id='+encodeURIComponent(id)+'&export=pdf'});},
switchPage(e:Touch){
    const d=this.data.doc,id=String(e.currentTarget.dataset.id||'');if(!d||id===journalPageId(d)||this.data.busy||this.data.exporting||this.data.aiBusy)return;
    this.pageMedia();this.cancelBackground();this.closePalette();this.finishAdjustment();this.endTextEdit();
    try{this.setData({doc:switchJournalPage(this.data.doc!,id),selectedId:'',selected:null,backgroundSelected:false,overview:true,inspectorTab:'page',exportPath:'',error:''});this.refresh();this.prepareTextFonts();}catch(error){this.setData({error:errorText(error)});}
  },
changePages(e:Touch){
    if(!this.data.doc||this.data.busy||this.data.exporting||this.data.aiBusy)return;const operation=String(e.currentTarget.dataset.operation||'');
    if(operation==='remove'){const id=journalPageId(this.data.doc);showAppModal({title:'删除这一页？',content:'这一页会从手帐移除，之后可用撤销恢复。',confirmText:'删除',confirmColor:'#a14d44',success:reply=>{if(reply.confirm&&this.data.doc&&journalPageId(this.data.doc)===id)this.applyPageChange(operation);}});return;}
    this.applyPageChange(operation);
  },
applyPageChange(operation:string,pageId?:string){
    if(!this.data.doc||this.data.busy||this.data.exporting)return;this.closeMedia();const before=this.before();
    try{const d=this.data.doc;if(operation==='duplicate'&&journalPages(d).reduce((n,p)=>n+p.elements.filter(e=>e.type==='audio'||e.type==='video').length,0)+d.elements.filter(e=>e.type==='audio'||e.type==='video').length>12)throw Error('复制后将超过一本 12 个音视频片段的上限，请先减少片段。');const doc=operation==='add'?addJournalPage(d):operation==='duplicate'?addJournalPage(d,true):operation==='remove'?removeJournalPage(d,pageId):operation==='earlier'?moveJournalPage(d,-1):operation==='later'?moveJournalPage(d,1):operation==='cover'?setJournalCoverPage(d):null;if(!doc)return;
      this.setData({doc,selectedId:'',selected:null,backgroundSelected:false,overview:true,inspectorTab:'page',error:''});this.commit(before);this.prepareTextFonts();
    }catch(error){this.setData({error:errorText(error)});}
  },
async readJournalMovie(){if(!this.data.doc||this.data.busy||this.data.exporting)return;this.finishAdjustment();this.endTextEdit();queueReaderDraft(journalContent(this.data.doc));void this.persistDraft();wx.navigateTo({url:'/journal/reader/index?id='+encodeURIComponent(this.data.doc.id)+'&export=movie'});},
async readJournal(){if(!this.data.doc||this.data.busy||this.data.exporting)return;this.finishAdjustment();this.endTextEdit();queueReaderDraft(journalContent(this.data.doc));void this.persistDraft();wx.navigateTo({url:'/journal/reader/index?id='+encodeURIComponent(this.data.doc.id)+'&page='+encodeURIComponent(journalPageId(this.data.doc))});},
commit(before:Snapshot){if(recordHistory(this._past,this._future,before,this.data.doc!)){this.setData({dirty:true,exportPath:''});this.scheduleSave();}this.refresh();},
activateElement(id:string):JournalElement|null{if(this.data.panMode||this.data.inspectorTab==='ink'||this._pan)return null;const selected=this.data.doc?.elements.find(item=>item.id===id);if(!selected)return null;this.finishAdjustment();this.endTextEdit();this.setData({selectedId:id,inspectorTab:'element',inspectorMotionTab:'',inspectorMotionStyle:'',backgroundSelected:false,layersOpen:false,numberEditing:'',numberDrafts:{}});return selected;},
select(e:Touch){if(!this.activateElement(String(e.currentTarget.dataset.id)))return;this.refresh();void this.loadPhotoMetadata();},
_pan:null as null|{x:number;y:number;left:number;top:number;moved:boolean;id:string},
panStart(e:Touch){
  const p=e.touches[0],d=this.data;this._pan=null;
  if(p&&!d.overview&&d.inspectorTab!=='ink'&&!this._drag&&!this._adjustment)
    this._pan={id:d.selectedId,x:p.clientX,y:p.clientY,left:d.focusX,top:d.focusY,moved:false};
},
panMove(e:Touch){
  const p=e.touches[0],a=this._pan,d=this.data;
  if(!a||!p||d.overview||d.inspectorTab==='ink'||a.id!==d.selectedId||this._drag||this._adjustment){this._pan=null;return;}
  const dx=p.clientX-a.x,dy=p.clientY-a.y;
  if(!a.moved&&Math.abs(dx)+Math.abs(dy)<3)return;
  a.moved=true;
  const shift=(base:number,delta:number,range:number)=>round2(clamp(base+delta*Math.max(1,range/92),0,Math.max(0,range)));
  const ratio=Math.min(1,10/Math.hypot(dx,dy));
  this.setData({padHeld:true,padX:round2(dx*ratio),padY:round2(dy*ratio),focusX:shift(a.left,dx,d.canvasWidth-d.stageWidth),focusY:shift(a.top,dy,d.shownHeight-d.stageHeight)});
},
panEnd(){
  const a=this._pan;this.panCancel();
  if(!a||a.moved||a.id!==this.data.selectedId||this.data.overview||this.data.inspectorTab==='ink')return;
  this.setData({panMode:!this.data.panMode});
},
panCancel(){this._pan=null;if(this.data.padHeld)this.setData({padHeld:false,padX:0,padY:0});},
onCanvasScroll(e:WechatMiniprogram.CustomEvent<{scrollTop:number;scrollLeft:number}>){
  const d=this.data;if(d.overview||this._pan||this._drag||this._adjustment)return;
  const {scrollTop,scrollLeft}=e.detail;
  if(Number.isFinite(scrollTop))d.focusY=round2(Math.max(0,Math.min(d.shownHeight-d.stageHeight,scrollTop)));
  if(Number.isFinite(scrollLeft))d.focusX=round2(Math.max(0,Math.min(d.canvasWidth-d.stageWidth,scrollLeft)));
},
beginTextEdit(){if(!this._editBefore)this._editBefore=snapshot(this.data.doc!,this.data.selectedId);},
endTextEdit(){if(this._editBefore){const before=this._editBefore;this._editBefore=null;this.commit(before);}},
text(e:Input){
    const d=this.data.doc,key=String(e.currentTarget.dataset.key),id=this.data.selectedId;
    if(!d||!id||this.data.cropDraft||(key!=='title'&&key!=='text')||
       (e.currentTarget.dataset.id&&e.currentTarget.dataset.id!==id))return;
    const a=d.elements.find(row=>row.id===id);
    if(!a||a.type!=='text'||a[key]===e.detail.value)return;
    this.beginTextEdit();
    a[key]=e.detail.value;a.maxLines=0;
    // Update the in-memory model immediately. Project just the latest edited layer on the view bridge.
    if(this.data.selected?.id===id)this.data.selected[key]=a[key];
    if(!this.data.dirty||this.data.exportPath)this.setData({dirty:true,exportPath:''});
    this.scheduleSave();
    this.queuePreview();
  },
previewAdjust(e:WechatMiniprogram.CustomEvent<{value:number|string}>){
    if(e.currentTarget.dataset.control==='slider'&&this.data.numberEditing)this.setData({numberEditing:''});
    const d=this.data.doc,id=this.data.selectedId,key=String(e.currentTarget.dataset.key),raw=Number(e.detail.value);
    if(!d||!id||!Number.isFinite(raw)||!['w','h','fontSize','rotation','zoom','cropX','cropY'].includes(key))return;
    const a=d.elements.find(item=>item.id===id);if(!a)return;
    if(this._adjustment?.key!==key||this._adjustment.id!==id){
      this.finishAdjustment();this.endTextEdit();this._adjustment={before:snapshot(d,id),key,id};this.setData({selectionPaused:true});
    }
    const bounds:Record<string,[number,number]>={w:[Math.min(60,this.data.maxWidth),this.data.maxWidth],h:[Math.min(60,this.data.maxHeight),this.data.maxHeight],fontSize:[12,this.data.textFormat.fontSizeMax],rotation:[-180,180],zoom:[1,3],cropX:[0,100],cropY:[0,100]};
    // Avoid DevTools' missing SWC array-destructuring runtime helper.
    const range=bounds[key],bounded=clamp(raw,range[0],range[1]),value=key==='fontSize'?Math.round(bounded):round2(bounded);
    if(key==='fontSize'&&a.type==='text'){
      const original=this._adjustment.before.document.elements.find(e=>e.id===a.id)!;
      const target=textTarget(a,this.data.textPart);
      if(target==='both'){
        const title=textStyle(original,'title'),body=textStyle(original,'body');
        applyTextStyle(a,{fontSize:value},'body');applyTextStyle(a,{fontSize:Math.max(12,Math.min(128,Math.round(title.fontSize*value/body.fontSize)))},'title');
      }else resizeTextStyle(a,value,target);
    }else if(a.type==='photo'&&(key==='w'||key==='h'))resizePhoto(a,key,value,d);else if((isOrnament(a)||a.type==='audio')&&(key==='w'||key==='h')){
      if(a.ornamentRatioLocked){
        const start=this._adjustment.before.document.elements.find(e=>e.id===id)!;
        const ratio=a.ornamentOriginalRatio||1;
        const w=Math.min(key==='w'?value:value*ratio,d.width,d.height*ratio);
        a.x=Math.max(0,Math.min(start.x,d.width-w));a.y=Math.max(0,Math.min(start.y,d.height-w/ratio));
      }
      resizeOrnament(a,key,value,d);
    }else (a as unknown as Record<string,unknown>)[key]=value;
    this.data.dirty=true;this.data.exportPath='';this.queuePreview();
  },
adjust(e:WechatMiniprogram.CustomEvent<{value:number|string}>){this.previewAdjust(e);this.finishAdjustment();},
finishAdjustment(){const pending=this._adjustment;if(!pending)return;this._adjustment=null;this.commit(pending.before);},
cancelAdjustment(){const pending=this._adjustment;if(!pending)return;this._adjustment=null;this.setData({doc:copy(pending.before.document),selectedId:pending.before.selected});this.refresh();},
resetRotation(){if(!this.data.selectedId||!this.data.doc)return;const before=this.before(),a=this.data.doc.elements.find(e=>e.id===this.data.selectedId);if(a){a.rotation=0;this.commit(before);}},
numberInput(e:Input){
    const key=String(e.currentTarget.dataset.key),crop=e.currentTarget.dataset.scope==='crop';
    const target=crop?this.data.cropDraft:this.data.selected;if(!target)return '';
    const current=key==='fontSize'&&!crop?String(this.data.textFormat.fontSize):String(['w','h','fontSize'].includes(key)?Math.round(Number((target as unknown as Record<string,unknown>)[key])):(target as unknown as Record<string,unknown>)[key]??''),previous=this.data.numberEditing===key?this.data.numberDrafts[key]??current:current;
    const text=['fontSize','w','h'].includes(key)?(/^\d*$/.test(e.detail.value)?e.detail.value:previous):numberDraft(e.detail.value,previous);this.setData({numberEditing:key,numberDrafts:{...this.data.numberDrafts,[key]:text}});
    const value=parseNumberDraft(text);if(value!==null){const event={...e,detail:{value}};if(crop)this.previewCrop(event);else this.previewAdjust(event);}return text;
  },
numberCommit(e:Input){
    const key=String(e.currentTarget.dataset.key);if(this.data.numberEditing!==key)return;
    const value=parseNumberDraft(this.data.numberDrafts[key]||''),crop=e.currentTarget.dataset.scope==='crop';
    if(value!==null){const event={...e,detail:{value}};if(crop)this.previewCrop(event);else this.adjust(event);}else if(!crop)this.cancelAdjustment();
    this.setData({numberEditing:''});
  },
photoMetadataKey(a:JournalElement){return JSON.stringify([this.data.doc?.id,a.id,a.src]);},
currentPhotoMetadata(a:JournalElement){return photoMetadataCaches.get(this)?.get(this.photoMetadataKey(a))||a.photoMetadata;},
async loadPhotoMetadata(force=false){
    const d=this.data.doc,a=d?.elements.find(e=>e.id===this.data.selectedId);if(!d||a?.type!=='photo'||this.currentPhotoMetadata(a)&&!force){this.setData({metadataBusy:false});return;}
    const token=++this._metadataGeneration,docId=d.id,id=a.id,src=a.src;this.setData({metadataBusy:true});
    const result=await readJournalPhotoMetadata(src);
    if(!this._active||token!==this._metadataGeneration||this.data.doc?.id!==docId||this.data.selectedId!==id)return;
    const current=this.data.doc.elements.find(e=>e.id===id);if(current?.src!==src)return;
    // Reading an inspector must not dirty the document or invalidate an export in progress.
    if(!photoMetadataCaches.has(this))photoMetadataCaches.set(this,new Map());
    photoMetadataCaches.get(this)!.set(this.photoMetadataKey(current),{...result,manual:current.photoMetadata?.manual||{}});this.setData({metadataBusy:false});this.refresh();
  },
togglePhotoMetadata(){this.endTextEdit();this.setData({metadataOpen:!this.data.metadataOpen});if(this.data.metadataOpen)void this.loadPhotoMetadata();},
retryPhotoMetadata(){void this.loadPhotoMetadata(true);},
chooseMetadata(e:Touch){const key=String(e.currentTarget.dataset.key),keys=this.data.metadataKeys;this.setData({metadataKeys:keys.includes(key)?keys.filter(k=>k!==key):keys.concat(key)});this.refresh();},
metadataInput(e:Input){const a=this.data.doc?.elements.find(e=>e.id===this.data.selectedId),key=String(e.currentTarget.dataset.key);if(a?.type!=='photo'||!journalMetadataRows().some(f=>f.key===key))return;this.beginTextEdit();a.photoMetadata=copy(this.currentPhotoMetadata(a)||{state:'missing',extracted:{},manual:{}});const value=e.detail.value.replace(/[\r\n\x00-\x1f]/g,' ').slice(0,160);if(value.trim())a.photoMetadata.manual[key]=value;else delete a.photoMetadata.manual[key];photoMetadataCaches.get(this)?.delete(this.photoMetadataKey(a));this.setData({dirty:true,exportPath:''});this.scheduleSave();this.refresh();},
chooseMetadataTarget(){const d=this.data.doc;if(!d)return;const texts=d.elements.filter(e=>e.type==='text');this.setData({filterOpen:true,filterField:'metadataTarget',filterTitle:'参数放进哪个文字框？',filterOptions:['新增文字框',...texts.map(e=>elementLabel(e,d))],filterSelected:this.data.metadataTarget?texts.findIndex(e=>e.id===this.data.metadataTarget)+1:0});syncNavigation(this);},
insertPhotoMetadata(){
    this.endTextEdit();const d=this.data.doc,a=this.data.selected;if(!d||a?.type!=='photo')return;
    const text=metadataText(this.currentPhotoMetadata(a)||{state:'missing',extracted:{},manual:{}},this.data.metadataKeys,a.photoDimensionsKnown?a.iw:0,a.photoDimensionsKnown?a.ih:0);if(!text){this.setData({error:'先选中已有值的拍摄参数，也可以手动补充。'});return;}
    const before=this.before(),target=d.elements.find(e=>e.id===this.data.metadataTarget&&e.type==='text');
    if(target){const previousHeight=textLayout(target,d).height;target.text+=(target.text?'\n':'')+text;target.maxLines=0;const layout=textLayout(target,d),overlap=d.elements.some(e=>e.id!==target.id&&(e.type==='photo'||e.type==='text')&&e.x<target.x+target.w&&e.x+e.w>target.x&&e.y<target.y+layout.height&&e.y+e.h>target.y+previousHeight+1);if(layout.overflow||overlap){this.setData({doc:before.document,error:'这个文字框放不下所选参数，请减少字段或新增文字框。'});this.refresh();return;}}
    else {
      const box=element('text',{x:72,y:0,w:Math.min(420,d.width-144),text,font:'sans',fontSize:20,color:'#52654e'});box.h=textLayout(box,d).height;
      const occupied=d.elements.filter(e=>e.type==='photo'||e.type==='text');let placed=false;
      for(let y=48;y+box.h<=d.height-24&&!placed;y+=18)for(let x=48;x+box.w<=d.width-24;x+=24){if(!occupied.some(e=>x<e.x+e.w+10&&x+box.w>e.x-10&&y<e.y+e.h+10&&y+box.h>e.y-10)){box.x=x;box.y=y;placed=true;break;}}
      if(!placed){this.setData({error:'本页留白不足，请减少参数、缩小照片，或选择已有文字框。'});return;}d.elements.push(box);this.setData({metadataTarget:box.id,metadataTargetLabel:'拍摄参数',selectedId:box.id,inspectorTab:'element'});
    }
    this.setData({error:''});this.commit(before);
  },
photoFit(e:Touch){
    const d=this.data.doc,a=this.data.selected,mode=String(e.currentTarget.dataset.id);
    if(!d||a?.type!=='photo'||!['cover','stretch'].includes(mode))return;
    const before=this.before();a.photoFit=mode as 'cover'|'stretch';
    if(mode==='stretch')setRatioLock(a,'free',d);
    this.commit(before);
  },
cropHeightLimit(){return Math.max(64,Math.min(250,(this.data.editorHeight||layout(true).height)*.34));},
openCrop(){this.finishAdjustment();const a=this.data.selected;if(a?.type!=='photo')return;this.setData({cropOpen:true,cropDraft:{...copy(a),photoFit:'cover'},numberEditing:'',numberDrafts:{}});this.refresh();},
previewCrop(e:WechatMiniprogram.CustomEvent<{value:number|string}>){
    if(e.currentTarget.dataset.control==='slider'&&this.data.numberEditing)this.setData({numberEditing:''});
    const draft=this.data.cropDraft,key=String(e.currentTarget.dataset.key),value=Number(e.detail.value);if(!draft||!Number.isFinite(value))return;
    if(key==='zoom')draft.zoom=round2(clamp(value,1,3));else if(key==='cropX'||key==='cropY')draft[key]=round2(clamp(value,0,100));else return;
    this.queuePreview();
  },
finishCropPreview(e:WechatMiniprogram.CustomEvent<{value:number|string}>){this.previewCrop(e);this.flushPendingPreview();},
resetCrop(){const draft=this.data.cropDraft;if(draft){this.setData({cropDraft:{...draft,zoom:1,cropX:50,cropY:50},numberEditing:'',numberDrafts:{}});this.refresh();}},
cancelCrop(){this.setData({cropOpen:false,cropDraft:null,numberEditing:'',numberDrafts:{}});this.refresh();},
applyCrop(){const draft=this.data.cropDraft,d=this.data.doc;if(!draft||!d)return;const before=this.before(),a=d.elements.find(e=>e.id===draft.id);if(a)Object.assign(a,{zoom:draft.zoom,cropX:draft.cropX,cropY:draft.cropY,photoFit:'cover'});this.setData({cropOpen:false,cropDraft:null,numberEditing:'',numberDrafts:{}});this.commit(before);},
dragStart(e:Touch){const t=e.touches[0];if(!t)return;const a=this.activateElement(String(e.currentTarget.dataset.id));if(!a)return;this._drag={before:this.before(),x:t.clientX,y:t.clientY,element:copy(a),resize:e.currentTarget.dataset.resize==='yes'};this.refresh();},
dragMove(e:Touch){const g=this._drag,t=e.touches[0],d=this.data.doc;if(!g||!t||!d)return;const a=d.elements.find(a=>a.id===g.element.id)!;if(g.resize){if(a.type!=='text'){const resize=a.type==='photo'?resizePhoto:resizeOrnament;const dx=(t.clientX-g.x)/(this.data.drawScale),dy=(t.clientY-g.y)/(this.data.drawScale);if(a.type==='photo'?ratioLock(a)==='free':a.type!=='audio'&&!a.ornamentRatioLocked){resize(a,'w',Math.max(60,g.element.w+dx),d);resize(a,'h',Math.max(60,g.element.h+dy),d);}else{const key=Math.abs(dx/g.element.w)>=Math.abs(dy/g.element.h)?'w':'h';const minimum=a.ornamentRatioLocked?Math.min(key==='h'?g.element.h:g.element.w,key==='h'?60/(a.ornamentOriginalRatio||1):60):60;resize(a,key,Math.max(minimum,(key==='w'?g.element.w+dx:g.element.h+dy)),d);}}else{a.w=clamp(g.element.w+(t.clientX-g.x)/(this.data.drawScale),60,d.width-a.x);if(a.type!=='text')a.h=clamp(g.element.h+(t.clientY-g.y)/(this.data.drawScale),60,d.height-a.y);}}else{a.x=clamp(g.element.x+(t.clientX-g.x)/(this.data.drawScale),0,d.width-a.w);a.y=clamp(g.element.y+(t.clientY-g.y)/(this.data.drawScale),0,d.height-(a.ornamentRatioLocked||a.type==='audio'?a.h:Math.min(a.h,45)));}this.queuePreview();},
dragEnd(){if(this._drag){const before=this._drag.before;this._drag=null;this.commit(before);}},
undo(){this.closeMedia();this.finishAdjustment();this.endTextEdit();const entry=this._past.pop();if(!entry)return;this._future.push(snapshot(this.data.doc!,this.data.selectedId));this.setData({doc:copy(entry.document),selectedId:entry.selected,dirty:true,exportPath:''});this.scheduleSave();this.refresh();},
redo(){this.closeMedia();this.finishAdjustment();this.endTextEdit();const entry=this._future.pop();if(!entry)return;this._past.push(snapshot(this.data.doc!,this.data.selectedId));this.setData({doc:copy(entry.document),selectedId:entry.selected,dirty:true,exportPath:''});this.scheduleSave();this.refresh();},
background(){if(this.data.panMode||this.data.inspectorTab==='ink'||this._pan)return;this.finishAdjustment();this.endTextEdit();this.setData({selectedId:'',inspectorMotionTab:'',inspectorMotionStyle:'',inspectorTab:'page',backgroundSelected:true,layersOpen:false,numberEditing:'',numberDrafts:{}});this.refresh();},
backgroundColor(e:Touch){const color=hexColor(String(e.currentTarget.dataset.color));if(!this.data.doc||!color)return;this.applyPaperColor(color);},
applyPaperColor(color:string){if(!this.data.doc)return;const before=this.before();this.data.doc.background=color;delete this.data.doc.backgroundImage;this.data.doc.paper='plain';this.commit(before);},
choosePaperColor(){const d=this.data.doc;if(!d)return;this.finishAdjustment();this.endTextEdit();this._paletteContext={doc:d.id,element:journalPageId(d),key:'background'};this.setData({colorOpen:true,paletteColor:d.background,paletteTitle:'纯色背景'});},
chooseBackground(){
    const doc=this.data.doc;if(!doc||this.data.backgroundPicking)return;this.finishAdjustment();this.endTextEdit();
    const token=++this._backgroundPick,id=doc.id,page=journalPageId(doc);this.setData({backgroundPicking:true,error:''});
    nativeCallbacks(wx.chooseImage,{count:1,sizeType:['original'],sourceType:['album'],success:async result=>{
      const active=()=>token===this._backgroundPick&&this.data.view==='editor'&&this.data.doc?.id===id&&journalPageId(this.data.doc)===page;
      try{const src=result.tempFilePaths[0];if(!src||!active())return;
        const info=await nativeDeadline<WechatMiniprogram.GetImageInfoSuccessCallbackResult>((resolve,reject)=>wx.getImageInfo({src,success:resolve,fail:reject}),8000,'背景图片读取超时，请重试。','journal-background-info');
        if(!active())return;if(!Number.isFinite(info.width)||!Number.isFinite(info.height)||info.width<=0||info.height<=0)throw new Error('所选背景图片无法读取。');
        const durable=await persistImage(src);if(!active())return;
        this.editBackground(newJournalBackground(durable,info.width,info.height,true));
      }catch(error){if(active())this.setData({error:`背景更换失败。${errorText(error)}`});}
      finally{if(token===this._backgroundPick)this.setData({backgroundPicking:false});}
    },fail:error=>{if(token===this._backgroundPick)this.setData({backgroundPicking:false,...(!/cancel/i.test(error.errMsg)?{error:'背景选择失败。'}:{})});}},'journal-background-picker');
  },
editBackground(value?:JournalBackground|Touch){
    const doc=this.data.doc;if(!doc)return;const background=value&&'src' in value?value:doc.backgroundImage;if(!background)return;
    this.finishAdjustment();this.endTextEdit();this._backgroundContext=doc.id+'|'+journalPageId(doc);this._backgroundGesture=null;this._backgroundFrame=null;
    this.setData({backgroundOpen:true,backgroundDraft:copy(background),backgroundError:'',selectedId:'',inspectorTab:'page',backgroundSelected:true});this.projectBackground();
  },
projectBackground(){
    const doc=this.data.doc,draft=this.data.backgroundDraft;if(!doc||!draft)return;
    const width=Math.max(100,Math.min(380,(this.data.journalSplit?this.data.inspectorWidth:this.data.journalWindowWidth)-48)),height=Math.min(240,width*doc.height/doc.width),scale=height/doc.height;
    this.setData({backgroundPreview:{...backgroundProjection({...doc,backgroundImage:draft},scale)!,width:doc.width*scale,height}});
    const token=this._backgroundPick;
    if(!this._backgroundFrame)wx.nextTick?.(()=>{if(this.data.backgroundOpen&&typeof wx.createSelectorQuery==='function')wx.createSelectorQuery().select('#background-crop-preview').boundingClientRect().exec(rows=>{const box=rows[0] as {left:number;top:number}|null;if(box&&this.data.backgroundOpen&&token===this._backgroundPick)this._backgroundFrame={left:box.left,top:box.top};});});
  },
adjustBackground(event:WechatMiniprogram.CustomEvent<{value:number|string}>){
    const b=this.data.backgroundDraft,p=this.data.backgroundPreview,key=String(event.currentTarget.dataset.key),value=Number(event.detail.value);if(!b||!p||!Number.isFinite(value))return;
    if(key==='zoom')this.setData({backgroundDraft:transformBackground(b,p.width,p.height,0,0,value)});
    else if(key==='cropX'||key==='cropY')this.setData({backgroundDraft:{...b,[key]:round2(clamp(value,0,100))}});
    else if(['darken','lighten','textureOpacity'].includes(key))this.setData({backgroundDraft:{...b,[key]:round2(clamp(value,0,1))}});else return;
    this.projectBackground();
  },
backgroundTouchStart(event:Touch){const b=this.data.backgroundDraft,p=this.data.backgroundPreview,t=event.touches;if(!b||!p||!t.length)return;const second=t[1]||t[0],x=(t[0].clientX+second.clientX)/2,y=(t[0].clientY+second.clientY)/2;
    this._backgroundGesture={draft:copy(b),x,y,count:t.length,distance:t[1]?Math.hypot(t[0].clientX-second.clientX,t[0].clientY-second.clientY):0,fx:this._backgroundFrame?x-this._backgroundFrame.left:p.width/2,fy:this._backgroundFrame?y-this._backgroundFrame.top:p.height/2};},
backgroundTouchMove(event:Touch){const start=this._backgroundGesture,p=this.data.backgroundPreview,t=event.touches;if(!start||!p||!t.length)return;if(t.length!==start.count){this.backgroundTouchStart(event);return;}const second=t[1]||t[0],x=(t[0].clientX+second.clientX)/2,y=(t[0].clientY+second.clientY)/2,distance=t[1]?Math.hypot(t[0].clientX-second.clientX,t[0].clientY-second.clientY):0,zoom=start.distance>0?start.draft.zoom*distance/start.distance:start.draft.zoom;
    this.setData({backgroundDraft:transformBackground(start.draft,p.width,p.height,x-start.x,y-start.y,zoom,{x:start.fx,y:start.fy})});this.projectBackground();},
backgroundTouchEnd(event:Touch){this._backgroundGesture=null;if(event.touches?.length)this.backgroundTouchStart(event);},
backgroundTouchCancel(){if(this._backgroundGesture)this.setData({backgroundDraft:this._backgroundGesture.draft});this._backgroundGesture=null;this.projectBackground();},
resetBackground(){const b=this.data.backgroundDraft;if(b){this.setData({backgroundDraft:newJournalBackground(b.src,b.iw,b.ih,b.persisted)});this.projectBackground();}},
cancelBackground(){this._backgroundPick++;this._backgroundGesture=null;this._backgroundContext='';this.setData({backgroundOpen:false,backgroundDraft:null,backgroundPreview:null,backgroundPicking:false,backgroundError:''});},
applyBackground(){const doc=this.data.doc,b=this.data.backgroundDraft;if(!doc||!b||doc.id+'|'+journalPageId(doc)!==this._backgroundContext||this.data.backgroundError)return;const before=this.before();doc.backgroundImage=copy(b);this.cancelBackground();this.commit(before);},
removeBackground(){if(!this.data.doc?.backgroundImage)return;const before=this.before();delete this.data.doc.backgroundImage;this.commit(before);},
matchPresetInk(event:WechatMiniprogram.CustomEvent<{value:boolean}>){this.setData({presetMatchInk:event.detail.value===true});},
async choosePresetBackground(event:Touch){
    const d=this.data.doc,preset=journalPresetOptions(d?.ratio||'3:4').find(p=>p.id===event.currentTarget.dataset.id);if(!d||!preset||this.data.backgroundPicking)return;const token=++this._backgroundPick,id=d.id,page=journalPageId(d),ratio=d.ratio;
    this.setData({backgroundPicking:true,presetBusy:preset.id,error:''});
    try{const background=await prepareJournalPreset(preset.id,ratio).catch(e=>{
      if(!isJournalQuotaError(e))throw e;
      return newJournalBackground(preset.thumb,d.width,d.height,true);
    });if(!this._active||token!==this._backgroundPick||this.data.doc?.id!==id||journalPageId(this.data.doc)!==page||this.data.doc.ratio!==ratio)return;const before=this.before(),doc=this.data.doc;
      doc.backgroundImage={...background,textureOpacity:0};doc.paper='plain';if(this.data.presetMatchInk)for(const e of doc.elements)if(e.type==='text')applyTextStyle(e,{color:preset.ink},'both');this.commit(before);
      if(background.src===preset.thumb)this.setData({error:'本机空间不足，已用内置预览纸。腾出空间后重选可恢复高清纸笺。'});
    }catch(error){if(this._active&&token===this._backgroundPick)this.setData({error:`纸笺应用失败。${errorText(error)}`});}finally{if(token===this._backgroundPick)this.setData({backgroundPicking:false,presetBusy:''});}
  },
backgroundFailed(event?:WechatMiniprogram.CustomEvent<{src:string}>){const src=event?.detail?.src,active=this.data.backgroundOpen?this.data.backgroundDraft?.src:this.data.doc?.backgroundImage?.src;if(src&&src!==active&&src!==this.data.paperSource)return;this.setData(this.data.backgroundOpen?{backgroundError:'背景暂不能读取，请取消后重新选择。'}:{error:'背景读取失败，请更换背景。'});},
toggleOrnamentRatio(){const a=this.data.selected,d=this.data.doc;if(!a||!isOrnament(a)||!d)return;const before=this.before();a.ornamentRatioLocked=!a.ornamentRatioLocked;const art=journalDecorations.find(item=>item.id===a.type);a.ornamentOriginalRatio=art?art.width/art.height:a.ornamentOriginalRatio||1;if(a.ornamentRatioLocked)resizeOrnament(a,'w',a.w,d);this.commit(before);},
lockRatio(e:Touch){const a=this.data.selected,d=this.data.doc,mode=String(e.currentTarget.dataset.id) as RatioLock;if(!a||a.type!=='photo'||!d||!['current','original','free'].includes(mode))return;const before=this.before();setRatioLock(a,mode,d);this.commit(before);},
paper(e:Touch){const id=String(e.currentTarget.dataset.id);if(!this.data.doc||!papers.some(p=>p.id===id))return;const before=this.before();this.data.doc.paper=id;this.commit(before);},
chooseTemplate(){
    if(!this.data.doc)return;this.finishAdjustment();this.endTextEdit();
    const doc=this.data.doc;
    const variants=doc.elements.filter(e=>e.type==='photo').length<=2?[1,2,3]:[1,2];
    const options=variants.map(id=>{const d=copy(doc);d.variant=id;this.autoLayout(d);return {id,name:compositionName(d),preview:managedPage(d)?journalThumbnail(d,this.data.templateWidth*d.height/d.width,this):null,captions:d.elements.filter(e=>e.photoId&&e.type==='text').map(c=>({id:c.id,text:c.text,style:`left:${c.x/d.width*100}%;top:${c.y/d.height*100}%;width:${c.w/d.width*100}%;color:${c.color}`})),photos:d.elements.filter(e=>e.type==='photo').map(p=>{const c=photoCrop(p);return {src:p.src,style:`left:${p.x/d.width*100}%;top:${p.y/d.height*100}%;width:${p.w/d.width*100}%;height:${p.h/d.height*100}%`,imageStyle:`left:${c.imageX/p.w*100}%;top:${c.imageY/p.h*100}%;width:${c.imageW/p.w*100}%;height:${c.imageH/p.h*100}%`};})};});
    this.setData({templateOpen:true,templateOptions:options});
  },
closeTemplates(){this.setData({templateOpen:false});},
applyTemplate(e:Touch){const variant=Number(e.currentTarget.dataset.id);if(!this.data.doc||![1,2,3].includes(variant))return;const before=this.before();this.data.doc.variant=variant;this.autoLayout(this.data.doc);this.setData({templateOpen:false,selectedId:'',overview:true});this.commit(before);},
layoutRatio(){
    if(this.data.busy||this.data.exporting)return;
    this.finishAdjustment();this.endTextEdit();
    const docId=this.data.doc?.id;if(!docId)return;
    this.openJournalChoice({currentTarget:{dataset:{key:'editorRatio'}}} as unknown as Touch);
  },
applyRatio(ratio:string){if(!this.data.doc||this.data.doc.ratio===ratio)return;const before=this.before();if(!changeJournalRatio(this.data.doc,ratio))return;this.setData({selectedId:'',backgroundSelected:false,overview:true,error:''});this.commit(before);this.resizeEditor();},
changeStyle(){
    if(this.data.busy||this.data.exporting||!this.data.doc)return;
    this.openJournalChoice({currentTarget:{dataset:{key:'editorStyle'}}} as unknown as Touch);
  },
placeText(e:Touch){if(!this.data.doc||this.data.selected?.type!=='text')return;const before=this.before(),from=textPositionIndex(this.data.selected.flowPosition),position=String(e.currentTarget.dataset.position);try{const doc=positionJournalText(this.data.doc,this.data.selectedId,position);this.moveLayoutOption('textPositionIndicatorStyle',from,textPositionIndex(position),5,()=>{this.setData({doc,error:''});this.commit(before);});}catch(error){this.resetLayoutOptions();this.setData({error:errorText(error)});}},
inkTool(event:Touch){const tool=String(event.currentTarget.dataset.id);if(!['pen','marker','eraser','rub'].includes(tool))return;this.setData({inkTool:tool,inkWidth:tool==='marker'?18:tool==='eraser'||tool==='rub'?14:4});},
inkColor(event:Touch){const color=String(event.currentTarget.dataset.color);if(/^#[0-9a-f]{6}$/i.test(color))this.setData({inkColor:color});},
inkSoftness(event:WechatMiniprogram.CustomEvent<{value:number}>){this.setData({inkSoftness:Math.max(0,Math.min(100,Number(event.detail.value)||0))});},
inkWidth(event:WechatMiniprogram.CustomEvent<{value:number}>){this.setData({inkWidth:Math.max(1,Math.min(40,Number(event.detail.value)||4))});},
inkChange(event:WechatMiniprogram.CustomEvent<{owner:string;stroke:JournalStroke|null;remove:string[];parts?:JournalStroke[];limited?:boolean}>){
 const d=this.data.doc,value=event.detail;if(!d||value.owner!==d.id+'/'+journalPageId(d)||this.data.busy||this.data.exporting)return;
 if(value.limited){this.setData({error:'局部擦除超出笔画上限，请改用整笔擦除。'});return;}
 const strokes=value.parts||(d.strokes||[]).filter(stroke=>!value.remove.includes(stroke.id));if(value.stroke){if(strokes.length>=INK_STROKE_LIMIT){this.setData({error:'本页笔画已较多，可擦除部分笔画后继续。'});return;}strokes.push(value.stroke);}
 if(!validJournalInk(strokes,d.width,d.height))return;const before=this.before();d.strokes=strokes;this.commit(before);
},
addText(){const before=this.before(),d=this.data.doc!,a=blankText(d);d.elements.push(a);this.setData({selectedId:a.id,inspectorTab:'element'});this.commit(before);},
openPalette(e:Touch){const a=this.data.selected,d=this.data.doc,key=String(e.currentTarget.dataset.key);if(!d||!a||!['borderColor','color'].includes(key)||key==='borderColor'&&a.type!=='photo')return;this.finishAdjustment();this.endTextEdit();this._paletteContext={doc:d.id,element:a.id,key};this.setData({colorOpen:true,paletteColor:key==='borderColor'?a.borderColor||'#fffef9':a.type==='text'?textStyleView(a,this.data.textPart).color:a.color,paletteTitle:key==='borderColor'?'照片边框颜色':'文字与装饰颜色'});},
closePalette(){this._paletteContext=null;this.setData({colorOpen:false});},
applyPalette(e:WechatMiniprogram.CustomEvent<{color:string}>){const context=this._paletteContext,color=hexColor(e.detail.color),doc=this.data.doc;if(!context||!color||context.doc!==doc?.id){this.closePalette();return;}if(context.key==='background'){this.closePalette();if(context.element===journalPageId(doc))this.applyPaperColor(color);return;}if(context.element!==this.data.selectedId){this.closePalette();return;}this.closePalette();this.appearance({currentTarget:{dataset:{key:context.key,value:color}}} as unknown as Touch);},
toggleTextLink(event:WechatMiniprogram.CustomEvent<{value:boolean}>){
    const d=this.data.doc,a=d?.elements.find(e=>e.id===this.data.selectedId);if(!d||a?.type!=='text')return;
    const before=this.before();a.textStyleLinked=event.detail.value===true;this.commit(before);
  },
selectTextPart(event:Touch){
    const part=String(event.currentTarget.dataset.part);if(!['title','body'].includes(part))return;
    this.finishAdjustment();this.endTextEdit();this.setData({textPart:part as TextPart,numberEditing:'',fontError:''});this.refresh();
  },
async chooseTextFont(event:Touch){
    const font=String(event.currentTarget.dataset.value),key=String(event.currentTarget.dataset.key),id=this.data.selectedId,doc=this.data.doc?.id,part=this.data.textPart,linked=this.data.selected?.textStyleLinked;
    if(!journalSelectableFonts.some(f=>f.id===font)||!doc||!id||this.data.fontLoading)return;
    this.setData({fontLoading:font,fontError:''});const ok=await loadJournalFont(font,'webview',this);
    if(!this._active||this.data.doc?.id!==doc||this.data.selectedId!==id||this.data.textPart!==part||this.data.selected?.textStyleLinked!==linked){this.setData({fontLoading:''});return;}
    this.setData({fontLoading:'',fontError:ok?'':'字体加载失败，请点击重试。'});
    if(ok)this.appearance({currentTarget:{dataset:{key,value:font}}} as unknown as Touch);
  },
prepareTextFonts(){
    const d=this.data.doc;if(!d)return;const id=d.id;
    void prepareJournalFonts(d,'webview',this).then(ok=>{if(ok&&this._active&&this.data.doc?.id===id)this.refresh();});
  },
opacityChanged(e:WechatMiniprogram.CustomEvent<{value:number}>){
    const value=Number(e.detail.value);
    if(Number.isInteger(value)&&value>=40&&value<=100&&e.currentTarget.dataset.id===this.data.selectedId)
      this.appearance({currentTarget:{dataset:{key:'opacity',value:value/100}}} as unknown as Touch);
  },
appearance(e:Touch){const d=this.data.doc,a=d?.elements.find(item=>item.id===this.data.selectedId);if(!d||!a)return;const key=String(e.currentTarget.dataset.key),value=String(e.currentTarget.dataset.value);let patch:Partial<JournalElement>|null=null;
    if(a.type==='photo'&&key==='cornerRadius'&&Number.isInteger(Number(value))&&Number(value)>=0&&Number(value)<=5)patch={cornerRadius:Number(value)};
    if(a.type==='photo'&&key==='borderWidth'&&[0,2,4,6,8,12].includes(Number(value)))patch={borderWidth:Number(value)};
    if(a.type==='photo'&&key==='borderColor'&&!!hexColor(value))patch={borderColor:hexColor(value)};
    if(a.type==='photo'&&key==='photoShadow'&&['none','soft','lift'].includes(value))patch={photoShadow:value as 'none'|'soft'|'lift'};
    if(key==='font'&&a.type==='text'&&journalFonts.some(f=>f.id===value))patch={font:value};
    if(key==='color'&&['text','tape'].includes(a.type)&&hexColor(value))patch={color:hexColor(value)};
    if(key==='textAlign'&&a.type==='text'&&['left','center','right'].includes(value))patch={textAlign:value as 'left'|'center'|'right'};
    if(['bold','italic','underline'].includes(key)&&a.type==='text'){const target=textTarget(a,this.data.textPart),styles=target==='both'?[textStyle(a,'title'),textStyle(a,'body')]:[textStyle(a,target)];patch={[key]:!styles.every(style=>style[key as 'bold'|'italic'|'underline'])};}
    if(key==='opacity'&&Number(value)>=.4&&Number(value)<=1)patch={opacity:Number(value)};
    if(!patch)return;const before=this.before(),from=Math.max(0,['left','center','right'].indexOf(this.data.textFormat?.textAlign||'left'));if(a.type==='text'&&['font','color','textAlign','bold','italic','underline'].includes(key))applyTextStyle(a,patch,textTarget(a,this.data.textPart));else Object.assign(a,patch);if(key==='textAlign')this.moveLayoutOption('textAlignIndicatorStyle',from,['left','center','right'].indexOf(value),3,()=>this.commit(before));else this.commit(before);},
duplicateElement(){const d=this.data.doc,a=d?.elements.find(item=>item.id===this.data.selectedId);if(!d||!a)return;if((a.type==='audio'||a.type==='video')&&journalPages(d).reduce((n,p)=>n+p.elements.filter(e=>e.type==='audio'||e.type==='video').length,0)>=12){this.setData({error:'一本手帐最多添加 12 个音视频片段。'});return;}const before=this.before(),duplicate=element(a.type),id=duplicate.id;Object.assign(duplicate,copy(a),{id,x:Math.min(d.width-a.w,a.x+24),y:Math.min(d.height-a.h,a.y+24)});if(a.type==='photo')duplicate.photoNumber=Math.max(0,...d.elements.filter(e=>e.type==='photo').map(e=>e.photoNumber))+1;delete duplicate.photoId;d.elements.push(duplicate);this.setData({selectedId:id,inspectorTab:'element'});this.commit(before);},
naturalPaper(){if(!this.data.doc)return;const before=this.before(),d=this.data.doc;d.paper='botanical';d.background='#f5efdf';const heading=journalHeading(d);if(heading)applyTextStyle(heading,{font:'hand'},'both');this.commit(before);},
addDecoration(e:Touch){
    const d=this.data.doc,type=String(e.currentTarget.dataset.id);
    if(!d||!journalDecorations.some(item=>item.id===type))return;
    const before=this.before(),a=insertOrnament(d,type);
    d.elements.push(a);
    this.setData({selectedId:a.id,inspectorTab:'element'});
    this.commit(before);
  },
addPhoto(){
    const id=this.data.doc?.id;if(!id)return;const token=++this._assetPickToken;
    nativeCallbacks(wx.chooseImage,{count:1,sourceType:['album'],sizeType:['original'],success:async r=>{
      const active=()=>token===this._assetPickToken&&this.data.doc?.id===id&&this.data.view==='editor';
      try{const files=await acceptPickedMedia(r.tempFilePaths.map(path=>({path,kind:'photo' as const})),active);if(!active()||!files.length)return;
      const metadata=await readJournalPhotoMetadata(files[0].path);if(!active())return;
      const before=this.before(),d=this.data.doc!,number=Math.max(0,...d.elements.map(e=>e.photoNumber))+1,a=element('photo',{x:100,y:d.height*.3,w:360,h:270,src:files[0].path,photoNumber:number,photoMetadata:metadata});d.elements.push(a);this.setData({selectedId:a.id,inspectorTab:'element'});this.commit(before);}catch(error){if(active())this.setData({error:`照片导入失败。${errorText(error)}`});}
    }},'media-picker');
  },
imageLoaded(e:WechatMiniprogram.CustomEvent<{width:number;height:number}>){
    if(!Number.isFinite(e.detail.width)||!Number.isFinite(e.detail.height)||e.detail.width<=0||e.detail.height<=0)return;
    const id=e.currentTarget.dataset.id,a=this.data.doc?.elements.find(a=>a.id===id);let changed=false;
    for(const image of [a,this.data.cropDraft?.id===id?this.data.cropDraft:null])if(image&&(!image.photoDimensionsKnown||image.iw!==e.detail.width||image.ih!==e.detail.height)){image.iw=e.detail.width;image.ih=e.detail.height;image.photoDimensionsKnown=true;changed=true;}
    if(changed)this.refresh();
  },
rememberMedia(oldPath:string,newPath:string){
    const replace=(d:JournalDocument)=>{for(const e of journalMedia(d))if(e.src===oldPath){e.src=newPath;e.persisted=true;}};
    if(this.data.doc)replace(this.data.doc);
    // Saving an original changes its local path, not the composition the user previewed.
    if(this.data.shareOpen&&this._shareSnapshot){replace(this._shareSnapshot);this._shareBefore=journalFingerprint(this._shareSnapshot);}
    const patch:Record<string,unknown>={};
    this.data.renderElements.forEach((e,i)=>{if(e.src===oldPath){const value={...e,src:newPath,persisted:true};this.data.renderElements[i]=value;patch['renderElements['+i+']']=value;}});
    if(this.data.cropDraft?.src===oldPath){this.data.cropDraft.src=newPath;patch.cropDraft=this.data.cropDraft;}
    if(this.data.backgroundDraft?.src===oldPath){this.data.backgroundDraft.src=newPath;this.data.backgroundDraft.persisted=true;patch.backgroundDraft=this.data.backgroundDraft;}
    if(this.data.doc?.backgroundImage?.src===newPath)patch.backgroundLayer=backgroundProjection(this.data.doc,this.data.drawScale);
    for(const a of this._catalog)if(a.src===oldPath){a.src=newPath;a.persisted=true;}
    const aiPhotos=this.data.aiPhotos.map(photo=>photo.src===oldPath?{...photo,src:newPath}:photo);this.data.aiPhotos=aiPhotos;patch.aiPhotos=aiPhotos;
    const assets=this.data.assets.map(a=>a.src===oldPath?{...a,src:newPath,persisted:true}:a);this.data.assets=assets;patch.assets=assets;
    const picked=this.data.picked.map(a=>a.src===oldPath?{...a,src:newPath,persisted:true}:a);this.data.picked=picked;patch.picked=picked;
    const templateOptions=this.data.templateOptions.map(option=>({...option,photos:option.photos.map(photo=>photo.src===oldPath?{...photo,src:newPath}:photo)}));this.data.templateOptions=templateOptions;patch.templateOptions=templateOptions;
    if(this._active&&Object.keys(patch).length)this.setData(patch);
    if(this._aiContext){const d=JSON.parse(this._aiContext.before);replace(d);this._aiContext.before=journalFingerprint(d);}
    for(const history of [...this._past,...this._future])replace(history.document);if(this._editBefore)replace(this._editBefore.document);
  },
remove(){if(!this.data.selectedId)return;const before=this.before(),d=this.data.doc!;d.elements=d.elements.filter(e=>e.id!==this.data.selectedId);this.setData({selectedId:''});this.commit(before);},
layer(e:Touch){const d=this.data.doc;if(!d)return;const i=d.elements.findIndex(a=>a.id===this.data.selectedId),delta=Number(e.currentTarget.dataset.delta),to=i+delta;
    if(i<0||Math.abs(delta)!==1||to<0||to>=d.elements.length)return;
    const before=this.before();d.elements.splice(to,0,d.elements.splice(i,1)[0]);this.commit(before);},
autoLayout(d:JournalDocument){
    if(managedPage(d)){
      const copyDoc=copy(d),head=d.elements.find(e=>e.id===d.headingId)!;
      if(composePage(copyDoc,{font:head.titleStyle?.font,ink:head.color})){
        copyDoc.elements=copyDoc.elements.map(e=>Object.assign(d.elements.find(p=>p.id===e.id)||e,e));
        Object.assign(d,copyDoc);return;
      }
    }
    reflowJournalPhotos(d);
  },
rearrange(){if(!this.data.doc||this.data.busy||this.data.exporting)return;const before=this.before(),d=this.data.doc;d.variant=d.variant%(d.elements.filter(e=>e.type==='photo').length<=2?3:2)+1;this.autoLayout(d);this.setData({selectedId:'',backgroundSelected:false,overview:true,error:''});this.commit(before);},
async save(){this.finishAdjustment();this.endTextEdit();if(this.data.busy||!this.data.doc)return;if(pendingJournalRecovery(this.data.doc.id))this.setData({dirty:true});this.setData({busy:true});const ok=await this.persistDraft();this.setData({busy:false});if(ok)wx.showToast({title:pendingJournalRecovery(this.data.doc.id)?'已保留恢复草稿':'手帐已保存到本机',icon:pendingJournalRecovery(this.data.doc.id)?'none':'success'});},
openAi(){
    resetAssistant(this);    if(this.data.busy||this.data.exporting||!this.data.doc)return;this.finishAdjustment();this.endTextEdit();const d=this.data.doc;
    this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;this._aiContext=null;
    this._aiSessionRevision=sessionRevision();
    this._aiOriginSelection=this.data.selected?.type==='text'?this.data.selectedId:'';
    const aiDestination:WritingDestination=this._aiOriginSelection?'selected':'new';
    const linked=this.data.selected?.type==='photo'?this.data.selectedId:this.data.selected?.photoId;
    const aiPhotos=d.elements.filter(e=>e.type==='photo').map((e,index)=>({id:e.id,src:e.src,label:elementLabel(e,d),selected:linked?e.id===linked:index<4}));
    this.setData({ai:true,aiFocused:'',aiRetry:false,aiRevision:'',aiScroll:'',aiCreation:false,aiPagePreview:null,aiHistoryOpen:false,aiHistory:[],aiBusy:false,aiSuggestion:null,prompt:'',inputMode:'text',purpose:this.data.selected?.photoId?5:0,placement:1,speechApplied:'',bundleSummary:'',error:'',aiDestination,aiSelectedAvailable:!!this._aiOriginSelection,aiIncludeTitle:false,aiIncludeCaptions:false,aiPhotos,aiPhotoCount:aiPhotos.filter(p=>p.selected).length,aiCaptionPreviews:[],aiHistoryNotice:'',aiTargetLabel:writingDestinationLabel({destination:aiDestination,placement:1})});
  },
closeAi(){this._aiRestingHeight=0;this._aiBlurSequence++;resetAssistant(this);this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;this._aiContext=null;this.selectComponent?.('#journal-speech')?.stopWork?.();this._editorViewport?.blur();this.setData({ai:false,aiFocused:'',aiKeyboardOpen:false,aiKeyboardInset:0,aiBusy:false,aiCreation:false,aiPagePreview:null,aiHistoryOpen:false,aiHistory:[],error:'',aiRetry:false,bundleSummary:''});},
usePromptExample(){
  if(this.data.prompt||!this.data.aiCreation||this.data.aiBusy)return;
  const value=(this.data.aiPhotoCount>1?'第二张作为主图，上下排，不要旋转。':'不要旋转。')+'写写鸟的姿态。';
  this.prompt({detail:{value}} as Input);
},
prompt(e:Input){this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;this.setData({prompt:e.detail.value,aiScroll:this.data.aiFocused==='writing-prompt'?'writing-prompt':'',aiBusy:false,aiSuggestion:null,aiRetry:false,aiPagePreview:null,error:''});},
toggleInput(){this.setData({inputMode:this.data.inputMode==='text'?'voice':'text'});},
aiChoice(e:Input){const key=String(e.currentTarget.dataset.key);if(key==='placement'){const placement=Number(e.detail.value);this.setData({placement,aiTargetLabel:writingDestinationLabel({destination:this.data.aiDestination,placement})});return;}if(key!=='purpose')return;this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;this.setData({purpose:Number(e.detail.value),aiIncludeCaptions:Number(e.detail.value)===3,aiBusy:false,aiSuggestion:null,aiRetry:false,aiPagePreview:null,aiScroll:'',error:''});},
chooseAiDestination(e:Touch){const destination=String(e.currentTarget.dataset.id) as WritingDestination;if(!['new','selected','overview'].includes(destination)||destination==='selected'&&!this._aiOriginSelection)return;this.setData({aiDestination:destination,aiTargetLabel:writingDestinationLabel({destination,placement:this.data.placement})});},
aiTitle(){this.setData({aiIncludeTitle:!this.data.aiIncludeTitle});this.previewDesign();},
aiCaptions(){this.setData({aiIncludeCaptions:!this.data.aiIncludeCaptions});this.previewDesign();},
aiPhoto(e:Touch){this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;const aiPhotos=this.data.aiPhotos.map(p=>p.id===e.currentTarget.dataset.id?{...p,selected:!p.selected}:p),count=aiPhotos.filter(p=>p.selected).length;this.setData({aiBusy:false,aiSuggestion:null,aiRetry:false,aiPagePreview:null,aiScroll:'',aiPhotos,aiPhotoCount:count,error:count>4?'已选择 '+count+' 张，每次最多关联4张。请取消多余照片。':'',bundleSummary:''});},
aiPhotosAll(){this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;const all=this.data.aiPhotos.length>4?this.data.aiPhotoCount>=4:this.data.aiPhotos.every(p=>p.selected),aiPhotos=this.data.aiPhotos.map((p,index)=>({...p,selected:!all&&index<4}));this.setData({aiPhotos,aiPhotoCount:aiPhotos.filter(p=>p.selected).length,aiBusy:false,aiSuggestion:null,aiRetry:false,aiPagePreview:null,aiScroll:'',error:'',bundleSummary:''});},
reviseAi(event:Input){this.setData({aiRevision:event.detail.value});},
updateAiKeyboard(visible:number,win:{windowHeight:number;statusBarHeight?:number},open:boolean){
  const available=Math.max(0,Math.floor(visible-(win.statusBarHeight||0)-8));
  // Reserve the entire WeChat capsule band. Keep the outer visible height for
  // adaptive measurement, independently of the pixels already clipped by Android.
  const aiViewport=Math.min(available,Math.max(0,Math.floor(visible-(this.data.headerHeight||0))));
  const aiKeyboardInset=open?Math.max(0,win.windowHeight-visible):0;
  if(this.data.aiKeyboardOpen===open&&this.data.aiViewport===aiViewport&&this.data.aiKeyboardInset===aiKeyboardInset&&this.data.aiAvailable===available)return;
  // The native scroll-view keeps its small typing height until the next selector
  // measurement. Restore its resting box in the same paint that drops the IME tail.
  const sizes=this.data.sheetHeights as Record<string,number>;
  if(open&&!this.data.aiKeyboardOpen)this._aiRestingHeight=sizes?.journal0||0;
  const restore=!open&&this.data.aiKeyboardOpen&&this._aiRestingHeight>0;
  this.setData({aiKeyboardOpen:open,aiAvailable:available,aiViewport,aiKeyboardInset,
    ...(restore?{sheetHeights:{...sizes,journal0:this._aiRestingHeight},aiScroll:''}:{})},()=>{
    if(open&&this.data.aiFocused)this.revealAiField(this.data.aiFocused);
  });
},
aiFieldKeyboard(e:WechatMiniprogram.CustomEvent<{height:number}>){
  // Some phones deliver the textarea event before the global listener or resize.
  const field=e.currentTarget?.dataset?.field;
  if(!this._active||(field&&field!==this.data.aiFocused))return;
  if(this.data.ai&&Number.isFinite(e.detail.height)&&e.detail.height>=0)this._editorKeyboardListener?.({height:e.detail.height});
},
focusAiField(e:Input){
  if(!this._active||!this.data.ai)return;
  this._aiBlurSequence++;
  const field=String(e.currentTarget.dataset.field||'');
  if(this._editorViewport)this._editorViewport.focus(wx.getWindowInfo());
  this.setData({aiFocused:field});this.revealAiField(field);
  const height=Number((e.detail as {height?:number}).height);
  if(height>0)this._editorKeyboardListener?.({height});
},
blurAiField(e?:Input){
  const field=e?.currentTarget?.dataset?.field;
  if(field&&this.data.aiFocused&&field!==this.data.aiFocused)return;
  this._editorViewport?.blur();
  const sequence=++this._aiBlurSequence;
  this.setData({aiFocused:''});
  // Some keyboards omit the closing height. Do not collapse a new field on
  // a late blur from the previous input or a direct title-to-caption handoff.
  if(this.data.aiKeyboardOpen)setTimeout(()=>{
    if(sequence===this._aiBlurSequence&&this._active&&this.data.ai&&!this.data.aiFocused&&this.data.aiKeyboardOpen)
      this._editorKeyboardListener?.({height:0});
  },160);
},
revealAiField(field:string){
  if(!field)return;
  this.setData({aiScroll:''},()=>wx.nextTick?.(()=>{
    if(this._active&&this.data.ai&&this.data.aiFocused===field)this.setData({aiScroll:field});
  }));
},
redoLayout(){
  const suggestion=this.data.aiSuggestion,c=this._aiContext;
  if(!suggestion||!c||this.data.aiBusy||!this.data.aiCreation)return;
  const original=c.directions;
  const requested=photoDirections(this.data.aiRevision.trim(),c.photoIds);
  c.directions={...original,...requested};
  const variant=suggestion.design.variant%3+1;
  // Only a layout-only request may vary the composition locally. Keep explicit
  // placement directions, print order and image IDs from the current draft.
  const layout=c.directions.layout||(c.photoIds.length>=2?['columns','stack','side'][variant-1]:undefined);
  const design={...suggestion.design,variant,layout};
  this.setData({aiSuggestion:{...suggestion,design}});
  this.previewDesign();
  if(!this.data.aiPagePreview){c.directions=original;this.setData({aiSuggestion:suggestion});this.previewDesign();this.setData({error:'新版式放不下，保留了上一版。'});}
},
async prepareAi(event?:Touch){
    const action=event?.currentTarget?.dataset?.redo,previous=this.data.aiSuggestion,previousContext=this._aiContext;
    const redo=!!previous&&!!previousContext&&this.data.aiCreation&&(action==='text'||action==='all');
    const d=this.data.doc;if(!d||this.data.aiBusy)return;const generation=++this._aiGeneration,identity=sessionRevision();this._aiSessionRevision=identity;
    try{
      const ids=this.data.aiPhotos.filter(p=>p.selected).map(p=>p.id);
      if(this.data.aiCreation&&!ids.length)throw new Error('请至少勾选一张照片。');
      if(ids.length>4)throw new Error('已选择 '+ids.length+' 张，每次最多关联4张。请取消多余照片。');
      if(journalMedia(d).some(e=>!e.persisted&&!e.src.startsWith('/assets/'))&&!await this.persistDraft())return;
      if(generation!==this._aiGeneration||!this.data.ai||this.data.doc?.id!==d.id||identity!==sessionRevision())return;
      const prepared=journalWritingBrief(this.data.doc!,{destination:this.data.aiDestination,selectedId:this._aiOriginSelection,placement:this.data.placement,includeTitle:this.data.aiIncludeTitle,includeCaptions:this.data.aiIncludeCaptions,purpose:this.data.purposes[this.data.purpose],prompt:redo?[this.data.prompt,this.data.aiRevision].filter(Boolean).join('\n'):this.data.prompt,photoIds:ids,...(this.data.aiCreation?{font:this.data.setupFont,ink:this.data.setupInk}:{})});
      if(this.data.aiRetry&&!redo){
        const payload=JSON.parse(prepared.input.prompt);
        if(!this.data.aiCreation){
          payload.compact=true;
          payload.rules=[...(payload.rules||[]).slice(0,2),'只输出 JSON 字段 title、body、design。design 仅含 style 和 variant。用一句话，正文含标点限 '+Math.min(payload.captionLimit||56,prepared.input.maxChars)+' 字。'];
          prepared.input.prompt=JSON.stringify(payload);
        }else{
        payload.compact=true;
        payload.rules=['只返回短标题、简短正文、design中的style和variant，以及每张的简短图注。不要添加排版参数。照片ID必须原样复制。不猜鸟种或经历。'];
        if(JSON.stringify(payload).length<=2000)prepared.input.prompt=JSON.stringify(payload);
        }
      }
      if(redo&&action==='text')prepared.context.directions=previousContext!.directions;
      this.setData({aiRetry:false,aiPagePreview:null,aiScroll:'',bundleSummary:ids.length+' 张关联图片 · '+(JSON.parse(prepared.input.prompt).captionLimit?'图注建议 '+JSON.parse(prepared.input.prompt).captionLimit+' 字以内':'最多约 '+prepared.input.maxChars+' 字'),aiSuggestion:null,aiCaptionPreviews:[],error:'',aiHistoryNotice:''});
      const job=startJournalAi(prepared.input,journalAiAvailable()?undefined:teamWritingTransport(this));this._aiJob=job;this._aiContext=prepared.context;this.setData({aiBusy:true});
      try{const suggestion=await job.result;if(this._aiJob===job&&this.data.ai&&this.data.doc?.id===d.id&&identity===sessionRevision()){if(redo&&action==='text')suggestion.design=previous!.design;this.setData({aiSuggestion:suggestion,aiCaptionPreviews:(suggestion.captions||[]).map(p=>({...p,label:'照片 '+d.elements.find(e=>e.id===p.id)?.photoNumber}))});this.previewDesign();if(this.data.aiCreation)this.setData({aiScroll:'ai-result-page'});try{rememberWriting('journal',d.id,prepared.input,suggestion);}catch{this.setData({aiHistoryNotice:'建议已生成，本机写作记录暂未保存。'});}}}
      catch(error){
        if(this._aiJob===job&&identity===sessionRevision()){
          if(redo){this._aiContext=previousContext;this.setData({aiSuggestion:previous,aiCaptionPreviews:(previous!.captions||[]).map(p=>({...p,label:'照片 '+d.elements.find(e=>e.id===p.id)?.photoNumber}))});this.previewDesign();}
          const invalid=error instanceof JournalAiError&&error.code==='INVALID_OUTPUT';
          this.setData({aiRetry:!!(invalid&&!redo),aiScroll:'ai-validation',error:invalid?
            (this.data.aiCreation&&!redo?'这次生成的内容未通过校验。原稿和所选照片都已保留，可简化排版重试。':redo?'这次未通过检查，已保留上次预览。':'返回格式或字数不符合要求。原稿和所选照片已保留，可重试短句或直接编辑。')+'反馈编号 '+prepared.input.requestId:errorText(error)});
        }
      }
      finally{if(this._aiJob===job){this._aiJob=null;this.setData({aiBusy:false,...(identity!==sessionRevision()?{ai:false,aiSuggestion:null}:{})});}}
    }catch(error){if(generation===this._aiGeneration)this.setData({aiBusy:false,error:error instanceof Error?error.message:errorText(error)});}
  },
_aiPreviewTicket:0,
previewDesign(){
    const {doc,aiSuggestion,aiIncludeCaptions,aiIncludeTitle,aiCreation}=this.data,c=this._aiContext;
    if(!doc||!c||!aiCreation||!aiSuggestion)return;
    try{
      const d=applyJournalWriting(doc,{...c,includeCaptions:aiIncludeCaptions,includeTitle:aiIncludeTitle},aiSuggestion,true,true).document;
      const visible=this._editorViewport?.measure(wx.getWindowInfo())||this.data.flowHeight;
      const width=(this.data.journalSplit?this.data.inspectorWidth:this.data.journalWindowWidth)-60;
      const h=Math.max(40,Math.min(276,visible*.32,visible*.82-166,width*d.height/d.width));
      const ticket=++this._aiPreviewTicket;
      const current=()=>this._aiPreviewTicket===ticket&&this._active&&this.data.ai&&aiSuggestion===this.data.aiSuggestion&&this._aiContext===c&&this.data.aiIncludeTitle===aiIncludeTitle;
      this.setData({aiPagePreview:journalThumbnail(d,h,this),error:aiSuggestion.body.trim()?'':'请填写正文后再采用。'});
      void prepareJournalFonts(d,'webview',this).then(ok=>{if(current()&&this.data.aiIncludeCaptions===aiIncludeCaptions)this.setData(ok?{aiPagePreview:journalThumbnail(d,h,this)}:{aiHistoryNotice:'预览字体暂未载入，已保留字体设置。'});});
    }catch(e){this.setData({aiPagePreview:null,error:errorText(e)});}
  },
editAiSuggestion(e:Input){const key=String(e.currentTarget.dataset.key);if(this.data.aiSuggestion&&['title','body'].includes(key))this.setData({aiSuggestion:{...this.data.aiSuggestion,[key]:e.detail.value},error:''});this.previewDesign();},
editAiNote(e:Input){
  const suggestion=this.data.aiSuggestion;if(!suggestion)return;
  const id=e.currentTarget.dataset.id,note=e.detail.value;
  this.setData({aiSuggestion:{...suggestion,captions:suggestion.captions?.map(p=>p.id===id?{...p,note}:p)},aiCaptionPreviews:this.data.aiCaptionPreviews.map(p=>p.id===id?{...p,note}:p)});
  this.previewDesign();
},
editAiCaption(e:Input){const id=String(e.currentTarget.dataset.id),suggestion=this.data.aiSuggestion;if(!suggestion)return;this.setData({aiSuggestion:{...suggestion,captions:(suggestion.captions||[]).map(p=>p.id===id?{...p,text:e.detail.value}:p)},aiCaptionPreviews:this.data.aiCaptionPreviews.map(p=>p.id===id?{...p,text:e.detail.value}:p),error:''});this.previewDesign();},
applyAi(e:Touch){
    const suggestion=this.data.aiSuggestion,context=this._aiContext,d=this.data.doc;if(!suggestion||!context||!d)return;
    if(this._aiSessionRevision!==sessionRevision()){this._aiContext=null;this.setData({aiSuggestion:null,error:'登录身份已变化，请重新生成。'});return;}
    try{const before=this.before(),applied=applyJournalWriting(d,{...context,destination:this.data.aiDestination,target:this.data.aiDestination==='selected'?this._aiOriginSelection:this.data.aiDestination==='overview'?(journalHeading(d)?.id||''):'',placement:this.data.placement,includeTitle:this.data.aiIncludeTitle,includeCaptions:this.data.aiIncludeCaptions},suggestion,this.data.aiCreation||e.currentTarget.dataset.design==='yes');this.setData({doc:applied.document,selectedId:this.data.aiCreation?'':applied.targetId,overview:true,ai:false,aiCreation:false,aiPagePreview:null,aiSuggestion:null,error:''});this._aiContext=null;this.commit(before);this.prepareTextFonts();try{markWritingApplied('journal',d.id,suggestion.requestId);}catch{}}
    catch(error){this.setData({error:errorText(error)});}
  },
openAiRecords(){this.openAi();this.openAiHistory();},
openAiHistory(){if(!this.data.doc||!this.data.ai||!this._active)return;try{this._aiHistorySession=sessionRevision();this.setData({aiHistory:readWritingHistory('journal',this.data.doc.id),aiHistoryOpen:true});}catch(error){this.setData({error:errorText(error)});}},
closeAiHistory(){this.setData({aiHistoryOpen:false});},
restoreAiHistory(e:Touch){const d=this.data.doc;if(!d||!this._active||!this.data.ai||!this.data.aiHistoryOpen||this._aiHistorySession!==sessionRevision())return;let record;try{record=readWritingHistory('journal',d.id).find(row=>row.id===e.currentTarget.dataset.id);}catch(error){this.setData({error:errorText(error)});return;}if(!record)return;this._aiSessionRevision=sessionRevision();this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;const ids=record.images.filter(p=>d.elements.some(e=>e.id===p.id&&e.type==='photo')).map(p=>p.id),prompt=writingInstructions(record.prompt);try{const prepared=journalWritingBrief(d,{destination:this.data.aiDestination,selectedId:this._aiOriginSelection,placement:this.data.placement,includeTitle:this.data.aiIncludeTitle,includeCaptions:this.data.aiIncludeCaptions,purpose:record.purpose,prompt,photoIds:ids});this._aiContext=prepared.context;this.setData({prompt,purpose:Math.max(0,this.data.purposes.indexOf(record.purpose)),aiPhotos:this.data.aiPhotos.map(p=>({...p,selected:ids.includes(p.id)})),aiPhotoCount:ids.length,aiHistoryOpen:false,aiBusy:false,aiSuggestion:record.suggestion,aiCaptionPreviews:(record.suggestion.captions||[]).filter(p=>ids.includes(p.id)).map(p=>({...p,label:'照片 '+d.elements.find(e=>e.id===p.id)?.photoNumber})),aiHistoryNotice:'已载入历史建议，当前手帐尚未修改。',error:''});this.previewDesign();}catch(error){this.setData({error:errorText(error)});}},
deleteAiHistory(e:Touch){if(!this.data.doc)return;try{deleteWritingRecord('journal',this.data.doc.id,String(e.currentTarget.dataset.id));this.openAiHistory();}catch(error){this.setData({error:errorText(error)});}},
imageFailed(e:Touch){const id=String(e.currentTarget.dataset.id),photo=this.data.doc?.elements.find(p=>p.id===id);if(photo&&this._failedPhotos?.get(id)!==photo.src){(this._failedPhotos||(this._failedPhotos=new Map())).set(id,photo.src);this.refresh();}},
retryPhoto(e:Touch){this._failedPhotos?.delete(String(e.currentTarget.dataset.id));this.refresh();},
confirmSpeech(event:WechatMiniprogram.CustomEvent<{text:string;id:string}>){
    if(!this.data.ai||!this._active||event.detail.id===this.data.speechApplied)return;const prompt=[this.data.prompt.trim(),event.detail.text].filter(Boolean).join('\n');
    if(prompt.length>2000){this.setData({error:'文字要求最多2000字，请缩短后重试。'});return;}
    this._aiGeneration++;this._aiJob?.cancel();this._aiJob=null;this.setData({prompt,speechApplied:event.detail.id,aiBusy:false,aiSuggestion:null,aiRetry:false,aiPagePreview:null,aiScroll:'',error:''});
  },
async export(){
    this.finishAdjustment();this.endTextEdit();if(!this.data.doc||this.data.busy||this.data.exporting)return;
    const d=copy(this.data.doc);this.setData({exporting:true,error:'',exportPath:''});
    try{
      if(hasJournalClips(d)&&!await confirmStaticMedia(d))return;
      const canvas=await getCanvas(this,'#journal-export',d.width,d.height);
      await renderJournal(canvas,d,{owner:this});
      const path=await exportCanvas(canvas);if(this.data.doc&&journalFingerprint(this.data.doc)===journalFingerprint(d))this.setData({exportPath:path});else this.setData({error:'已导出开始时的版本；画布已修改，请重新导出当前版本。'});
      nativeCallbacks(wx.previewImage,{urls:[path],fail:()=>this.setData({error:'图片已导出，预览打开失败，请直接保存到相册。'})},'image-preview');
    }catch(error){this.setData({error:errorText(error)});}
    finally {this.setData({exporting:false});}
  },
saveExport(){if(this.data.exportPath)wx.saveImageToPhotosAlbum({filePath:this.data.exportPath,success:()=>wx.showToast({title:'已保存图片',icon:'success'}),fail:()=>this.setData({error:'相册保存失败。'})});},
toggleEditorFocus(){if(!this.data.journalSplit)return;if(!this.data.doc||this.data.doc.width<=this.data.doc.height){this.toggleOverview();return;}this.finishAdjustment();this.endTextEdit();this.setData({editorFocus:!this.data.editorFocus});this.resizeEditor();},
_centerPaper:false,
toggleOverview(){
    if(this.data.inspectorTab==='ink'||this._pan||this._drag)return;
    this.finishAdjustment();this.endTextEdit();
    this._centerPaper=this.data.overview;
    this.panCancel();this.setData({overview:!this.data.overview,panMode:false});this.refresh();
},
confirmUnsavedExit(leave:()=>void){const id=this.data.doc?.id;showAppModal({title:'这次修改还未保存',content:'可继续编辑并重试保存，或返回上次保存的版本。',confirmText:'继续编辑',cancelText:'返回',success:reply=>{if(!reply.confirm&&this.data.doc?.id===id)leave();}});},
back(){if((this.selectComponent?.('#journal-book-audio') as any)?.back?.())return;if(this.data.backgroundOpen){this.cancelBackground();return;}if(this.data.colorOpen){this.closePalette();return;}if(this.data.busy||this.data.exporting)return;if(this.data.filterOpen){this.closeJournalChoice();return;}if(this.data.calendarOpen){this.closeCalendar();return;}if(this.data.libraryToolsOpen){this.closeLibraryTools();return;}if(this.data.shareOpen){this.closeShare();return;}if(this.data.aiHistoryOpen){this.closeAiHistory();return;}this.finishAdjustment();this.endTextEdit();if(this.data.layersOpen){this.closeLayers();return;}if(this.data.cropOpen){this.cancelCrop();return;}if(this.data.ai){this.closeAi();return;}if(this.data.templateOpen){this.closeTemplates();return;}if(this._workspaceRoute&&['editor','picker'].includes(this.data.view)){const leave=()=>wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/journal/index'})});if(this.data.dirty)void this.persistDraft().then(ok=>{if(ok)leave();else this.confirmUnsavedExit(leave);});else leave();return;}if(this.data.view==='editor'&&this.data.editorFocus){this.toggleEditorFocus();return;}if(this.data.view==='editor'&&this.data.dirty){void this.persistDraft().then(ok=>{if(ok){this.setData({view:'home',deckReady:{},headerTitle:'羽迹'});this.loadDrafts();resetPageScroll(this);}});return;}const setup=this.data.view==='setup';this.setData({view:setup?'picker':'home',deckReady:{},headerTitle:setup?'选择素材':'羽迹'});if(setup)this.syncAssets();else this.loadDrafts();resetPageScroll(this);},
resume(){if(this.data.doc){this.setData({view:'editor',headerTitle:'编辑手帐'});resetPageScroll(this);this.refresh();}else if(this.data.resumeRow){this.openDraft({currentTarget:{dataset:{id:this.data.resumeRow.id}}} as unknown as Touch);}}
});
