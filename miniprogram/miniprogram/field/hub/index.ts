import {userRoot} from '../../services/local-space';
import {pickMapPoint} from '../../services/manual-place';
import {pagePull,stopPagePull} from '../../services/page-pull';
import {forumSelf,invalidateByline} from '../../services/community';
import {audioTime} from '../../services/media-review';
import {keyboardLayoutMethods} from '../../services/keyboard-layout';
import {elasticDestination,clearElasticTabs} from '../../services/elastic-tabs';
import {markForumSubmission} from '../../services/community';
import {badgeDetailData,badgeDetailMethods} from '../services/badge-detail';
import {acknowledgeCurrentBadges} from '../../services/notification-badges';
import {showAppModal} from '../../services/app-dialogs';
import {openFindBirds} from '../../services/find-birds-navigation';
import {detailedPlace} from '../../services/place-names';
import {BADGE_ART} from '../services/badge-art';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {libraryIndicator,nextLibraryCover,activeAtlasOrder,AtlasAnchor,libraryJelly,libraryJellyStyle,LibraryJelly,atlasRailScroll} from '../services/library-motion';
import {speciesUnderlineStyle} from '../services/species-motion';
import {easeSpeciesScroll,speciesScrollTarget} from '../services/species-motion';
import {choosePhoto,persistImage} from '../../services/media';
import {beginSheetDrag,moveSheetDrag,endSheetDrag,resetSheetDrag} from '../../services/sheet-gesture';
import {previewMedia} from '../../services/native-ui';
import {displayedDistance} from '../services/map-ordering';
import {acceptPickedMedia} from '../../services/media-import';
import {readPublishedPhoto,savePublishedPhoto} from '../../services/publication-photo';
import {PostImage,postGallery,checkPostImages} from '../../services/post-media';
import {cleanPhotoDetails,withPhotoDetails,withEmbeddedPhotoDetails,PhotoDetails} from '../../services/photo-details';
import {forumReadStamp,rememberForumPost,patchForumPost,patchForumReaction} from '../../services/forum-state';
import {installAdaptiveSheets,stopAdaptiveSheets,fitAdaptiveSheets} from '../../services/adaptive-sheets';
import {layout} from '../../services/layout';
import {navigate,scrollPage} from '../../services/navigation';
import {api,community,Draft,getDraft,hub,imageUrl,key,openMap,Point,privatePhoto,sessionRevision,sessionState,setCompose,setDraft,takeCompose,uploadPhoto} from '../../services/community';

import {forumPost} from '../../services/forum';
import {replyWindow,REPLY_ROOT_BATCH,REPLY_CHILD_BATCH} from '../services/reply-window';
import {readReplyDraft,saveReplyDraft,ReplyDraft} from '../services/reply-drafts';
import {AtlasBird,atlasView,orderName,familyName} from '../services/recorded-atlas';
import {guideSummary,readGuideShelf,rememberGuide,bookmarkGuide,externalExplore} from '../services/guide-shelf';
import {compareBirds} from '../../services/field-guide';
import {LocalAudioPlayback} from '../../services/audio-playback';
import {audioOptions,audioCredit,GuideAudioOption} from '../services/guide-audio';
import {chinesePlace} from '../../services/place-names';
import {readMapView} from '../../services/map-view';
import {photoInfo} from '../../services/photo-info';
import {localRepository} from '../../services/repository';
import type {ObservationPhoto} from '../../services/observation-photo';

const names:Record<string,string>={external:'外部社区鸟讯',library:'鸟种资料库',species:'鸟种资料',record:'观察与讨论',publish:'发布观察',
  feed:'鸟友讨论',mine:'我的发布',observations:'私人观察',bookmarks:'我的收藏',inbox:'私聊',chat:'与鸟友私聊',growth:'徽章与成长'};
type Tap=WechatMiniprogram.TouchEvent;
type Input=WechatMiniprogram.CustomEvent<{value:string}>;
function replyPhotos(row:any){return {...row,gallery:(row.gallery||[]).map((photo:{image:string})=>({...photo,displayImage:imageUrl(photo.image)||photo.image}))};}
function message(error:unknown){return error instanceof Error?error.message:'请求失败，请重试。';}

