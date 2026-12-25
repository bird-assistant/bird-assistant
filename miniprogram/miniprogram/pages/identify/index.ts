import {privateSpace} from '../../services/local-space';
import {originalHealth} from '../../services/original-health';
import type {Observation} from '../../services/repository';
import {elasticTabStyle,moveElasticTab,clearElasticTabs} from '../../services/elastic-tabs';
import {sessionRevision} from '../../services/community';
import {nativeEffect} from '../../services/native-deadline';
import {prepareCaptureReceipt,commitCaptureReceipt,acknowledgeCaptureReceipt,reconcileCaptureReceipts,captureRecoveryRows} from '../../services/capture-receipts';
import {showAppModal,showAppActionSheet} from '../../services/app-dialogs';
import {reviewTargets,targetNames} from '../../services/review-targets';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {nativeCallbacks} from '../../services/native-deadline';
import {captureWorkspace} from '../../services/capture-workspace';
import {CameraBuffer} from '../../services/camera-buffer';
import {releaseCameraEncoder} from '../../services/canvas-readback';
import {isIosCameraHost} from '../../services/jpeg-worker';
import {canUseVkLiveCamera,VkLiveCamera} from '../../services/vk-live-camera';
import {BufferedFrame} from '../../services/capture-window';
import {takeObservationReview} from '../../services/draft-navigation';
import {RecoveryFrames} from '../../services/live-sampling';
import {acceptPickedMedia,PickedMedia} from '../../services/media-import';
import {readLocalPhotoMetadata,LocalPhotoMetadata} from '../../services/photo-metadata';
import {LocalAudioPlayback} from '../../services/audio-playback';
import {SpeechCapture} from '../../services/speech-capture';
import { choosePhoto, errorText, persistImage } from '../../services/media';
import { localRepository } from '../../services/repository';
import { selectTab } from '../../services/tabs';
import { layout } from '../../services/layout';
import { resetPageScroll } from '../../services/navigation';
import { cameraZoom, cameraZoomMax, cameraZoomProfile, zoomFromDrag, zoomShortcuts, zoomTicks, ZOOM_OCTAVE_PX, DEMO_MAX_ZOOM } from '../../services/camera-zoom';
import { ContextInput, beijingDate, observationContext } from '../../services/observation-context';

import { RecognitionResult, RecognitionError, startRecognition } from '../../services/recognition';
import {recognitionAvailable,recognizeWithProvider} from '../../services/recognition-provider';
import {startAudioRecognition} from '../../services/audio-network';
import { connectVision, photoBytes, photoTransport } from '../../services/vision-network';
import { FrameCapacityError, reclaimFrames, storeFrame } from '../../services/frame-cache';
import { LiveVision, LiveFrame, LiveTrack, frozenResult, trackOverlays,visibleTargets,LIVE_OVERLAY_MS,liveProgressText,primaryLiveTrack,nearbyConfirmation } from '../../services/vision-live';
import {mediaReviewLayout,reviewPhotoFit,audioTime,pairedEvidence,fileNameParts} from '../../services/media-review';
import {captureTitle, reconcilePhoto, shutterReview} from '../../services/capture-review';
import { readPhotoMetadata, historicalFields } from '../../services/photo-context';
import {compareBirds} from '../../services/field-guide';
import { Draft, hub, setDraft } from '../../services/community';

interface Evidence extends ContextInput {
manualTitle?:boolean;focusRank?:number;timeSource?:Observation['timeSource'];evidenceKind?:Observation['evidenceKind'];albumExported?:boolean;frameId?:string;resolution?:string;observationId?:string;confirmedTargets?:Array<{rank:number;species:string|null;name:string;analysis:string|null}>;included:boolean;fileMetadata?:LocalPhotoMetadata;selected:boolean;name:string;nameStart:string;nameEnd:string;duration?:number;sizeLabel:string;status:string;id:string;path:string;kind:'photo'|'video'|'audio';source:'album'|'camera';sample:boolean;persisted:boolean;album:string;birdName:string;notes:string;latitude?:string;longitude?:string;analysis?:RecognitionResult;confirmed?:{rank:number;species:string|null;name:string;analysis:string|null};}
type PhotoFeedback = (result:RecognitionResult)=>void;

