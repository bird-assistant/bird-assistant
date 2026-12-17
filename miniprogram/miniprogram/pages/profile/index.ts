import {originalHealth} from '../../services/original-health';
import {showAppModal,showAppActionSheet} from '../../services/app-dialogs';
import {fileStorageInfo} from '../../services/file-storage-info';
import {themeData,bindTheme,unbindTheme,setThemeChoice,ThemeChoice} from '../../services/theme';
import {watchAttention,notificationTargets,acknowledgeCalendar,updateCheckInAttention} from '../../services/notification-badges';
import {nativeCallbacks} from '../../services/native-deadline';
import {displayMediaCacheInfo,clearDisplayMediaCache} from '../../services/display-media-cache';
import {localCheckIn,localCheckInSummary} from '../../services/local-checkins';
import {openQuiz,readIdentity} from '../../services/birder-identity';
import {prepareCalendarArt,refreshCalendarLibrary,librarySpotlight} from '../../services/calendar-library';
import {calendarSpotlight} from '../../services/calendar-spotlight';
import {layout} from '../../services/layout';
import {LocalAudioPlayback} from '../../services/audio-playback';
import {personalLayout} from '../../services/personal-layout';
import {publicGuideCacheInfo,clearPublicGuideCache} from '../../services/public-guide-photos';
import {readSavedPlaces,savePlace,removeSavedPlace,SavedPlace} from '../../services/saved-places';
import {previewCacheInfo,clearPreviewCache,PreviewCacheInfo} from '../../services/preview-cache';
import {inspectWritingConnection,usesLocalWriting,writingConnectionName,LOCAL_WRITING_SETTING} from '../../services/writing-network';
import {diagnosticText} from '../../services/diagnostics';
import {queueObservationReview,takeProfileHistory} from '../../services/draft-navigation';
import {api,community,Draft,hub,openMap,sessionState,sessionRevision,setDraft} from '../../services/community';
import {loadPresentation,present} from '../../services/profile-showcase';
import {calendarMonth} from '../../services/calendar';
import {observationActivity,observationCells,checkedSummary,CheckInSummary} from '../../services/profile-activity';
import {beijingDate} from '../../services/observation-context';
import { localRepository, Observation, isSampleObservation, observationStats } from '../../services/repository';
import { choosePhoto, errorText, persistImage } from '../../services/media';
import { selectTab, syncNavigation } from '../../services/tabs';
import { avatarCrop } from '../../services/crop';
import { round2, numberDraft, parseNumberDraft } from '../../services/numbers';
import { clamp } from '../../services/map-model';
import { getCanvas, loadCanvasImage, exportCanvas } from '../../services/canvas';
import { navigate,resetPageScroll,scrollPage } from '../../services/navigation';
import { observationTimeLabel, beijingDateTime } from '../../services/observation-context';

interface RecordView extends Observation {timeLabel:string;placeLabel:string;savedLabel:string;}

const avatars = [
  { id: 'owl', name: '夜枭' }, { id: 'finch', name: '林雀' }, { id: 'leaf', name: '绿叶' },
  { id: 'mountain', name: '山岚' }, { id: 'water', name: '湖光' }, { id: 'letter', name: '字母 / 姓名' }
];

const menuGroups=[
  {title:'观鸟工具',ids:['library','help','notes','places','tripHistory','cloud']},
  {title:'鸟友社区',ids:['publications','saved','friends']},
  {title:'账号与偏好',ids:['account','badges','backup','settings']}
];
const coverKey = 'bird-assistant.profile.cover.v1';
const coverOptions = [{id:'woodland',name:'林间枝影'},{id:'waterside',name:'水岸鸟踪'}];
const quickActions = [{id:'journal',name:'手帐',icon:'journal'},{id:'chat',name:'私信',icon:'chat'},{id:'groups',name:'群聊',icon:'user'}];
const shortcutChoices = [...quickActions,{id:'identify',name:'记观察',icon:'camera'},
  {id:'library',name:'鸟种资料库',icon:'journal'},{id:'places',name:'收藏地点',icon:'pin'},{id:'activity',name:'鉴定动态',icon:'leaf'}];
const shortcutKey='bird-assistant.profile.shortcuts.v1';
function readShortcuts(){
  const ids:unknown=wx.getStorageSync(shortcutKey);
  if(!Array.isArray(ids) || ids.length!==3 || new Set(ids).size!==3)return quickActions;
  const choices=ids.map(id=>shortcutChoices.find(item=>item.id===id)).filter((item):item is typeof quickActions[number]=>!!item);
  return choices.length===3 ? choices : quickActions;
}