Page({...badgeDetailMethods,...keyboardLayoutMethods,
  async pinBadge(event:Tap){
    const record=this.data.record, label=String(event.currentTarget.dataset.name);
    if(!record || this.data.busy || !record.badges.includes(label))return;
    const featured:string[]=record.featured;
    const labels=featured.includes(label)?featured.filter(item=>item!==label):[...featured,label];
    if(labels.length>3){this.setData({badgeNotice:'主页最多展示三枚，请先移出一枚再添加。'});return;}
    const generation=this._generation,revision=sessionRevision();
    this.setData({busy:true,error:''});
    try{
      const updated=await api(community+'/me/badges','PUT',{labels});
      if(generation===this._generation && revision===sessionRevision()){this.setData({record:updated,badgeNotice:''});this.refreshBadgeDetail();}
    }catch{if(generation===this._generation)this.setData({error:'徽章未保存，请重试。',badgeNotice:'徽章未保存，请重试。'});}
    finally{if(generation===this._generation)this.setData({busy:false});}
  },
  _reactionTimers:{} as Partial<Record<'like'|'bookmark',ReturnType<typeof setTimeout>>>,
  stopReactionMotion(){for(const kind of ['like','bookmark'] as const)clearTimeout(this._reactionTimers[kind]);this._reactionTimers={};this.setData({reactionMotion:{like:'',bookmark:''}});},
  _atlasJellyRail:null as LibraryJelly|null,_atlasRailTop:0,_atlasRailPhase:0,
  _atlasBirds:[] as AtlasBird[],_atlasFamily:'',_atlasLimit:30,_atlasRailTimer:0,_atlasShelfTimer:0,_atlasMeasureSequence:0,_atlasAnchors:[] as AtlasAnchor[],_atlasScrollTop:0,
  _audioPlayer:null as LocalAudioPlayback|null,
  sheetDragStart(event:WechatMiniprogram.TouchEvent){beginSheetDrag(this,event);},sheetDragMove(event:WechatMiniprogram.TouchEvent){moveSheetDrag(this,event);},sheetDragEnd(){endSheetDrag(this);},sheetDragCancel(){resetSheetDrag(this);},
  _speciesTabTimer:0,_speciesScrollSequence:0,_stopSpeciesScroll:null as (()=>void)|null,
  data:{...themeData(),ownPortrait:null as Awaited<ReturnType<typeof forumSelf>>,restoringPhoto:false,replyKeyboard:0,replyPendingCount:0,...badgeDetailData,atlasCover:'woodland',atlasTabMotion:'',atlasRailMotion:'',atlasRailTarget:'',atlasTabStyle:libraryIndicator(0,0,false,true),atlasRailStyle:libraryIndicator(0,0,true,true),badgeArt:BADGE_ART,speciesTabStyle:speciesUnderlineStyle(0,0,true),replyImages:[] as string[],replyPicking:false,replyBusyId:'',replyLikeBusy:{} as Record<string,boolean>,hubTitle:'羽迹',hubHeaderHeight:88,atlasRailHeight:400,mapDetail:false,replyDraftBlocked:false,replyDraftError:'',replyDraftSaved:'',replyRootsRemaining:0,replyRootTotal:0,expandedThreads:{} as Record<string,number>,guideShelf:'catalogue',atlasActive:'',atlas:atlasView([],'catalogue',[],'','',30),guideBookmarked:false,guideLocalError:'',audioPosition:'00:00',audioDuration:'--:--',audioPercent:0,audioReady:false,audioPlaying:false,audioTracks:[] as GuideAudioOption[],audioSelected:0,audioCredit:'',audioSourceUrl:'',externalSource:'',externalQuery:'',externalPhotos:false,externalView:'gallery',externalSources:[] as Array<{name:string;count:number}>,externalShown:[] as any[],externalDays:[] as Array<{day:string;items:any[]}>,sheetDragStyle:'',pollOpen:false,pollBusy:false,pollError:'',pollSelection:'',pollSelectionName:'',sheetHeights:{} as Record<string,number>,savingPhoto:false,publishAttachments:[] as PostImage[],recordGallery:[] as any[],reactionBusy:{like:false,bookmark:false},reactionMotion:{like:'',bookmark:''},placesError:'',postsError:'',placeSort:'recent',pendingPlaceSort:'',placePoint:null as {latitude:number;longitude:number}|null,mapOpening:false,displayResolution:'',manualCamera:{} as PhotoDetails,manualPhotoInfo:null as ReturnType<typeof photoInfo>,photoInfo:null as ReturnType<typeof photoInfo>,placeLoading:false,replyTarget:null as {id:string;name:string}|null,replyFocused:false,replySuggestOpen:false,replyThreads:[] as ReturnType<typeof replyWindow>['threads'],pendingReplies:[] as any[],photoWidth:300,photoFailed:false,photoHeight:200,sourceId:'',tab:'identity',placeCount:0,recordCount:0,places:[] as any[],speciesPosts:[] as any[],screen:'',id:'',items:[] as any[],record:null as any,keyword:'',body:'',title:'',error:'',notice:'',busy:false,
    speciesTags:[] as Array<{id:string;name:string}>,postsLoading:false,postsMore:false,
    recordPhotoLoading:false,recordPhotoError:'',draft:null as Draft|null,anonymous:true,shareProfile:false,shareDate:false,shareCamera:false,sharePhoto:true,map:false,exactPin:false,post:true,identificationHelp:false,
    externalPage:0,externalNext:false,preview:null as any,previewCards:[] as Array<Record<string,unknown>>,previewLines:[] as string[],photo:'',replySpecies:'',self:'',selectedSpecies:'',matches:[] as any[]},
  _replyUploads:null as unknown as Map<string,string>,_replyPrevious:null as ReplyDraft|null,_replyOwner:'',_replyRevision:0,_replyTimer:0,_sessionSeen:0,
  _galleryUploads:null as unknown as Map<string,{id:string;camera:Record<string,string>}>,
  _recordPhoto:undefined as ObservationPhoto|undefined,
  _publicPhotoUrl:'',_photoSequence:0,_originDraft:'',
  _pollGeneration:0,_pollNeedsRefresh:false,_postsSequence:0,_postsOffset:0,
  _pollGuideOpening:false,
  _photoSize:null as {width:number;height:number}|null,_placesSequence:0,_mapGeneration:0,_cameraDetails:{} as Record<string,string>,_media:'',_sighting:'',_generation:0,_submitKey:'',_replySignature:'',_path:'',_closed:false,_replyOffset:0,_replyLoading:false,_replyRootLimit:REPLY_ROOT_BATCH,
  studioPost(){wx.navigateTo({url:'/field/media-studio/index?kind=post'});},
  studioReply(){if(!this.data.id||this.data.busy)return;this.storeReplyDraft();wx.navigateTo({url:'/field/media-studio/index?kind=reply&target='+encodeURIComponent(this.data.id)+(this.data.replyTarget?.id?'&parent='+encodeURIComponent(this.data.replyTarget.id):'')});},
  onLoad(options:Record<string,string|undefined>){bindTheme(this,true);this._sessionSeen=sessionRevision();resetSheetDrag(this);
    installAdaptiveSheets(this,()=>this.data.pollOpen);this.setData({pollOpen:options.poll==='1'});this._galleryUploads=new Map();
    const screen=options.screen&&names[options.screen]?options.screen:'feed';
    this._submitKey=key();
    const placePoint=readMapView();this.setData({screen,id:options.id||'',placePoint,placeSort:'recent',mapDetail:screen==='species'||screen==='record'&&String(options.id||'').startsWith('obs_')});if(this.data.mapDetail)this.mapChrome();this.resizeChrome();wx.setNavigationBarTitle({title:this.data.hubTitle});
    if(screen==='publish'){
      const draft=options.id==='compose'?null:getDraft();
      this._media=draft?.storedMedia||'';this._path=draft?.path||'';
      const compose=options.id==='compose'?takeCompose():null;
      this._originDraft=compose?.originDraft||'';
      const help=options.id==='identify-help'&&!!draft&&!draft.species;
      this.setData({identificationHelp:help,post:true,map:false,exactPin:false,publishAttachments:compose?.attachments||[],manualCamera:cleanPhotoDetails(compose?.attachments?.[0]?.manualCamera||compose?.manualCamera),draft,sourceId:compose?.sourceId||'',title:compose?.title||'',photo:draft?.path||compose?.attachments?.[0]?.path||compose?.photo||'',body:draft?.note||compose?.body||'',sharePhoto:!!(draft?.path||draft?.storedMedia||compose?.photo),speciesTags:compose?.speciesTags||[]});
    }
    if(screen==='library')this.projectGuide();
    void this.load();
  },
  onShow(){this.settleAtlasMotion();bindTheme(this,true);
    this._pollGuideOpening=false;
    if(this._sessionSeen!==sessionRevision()){
      this.stopReactionMotion();this.setData({reactionBusy:{like:false,bookmark:false}});this._sessionSeen=sessionRevision();this._generation++;this._path='';this._media='';this._sighting='';this.releaseRecordPhoto();this._replyRootLimit=REPLY_ROOT_BATCH;this.setData({expandedThreads:{},replyRootsRemaining:0,replyRootTotal:0});this._replyOwner='';this._replyPrevious=null;this._replyUploads?.clear();this._submitKey=key();this._replySignature='';
      this.setData({ownPortrait:null,record:null,photo:'',draft:null,preview:null,map:false,exactPin:false,previewLines:[],previewCards:[],notice:'',recordGallery:[],items:[],self:'',body:'',replyImages:[],replyPicking:false,replySpecies:'',selectedSpecies:'',replyTarget:null,replyThreads:[],pendingReplies:[],replyDraftBlocked:false,replyDraftError:'',replyDraftSaved:'',replyBusyId:'',replyLikeBusy:{} as Record<string,boolean>,busy:false,pollOpen:false,pollSelection:'',pollSelectionName:'',pollError:''});
      void this.load();
    }else if(this.data.screen==='species'&&this.data.tab==='posts'&&this.data.record){void this.loadSpeciesPosts(false);}
    if(this.data.screen==='library')this.projectGuide();
    if(this._pollNeedsRefresh){this._pollNeedsRefresh=false;void this.load();}
  },
  onHide(){stopPagePull(this);this._restoreRun++;this.setData({restoringPhoto:false});this._replyInputFocused=false;this.viewportReset();this.setData({replyKeyboard:0,replyFocused:false});this.closeBadgeNow();this.stopReactionMotion();this.stopSpeciesMotion();this.stopSpeciesAudio();
    this.storeReplyDraft();resetSheetDrag(this);
    this._pollNeedsRefresh=this.data.pollBusy;this._pollGeneration++;
    if(this.data.pollBusy)this.setData({pollBusy:false,pollOpen:false});
    this._mapGeneration++;this.setData({mapOpening:false});
  },
  onUnload(){stopPagePull(this);this.closeBadgeNow();this.stopReactionMotion();unbindTheme(this);this.stopSpeciesMotion();this.stopSpeciesAudio();this.storeReplyDraft();clearTimeout(this._replyTimer);stopAdaptiveSheets(this);this._pollGeneration++;this._mapGeneration++;this._closed=true;this._generation++;this.releaseRecordPhoto();},
  copyCredit(event:Tap){void wx.setClipboardData({data:event.currentTarget.dataset.url});},
  onShareAppMessage(){
    const record=this.data.record;
    if(this.data.screen==='library')return {title:'羽迹 · 鸟种资料库',path:'/field/hub/index?screen=library'};
    if(this.data.screen==='species'&&record?.id)return {title:record.name||record.english||record.scientific,path:'/field/hub/index?screen=species&id='+encodeURIComponent(record.id)};
    if(this.data.screen==='record' && record?.id && record.visibility==='public'){
      return {title:String(record.title||record.speciesName||'羽迹 · 鸟友讨论').slice(0,80),path:'/field/hub/index?screen=record&id='+encodeURIComponent(record.id)};
    }
    if(this.data.screen==='external')return {title:'羽迹 · 外部社区鸟讯',path:'/field/hub/index?screen=external'};
    return {title:'羽迹 · 一起去观鸟',path:'/pages/home/index',imageUrl:'/assets/brand/yuji.png'};
  },
  externalPage(event:Tap){const page=this.data.externalPage+Number(event.currentTarget.dataset.direction);
    if(this.data.busy||page<0)return;this.setData({externalPage:page});void this.load();},
  onPullDownRefresh():Promise<void>{return pagePull(this,()=>this.load());},
  async load(){
    const {screen,id}=this.data;const generation=++this._generation,revision=sessionRevision();
    if(this.data.replyBusyId||Object.keys(this.data.replyLikeBusy).length)this.setData({replyBusyId:'',replyLikeBusy:{}});
    const routes:Record<string,string>={external:community+'/external',feed:community+'/posts',mine:community+'/mine',inbox:community+'/inbox',
      bookmarks:community+'/bookmarks',observations:'/api/v2/observations',library:'/api/v1/species/library/recorded',
      species:'/api/v1/species/'+id,record:id.startsWith('obs_')?'/api/v1/map/observations/'+id:community+'/publications/'+id,
      chat:community+'/messages/'+id,growth:community+'/me'};
    if(!routes[screen])return;
    this._mapGeneration++;this.setData({mapOpening:false,busy:true,error:'',recordPhotoLoading:false,photoFailed:false,displayResolution:''});
    try{
      const readStamp=forumReadStamp();const result=screen==='external'?await api(routes.external,'GET',{limit:40,offset:this.data.externalPage*40}):await api(routes[screen]);if(generation!==this._generation||revision!==sessionRevision())return;
      if(screen==='library'){this._atlasBirds=result.items;this.randomizeAtlasCover();this.projectGuide();return;}
      if(screen==='growth'&&Array.isArray(result.badges))acknowledgeCurrentBadges(result.badges);
      const items=(result.items||result.records||[]).map((row:any)=>({...row,image:imageUrl(row.image),placeName:chinesePlace(row.placeName)}));
      const ownPhoto=screen==='record'&&result.visibility==='private'&&!!result.media;
      const matchingOriginal=ownPhoto&&id===this._sighting&&result.media===this._media&&result.reference===this.data.draft?.reference?this._path:'';
      this.releaseRecordPhoto();
      this._publicPhotoUrl='';
      this.setData({items,externalNext:result.hasMore??items.length===40,record:{...result,image:imageUrl(result.image)},photo:matchingOriginal||imageUrl(result.image)});
      if(screen==='external')this.projectExternal();
      if(screen==='record'){
        const mapDetail=result.channel==='map'||result.visibility==='private'||id.startsWith('obs_');this.setData({mapDetail});if(mapDetail)this.mapChrome();
        Object.assign(result,rememberForumPost(result,readStamp));this._replyOffset=(result.replies||[]).length;
        const pending=result.features?.threadedReplies?[]:this.data.pendingReplies;
        const replies=(result.replies||[]).concat(pending).map(replyPhotos),record={...result,...forumPost(result),pinnedReply:result.pinnedReply?replyPhotos(result.pinnedReply):null,placeName:chinesePlace(result.placeName),place:chinesePlace(result.place),image:imageUrl(result.image),replies,replyCount:result.replyCount??(result.replies||[]).length};
        if(!mapDetail&&((result.memberId&&!result.anonymous&&!result.avatar)||replies.some((r:any)=>r.memberId&&!r.avatar)))void forumSelf().then(ownPortrait=>{
          if(!this._closed&&generation===this._generation&&revision===sessionRevision())this.setData({ownPortrait});
        }).catch(()=>{});
        const recordGallery=postGallery(result).map(image=>({...image,image:imageUrl(image.image)}));
        if(result.visibility==='public')this._publicPhotoUrl=recordGallery[0]?.image||imageUrl(result.image);
        this.setData({recordGallery,record,photoInfo:photoInfo(Object.keys(result.camera||{}).length?result.camera:record.embeddedCamera,Object.keys(result.camera||{}).length?'照片附带 / 已分享的参数':'从照片文件读取'),manualPhotoInfo:photoInfo(record.manualCamera,'作者填写'),...this.replyView(replies)});if(result.gallery?.length)this.setData({photo:recordGallery[0].image,photoInfo:photoInfo(recordGallery[0].camera)||this.data.photoInfo,manualPhotoInfo:photoInfo(recordGallery[0].manualCamera,'作者填写')||this.data.manualPhotoInfo});this.resizeChrome();wx.setNavigationBarTitle({title:result.channel==='post'?'帖子详情':'观察详情'});
      }
      if(screen==='species'){
        this.stopSpeciesAudio();
        const tracks=audioOptions(result.id),first=tracks[0];
        this.setData({'record.orderLabel':orderName(result.order),'record.familyLabel':familyName(result.family),'record.genus':String(result.scientific || '').split(' ')[0],audioPosition:'00:00',audioDuration:'--:--',audioPercent:0,audioReady:tracks.length>0,audioPlaying:false,audioTracks:tracks,audioSelected:0,audioCredit:first?audioCredit(first):'',audioSourceUrl:first?first.p:''});
        try{rememberGuide(guideSummary(result));this.setData({guideBookmarked:readGuideShelf().saved.some(b=>b.id===id)});}catch(error){this.setData({guideLocalError:message(error)});}
        await Promise.all([this.loadPlaces(false),this.loadSpeciesPosts(false)]);
      }
      if(ownPhoto&&!matchingOriginal)await this.loadRecordPhoto();
      if((screen==='chat'||screen==='record'&&result.channel==='post') && sessionState()!=='out'){const self=await api(community+'/me');if(generation===this._generation&&revision===sessionRevision()){this.setData({self:self.id});this.restoreReplyDraft();}}
    }catch(error){if(generation===this._generation&&revision===sessionRevision()){
      if(screen==='library'){this._atlasBirds=[];this.projectGuide();}
      this.setData({error:message(error)});
    }}
    finally{if(generation===this._generation)this.setData({busy:false});}
  },
  async saveRecordImage(){if(this.data.savingPhoto||this.data.record?.visibility!=='public'||!this.data.photo)return;
    const generation=this._generation,photo=this._publicPhotoUrl,seq=this._photoSequence,revision=sessionRevision();
    const current=()=>!this._closed&&generation===this._generation&&seq===this._photoSequence&&revision===sessionRevision();
    this.setData({savingPhoto:true,error:''});
    try{await savePublishedPhoto(photo,current);if(current())wx.showToast({title:'已保存公开图片',icon:'success'});}
    catch(error){if(current())this.setData({error:message(error)});}finally{if(!this._closed)this.setData({savingPhoto:false});}
  },
  previewGallery(event:Tap){const index=Number(event.currentTarget.dataset.index)||0,urls=this.data.publishAttachments.map(item=>item.path);if(urls[index])previewMedia(urls,urls[index]);},
  readRecordJournal(event:Tap){const index=Number(event.currentTarget.dataset.index)||0;if(!this.data.record?.id||this.data.recordGallery[index]?.kind!=='journal')return;wx.navigateTo({url:'/journal/shared/index?publication='+encodeURIComponent(this.data.record.id)+'&index='+index});},
  selectRecordImage(event:Tap){const image=this.data.recordGallery[Number(event.currentTarget.dataset.index)];if(!image)return;if(image.kind==='journal'){this.readRecordJournal(event);return;}
    this._photoSequence++;this.releaseRecordPhoto();this._publicPhotoUrl=image.image;
    this.setData({photo:image.image,recordPhotoLoading:false,photoFailed:false,displayResolution:'',photoInfo:photoInfo(image.camera)||(image===this.data.recordGallery[0]?(photoInfo(this.data.record?.camera)||photoInfo(this.data.record?.embeddedCamera)):null),manualPhotoInfo:photoInfo(image.manualCamera,'作者填写')||(image===this.data.recordGallery[0]?photoInfo(this.data.record?.manualCamera,'作者填写'):null)});
  },
  photoDetails(event:WechatMiniprogram.CustomEvent<PhotoDetails>){this.setData({manualCamera:cleanPhotoDetails(event.detail),preview:null});},
  mapChrome(){wx.setNavigationBarColor?.({frontColor:'#000000',backgroundColor:'#ffffff',fail:()=>{}});},
  resizeChrome(){const title=this.data.screen==='publish'&&this.data.id==='compose'?'发布讨论':this.data.screen==='record'&&this.data.record?(this.data.record.channel==='post'?'帖子详情':'观察详情'):names[this.data.screen]||'羽迹';this.setData({hubTitle:title,...(typeof wx.getWindowInfo==='function'?{hubHeaderHeight:layout(true).headerHeight,atlasRailHeight:Math.max(80,layout(true).height-16)}:{})});},
  editPost(){
    if(!this.data.record?.canEditPost||this.data.busy)return;
    this.storeReplyDraft();
    navigate({url:'/field/post-edit/index?id='+encodeURIComponent(this.data.id)});
  },
  chromeBack(){if(this.data.pollOpen){this.closePoll();return;}this.storeReplyDraft();wx.navigateBack({delta:1,fail:()=>wx.switchTab({url:'/pages/community/index'})});},
  onResize(){this.resizeChrome();this.fitRecordPhoto();fitAdaptiveSheets(this);this.measureAtlasOrders();},
  fitRecordPhoto(){const size=this._photoSize;if(!size)return;const available=Math.max(0,Math.min(this.data.mapDetail?680:620,wx.getWindowInfo().windowWidth)-(this.data.mapDetail?40:32));this.setData({photoHeight:Math.max(60,Math.min(420,available*size.height/size.width)),photoWidth:Math.min(available,420*size.width/size.height)});},
  releaseRecordPhoto(){this._recordPhoto?.release?.();this._recordPhoto=undefined;},
  async loadRecordPhoto(){
    const {id,record,recordPhotoLoading}=this.data;
    if(recordPhotoLoading||!record||record.id!==id||this.data.screen!=='record')return;
    const privateRecord=record.visibility==='private';
    if(privateRecord?!record.media:!this._publicPhotoUrl)return;
    const sequence=++this._photoSequence;
    const generation=this._generation,revision=sessionRevision();
    const current=()=>!this._closed&&sequence===this._photoSequence&&generation===this._generation&&revision===sessionRevision()&&id===this.data.id;
    this.setData({recordPhotoLoading:true,photoFailed:false,recordPhotoError:'',photo:''});
    try{
      const photo=privateRecord?await privatePhoto(id):await readPublishedPhoto(this._publicPhotoUrl);
      if(!current()){photo.release?.();return;}
      this.releaseRecordPhoto();this._recordPhoto=photo;
      this.setData({photo:photo.path});
    }catch(error){if(current())this.setData({photoFailed:true,recordPhotoError:message(error)});}
    finally{if(current())this.setData({recordPhotoLoading:false});}
  },
  retryRecordPhoto(){return this.loadRecordPhoto();},
  photoError(event?:WechatMiniprogram.CustomEvent<{src?:string}>){
    const {record,photo}=this.data;
    if(!photo||event?.detail.src&&event.detail.src!==photo)return;
    if(record?.visibility==='public'&&photo===this._publicPhotoUrl)return this.loadRecordPhoto();
    if(record?.visibility==='private'&&!this._recordPhoto){
      if(photo===this._path)this._path='';
      return this.retryRecordPhoto();
    }
    if(record?.visibility==='private'&&photo===this._recordPhoto?.path){
      try{
        const inline=this._recordPhoto.inlinePreview?.();
        if(inline){this.setData({photo:inline});return;}
      }catch{}
    }
    this.setData({photoFailed:true,recordPhotoError:'微信未能显示这张照片，请重新加载。'});
  },
  photoLoaded(event:WechatMiniprogram.CustomEvent<{width:number;height:number;src?:string}>){
    if(event.detail.src&&event.detail.src!==this.data.photo)return;
    const {width,height}=event.detail;if(width>0&&height>0){this._photoSize={width,height};this.setData({displayResolution:width+' × '+height+' px'});this.fitRecordPhoto();}
  },
  settleAtlasMotion(){if(this.data.screen!=='library')return;const rail=Math.max(0,this.data.atlas.index.findIndex(item=>item.id===this.data.atlasActive)),shelf=Math.max(0,['catalogue','saved','recent'].indexOf(this.data.guideShelf));this._atlasJellyRail=null;this.setData({atlasTabMotion:'',atlasRailMotion:'',atlasRailStyle:libraryIndicator(rail,rail,true,true),atlasTabStyle:libraryIndicator(shelf,shelf,false,true)});},
  randomizeAtlasCover(){this.setData({atlasCover:nextLibraryCover(this.data.atlasCover)});},
  stopAtlasMotion(){clearElasticTabs(this,'atlasTabStyle');clearTimeout(this._atlasRailTimer);clearTimeout(this._atlasShelfTimer);this._atlasMeasureSequence++;},
  animateAtlasOrder(order:string){
    const to=this.data.atlas.index.findIndex(item=>item.id===order);if(to<0||order===this.data.atlasActive)return;
    const from=Math.max(0,this.data.atlas.index.findIndex(item=>item.id===this.data.atlasActive));
    this._atlasJellyRail=libraryJelly(from,to,this.data.atlas.index.length,Date.now(),this._atlasJellyRail);
    const top=atlasRailScroll(to,this._atlasRailTop,this.data.atlasRailHeight,this.data.atlas.index.length),patch:Record<string,unknown>={};
    if(top!==this._atlasRailTop){patch.atlasRailTarget='rail-'+order;}
    this.setData({...patch,atlasActive:order,atlasRailMotion:'atlas-jelly-v-'+(++this._atlasRailPhase%2?'a':'b'),atlasRailStyle:libraryJellyStyle(this._atlasJellyRail,true)});
  },
  atlasRailTouched(){if(this.data.atlasRailTarget)this.setData({atlasRailTarget:''});},
  atlasRailScrolled(event:WechatMiniprogram.CustomEvent<{scrollTop:number}>){this._atlasRailTop=Math.max(0,Number(event.detail.scrollTop)||0);},
  selectAtlasOrder(event:Tap){
    const order=String(event.currentTarget.dataset.id);
    if(!this.data.atlas.index.some(item=>item.id===order))return;
    this.animateAtlasOrder(order);
    const scroll=()=>{const anchor=this._atlasAnchors.find((item:AtlasAnchor)=>item.id===order);if(anchor&&this.data.atlasActive===order&&!this._closed)scrollPage({scrollTop:Math.max(0,anchor.top-this.data.hubHeaderHeight-10),duration:0});};
    if(this._atlasAnchors.length)scroll();else this.measureAtlasOrders(scroll);
  },
  measureAtlasOrders(ready?:()=>void){
    this._atlasAnchors=[];const sequence=++this._atlasMeasureSequence;
    if(this.data.screen!=='library'||this.data.atlas.flat||!this.data.atlas.index.length||this._closed)return;
    const measure=()=>{if(sequence!==this._atlasMeasureSequence||this._closed)return;
      wx.createSelectorQuery().in(this).selectAll('.atlas-order').boundingClientRect().selectViewport().scrollOffset().exec(boxes=>{
        if(sequence!==this._atlasMeasureSequence||this._closed||!Array.isArray(boxes[0])||!boxes[1])return;
        const top=Number(boxes[1].scrollTop)||0;
        this._atlasAnchors=boxes[0].map((rect:{id:string;top:number})=>({id:rect.id.replace('atlas-order-',''),top:rect.top+top}));this._atlasScrollTop=top;ready?.();
      });
    };if(wx.nextTick)wx.nextTick(measure);else measure();
  },
  onPageScroll(event:{scrollTop:number}){
    if(this.data.screen!=='library'||this.data.atlas.flat)return;
    this._atlasScrollTop=Number(event?.scrollTop)||0;
    const order=activeAtlasOrder(this._atlasAnchors,this._atlasScrollTop,this.data.hubHeaderHeight);
    if(order&&order!==this.data.atlasActive)this.animateAtlasOrder(order);
  },
  selectAtlasFamily(event:Tap){
    const id=String(event.currentTarget.dataset.id);
    this._atlasFamily=this._atlasFamily===id?'':id;this._atlasLimit=30;this.projectGuide();
  },
  moreBirds(){this._atlasLimit+=30;this.projectGuide();},
  atlasPhotoError(event:Tap){
    const {group,family,bird,id}=event.currentTarget.dataset;
    if(this.data.atlas.groups[group]?.families[family]?.rows[bird]?.id===id){
      this.setData({['atlas.groups['+group+'].families['+family+'].rows['+bird+'].image']:''});
    }
  },
  clearGuide(){this.setData({keyword:''});this._atlasLimit=30;this.projectGuide();},
  guideShelf(event:Tap){
    const shelf=String(event.currentTarget.dataset.shelf);
    if(!['catalogue','saved','recent'].includes(shelf)||shelf===this.data.guideShelf)return;
    const shelves=['catalogue','saved','recent'],from=shelves.indexOf(this.data.guideShelf),to=shelves.indexOf(shelf);
    this._atlasLimit=30;
    this.projectGuide(shelf,{atlasTabStyle:elasticDestination(this,'atlasTabStyle',Math.max(0,from),to,3),atlasTabMotion:''});
  },
  projectGuide(shelf?:string,patch:Record<string,unknown>={}){
    const guideShelf=shelf||this.data.guideShelf;
    clearTimeout(this._atlasRailTimer);this._atlasMeasureSequence++;this._atlasJellyRail=null;this._atlasRailTop=0;
    let ids:string[]=[],guideLocalError='';
    try{const shelf=readGuideShelf();ids=(guideShelf==='recent'?shelf.recent:shelf.saved).map(bird=>bird.id);}
    catch(error){guideLocalError=message(error);}
    const atlas=atlasView(this._atlasBirds,guideShelf,ids,this.data.keyword,this._atlasFamily,this._atlasLimit);
    const atlasActive=atlas.index.some(item=>item.id===this.data.atlasActive)?this.data.atlasActive:atlas.index[0]?.id || '';
    this.setData({...patch,guideShelf,guideLocalError,atlas,atlasActive,atlasRailMotion:'',atlasRailTarget:atlasActive?'rail-'+atlasActive:'',atlasRailStyle:libraryIndicator(Math.max(0,atlas.index.findIndex(item=>item.id===atlasActive)),Math.max(0,atlas.index.findIndex(item=>item.id===atlasActive)),true,true)},()=>this.measureAtlasOrders());
  },
  bookmarkBird(){if(!this.data.record||this.data.screen!=='species')return;try{const active=bookmarkGuide(guideSummary(this.data.record));
      clearTimeout(this._reactionTimers.bookmark);
      this.setData({guideBookmarked:active,guideLocalError:'',reactionMotion:{...this.data.reactionMotion,bookmark:active?'add':'release'}});
      this._reactionTimers.bookmark=setTimeout(()=>this.setData({reactionMotion:{...this.data.reactionMotion,bookmark:''}}),560);
    }catch(error){this.setData({guideLocalError:message(error)});}},
  stopSpeciesAudio(){this._audioPlayer?.stop();this._audioPlayer=null;if(this.data.audioPlaying)this.setData({audioPlaying:false});},
  speciesAudioTracks(){
    if(this.data.screen!=='species')return [];
    return this.data.audioTracks.length?this.data.audioTracks:audioOptions(this.data.id);
  },
  playSpeciesAudio(track:GuideAudioOption){
    if(!this._audioPlayer)this._audioPlayer=new LocalAudioPlayback(
      ()=>{this._audioPlayer=null;this.setData({audioPlaying:false});wx.showToast({title:'鸣声暂时无法播放',icon:'none'});},
      state=>{if(!this._closed&&this.data.screen==='species')this.setData({audioPlaying:state.playing,audioPosition:audioTime(state.current),...(state.duration>0?{audioDuration:audioTime(state.duration),audioPercent:Math.max(0,Math.min(100,state.current/state.duration*100))}:{audioPercent:0})});});
    this._audioPlayer.toggle(track.u);
  },
  toggleSpeciesAudio(){
    const tracks=this.speciesAudioTracks();
    const track=tracks[this.data.audioSelected]||tracks[0];
    if(!track){wx.showToast({title:'该鸟种暂未收录鸣声',icon:'none'});return;}
    if(this.data.audioTracks.length&&this.data.audioSelected>=tracks.length)this.setData({audioSelected:0});
    this.playSpeciesAudio(track);
  },
  selectSpeciesAudio(event:Tap){
    const tracks=this.speciesAudioTracks(),index=Number(event.currentTarget.dataset.index);
    if(!Number.isInteger(index)||index<0||index>=tracks.length)return;
    if(index===this.data.audioSelected){this.toggleSpeciesAudio();return;}
    const track=tracks[index];
    this.setData({audioSelected:index,audioTracks:this.data.audioTracks.length?this.data.audioTracks:tracks,audioCredit:audioCredit(track),audioSourceUrl:track.p,audioPosition:'00:00',audioDuration:'--:--',audioPercent:0});
    this.playSpeciesAudio(track);
  },
  projectExternal(){const result=externalExplore(this.data.items,this.data.externalSource,this.data.externalQuery,this.data.externalPhotos);this.setData({externalShown:result.shown,externalSources:result.sources,externalDays:result.days});},
  exploreSource(event:Tap){this.setData({externalSource:String(event.currentTarget.dataset.source||'')});this.projectExternal();},
  exploreInput(event:Input){this.setData({externalQuery:event.detail.value});this.projectExternal();},
  explorePhotos(){this.setData({externalPhotos:!this.data.externalPhotos});this.projectExternal();},
  exploreView(event:Tap){const view=String(event.currentTarget.dataset.view);if(view==='gallery'||view==='timeline')this.setData({externalView:view});},
  forwardPost(){const record=this.data.record;if(record?.visibility==='public')hub('forward',record.id);},
  field(event:Input){const field=String(event.currentTarget.dataset.field);if(['keyword','title','body','replySpecies'].includes(field))this.setData({[field]:event.detail.value,preview:null});if(field==='body'&&this.data.screen==='record')this.replyEdited();if(field==='keyword'&&this.data.screen==='library'){this._atlasLimit=30;this.projectGuide();}},
  flag(event:Tap){if(this.data.busy)return;const field=event.currentTarget.dataset.field as 'post'|'map'|'exactPin'|'anonymous'|'shareProfile'|'shareDate'|'shareCamera'|'sharePhoto'|'identificationHelp';
    if(field==='exactPin'&&(!this.data.map||!this.data.draft?.point))return;
    if(field==='shareProfile'&&(this.data.anonymous||!this.data.post))return;
    this.setData({[field]:!this.data[field],preview:null,...(field==='map'?{exactPin:false}:{}),...(field==='anonymous'||field==='post'?{shareProfile:false}:{})});},
  go(event:Tap){const screen=event.currentTarget.dataset.screen;if(this.data.screen==='species'&&screen!=='species')this.stopSpeciesAudio();hub(screen,event.currentTarget.dataset.id||'');},
  sparrowPair(){compareBirds(['avibase-C22FBF8D','avibase-240E3390']);},
  compareSpecies(){compareBirds(this.data.screen==='species'?[this.data.id]:[]);},
  stopSpeciesMotion(){this.stopAtlasMotion();clearTimeout(this._speciesTabTimer);this._speciesScrollSequence++;this._stopSpeciesScroll?.();this._stopSpeciesScroll=null;},
  speciesTouched(){this._speciesScrollSequence++;this._stopSpeciesScroll?.();this._stopSpeciesScroll=null;},
  changeTab(event:Tap){
    const tab=String(event.currentTarget.dataset.tab),tabs=['identity','places','posts'],to=tabs.indexOf(tab);if(to<0)return;
    this.stopSpeciesMotion();const sequence=this._speciesScrollSequence,from=tabs.indexOf(this.data.tab);
    this.setData({tab,speciesTabStyle:speciesUnderlineStyle(Math.max(0,from),to,false)});
    this._speciesTabTimer=setTimeout(()=>{if(!this._closed)this.setData({speciesTabStyle:speciesUnderlineStyle(to,to,true)});},130);
    if(typeof wx.createSelectorQuery!=='function')return;
    const measure=()=>wx.createSelectorQuery().in(this).select('.species-tabs').boundingClientRect().selectViewport().scrollOffset().exec(boxes=>{
      if(sequence!==this._speciesScrollSequence||this._closed||!boxes[0]||!boxes[1])return;
      const target=speciesScrollTarget(tab,boxes[0].top,boxes[1].scrollTop,this.data.hubHeaderHeight,wx.getWindowInfo().windowHeight);
      if(target!==null)this._stopSpeciesScroll=easeSpeciesScroll(boxes[1].scrollTop,target,()=>sequence===this._speciesScrollSequence&&!this._closed);
    });
    if(wx.nextTick)wx.nextTick(measure);else measure();
  },
  nearbyBird(){openFindBirds({bird:{id:this.data.id,name:this.data.record.name||this.data.record.english},...(readMapView()?{point:readMapView()!}:{})});},
  sortPlaces(event:Tap){const sort=String(event.currentTarget.dataset.sort);if(!['distance','recent'].includes(sort)||sort==='distance'&&!this.data.placePoint)return;
    if(sort===this.data.pendingPlaceSort)return;
    if(sort===this.data.placeSort){
      if(this.data.pendingPlaceSort&&this.data.pendingPlaceSort!==sort){this._placesSequence++;this.setData({placeLoading:false,pendingPlaceSort:'',placesError:''});return;}
      if(!this.data.placesError)return;
    }
    return this.loadPlaces(false,sort);
  },
  async loadPlaces(append:boolean,requested?:string){
    if(append&&(this.data.placeLoading||this.data.places.length>=this.data.placeCount))return;
    const id=this.data.id,generation=this._generation,sort=requested||this.data.placeSort,sequence=++this._placesSequence;this.setData({placeLoading:true,pendingPlaceSort:sort,placesError:''});
    try{const point=this.data.placePoint,result=await api('/api/v1/species/'+id+'/places','GET',{limit:50,offset:append?this.data.places.length:0,sort,...(point?{latitude:point.latitude,longitude:point.longitude}:{})});
      if(generation!==this._generation||sequence!==this._placesSequence||this._closed)return;
      const incoming=result.items.map((row:any)=>{const km=typeof row.km==='number'&&Number.isFinite(row.km)?row.km:displayedDistance(point,row.displayLocation);return {...row,km,placeName:detailedPlace(row).name,placeDetails:detailedPlace(row).details,distanceLabel:typeof km==='number'?'距地图中心约 '+km.toFixed(1)+' 公里':''};});
      const places=(append?Array.from(new Map(this.data.places.concat(incoming).map((row:any)=>[row.id,row])).values()):incoming).sort((a:any,b:any)=>sort==='distance'?(a.km??Infinity)-(b.km??Infinity)||(b.latest||'').localeCompare(a.latest||''):(b.latest||'').localeCompare(a.latest||'')||(a.km??Infinity)-(b.km??Infinity));
      const totals=new Map<string,number>(),seen=new Map<string,number>();
      for(const row of places)totals.set(row.placeName,(totals.get(row.placeName)||0)+1);
      for(const row of places){
        const count=totals.get(row.placeName)||0,index=(seen.get(row.placeName)||0)+1;
        seen.set(row.placeName,index);
        row.areaGroup=count>1?'同名公开区域 '+index+' / '+count:'';
      }
      this.setData({places,placeCount:result.placeCount,recordCount:result.recordCount,placeSort:sort,placesError:result.sort!==sort?'暂不支持该排序，已按当前记录整理。':''});
    }catch(error){if(generation===this._generation&&sequence===this._placesSequence)this.setData({placesError:message(error)});}
    finally{if(generation===this._generation&&sequence===this._placesSequence)this.setData({placeLoading:false,pendingPlaceSort:''});}
  },
  morePlaces(){return this.loadPlaces(true);},
  async loadSpeciesPosts(append:boolean){
    if(append&&(this.data.postsLoading||!this.data.postsMore))return;
    const sequence=++this._postsSequence,generation=this._generation,offset=append?this._postsOffset:0;
    const current=()=>!this._closed&&sequence===this._postsSequence&&generation===this._generation;
    this.setData({postsLoading:true,postsError:''});
    try{
      const posts=await api(community+'/posts','GET',{species:this.data.id,offset});
      if(!current())return;
      const previous=append?this.data.speciesPosts:[],seen=new Set(previous.map(post=>post.id));
      this._postsOffset=offset+posts.items.length;
      this.setData({speciesPosts:[...previous,...posts.items.filter((post:{id:string})=>!seen.has(post.id)).map(forumPost)],postsMore:!!posts.hasMore&&posts.items.length>0});
    }catch(error){if(current())this.setData({postsError:message(error)});}
    finally{if(current())this.setData({postsLoading:false});}
  },
  moreSpeciesPosts(){void this.loadSpeciesPosts(true);},
  retrySpeciesPosts(){void this.loadSpeciesPosts(false);},
  startSpeciesDiscussion(){
    const row=this.data.record;if(!row)return;
    const name=row.name||row.english||row.scientific;
    setCompose({title:'关于'+name+'的讨论',body:'',photo:'',speciesTags:[{id:this.data.id,name}]});
    hub('publish','compose');
  },
  addSpeciesTag(event:WechatMiniprogram.CustomEvent<{id:string;name:string}>){
    const {id,name}=event.detail,tags=this.data.speciesTags;
    if(this.data.busy||!id||tags.length>=5||tags.some(tag=>tag.id===id))return;
    this.setData({speciesTags:[...tags,{id,name}],preview:null});
  },
  removeSpeciesTag(event:Tap){
    if(!this.data.busy)this.setData({speciesTags:this.data.speciesTags.filter(tag=>tag.id!==event.currentTarget.dataset.id),preview:null});
  },
  chooseReplySpecies(event:WechatMiniprogram.CustomEvent<{id:string;name:string}>){this.setData({replySpecies:event.detail.id,selectedSpecies:event.detail.name,replySuggestOpen:false});this.replyEdited();},
  clearReplySpecies(){this.setData({replySpecies:'',selectedSpecies:''});this.replyEdited();},
  toggleReplySpecies(){this.setData({replySuggestOpen:!this.data.replySuggestOpen});},
  holdPoll(){},
  openPoll(){const poll=this.data.record?.poll;if(!poll)return;const candidate=poll.candidates.find((item:{id:string})=>item.id===poll.mine);this.setData({pollOpen:true,pollSelection:poll.mine||'',pollSelectionName:candidate?.name||'',pollError:''});},
  closePoll(){this.setData({pollOpen:false});},
  openPollGuide(event:Tap){
    const id=event.currentTarget.dataset.id;
    if(!id||!this.data.pollOpen||this._pollGuideOpening||this.data.pollBusy)return;
    this._pollGuideOpening=true;
    wx.navigateTo({
      url:'/field/hub/index?screen=species&id='+encodeURIComponent(id),
      fail:()=>{
        this._pollGuideOpening=false;
        wx.showToast({title:'鸟种资料暂时无法打开',icon:'none'});
      }
    });
  },
  openIdentification(){this.openPoll();},
  selectPollCandidate(event:Tap){const candidate=this.data.record?.poll?.candidates.find((item:{id:string})=>item.id===event.currentTarget.dataset.id);if(candidate)this.setData({pollSelection:candidate.id,pollSelectionName:candidate.name});},
  choosePollSpecies(event:WechatMiniprogram.CustomEvent<{id:string;name:string}>){this.setData({pollSelection:event.detail.id,pollSelectionName:event.detail.name});},
  async submitPollVote(){if(!this.data.pollSelection)return;await this.changePollVote(false);},
  async retractPollVote(){await this.changePollVote(true);},
  async changePollVote(retract:boolean){const poll=this.data.record?.poll;if(!poll||poll.result||this.data.pollBusy||this._closed||retract&&!poll.mine)return;
    const token=++this._pollGeneration,id=this.data.id;this.setData({pollBusy:true,pollError:''});
    try{const result=await api(community+'/publications/'+id+'/identification/vote',retract?'DELETE':'PUT',retract?undefined:{species:this.data.pollSelection});if(this._closed||token!==this._pollGeneration||id!==this.data.id)return;
      patchForumPost(id,{poll:result});const candidate=result.candidates.find((item:{id:string})=>item.id===result.mine);this.setData({record:{...this.data.record,poll:result},pollSelection:result.mine||'',pollSelectionName:candidate?.name||'',notice:retract?'已撤回你的鉴定票。':'已记录你的鉴定票。'});
    }catch(error){if(!this._closed&&token===this._pollGeneration)this.setData({pollError:retract&&([404,405].includes(Number((error as {statusCode?:number}).statusCode))||/撤回或不可见/.test(message(error)))?'撤票功能暂不可用。':message(error)});}
    finally{if(!this._closed&&token===this._pollGeneration)this.setData({pollBusy:false});}
  },
  replyTo(event:Tap){const id=String(event.currentTarget.dataset.id),row=this.data.record?.replies?.find((item:any)=>item.id===id)||(this.data.record?.pinnedReply?.id===id?this.data.record.pinnedReply:null);if(!row||row.status==='pending')return;
    if(!this.data.record.features?.threadedReplies){this.setData({notice:'暂不支持引用该楼层，可发送普通回复。'});this.focusReplies();return;}
    this.setData({replyTarget:{id,name:row.publicName||'鸟友'},replyFocused:true});this.replyEdited();scrollPage({selector:'#reply-composer',duration:160});},
  restoreReplyDraft(){
    if(this.data.screen!=='record'||!this.data.self||this._replyOwner===this.data.self&&this._replyRevision===sessionRevision())return;
    this._replyOwner=this.data.self;this._replyRevision=sessionRevision();
    try{const draft=readReplyDraft(this.data.self,this.data.id);if(!draft)return;
      if((this.data.body||this.data.replySpecies||this.data.replyTarget||this.data.replyImages.length)&&(this.data.body!==draft.body||JSON.stringify(this.data.replyImages)!==JSON.stringify(draft.images||[]))){this._replyPrevious=draft;this.setData({replyDraftBlocked:true,replyDraftError:'本地还有另一份回复草稿，请选择要使用的一份。'});return;}
      // Keep the target explicit if this service lacks threaded replies; never silently retarget a reply.
      const target=draft.parentId?{id:draft.parentId,name:draft.parentName}:null;
      this._submitKey=draft.reference||key();this._replySignature=JSON.stringify([this.data.id,draft.body.trim(),draft.species,draft.parentId,draft.images||[]]);
      this.setData({body:draft.body,replyImages:draft.images||[],replySpecies:draft.species,selectedSpecies:draft.speciesName,replyTarget:target,replyDraftSaved:'已恢复本机回复草稿',replyDraftError:''});
    }catch(error){this.setData({replyDraftError:message(error)});}
  },
  chooseReplyDraft(event:Tap){
    const previous=this._replyPrevious;if(!previous)return;
    const restore=event.currentTarget.dataset.choice==='previous';
    showAppModal({title:restore?'恢复上次的回复草稿？':'使用当前文字替换旧草稿？',content:restore?'将替换当前页面中的回复文字和引用。':'将用当前文字更新这篇帖子的回复草稿。',confirmText:restore?'恢复':'替换',success:reply=>{
      if(!reply.confirm||this._replyPrevious!==previous)return;this.setData({replyDraftBlocked:false,replyDraftError:''});this._replyPrevious=null;
      if(restore)this.setData({body:previous.body,replyImages:previous.images||[],replySpecies:previous.species,selectedSpecies:previous.speciesName,replyTarget:previous.parentId?{id:previous.parentId,name:previous.parentName}:null});this.replyEdited();this.storeReplyDraft();
    }});
  },
  replyEdited(){this._submitKey=key();this._replySignature='';clearTimeout(this._replyTimer);this._replyTimer=setTimeout(()=>this.storeReplyDraft(),450);},
  storeReplyDraft(){
    clearTimeout(this._replyTimer);if(this.data.replyDraftBlocked)return;if(!this._replyOwner||this._replyOwner!==this.data.self||this._replyRevision!==sessionRevision()||sessionState()==='out'||this.data.screen!=='record')return;
    try{saveReplyDraft(this.data.self,{post:this.data.id,body:this.data.body,species:this.data.replySpecies,speciesName:this.data.selectedSpecies,parentId:this.data.replyTarget?.id||'',parentName:this.data.replyTarget?.name||'',reference:this._submitKey,images:this.data.replyImages});this.setData({replyDraftSaved:this.data.body||this.data.replyImages.length?'未发送回复已保存在本机':'',replyDraftError:''});}
    catch(error){this.setData({replyDraftSaved:'',replyDraftError:message(error)});}
  },
  async attachReplyPhoto(){
    if(this.data.busy||this.data.replyPicking||this.data.replyImages.length>=3)return;
    const revision=sessionRevision(),generation=this._generation;this.setData({replyPicking:true,error:''});
    try{const path=await choosePhoto(['album','camera']);if(!path||this._closed||revision!==sessionRevision()||generation!==this._generation)return;
      const durable=await persistImage(path);if(this._closed||revision!==sessionRevision()||generation!==this._generation)return;
      this.setData({replyImages:[...this.data.replyImages,durable]});this.replyEdited();this.storeReplyDraft();
    }catch(error){if(!this._closed&&revision===sessionRevision())this.setData({error:message(error)});}finally{if(!this._closed&&revision===sessionRevision())this.setData({replyPicking:false});}
  },
  removeReplyPhoto(event:Tap){if(this.data.busy)return;const index=Number(event.currentTarget.dataset.index);this.setData({replyImages:this.data.replyImages.filter((_,i)=>i!==index)});this.replyEdited();this.storeReplyDraft();},
  previewReplyPhoto(event:Tap){const row=[...(this.data.record?.replies||[]),...(this.data.record?.pinnedReply?[this.data.record.pinnedReply]:[]),...this.data.pendingReplies].find(item=>item.id===event.currentTarget.dataset.id);const urls:string[]=row?(row.gallery||[]).map((photo:{image:string})=>imageUrl(photo.image)||photo.image).filter(Boolean):this.data.replyImages;if(urls.length)previewMedia(urls,urls[Number(event.currentTarget.dataset.index)||0]);},
  replyView(replies:any[]){const view=replyWindow(replies,this._replyRootLimit,this.data.expandedThreads);return {replyPendingCount:replies.filter(row=>row.status==='pending').length,replyThreads:view.threads,replyRootsRemaining:view.remaining,replyRootTotal:view.total};},
  toggleThread(event:Tap){const id=String(event.currentTarget.dataset.id);if(!this.data.replyThreads.some(t=>t.id===id))return;this.setData({expandedThreads:{...this.data.expandedThreads,[id]:this.data.expandedThreads[id]?0:REPLY_CHILD_BATCH}});this.setData(this.replyView(this.data.record?.replies||[]));},
  moreThread(event:Tap){const id=String(event.currentTarget.dataset.id);if(!this.data.replyThreads.some(t=>t.id===id))return;this.setData({expandedThreads:{...this.data.expandedThreads,[id]:(this.data.expandedThreads[id]||0)+REPLY_CHILD_BATCH}});this.setData(this.replyView(this.data.record?.replies||[]));},
  cancelReply(){this.setData({replyTarget:null,replyFocused:false});this.replyEdited();},
  _replyInputFocused:false,
  replyInputFocus(event?:WechatMiniprogram.CustomEvent<{height:number}>){
    if(this._closed)return;
    this._replyInputFocused=true;this.viewportFocus();
    if(event?.detail?.height)this.replyKeyboardChanged(event);
  },
  replyKeyboardChanged(event:WechatMiniprogram.CustomEvent<{height:number}>){const height=Math.max(0,Number(event.detail.height)||0);if(this._closed||height&&!this._replyInputFocused)return;this.setData({replyKeyboard:height});if(height)scrollPage({selector:'.reply-input',offsetTop:-this.data.hubHeaderHeight-12,duration:0});},
  blurReply(){this._replyInputFocused=false;this.viewportBlur();this.setData({replyFocused:false,replyKeyboard:0});},
  async moreReplies(){
    if(this.data.replyRootsRemaining>0){this._replyRootLimit+=REPLY_ROOT_BATCH;this.setData(this.replyView(this.data.record?.replies||[]));return;}
    if(this._replyLoading||!this.data.record?.replyHasMore)return;
    const generation=this._generation;this._replyLoading=true;
    try{const result=await api(community+'/publications/'+this.data.id,'GET',{replyOffset:this._replyOffset});
      if(generation!==this._generation||this._closed)return;
      this._replyOffset+=(result.replies||[]).length;this._replyRootLimit+=REPLY_ROOT_BATCH;
      const replies=Array.from(new Map(this.data.record.replies.concat(result.replies||[]).map((row:any)=>[row.id,replyPhotos(row)])).values());
      this.setData({record:{...this.data.record,replies,replyHasMore:result.replyHasMore===true&&(result.replies||[]).length>0},...this.replyView(replies)});
    }catch(error){if(generation===this._generation&&!this._closed)this.setData({error:message(error)});}finally{this._replyLoading=false;}
  },
  focusReplies(){this.setData({replyFocused:true});scrollPage({selector:'#reply-composer',duration:160});},
  speciesMap(event:Tap){const place=this.data.places.find(row=>row.id===event.currentTarget.dataset.id);if(place)openMap(place.displayLocation,this.data.id,this.data.record.name||this.data.record.english,1);},
  async viewMap(event?:Tap){
    if(this.data.mapOpening||this._closed)return;
    const record=this.data.record;if(!record)return;
    const token=++this._mapGeneration;this.setData({mapOpening:true});
    try{
      const publicView=event?.currentTarget.dataset.audience==='public';
      let locationRecord=record;
      if(publicView&&record.visibility==='private'){
        const id=event?.currentTarget.dataset.id;
        if(!id||!record.channels?.some((entry:{id:string;channel:string;status:string})=>entry.id===id&&entry.channel==='map'&&entry.status==='approved'))return;
        locationRecord=await api(community+'/publications/'+encodeURIComponent(id));
        if(token!==this._mapGeneration||this._closed||locationRecord.id!==id)return;
      }
      if(publicView&&(locationRecord.visibility!=='public'||locationRecord.channel!=='map'))return;
      let point=locationRecord.displayLocation,precise=locationRecord.visibility==='private';
      if(!publicView&&typeof record.ownedSighting==='string'&&record.ownedSighting.startsWith('obs_')){
        const original=await api('/api/v1/map/observations/'+encodeURIComponent(record.ownedSighting));
        if(token!==this._mapGeneration||this._closed)return;
        if(original.id===record.ownedSighting&&original.visibility==='private'&&original.displayLocation){point=original.displayLocation;precise=true;}
      }
      if(!point){this.setData({notice:'这条观察没有记录拍摄位置。'});return;}
      const label=locationRecord.precisionLabel||'公开位置（精度未注明）';
      openMap(point,'','所有鸟种',precise?2:1,{scale:readMapView()?.scale??12,precisionLabel:precise?'我的私人拍摄点':label});
    }catch(error){if(token===this._mapGeneration&&!this._closed)this.setData({error:message(error)});}
    finally{if(token===this._mapGeneration&&!this._closed)this.setData({mapOpening:false});}
  },
  async choosePoint(){
    if(this.data.busy)return;
    const draft=this.data.draft;if(!draft)return;
    try{
      const {latitude,longitude}=await pickMapPoint(draft.point?.system==='GCJ-02'?draft.point:undefined,false);
      if(this.data.busy||this.data.draft!==draft)return;
      const point:Point={latitude,longitude,system:'GCJ-02'};
      this._sighting='';this.setData({draft:{...draft,point},exactPin:false,preview:null});
    }catch(error){if(!/cancel/i.test(String((error as {errMsg?:string})?.errMsg)))this.setData({error:'地图未能打开，请重试。'});}
  },
  async findSpecies(){try{const res=await api('/api/v1/species?q='+encodeURIComponent(this.data.keyword));this.setData({matches:res.items});}catch(error){this.setData({error:message(error)});}},
  pickSpecies(event:Tap){if(this.data.busy)return;const item=this.data.matches.find(row=>row.id===event.currentTarget.dataset.id);if(!item)return;
    if(this.data.draft){this._sighting='';this.setData({exactPin:false,draft:{...this.data.draft,species:item.id,speciesName:item.name||item.english||item.scientific},preview:null});}
    this.setData({replySpecies:item.id,selectedSpecies:item.name||item.english||item.scientific,matches:[]});},
  async attach(){if(this.data.publishAttachments.length){wx.showToast({title:'请返回帖子编辑中调整素材',icon:'none'});return;}try{const result=await wx.chooseImage({count:1,sizeType:['original'],sourceType:['album']});const files=await acceptPickedMedia(result.tempFilePaths.map(path=>({path,kind:'photo' as const})),()=>!this._closed);if(this._closed||!files.length)return;this._media='';this.setData({photo:files[0].path,manualCamera:{},sharePhoto:true,preview:null});}catch{}},
  discussExternal(){
    const record=this.data.record;
    if(!record?.sourceUrl)return;
    setCompose({title:'讨论：'+record.speciesName,body:'',photo:'',sourceId:record.id});
    hub('publish','compose');
  },
  _restoreRun:0,
  async restoreObservation(){
    const row=this.data.record,id=this.data.id,revision=sessionRevision();
    if(this.data.restoringPhoto||this.data.screen!=='record'||!id||row?.id!==id||row.visibility!=='private'||!row.media)return;
    if(sessionState()!=='active'){hub('account');return;}
    const run=++this._restoreRun,current=()=>!this._closed&&run===this._restoreRun&&id===this.data.id&&revision===sessionRevision()&&this.data.record?.id===id;
    this.setData({restoringPhoto:true,error:'',notice:''});
    let temp:ObservationPhoto|undefined,staged='';
    try{
      const repo=localRepository(),duplicate=()=>repo.list().some(o=>{
        if(o.restoredFrom!==id&&(!row.reference||row.reference!==o.communityDraft?.reference))return false;
        try{wx.getFileSystemManager().accessSync(o.imagePath);return true;}catch{return false;}
      });
      if(duplicate()){this.setData({notice:'观察相册已有这条记录。'});return;}
      const answer=await showAppModal({title:'取回私人观察？',content:'将照片、鸟名、笔记、时间和地点保存到本机。',confirmText:'取回到本机'});
      if(!answer.confirm||!current())return;
      temp=await privatePhoto(id);
      if(!current()||duplicate())return;
      const fs=wx.getFileSystemManager(),folder=userRoot()+'/restored-observations';
      try{fs.mkdirSync(folder,true);}catch{/* Existing directory. */}
      const path=folder+'/'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+(temp.path.endsWith('.png')?'.png':'.jpg');
      fs.copyFileSync(temp.path,path);staged=path;
      if((fs.statSync(path) as WechatMiniprogram.Stats).size!==(fs.statSync(temp.path) as WechatMiniprogram.Stats).size)throw Error('副本保存不完整，请检查可用空间。');
      repo.save({restoredFrom:id,birdName:row.speciesName||'待鉴定',notes:row.note||'',imagePath:path,source:'album',mediaKind:'photo',mediaName:'云端恢复副本',
        observedDate:row.date||'',observedTime:row.date&&row.time?row.time.slice(0,5):'',placeName:String(row.place||row.placeName||'').slice(0,80)});
      staged='';this.setData({notice:'已保存到「我的 → 观察相册」。'});
    }catch(error){if(current())this.setData({error:message(error)});}
    finally{
      temp?.release?.();
      if(staged)try{wx.getFileSystemManager().unlinkSync(staged);}catch{}
      if(!this._closed&&run===this._restoreRun)this.setData({restoringPhoto:false});
    }
  },
  shareExisting(){
    const row=this.data.record;
    if(row?.visibility!=='private')return;
    setDraft({reference:row.reference,path:this.data.photoFailed?'':this._recordPhoto?.path||this.data.photo,storedMedia:row.media,species:row.species,
      speciesName:row.speciesName,analysis:row.analysis,target:row.target,date:row.date||'',time:row.time,
      note:row.note,place:row.place,point:row.point,device:row.camera?.device||''});
    hub('publish');
  },
  async prepare(event:Tap){
    if(this.data.busy)return;this.setData({busy:true,error:'',notice:'',preview:null});
    try{
      const d=this.data,draft=d.draft,revision=sessionRevision();
      const images=d.publishAttachments;checkPostImages(images);
      let gallery:object[]|undefined;
      if(!draft&&d.sharePhoto&&(images.length>1||images.some(item=>item.kind==='journal'))){
        let capability;try{capability=await api(community+'/capabilities');}catch{if(images.length>1)throw new Error('暂不支持多图发布，请稍后重试。');}
        if(capability?.postGallery!==1&&images.length>1)throw new Error('暂不支持当前图片数量。');
        if(capability?.postGallery===1){
        if(capability.maxImages<images.length)throw new Error('暂不支持当前图片数量。');
        gallery=[];
        for(const image of images){
          if(!image.path)throw new Error('有照片未保留，请返回重新选择。');
          this._galleryUploads??=new Map();let uploaded=this._galleryUploads.get(image.path);
          if(!uploaded){uploaded=await uploadPhoto(image.path);this._galleryUploads.set(image.path,uploaded);}
          if(this._closed)return;
          gallery.push({media:uploaded.id,kind:image.kind,label:image.label,manual_camera:cleanPhotoDetails(image.manualCamera)});
        }
        this._media=(gallery[0] as {media:string}).media;this._path=d.photo;this._cameraDetails=this._galleryUploads.get(images[0].path)?.camera||{};
        }
      }
      const privateOnly=!!draft&&event.currentTarget.dataset.mode==='private';
      const help=d.identificationHelp&&d.post&&!d.map&&!d.sourceId&&!draft?.species;
      if(!privateOnly&&!d.post&&!d.map)throw new Error('请选择一个发布渠道。');
      if(!privateOnly&&d.map&&(!draft?.point||!draft.species))throw new Error('地图鸟讯需要选择鸟种和地点。');
      if(!draft&&!d.body.trim())throw new Error('请填写讨论内容。');
      if(d.photo&&(draft||d.sharePhoto)&&(!this._media||this._path!==d.photo)){
        const uploaded=await uploadPhoto(d.photo);this._media=uploaded.id;this._cameraDetails=uploaded.camera;this._path=d.photo;
      }
      if(draft&&!this._sighting){
        const result=await api('/api/v2/observations/by-reference/'+encodeURIComponent(draft.reference),'PUT',{reference:draft.reference,
          species:draft.species,analysis:draft.analysis,target:draft.target,date:draft.date||null,time:draft.time,place:draft.place,
          point:draft.point,note:draft.note,media:this._media||null,camera:{device:draft.device}});
        this._sighting=result.id;
      }
      if(privateOnly){this.setData({screen:'record',id:this._sighting,notice:'已保存到云端私人观察。'});await this.load();return;}
      if(d.map&&d.exactPin){const capabilities=await api(community+'/capabilities');if(capabilities.mapSelectedLocation!==1)throw new Error('位置服务暂不可用，请稍后重试。');}
      const preview=await api(community+'/previews','POST',{sighting:this._sighting||null,media:this._media||null,
        ...(d.map?{location_precision:d.exactPin?'selected':'approximate'}:{}),...(help?{identification_help:true}:{}),
        ...(d.post&&d.speciesTags.length?{species_tags:d.speciesTags.map(tag=>tag.id)}:{}),
        ...(gallery?{gallery}:{}),external:d.sourceId||null,title:d.title,body:withPhotoDetails(!draft&&d.shareCamera?withEmbeddedPhotoDetails(d.body,this._cameraDetails):d.body,gallery?{}:d.manualCamera),anonymous:d.anonymous,...(d.post&&!d.anonymous&&d.shareProfile?{share_profile:true}:{}),share_camera:d.shareCamera,share_photo:d.sharePhoto,share_date:d.shareDate,
        channels:[...(d.post?['post']:[]),...(d.map?['map']:[])]});
      if(this._closed||revision!==sessionRevision())return;
      // A preview that discloses more than the selected public scope cannot be submitted.
      const pin=preview.display?.map,location=pin?.displayLocation;
      if(preview.display?.post?.displayLocation||(!d.map&&pin))throw Error('预览含有未授权的地图位置，已停止发布。');
      if(d.map){
        const coarse=(n:number)=>Number.isFinite(n)&&Math.abs(n*10-Math.round(n*10))<1e-7;
        const valid=location&&Number.isFinite(location.latitude)&&Math.abs(location.latitude)<=90&&Number.isFinite(location.longitude)&&Math.abs(location.longitude)<=180;
        const matches=d.exactPin?pin?.locationPrecision==='selected'&&(draft?.point?.system!=='GCJ-02'||
          (Math.abs(location?.latitude-draft.point.latitude)<1e-6&&Math.abs(location?.longitude-draft.point.longitude)<1e-6)):
          (!pin?.locationPrecision||pin.locationPrecision==='approximate')&&coarse(location?.latitude)&&coarse(location?.longitude)&&pin?.placeName==='约十公里范围';
        if(!valid||!matches)throw Error('地图预览与公开范围不一致，已停止发布。请重新选择地点并核对。');
      }
      if(d.post&&!d.anonymous&&d.shareProfile&&!preview.display?.post?.publicBio)throw new Error('当前服务未确认公开简介，请关闭该选项或稍后重试。');
      if(help&&!preview.display?.post?.identificationHelp)throw new Error('求鉴定功能暂不可用，请稍后重试。');
      if(d.post&&d.speciesTags.some(tag=>!preview.display?.post?.speciesTags?.some((saved:{id:string})=>saved.id===tag.id)))throw new Error('鸟种标签保存失败，请稍后重试。');
      const previewLines=Object.keys(preview.display).map(channel=>{const row=preview.display[channel];
        return [channel==='map'?'地图鸟讯':row.identificationHelp?'鸟种求鉴定':'讨论帖',row.publicName,row.publicBio?'公开简介「'+row.publicBio+'」':'',row.title,row.body,row.date,row.placeName,row.sourceRecord?'附外部鸟讯来源卡':'',row.media?(gallery?'含'+gallery.length+'张图片':'含照片'):'无照片',
          ...(row.speciesTags||[]).map((tag:{name:string})=>'#'+tag.name),...Object.values(row.camera||{}),row.displayLocation?(row.locationPrecision==='selected'?'所选位置 ':'约略区域中心 ')+row.displayLocation.latitude+', '+row.displayLocation.longitude:'隐藏位置'].filter(Boolean).join(' · ');});
      const previewCards=Object.keys(preview.display).map(channel=>({...preview.display[channel],channel}));
      if(!this._closed)this.setData({preview,previewLines,previewCards});
    }catch(error){this.setData({error:message(error)});}finally{this.setData({busy:false});}
  },
  async submit(){if(this.data.busy||!this.data.preview)return;this.setData({busy:true,error:''});
    const revision=sessionRevision(),origin=this._originDraft;
    try{await api(community+'/publications','POST',{preview:this.data.preview.id});
      if(revision!==sessionRevision()||this._closed)return;
      if(origin)markForumSubmission(origin);
      const screen=this._sighting?'record':'mine';
      this.setData({preview:null,screen,id:this._sighting,notice:'已提交审核，各渠道独立更新。'});
      this.resizeChrome();wx.setNavigationBarTitle({title:this.data.hubTitle});await this.load();}
    catch(error){this.setData({error:message(error)});}finally{this.setData({busy:false});}},
  async react(event:Tap){
    const op=event.currentTarget.dataset.op as 'like'|'bookmark',id=this.data.id,generation=this._generation,revision=sessionRevision();
    if(!['like','bookmark'].includes(op)||this.data.reactionBusy[op]||this._closed||!this.data.record)return;
    const flag=op==='like'?this.data.record.liked:this.data.record.bookmarked,active=typeof flag==='boolean'?flag:!!this.data.record.reactions?.includes(op),current=()=>!this._closed&&generation===this._generation&&revision===sessionRevision()&&this.data.id===id;
    clearTimeout(this._reactionTimers[op]);
    this.setData({reactionBusy:{...this.data.reactionBusy,[op]:true},reactionMotion:{...this.data.reactionMotion,[op]:active?'release':'add'},error:''});
    this._reactionTimers[op]=setTimeout(()=>{if(current())this.setData({reactionMotion:{...this.data.reactionMotion,[op]:''}});},560);
    try{const base=community+'/publications/'+id;
      const result=await api(base+(active?'/reactions/':'/')+op,active?'DELETE':'PUT');
      if(!current())return;
      const record=this.data.record,reactions=(record.reactions||[]).filter((item:string)=>item!==op);if(result.active)reactions.push(op);
      patchForumReaction(id,op,!!result.active,result.likes??record.likes);this.setData({record:{...record,reactions,...(op==='like'?{liked:!!result.active,likes:result.likes??record.likes,hasLikes:typeof result.likes==='number'||record.hasLikes}:{bookmarked:!!result.active})}});
    }catch(error){if(current())this.setData({error:message(error),reactionMotion:{...this.data.reactionMotion,[op]:''}});}
    finally{if(current())this.setData({reactionBusy:{...this.data.reactionBusy,[op]:false}});}
  },
  async replyReaction(event:Tap){
    const kind=String(event.currentTarget.dataset.kind),replyId=String(event.currentTarget.dataset.id),record=this.data.record,id=this.data.id,generation=this._generation,revision=sessionRevision();
    if(!record||this._closed||!replyId||!['like','pin'].includes(kind))return;
    const lock='r_'+replyId;
    if(kind==='like'?this.data.replyLikeBusy[lock]:this.data.replyBusyId)return;
    const row=(record.replies||[]).find((reply:any)=>reply.id===replyId)|| (record.pinnedReply?.id===replyId?record.pinnedReply:null);
    if(!row||row.status==='pending'||!(kind==='like'?record.features?.replyLikes:record.features?.replyPinning&&record.canPinReplies)){this.setData({error:'当前服务尚未支持这项回复操作。'});return;}
    if(sessionState()!=='active'){this.setData({error:'请先登录羽迹，再操作回复。'});return;}
    const current=()=>!this._closed&&this._generation===generation&&this.data.id===id&&sessionRevision()===revision&&sessionState()==='active';
    this.setData(kind==='like'?{replyLikeBusy:{...this.data.replyLikeBusy,[lock]:true},error:''}:{replyBusyId:replyId,error:''});
    try{
      const result=await api(community+'/publications/'+encodeURIComponent(id)+'/replies/'+encodeURIComponent(replyId)+'/'+kind,row[kind==='like'?'liked':'pinned']?'DELETE':'PUT');
      if(!current())return;
      const previous=this.data.record;if(!previous)return;let pinnedReply=previous.pinnedReply;
      const replies=(previous.replies||[]).map((reply:any)=>kind==='like'?(reply.id===replyId?{...reply,liked:!!result.liked,likes:result.likes}:reply):{...reply,pinned:reply.id===result.pinnedReply?.id});
      if(kind==='pin'){
        const pinned=result.pinnedReply,latest=replies.find((r:any)=>r.id===pinned?.id);
        pinnedReply=pinned?replyPhotos({...pinned,...(latest?{liked:latest.liked,likes:latest.likes}:{})}):null;
      }else if(pinnedReply?.id===replyId)pinnedReply={...pinnedReply,liked:!!result.liked,likes:result.likes};
      this.setData({record:{...previous,replies,pinnedReply},...this.replyView(replies)});
    }catch(error){if(current())this.setData({error:message(error)});}
    finally{
      if(current()){
        if(kind==='pin')this.setData({replyBusyId:''});
        else{const rest={...this.data.replyLikeBusy};delete rest[lock];this.setData({replyLikeBusy:rest});}
      }
    }
  },
  async byline(){
    const post=this.data.record,revision=sessionRevision(),run=this._generation;
    if(this.data.busy||this._closed||!post?.canChangeByline||post.channel!=='post'||post.id!==this.data.id)return;
    const current=()=>!this._closed&&revision===sessionRevision()&&run===this._generation&&this.data.id===post.id;
    this.setData({busy:true,error:''});
    try{
      const sign=post.anonymous===true;
      const account=sign?await api(community+'/account'):null;
      if(!current())return;
      const name=account?.profile?.nickname;
      if(sign&&!name)throw new Error('请先完善个人资料。');
      const choice=await showAppModal(sign?{title:'改为公开署名？',confirmText:'提交审核',
        content:'本帖将暂时下架。审核通过后，所有人都能看到你的昵称「'+name+'」、头像和头像框，登录后可访问你的主页。不会附带简介。仅更改这篇帖子。'}:
        {title:'改为匿名署名？',confirmText:'改为匿名',content:'将移除本帖的昵称、头像、简介和主页入口。已看过或保存的内容无法收回，评论和地图记录仍保留原署名。'});
      if(!choice.confirm||!current())return;
      const reply=await api(community+'/publications/'+encodeURIComponent(post.id)+'/byline','PUT',
        sign?{mode:'signed',expected_name:name}:{mode:'anonymous'});
      invalidateByline();
      if(!current())return;
      if(reply?.id!==post.id||reply.anonymous!==(!sign)||reply.status!==(sign?'pending':'approved'))throw new Error('请刷新查看署名状态。');
      if(sign){
        this.storeReplyDraft();
        this.setData({record:null,replyThreads:[],photo:'',recordGallery:[]});
        wx.showToast({title:'署名已提交审核',icon:'none'});
        hub('mine');
      }else{
        this.setData({record:{...post,anonymous:true,publicName:'匿名鸟友',initial:'匿',publicBio:'',memberId:null,avatar:'',frame:''}});
        wx.showToast({title:'本帖已匿名',icon:'success'});
      }
    }catch(error){if(current())this.setData({error:message(error)});}
    finally{
      // Release only this request's spinner, including if the login changed during confirmation.
      if(!this._closed&&run===this._generation&&this.data.id===post.id)this.setData({busy:false});
    }
  },
  async action(event:Tap){
    if(['like','bookmark'].includes(event.currentTarget.dataset.op)){await this.react(event);return;}
    if(this.data.busy||this._closed)return;const revision=sessionRevision(),current=()=>!this._closed&&revision===sessionRevision();const {op,id}=event.currentTarget.dataset;this.setData({busy:true,error:'',notice:''});
    try{
      if(op==='withdraw'){if(!(await showAppModal({title:'撤回发布？',content:'此渠道的内容和照片将从公开页面移除。'})).confirm)return;
        await api(community+'/publications/'+id,'DELETE');}
      if(op==='vote'||op==='resolve'){
        const candidate=this.data.record.poll.candidates.find((bird:{id:string})=>bird.id===id);
        if(!candidate)return;
        if(op==='resolve'&&!(await showAppModal({title:'采纳'+candidate.name+'？',content:'采纳后结束投票，所有鸟友都能在帖子里看到结果。',confirmText:'采纳'})).confirm)return;
        const poll=await api(community+'/publications/'+this.data.id+'/identification/'+op,'PUT',{species:id});
        if(!current())return;
        if(poll?.result)patchForumPost(this.data.id,{poll,speciesTags:[{id:poll.result.id,name:poll.result.name}]});
        this.setData({notice:op==='vote'?'已记录你的鉴定票。':'已采纳'+candidate.name+'。'});
      }
      if(op==='reply'||op==='send'){
        const draftBody=this.data.body,text=draftBody.trim(),parent=this.data.replyTarget,species=this.data.replySpecies,images=op==='reply'?[...this.data.replyImages]:[];
        if(this.data.replyDraftBlocked)throw new Error('请先选择使用当前文字或上次草稿。');if(!text&&!images.length)throw new Error('请输入内容或添加照片。');if(images.length&&!this.data.record?.features?.replyMedia)throw new Error('暂不支持发送回复照片。');if(parent&&!this.data.record?.features?.threadedReplies)throw new Error('当前服务不支持引用楼层，请取消引用后发送普通回复。');
        const signature=JSON.stringify([this.data.id,text,this.data.replySpecies,parent?.id||'',images]);
        if(this._replySignature&&this._replySignature!==signature)this._submitKey=key();this._replySignature=signature;
        if(op==='reply')this.storeReplyDraft();const submitReference=this._submitKey;this._replyUploads ||= new Map();
        const media:string[]=[];for(const path of images){let id=this._replyUploads.get(path);if(!id){id=(await uploadPhoto(path)).id;if(!current())return;this._replyUploads.set(path,id!);}media.push(id!);}
        const result=await api(op==='reply'?community+'/publications/'+this.data.id+'/replies':community+'/messages/'+this.data.id,'POST',
          {body:text,reference:submitReference,...(op==='reply'?{species:species||null,...(media.length?{media}:{}),...(parent?{parentId:parent.id}:{})}:{})});
        if(!current())return;
        if(op==='reply'&&result.id)this.setData({pendingReplies:this.data.pendingReplies.concat({id:result.id,body:text,publicName:'我',memberId:this.data.self,species:species||'',parentId:parent?.id||'',replyToName:parent?.name||'',status:'pending',gallery:images.map(image=>({image})),mediaCount:images.length,created:new Date().toISOString()})});
        const unchanged=this.data.body===draftBody&&this.data.replySpecies===species&&this.data.replyTarget?.id===parent?.id&&JSON.stringify(this.data.replyImages)===JSON.stringify(images);
        if(unchanged){this._submitKey=key();this._replySignature='';}
        this.setData({...(unchanged?{body:'',replyImages:[],replyTarget:null,replyFocused:false,replySuggestOpen:false,replySpecies:'',selectedSpecies:''}:{}),notice:op==='reply'?'回复已提交，审核通过后公开显示。':'已发送。'});if(op==='reply')this.storeReplyDraft();if(unchanged)wx.hideKeyboard?.({fail:()=>{}});
      }
      if(op==='adopt'){await api('/api/v2/observations/'+this.data.record.ownedSighting+'/adopt','POST',{reply:id});this.setData({notice:'已更新私人观察的鸟种。'});}
      if(op==='unbookmark'){await api(community+'/publications/'+id+'/reactions/bookmark','DELETE');}
      if(op==='block'||op==='unblock'){await api(community+'/blocks/'+this.data.id,op==='block'?'PUT':'DELETE');this.setData({notice:op==='block'?'已屏蔽':'已取消屏蔽'});}
      if(op==='report'){const res=await showAppModal({title:'举报内容',editable:true,placeholderText:'请填写举报原因'});if(!res.confirm||!res.content)return;
        await api(community+'/reports/'+id,'POST',{reason:res.content});this.setData({notice:'举报已受理'});}
      if(op==='source'&&this.data.record?.sourceUrl)await wx.setClipboardData({data:this.data.record.sourceUrl});
      if(current())await this.load();
    }catch(error){if(current())this.setData({error:message(error)});}finally{if(current())this.setData({busy:false});}
  }
});