function visibleProgress(page:{_liveFrameStatus:string;data:{liveFrameStatus:string}},visible:boolean){
return visible&&page._liveFrameStatus!==page.data.liveFrameStatus?{liveFrameStatus:page._liveFrameStatus}:{};
}
Page({
data:{reviewImageMessage:'',reviewFrameCopy:false,includedCount:0,comparisonCount:0,savedTitle:'',editingRecord:false,zoomGlide:false,contextCalendarOpen:false,contextTimeOpen:false,contextTimeMax:'23:59',modeIndicatorStyle:elasticTabStyle(0,0,2,true),focusIndicatorStyle:elasticTabStyle(0,0,2,true),sourceIndicatorStyle:elasticTabStyle(0,0,2,true),scopeIndicatorStyle:elasticTabStyle(0,0,3,true),...themeData(),captureRecoveryPending:0,captureRecoveryRestored:0,captureRecoveryError:'',...reviewTargets(null),writingOpen:false,metadataOpen:false,reviewImageFailed:false,reviewAudioSeekable:false,reviewImageReady:false,...reviewPhotoFit(354,650,354,300),...mediaReviewLayout(390,650),mediaHeaderHeight:88,pairedPhoto:null as ReturnType<typeof pairedEvidence>['pairedPhoto'],pairedAudio:null as ReturnType<typeof pairedEvidence>['pairedAudio'],pairedRows:[] as ReturnType<typeof pairedEvidence>['pairedRows'],pairedPhotoId:'',pairedAudioId:'',reviewOptionsOpen:false,reviewAudioPlaying:false,reviewAudioCurrent:0,reviewAudioDuration:0,reviewAudioTime:'00:00',reviewAudioLength:'--:--',...captureWorkspace(390,650),bufferReady:false,bufferCount:0,bufferStatus:'',captureBurst:false,captureRemaining:60,captureCard:null as {id:string;path:string;title:string;status:string;pixels?:string}|null,recoveryCount:0,pageVisible:true,fileMetadata:null as LocalPhotoMetadata|null,batching:false,batchProgress:'',currentName:'',clueHeight:46,photoFallback:false,importMode:'media',clueCollapsed:true,cameraShort:false,zoomProfile:'default',zoomOpen:false,savedDraft:null as Draft|null,latitude:'',longitude:'',liveActive:false,vkActive:false,liveText:'实时识别未开启',liveFrameStatus:'',liveTracks:[] as LiveTrack[],analysis:null as RecognitionResult|null,analyzing:false,isSample:false,contextOpen:false,observedDate:'',observedTime:'',placeName:'',today:beijingDate(),zoomText:'1.0',zoomEnabled:false,zoomWidth:320,zoomShift:0,zoomOctave:ZOOM_OCTAVE_PX,zoomSpan:0,railReset:0,rulerDragging:false,zoomTicks:zoomTicks(1,1,320),zoomShortcuts:zoomShortcuts(1),zoomRange:'相机准备中',imagePath:'',source:'album' as 'album'|'camera',birdName:'',notes:'',error:'',busy:false,picking:false,persisted:false,view:'live',height:600,mode:'quick',help:false,paused:false,demo:false,cameraReady:false,cameraUnavailable:false,cameraError:'',zoom:1,maxZoom:1,focus:'visual',expanded:false,audio:true,recording:false,recordSeconds:0,assets:[] as Evidence[],importKind:'gallery',currentId:'',mediaKind:'photo' as 'photo'|'video'|'audio',albumStatus:'',audioRecording:false,audioSeconds:0,audioPhase:'' },
_quickFallbackTimer:0 as ReturnType<typeof setTimeout>,
_buffer:null as CameraBuffer|null,_bufferGeneration:0,_bufferFrames:[] as BufferedFrame[],_bufferResults:null as Map<string,RecognitionResult>|null,_bufferJob:null as ReturnType<typeof startRecognition>|null,_bufferAnalysisGeneration:0,_bufferSecond:-1,
_imageCheck:0,_videoAttempt:0,_recoveryTimer:0,_photoFitGeneration:0,_metadataGeneration:0,_reviewPhotoSize:null as {width:number;height:number}|null,
_recovery:null as RecoveryFrames<LiveFrame>|null,
_unloaded:false,
_contextPickerId:'',_contextRevision:0,
_visible:true,
_captureGeneration:0,
_captureQueue:[] as Array<{asset:Evidence;feedback?:PhotoFeedback}>,_captureJob:null as ReturnType<typeof startRecognition>|null,_captureAnalysisGeneration:0,
_recordPending:false,
_videoStopping:false,
_photoPending:false,
_player:null as LocalAudioPlayback|null,
_audioSeeking:false,_audioSeekBefore:0,
_zoomSession:0,
_live:null as LiveVision|null,
_vkCamera:null as VkLiveCamera|null,
_vkLaunchTimer:0 as ReturnType<typeof setTimeout>,
_vkRetryFallback:false,
_vkAutoResume:false,
_liveGeneration:0,
_liveFrameStatus:'',
_liveTracksKey:'',_returnToRecord:false,_returnToImport:false,
_clueMeasureGeneration:0,_clueMeasureQueued:0,_clueLayoutSignature:'',
_zoomAt:0,_frame:null as LiveFrame|null,
_staleTimer:0 as ReturnType<typeof setTimeout>,
_viewport:null as {width:number;height:number}|null,
_batchGeneration:0,
_analysisGeneration:0,
_photoJob:null as ReturnType<typeof startRecognition>|null,
_zoomPending:null as number|null,
_zoomInFlight:false,
_zoomConfirmed:1,
_zoomDrag:null as {x:number;y:number;zoom:number;axis:''|'horizontal'|'vertical'}|null,
_zoomSuppressTap:false,
_pickToken: 0,
_camera:null as WechatMiniprogram.CameraContext|null,
_holdTimer:0 as ReturnType<typeof setTimeout>,
_recordTimer:0 as ReturnType<typeof setInterval>,
_suppressTap:false,
_holding:false,
_audioCapture:null as SpeechCapture|null,
_audioTimer:0 as ReturnType<typeof setInterval>,
onLoad(){bindTheme(this,true);
reclaimFrames([]);
this._recovery=new RecoveryFrames<LiveFrame>();this._bufferResults=new Map();
const box=layout();let zoomProfile='default';try{zoomProfile=cameraZoomProfile(wx.getDeviceInfo?.());}catch{/* Some simulator versions do not expose device info. */}this.setData({...captureWorkspace(box.width,box.height),...this.autoClueLayout(captureWorkspace(box.width,box.height).captureSplit),height:box.height,cameraShort:box.height<380,zoomProfile});this._camera=wx.createCameraContext();this.updateZoomView(1);this.resizeMedia();},
_clueToggled:false,
autoClueLayout(split:boolean){return this._clueToggled?{}:{clueCollapsed:!split,expanded:split,...visibleProgress(this,split)};},
_overlayBounds:null as {top:number;bottom:number}|null,
measureCameraViewport(){if(!this.data.liveActive||!wx.nextTick||!wx.createSelectorQuery)return;const generation=this._liveGeneration;wx.nextTick(()=>{const q=wx.createSelectorQuery().in(this);for(const selector of ['.viewfinder','.live-mode','.mode-caption','.live-bottom'])q.select(selector).boundingClientRect();q.exec(parts=>{if(generation!==this._liveGeneration||!this.data.liveActive)return;const rows=parts as Array<WechatMiniprogram.BoundingClientRectCallbackResult|null>,view=rows[0],mode=rows[1],caption=rows[2],bottom=rows[3];if(!view||!view.width)return;const prevV=this._viewport,prevB=this._overlayBounds,nextB={top:Math.max(8,(mode?.bottom||view.top)-view.top+8,(caption?.bottom||view.top)-view.top+8),bottom:this.data.captureSplit?view.height-8:Math.min(view.height-8,(bottom?.top||view.bottom)-view.top-8)};this._viewport={width:view.width,height:view.height};this._overlayBounds=nextB;const changed=!prevV||!prevB||Math.abs(prevV.width-view.width)>=1||Math.abs(prevV.height-view.height)>=1||Math.abs(prevB.top-nextB.top)>=1||Math.abs(prevB.bottom-nextB.bottom)>=1;if(changed&&this._frame){const frame=this._frame;this._liveTracksKey='';this.setData({liveTracks:trackOverlays(visibleTargets(frame),frame.width,frame.height,view.width,view.height,nextB)});}});});},
toggleWriting(){this.setData({writingOpen:!this.data.writingOpen});},
toggleMetadata(){this.setData({metadataOpen:!this.data.metadataOpen});},
chooseReviewTarget(event:WechatMiniprogram.TouchEvent){if(this.data.busy||this.data.batching)return;const rank=Number(event.currentTarget.dataset.rank);if(!this.data.analysis?.subjects.some(subject=>subject.rank===rank))return;const asset=this.data.assets.find(item=>item.id===this.data.currentId);
if(asset)asset.focusRank=rank;
this.setData({activeTargetRank:rank});this.projectCombined();},
toggleReviewOptions(){this.setData({reviewOptionsOpen:!this.data.reviewOptionsOpen});},
resizeMedia(){if(typeof wx.getWindowInfo!=='function')return;const box=layout(true);this.setData({...mediaReviewLayout(box.width,box.height),mediaHeaderHeight:box.headerHeight});this.fitReviewPhoto();},
onResize(){this._presetOrigin=null;if(this.data.zoomOpen)this.setData({railReset:this.data.railReset+1,rulerDragging:false});this._zoomSuppressTap=!!this._zoomDrag||this._zoomSuppressTap;this._clueSwiped=!!this._clueStart||this._clueSwiped;this._zoomDrag=null;this._clueStart=null;this._clueMeasureGeneration++;this._clueMeasureQueued=0;this._clueLayoutSignature='';if(this.data.view!=='live')this.resizeMedia();this.clearTracks();const box=layout(),ws=captureWorkspace(box.width,box.height);if(this.data.vkActive)this._vkCamera?.resize(ws.cameraPaneWidth,ws.cameraPaneHeight);this.setData({...ws,...this.autoClueLayout(ws.captureSplit),height:box.height,cameraShort:box.height<380},()=>this.measureCameraViewport());this.updateZoomView(this.data.zoom);this.measureClues();},

onShow() {bindTheme(this,true);this.refreshCaptureRecovery(); this._visible=true;const reviewId=takeObservationReview();if(reviewId){this.restoreObservation(reviewId);this.resizeMedia();}this._clueLayoutSignature='';this.setData({pageVisible:true,today:beijingDate()},()=>this.measureClues());selectTab(this, 2);if(this.data.view==='live'){this.setData({paused:false});this.updateZoomView(this.data.zoom);} },
onHide(){this._presetOrigin=null;this._zoomSuppressTap=!!this._zoomDrag||this._zoomSuppressTap;this._clueSwiped=!!this._clueStart||this._clueSwiped;this._zoomDrag=null;this._clueStart=null;this._contextRevision++;this.closeContextPickers();clearElasticTabs(this);this._clueMeasureGeneration++;this._clueMeasureQueued=0;this._clueLayoutSignature='';clearTimeout(this._recoveryTimer);this._imageCheck++;this._recovery?.clear();this.setData({recoveryCount:0,railReset:this.data.railReset+1,rulerDragging:false});this._visible=false;this.cancelCaptureAnalysis();this.releaseCapture();this.stopAudio();this.stopVision();releaseCameraEncoder();this.cancelAnalysis();this.resetZoomRequests();this.setData({pageVisible:false,cameraReady:false,recording:false,audioRecording:false,paused:true,liveFrameStatus:''});this.updateZoomView(this.data.zoom);},
onUnload() {unbindTheme(this);
if (!this.data.busy) reclaimFrames([]);
this._contextRevision++;this.closeContextPickers();clearTimeout(this._recoveryTimer);this._recovery?.clear();this._unloaded=true;clearElasticTabs(this);this._visible=false;this.cancelCaptureAnalysis();this.releaseCapture();this.stopAudio();this._audioCapture?.dispose();this._metadataGeneration++;this.stopVision();releaseCameraEncoder();this.cancelAnalysis();this.resetZoomRequests();this._clueMeasureGeneration++;this._pickToken++;this._holding=false;clearTimeout(this._holdTimer);clearInterval(this._recordTimer); },
restoreObservation(id:string){
try{const record=localRepository().list().find(item=>item.id===id);if(!record)return;
let asset=this.data.assets.find(item=>item.observationId===id);
if(!asset){asset=this.addEvidence(record.imagePath,record.mediaKind||'photo',record.source,!!record.sample,{name:record.mediaName});asset.id=record.communityDraft?.reference||record.id;asset.observationId=id;asset.persisted=true;asset.analysis=record.analysis;asset.confirmedTargets=record.targetConfirmations;
asset.focusRank=record.communityDraft?.analysis===record.analysis?.analysisId?record.communityDraft?.target||0:0;
asset.evidenceKind=record.evidenceKind|| (record.source==='album'?'import':undefined);
asset.timeSource=record.timeSource;
asset.manualTitle=record.manualTitle??(record.birdName!=='待鉴定'&&record.birdName!==targetNames(record.targetConfirmations||[],record.analysis?.analysisId||null));
asset.albumExported=record.albumExported;
if(record.source==='camera')asset.album=record.albumExported?'已保存到手机相册':record.albumExported===false?'上次保存相册未完成':'相册保存状态未知';
if(record.analysis)asset.status='已有分析 · 可复核';
asset.confirmed=record.targetConfirmations?.find(item=>item.analysis===record.analysis?.analysisId&&item.name===record.birdName);const point=record.communityDraft?.point;if(point?.system==='WGS84'){asset.latitude=String(point.latitude);asset.longitude=String(point.longitude);}asset.birdName=record.birdName==='待鉴定'?'':record.birdName;asset.notes=record.notes;asset.observedDate=record.observedDate||'';asset.observedTime=record.observedAt?.slice(11,16)||'';asset.placeName=record.placeName||'';}
this._returnToRecord=true;this._returnToImport=false;this.activateEvidence(asset.id);this.setData({view:'review',paused:true,cameraReady:false});
}catch(error){this.setData({error:errorText(error)});}
},
releaseCapture(){
this.stopCaptureBuffer();this._captureGeneration++;this._videoAttempt++;this._holding=false;clearTimeout(this._holdTimer);clearInterval(this._recordTimer);
const video=this.data.recording||this._recordPending||this._videoStopping,photo=this._photoPending;
this._recordPending=false;this._videoStopping=false;this._photoPending=false;
clearInterval(this._audioTimer);this._audioCapture?.dispose();this._audioCapture=null;
if(video)try{this._camera?.stopRecord({success:()=>{},fail:()=>{}});}catch{}
const patch={recording:false,audioRecording:false,...(video||photo?{busy:false}:{})};
if(!this._unloaded)this.setData(patch);else Object.assign(this.data,patch);
},
refreshImportSelection(value?:string){
const mode=value||this.data.importMode;
for(const item of this.data.assets)item.included=!!(item.selected&&!item.sample&&(item.kind==='photo'&&mode!=='audio'||item.kind==='audio'&&mode!=='media'));
const patch:Record<string,unknown>={includedCount:this.data.assets.filter(a=>a.included).length,comparisonCount:this.data.assets.filter(a=>a.selected&&!a.sample&&a.kind!=='video').length};this.data.assets.forEach((item,index)=>{patch['assets['+index+'].included']=item.included;});
this.setData(patch);this.projectCombined();
},
choose(event: WechatMiniprogram.TouchEvent) {if(!privateSpace()){hub('account');return;}
if (this.data.busy || this.data.picking) return;
const source = event.currentTarget.dataset.source === 'camera' ? 'camera' : 'album';
const collecting = this.data.view === 'import';
const token = ++this._pickToken;
this.setData({ picking: true });
choosePhoto([source]).then(path => {
if (token !== this._pickToken) return;
if(path){this.addEvidence(path,'photo',source);this.setData({imagePath:path,source,persisted:false,picking:false,photoFallback:false,error:'',view:collecting?'import':'review',mediaKind:'photo'});resetPageScroll(this);}else this.setData({picking:false});
}).catch(error => { if (token === this._pickToken) this.setData({ picking: false, error: errorText(error) }); });
},
retainReviewDraft(){const a=this.data.assets.find(item=>item.id===this.data.currentId);if(a){a.birdName=this.data.birdName;a.notes=this.data.notes;a.observedDate=this.data.observedDate;a.observedTime=this.data.observedTime;a.placeName=this.data.placeName;a.latitude=this.data.latitude;a.longitude=this.data.longitude;a.focusRank=this.data.activeTargetRank;}this.projectCombined();},
changeName(event:WechatMiniprogram.CustomEvent<{value:string}>){
if(this.data.busy||this.data.batching)return;
const asset=this.data.assets.find(item=>item.id===this.data.currentId);
if(asset)asset.manualTitle=!!event.detail.value.trim();
this.setData({birdName:event.detail.value});this.retainReviewDraft();
},
changeNotes(event: WechatMiniprogram.CustomEvent<{ value: string }>) { if(this.data.busy||this.data.batching)return;this.setData({ notes: event.detail.value });this.retainReviewDraft(); },
toggleContext(){if(!this.data.busy&&!this.data.batching)this.setData({contextOpen:!this.data.contextOpen,today:beijingDate()});},
openContextPicker(event:WechatMiniprogram.TouchEvent){
const key=String(event.currentTarget.dataset.key);if(this.data.busy||this.data.batching||!this._visible||!this.data.currentId||!['date','time'].includes(key)||key==='time'&&!this.data.observedDate)return;
this._contextRevision++;wx.hideKeyboard?.();this._contextPickerId=this.data.currentId;const today=beijingDate();this.setData({contextCalendarOpen:key==='date',contextTimeOpen:key==='time',today,contextTimeMax:this.data.observedDate===today?new Date(Date.now()+8*3600000).toISOString().slice(11,16):'23:59'});
},
closeContextPickers(){this._contextPickerId='';if(this.data.contextCalendarOpen||this.data.contextTimeOpen)this.setData({contextCalendarOpen:false,contextTimeOpen:false});},
contextDateChosen(event:WechatMiniprogram.CustomEvent<{from:string}>){this.commitContextPicker('observedDate',event.detail.from);},
contextTimeChosen(event:WechatMiniprogram.CustomEvent<{value:string}>){this.commitContextPicker('observedTime',event.detail.value);},
commitContextPicker(key:'observedDate'|'observedTime',value:string){
const valid=this._contextPickerId===this.data.currentId&&this._visible&&this.data.view==='review'&&(key==='observedDate'?this.data.contextCalendarOpen:this.data.contextTimeOpen);this.closeContextPickers();if(valid)this.changeContext({currentTarget:{dataset:{key}},detail:{value}} as unknown as WechatMiniprogram.CustomEvent<{value:string}>);
},
changeContext(event:WechatMiniprogram.CustomEvent<{value:string}>){
if(this.data.busy||this.data.batching)return;const key=String(event.currentTarget.dataset.key);
if(!['observedDate','observedTime','placeName'].includes(key))return;this._contextRevision++;
const input:ContextInput={observedDate:this.data.observedDate,observedTime:this.data.observedTime,placeName:this.data.placeName};
input[key as keyof ContextInput]=event.detail.value;
// A new day needs its own optional time, rather than inheriting a previous day's clock reading.
if(key==='observedDate'&&input.observedDate!==this.data.observedDate)input.observedTime='';
try{observationContext(input,new Date().toISOString());
const asset=this.data.assets.find(a=>a.id===this.data.currentId);
if(asset&&(key==='observedDate'||key==='observedTime')&&input[key]!==this.data[key])asset.timeSource='manual';
this.setData({...input,error:''});this.retainReviewDraft();}
catch(error){this.setData({error:error instanceof Error?error.message:'观察信息未更新，请重试。'});}
},
clearObservedDate(){if(this.data.busy||this.data.batching)return;this._contextRevision++;this.clearTimeSource();this.setData({observedDate:'',observedTime:'',error:''});this.retainReviewDraft();},
clearTimeSource(){const asset=this.data.assets.find(a=>a.id===this.data.currentId);if(asset)asset.timeSource='manual';},
clearObservedTime(){if(this.data.busy||this.data.batching)return;this._contextRevision++;this.clearTimeSource();this.setData({observedTime:'',error:''});this.retainReviewDraft();},
projectCombined(){const asset=this.data.assets.find(item=>item.id===this.data.currentId),targets=reviewTargets(this.data.analysis,asset?.confirmedTargets,this.data.activeTargetRank);if(JSON.stringify(targets)!==JSON.stringify({reviewSubjects:this.data.reviewSubjects,activeTargetRank:this.data.activeTargetRank,activeSubject:this.data.activeSubject,confirmedTargetCount:this.data.confirmedTargetCount}))this.setData(targets);const next=pairedEvidence(this.data.assets,this.data.importMode,this.data.currentId,this.data.pairedPhotoId,this.data.pairedAudioId);if(this.data.mediaKind!=='audio'&&next.pairedAudio?.path!==this.data.pairedAudio?.path){this.stopAudio();const duration=next.pairedAudio?.duration||0;this.setData({reviewAudioCurrent:0,reviewAudioTime:'00:00',reviewAudioPlaying:false,reviewAudioSeekable:false,reviewAudioDuration:duration,reviewAudioLength:duration?audioTime(duration):'--:--'});}else if(next.pairedAudio?.duration&&this.data.mediaKind!=='audio'&&!this.data.reviewAudioPlaying&&!this.data.reviewAudioDuration)this.setData({reviewAudioDuration:next.pairedAudio.duration,reviewAudioLength:audioTime(next.pairedAudio.duration)});if(JSON.stringify(next)!==JSON.stringify({pairedPhoto:this.data.pairedPhoto,pairedAudio:this.data.pairedAudio,pairedRows:this.data.pairedRows}))this.setData(next);},
encounter(){if(this.data.busy||this.data.batching||this.data.analyzing)return;this.retainReviewDraft();const items=this.data.assets.filter(a=>!a.sample&&a.kind!=='video'&&a.selected);if(!items.length){this.setData({error:'请先选择照片或声音，再打开对照报告。'});return;}const revision=sessionRevision();wx.navigateTo({url:'/encounter/review/index?from=identify',success:r=>{r.eventChannel.on('encounterResult',(v:{id:string;path:string;analysis:RecognitionResult})=>{const a=this.data.assets.find(a=>a.id===v.id&&a.path===v.path);if(this._unloaded||revision!==sessionRevision()||!a)return;if(a.birdName||a.confirmed||a.confirmedTargets?.length){this.setData({error:'新线索已保存到对照报告。'});return;}try{this.updatePhotoResult(a,v.analysis);}catch{this.setData({error:'新线索未完整回写，请打开独立报告。'});}});r.eventChannel.emit('evidence',{items,current:this.data.currentId});},fail:()=>this.setData({error:'相遇对照页尚未打开，原素材保留。'})});},
playReviewAudio(path:string){if(!path||!this._visible||this._unloaded)return;if(!this._player)this._player=new LocalAudioPlayback(()=>{if(!this._unloaded)this.setData({error:'音频播放失败。'});},state=>{if(this._unloaded)return;const asset=this.data.assets.find(a=>a.id===(this.data.mediaKind==='audio'?this.data.currentId:this.data.pairedAudio?.id));if(asset&&state.duration>0)asset.duration=state.duration;const duration=state.duration||asset?.duration||0;if(!state.seekable)this._audioSeeking=false;this.setData({reviewAudioPlaying:state.playing,reviewAudioSeekable:state.seekable,reviewAudioDuration:duration,reviewAudioLength:duration?audioTime(duration):'--:--',...(!this._audioSeeking?{reviewAudioCurrent:Math.min(duration||Infinity,state.current),reviewAudioTime:audioTime(Math.min(duration||Infinity,state.current))}:{})});});this._player.toggle(path);},
previewReviewAudio(e?:WechatMiniprogram.CustomEvent){if(e&&!this.audioSeekCurrent(e))return;const audio=this.data.mediaKind==='audio'?this.data.assets.find(a=>a.id===this.data.currentId):this.data.pairedAudio;if(audio)this.playReviewAudio(audio.path);},
preview() {if(!this._visible||this._unloaded)return;const path=this.data.imagePath||this.data.savedDraft?.path;if(this.data.mediaKind==='audio'){if(path)this.playReviewAudio(path);return;}if(path&&this.data.mediaKind==='photo')nativeCallbacks(wx.previewImage,{urls:[path],fail:()=>wx.showToast({title:'预览打开失败。',icon:'none'})},'image-preview');},
audioSeekCurrent(e:WechatMiniprogram.CustomEvent){const id=e.currentTarget?.dataset.id;return this._visible&&!this._unloaded&&(!id||id===(this.data.mediaKind==='audio'?this.data.currentId:this.data.pairedAudio?.id));},
previewAudioSeek(e:WechatMiniprogram.CustomEvent<{value:number}>){if(!this.audioSeekCurrent(e)||!this.data.reviewAudioSeekable)return;const value=Math.max(0,Math.min(this.data.reviewAudioDuration,Number(e.detail.value)/(e.currentTarget?.dataset.unit==='ms'?1000:1)));if(!Number.isFinite(value))return;if(!this._audioSeeking)this._audioSeekBefore=this.data.reviewAudioCurrent;this._audioSeeking=true;this.setData({reviewAudioCurrent:value,reviewAudioTime:audioTime(value)});},
seekAudio(e:WechatMiniprogram.CustomEvent<{value:number}>){if(!this.audioSeekCurrent(e))return;if(!this.data.reviewAudioSeekable){this.cancelAudioSeek();return;}this._audioSeeking=false;this._player?.seek(Number(e.detail.value)/(e.currentTarget?.dataset.unit==='ms'?1000:1));},
cancelAudioSeek(e?:WechatMiniprogram.CustomEvent){if(!this._audioSeeking||e&&!this.audioSeekCurrent(e))return;this._audioSeeking=false;this.setData({reviewAudioCurrent:this._audioSeekBefore,reviewAudioTime:audioTime(this._audioSeekBefore)});},
stopAudio(e?:WechatMiniprogram.CustomEvent){if(e&&!this.audioSeekCurrent(e))return;this._audioSeeking=false;this._audioSeekBefore=0;this._player?.stop();},
fitReviewPhoto(){const size=this._reviewPhotoSize;if(!size)return;const token=++this._photoFitGeneration;const apply=(width:number)=>{if(token===this._photoFitGeneration&&size===this._reviewPhotoSize&&!this._unloaded)this.setData(reviewPhotoFit(Math.max(1,width),this.data.mediaPaneHeight,size.width,size.height));};apply(this.data.mediaMainWidth-(this.data.mediaSplit?66:54));if(wx.nextTick&&wx.createSelectorQuery)wx.nextTick(()=>wx.createSelectorQuery().in(this).select(this.data.analysis?.subjects.length?'.review-targets':'.review-photo').boundingClientRect(bounds=>{if(bounds&&!Array.isArray(bounds)&&bounds.width)apply(bounds.width);}).exec());},
reviewPhotoEvent(e:WechatMiniprogram.CustomEvent){if(this._unloaded||!this._visible)return;return this.data.assets.find(a=>a.kind==='photo'&&a.id===this.data.currentId&&a.id===e.currentTarget?.dataset.id&&a.path===e.currentTarget?.dataset.path);},
reviewImageFailed(e:WechatMiniprogram.CustomEvent){if(this.reviewPhotoEvent(e)){
const check=++this._imageCheck,path=this.data.imagePath;
this.setData({reviewImageFailed:true,reviewImageReady:false,reviewImageMessage:'正在检查本机原图…'});
void originalHealth(path).then(message=>{if(check===this._imageCheck&&this.reviewPhotoEvent(e)&&this.data.reviewImageFailed)this.setData({reviewImageMessage:message});});
}},
retryReviewImage(){this._imageCheck++;if(this.data.mediaKind==='photo'&&this._visible&&!this._unloaded)this.setData({reviewImageFailed:false,reviewImageReady:false});},
reviewImageLoaded(e:WechatMiniprogram.CustomEvent<{width:number;height:number}>){const a=this.reviewPhotoEvent(e);if(a&&Number.isFinite(e.detail.width)&&Number.isFinite(e.detail.height)&&e.detail.width>0&&e.detail.height>0){a.resolution=Math.round(e.detail.width)+' × '+Math.round(e.detail.height)+' px';this._reviewPhotoSize={width:e.detail.width,height:e.detail.height};this.setData({assets:this.data.assets,reviewImageReady:true,reviewImageFailed:false});this.fitReviewPhoto();}},
save() {if(!privateSpace()){hub('account');return;}
if (this.data.busy || this.data.batching || this.data.picking || this.data.analyzing || !this.data.imagePath) return;
try{observationContext(this.data,new Date().toISOString());historicalFields(this.data.observedDate,this.data.observedTime,this.data.latitude,this.data.longitude);}
catch(error){this.setData({contextOpen:true,error:error instanceof Error?error.message:'请检查观察信息。'});return;}
this.retainReviewDraft();
// Freeze the selected draft while the filesystem acknowledges persistence.
const draft={id:this.data.currentId,source:this.data.source,birdName:this.data.birdName,notes:this.data.notes,mediaKind:this.data.mediaKind,observedDate:this.data.observedDate,observedTime:this.data.observedTime,placeName:this.data.placeName};
const selected=this.data.assets.find(a=>a.id===draft.id);
const share=this.draftObservation();
const snapshot={analysis:selected?.analysis,targetConfirmations:selected?.confirmedTargets?.slice(),manualTitle:selected?.manualTitle,timeSource:selected?.timeSource,evidenceKind:selected?.evidenceKind};
this.setData({ busy: true, error: '' });
const persist = this.data.persisted ? Promise.resolve(this.data.imagePath) : persistImage(this.data.imagePath);
persist.then(imagePath => {
// Retain the durable path even if the following storage write fails, so retry remains possible.
if(this.data.currentId===draft.id)this.setData({ imagePath, persisted: true });
if(selected){selected.path=imagePath;selected.persisted=true;this.setData({assets:this.data.assets});}
const savedDraft=share?{...share,path:imagePath}:null;
const repository=localRepository(),values={communityDraft:savedDraft||undefined,imagePath,source:draft.source,birdName:draft.birdName,notes:draft.notes,mediaKind:draft.mediaKind,mediaName:selected?.name,sample:!!selected?.sample,...snapshot,albumExported:selected?.albumExported,observedDate:draft.observedDate,observedTime:draft.observedTime,placeName:draft.placeName};
const record=selected?.observationId?repository.update(selected.observationId,values):repository.save(values);
if(selected)selected.observationId=record.id;
if(selected?.source==='camera')acknowledgeCaptureReceipt(selected.id);
this._pickToken++;
this.captureData({...(this.data.captureCard?.id===draft.id?{captureCard:null}:{}),savedDraft,savedTitle:record.birdName,busy:false,assets:this.data.assets.filter(a=>a.id!==draft.id),...(this.data.currentId===draft.id?{imagePath:'',birdName:'',notes:'',observedDate:'',observedTime:'',placeName:'',contextOpen:false,persisted:false,currentId:'',albumStatus:'',analysis:null,editingRecord:false}:{}),view:'review'});
if(!this.data.currentId&&this.data.assets.length)this.activateEvidence(this.data.assets[0].id);
this.refreshImportSelection();
wx.showToast({ title: '已保存在本机', icon: 'success' });
}).catch(error => this.setData({ busy: false, error: errorText(error) }));
},
mode(e:WechatMiniprogram.TouchEvent){const mode=String(e.currentTarget.dataset.id);if(!['quick','wait'].includes(mode)||this.data.busy||this.data.recording||mode===this.data.mode)return;moveElasticTab(this,'modeIndicatorStyle',this.data.mode==='wait'?1:0,mode==='wait'?1:0,2);if(mode==='wait')this.stopVision();this.stopCaptureBuffer();this.setData({mode,help:false,liveText:mode==='wait'?'按快门识别单张照片':'实时识别未开启'});if(this.data.cameraReady&&!this.data.paused&&!this.data.vkActive)this.startCaptureBuffer();},
help(){this.setData({help:!this.data.help},()=>this.measureClues());},
resetZoomRequests(){
  this._zoomSession++;this._zoomPending=null;this._zoomInFlight=false;
  if(!this._unloaded&&(this._zoomDrag||this.data.rulerDragging)){
    this._zoomSuppressTap=true;
    this.setData({rulerDragging:false,railReset:this.data.railReset+1});
  }
  this._zoomDrag=null;
},
zoomLimit(){return this.data.demo||this.data.vkActive?DEMO_MAX_ZOOM:this.data.maxZoom;},
_zoomScaleKey:'',_presetSwiped:false,_presetOrigin:null as {x:number;y:number}|null,
beginPresetSwipe(event:WechatMiniprogram.TouchEvent){
  this._presetSwiped=false;this._zoomSuppressTap=false;
  const t=event.touches[0];
  this._presetOrigin=event.touches.length===1&&t?{x:t.clientX,y:t.clientY}:null;
},
movePresetSwipe(event:WechatMiniprogram.TouchEvent){
  const p=this._presetOrigin,t=event.touches[0];
  if(event.touches.length!==1||!p||!t){this._presetOrigin=null;return;}
  const dx=Math.abs(t.clientX-p.x),dy=t.clientY-p.y;
  if(dx>10&&dx>Math.abs(dy)){this._presetOrigin=null;return;}
  if(dy>24&&dy>dx*1.2&&this.data.zoomOpen){
    this._presetOrigin=null;this._presetSwiped=true;this.openZoomPanel(false);
  }
},
endPresetSwipe(){this._presetOrigin=null;},
_toolsTop:0,
toolsScrolled(event:WechatMiniprogram.CustomEvent<{scrollTop:number}>){this._toolsTop=Math.max(0,event.detail.scrollTop);},
beginBodySwipe(event:WechatMiniprogram.TouchEvent){
  // Long results need native scrolling. The handle remains available to collapse them.
  if(this.data.captureScrollable&&this.data.expanded&&this._toolsTop>1){this._clueStart=null;return;}
  this.clueStart(event);
},
updateZoomView(raw:number){
const limit=this.zoomLimit(),value=cameraZoom(raw,limit),available=this.data.demo||this.data.vkActive||(this.data.cameraReady&&typeof this._camera?.setZoom==='function');
const enabled=available&&!this.data.paused&&limit>1;
const range=this.data.demo?'示例变焦 1.0–5.0×':this.data.vkActive?'实时变焦 1.0–5.0×':this.data.cameraError?'相机不可用':this.data.paused?'取景已暂停':!this.data.cameraReady?'相机准备中':!available?'当前环境不提供变焦':limit<=1?'当前相机仅支持 1.0×':'当前相机 1.0–'+limit.toFixed(1)+'×';
// All tick positions are logarithmic. A change of magnification translates
// the same scale by a constant amount. Never resend it on every touch sample.
const key=limit+'|'+this.data.zoomProfile;
const shifted=-Math.round(Math.log2(value)*ZOOM_OCTAVE_PX*100)/100;
const patch:Record<string,unknown>={};
if(this._zoomScaleKey!==key){
  this._zoomScaleKey=key;
  patch.zoomSpan=ZOOM_OCTAVE_PX*Math.log2(limit);
  patch.zoomTicks=zoomTicks(1,limit,2*ZOOM_OCTAVE_PX*Math.log2(limit));
  patch.zoomShortcuts=zoomShortcuts(limit,this.data.zoomProfile);
}
if(enabled!==this.data.zoomEnabled)patch.zoomEnabled=enabled;
if(range!==this.data.zoomRange)patch.zoomRange=range;
if(value!==this.data.zoom||shifted!==this.data.zoomShift||this.data.zoomText!==value.toFixed(1)){
  Object.assign(patch,{zoom:value,zoomText:value.toFixed(1),zoomShift:shifted});
}
if(Object.keys(patch).length)this.setData(patch);
},
pause(){this.stopVision();if(!this.data.paused)this.releaseCapture();this.resetZoomRequests();this.setData({paused:!this.data.paused,cameraReady:false},()=>this.measureClues?.());this.updateZoomView(this.data.zoom);},
demo(){if(this.data.busy||this.data.recording)return;this.releaseCapture();this.stopVision();this.resetZoomRequests();this._zoomConfirmed=1;this.setData({demo:!this.data.demo,cameraError:'',paused:false,cameraReady:false,maxZoom:1},()=>this.measureClues?.());this.updateZoomView(1);},
cameraReady(e:WechatMiniprogram.CustomEvent<{maxZoom:number|string}>){
if(this._unloaded||!this._visible||this.data.view!=='live'||this.data.paused||this.data.vkActive)return;
this.resetZoomRequests();this._zoomConfirmed=1;this.setData({cameraReady:true,cameraError:'',maxZoom:cameraZoomMax(e.detail.maxZoom)},()=>this.measureClues?.());
this.startCaptureBuffer();
const desired=cameraZoom(this.data.zoom,this.data.maxZoom);this.updateZoomView(desired);if(desired>1&&this.data.zoomEnabled){this._zoomPending=desired;this.flushZoom();}
},
cameraError(e:WechatMiniprogram.CustomEvent<{errMsg:string}>){if(!this._visible||this._unloaded||this.data.vkActive)return;const unsupported=/not supported.*developer tools/i.test(e.detail?.errMsg||'');if(unsupported&&this.data.cameraUnavailable)return;if(unsupported)this.setData({cameraUnavailable:true});this.stopCaptureBuffer();this.stopVision();console.warn('[Bird Assistant] camera');this.resetZoomRequests();this._zoomConfirmed=1;this.setData({cameraReady:false,maxZoom:1,cameraError:'相机不可用，可导入素材或查看示例。'},()=>this.measureClues?.());this.updateZoomView(1);},
cameraStopped(){if(this.data.paused||this.data.vkActive)return;this.stopCaptureBuffer();this.stopVision();this.resetZoomRequests();this.setData({cameraReady:false,paused:true},()=>this.measureClues?.());this.updateZoomView(this.data.zoom);},
zoom(e:WechatMiniprogram.TouchEvent){if(this._zoomSuppressTap){this._zoomSuppressTap=false;return;}if(!this.data.zoomGlide)this.setData({zoomGlide:true});this.setZoom(Number(e.currentTarget.dataset.zoom));},
zoomPreset(e:WechatMiniprogram.TouchEvent){if(this._presetSwiped){this._presetSwiped=false;return;}this._zoomSuppressTap=false;if(!this.data.zoomGlide)this.setData({zoomGlide:true});this.setZoom(Number(e.currentTarget.dataset.zoom));},
zoomNudge(e:WechatMiniprogram.TouchEvent){this.setZoom(this.data.zoom+Number(e.currentTarget.dataset.delta));},
zoomStart(e:WechatMiniprogram.TouchEvent){if(this.data.rulerDragging||this.data.zoomGlide)this.setData({rulerDragging:false,zoomGlide:false});const touch=e.touches[0];this._zoomSuppressTap=false;if(touch)this._zoomDrag={x:touch.clientX,y:touch.clientY||0,zoom:this.data.zoom,axis:''};},
zoomMove(e:WechatMiniprogram.TouchEvent & {ruler?:boolean}){
const drag=this._zoomDrag,touch=e.touches[0];if(!drag||!touch)return;
const dx=touch.clientX-drag.x,dy=(touch.clientY||0)-drag.y;
if(!drag.axis&&Math.max(Math.abs(dx),Math.abs(dy))>(e.ruler?4:10))drag.axis=Math.abs(dy)>Math.abs(dx)*1.2?'vertical':'horizontal';
if(drag.axis==='vertical'){
if(Math.abs(dy)>28){if(this.data.zoomOpen!==(dy<0))this.openZoomPanel(dy<0);this._zoomSuppressTap=true;}
}else if(drag.axis==='horizontal'){
  this._zoomSuppressTap=true;
  if(e.ruler&&this.data.zoomOpen&&this.data.zoomEnabled&&!this.data.rulerDragging)this.setData({rulerDragging:true});
  this.setZoom(zoomFromDrag(drag.zoom,dx,this.zoomLimit()));
}
},
zoomEnd(){
  this._zoomDrag=null;
  if(this.data.rulerDragging)this.setData({rulerDragging:false});
  this.measureClues();
},
setZoom(raw:number){
if(!Number.isFinite(raw)||!this.data.zoomEnabled)return;
const value=cameraZoom(raw,this.zoomLimit());if(value===this.data.zoom)return;
if(this.data.error.startsWith('变焦未完成'))this.setData({error:''});this.updateZoomView(value);if(this.data.demo)return;
if(this.data.vkActive){this._vkCamera?.setZoom(value);return;}
this._zoomPending=value;this.flushZoom();
},
flushZoom(){
if(this._zoomInFlight||this._zoomPending===null||!this._camera||!this.data.cameraReady)return;
const value=this._zoomPending,session=this._zoomSession;this._zoomPending=null;this._zoomInFlight=true;
this._camera.setZoom({zoom:value,success:r=>{
if(session!==this._zoomSession)return;this._zoomInFlight=false;
if(this.data.liveActive&&Math.abs(r.zoom-this._zoomConfirmed)>.04){this._zoomAt=Date.now();this.clearTracks();}
this._zoomConfirmed=cameraZoom(r.zoom,this.data.maxZoom);
if(this._zoomPending===this._zoomConfirmed)this._zoomPending=null;
if(this._zoomPending===null)this.updateZoomView(this._zoomConfirmed);else this.flushZoom();
},fail:()=>{
if(session!==this._zoomSession)return;this._zoomInFlight=false;
if(this._zoomPending!==null)this.flushZoom();else{this.updateZoomView(this._zoomConfirmed);this.setData({error:'变焦失败，已恢复上次倍率。'});}
}});
},
_clueStart:null as {x:number;y:number}|null,_clueSwiped:false,
toggleClues(){if(this._clueSwiped){this._clueSwiped=false;return;}this._clueToggled=true;this.setData({clueCollapsed:!this.data.clueCollapsed,...(this.data.clueCollapsed&&!this.data.captureSplit?{zoomOpen:false}:{}),...visibleProgress(this,this.data.clueCollapsed&&this.data.expanded)},()=>this.measureClues());},
clueStart(event:WechatMiniprogram.TouchEvent){const touch=event.touches.length===1?event.touches[0]:null;this._clueSwiped=false;this._clueStart=touch?{x:touch.clientX,y:touch.clientY}:null;},
clueMove(event:WechatMiniprogram.TouchEvent){if(event.touches.length!==1){this._clueStart=null;return;}const touch=event.touches[0],start=this._clueStart;if(!touch||!start)return;const dy=touch.clientY-start.y;if(Math.abs(dy)>24&&Math.abs(dy)>Math.abs(touch.clientX-start.x)){this._clueStart=null;this._clueSwiped=true;this._clueToggled=true;if(this.data.clueCollapsed!==(dy>0))this.setData({clueCollapsed:dy>0,...(dy<0&&!this.data.captureSplit?{zoomOpen:false}:{}),...visibleProgress(this,dy<0&&this.data.expanded)});}},
clueEnd(){this._clueStart=null;this.measureClues();},
focus(e:WechatMiniprogram.TouchEvent){
 const next=String(e.currentTarget.dataset.id);
 if((next!=='visual'&&next!=='audio')||next===this.data.focus)return;
 moveElasticTab(this,'focusIndicatorStyle',this.data.focus==='audio'?1:0,next==='audio'?1:0,2);
 this.setData({focus:next},()=>this.measureClues());
},expand(){this._clueToggled=true;const expanded=!this.data.expanded;this.setData({expanded,...visibleProgress(this,expanded&&!this.data.clueCollapsed)},()=>this.measureClues());},toggleAudio(){this.setData({audio:!this.data.audio});},
import(){if(!privateSpace()){hub('account');return;}this.releaseCapture();this.stopVision();this.cancelAnalysis();this.resetZoomRequests();this.setData({view:'import',paused:true,cameraReady:false,error:''});this.resizeMedia();this.updateZoomView(this.data.zoom);resetPageScroll(this);},importKind(e:WechatMiniprogram.TouchEvent){moveElasticTab(this,'sourceIndicatorStyle',this.data.importKind==='audio'?1:0,e.currentTarget.dataset.id==='audio'?1:0,2);this.setData({importKind:String(e.currentTarget.dataset.id)});},
async receiveFiles(files:PickedMedia[],token:number){
try{const accepted=await acceptPickedMedia(files,()=>token===this._pickToken&&!this._unloaded);
if(token!==this._pickToken||this._unloaded)return;
for(const file of accepted)this.addEvidence(file.path,file.kind,'album',false,{name:file.name,size:file.size,duration:file.duration});
this.setData({picking:false,photoFallback:false});
}catch{if(token===this._pickToken&&!this._unloaded)this.setData({picking:false,error:'素材验证失败，请重新选择。'});}
},
chooseFiles(){
if(!privateSpace()){hub('account');return;}
if(this.data.picking||this.data.busy||this.data.batching)return;const token=++this._pickToken;this.setData({picking:true,error:''});
if(this.data.importKind==='audio'){
nativeCallbacks(wx.chooseMessageFile,{count:6,type:'file',extension:['mp3','wav','m4a','aac','mp4','ogg'],success:r=>{void this.receiveFiles(r.tempFiles.map(f=>({path:f.path,kind:'audio',name:f.name,size:f.size})),token);},fail:e=>{if(token!==this._pickToken||this._unloaded)return;this.setData({picking:false});if(!/cancel/i.test(e.errMsg))this.setData({error:'音频选择失败。'});}},'media-picker');return;
}
if(typeof wx.chooseImage==='function'){
nativeCallbacks(wx.chooseImage,{count:6,sizeType:['original'],sourceType:['album'],success:r=>{void this.receiveFiles(r.tempFilePaths.map((path,index)=>({path,kind:'photo',size:r.tempFiles?.[index]?.size})),token);},fail:e=>{if(token!==this._pickToken||this._unloaded)return;this.setData({picking:false,error:/cancel/i.test(e.errMsg)?'':'照片选择失败，请检查相册权限。'});}},'media-picker');return;
}
if(typeof wx.chooseMedia!=='function'){this.setData({picking:false,photoFallback:true,error:'媒体选择器不可用，请使用下方照片选择。'});return;}
nativeCallbacks(wx.chooseMedia,{count:6,mediaType:['image','video'],sizeType:['original'],sourceType:['album'],success:r=>{void this.receiveFiles(r.tempFiles.map(f=>({path:f.tempFilePath,kind:f.fileType==='video'?'video':'photo',size:f.size,duration:f.duration})),token);},fail:e=>{if(token!==this._pickToken||this._unloaded)return;this.setData({picking:false});if(!/cancel/i.test(e.errMsg))this.setData({photoFallback:true,error:'素材选择失败，请使用下方照片选择。'});}},'media-picker');
},
captureImport(){if(!privateSpace()){hub('account');return;}
 if(!this._visible||this._unloaded||this.data.view!=='import'||this.data.importKind==='audio'||this.data.picking||this.data.busy||this.data.batching)return;
 if(typeof wx.chooseMedia!=='function'){this.setData({error:'此设备暂不能直接拍照导入，请用系统相机拍摄后选择原照片。'});return;}
 const token=++this._pickToken;
 this.setData({picking:true,error:''});
 nativeCallbacks(wx.chooseMedia,{count:1,mediaType:['image'],sourceType:['camera'],sizeType:['original'],
  success:r=>{
   if(token!==this._pickToken||this._unloaded)return;
   const item=r.tempFiles?.[0];
   if(!item?.tempFilePath||item.fileType==='video'){this.setData({picking:false,error:'未获取到照片，请重试。'});return;}
   void this.receiveFiles([{kind:'photo',path:item.tempFilePath,name:'拍照导入',size:item.size}],token);
  },fail:e=>{if(token===this._pickToken&&!this._unloaded)this.setData({picking:false,error:/cancel/i.test(e.errMsg)?'':'拍照未完成，可改用系统相机拍摄后选择原照片。'});}
 },'media-picker');
},
chooseVideos(){
if(!privateSpace()){hub('account');return;}
if(this.data.picking||this.data.busy||this.data.batching)return;const token=++this._pickToken;this.setData({picking:true,error:''});
nativeCallbacks(wx.chooseMedia,{count:6,mediaType:['video'],sizeType:['original'],sourceType:['album'],success:r=>{void this.receiveFiles(r.tempFiles.map(f=>({path:f.tempFilePath,kind:'video',size:f.size,duration:f.duration})),token);},fail:e=>{if(token===this._pickToken&&!this._unloaded)this.setData({picking:false,error:/cancel/i.test(e.errMsg)?'':'视频选择失败。'});}},'media-picker');
},
addEvidence(path:string,kind:Evidence['kind'],source:Evidence['source'],sample=false,info:{name?:string;size?:number;duration?:number}={}){this._contextRevision++;this.closeContextPickers();this.stopAudio();this.cancelAnalysis();this._reviewPhotoSize=null;this.retainReviewDraft();const name=(info.name||((kind==='audio'?path.split('/').pop():'')||(kind==='photo'?'照片':'视频')+' '+(this.data.assets.length+1))).replace(/[\x00-\x1f]/g,'').replace(/^(.{140})[\s\S]*(.{20})$/,'$1…$2');const a:Evidence={evidenceKind:source==='album'?'import':kind==='photo'?'shutter':'recording',included:false,selected:!sample&&kind!=='video',name,...fileNameParts(name),duration:info.duration,sizeLabel:(info.size?info.size>=1048576?(info.size/1048576).toFixed(1)+' MB':Math.ceil(info.size/1024)+' KB':'')+(info.duration?' · '+Math.round(info.duration)+' 秒':''),status:sample?'示例 · 不参与识别':kind==='video'?'视频 · 私人保留':'未识别',id:'e-'+Date.now()+'-'+Math.random().toString(36).slice(2,5),path,kind,source,sample,persisted:sample,album:source==='camera'?'尚未保存到相册':'保留设备原件',birdName:'',notes:'',observedDate:'',observedTime:'',placeName:''};this.setData({reviewImageFailed:false,reviewImageReady:false,reviewAudioSeekable:false,fileMetadata:null,editingRecord:false,savedDraft:null,savedTitle:'',...reviewTargets(null),currentName:name,...fileNameParts(name),reviewAudioCurrent:0,reviewAudioTime:'00:00',reviewAudioDuration:kind==='audio'?info.duration||0:0,reviewAudioLength:kind==='audio'&&info.duration?audioTime(info.duration):'--:--',latitude:'',longitude:'',analysis:null,isSample:sample,assets:[...this.data.assets,a],currentId:a.id,imagePath:path,mediaKind:kind,source,persisted:sample,albumStatus:a.album,birdName:'',notes:'',observedDate:'',observedTime:'',placeName:'',contextOpen:false,error:''});this.refreshImportSelection();if(kind==='photo'&&!sample){const generation=this._metadataGeneration;void readLocalPhotoMetadata(path).then(fileMetadata=>{if(generation!==this._metadataGeneration)return;const current=this.data.assets.find(item=>item.id===a.id);if(!current)return;current.fileMetadata=fileMetadata;this.setData({assets:this.data.assets,...(this.data.currentId===a.id?{fileMetadata}:{})});});}return a;},
importMode(e:WechatMiniprogram.TouchEvent){if(this.data.batching||this.data.analyzing)return;const mode=String(e.currentTarget.dataset.id);if(['media','audio','both'].includes(mode)){moveElasticTab(this,'scopeIndicatorStyle',['media','audio','both'].indexOf(this.data.importMode),['media','audio','both'].indexOf(mode),3);this.setData({importMode:mode,error:''});this.refreshImportSelection(mode);}},
toggleImportEvidence(e:WechatMiniprogram.TouchEvent){
if(this.data.batching)return;const a=this.data.assets.find(item=>item.id===e.currentTarget.dataset.id);
if(!a)return;if(a.sample||a.kind==='video'){this.setData({error:a.sample?'示例仅供体验，请导入真实素材。':'请选择照片或录音进行识别。'});return;}
const include=!a.included;a.selected=include;if(include&&((a.kind==='photo'&&this.data.importMode==='audio')||(a.kind==='audio'&&this.data.importMode==='media'))){moveElasticTab(this,'scopeIndicatorStyle',['media','audio','both'].indexOf(this.data.importMode),2,3);this.setData({importMode:'both'});}this.refreshImportSelection();this.setData({error:''});
},
previewEvidence(e:WechatMiniprogram.TouchEvent){if(this.data.batching)return;this.selectEvidence(e);this.review();},
async analyseSelected(){
if(this.data.view!=='review'||this.data.analyzing||this.data.batching||this.data.busy||this.data.picking)return;
const mode=this.data.importMode,selected=this.data.assets.filter(a=>a.selected&&!a.sample&&(a.kind==='photo'&&mode!=='audio'||a.kind==='audio'&&mode!=='media'));
if(!selected.length||mode==='both'&&(!selected.some(a=>a.kind==='photo')||!selected.some(a=>a.kind==='audio'))){this.setData({error:mode==='both'?'请至少选择一张照片和一段声音。':'请先选择要识别的素材。'});return;}
const pending=selected.filter(asset=>!asset.analysis);
if(!pending.length){this.setData({error:'所选素材已有结果，可直接查看或重新识别。'});return;}
const token=++this._batchGeneration;this.setData({batching:true,error:'',batchProgress:'准备识别 '+pending.length+' 份新素材'});
let completed=0,failed=0;
try{for(let i=0;i<pending.length;i++){
if(token!==this._batchGeneration||this.data.view!=='review')return;
const asset=pending[i];this.activateEvidence(asset.id);asset.status='识别中';this.setData({assets:this.data.assets,batchProgress:'正在识别 '+(i+1)+' / '+pending.length});
const done=await this.analyse();
if(token!==this._batchGeneration||this.data.view!=='review')return;
if(done){completed++;asset.status=asset.analysis?.state==='candidate'?'候选待复核':'已分析 · 查看结果';}else{failed++;asset.status=this.data.error||'未完成，可重试';}
this.setData({assets:this.data.assets});
}
this.setData({batchProgress:'已完成 '+completed+' / '+pending.length+(failed?' · '+failed+' 份未完成，可重试':''),error:''});
}finally{if(token===this._batchGeneration)this.setData({batching:false});}
},
continueReview(){if(!this.data.assets.length||this.data.picking||this.data.busy)return;this.review();if(!this.data.currentId)this.activateEvidence(this.data.assets[0].id);this.refreshImportSelection();},
addSample(){this.addEvidence('/assets/samples/field-0.png','photo','album',true);},
review(){
if(this.data.view!=='review'){this._returnToImport=this.data.view==='import';this._returnToRecord=false;}
if(this.data.view==='live'&&this._bufferFrames.length){
 const selected=this.data.currentId;
 this._buffer?.stop(false);this.stopVision();this.setData({paused:true,cameraReady:false,bufferReady:false});
 this.retainBufferFrames(this._bufferFrames.slice(0,3),new Map(this._bufferResults||[]),selected);return;
}
this.releaseCapture();this.cancelAnalysis();this.stopVision();this.resetZoomRequests();this.setData({view:'review',paused:true,cameraReady:false,error:''});this.resizeMedia();this.updateZoomView(this.data.zoom);resetPageScroll(this);},
selectEvidence(e:WechatMiniprogram.TouchEvent){if(this.data.busy||this.data.batching)return;const id=String(e.currentTarget.dataset.id);if(!this.data.assets.some(a=>a.id===id))return;this.cancelAnalysis();this.activateEvidence(id);},
activateEvidence(id:string){const a=this.data.assets.find(item=>item.id===id);if(!a)return;this._contextRevision++;this.closeContextPickers();this.stopAudio();this._reviewPhotoSize=null;this.setData({reviewImageReady:false,reviewImageFailed:false,reviewAudioSeekable:false});this.retainReviewDraft();this.setData({...(a.kind==='photo'?{pairedPhotoId:a.id}:a.kind==='audio'?{pairedAudioId:a.id}:{}),editingRecord:!!a.observationId,...reviewTargets(a.analysis,a.confirmedTargets,a.focusRank||a.confirmed?.rank),metadataOpen:false,reviewFrameCopy:a.evidenceKind==='live-frame'||a.evidenceKind==='sample-frame',currentName:a.name,...fileNameParts(a.name),reviewAudioCurrent:0,reviewAudioTime:'00:00',reviewAudioDuration:a.kind==='audio'?a.duration||0:0,reviewAudioLength:a.kind==='audio'&&a.duration?audioTime(a.duration):'--:--',analysis:a.analysis||null,isSample:a.sample,latitude:a.latitude||'',longitude:a.longitude||'',currentId:a.id,fileMetadata:a.fileMetadata||null,imagePath:a.path,mediaKind:a.kind,source:a.source,persisted:a.persisted,albumStatus:a.album,birdName:a.birdName||'',notes:a.notes||'',observedDate:a.observedDate||'',observedTime:a.observedTime||'',placeName:a.placeName||'',error:''});this.projectCombined();},
removeEvidence(e:WechatMiniprogram.TouchEvent){if(this.data.busy||this.data.batching)return;const id=String(e.currentTarget.dataset.id),active=this.data.currentId===id,removedIndex=this.data.assets.findIndex(a=>a.id===id);if(this.data.pairedAudio?.id===id)this.stopAudio();if(active){this._contextRevision++;this.closeContextPickers();this.stopAudio();this.cancelAnalysis();}const assets=this.data.assets.filter(a=>a.id!==id);this.setData({assets,...(this.data.captureCard?.id===id?{captureCard:null}:{}),...(active?{currentId:'',analysis:null,...reviewTargets(null),fileMetadata:null,imagePath:'',currentName:'',mediaKind:'photo',reviewImageReady:false,birdName:'',notes:'',observedDate:'',observedTime:'',placeName:'',latitude:'',longitude:'',contextOpen:false,writingOpen:false,metadataOpen:false,reviewOptionsOpen:false,albumStatus:'',persisted:false,isSample:false,error:''}:{})});
if(active&&assets.length)this.activateEvidence(assets[Math.min(Math.max(0,removedIndex),assets.length-1)].id);this.refreshImportSelection();reclaimFrames(this.data.assets.map(asset => asset.path));
},
cancelAnalysis(){
this._batchGeneration++;
if(this.data.batching){const assets=this.data.assets.map(a=>a.status==='识别中'?{...a,status:'已取消，可重试'}:a);this.setData({batching:false,batchProgress:'已取消；已完成的结果保留',assets});}
this._analysisGeneration++;
this._photoJob?.cancel();this._photoJob=null;
if(this.data.analyzing)this.setData({analyzing:false});
},
async usePhotoMetadata(){
const asset=this.data.assets.find(item=>item.id===this.data.currentId);
if(!asset||asset.sample||asset.kind!=='photo'||this.data.analyzing||this.data.batching||!this._visible)return;
const revision=++this._contextRevision,current=()=>this._visible&&!this._unloaded&&revision===this._contextRevision&&asset.id===this.data.currentId&&this.data.view==='review';
try{
const metadata=await readPhotoMetadata(asset.path);
if(!current())return;
if(!metadata.date&&metadata.latitude===undefined){this.setData({error:'未读到拍摄时间或 GPS，可手动填写。'});return;}
const location=metadata.latitude===undefined?'地点未知':`${metadata.latitude.toFixed(5)}, ${metadata.longitude?.toFixed(5)}`;
const reply=await showAppModal({title:'使用照片的拍摄信息？',content:[metadata.date||'日期未知',metadata.time||'',location].join(' ')+(metadata.latitude===undefined?'':'。采用后，识别时会将坐标发送给识别服务，可在识别前清空。'),confirmText:'采用'});
if(!reply.confirm||!current())return;
const input={observedDate:metadata.date||this.data.observedDate,observedTime:metadata.date?metadata.time||'':this.data.observedTime,placeName:this.data.placeName};
observationContext(input,new Date().toISOString());
if(metadata.date)asset.timeSource='photo';
this.setData({...input,
latitude:metadata.latitude?.toFixed(6)??this.data.latitude,longitude:metadata.longitude?.toFixed(6)??this.data.longitude,error:''});
this.retainReviewDraft();
}catch(error){if(current())this.setData({error:error instanceof Error?error.message:'照片信息读取失败，可手动填写。'});}
},
changeCoordinate(event:WechatMiniprogram.CustomEvent<{value:string}>){
const key=event.currentTarget.dataset.key;
if(this.data.busy||this.data.analyzing||!['latitude','longitude'].includes(key))return;this._contextRevision++;
if(key==='latitude')this.setData({latitude:event.detail.value});
if(key==='longitude')this.setData({longitude:event.detail.value});
this.retainReviewDraft();
},
reanalyseCurrent(){
const recheck=this.data.source==='camera' && (this.data.activeSubject?.candidates[0]||this.data.analysis?.candidates[0])?.scoreType==='relative_similarity';
return this.analyse(recheck);
},
async analyse(recheck=false){
const asset=this.data.assets.find(item=>item.id===this.data.currentId);
if(!asset||this.data.busy||this.data.analyzing)return;
if(asset.sample||asset.kind==='video'){
this.setData({error:asset.sample?'示例图片仅供体验。':'请先选择照片或录音。'});return;
}
if(asset.observationId)this.cancelCaptureAnalysis();
const generation=++this._analysisGeneration;
this.setData({analyzing:true,error:''});
try{
observationContext(this.data,new Date().toISOString());
const fields=historicalFields(this.data.observedDate,this.data.observedTime,this.data.latitude,this.data.longitude);
if(asset.kind==='audio'){const input={kind:'audio' as const,filePath:asset.path,reference:asset.id};this._photoJob=recognitionAvailable('audio')?recognizeWithProvider(input):startAudioRecognition(input);}
else{
const connection=await connectVision();
if(generation!==this._analysisGeneration)return;
const image=await photoBytes(asset.path);
if(generation!==this._analysisGeneration)return;
const requestFields=recheck?{...fields,live_review_reason:'ambiguous_candidates'}:fields;
this._photoJob=startRecognition(photoTransport(connection,image,requestFields),{kind:'photo',filePath:asset.path,reference:asset.id});
}
const result=await this._photoJob.result;
if(generation!==this._analysisGeneration)return;
if(asset.kind==='photo'){
if(recheck && !result.subjects.some(subject=>subject.candidates[0]?.scoreType==='dongniao_confidence')){
this.setData({error:'懂鸟未返回候选结果。'});return false;
}
result.photoContext=fields;
const live=asset.analysis?.subjects.some(s=>s.fromLiveReview);
const fresh=result.subjects.some(s=>s.candidates[0]?.scoreType==='dongniao_confidence');
this.updatePhotoResult(asset,live&&!fresh?reconcilePhoto(asset.analysis,result):result,recheck);
}else{
asset.analysis=result;
if(asset.observationId)localRepository().update(asset.observationId,{analysis:result});
this.setData({analysis:result});
}
this.projectCombined();return true;
}catch(error){
if(generation!==this._analysisGeneration)return;
const message=error instanceof Error?error.message:'照片处理失败，请重新选择照片。';
const reference=error instanceof RecognitionError && error.requestId?' · 请求号 '+error.requestId:'';
this.setData({error:message+reference});
}finally{
if(generation===this._analysisGeneration){this._photoJob=null;this.setData({analyzing:false});}
}
},
candidateInfo(event:WechatMiniprogram.TouchEvent){
const subject=this.data.analysis?.subjects.find(item=>item.rank===Number(event.currentTarget.dataset.subject));
const candidate=subject?.candidates.find(item=>item.rank===Number(event.currentTarget.dataset.rank));
if(candidate?.speciesId)hub('species',candidate.speciesId);
else wx.showToast({title:'该鸟种资料待补充。',icon:'none'});
},
confirmCandidate(event:WechatMiniprogram.TouchEvent){
if(this.data.busy||this.data.batching||this.data.analysis?.example)return;
const selection=event.currentTarget.dataset;this.selectCandidate(Number(selection.subject),Number(selection.rank));
},
confirmAudioCandidate(event:WechatMiniprogram.TouchEvent){
const result=this.data.analysis;if(this.data.busy||this.data.batching||this.data.analyzing||result?.kind!=='audio'||result.example)return;
const candidate=result.candidates.find(item=>item.rank===Number(event.currentTarget.dataset.rank));
const asset=this.data.assets.find(item=>item.id===this.data.currentId);
if(candidate&&asset?.kind==='audio'){this.setData({birdName:candidate.name});this.retainReviewDraft();}
},
selectCandidate(subjectRank:number,rank:number){
const subject=this.data.analysis?.subjects.find(item=>item.rank===subjectRank);
const candidate=subject?.candidates.find(item=>item.rank===rank);
const asset=this.data.assets.find(item=>item.id===this.data.currentId);
if(!asset||!candidate||!subject||this.data.busy||this.data.batching||this.data.analyzing||this.data.analysis?.example)return;
const analysis=this.data.analysis?.analysisId||null;
asset.confirmed={rank:subject.rank,species:candidate.speciesId,name:candidate.name,analysis};
asset.confirmedTargets=[...(asset.confirmedTargets||[]).filter(t=>t.analysis!==analysis||t.rank!==subjectRank),asset.confirmed];
this.setData({activeTargetRank:subjectRank,...(!asset.manualTitle?{birdName:targetNames(asset.confirmedTargets,analysis)}:{})});
this.retainReviewDraft();
},
clearCandidate(){
if(this.data.busy||this.data.batching||this.data.analyzing)return;
const asset=this.data.assets.find(item=>item.id===this.data.currentId);
if(!asset)return;
const analysis=this.data.analysis?.analysisId||null;
asset.confirmedTargets=(asset.confirmedTargets||[]).filter(t=>t.analysis!==analysis||t.rank!==this.data.activeTargetRank);
if(asset.confirmed?.rank===this.data.activeTargetRank)asset.confirmed=undefined;
if(!asset.manualTitle)this.setData({birdName:targetNames(asset.confirmedTargets,analysis)});
this.retainReviewDraft();
const target=(this.data.analysis?.subjects.length||0)>1?'目标 '+this.data.activeTargetRank:'';
wx.showToast?.({title:target+'已设为待鉴定，保存后生效',icon:'none',duration:1900});
},
speciesInfo(event:WechatMiniprogram.TouchEvent){const id=event.currentTarget.dataset.id;if(id)hub('species',id);},
draftObservation():Draft|null{
const data=this.data,asset=data.assets.find(item=>item.id===data.currentId);
if(!asset||asset.sample||asset.kind!=='photo')return null;
const target=data.analysis?.subjects?.find(t=>t.rank===data.activeTargetRank)?.rank||
 (!data.analysis?.subjects&&asset.confirmed?.analysis===data.analysis?.analysisId?asset.confirmed?.rank:null)||null;
const confirmed=target?asset.confirmedTargets?.find(t=>t.rank===target&&t.analysis===data.analysis?.analysisId):undefined;
let fields:Record<string,string>;
try{
observationContext(data,new Date().toISOString());
fields=historicalFields(data.observedDate,data.observedTime,data.latitude,data.longitude);
}catch(error){this.setData({contextOpen:true,error:errorText(error)});return null;}
const point=fields.latitude!==undefined?{latitude:Number(fields.latitude),longitude:Number(fields.longitude),system:'WGS84' as const}:null;
const device=asset.source==='camera'?(wx.getDeviceInfo?.()?.model || ''):'';
return {reference:asset.id,path:asset.path,species:confirmed?.species||null,speciesName:confirmed?.name||'待鉴定',
analysis:data.analysis?.analysisId||null,target,date:data.observedDate,time:data.observedTime,
note:data.notes,place:data.placeName,point,device};
},
shareObservation(){if(this.data.analyzing||this.data.batching||this.data.busy)return;const draft=this.draftObservation();if(draft){setDraft(draft);hub('publish',draft.species?'':'identify-help');}},
shareSaved(){if(this.data.savedDraft){setDraft(this.data.savedDraft);hub('publish',this.data.savedDraft.species?'':'identify-help');}},
toggleZoom(){if(this._zoomSuppressTap){this._zoomSuppressTap=false;return;}this.openZoomPanel(!this.data.zoomOpen);},
openZoomPanel(open:boolean){
 // In a portrait camera, the ruler and clues share one expansion space.
 const collapse=open&&!this.data.captureSplit&&!this.data.clueCollapsed&&!this.data.audioRecording;
 this.setData({zoomOpen:open,rulerDragging:false,zoomGlide:false,...(collapse?{clueCollapsed:true,...visibleProgress(this,false)}:{})},()=>this.measureClues());
},
compareTarget(event:WechatMiniprogram.TouchEvent){
const rank=Number(event.currentTarget.dataset.rank), original=this.data.currentId;
const analysisId=this.data.analysis?.analysisId;
const subject=this.data.analysis?.subjects.find(item=>item.rank===rank);
if(!subject)return;
compareBirds(subject.candidates.map(item=>item.speciesId||'').filter(Boolean),id=>{
if(this.data.currentId!==original || this.data.analysis?.analysisId!==analysisId || this.data.analysis?.example)return;
const candidate=subject.candidates.find(item=>item.speciesId===id);
if(candidate)this.selectCandidate(rank,candidate.rank);
},{src:this.data.imagePath,box:subject.box});
},
captureData(values:WechatMiniprogram.IAnyObject,complete?:()=>void){this.setData(values,()=>{complete?.();this.measureClues();});},
measureClues(){
if(this._unloaded||!this._visible||this.data.view!=='live'||!wx.nextTick||!wx.createSelectorQuery)return;
const {clueCollapsed,zoomOpen,expanded,focus}=this.data,d=this.data,signature=JSON.stringify([d.height,d.captureToolsWidth,d.captureScrollable,d.help,d.focus,d.paused,d.cameraError,d.demo,d.recording,String(d.recordSeconds).length,d.clueCollapsed,d.expanded,d.zoomOpen,d.zoomEnabled,d.liveActive,d.clueCollapsed?'':d.liveText,d.clueCollapsed||!d.expanded?0:d.liveFrameStatus.length,d.bufferStatus,d.bufferCount,d.captureBurst,d.captureCard,d.captureRecoveryPending,d.captureRecoveryRestored,d.captureRecoveryError,d.clueCollapsed||!d.expanded?[]:d.liveTracks.map(t=>[t.id,t.label,t.scope,t.candidates.map(c=>c.name)])]);
if(this._clueMeasureQueued||signature===this._clueLayoutSignature)return;
const generation=++this._clueMeasureGeneration;this._clueMeasureQueued=generation;
wx.nextTick(()=>{
if(this._clueMeasureQueued===generation)this._clueMeasureQueued=0;
if(generation!==this._clueMeasureGeneration||!this._visible||this.data.view!=='live')return;
const query=wx.createSelectorQuery().in(this);
query.select('.capture-tools-content').boundingClientRect();query.select('.capture-footer-content').boundingClientRect();
query.exec(parts=>{
if(generation!==this._clueMeasureGeneration||!this._visible||this._unloaded||this.data.view!=='live')return;
const measured=parts as Array<WechatMiniprogram.BoundingClientRectCallbackResult|null>;
const tools=measured[0],footer=measured[1];
if(!tools||!footer||footer.height<=0)return;
// An older native measurement must not resize a newly opened block.
if(clueCollapsed!==this.data.clueCollapsed||zoomOpen!==this.data.zoomOpen||expanded!==this.data.expanded||focus!==this.data.focus){this.measureClues();return;}
this._clueLayoutSignature=signature;
const width=this.data.cameraPaneWidth+(this.data.captureSplit?this.data.captureToolsWidth:0),next=captureWorkspace(width,this.data.height,{tools:tools.height+2,footer:footer.height});
const patch:Record<string,number|boolean>={};for(const key of Object.keys(next) as Array<keyof typeof next>)if(this.data[key]!==next[key])patch[key]=next[key];
if(patch.captureScrollable===false)this._toolsTop=0;
if(Object.keys(patch).length)this.setData(patch,()=>{this.measureCameraViewport();if('captureScrollable' in patch)this.measureClues();});else this.measureCameraViewport();
});
});
},
clearTracks(){clearTimeout(this._staleTimer);this._frame=null;this._liveTracksKey='';if(this.data.liveTracks.length)this.setData({liveTracks:[],liveText:'等待新画面'},()=>this.measureClues());},
stopVision(){
clearTimeout(this._vkLaunchTimer);this._vkLaunchTimer=0;
this._vkAutoResume=false;
this._vkCamera?.stop();this._vkCamera=null;
this._bufferAnalysisGeneration++;this._bufferJob?.cancel();this._bufferJob=null;
const wasVk=this.data.vkActive;
this._liveGeneration++;this._live?.stop();this._live=null;this.clearTracks();if(!this._buffer)releaseCameraEncoder();else this._buffer.wake();
this._liveFrameStatus='';this.setData({liveActive:false,...(wasVk?{vkActive:false,cameraReady:false}:{}),liveText:'实时识别未开启',liveFrameStatus:''});
if(wasVk)this.updateZoomView(this.data.zoom);
},
createLiveSession(generation:number,canvas:WechatMiniprogram.Canvas,bounds:{width:number;height:number},externallyFed:boolean){
this._viewport={width:bounds.width,height:bounds.height};
// This memory is presentation-only. Never reuse an earlier prediction for a save.
let last:{id:number;at:number;box:LiveTrack['box'];label:string;appearanceRevision?:number}|undefined;
const armStale=(frame:LiveFrame)=>{
 clearTimeout(this._staleTimer);
 const age=Math.max(0,Date.now()-Date.parse(frame.capturedAt)||0);
 // Expire only the drawing. A delayed provider result may still enrich a shutter review.
 this._staleTimer=setTimeout(()=>{
  if(generation!==this._liveGeneration||this._frame?.id!==frame.id||!this.data.liveTracks.length)return;
  this._liveTracksKey='';this.setData({liveTracks:[],liveText:'等待新画面'},()=>this.measureClues());
 },Math.max(0,LIVE_OVERLAY_MS-age));
};
return new LiveVision(this._camera!,canvas,()=>this.data.captureBurst?'burst':this.data.mode,(message,keepLastFrame)=>{
if(generation!==this._liveGeneration||keepLastFrame&&this.data.liveTracks.length)return;
last=undefined;
this.clearTracks();if(message!==this.data.liveText)this.setData({liveText:message});
},(frame,refresh)=>{
if(generation!==this._liveGeneration || (refresh && this._frame?.id!==frame.id))return;
if(this._zoomAt&&Date.parse(frame.capturedAt)<this._zoomAt){last=undefined;return;}
if(last&&last.at<this._zoomAt)last=undefined;
this._frame=frame;
const score=frame.tracks.filter(track=>track.appearance==='confirmed').reduce((sum,track)=>sum+(track.box.x2-track.box.x1)*(track.box.y2-track.box.y1)+(track.state==='candidate'?.25:0),0);
this._recovery?.add(frame,score);if(score>0)this.scheduleRecoveryExpiry();
const viewport=this._viewport||bounds;
const tracks=trackOverlays(visibleTargets(frame),frame.width,frame.height,viewport.width,viewport.height,this._overlayBounds||undefined);
const primary=primaryLiveTrack(tracks),nextRecovery=this._recovery?.list().length||0;
const at=Date.parse(frame.capturedAt);
if(tracks.length!==1||!primary)last=undefined;
else if(primary.appearance==='confirmed'&&primary.candidates.length)last={id:primary.id,at,box:primary.box,label:primary.label,appearanceRevision:primary.appearanceRevision};
else if(last&&primary.appearance==='tentative'&&nearbyConfirmation(last,primary,at)){
  primary.label=last.label+' · 复核中';primary.labelText=primary.label;
}else last=undefined;
const nextText=primary?.label||(Date.now()-at>=LIVE_OVERLAY_MS?'正在等待更新的画面':'暂未检出鸟形，可放大或拍原图');
const tracksKey=tracks.map(t=>`${t.id}|${t.appearance}|${t.style}|${t.labelStyle}|${t.label}|${t.labelText}|${t.state}|${t.scope}|${t.candidates.map(c=>c.name+c.scoreText).join(',')}`).join(';');
const patch:Record<string,unknown>={};
if(nextRecovery!==this.data.recoveryCount)patch.recoveryCount=nextRecovery;
if(nextRecovery&&this.isExpiryNotice())patch.error='';
if(tracks.length!==this.data.liveTracks.length||tracksKey!==this._liveTracksKey){this._liveTracksKey=tracksKey;patch.liveTracks=tracks;}
if(nextText!==this.data.liveText)patch.liveText=nextText;
if(Object.keys(patch).length)this.setData(patch,!this.data.clueCollapsed&&this.data.expanded?()=>this.measureClues():undefined);
if(refresh)return;
armStale(frame);
},message=>{this.stopVision();this.setData({liveText:message});},externallyFed,progress=>{if(generation===this._liveGeneration&&this._visible){const text=liveProgressText(progress);this._liveFrameStatus=text;if(this.data.expanded&&!this.data.clueCollapsed&&text!==this.data.liveFrameStatus)this.setData({liveFrameStatus:text});}});
},
startVkVision(){
const generation=++this._liveGeneration;
this._liveFrameStatus='尚未发送画面';
this.stopCaptureBuffer();
this.resetZoomRequests();
this.setData({liveActive:true,vkActive:true,maxZoom:Math.max(this.data.maxZoom,DEMO_MAX_ZOOM),liveText:'正在连接视觉模型',liveFrameStatus:'尚未发送画面',error:''},()=>{
this.updateZoomView(this.data.zoom);
clearTimeout(this._vkLaunchTimer);
// Allow iOS AVFoundation to finish releasing <camera> before VKSession opens the hardware camera.
this._vkLaunchTimer=setTimeout(()=>{
this._vkLaunchTimer=0;
if(generation!==this._liveGeneration||!this._visible||this._unloaded||!this.data.vkActive)return;
const query=wx.createSelectorQuery().in(this);
query.select('#vk-viewfinder').node();query.select('#vision-encoder').node();query.select('.viewfinder').boundingClientRect();
query.exec(parts=>{
if(generation!==this._liveGeneration||!this._visible||this._unloaded||!this.data.vkActive)return;
const vkCanvas=parts[0]?.node,fallbackCanvas=parts[1]?.node||null,bounds=parts[2];
const fallbackToCamera=()=>{
if(generation!==this._liveGeneration||this._unloaded)return;
this._vkRetryFallback=true;
this._vkCamera?.stop();this._vkCamera=null;
this._live?.stop();this._live=null;
this.clearTracks();
this._vkAutoResume=this._visible&&this.data.view==='live'&&!this.data.paused;
this.setData({vkActive:false,liveActive:false,cameraReady:false,liveText:'正在切换兼容取景模式'});
this.updateZoomView(this.data.zoom);
};
if(!vkCanvas||!bounds?.width){fallbackToCamera();return;}
const live=this.createLiveSession(generation,fallbackCanvas||vkCanvas,bounds,true);
this._live=live;
const vk=new VkLiveCamera(vkCanvas,bounds.width,bounds.height,fallbackCanvas,()=>generation===this._liveGeneration&&!this._photoPending&&this.data.liveActive&&this._live?.canAcceptEncoded()?{maxSide:live.sampleSide(),accept:(encoded,motionSig)=>!!this._live?.acceptEncoded(encoded,motionSig)}:null,()=>{if(generation===this._liveGeneration)this.measureCameraViewport();},()=>fallbackToCamera());
vk.setZoom(this.data.zoom);
this._vkCamera=vk;
vk.start();
this.measureCameraViewport();
void live.start();
});
},120);
});
},
toggleVision(){
if(!privateSpace()){hub('account');return;}
if(this.data.mode==='wait')return;
if(this.data.liveActive){this.stopVision();return;}
if(!this.data.cameraReady||this.data.paused||this.data.demo||!this._camera)return;
if(canUseVkLiveCamera()&&!this._vkRetryFallback&&typeof wx.createSelectorQuery==='function'){this.startVkVision();return;}
if(!this.data.bufferReady){this.startCaptureBuffer();this.setData({liveText:'请等片段就绪后开启识别；也可直接拍原图'});return;}
const generation=++this._liveGeneration;
this._liveFrameStatus='尚未发送画面';
this.setData({liveActive:true,liveText:'正在连接视觉模型',liveFrameStatus:'尚未发送画面',error:''});
this._buffer?.wake();
const query=wx.createSelectorQuery().in(this);
query.select('#vision-encoder').node();query.select('.viewfinder').boundingClientRect();
query.exec(parts=>{
if(generation!==this._liveGeneration||!this._camera)return;
const canvas=parts[0]?.node,bounds=parts[1];
if(!canvas||!bounds?.width){this.stopVision();this.setData({liveText:'画面未就绪，请重试或拍照分析'});return;}
this._live=this.createLiveSession(generation,canvas,bounds,!!this._buffer);
this._live.setWake(()=>this._buffer?.wake());
this.measureCameraViewport();
void this._live.start();
});
},
startCaptureBuffer(){
if(this.data.mode==='wait'){
 this.captureData({bufferReady:false,bufferStatus:'单张 · 快门前不取样',captureBurst:false,bufferCount:0,captureRemaining:0,liveText:'按快门识别单张照片'});return;
}
if(!this._camera||!this.data.cameraReady||this.data.paused||this.data.demo||!this._visible||this.data.view!=='live')return;
if(this._buffer)return;
if(this.data.mode==='quick'&&!this._quickFallbackTimer)this._quickFallbackTimer=setTimeout(()=>{if(this._visible&&!this._unloaded&&this.data.view==='live'&&this.data.mode==='quick'&&!this.data.paused)this.finishQuickCapture();},60000);
if(typeof this._camera.onCameraFrame!=='function'||typeof wx.createSelectorQuery!=='function'){this.captureData({bufferStatus:'当前设备不支持自动抓拍，请直接拍照或导入'});return;}
const generation=++this._bufferGeneration;this._bufferSecond=-1;
this._bufferFrames=[];this._bufferResults?.clear();
this.captureData({bufferReady:false,bufferStatus:'正在准备本机片段',bufferCount:0,captureBurst:false,captureRemaining:60},()=>this.measureClues());
wx.createSelectorQuery().in(this).select('#vision-encoder').node().exec(parts=>{
if(generation!==this._bufferGeneration||!this._camera||this._unloaded||!this._visible||this.data.paused||this.data.view!=='live')return;
const canvas=parts[0]?.node;if(!canvas){this.captureData({bufferStatus:'抓拍未就绪，请直接拍照或导入'});return;}
this._buffer=new CameraBuffer(this._camera,canvas,'quick',(kind,frames,remaining)=>{
if(generation!==this._bufferGeneration||!this._visible||this._unloaded)return;
if(kind==='burst'||kind==='expired'){
this._bufferFrames=frames;this.captureData({bufferCount:frames.length,captureBurst:false,bufferStatus:frames.length?`已抓拍 ${frames.length} 张画面`:'本次没有可保留的清晰片段'});
if(kind==='burst'&&this.data.liveActive)void this.analyseBufferFrames(frames);
if(kind==='expired')this.finishQuickCapture(frames);
}
const bursting=!!this._buffer?.policy.bursting;
if(bursting!==this.data.captureBurst||(bursting&&remaining!==this._bufferSecond)){this._bufferSecond=remaining;this.captureData({captureRemaining:remaining,captureBurst:bursting});}
},frame=>generation===this._bufferGeneration&&!this._photoPending?this._live?.acceptFrame(frame):undefined,message=>{if(generation===this._bufferGeneration){this._buffer=null;this.stopVision();this.captureData({bufferReady:false,captureBurst:false,bufferStatus:message});}},()=>this._photoPending||this._recordPending||this.data.recording||this.data.audioRecording,{paced:true,online:()=>this.data.liveActive,onlineDelay:()=>this.data.liveActive&&this._live?this._live.nextSampleDelay():null,idleNoFrame:isIosCameraHost()});
this._buffer.start();if(this._buffer){this.captureData({bufferReady:true,bufferStatus:''});if(this._vkAutoResume&&!this.data.liveActive){this._vkAutoResume=false;this.toggleVision();}}
});
},
finishQuickCapture(frames?:BufferedFrame[]){
clearTimeout(this._quickFallbackTimer);this._quickFallbackTimer=0;
this._bufferFrames=frames||this._buffer?.policy.finishQuick()||[];this._buffer?.stop(false);this._buffer=null;this._bufferGeneration++;this.stopVision();this.cancelCaptureAnalysis();
this.captureData({bufferCount:this._bufferFrames.length,bufferStatus:this._bufferFrames.length?'60 秒已暂停 · '+this._bufferFrames.length+' 张取样待复核':'60 秒已暂停 · 可恢复取景',captureBurst:false,captureRemaining:0,paused:true,cameraReady:false,bufferReady:false});this.updateZoomView(this.data.zoom);
},
stopCaptureBuffer(){
clearTimeout(this._quickFallbackTimer);this._quickFallbackTimer=0;
this._bufferGeneration++;this._buffer?.stop();this._buffer=null;if(!this._live)releaseCameraEncoder();this._bufferFrames=[];this._bufferResults?.clear();this._bufferAnalysisGeneration++;this._bufferJob?.cancel();this._bufferJob=null;
if(!this._unloaded)this.setData({bufferReady:false,bufferCount:0,captureBurst:false});
},
discardBuffer(){this.clearSampleGroup(false);},
clearSampleGroup(silent:boolean){this._buffer?.policy.discardSelected();this._bufferFrames=[];this._bufferResults?.clear();this._bufferAnalysisGeneration++;this._bufferJob?.cancel();this._bufferJob=null;this.captureData({bufferCount:0,bufferStatus:silent?'':'已丢弃抓拍画面',...(/分析帧已过期/.test(this.data.error)?{error:''}:{})},()=>this.measureClues());},
async analyseBufferFrames(frames:BufferedFrame[]){
const generation=++this._bufferAnalysisGeneration;this._bufferJob?.cancel();this._bufferJob=null;this._bufferResults?.clear();
try{const connection=await connectVision();
for(const frame of frames.slice(0,2)){
if(generation!==this._bufferAnalysisGeneration||!this._visible||!this.data.liveActive)return;
const fields={captured_at:new Date(frame.at).toISOString(),capture_time_precision:'exact'};
this._bufferJob=startRecognition(photoTransport(connection,frame.image,fields),{kind:'photo',filePath:'memory://'+frame.id,reference:frame.id});
const result=await this._bufferJob.result;if(generation!==this._bufferAnalysisGeneration)return;
this._bufferResults?.set(frame.id,result);
}
if(generation===this._bufferAnalysisGeneration)this.captureData({bufferStatus:`已分析 ${(this._bufferResults?.size||0)}/${frames.length} 张画面`});
}catch{if(generation===this._bufferAnalysisGeneration)this.captureData({bufferStatus:'画面分析失败'});}
finally{if(generation===this._bufferAnalysisGeneration)this._bufferJob=null;}
},
frameThumbnail(image:ArrayBuffer){try{const bytes=new Uint8Array(image),kind=bytes[0]===255&&bytes[1]===216?'jpeg':bytes[0]===137&&bytes[1]===80?'png':'';return kind&&image.byteLength<=160*1024?'data:image/'+kind+';base64,'+wx.arrayBufferToBase64(image):'';}catch{return '';}},
retainBufferFrames(frames:BufferedFrame[],results:Map<string,RecognitionResult>,focus=''){
const ids:string[]=[];
try{for(const frame of frames){let asset=this.data.assets.find(item=>item.frameId===frame.id);if(!asset){const path=storeFrame(frame.image,this.data.assets.map(item=>item.path));asset=this.addEvidence(path,'photo','camera');asset.frameId=frame.id;asset.persisted=true;asset.evidenceKind='sample-frame';asset.timeSource='capture';asset.album='本机取样副本 · 非快门原图';asset.analysis=results.get(frame.id);if(asset.analysis)asset.status='已有分析 · 可复核';asset.observedDate=beijingDate(new Date(frame.at).toISOString());asset.observedTime=new Date(frame.at+8*3600000).toISOString().slice(11,16);this.setData({persisted:true,analysis:asset.analysis||null,albumStatus:asset.album,observedDate:asset.observedDate,observedTime:asset.observedTime});}ids.push(asset.id);}if(ids.length){
 this._bufferFrames=[];this._bufferResults?.clear();
 this.activateEvidence(focus&&this.data.assets.some(a=>a.id===focus)?focus:ids[0]);
 this.review();
}}
catch(error){this.setData({error:errorText(error)});}
},
reviewBuffer(){
if(this.data.busy||!this._bufferFrames.length)return;
const frames=[...this._bufferFrames].slice(0,3),results=new Map(this._bufferResults||[]);
this._buffer?.stop(false);this.stopVision();this.setData({paused:true,cameraReady:false,bufferReady:false});
showAppActionSheet({title:'复核片段',content:'仅保留所选抓拍画面，不会自动存相册。',itemList:['一起复核 · '+frames.length+' 张',...frames.map((frame,index)=>'片段 '+(index+1)+' · '+new Date(frame.at+8*3600000).toISOString().slice(11,19))],thumbnails:['',...frames.map(frame=>this.frameThumbnail(frame.image))],descriptions:['保留全部画面并进入复核',...frames.map(frame=>frame.width+' × '+frame.height+' · '+(results.has(frame.id)?'已有候选':'尚未识别'))],success:reply=>{if(!this._visible||this._unloaded)return;const chosen=reply.tapIndex===0?frames:frames[reply.tapIndex-1]?[frames[reply.tapIndex-1]]:[];this.retainBufferFrames(chosen,results);}});
},
attachFrameLocation(asset:Evidence,frame:LiveFrame|null){
const context=frame?.context;
if(context?.latitude==null||context.longitude==null)return;
asset.latitude=String(context.latitude);asset.longitude=String(context.longitude);
this.setData({latitude:asset.latitude,longitude:asset.longitude});
},
scheduleRecoveryExpiry(){
clearTimeout(this._recoveryTimer);
const now=Date.now(),frames=this._recovery?.list(now)||[];
if(!frames.length)return;
const until=Math.min(...frames.map(f=>Date.parse(f.capturedAt)))+20001;
this._recoveryTimer=setTimeout(()=>{
 if(this._unloaded||!this._visible)return;
 const count=this._recovery?.list().length||0;
 if(this.data.recoveryCount!==count)this.setData({recoveryCount:count});
 this.scheduleRecoveryExpiry();
},Math.max(1,until-now));
},
isExpiryNotice(){return /^(最近的分析帧|所选分析帧)已过期/.test(this.data.error);},
keepRecovery(){
const frames=this._recovery?.list()||[];this.setData({recoveryCount:frames.length,...(frames.length&&this.isExpiryNotice()?{error:''}:{})});
if(!frames.length){this.setData({error:'分析画面已过期，请重新拍摄。'});return;}
if(frames.length===1){this.retainFrame(frames[0]);return;}
showAppActionSheet({title:'最近的分析帧',content:'仅保留最近20秒内最多2帧，选择一张进入复核。',thumbnails:frames.map(frame=>this.frameThumbnail(frame.image)),itemList:frames.map((frame,index)=>'分析帧 '+(index+1)+' · '+new Date(Date.parse(frame.capturedAt)+8*3600000).toISOString().slice(11,19)),success:reply=>{if(!this._visible||this._unloaded)return;
const frame=frames[reply.tapIndex],recent=this._recovery?.list()||[];
this.setData({recoveryCount:recent.length});
if(!this._visible||this._unloaded)return;
if(!frame||!recent.includes(frame)){this.setData({error:'所选分析帧已过期，请重新选择。'});return;}
this.retainFrame(frame);}});
},
keepFrame(){if(this._frame&&this.data.liveActive&&visibleTargets(this._frame).length)this.retainFrame(this._frame);},
retainFrame(frame:LiveFrame){
try {
const result=frozenResult(frame);
const path=storeFrame(frame.image,this.data.assets.map(asset => asset.path));
const asset=this.addEvidence(path,'photo','camera',result.example);
this.attachFrameLocation(asset,frame);asset.persisted=true;asset.analysis=result;asset.album='取景分析副本 · 非快门原图';asset.evidenceKind='live-frame';asset.timeSource='capture';asset.status='已有分析 · 可复核';
asset.observedDate=beijingDate(frame.capturedAt);
asset.observedTime=new Date(Date.parse(frame.capturedAt)+8*3600000).toISOString().slice(11,16);
this.setData({analysis:result,...reviewTargets(result),persisted:true,albumStatus:asset.album,observedDate:asset.observedDate,observedTime:asset.observedTime});
this.review();
if(!result.example&&result.subjects.some(subject=>subject.state==='unknown'))void this.analyse();
} catch (error) {this.setData({error:error instanceof FrameCapacityError ? error.message : '画面保存失败，请检查存储空间。'});}
},
shutterStart(){if(this.data.paused||this.data.busy)return;this._holding=true;this._suppressTap=false;this._holdTimer=setTimeout(()=>{this._suppressTap=true;this.startVideo();},380);},
shutterEnd(){this._holding=false;clearTimeout(this._holdTimer);if(this.data.recording){this._suppressTap=true;this.stopVideo();}},
shutterCancel(){this._holding=false;clearTimeout(this._holdTimer);this._suppressTap=true;if(this.data.recording)this.stopVideo();},
shutterPhoto(){
if(this._unloaded||!this._visible||this.data.view!=='live')return;
if(this._suppressTap){this._suppressTap=false;return;}
if(this.data.paused||this.data.busy)return;
if(this.data.demo){this.addSample();wx.showToast({title:'已保留示例，点击复核素材',icon:'none'});return;}
if(!privateSpace()){hub('account');return;}
if(!this.data.cameraReady&&!this.data.vkActive)return;
this.clearSampleGroup(true);
const waiting=this.data.mode==='wait';
if(!waiting)this._buffer?.trigger();
const analyzeOnCapture=waiting||this.data.liveActive;
const maxAge=LIVE_OVERLAY_MS;
const age=this._frame?Date.now()-Date.parse(this._frame.capturedAt):Infinity;
const atShutter=!waiting && analyzeOnCapture && this._frame && age>=0 && age<=maxAge ? frozenResult(this._frame) : undefined;
const feedback=atShutter?this._live?.photoFeedback(maxAge):undefined;
const pending=atShutter?this._live?.pendingPhotoReview():undefined;
const capture=this._captureGeneration;this._photoPending=true;
this.setData({busy:true,error:''});
const onCaptured=(tempImagePath:string,knownResolution?:string)=>{
if(capture!==this._captureGeneration||!this._visible||this._unloaded)return;this._photoPending=false;this._buffer?.wake();
const asset=this.addEvidence(tempImagePath,'photo','camera'),captured=new Date();asset.timeSource='capture';
if(knownResolution)asset.resolution=knownResolution;
if(atShutter){
atShutter.analysisId=asset.id;
asset.analysis=shutterReview(atShutter);
void pending?.then(found=>{
if(!found.size||asset.confirmed||this.data.view!=='live'||this._unloaded||!this._visible||capture!==this._captureGeneration)return;
const reviewed=shutterReview(atShutter,found);
if(reviewed)this.updatePhotoResult(asset,asset.analysis?reconcilePhoto(reviewed,asset.analysis):reviewed);
}).catch(error=>{if(!this._unloaded)this.setData({error:errorText(error)});});
}
if(this._frame&&Math.abs(captured.getTime()-Date.parse(this._frame.capturedAt))<5000)this.attachFrameLocation(asset,this._frame);
asset.observedDate=beijingDate(captured.toISOString());asset.observedTime=new Date(captured.getTime()+8*3600000).toISOString().slice(11,16);
this.captureData({observedDate:asset.observedDate,observedTime:asset.observedTime,analysis:asset.analysis||null,captureCard:{id:asset.id,path:asset.path,pixels:asset.resolution||'',title:asset.analysis?captureTitle(asset.analysis):'正在保存照片',status:'保存到本机后可继续拍摄'}});
if(!knownResolution&&typeof wx.getImageInfo==='function')wx.getImageInfo({src:tempImagePath,success:info=>{asset.resolution=info.width+' × '+info.height+' px';if(!this._unloaded&&this.data.captureCard?.id===asset.id)this.captureData({captureCard:{...this.data.captureCard,pixels:asset.resolution}});},fail:()=>{}});
void this.persistCapture(asset,analyzeOnCapture,feedback);
};
const onFailed=(error:unknown)=>{if(capture===this._captureGeneration&&this._visible&&!this._unloaded){this._photoPending=false;this._buffer?.wake();this.setData({busy:false,error:errorText(error)});}};
if(this.data.vkActive&&this._vkCamera){
void this._vkCamera.capturePhoto().then(photo=>{
if(capture!==this._captureGeneration||!this._visible||this._unloaded)return;
const path=storeFrame(photo.image,this.data.assets.map(item=>item.path));
onCaptured(path,photo.width+' × '+photo.height+' px');
},onFailed);
return;
}
this._camera?.takePhoto({quality:'original',captureMetadata:true,success:result=>onCaptured(result.tempImagePath),fail:onFailed});
},
async persistCapture(asset:Evidence,analyze:boolean,feedback?:PhotoFeedback){
const generation=this._captureAnalysisGeneration;
try{
const path=await prepareCaptureReceipt(asset.id,asset.path,{name:asset.name,date:asset.observedDate,time:asset.observedTime,place:asset.placeName,...(asset.latitude&&asset.longitude?{latitude:Number(asset.latitude),longitude:Number(asset.longitude)}:{})});asset.path=path;asset.persisted=true;
const record=commitCaptureReceipt(asset.id,{imagePath:path,source:'camera',birdName:'',notes:'',mediaKind:'photo',mediaName:asset.name,evidenceKind:'shutter',timeSource:'capture',analysis:asset.analysis,observedDate:asset.observedDate,observedTime:asset.observedTime,placeName:asset.placeName});asset.observationId=record.id;
const needsAnalysis=analyze && !asset.analysis?.subjects.every(subject=>subject.fromLiveReview);
const title=asset.analysis?captureTitle(asset.analysis):'照片已保存';
asset.status=asset.analysis?'已存入我的观察 · 点开复核':'已存入我的观察 · 待鉴定';
if(!this._unloaded){
this.captureData({...(this.data.captureCard?.id===asset.id&&!this._photoPending?{busy:false}:{}),assets:this.data.assets,...(this.data.currentId===asset.id?{imagePath:path,persisted:true}:{}),...(this.data.captureCard?.id===asset.id?{captureCard:{id:asset.id,path,pixels:asset.resolution||'',title,status:needsAnalysis?'正在等待识别 · 可继续拍摄':asset.status}}:{})});
this.saveAlbum(asset);
}
if(needsAnalysis&&generation===this._captureAnalysisGeneration&&this._visible&&!this._unloaded){
if(this._captureQueue.length<2){this._captureQueue.push({asset,feedback});void this.analyseCaptureQueue();}
else this.captureStatus(asset,title,'识别队列已满，照片已保存，请稍后查看');
}
}catch(error){if(!this._unloaded){asset.status=asset.persisted?'原照片已保留 · 观察待恢复':'照片待保存 · 点开复核后重试';this.refreshCaptureRecovery(false);this.captureData({assets:this.data.assets,...(this.data.captureCard?.id===asset.id?{...(!this._photoPending?{busy:false}:{}),error:`保存失败。${errorText(error)}`,captureCard:{id:asset.id,path:asset.path,title:'照片待保存',status:asset.status}}:{})});}}
},
captureStatus(asset:Evidence,title:string,status:string){asset.status=status;if(this._unloaded)return;
this.captureData({assets:this.data.assets,...(this.data.captureCard?.id===asset.id?{captureCard:{id:asset.id,path:asset.path,pixels:asset.resolution||'',title,status}}:{})});
},
updatePhotoResult(asset:Evidence,result:RecognitionResult,recheck=false){
const changed=asset.analysis?.analysisId!==result.analysisId;
const first=result.subjects[0]?.rank||0;
const rank=changed?first:asset.focusRank||first;
// Only attach new evidence to the same unconfirmed capture. Never flush edited
// context or replace the evidence behind an existing human decision here.
if(asset.observationId&&(this.data.view==='live'||recheck)&&!asset.confirmedTargets?.length){
 const repo=localRepository(),record=repo.list().find(r=>r.id===asset.observationId);
 if(record&&!record.targetConfirmations?.length&&record.analysis?.analysisId===asset.analysis?.analysisId){
 const draft=record.communityDraft;
 repo.update(record.id,{analysis:result,communityDraft:draft?{...draft,analysis:result.analysisId,target:rank||null,species:null,speciesName:'待鉴定'}:undefined});
 }
}
asset.analysis=result;asset.focusRank=rank;
if(changed){asset.confirmed=undefined;if(!asset.manualTitle)asset.birdName='';}
if(this._unloaded)return;
const current=this.data.assets.find(item=>item.id===asset.id);
if(current)Object.assign(current,asset);
if(this.data.currentId===asset.id)this.setData({analysis:result,...reviewTargets(result,asset.confirmedTargets,rank),birdName:asset.birdName});
this.projectCombined();this.captureStatus(asset,captureTitle(result),asset.observationId&&this.data.view==='live'?'已存入我的观察 · 点开复核':'候选待复核');
},
async analyseCaptureQueue(){
if(this._captureJob||!this._captureQueue.length||!this._visible)return;
const {asset,feedback}=this._captureQueue.shift()!,generation=this._captureAnalysisGeneration;
// Reserve the slot before awaiting login/decoding; never start two uploads.
this._captureJob={cancel(){},result:Promise.resolve(null as unknown as RecognitionResult)};
this.captureStatus(asset,asset.analysis?captureTitle(asset.analysis):'照片已保存','正在识别这张原图 · 可继续拍摄');
try{
const fields=historicalFields(asset.observedDate,asset.observedTime,asset.latitude||'',asset.longitude||''),connection=await connectVision();
if(generation!==this._captureAnalysisGeneration)return;
const image=await photoBytes(asset.path);if(generation!==this._captureAnalysisGeneration)return;
this._captureJob=startRecognition(photoTransport(connection,image,fields),{kind:'photo',filePath:asset.path,reference:asset.id});
const result=await this._captureJob.result;if(generation!==this._captureAnalysisGeneration)return;
result.photoContext=fields;feedback?.(result);
if(!asset.confirmed&&!asset.confirmedTargets?.length&&this.data.assets.some(a=>a.id===asset.id))this.updatePhotoResult(asset,reconcilePhoto(asset.analysis,result));
}catch(error){if(generation===this._captureAnalysisGeneration)this.captureStatus(asset,asset.analysis?captureTitle(asset.analysis):'照片已保存',error instanceof Error?error.message:'识别未完成，可稍后重试');}
finally{if(generation===this._captureAnalysisGeneration){this._captureJob=null;void this.analyseCaptureQueue();}}
},
cancelCaptureAnalysis(){this._captureAnalysisGeneration++;this._captureJob?.cancel();this._captureJob=null;this._captureQueue=[];if(!this._unloaded&&this.data.captureCard&&/正在/.test(this.data.captureCard.status))this.captureData({captureCard:{...this.data.captureCard,status:'识别已暂停'}});},
refreshCaptureRecovery(reconcile=true){try{if(reconcile)reconcileCaptureReceipts();const state=captureRecoveryRows();this.captureData({captureRecoveryPending:state.items.length,captureRecoveryRestored:state.recovered,captureRecoveryError:state.error|| (state.damaged?'部分恢复记录读取失败。':'')});}catch{this.captureData({captureRecoveryError:'照片恢复读取失败。'});}},
openCaptureRecovery(){nativeEffect(fail=>wx.navigateTo({url:'/field/capture-recovery/index',fail}),'capture-recovery');},
reviewCapture(){const card=this.data.captureCard;if(!card)return;if(!this.data.assets.some(a=>a.id===card.id)){this.setData({captureCard:null});return;}this.activateEvidence(card.id);this.review();},
finishVideo(attempt:number,path:string,error?:unknown){
if(attempt!==this._videoAttempt||!this._visible||this._unloaded)return;
this._videoAttempt++;this._recordPending=false;this._videoStopping=false;clearInterval(this._recordTimer);
this.setData({recording:false,busy:false});
if(path){const asset=this.addEvidence(path,'video','camera');this.saveAlbum(asset);}
else this.setData({error:error?errorText(error):'未取得录像文件，请重试。'});
},
startVideo(){if(!privateSpace()){hub('account');return;}
if(this._unloaded||!this._visible||this.data.view!=='live'||this.data.demo||this.data.recording||this.data.busy||this._recordPending)return;
if(this.data.vkActive){this.stopVision();this.setData({error:'已切回普通相机，请再次长按录像'});return;}
if(!this.data.cameraReady)return;
this.stopCaptureBuffer();this.stopVision();const generation=this._captureGeneration,attempt=++this._videoAttempt;this._recordPending=true;this.setData({busy:true});
this._camera?.startRecord({timeout:10,timeoutCallback:r=>this.finishVideo(attempt,r.tempVideoPath),success:()=>{
if(generation!==this._captureGeneration||!this._visible||this._unloaded){if(!this._recordPending&&!this.data.recording)try{this._camera?.stopRecord({success:()=>{},fail:()=>{}});}catch{}return;}
if(attempt!==this._videoAttempt)return;
this._recordPending=false;this.setData({recording:true,busy:false,recordSeconds:0});if(!this._holding){this.stopVideo();return;}
const began=Date.now();this._recordTimer=setInterval(()=>{if(this._visible&&!this._unloaded&&attempt===this._videoAttempt&&this.data.recording){const seconds=Math.max(this.data.recordSeconds+1,Math.floor((Date.now()-began)/1000));this.setData({recordSeconds:Math.min(10,seconds)});if(seconds>=10)this.stopVideo();}},1000);
},fail:e=>this.finishVideo(attempt,'',e)});
},
stopVideo(){
if(!this.data.recording)return;const attempt=this._videoAttempt;clearInterval(this._recordTimer);this._videoStopping=true;this.setData({recording:false,busy:true});
this._camera?.stopRecord({success:r=>this.finishVideo(attempt,r.tempVideoPath),fail:e=>this.finishVideo(attempt,'',e)});
},
saveAlbum(a:Evidence){const update=(album:string)=>{
const success=album==='已保存到手机相册';
if(success||!a.albumExported){
a.albumExported=success;
if(a.observationId)try{localRepository().update(a.observationId,{albumExported:success});}catch{if(success)album='已保存到手机相册 · 本机状态未更新';}
}
a.album=album;if(!this._unloaded)this.setData({assets:this.data.assets,...(this.data.currentId===a.id?{albumStatus:album}:{})});};const done=()=>update('已保存到手机相册'),fail=()=>update('相册保存失败');if(a.kind==='video')wx.saveVideoToPhotosAlbum({filePath:a.path,success:done,fail});else wx.saveImageToPhotosAlbum({filePath:a.path,success:done,fail});},
retryAlbum(){const a=this.data.assets.find(a=>a.id===this.data.currentId);if(a&&!a.sample&&a.source==='camera')this.saveAlbum(a);},
recordAudio(){if(!privateSpace()){hub('account');return;}
if(this._unloaded||!this._visible||this.data.view!=='live'||this.data.paused)return;if(this.data.audioRecording){this._audioCapture?.release();return;}if(this.data.recording||this.data.busy)return;
this.stopCaptureBuffer();this.stopVision();if(!this._audioCapture)this._audioCapture=new SpeechCapture(state=>{clearInterval(this._audioTimer);if(this._unloaded||!this._visible)return;this.setData({audioRecording:state!=='idle',audioPhase:state,...(state==='starting'?{audioSeconds:0}:{})});if(state==='recording'){const start=Date.now();this._audioTimer=setInterval(()=>{if(this._visible&&!this._unloaded)this.setData({audioSeconds:Math.min(60,Math.floor((Date.now()-start)/1000))});},1000);}},clip=>{if(!this._unloaded&&this._visible&&this.data.view==='live'&&!this.data.paused)this.addEvidence(clip.path,'audio','album',false,{name:'现场录音 '+(this.data.assets.length+1)+'.mp3',duration:clip.durationMs/1000});},error=>{if(!this._unloaded)this.setData({error});},'bird');
this.setData({error:''});this._audioCapture.start();
},
cancelAudio(){this._audioCapture?.release(true);},
resumeOrDemo(){if(this.data.paused)this.pause();else this.demo();},
reviewBack(){
if(this.data.busy||this.data.batching||this.data.picking)return;
if(this.data.view==='review'&&this._returnToRecord){
  this.retainReviewDraft();this.stopAudio();this.cancelAnalysis();
  wx.switchTab({url:'/pages/profile/index',success:()=>{this._returnToRecord=false;if(!this._unloaded)this.setData({view:'live',paused:true,cameraReady:false});},fail:()=>{this.setData({error:'未能返回观察详情，请重试。'});}});
  return;
}
if(this.data.view==='review'&&this._returnToImport){
  this.retainReviewDraft();this.stopAudio();this._returnToImport=false;this.import();return;
}
this.back();
},
back(){this._returnToImport=false;this._returnToRecord=false;this.stopAudio();this.cancelAnalysis();this.resetZoomRequests();this.setData({view:'live',paused:false,cameraReady:false,error:''});this.updateZoomView(this.data.zoom);resetPageScroll(this);}
});