function birdTiles(records:RecordView[]) {
  const birds=new Map<string,{id:string;name:string;count:number;path:string}>();
  for(const record of records){
    if(record.sample)continue;
    const sightings=new Map<string,string>();
    if(record.communityDraft?.species)sightings.set(record.communityDraft.species,record.communityDraft.speciesName || record.birdName);
    for(const target of record.targetConfirmations || [])if(target.species&&(!record.analysis?.analysisId||target.analysis===record.analysis.analysisId))sightings.set(target.species,target.name);
    sightings.forEach((name,id)=>{
      const bird=birds.get(id);
      if(bird)bird.count++;
      else birds.set(id,{id,name,count:1,path:record.mediaKind&&record.mediaKind!=='photo'?'':record.imagePath});
    });
  }
  return Array.from(birds.values());
}
function galleryItems(records: RecordView[], favorites: string[], tab: string) {
  const selected = new Set(favorites);
  return records.filter(record => !record.sample && record.mediaKind !== 'audio' && (tab !== 'favorites' || selected.has(record.id)))
    .slice(0,3).map(record => ({id:record.id, name:record.birdName, path:record.imagePath,
      kind:record.mediaKind || 'photo', date:record.observedDate || ''}));
}
const menu=[{id:'help',icon:'leaf',name:'羽迹指南针',hint:'查用法、找入口与重看导览'},{id:'library',icon:'journal',name:'鸟种资料库',hint:'查鸟名、看图鉴、听鸣声'},{id:'backup',art:'download',icon:'image',name:'本机备份与恢复',hint:'导出原件备份与合并恢复'},{id:'notes',art:'pen',icon:'journal',name:'我的随手记',hint:'记录鸟鸣、路线与观察随感'},{id:'journal',icon:'journal',name:'我的手帐',hint:'管理与排版观鸟手帐'},{id:'account',icon:'user',name:'鸟友号与隐私',hint:'昵称、鸟友号与隐私范围'},{id:'groups',icon:'chat',name:'观鸟群聊',hint:'与同好一起约伴观鸟'},{id:'cloud',icon:'pin',name:'云端私人观察',hint:'查看已同步的私人记录'},{id:'publications',art:'share',icon:'leaf',name:'我的社区发布',hint:'公开动态与审核进度'},{id:'history',icon:'clock',name:'观察与识别历史',hint:'回看全部观察与识别记录'},{id:'tripHistory',art:'location',icon:'leaf',name:'观鸟咨询记录',hint:'回顾历史出行路线与建议'},{id:'collection',icon:'collection',name:'收藏的本机观察',hint:'查看已收藏的本机观察'},{id:'saved',art:'folder',icon:'collection',name:'社区内容书签',hint:'重温收藏的帖子与鸟讯'},{id:'places',icon:'pin',name:'收藏地点',hint:'常去与想去的观鸟点'},{id:'friends',art:'people',icon:'user',name:'我的好友',hint:'鸟友列表与好友申请'},{id:'chat',icon:'chat',name:'私信与通知',hint:'私信消息与回复提醒'},{id:'badges',icon:'leaf',name:'徽章与成长',hint:'观鸟足迹与解锁徽章'},{id:'settings',icon:'settings',name:'设置与缓存',hint:'存储空间、缓存与连接诊断'}];
Page({
  _tripCheck:0,_attentionStop:null as (()=>void)|null,
  openCaptureRecovery(){wx.navigateTo({url:'/field/capture-recovery/index'});},
  onLoad(){bindTheme(this,true);this._attentionStop=watchAttention(value=>{if(this._visible&&this.data.galleryTab==='calendar'&&value.checkIn){acknowledgeCalendar();return;}const next=notificationTargets();if(JSON.stringify(next)!==JSON.stringify(this.data.moduleAttention))this.setData({moduleAttention:next});});},
  async loadIdentity(generation:number, revision:number){
    const current=()=>this._visible && this._profileGeneration===generation && sessionRevision()===revision;
    try {
      const account=await readIdentity();
      if(!current())return;
      if(!account.profile){this.setData({identity:'register',communityMemberId:account.id});return;}
      void this.loadCheckIn(account.id,generation,revision);
      this.setData({identity:'ready',communityMemberId:account.id,communityName:account.profile.nickname,communityAvatar:account.profile.avatar,
        level:account.profile.level||0,featured:account.profile.featured||[],handle:account.profile.birdNumber,bio:account.profile.bio});
      const member=await api(community+'/members/'+encodeURIComponent(account.id));
      if(!current())return;
      const showcase=await loadPresentation(account.id,member.showcase);
      if(current())this.setData({showcase,identityNotice:showcase.coverNotice?'封面加载失败，点此重试':''});
    }catch{if(current())this.setData({identity:this.data.communityName?'ready':'offline',identityNotice:'主页资料暂未加载，点此重试'});}
  },
  dailyQuiz(){if(sessionState()==='active')openQuiz();else hub('account');},
  openGrowth(){hub(sessionState()==='active'?'growth':'account');},
  retryIdentity(){this.onShow();},
  onPageScroll(event:{scrollTop:number}){this._scrollTop=event.scrollTop;const compactCover=event.scrollTop>180;if(compactCover!==this.data.compactCover)this.setData({compactCover});},
  changeShortcut(event:WechatMiniprogram.TouchEvent){
    const index=Number(event.currentTarget.dataset.index),current=this.data.quickActions;
    const choices=shortcutChoices.filter(item=>!current.some(action=>action.id===item.id));
    showAppActionSheet({itemList:choices.map(item=>'替换为'+item.name),success:result=>{
      if(!choices[result.tapIndex])return;
      const next=current.slice();next[index]=choices[result.tapIndex];
      try{wx.setStorageSync(shortcutKey,next.map(item=>item.id));this.setData({quickActions:next});}
      catch(error){this.setData({error:errorText(error)});}
    }});
  },
  monthStep(event:WechatMiniprogram.TouchEvent){
    const month=calendarMonth(this.data.month,Number(event.currentTarget.dataset.delta));
    this.setData({month,calendarSpotlight:librarySpotlight(month,this._calendarOffset),monthLabel:month.slice(0,7),cells:observationCells(month,this.data.observationActivity.counts,this.data.checkIn?.days||[])});
  },
  editCommunity(){if(this.data.identity==='ready')navigate({url:'/field/social/index?screen=account&edit=1'});else this.openStudio();},
  openStudio(){if(this.data.identity==='ready')navigate({url:'/field/studio/index'});else if(this.data.identity==='offline')this.retryIdentity();else hub('account');},
  data:{...themeData(),detailFailure:'',detailPixels:'',detailFavorite:false,cacheSize:'',guideSize:'',avatarSize:'',level:0,featured:[] as string[],moduleAttention:{} as Record<string,boolean>,themeError:'',writingRoute:'在线写作服务',localWritingAvailable:false,localWritingSelected:false,tripChecking:false,tripStatus:'',displayCacheInfo:{files:0,kilobytes:0},...personalLayout(390,650),recordAudioPlaying:false,calendarSpotlight:calendarSpotlight(calendarMonth(beijingDate())),observationActivity:observationActivity([]),checkInMode:'account',checkIn:null as CheckInSummary|null,checkInAvailable:false,checkInLoading:false,checkInBusy:false,checkInError:'',checkInReady:false,speechChecking:false,speechStatus:'',profileHeaderHeight:88,communityMemberId:'',guideCacheInfo:null as {files:number;kilobytes:number}|null,guideCacheError:'',guideCacheNotice:'',compactCover:false,month:calendarMonth(beijingDate()),monthLabel:beijingDate().slice(0,7),weekdays:['一','二','三','四','五','六','日'],cells:[] as ReturnType<typeof observationCells>,identity:'guest',identityNotice:'',handle:'',bio:'',showcase:present(),birdTiles:[] as {id:string;name:string;count:number;path:string}[],observationDay:'',cover:'woodland',quickActions,galleryTab:'recent',gallery:[] as ReturnType<typeof galleryItems>,localCloudId:'',localChannels:[] as {channel:string;status:string;reason:string;id:string}[],localStatusError:'',communityName:'',communityAvatar:'',numberEditing:'',numberDrafts:{} as Record<string,string>,cropBusy:false,name:'观鸟者',avatar:'/assets/avatars/owl.png',draftName:'',draftAvatar:'',edit:false,busy:false,avatarPersisted:true,error:'',records:[] as RecordView[],avatars,nativeAvatar:wx.canIUse('button.open-type.chooseAvatar'),view:'profile',observationCount:0,speciesCount:0,favoriteCount:0,favorites:[] as string[],shownRecords:[] as RecordView[],detail:null as RecordView|null,crop:false,cropSide:220,cropPath:'',cropWidth:0,cropHeight:0,cropDisplayW:220,cropDisplayH:220,cropZoom:1,cropRotation:0,cropX:0,cropY:0,storageKB:0,fileStorage:null as Awaited<ReturnType<typeof fileStorageInfo>>|null,fileStorageBusy:false,fileStorageError:'',menu,menuGroups:menuGroups.map(group=>({title:group.title,items:group.ids.map(id=>menu.find(item=>item.id===id)!)})),pageTitle:'羽迹',savedPlaces:[] as Array<SavedPlace&{dateLabel:string}>,placesBusy:false,cacheInfo:null as PreviewCacheInfo|null,cacheError:'',cacheNotice:'',writingChecking:false,writingStatus:'',writingReady:false,savedPosts:[] as Array<{id:string;title:string}>},
  _identityRevision:-1,
  _recordAudio:null as LocalAudioPlayback|null,
  stopRecordAudio(){this._recordAudio?.stop();},
  _calendarOffset:0,_calendarPhotoToken:0,
  async loadCalendarPhotos(){const token=++this._calendarPhotoToken;await prepareCalendarArt();if(token!==this._calendarPhotoToken||!this._visible||this.data.galleryTab!=='calendar')return;this.setData({calendarSpotlight:librarySpotlight(this.data.month,this._calendarOffset)});await refreshCalendarLibrary();if(token===this._calendarPhotoToken&&this._visible&&this.data.galleryTab==='calendar')this.setData({calendarSpotlight:librarySpotlight(this.data.month,this._calendarOffset)});},
  nextCalendarPhoto(){this._calendarOffset++;this.setData({calendarSpotlight:librarySpotlight(this.data.month,this._calendarOffset)});},
  _pickToken: 0,_visible:false,_profileGeneration:0,_writingCheck:0,_speechCheck:0,
  _scrollTop:0,_homeScroll:0,_filteredIds:null as Set<string>|null,
  _detailReturn:null as {view:string;title:string;scrollTop:number}|null,
  _cropDrag:null as {x:number;y:number;offsetX:number;offsetY:number}|null,
  resizeProfile(){if(typeof wx.getWindowInfo!=='function')return;const box=layout(this.data.view!=='profile');const cropSide=Math.max(1,Math.min(220,box.width-44)),k=cropSide/this.data.cropSide;this.setData({...personalLayout(box.width,box.height),profileHeaderHeight:box.headerHeight,cropSide,cropX:this.data.cropX*k,cropY:this.data.cropY*k});if(this.data.crop)this.fitCrop();},
  onResize(){this.resizeProfile();},
  onShow() {bindTheme(this,true);
    const recoveryHistory=takeProfileHistory();if(recoveryHistory){this._filteredIds=null;this._detailReturn=null;this.setData({view:'history',pageTitle:'观察与识别历史',detail:null,edit:false,crop:false});}
    this.resizeProfile();this._visible=true;if(this.data.galleryTab==='calendar')void this.loadCalendarPhotos();const generation=++this._profileGeneration,revision=sessionRevision();
    selectTab(this, 4);
    if(recoveryHistory)resetPageScroll(this);
    const active=sessionState()==='active';
    if(!active||this._identityRevision!==revision||this.data.identity!=='ready'){this.setData({communityName:'',communityAvatar:'',communityMemberId:'',handle:'',level:0,featured:[],bio:'',identity:active?'loading':'guest',identityNotice:'',showcase:present(),checkIn:null,checkInAvailable:false,checkInReady:false,checkInError:'',checkInLoading:false,checkInBusy:false});}this._identityRevision=revision;
    if(active)void this.loadIdentity(generation,revision);
    if (this.data.edit) return;
    try {
      const repository = localRepository(), profile = repository.profile();
      const originals=repository.list(),activity=observationActivity(originals.map(r=>({observedDate:r.observedDate,sample:isSampleObservation(r)})));
      const records=originals.map(r=>({...r,
        targetConfirmations:r.targetConfirmations?.map(c=>({...c,key:(c.analysis||'local')+'-'+c.rank})),
        communityDraft:r.communityDraft&&r.analysis&&r.communityDraft.analysis!==r.analysis.analysisId
          ?{...r.communityDraft,analysis:r.analysis.analysisId,species:null,speciesName:'待鉴定',target:null}:r.communityDraft,
        sample:isSampleObservation(r),timeLabel:observationTimeLabel(r),placeLabel:r.placeName||'未添加',savedLabel:beijingDateTime(r.createdAt)})),favorites=wx.getStorageSync('bird-assistant.favorites.v1')||[];
      if(!Array.isArray(favorites)||!favorites.every(id=>typeof id==='string'))throw new Error('本机收藏格式无法读取，已有内容未覆盖。');
      const cover = wx.getStorageSync(coverKey) === 'waterside' ? 'waterside' : 'woodland';
      const listView=this.data.view==='detail'?this._detailReturn?.view:this.data.view;
      const filteredIds=this._filteredIds;
      const shownRecords=listView==='collection'?records.filter(record=>favorites.includes(record.id)):
        listView==='history' && filteredIds?records.filter(record=>filteredIds.has(record.id)):records;
      this.setData({name:profile.name,avatar:profile.avatar,cover,records,quickActions:readShortcuts(),observationActivity:activity,cells:observationCells(this.data.month,activity.counts,this.data.checkIn?.days||[]),birdTiles:birdTiles(records),favorites,gallery:galleryItems(records,favorites,this.data.galleryTab),...observationStats(originals,favorites),shownRecords,detailFavorite:!!this.data.detail&&favorites.includes(this.data.detail.id),detail:this.data.detail?records.find(r=>r.id===this.data.detail?.id)||null:null,error:''});
      if(this.data.view==='detail' && this.data.detail)void this.loadLocalStatus(this.data.detail);
    } catch (error) { this.setData({ error: errorText(error) }); }
    if(this.data.view==='places')this.loadPlaces();
    if(this.data.view==='settings')this.scheduleSettings();
  },
  onHide(){clearTimeout(this._settingsTimer);this._fileStorageToken++;this.setData({fileStorageBusy:false});this._calendarPhotoToken++;this._tripCheck++;if(this.data.tripChecking)this.setData({tripChecking:false,tripStatus:'检查已暂停，可返回后重试。'});this.stopRecordAudio();this._visible=false;this._detailCheck++;if(this.data.detailFailure)this.setData({detailFailure:''});this._speechCheck++;if(this.data.speechChecking)this.setData({speechChecking:false,speechStatus:'检查已暂停，可返回后重试。'});this._profileGeneration++;this._writingCheck++;if(this.data.writingChecking)this.setData({writingChecking:false,writingStatus:'检查已暂停，可返回后重新检查。'});},
  onUnload() {clearTimeout(this._settingsTimer);this._calendarPhotoToken++;this._attentionStop?.();this._attentionStop=null;unbindTheme(this);this._tripCheck++; this.stopRecordAudio();this._visible=false;this._profileGeneration++;this._writingCheck++;this._pickToken++; },
  changeCover() {
    showAppActionSheet({itemList:coverOptions.map(option=>option.name + (option.id===this.data.cover?' · 当前':'')), success:result=>{
      const option = coverOptions[result.tapIndex];
      if (!option || this.data.view !== 'profile') return;
      try { wx.setStorageSync(coverKey,option.id); this.setData({cover:option.id}); }
      catch (error) { this.setData({error:errorText(error)}); }
    }});
  },
  openStat(event:WechatMiniprogram.TouchEvent){
    const stat=String(event.currentTarget.dataset.stat),actual=this.data.records.filter(record=>!isSampleObservation(record));
    if(!['observations','names','favorites'].includes(stat))return;
    const rows=stat==='favorites'?actual.filter(record=>this.data.favorites.includes(record.id)):stat==='names'?actual.filter(record=>observationStats([record],[]).speciesCount>0):actual;
    this.showSelection(rows,stat==='favorites'?'收藏的本机观察':stat==='names'?'已标注鸟名的观察':'我的本机观察');
  },
  selectGallery(event:WechatMiniprogram.TouchEvent) {
    const tab = String(event.currentTarget.dataset.tab);if(tab==='calendar'){acknowledgeCalendar();void this.loadCalendarPhotos();}
    this.setData({galleryTab:tab,gallery:galleryItems(this.data.records,this.data.favorites,tab)});
  },
  speciesRecords(event:WechatMiniprogram.TouchEvent){
    const id=event.currentTarget.dataset.id;
    this.showSelection(this.data.records.filter(record=>!record.sample && (record.communityDraft?.species===id || record.targetConfirmations?.some(target=>target.species===id&&(!record.analysis?.analysisId||target.analysis===record.analysis.analysisId)))), '鸟种观察');
  },
  chooseDay(event:WechatMiniprogram.TouchEvent){
    const day=String(event.currentTarget.dataset.day);if(!this.data.observationActivity.counts[day]&&this.data.checkIn?.days.includes(day)){showAppModal({title:day,content:'这一天已签到，暂没有本机观察记录。',showCancel:false});return;}
    this.setData({observationDay:day});
    this.showSelection(this.data.records.filter(record=>!record.sample && record.observedDate===day),day+' 的观察');
  },
  showSelection(rows:RecordView[],title:string){this._homeScroll=this._scrollTop;this._filteredIds=new Set(rows.map(row=>row.id));this.setData({shownRecords:rows,pageTitle:title,view:'history'});resetPageScroll(this);},
  galleryImageError(event:WechatMiniprogram.TouchEvent) {
    const index = this.data.gallery.findIndex(item=>item.id===event.currentTarget.dataset.id);
    if (index >= 0) this.setData({[`gallery[${index}].path`]:''});
  },
  identify() { wx.switchTab({url:'/pages/identify/index'}); },
  edit() { this.setData({edit:true,view:'edit',pageTitle:'编辑资料',draftName:this.data.name,draftAvatar:this.data.avatar,avatarPersisted:true,error:''});resetPageScroll(this); },
  changeName(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ draftName: event.detail.value }); },
  chooseDefault(event: WechatMiniprogram.TouchEvent) {
    const id = String(event.currentTarget.dataset.id);
    if (avatars.some(avatar => avatar.id === id)) { this._pickToken++; this.setData({ draftAvatar: '/assets/avatars/' + id + '.png', avatarPersisted: true }); }
  },
  chooseAvatar(event: WechatMiniprogram.CustomEvent<{ avatarUrl?: string }>) {
    if (this.data.edit&&!this.data.busy&&event.detail.avatarUrl) { this._pickToken++; this.setData({ draftAvatar: event.detail.avatarUrl, avatarPersisted: false, error: '' }); }
  },
  avatarError(event:WechatMiniprogram.CustomEvent<{errMsg?:string}>){
    if(!this.data.edit||this.data.busy)return;
    // Native chooser cancellation is expected; preserve the entire draft.
    if(/cancel/i.test(event.detail.errMsg||''))return;
    this.setData({error:'系统头像选择未完成，可重试或上传自己的图片。'});
  },
  chooseFallback() {
    const token = ++this._pickToken;
    choosePhoto(['album']).then(path=>{if(path&&token===this._pickToken&&this.data.edit)wx.getImageInfo({src:path,success:info=>{if(token!==this._pickToken)return;this.setData({crop:true,cropPath:info.path,cropWidth:info.width,cropHeight:info.height,cropZoom:1,cropRotation:0,cropX:0,cropY:0});this.fitCrop();resetPageScroll(this);},fail:()=>this.setData({error:'图片无法读取，原头像仍保留。'})});}).catch(error=>{if(token===this._pickToken)this.setData({error:errorText(error)});});
  },
  cancel() { if (this.data.busy) return; this._pickToken++; this.setData({edit:false,view:'profile',pageTitle:'羽迹',crop:false,error:''});this.resizeProfile();resetPageScroll(this); },
  save() {
    if (this.data.busy) return;
    if (!this.data.draftName.trim()) { this.setData({ error: '请填写显示名称。' }); return; }
    this.setData({ busy: true, error: '' });
    const persist = this.data.avatarPersisted ? Promise.resolve(this.data.draftAvatar) : persistImage(this.data.draftAvatar);
    persist.then(avatar => {
      this.setData({ draftAvatar: avatar, avatarPersisted: true });
      const profile = localRepository().saveProfile({ name: this.data.draftName, avatar });
      this._pickToken++;this.setData({name:profile.name,avatar:profile.avatar,edit:false,busy:false,view:'profile',pageTitle:'羽迹'});this.resizeProfile();resetPageScroll(this);
      wx.showToast({ title: '已保存在本机', icon: 'success' });
    }).catch(error => this.setData({ busy: false, error: errorText(error) }));
  },
  preview(event: WechatMiniprogram.TouchEvent) {
    const record = this.data.records.find(item => item.id === event.currentTarget.dataset.id);
    if(record?.mediaKind==='audio'){if(!this._recordAudio)this._recordAudio=new LocalAudioPlayback(()=>this.setData({error:'录音暂时无法回放，原件仍保留。'}),state=>{if(this._visible)this.setData({recordAudioPlaying:state.playing});});this._recordAudio.toggle(record.imagePath);return;}
    if (record) nativeCallbacks(wx.previewImage,{ urls: [record.imagePath], fail: () => wx.showToast({ title: '照片暂时无法显示，记录仍保留', icon: 'none' }) },'image-preview');
  },
  menu(e:WechatMiniprogram.TouchEvent){this.stopRecordAudio();
    const view=String(e.currentTarget.dataset.id);
    if(view==='help'){navigate({url:'/field/help/index'});return;}
    if(view==='backup'){navigate({url:'/field/backup/index'});return;}
    if(view==='notes'){navigate({url:'/field/notes/index'});return;}
    if(view==='identify'){this.identify();return;}
    if(view==='activity'){hub('inbox');return;}
    if(view==='journal'){wx.switchTab({url:'/pages/journal/index'});return;}
    if(view==='tripHistory'){navigate({url:'/travel/trip/index?history=1'});return;}
    const item=this.data.menu.find(m=>m.id===view),destinations:Record<string,string>={library:'library',friends:'friends',account:'account',groups:'groups',chat:'inbox',badges:'growth',saved:'bookmarks',cloud:'observations',publications:'mine'};
    if(destinations[view]){hub(destinations[view]);return;}if(!item)return;
    this._homeScroll=this._scrollTop;this._filteredIds=null;
    this.setData({view,pageTitle:item.name,shownRecords:view==='collection'?this.data.records.filter(r=>this.data.favorites.includes(r.id)):this.data.records,error:''});
    if(view==='places')this.loadPlaces();if(view==='settings')this.scheduleSettings();resetPageScroll(this);
  },
  loadPlaces(){try{this.setData({savedPlaces:readSavedPlaces().map(place=>({...place,dateLabel:beijingDateTime(place.updatedAt)})),error:''});}catch(error){this.setData({error:errorText(error)});}},
  async addPlace(){
    if(this.data.placesBusy)return;const token=++this._pickToken;this.setData({placesBusy:true,error:''});
    try{const place=await wx.chooseLocation({});if(token!==this._pickToken||this.data.view!=='places')return;
      savePlace({name:place.name,address:place.address||'',latitude:place.latitude,longitude:place.longitude});this.loadPlaces();wx.showToast({title:'地点已收藏',icon:'success'});
    }catch(error){if(token===this._pickToken&&!/cancel/i.test(String((error as {errMsg?:string})?.errMsg||'')))this.setData({error:errorText(error)});}
    finally{if(token===this._pickToken)this.setData({placesBusy:false});}
  },
  openPlace(e:WechatMiniprogram.TouchEvent){
    const place=this.data.savedPlaces.find(item=>item.id===e.currentTarget.dataset.id);if(!place)return;
    openMap(place,'','所有鸟种',0,{scale:15,precisionLabel:'收藏地点 · '+place.name});
  },
  deletePlace(e:WechatMiniprogram.TouchEvent){
    const place=this.data.savedPlaces.find(item=>item.id===e.currentTarget.dataset.id);if(!place)return;
    showAppModal({title:'移除收藏地点？',content:place.name,confirmText:'移除',success:reply=>{if(!reply.confirm||this.data.view!=='places')return;try{removeSavedPlace(place.id);this.loadPlaces();}catch(error){this.setData({error:errorText(error)});}}});
  },
  cleanDisplayCache(){try{clearDisplayMediaCache();this.setData({cacheNotice:'头像与封面缓存已清理，下次查看时重新读取。'});this.refreshSettings();}catch(error){this.setData({cacheError:errorText(error)});}},
  chooseAppTheme(event:WechatMiniprogram.TouchEvent){
    const value=String(event.currentTarget.dataset.theme);if(!['system','light','dark'].includes(value))return;
    try{setThemeChoice(value as ThemeChoice);this.setData({themeError:''});}catch{this.setData({themeError:'外观偏好未能保存，请重试。'});}
  },
  _detailCheck:0,_fileStorageToken:0,
  async inspectFileStorage(){if(this.data.fileStorageBusy)return;const token=++this._fileStorageToken,current=()=>this._visible&&this.data.view==='settings'&&token===this._fileStorageToken;this.setData({fileStorageBusy:true,fileStorageError:''});try{const value=await fileStorageInfo(current);if(current())this.setData({fileStorage:value});}catch(error){if(current())this.setData({fileStorageError:errorText(error)});}finally{if(token===this._fileStorageToken)this.setData({fileStorageBusy:false});}},
  _settingsTimer:0 as ReturnType<typeof setTimeout>,
  scheduleSettings(){
    clearTimeout(this._settingsTimer);
    this._settingsTimer=setTimeout(()=>{if(this._visible&&this.data.view==='settings')this.refreshSettings();},240);
  },
  cacheSizeLabel(kb:number){return kb>=1024?(kb/1024).toFixed(1)+' MB':kb+' KB';},
  refreshSettings(){
    const displayCacheInfo=displayMediaCacheInfo();this.setData({displayCacheInfo,avatarSize:this.cacheSizeLabel(displayCacheInfo.kilobytes),writingRoute:writingConnectionName(),localWritingAvailable:wx.getDeviceInfo?.().platform==='devtools',localWritingSelected:usesLocalWriting()});
    try{const guideCacheInfo=publicGuideCacheInfo();this.setData({guideCacheInfo,guideSize:this.cacheSizeLabel(guideCacheInfo.kilobytes),guideCacheError:''});}catch(error){this.setData({guideCacheInfo:null,guideCacheError:errorText(error)});}
    try{const cacheInfo=previewCacheInfo();this.setData({storageKB:wx.getStorageInfoSync().currentSize,cacheInfo,cacheSize:this.cacheSizeLabel(cacheInfo.kilobytes),cacheError:''});}
    catch(error){this.setData({cacheInfo:null,cacheError:errorText(error)});}
  },
  async loadCheckIn(owner:string,generation?:number,revision=sessionRevision()){
    const loadGeneration=generation??this._profileGeneration;const current=()=>this._visible&&loadGeneration===this._profileGeneration&&revision===sessionRevision()&&sessionState()==='active';this.setData({checkInLoading:true,checkInError:''});
    try{const caps=await api(community+'/capabilities');if(!current())return;if(caps.dailyCheckIn!==1){this.setData({checkIn:localCheckInSummary(owner),checkInMode:'local',checkInReady:true,checkInAvailable:true});return;}const value=checkedSummary(await api(community+'/checkins'));if(current()&&owner===this.data.communityMemberId)this.setData({checkIn:value,checkInMode:'account',checkInReady:true,checkInAvailable:true});}
    catch(error){if(current())try{this.setData({checkIn:localCheckInSummary(owner),checkInMode:'local',checkInReady:true,checkInAvailable:true,checkInError:''});}catch{this.setData({checkInReady:false,checkInError:errorText(error)});}}finally{if(current())this.setData({checkInLoading:false,cells:observationCells(this.data.month,this.data.observationActivity.counts,this.data.checkIn?.days||[])});if(current()&&this.data.checkIn)updateCheckInAttention(owner,this.data.checkIn);}
  },
  async dailyCheckIn(){if(this.data.checkInBusy||this.data.checkInLoading||this.data.identity!=='ready'||!this.data.checkInAvailable||this.data.checkIn?.checkedIn)return;const revision=sessionRevision(),generation=this._profileGeneration,owner=this.data.communityMemberId;const current=()=>this._visible&&revision===sessionRevision()&&generation===this._profileGeneration&&owner===this.data.communityMemberId;this.setData({checkInBusy:true,checkInError:''});try{const value=this.data.checkInMode==='local'?localCheckIn(owner):checkedSummary(await api(community+'/checkins','POST',{version:1}));if(current()){this.setData({checkIn:value,checkInReady:true,cells:observationCells(this.data.month,this.data.observationActivity.counts,value.days)});updateCheckInAttention(owner,value);}}catch(error){if(current())this.setData({checkInError:errorText(error)});}finally{if(current())this.setData({checkInBusy:false});}},
  retryCheckIn(){if(this.data.identity==='ready')void this.loadCheckIn(this.data.communityMemberId);else hub('account');},
  onShareAppMessage(event:{from?:string;target?:{dataset?:{kind?:string}}}){const kind=event?.target?.dataset?.kind;const count=kind==='checkin'?this.data.checkIn?.streak:kind==='observations'?this.data.observationActivity.streak:0;return {title:count?kind==='checkin'?'我已连续签到 '+count+' 天，一起留下观鸟记录':'我已连续观察 '+count+' 天，慢慢记录每一次相遇':'羽迹 · 留下每一次相遇',path:'/pages/profile/index',imageUrl:'/assets/covers/woodland.jpg'};},
  placeOptions(event:WechatMiniprogram.TouchEvent){if(!this.data.savedPlaces.some(item=>item.id===event.currentTarget.dataset.id))return;showAppActionSheet({itemList:['在地图查看','移除收藏'],success:value=>{if(this.data.view!=='places')return;if(value.tapIndex===0)this.openPlace(event);else if(value.tapIndex===1)this.deletePlace(event);}});},
  appearanceSettings(){navigate({url:'/personal/appearance/index'});},
  calendarImageError(){const current=this.data.calendarSpotlight,fallback=calendarSpotlight(this.data.month,true);if(current.image!==fallback.image)this.setData({calendarSpotlight:fallback});},
  monthlyPhotoCredit(){const p=this.data.calendarSpotlight;if(!p.source)return;showAppModal({title:p.title,content:p.caption+'\n摄影：'+p.credit+'\n照片已缩放与裁切显示。许可：'+p.license,confirmText:'复制来源',cancelText:'关闭',success:r=>{if(r.confirm)wx.setClipboardData({data:p.source});}});},
  openMicrophoneSettings(){wx.openSetting({fail:()=>this.setData({speechStatus:'未能打开权限设置，可在微信中手动管理麦克风权限。'})});},
  async checkSpeech(){if(this.data.speechChecking)return;if(sessionState()!=='active'){this.setData({speechStatus:'请先登录社区账号，再检查语音服务。'});return;}const revision=sessionRevision(),token=++this._speechCheck,current=()=>this._visible&&revision===sessionRevision()&&token===this._speechCheck;this.setData({speechChecking:true,speechStatus:'正在检查…'});try{const result=await api('/api/v1/journal/capabilities');if(current())this.setData({speechStatus:result.version===1&&result.asrEnabled?'语音转写已配置，可在会话中录音后转写；实际识别需网络。':'语音转写尚未启用，仍可直接输入文字。'});}catch(error){if(current())this.setData({speechStatus:errorText(error)});}finally{if(current())this.setData({speechChecking:false});}},
  cleanGuideCache(){
    try{const result=clearPublicGuideCache();this.setData({guideCacheNotice:'已清理 '+result.removed+' 张公开图鉴照片'+(result.remaining?'，'+result.remaining+' 张稍后可重试清理':'')+'。',guideCacheError:''});this.refreshSettings();}
    catch(error){this.setData({guideCacheError:errorText(error)});}
  },
  cleanPreviewCache(){
    if(!this.data.cacheInfo||(!this.data.cacheInfo.files&&!this.data.cacheInfo.entries))return;
    showAppModal({title:'清理手帐预览缓存？',content:'只移除可重新生成的缩略图与索引。手帐、撤销历史、帖子草稿、AI建议、观察原图和账号资料保留。',confirmText:'清理预览',success:reply=>{
      if(!reply.confirm||this.data.view!=='settings')return;
      try{const result=clearPreviewCache();this.setData({cacheNotice:result.failed?'已清理部分预览，有些缓存暂未释放，可稍后重试。':'预览缓存已清理，下次打开手帐时重新生成。'});this.refreshSettings();}
      catch(error){this.setData({cacheError:errorText(error)});}
    }});
  },
  toggleLocalWriting(event:WechatMiniprogram.CustomEvent<{value:boolean}>){
    if(wx.getDeviceInfo?.().platform!=='devtools')return;
    try{wx.setStorageSync(LOCAL_WRITING_SETTING,event.detail.value===true);this._writingCheck++;this.setData({localWritingSelected:usesLocalWriting(),writingRoute:writingConnectionName(),writingChecking:false,writingReady:false,writingStatus:''});}catch{this.setData({writingStatus:'写作连接偏好未能保存，请重试。'});}
  },
  async checkTrip(){
    if(this.data.tripChecking)return;if(sessionState()!=='active'){this.setData({tripStatus:'请先登录羽迹，再检查出行顾问。'});return;}const generation=++this._tripCheck,revision=sessionRevision();
    const current=()=>generation===this._tripCheck&&this._visible&&revision===sessionRevision()&&sessionState()==='active';
    this.setData({tripChecking:true,tripStatus:''});
    try{const result=await api('/api/v1/map/trip-capabilities');if(!current())return;
      this.setData({tripStatus:result.version===1&&result.configured===true&&result.budgetedLookups===1?'出行顾问已配置；实际回答仍需发起一次咨询确认。':result.configured===false?'出行顾问尚未配置，请维护者检查服务设置。':'出行顾问服务需要更新，请维护者部署当前版本。'});
    }catch(error){if(current())this.setData({tripStatus:'出行顾问检查未完成：'+errorText(error)});}
    finally{if(generation===this._tripCheck&&this._visible)this.setData({tripChecking:false});}
  },
  async checkWriting(){
    if(this.data.writingChecking)return;
    if(!usesLocalWriting()&&sessionState()!=='active'){this.setData({writingStatus:'请先登录羽迹，再检查手机写作服务。',writingReady:false});return;}
    const generation=++this._writingCheck,revision=sessionRevision();this.setData({writingChecking:true,writingStatus:'正在检查服务配置…',writingReady:false});
    const current=()=>this._visible&&generation===this._writingCheck&&revision===sessionRevision()&&(usesLocalWriting()||sessionState()==='active');
    try{const result=await inspectWritingConnection();
      if(current())this.setData({writingReady:true,writingStatus:result.name+'已配置。实际生成仍需在手帐或帖子中主动发起。'});
    }catch(error){if(current())this.setData({writingReady:false,writingStatus:errorText(error)});}
    finally{if(current())this.setData({writingChecking:false});}
  },
  async loadLocalStatus(detail:RecordView){
    this.setData({localCloudId:'',localChannels:[],localStatusError:''});
    if(detail.sample || (detail.mediaKind && detail.mediaKind!=='photo') || sessionState()==='out')return;
    try{
      const reference=detail.communityDraft?.reference || detail.id;
      const state=await api('/api/v2/observations/by-reference/'+encodeURIComponent(reference));
      if(this.data.detail?.id===detail.id)this.setData({localCloudId:state.id||'',localChannels:state.channels});
    }catch{if(this.data.detail?.id===detail.id)this.setData({localStatusError:'暂时无法读取公开进度'});}
  },
  localShare(){
    const detail=this.data.detail;
    if(!detail || detail.sample || (detail.mediaKind && detail.mediaKind!=='photo'))return;
    if(this.data.localCloudId){hub('record',this.data.localCloudId);return;}
    const draft:Draft=detail.communityDraft || {reference:detail.id,path:detail.imagePath,species:null,speciesName:'待鉴定',analysis:detail.analysis?.analysisId||null,target:null,
      date:detail.observedDate||'',time:detail.observedAt?beijingDateTime(detail.observedAt).slice(11,16):'',note:detail.notes,place:detail.placeName||'',point:null,device:''};
    setDraft({...draft,path:detail.imagePath});hub('publish');
  },
  localSpecies(){const species=this.data.detail?.communityDraft?.species;if(species)hub('species',species);},
  copyDiagnostics(){try{wx.setClipboardData({data:diagnosticText()});}catch(error){this.setData({error:errorText(error)});}},
  reviewLocal(){const id=this.data.detail?.id;if(id){queueObservationReview(id);wx.switchTab({url:'/pages/identify/index'});}},
  detailPhotoLoaded(e:WechatMiniprogram.CustomEvent<{width:number;height:number}>){
    const row=this.data.detail,source=e.currentTarget.dataset,w=e.detail.width,h=e.detail.height;
    if(!this._visible||this.data.view!=='detail'||!row||row.id!==source.id||row.imagePath!==source.path)return;
    if(Number.isFinite(w)&&Number.isFinite(h)&&w>0&&h>0)this.setData({detailPixels:Math.round(w)+' × '+Math.round(h)+' px'});
  },
  detailPhotoError(e:WechatMiniprogram.CustomEvent){
    const detail=this.data.detail;
    if(!detail||this.data.view!=='detail'||detail.id!==e.currentTarget.dataset.id)return;
    const token=++this._detailCheck;
    this.setData({detailPixels:'',detailFailure:'正在检查本机原图…'});
    void originalHealth(detail.imagePath).then(message=>{
      if(this._visible&&this.data.view==='detail'&&this.data.detail?.id===detail.id&&this.data.detail.imagePath===detail.imagePath&&token===this._detailCheck)this.setData({detailFailure:message});
    });
  },
  retryDetailPhoto(){this._detailCheck++;this.setData({detailFailure:''});},
  openRecord(e:WechatMiniprogram.TouchEvent){const detail=this.data.records.find(r=>r.id===e.currentTarget.dataset.id);if(detail){this._detailReturn={view:this.data.view,title:this.data.pageTitle,scrollTop:this._scrollTop};this._detailCheck++;this.setData({detail,detailFailure:'',detailPixels:'',detailFavorite:this.data.favorites.includes(detail.id),view:'detail',pageTitle:'观察详情'});void this.loadLocalStatus(detail);resetPageScroll(this);}},
  favorite(){const r=this.data.detail;if(!r)return;const favorites=this.data.favorites.includes(r.id)?this.data.favorites.filter(id=>id!==r.id):[...this.data.favorites,r.id];try{wx.setStorageSync('bird-assistant.favorites.v1',favorites);this.setData({favorites,detailFavorite:favorites.includes(r.id),gallery:galleryItems(this.data.records,favorites,this.data.galleryTab),...observationStats(this.data.records,favorites)});wx.showToast({title:favorites.includes(r.id)?'已加入我的收藏':'已移除收藏',icon:'none'});}catch(error){this.setData({error:errorText(error)});}},
  back(){this.stopRecordAudio();
    if(this.data.crop){this.setData({crop:false});return;}
    if(this.data.edit){this.cancel();return;}
    const target=(this.data.view==='detail' && this._detailReturn)||{view:'profile',title:'羽迹',scrollTop:this._homeScroll};
    this._detailReturn=null;
    if(target.view==='profile')this._filteredIds=null;
    this.setData({view:target.view,pageTitle:target.title,detail:null,error:'',
      ...(target.view==='collection'?{shownRecords:this.data.records.filter(record=>this.data.favorites.includes(record.id))}:{})});
    this.resizeProfile();syncNavigation(this);wx.nextTick(()=>scrollPage({scrollTop:target.scrollTop,duration:0}));
  },
  fitCrop(){const d=this.data,box=avatarCrop(d.cropWidth,d.cropHeight,d.cropZoom,d.cropRotation,d.cropX,d.cropY,d.cropSide);this.setData({cropDisplayW:round2(box.cropDisplayW),cropDisplayH:round2(box.cropDisplayH),cropX:round2(box.cropX),cropY:round2(box.cropY)});},
  setCropValue(key:string,value:number){if(!Number.isFinite(value))return;if(key==='cropZoom')this.setData({cropZoom:round2(clamp(value,1,3))});else if(key==='cropRotation')this.setData({cropRotation:round2(clamp(value,-180,180))});else return;this.fitCrop();},
  cropZoom(e:WechatMiniprogram.CustomEvent<{value:number}>){this.setData({numberEditing:''});this.setCropValue('cropZoom',Number(e.detail.value));},
  numberInput(e:WechatMiniprogram.CustomEvent<{value:string}>){const key=String(e.currentTarget.dataset.key);if(!['cropZoom','cropRotation'].includes(key))return '';const current=String(key==='cropZoom'?this.data.cropZoom:this.data.cropRotation),previous=this.data.numberEditing===key?this.data.numberDrafts[key]??current:current,text=numberDraft(e.detail.value,previous);this.setData({numberEditing:key,numberDrafts:{...this.data.numberDrafts,[key]:text}});const value=parseNumberDraft(text);if(value!==null)this.setCropValue(key,value);return text;},
  numberCommit(e:WechatMiniprogram.CustomEvent<{value:string}>){const key=String(e.currentTarget.dataset.key);if(this.data.numberEditing!==key)return;const value=parseNumberDraft(this.data.numberDrafts[key]||'');if(value!==null)this.setCropValue(key,value);this.setData({numberEditing:''});},
  rotate(e:WechatMiniprogram.TouchEvent){this.setData({cropRotation:round2((this.data.cropRotation+Number(e.currentTarget.dataset.delta)+540)%360-180),cropX:0,cropY:0,numberEditing:''});this.fitCrop();},
  resetCropRotation(){this.setData({cropRotation:0,cropX:0,cropY:0,numberEditing:''});this.fitCrop();},
  cropStart(e:WechatMiniprogram.TouchEvent){const t=e.touches[0];this._cropDrag={x:t.clientX,y:t.clientY,offsetX:this.data.cropX,offsetY:this.data.cropY};},
  cropMove(e:WechatMiniprogram.TouchEvent){const g=this._cropDrag,t=e.touches[0];if(g&&t){this.setData({cropX:g.offsetX+t.clientX-g.x,cropY:g.offsetY+t.clientY-g.y});this.fitCrop();}},
  cropEnd(){this._cropDrag=null;},cancelCrop(){this.setData({crop:false});},
  async useCrop(){
    if(this.data.cropBusy)return;const d={...this.data};this.setData({cropBusy:true,error:''});
    try{
      const canvas=await getCanvas(this,'#avatar-export',512,512),ctx=canvas.getContext('2d'),image=await loadCanvasImage(canvas,d.cropPath),k=512/d.cropSide;
      ctx.fillStyle='#fffef9';ctx.fillRect(0,0,512,512);ctx.save();ctx.translate(256+d.cropX*k,256+d.cropY*k);ctx.rotate(d.cropRotation*Math.PI/180);ctx.drawImage(image,-d.cropDisplayW*k/2,-d.cropDisplayH*k/2,d.cropDisplayW*k,d.cropDisplayH*k);ctx.restore();
      const path=await exportCanvas(canvas);this.setData({draftAvatar:path,avatarPersisted:false,crop:false});resetPageScroll(this);
    }catch(error){this.setData({error:errorText(error)});}finally{this.setData({cropBusy:false});}
  }
});
