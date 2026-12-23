import {bylineRevision,forumSelf} from '../../services/community';
import {keyboardLayoutMethods,keyboardBodyHeight} from '../../services/keyboard-layout';
import {photoInfo} from '../../services/photo-info';
import {showAppModal} from '../../services/app-dialogs';
import {journalFirstPage,journalPageDocument,journalPages} from '../../services/journal-book';
import {watchAttention,refreshAttention,acknowledgePosts} from '../../services/notification-badges';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {nativeCallbacks} from '../../services/native-deadline';
import {clearElasticTabs,elasticDestination,elasticTabStyle} from '../../services/elastic-tabs';
import {beginSheetDrag,moveSheetDrag,endSheetDrag,resetSheetDrag} from '../../services/sheet-gesture';
import {previewMedia} from '../../services/native-ui';
import {takePostDraft} from '../../services/draft-navigation';
import {installAdaptiveSheets,fitAdaptiveSheets,stopAdaptiveSheets} from '../../services/adaptive-sheets';
import {acceptPickedMedia} from '../../services/media-import';
import {readLocalPhotoMetadata,LocalPhotoMetadata} from '../../services/photo-metadata';
import {JOURNAL_CAPTURE,composePhotoHeight,PostImage,postImage,postGallery,checkPostImages,POST_IMAGE_LIMIT,POST_JOURNAL_LIMIT} from '../../services/post-media';
import {discardJournalOutput,releaseJournalOutput} from '../../services/journal-output-storage';
import {postDraftMediaPaths,readPostDraft,readPostDrafts,replacePostDraftCapture,savePostDraft,cachePostDraft,deletePostDraft,newPostDraft,PostDraft} from '../../services/post-draft';
import {readWritingHistory,rememberWriting,markWritingApplied,deleteWritingRecord,writingInstructions} from '../../services/writing-history';
import {journalDateTime} from '../../services/journal-library';
import {readJournals,JournalDocument} from '../../services/journal-model';
import {journalBitmap} from '../../services/journal-bitmap';
import {api,community,hub,imageUrl,setCompose,sessionState,takeForumSubmission,takeForumTab,sessionRevision} from '../../services/community';
import {cleanPhotoDetails,PhotoDetails} from '../../services/photo-details';
import {layout} from '../../services/layout';
import {forumReadStamp,rememberForumPost,knownForumPost,patchForumPost,patchForumReaction,needsForumDetails} from '../../services/forum-state';
import {forumPost} from '../../services/forum';
import { selectTab } from '../../services/tabs';
import { errorText } from '../../services/media';
import { navigate,resetPageScroll } from '../../services/navigation';
import { forumProse, postWritingBrief, POST_WRITING_PURPOSES } from '../../services/post-writing';
import {startJournalAi,journalAiAvailable,JournalAiSuggestion,JournalAiError} from '../../services/journal-ai';
import {teamWritingTransport} from '../../services/writing-network';
type FeedCache=Map<string,{posts:any[];more:boolean;total:number;top:number}>;
const attentionSubscriptions=new WeakMap<object,()=>void>();
const feedCaches=new WeakMap<object,FeedCache>();
function feedCache(page:object){let cache=feedCaches.get(page);if(!cache){cache=new Map();feedCaches.set(page,cache);}return cache;}
const reactionSets=new WeakMap<object,Set<string>>();
function reactions(page:object){let active=reactionSets.get(page);if(!active){active=new Set();reactionSets.set(page,active);}return active;}
type PageChoice={id:string;bookId?:string;pageId?:string;number?:number;title:string;cover:string;selected:boolean;attached?:boolean};
function groupPages(books:{id:string;title:string}[],choices:PageChoice[],opened:string[]){
  const rows=new Map<string,PageChoice[]>();
  for(const page of choices)if(!page.attached){
    const id=page.bookId||page.id;
    if(!rows.has(id))rows.set(id,[]);
    rows.get(id)!.push(page);
  }
  return books.filter(b=>rows.has(b.id)).map(book=>{
    const pages=rows.get(book.id)!,expanded=opened.includes(book.id);
    return {id:book.id,title:book.title,count:pages.length,chosen:pages.filter(p=>p.selected).length,expanded,pages:expanded?pages:[]};
  });
}
Page({
  onShareAppMessage(){return {imageUrl:'/assets/samples/live-scene.png',title:'羽迹 · 鸟友讨论',path:'/pages/community/index'};},
  ...keyboardLayoutMethods,
  sheetDragStart(event:WechatMiniprogram.TouchEvent){beginSheetDrag(this,event);},sheetDragMove(event:WechatMiniprogram.TouchEvent){moveSheetDrag(this,event);},sheetDragEnd(){endSheetDrag(this);},sheetDragCancel(){resetSheetDrag(this);},
  data:{...themeData(),ownPortrait:null as Awaited<ReturnType<typeof forumSelf>>,composeKeyboard:0,composeBarHeight:64,composeFieldHeight:180,composeScrollTarget:'',composeHint:'',postClipsEnabled:false,checkingClips:false,clipStatus:'',messageAttention:false,forumSplit:false,forumHeaderHeight:68,sheetDragStyle:'',draftIndex:0,draftDeckHeight:420,draftOuterScroll:false,draftCompact:false,draftTiny:false,feedTab:'all',feedTabIndex:0,feedIndicatorStyle:elasticTabStyle(0,0,3,true),composeMediaIndex:0,composeMediaHeight:240,feedScrollTop:0,feedTabs:[{id:'all',name:'最新讨论'},{id:'mine',name:'我的发布'},{id:'bookmarks',name:'我的收藏'}],sheetHeights:{} as Record<string,number>,draftId:'',draftStatus:'',draftReadFailed:false,draftRows:[] as Array<{id:string;title:string;excerpt:string;date:string;created:string;modified:string;count:number;missing:number;cover:string}>,draftCount:0,latestDraftId:'',latestDraftTitle:'',writingPhotoIds:[] as string[],writingPhotos:[] as Array<{id:string;path:string;label:string;selected:boolean}>,writingPhotoCount:0,writingHistoryOpen:false,writingHistory:[] as ReturnType<typeof readWritingHistory>,writingHistoryNotice:'',writingVoice:false,writingSpeechApplied:'',activeMetadata:null as LocalPhotoMetadata|null,attachments:[] as PostImage[],activeAttachment:'',activeKind:'photo',journalPicker:false,journalChoices:[] as PageChoice[],journalGroups:[] as ReturnType<typeof groupPages>,openedBooks:[] as string[],journalChosen:0,mediaLimit:POST_IMAGE_LIMIT,journalLimit:POST_JOURNAL_LIMIT,picking:false,feedHeight:600,refreshing:false,pullLeaving:false,pullReady:false,pullProgress:0,manualCamera:{} as PhotoDetails,feedTotal:0,writingBusy:false,writingSuggestion:null as JournalAiSuggestion|null,remotePosts:[] as any[],feedReady:false,feedLoading:false,more:false,view:'feed',title:'',body:'',image:'',error:'',busy:false,writingOpen:false,writingPurposeOpen:false,writingPurposes:POST_WRITING_PURPOSES,writingPurpose:1,writingInstructions:'',writingIncludeImage:false,writingSummary:'',writingError:''},

  _draftUpgrade:false,_draftUpgradeTried:null as unknown as Set<string>,
  _composeGeneration:0,_composeFocused:false,
  composeFocus(event:WechatMiniprogram.TouchEvent){
    if(!this._visible||this.data.view!=='compose')return;
    this._composeFocused=true;this.viewportFocus();
    const key=String(event.currentTarget.dataset.key),target='compose-input-'+key;
    const height=Number((event as any).detail?.height);
    this.setData({composeScrollTarget:target});
    if(Number.isFinite(height)&&height>0)this.composeKeyboardChanged({detail:{height}} as WechatMiniprogram.CustomEvent<{height:number}>);
  },
  composeBlur(event?:WechatMiniprogram.TouchEvent){
    const key=event?.currentTarget?.dataset?.key;
    if(key&&this.data.composeScrollTarget!=='compose-input-'+key)return;
    this._composeFocused=false;this.viewportBlur();
    this.setData({composeKeyboard:0,composeScrollTarget:''});
    if(this._visible&&this.data.view==='compose')this.resizeFeed();
  },
  composeKeyboardChanged(event:WechatMiniprogram.CustomEvent<{height:number}>){
    const height=Number(event.detail.height),key=event.currentTarget?.dataset?.key;
    if(!this._visible||this.data.view!=='compose'||height&&!this._composeFocused||!Number.isFinite(height)||height<0)return;
    const target=this.data.composeScrollTarget;
    if(key&&target&&target!=='compose-input-'+key||height===this.data.composeKeyboard)return;
    this.setData({composeKeyboard:height});this.resizeFeed();
    if(target&&this._composeFocused)this.setData({composeScrollTarget:target});
  },
  _restoringDraft:false,_draftCreatedAt:'',_draftDirty:false,_draftRevision:0,_draftTimer:0 as unknown as ReturnType<typeof setTimeout>,_draftSave:null as Promise<boolean>|null,
  _failedThumbnails:null as Set<string>|null,
  _journalDocuments:[] as JournalDocument[],
  _postRenders:[] as string[],
  _writingJob:null as ReturnType<typeof startJournalAi>|null,
  _writingContext:'',_writingHistorySession:0,
  writingContext(){const d=this.data;return JSON.stringify([sessionRevision(),d.draftId,d.title,d.body,d.attachments.map(p=>[p.id,p.kind,p.path]),d.writingPurpose,d.writingInstructions,d.writingPhotoIds,d.writingIncludeImage,d.image]);},
  _clipCheck:0,_refreshSeq:0,_feedSeq:0,_feedSession:-1,_visible:true,
  onLoad(){bindTheme(this,true);attentionSubscriptions.set(this,watchAttention(value=>{const messageAttention=value.messages||value.requests||value.activity;if(this.data.messageAttention!==messageAttention)this.setData({messageAttention});}));resetSheetDrag(this);feedCaches.set(this,new Map());installAdaptiveSheets(this,()=>this.data.writingOpen||this.data.writingHistoryOpen||this.data.journalPicker,['writingInstructions']);this._failedThumbnails=new Set();reactionSets.set(this,new Set());this.resizeFeed();this.refreshDrafts();},
  _composeSizes:{} as Record<string,{path:string;width:number;height:number}>,_composeMeasureGeneration:0,
  resizeFeed(){const box=layout(this.data.view!=='feed'),viewport=this.data.view==='compose'?keyboardBodyHeight(this,this.data.composeKeyboard):box.height,composeBarHeight=viewport<250?54:64,height=this.data.view==='compose'?Math.max(0,viewport-composeBarHeight):viewport;
    // A vertical swiper owns draft navigation. Both 44 px rows and the safe inset
    // must fit outside it. In an unusually short split pane keep an outer scroll path.
    const draftSpace=Math.max(0,height-Math.max(0,box.tabHeight-66)),draftTiny=draftSpace<360;
    const available=draftSpace-(draftTiny?114:144);
    this.setData({composeBarHeight,composeFieldHeight:Math.max(40,Math.min(300,height-106)),forumSplit:box.width>=760&&height>=380,composeMediaHeight:Math.max(96,Math.min(360,height*.44,(box.width>=760?box.width*.5:box.width)-32)),forumHeaderHeight:box.headerHeight,feedHeight:height,draftDeckHeight:Math.min(516,Math.max(150,available)),draftOuterScroll:available<150,draftCompact:draftSpace<520,draftTiny});this.fitComposePhoto();},onResize(){this.resizeFeed();fitAdaptiveSheets(this);},
  photoDetails(event:WechatMiniprogram.CustomEvent<PhotoDetails>){const manualCamera=cleanPhotoDetails(event.detail);this.setData({manualCamera,attachments:this.data.attachments.map(item=>item.id===this.data.activeAttachment?{...item,manualCamera}:item)});this.draftChanged();},
  _pullWait:null as null|(()=>void),
  pulling(event:WechatMiniprogram.CustomEvent<{dy:number}>){
    if(!this._visible||this.data.view!=='feed'||this.data.refreshing)return;
    const dy=Number(event.detail.dy),px=Number.isFinite(dy)?Math.max(0,Math.min(64,Math.floor(dy))):0;
    if(this.data.pullProgress!==px/64)this.setData({pullReady:px===64,pullProgress:px/64});
  },
  pullReset(){
    if(!this.data.refreshing&&this.data.pullProgress)this.setData({pullReady:false,pullProgress:0});
  },
  waitForPull(ms:number){
    return new Promise<void>(resolve=>{
      const done=()=>{clearTimeout(timer);this._pullWait=null;resolve();};
      const timer=setTimeout(done,ms);this._pullWait=done;
    });
  },
  stopPull(){
    this._refreshSeq++;this._pullWait?.();
    if(this.data.refreshing||this.data.pullProgress)this.setData({refreshing:false,pullLeaving:false,pullReady:false,pullProgress:0});
  },
  async pullRefresh(){
    if(!this._visible||this.data.view!=='feed'||this.data.refreshing)return;
    const token=++this._refreshSeq,start=Date.now();
    this.setData({refreshing:true,pullLeaving:false});
    try{await this.loadFeed(false,true);}
    finally{
      // Start I/O immediately. Even a cache hit gets one full adult head dip.
      const remaining=960-(Date.now()-start);
      if(token===this._refreshSeq&&remaining>0)await this.waitForPull(Math.min(960,remaining));
      if(token===this._refreshSeq){
        this.setData({pullLeaving:true});await this.waitForPull(100);
        if(token===this._refreshSeq)this.stopPull();
      }
    }
  },
  _resumeWriter:null as {session:number;id:string}|null,
  onHide(){
    this._resumeWriter=this.data.writingOpen&&this.data.view==='compose'?{session:sessionRevision(),id:this.data.draftId}:null;
    this._clipCheck++;this._composeFocused=false;this.viewportReset();this.setData({checkingClips:false,composeKeyboard:0,composeScrollTarget:''});clearElasticTabs(this);this.clearHint();this._composeMeasureGeneration++;clearTimeout(this._reactionTimer);resetSheetDrag(this);this.cacheCurrentDraft();void this.persistPostDraft(true);this.stopPull();this._visible=false;this._feedSeq++;this.setData({feedIndicatorStyle:elasticTabStyle(this.data.feedTabIndex,this.data.feedTabIndex,3,true),remotePosts:this.data.remotePosts.map(row=>({...row,reactionMotion:''})),feedLoading:false});this.closeWriting();},onUnload(){clearTimeout(this._hintTimer);this._composeMeasureGeneration++;unbindTheme(this);attentionSubscriptions.get(this)?.();attentionSubscriptions.delete(this);clearTimeout(this._reactionTimer);stopAdaptiveSheets(this);this.cacheCurrentDraft();clearTimeout(this._draftTimer);void this.persistPostDraft(true);this._composeGeneration++;this.stopPull();this._visible=false;this._feedSeq++;this.closeWriting();reactionSets.delete(this);feedCaches.delete(this);for(const path of this._postRenders)releaseJournalOutput(path);this._postRenders=[];},
  _writingBrief:null as ReturnType<typeof postWritingBrief>|null,
  _bylineEpoch:0,
  onShow(){bindTheme(this,true);void refreshAttention();this._visible=true;
    if(this._bylineEpoch!==bylineRevision()){
      this._bylineEpoch=bylineRevision();feedCache(this).clear();this._feedSeq++;
      this.setData({feedReady:false,feedLoading:false,remotePosts:[],feedTotal:0,more:false,feedScrollTop:0});
    }
    if(this._feedSession!==sessionRevision()){
      this._feedSession=sessionRevision();this.setData({ownPortrait:null});feedCache(this).clear();this._failedThumbnails?.clear();
      this.setData({feedReady:false,remotePosts:[],feedTotal:0,more:false,feedScrollTop:0});
    }
    const submitted=takeForumSubmission();
    if(submitted&&this.data.view==='compose'&&this.data.draftId===submitted){
      clearTimeout(this._draftTimer);this._composeGeneration++;this._draftDirty=false;this._composeSizes={};
      this.setData({view:'feed',composeHint:'',error:'',feedReady:false,feedScrollTop:0,feedLoading:false,picking:false,busy:false});
    }
    const target=takeForumTab(),queuedDraft=takePostDraft();if(target){this.setData({view:'feed'});this.switchFeed({currentTarget:{dataset:{tab:target}}} as unknown as WechatMiniprogram.TouchEvent);}else if(queuedDraft)this.loadDraft(queuedDraft);const resume=this._resumeWriter;this._resumeWriter=null;
    if(resume&&resume.session===sessionRevision()&&resume.id===this.data.draftId&&this.data.view==='compose')this.openWriting();
    this.refreshDrafts();this.resizeFeed();selectTab(this,3);if(this.data.view==='feed')void this.loadFeed();},
  async onPullDownRefresh(){try{if(this.data.view==='feed')await this.loadFeed(false,true);}finally{wx.stopPullDownRefresh?.();}},
  openMessages(){hub('inbox');},
  async composeClip(){
    if(sessionState()!=='active'){hub('account');return;}
    if(this.data.busy||this.data.picking||this.data.checkingClips)return;
    const revision=sessionRevision(),run=this._composeGeneration,token=++this._clipCheck;
    const current=()=>token===this._clipCheck&&this._visible&&this.data.view==='compose'&&revision===sessionRevision()&&run===this._composeGeneration;
    this.setData({checkingClips:true,clipStatus:''});
    try{
      if(!this.data.postClipsEnabled){
        const feature=await api(community+'/clips/capabilities');
        if(!current())return;
        if(feature?.enabled!==true){this.setData({clipStatus:'暂不支持发布视频或声音帖，可先发图文。'});return;}
        this.setData({postClipsEnabled:true});
      }
      if(!current()||this.data.busy||this.data.picking)return;
      if(this._draftDirty&&!await this.persistPostDraft(true))return;
      if(current())navigate({url:'/field/post-clip/index'});
    }catch{if(current())this.setData({clipStatus:'视频服务检查失败，请稍后重试。'});}
    finally{if(this._visible&&token===this._clipCheck)this.setData({checkingClips:false});}
  },
  onReachBottom(){if(this.data.view==='feed'&&this.data.more)void this.loadFeed(true);},
  async loadFeed(append=false,force=false){
    if(this.data.feedLoading&&!force)return;
    if(force)this._failedThumbnails?.clear();const token=++this._feedSeq,previous=append?this.data.remotePosts:[];this.setData({feedLoading:true,feedReady:append&&this.data.feedReady,error:''});
    const source=this.data.feedTab,stamp=forumReadStamp(),session=sessionRevision();try{const result=await api(community+(source==='mine'?'/mine':source==='bookmarks'?'/bookmarks':'/posts'),'GET',{limit:30,offset:previous.length,...(source==='all'?{}:{channel:'post'})});
      if(token!==this._feedSeq||!this._visible||session!==sessionRevision())return;
      const visible=(post:any)=>{
        const fields=forumPost(rememberForumPost(post,stamp));
        // Non-public rows are returned by /mine but public photo/detail routes require approval.
        const restricted=source==='mine'&&!!post.status&&post.status!=='approved';
        const media=postGallery(post);
        const gallery=restricted?[]:media.map(item=>{const url=imageUrl(item.image);return {...item,image:this._failedThumbnails?.has(post.id+'|'+url)?'':url};});
        const first=gallery.length===1&&gallery[0].kind!=='journal'?gallery[0]:null;
        return {...fields,restricted,heldImages:restricted?media.length:0,image:restricted?'':imageUrl(post.image),gallery,
          photoInfo:first&&(photoInfo(first.camera)||photoInfo(post.camera)||photoInfo(fields.embeddedCamera)),
          manualPhotoInfo:first&&(photoInfo(first.manualCamera,'作者填写')||photoInfo(fields.manualCamera,'作者填写'))};
      };
      const raw=result.items.filter((row:any)=>source==='all'||row.channel==='post').map((row:any)=>source==='bookmarks'&&!Array.isArray(row.reactions)?{...row,bookmarked:true}:row);
      if(raw.some((row:any)=>row.memberId&&!row.anonymous&&!row.avatar))void forumSelf().then(ownPortrait=>{
        if(this._visible&&session===sessionRevision()&&token===this._feedSeq)this.setData({ownPortrait});
      }).catch(()=>{});
      const unique=new Map(previous.map((row:any)=>[row.id,row]));for(const row of raw)unique.set(row.id,visible(row));
      this.setData({feedReady:true,postClipsEnabled:result.features?.postClips===true,remotePosts:Array.from(unique.values()),feedTotal:result.total??unique.size,more:result.hasMore??(source==='all'&&result.items.length===30)});
      if(source==='all'&&!append&&session===sessionRevision())void acknowledgePosts(result.items).catch(()=>{});
      // Old hosted mine/bookmark endpoints omit interactions. Hydrate with bounded concurrency.
      const pending=source==='all'?[]:raw.filter((row:any)=>(source!=='mine'||!row.status||row.status==='approved')&&needsForumDetails(row));
      let index=0;const worker=async()=>{while(index<pending.length&&session===sessionRevision()&&this._visible&&token===this._feedSeq){const row=pending[index++];try{const detail=await api(community+'/publications/'+encodeURIComponent(row.id));if(session!==sessionRevision())return;const hydrated=visible({...row,...detail});if(token!==this._feedSeq||!this._visible)return;this.setData({remotePosts:this.data.remotePosts.map((item:any)=>item.id===row.id?hydrated:item)});}catch{/* Keep readable list content; unknown counts are not fabricated. */}}};
      await Promise.all(Array.from({length:Math.min(3,pending.length)},worker));
    }catch(error){if(token===this._feedSeq&&this._visible&&session===sessionRevision())this.setData({error:errorText(error)});}finally{if(token===this._feedSeq&&this._visible)this.setData({feedLoading:false});}
  },
  feedScroll(event:WechatMiniprogram.CustomEvent<{scrollTop:number}>){this.data.feedScrollTop=event.detail.scrollTop;},
  _reactionTimer:0 as unknown as ReturnType<typeof setTimeout>,
  composePhotoLoaded(event:WechatMiniprogram.CustomEvent<{width:number;height:number}>){
    const {id,path}=event.currentTarget.dataset,{width,height}=event.detail;if(!this._visible||this.data.view!=='compose'||!this.data.attachments.some(item=>item.id===id&&item.path===path)||![width,height].every(n=>Number.isFinite(n)&&n>0))return;
    const old=this._composeSizes[id];if(old?.path===path&&old.width===width&&old.height===height){if(this.data.activeAttachment===id)this.fitComposePhoto();return;}this._composeSizes[id]={path,width,height};if(this.data.activeAttachment===id)this.fitComposePhoto();
  },
  fitComposePhoto(){
    const id=this.data.activeAttachment,item=this.data.attachments.find(item=>item.id===id),size=this._composeSizes[id],generation=++this._composeMeasureGeneration;
    if(!item||this.data.view!=='compose'||!this._visible)return;
    if(!size||item.path!==size.path){
      if(!item.path||typeof wx.getImageInfo!=='function')return;
      const path=item.path;
      wx.getImageInfo({src:path,success:({width,height})=>{
        if(this._composeMeasureGeneration!==generation||!this._visible||this.data.activeAttachment!==id||
          this.data.image!==path||!(width>0&&height>0))return;
        this._composeSizes[id]={path,width,height};this.fitComposePhoto();
      },fail:()=>{}});
      return;
    }
    const apply=(width:number)=>{if(generation!==this._composeMeasureGeneration||!this._visible||this.data.activeAttachment!==id||this.data.image!==size.path||!Number.isFinite(width)||width<=0)return;const height=composePhotoHeight(width,size.height,size.width,box.height);if(height!==null&&Math.abs(height-this.data.composeMediaHeight)>.5)this.setData({composeMediaHeight:height});};
    const box=layout(true),width=this.data.forumSplit?(Math.min(box.width,1180)-60)*1.15/2.15:Math.min(box.width,1180)-32;apply(width);
    if(wx.nextTick&&wx.createSelectorQuery)wx.nextTick(()=>{if(generation===this._composeMeasureGeneration&&this._visible)wx.createSelectorQuery().in(this).select('.compose-media-stage').boundingClientRect(rect=>{if(rect&&!Array.isArray(rect))apply(rect.width);}).exec();});
  },
  composeMediaChange(e:WechatMiniprogram.CustomEvent<{current:number;source?:string}>){const index=Number(e.detail.current);if(this.data.view==='compose'&&this._visible&&e.detail.source!==''&&index!==this.data.composeMediaIndex&&Number.isInteger(index)&&this.data.attachments[index])this.selectComposeAttachment(this.data.attachments[index].id);},
  switchFeed(event:WechatMiniprogram.TouchEvent){const tab=String(event.currentTarget.dataset.tab),index=this.data.feedTabs.findIndex(item=>item.id===tab);if(index<0||tab===this.data.feedTab)return;
    this.setData({feedIndicatorStyle:elasticDestination(this,'feedIndicatorStyle',this.data.feedTabIndex,index,3)});
    feedCache(this).set(this.data.feedTab,{posts:this.data.remotePosts,more:this.data.more,total:this.data.feedTotal,top:this.data.feedScrollTop});const cached=feedCache(this).get(tab);this._feedSeq++;
    this.setData({feedReady:false,feedTab:tab,feedTabIndex:index,remotePosts:cached?.posts.map(row=>({...row,...forumPost(knownForumPost(row)),reactionMotion:''}))||[],feedTotal:cached?.total||0,more:cached?.more||false,feedScrollTop:cached?.top||0,feedLoading:false,error:''});void this.loadFeed(false,true);
  },
  editPost(event:WechatMiniprogram.TouchEvent){
    const id=String(event.currentTarget.dataset.id);
    if(this.data.remotePosts.some((post:any)=>post.id===id&&post.canEditPost))navigate({url:'/field/post-edit/index?id='+encodeURIComponent(id)});
  },
  openPostPoll(event:WechatMiniprogram.TouchEvent){const id=String(event.currentTarget.dataset.id);navigate({url:'/field/hub/index?screen=record&poll=1&id='+encodeURIComponent(id)});},
  refreshFeed(){void this.loadFeed(false,true);},nextPage(){void this.loadFeed(true);},
  patchPost(id:string,patch:Record<string,unknown>){
    patchForumPost(id,patch);const project=(row:any)=>row.id===id?{...row,...forumPost(knownForumPost({...row,...patch})),...patch}:row;
    for(const cache of feedCache(this).values())cache.posts=cache.posts.map(project);
    if(this._visible)this.setData({remotePosts:this.data.remotePosts.map(project)});
  },
  async react(event:WechatMiniprogram.TouchEvent){
    const id=String(event.currentTarget.dataset.id),kind=String(event.currentTarget.dataset.kind),post=this.data.remotePosts.find((row:any)=>row.id===id);
    const activeReactions=reactions(this);
    if(!post||!['like','bookmark'].includes(kind)||activeReactions.has(id+':'+kind))return;
    const lock=id+':'+kind,pending=kind==='like'?'likePending':'bookmarkPending';activeReactions.add(lock);this.patchPost(id,{[pending]:true,reactionMotion:kind});clearTimeout(this._reactionTimer);this._reactionTimer=setTimeout(()=>{if(this._visible)this.setData({remotePosts:this.data.remotePosts.map(row=>({...row,reactionMotion:''}))});},560);
    const active=kind==='like'?post.liked:post.favorited,revision=sessionRevision();
    try{const base=community+'/publications/'+id;const result=await api(base+(active?'/reactions/':'/')+kind,active?'DELETE':'PUT');
      if(revision!==sessionRevision())return;
      const knownLikes=Number.isInteger(result.likes)?result.likes:post.hasLikes?post.likes+(result.active?1:-1):undefined,patch=patchForumReaction(id,kind,!!result.active,knownLikes);
      this.patchPost(id,{...patch,...(kind==='like'?{liked:!!result.active,hasLikes:post.hasLikes||Number.isInteger(result.likes)}:{favorited:!!result.active})});
      if(this._visible)this.setData({error:''});
    }catch(error){if(this._visible)this.setData({error:errorText(error)});}finally{activeReactions.delete(lock);this.patchPost(id,{[pending]:false});}
  },
  openLibrary(){hub('library');},
  holdSheet(){},
  section(event:WechatMiniprogram.TouchEvent){
    const {id,screen}=event.currentTarget.dataset;
    if(screen==='record'&&this.data.feedTab==='mine'&&this.data.remotePosts.some((row:any)=>row.id===id&&row.restricted)){
      wx.showToast({title:'帖子尚未公开',icon:'none'});return;
    }
    hub(event.currentTarget.dataset.screen,event.currentTarget.dataset.id||'');},
  ensureDraft(){if(!this.data.draftId){const draft=newPostDraft();this._draftCreatedAt=draft.createdAt||'';this.setData({draftId:draft.id!});}return this.data.draftId;},
  draftInput():PostDraft {return {version:2,id:this.ensureDraft(),...(this._draftCreatedAt?{createdAt:this._draftCreatedAt}:{}),title:this.data.title,body:this.data.body,images:this.data.attachments,activeAttachment:this.data.activeAttachment,writing:{purpose:this.data.writingPurpose,instructions:this.data.writingInstructions,includeImage:this.data.writingIncludeImage,imageIds:[...this.data.writingPhotoIds]}};},
  cacheCurrentDraft(){clearTimeout(this._draftTimer);if(!this._draftDirty||this.data.view!=='compose')return;try{cachePostDraft(this.draftInput());if(this.data.draftStatus==='本机恢复记录未保存')this.setData({error:'',draftStatus:'更改待保存'});}catch{this.setData({draftStatus:'本机恢复记录未保存',error:'存储空间不足，请清理后重试。'});}},
  draftChanged(){if(this.data.view!=='compose'||this._restoringDraft)return;this._draftDirty=true;this._draftRevision++;this.cacheCurrentDraft();if(this.data.draftStatus!=='本机恢复记录未保存'&&this.data.draftStatus!=='更改待保存')this.setData({draftStatus:'更改待保存'});this._draftTimer=setTimeout(()=>{void this.persistPostDraft(true);},900);},
  async upgradeDraftCovers(){
    if(this._draftUpgrade||this.data.view!=='drafts'||!this._visible)return;this._draftUpgrade=true;this._draftUpgradeTried ||= new Set();
    try{const documents=readJournals();for(const draft of readPostDrafts())for(const image of draft.images){
      if(!this._visible||this.data.view!=='drafts')return;
      const source=documents.find(item=>item.id===image.journalId),stamp=draft.id+'|'+image.id+'|'+image.path;
      if(image.kind!=='journal'||image.journalRenderer===JOURNAL_CAPTURE||!source||this._draftUpgradeTried.has(stamp))continue;
      if(image.journalRenderer&&image.journalRenderer!=='bitmap-0439')continue;
      // Never guess which page an older, unversioned multi-page snapshot depicts.
      const pages=journalPages(source),number=image.journalPage??(pages.length===1?1:0);
      if(!Number.isInteger(number)||!pages[number-1])continue;
      if(image.journalCapturedAt?source.updatedAt!==image.journalCapturedAt:!(pages.length===1&&Date.parse(source.updatedAt)<=Date.parse(draft.createdAt||'')))continue;
      this._draftUpgradeTried.add(stamp);
      const path=await journalBitmap(this,'#post-journal-export',journalPageDocument(source,pages[number-1].id));
      try{
        if(this._visible&&this.data.view==='drafts'&&readJournals().some(d=>d.id===source.id&&d.updatedAt===source.updatedAt))
          await replacePostDraftCapture(draft.id!,image.id,image.path,path,image);
      }finally{discardJournalOutput(path);}
    }}catch{/* Keep the saved snapshot on source/canvas/storage failure. */}finally{this._draftUpgrade=false;if(this._visible&&this.data.view==='drafts'){
      try{
        const drafts=readPostDrafts();
        this.setData({draftRows:this.data.draftRows.map(row=>({...row,cover:drafts.find(item=>item.id===row.id)?.images.find(image=>image.path)?.path||row.cover}))});
      }catch{this.markDraftsUnavailable();}
    }}
  },
  refreshDrafts(){try{const rows=readPostDrafts().map(d=>({id:d.id!,title:d.title||'未命名帖子',excerpt:d.body.slice(0,100),date:journalDateTime(d.updatedAt),created:journalDateTime(d.createdAt),modified:journalDateTime(d.updatedAt),count:d.images.length,missing:d.missingMedia||0,cover:d.images.find(p=>p.path)?.path||''}));this.setData({draftReadFailed:false,draftRows:rows,draftIndex:Math.min(this.data.draftIndex,Math.max(0,rows.length-1)),draftCount:rows.length,latestDraftId:rows[0]?.id||'',latestDraftTitle:rows[0]?.title||''});if(this._visible&&this.data.view==='drafts')void this.upgradeDraftCovers();}catch{this.markDraftsUnavailable();}},
  markDraftsUnavailable(){
    // Never offer a stale card for deletion or report an empty collection on a failed read.
    this.setData({draftReadFailed:true,draftRows:[],draftIndex:0,draftCount:0,latestDraftId:'',latestDraftTitle:''});
  },
  beginPost(){
    if(sessionState()!=='active'){hub('account');return;}
    return this.compose();
  },
  async compose(){if(this._draftDirty&&!await this.persistPostDraft(true))return;this.stopPull();clearTimeout(this._draftTimer);this._composeGeneration++;this.clearWritingBrief();const d=newPostDraft();this._draftCreatedAt=d.createdAt||'';this._draftDirty=false;this.setData({view:'compose',clipStatus:'',feedScrollTop:0,composeMediaIndex:0,draftId:d.id!,draftStatus:'尚未保存',title:'',body:'',attachments:[],activeAttachment:'',activeMetadata:null,image:'',manualCamera:{},writingInstructions:'',writingPurpose:1,writingPhotoIds:[],writingPhotos:[],writingPhotoCount:0,writingIncludeImage:false,error:''});this.resizeFeed();resetPageScroll(this);},
  async openDrafts(){if(this._draftDirty&&!await this.persistPostDraft(true))return;this.stopPull();clearTimeout(this._draftTimer);this.closeWriting();this.setData({view:'drafts',error:''});this.refreshDrafts();this.resizeFeed();resetPageScroll(this);},
  draftDeckChange(event:WechatMiniprogram.CustomEvent<{current:number}>){const index=event.detail.current;if(Number.isInteger(index)&&index>=0&&index<this.data.draftRows.length)this.setData({draftIndex:index});},
  draftStep(event:WechatMiniprogram.TouchEvent){const index=this.data.draftIndex+Number(event.currentTarget.dataset.delta);if(index>=0&&index<this.data.draftRows.length)this.setData({draftIndex:index});},
  editDraft(e:WechatMiniprogram.TouchEvent){this.loadDraft(String(e.currentTarget.dataset.id));},
  resumeDraft(){if(this.data.latestDraftId)this.loadDraft(this.data.latestDraftId);},
  async removeDraft(e:WechatMiniprogram.TouchEvent){const id=String(e.currentTarget.dataset.id);if(!id)return;showAppModal({title:'删除这份草稿？',content:'仅删除草稿，不影响相册原照片。',success:async reply=>{if(!reply.confirm)return;try{await deletePostDraft(id);if(this.data.draftId===id){clearTimeout(this._draftTimer);this._draftDirty=false;this.setData({draftId:'',title:'',body:'',attachments:[],image:'',writingPhotoIds:[],writingIncludeImage:false});}this.refreshDrafts();}catch(error){this.setData({error:errorText(error)});}}});},
  clearWritingBrief(){this._writingJob?.cancel();this._writingJob=null;this._writingContext='';this._writingBrief=null;this.setData({writingBusy:false,writingSuggestion:null,writingSummary:'',writingError:''});},
  change(e:WechatMiniprogram.CustomEvent<{value:string}>){const key=String(e.currentTarget.dataset.key);if(['title','body'].includes(key)){this.setData({[key]:e.detail.value});this.clearWritingBrief();this.draftChanged();}},
  setImages(attachments:PostImage[],active?:string){
    active=active||this.data.activeAttachment;
    checkPostImages(attachments);for(const id of Object.keys(this._composeSizes))if(!attachments.some(item=>item.id===id&&item.path===this._composeSizes[id].path))delete this._composeSizes[id];const selected=attachments.find(item=>item.id===active)||attachments[0];
    const writingPhotoIds=this.data.writingPhotoIds.filter(id=>attachments.some(p=>p.id===id));this.setData({attachments,composeMediaIndex:Math.max(0,attachments.findIndex(item=>item.id===selected?.id)),activeAttachment:selected?.id||'',activeKind:selected?.kind||'photo',activeMetadata:selected?.fileMetadata||null,image:selected?.path||'',manualCamera:selected?.manualCamera||{},writingPhotoIds,writingIncludeImage:writingPhotoIds.length>0});this.fitComposePhoto();this.clearWritingBrief();this.projectWritingPhotos();this.draftChanged();
  },
  readImageMetadata(images:PostImage[]){const generation=this._composeGeneration;
    for(const image of images.filter(item=>item.kind==='photo'&&item.path&&!item.fileMetadata))void readLocalPhotoMetadata(image.path).then(fileMetadata=>{
      if(generation!==this._composeGeneration||!this.data.attachments.some(item=>item.id===image.id))return;
      this.setData({attachments:this.data.attachments.map(item=>item.id===image.id?{...item,fileMetadata}:item),...(this.data.activeAttachment===image.id?{activeMetadata:fileMetadata}:{})});
    }).catch(()=>{if(generation===this._composeGeneration)this.setData({error:'照片参数读取失败。'});});
  },
  attach(){
    if(this.data.busy||this.data.picking)return;const remaining=POST_IMAGE_LIMIT-this.data.attachments.length;
    if(remaining<=0){this.setData({error:'最多添加9张照片或手帐成品。'});return;}
    const generation=this._composeGeneration;this.setData({picking:true,error:''});
    nativeCallbacks(wx.chooseImage,{count:remaining,sourceType:['album'],sizeType:['original'],success:async r=>{
      try{const files=await acceptPickedMedia(r.tempFilePaths.slice(0,remaining).map(path=>({path,kind:'photo' as const})),()=>generation===this._composeGeneration);
        if(generation!==this._composeGeneration||!files.length)return;
        const images=files.map((file,i)=>postImage(file.path,'photo','照片 '+(this.data.attachments.length+i+1)));
        this.setImages([...this.data.attachments,...images],images[0]?.id);this.readImageMetadata(images);
      }catch{if(generation===this._composeGeneration)this.setData({error:'照片验证失败。'});}
      finally{if(generation===this._composeGeneration)this.setData({picking:false});}
    },fail:error=>{if(generation===this._composeGeneration){this.setData({picking:false});if(!/cancel/i.test(error.errMsg))this.setData({error:'照片选择失败。'});}}},'media-picker');
  },
  selectComposeAttachment(id:string){const index=this.data.attachments.findIndex(item=>item.id===id),item=this.data.attachments[index];if(!item)return;this.setData({composeMediaIndex:index,activeAttachment:id,activeKind:item.kind,image:item.path,manualCamera:item.manualCamera,activeMetadata:item.fileMetadata||null});this.fitComposePhoto();this.clearWritingBrief();this.draftChanged();},
  previewAttachment(event:WechatMiniprogram.TouchEvent){const id=String(event.currentTarget.dataset.id),item=this.data.attachments.find(image=>image.id===id);if(!item?.path)return;this.selectComposeAttachment(id);previewMedia(this.data.attachments.map(image=>image.path).filter(Boolean),item.path);},
  attachmentDetails(event:WechatMiniprogram.TouchEvent){this.selectComposeAttachment(String(event.currentTarget.dataset.id));},
  moveAttachment(event:WechatMiniprogram.TouchEvent){if(this.data.busy||this.data.picking)return;const id=String(event.currentTarget.dataset.id),delta=Number(event.currentTarget.dataset.delta),items=this.data.attachments.slice(),index=items.findIndex(item=>item.id===id),to=index+delta;if(![-1,1].includes(delta)||index<0||to<0||to>=items.length)return;const item=items.splice(index,1)[0];items.splice(to,0,item);this.setImages(items,id);},
  removeAttachment(event:WechatMiniprogram.TouchEvent){if(this.data.busy)return;this.setImages(this.data.attachments.filter(item=>item.id!==String(event.currentTarget.dataset.id)));},
  holdPhoto(){},
  feedPhotoLoaded(e:WechatMiniprogram.CustomEvent<{width:number;height:number;src:string}>){
    const {id,url}=e.currentTarget.dataset,{src,width,height}=e.detail;
    const index=this.data.remotePosts.findIndex(row=>row.id===id&&row.gallery?.[0]?.image===url);
    if(!this._visible||index<0||url!==src||!(width>0&&height>0))return;
    const box=layout(false),w=Math.min(box.width,760)-60;
    const flipHeight=Math.round(Math.max(148,Math.min(w*height/width,Math.max(180,box.height*.64))));
    if(this.data.remotePosts[index].flipHeight!==flipHeight)this.setData({['remotePosts['+index+'].flipHeight']:flipHeight});
  },
  authorPage(e:WechatMiniprogram.TouchEvent){
    const post=this.data.remotePosts.find(row=>row.id===e.currentTarget.dataset.id);
    if(!post?.memberId||post.anonymous||post.publicName==='匿名鸟友')return;
    if(sessionState()==='active'){hub('member',post.memberId);return;}
    void showAppModal({title:post.publicName,content:post.publicBio||'这篇帖子仅展示昵称。登录后可查看这位鸟友的公开主页。',showCancel:false,confirmText:'知道了'});
  },
  previewPost(event:WechatMiniprogram.TouchEvent){const post=this.data.remotePosts.find((item:any)=>item.id===String(event.currentTarget.dataset.id));const urls=post?.gallery?.map((item:any)=>item.image).filter(Boolean)||[];const index=Number(event.currentTarget.dataset.index)||0,current=post?.gallery?.[index]?.image;if(post?.gallery?.[index]?.kind==='journal'){wx.navigateTo({url:'/journal/shared/index?publication='+encodeURIComponent(post.id)+'&index='+index});return;}if(current)previewMedia(urls,current);},
  chooseJournals(){if(this.data.busy||this.data.picking)return;try{this._journalDocuments=readJournals();const attached=new Set(this.data.attachments.filter(item=>item.kind==='journal').map(item=>item.journalId+'#'+(item.journalPage||1)));
    const journalChoices=this._journalDocuments.reduce<typeof this.data.journalChoices>((list,book,bi)=>{
      const pages=journalPages(book);
      return list.concat(pages.map((page,i)=>({id:pages.length===1?book.id:'page-'+bi+'-'+i,bookId:book.id,pageId:page.id,number:i+1,
        title:(pages.length===1?book.title:'第 '+(i+1)+' 页 · '+book.title),cover:page.elements.find(e=>e.type==='photo')?.src||'',selected:false}))
        .filter(row=>!attached.has(book.id+'#'+row.number)));
    },[]);
    this.setData({journalPicker:true,journalChosen:0,journalChoices,error:'',openedBooks:[],journalGroups:groupPages(this._journalDocuments,journalChoices,[])});
  }catch(error){this.setData({error:errorText(error)});}},
  closeJournals(){if(this.data.journalPicker&&this.data.busy)this._composeGeneration++;this.setData({journalPicker:false,busy:false});},
  openBookPages(event:WechatMiniprogram.TouchEvent){
    if(this.data.busy)return;
    const id=String(event.currentTarget.dataset.id),before=this.data.openedBooks;
    const openedBooks=before.includes(id)?before.filter(x=>x!==id):[...before,id];
    this.setData({openedBooks,journalGroups:groupPages(this._journalDocuments,this.data.journalChoices,openedBooks)});
  },
  updateBookChoices(journalChoices:PageChoice[]){
    this.setData({journalChoices,journalGroups:groupPages(this._journalDocuments,journalChoices,this.data.openedBooks),journalChosen:journalChoices.filter(row=>row.selected).length,error:''});
  },
  toggleJournal(event:WechatMiniprogram.TouchEvent){if(this.data.busy)return;const id=String(event.currentTarget.dataset.id),item=this.data.journalChoices.find(row=>row.id===id);if(!item||item.attached)return;
    const remaining=Math.min(POST_JOURNAL_LIMIT-this.data.attachments.filter(row=>row.kind==='journal').length,POST_IMAGE_LIMIT-this.data.attachments.length);
    if(!item.selected&&this.data.journalChosen>=remaining){this.setData({error:'最多 3 页手帐，与照片合计不超过 9 张。'});return;}
    const journalChoices=this.data.journalChoices.map(row=>row.id===id?{...row,selected:!row.selected}:row);this.updateBookChoices(journalChoices);
  },
  async addJournals(){if(this.data.busy||!this.data.journalChosen)return;const generation=this._composeGeneration;this.setData({busy:true,error:''});
    try{for(const choice of this.data.journalChoices.filter(item=>item.selected)){
      const document=this._journalDocuments.find(item=>item.id===(choice.bookId||choice.id));if(!document)continue;
      const path=await journalBitmap(this,'#post-journal-export',choice.pageId?journalPageDocument(document,choice.pageId):journalFirstPage(document));
      if(generation!==this._composeGeneration){discardJournalOutput(path);return;}this._postRenders=[...this._postRenders,path];this.setImages([...this.data.attachments,{...postImage(path,'journal',choice.title,document.id),journalPage:choice.number||1,journalCapturedAt:document.updatedAt,journalRenderer:JOURNAL_CAPTURE}]);this.updateBookChoices(this.data.journalChoices.map(item=>item.id===choice.id?{...item,attached:true,selected:false}:item));
    }this.setData({journalPicker:false,journalChosen:0});
    }catch(error){if(generation===this._composeGeneration)this.setData({error:errorText(error)});}finally{if(generation===this._composeGeneration)this.setData({busy:false});}
  },
  openWriting(){if(this.data.view!=='compose'||this.data.busy)return;this.ensureDraft();this.clearWritingBrief();this.projectWritingPhotos();this.setData({writingOpen:true,writingPurposeOpen:false,writingHistoryNotice:''});},
  closeWriting(){this.selectComponent?.('#post-speech')?.stopWork?.();this.clearWritingBrief();this.setData({writingOpen:false,writingHistoryOpen:false,writingPurposeOpen:false});},
  toggleWritingVoice(){this.setData({writingVoice:!this.data.writingVoice});},
  confirmWritingSpeech(event:WechatMiniprogram.CustomEvent<{text:string;id:string}>){
    if(!this.data.writingOpen||!this._visible||event.detail.id===this.data.writingSpeechApplied)return;const writingInstructions=[this.data.writingInstructions.trim(),event.detail.text].filter(Boolean).join('\n');
    if(writingInstructions.length>1200){this.setData({writingError:'写作要求最多1200字，请缩短后重试。'});return;}
    this.clearWritingBrief();this.setData({writingInstructions,writingSpeechApplied:event.detail.id});this.draftChanged();
  },
  openWritingPurpose(){if(this.data.writingOpen&&!this.data.writingBusy)this.setData({writingPurposeOpen:true});},
  closeWritingPurpose(){this.setData({writingPurposeOpen:false});},
  writingPurpose(e:WechatMiniprogram.CustomEvent<{value:string}>){if(!this.data.writingOpen||!this.data.writingPurposeOpen||this.data.writingBusy)return;const purpose=Number(e.detail.value);if(Number.isInteger(purpose)&&purpose>=0&&purpose<POST_WRITING_PURPOSES.length){this.setData({writingPurpose:purpose,writingPurposeOpen:false});this.clearWritingBrief();this.draftChanged();}},
  writingInstructions(e:WechatMiniprogram.CustomEvent<{value:string}>){this.setData({writingInstructions:e.detail.value});this.clearWritingBrief();this.draftChanged();},
  projectWritingPhotos(){
    const d=this.data;
    const items=d.attachments.length?d.attachments:d.image?[{id:'post-photo',kind:'photo',path:d.image}]:[];
    const writingPhotos=items.map((p,i)=>({id:p.id,path:p.path,label:(p.kind==='journal'?('journalPage' in p&&Number(p.journalPage)>1?'手帐第'+p.journalPage+'页 · ':'手帐首页 '):'照片 ')+(i+1),
      selected:d.writingPhotoIds.includes(p.id)||(p.id==='post-photo'&&d.writingIncludeImage)})).filter(p=>p.path);
    this.setData({writingPhotos,writingPhotoCount:writingPhotos.filter(p=>p.selected).length});
  },
  writingImage(e?:WechatMiniprogram.TouchEvent){const id=String(e?.currentTarget?.dataset?.id||this.data.activeAttachment||'post-photo'),ids=this.data.writingPhotoIds.includes(id)?this.data.writingPhotoIds.filter(p=>p!==id):[...this.data.writingPhotoIds,id];this.setData({writingPhotoIds:ids,writingIncludeImage:ids.length>0});this.clearWritingBrief();this.projectWritingPhotos();this.draftChanged();},
  writingImagesAll(){const ids=(this.data.writingPhotoIds.length||this.data.writingPhotoCount)?[]:this.data.writingPhotos.slice(0,4).map(p=>p.id);this.setData({writingPhotoIds:ids,writingIncludeImage:ids.length>0});this.clearWritingBrief();this.projectWritingPhotos();this.draftChanged();},
  async prepareWithCover(){
    const d=this.data, item=d.attachments[d.composeMediaIndex]||d.attachments.find(a=>a.id===d.activeAttachment)||d.attachments[0];
    if(!this._visible||!d.writingOpen||d.writingBusy||d.writingPhotoCount)return;
    if(!item?.path){this.setData({writingError:'当前素材不可用，请返回帖子重新添加或改选其他素材。'});return;}
    this.setData({writingPhotoIds:[item.id],writingIncludeImage:true});
    this.clearWritingBrief();this.projectWritingPhotos();this.draftChanged();
    await this.prepareWriting();
  },
  async prepareWriting(){
    if(this.data.writingBusy||!this._visible||!this.data.writingOpen||this.data.view!=='compose')return;
    try{
      this.ensureDraft();this.projectWritingPhotos();
      const d=this.data,pictures=d.writingPhotos.filter(p=>p.selected).map(({id,path,label})=>({id,path,label}));
      const legacy=!d.attachments.length&&!d.writingPhotoIds.length&&d.writingIncludeImage&&!!d.image;
      if((!legacy&&d.writingPhotoIds.length!==pictures.length)||(d.writingIncludeImage&&!pictures.length))throw new Error('所选素材已变化，请清空选择后重新勾选，或返回帖子重新添加。');
      const brief=postWritingBrief({title:d.title,body:d.body,instructions:d.writingInstructions,purpose:d.writingPurpose,image:d.image,includeImage:d.writingIncludeImage,pictures});
      this._writingBrief=brief;
      const covers=pictures.filter(p=>p.label.startsWith('手帐')).length;
      const scope=[pictures.length>covers?(pictures.length-covers)+' 张照片':'',covers?covers+(pictures.some(p=>p.label.startsWith('手帐第'))?' 张手帐页':' 份手帐首页'):''].filter(Boolean).join('、')||'仅文字';
      this.setData({writingSummary:'本次参考 · '+scope,writingError:''});
      const context=this.writingContext(),request={version:1 as const,requestId:'post-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),purpose:'论坛：'+brief.purpose,
        prompt:JSON.stringify({title:brief.title,body:brief.body,instructions:brief.instructions,evidenceMode:brief.evidenceMode,rules:brief.rules}),maxChars:600,
        images:brief.pictures.map(p=>({...p,label:p.label.startsWith('手帐')?'手帐中的观察照片和文字':'实拍照片'}))};
      const job=startJournalAi(request,journalAiAvailable()?undefined:teamWritingTransport(this));this._writingJob=job;this._writingContext=context;this.setData({writingBusy:true,writingSuggestion:null});
      try{const result=await job.result;
        const suggestion=request.images.length&&brief.purpose!==POST_WRITING_PURPOSES[0]&&!brief.body.trim()&&!brief.title.trim()
          ?{...result,title:forumProse(result.title),body:forumProse(result.body)}:result;
        if(this._writingJob===job&&this.data.writingOpen&&this._writingContext===this.writingContext()){this.setData({writingSuggestion:suggestion,writingSummary:'本次已发送 · '+scope});try{rememberWriting('forum',this.data.draftId,request,suggestion);}catch{this.setData({writingHistoryNotice:'建议已生成，本机写作记录暂未保存。'});}}}
      catch(error){if(this._writingJob===job)this.setData({writingError:error instanceof JournalAiError&&error.code==='INVALID_OUTPUT'?'生成结果校验失败，请重试；若仍失败请反馈编号 '+request.requestId:errorText(error)});}
      finally{if(this._writingJob===job){this._writingJob=null;this.setData({writingBusy:false,...(this._writingContext!==this.writingContext()?{writingSuggestion:null,writingError:'内容或登录状态已变化，请重新生成。'}:{})});this.retirePostRenders();}}
    }catch(error){this.clearWritingBrief();this.setData({writingError:errorText(error)});}
  },
  editWritingSuggestion(e:WechatMiniprogram.CustomEvent<{value:string}>){const key=String(e.currentTarget.dataset.key);if(this.data.writingSuggestion&&['title','body'].includes(key))this.setData({writingSuggestion:{...this.data.writingSuggestion,[key]:e.detail.value},writingError:''});},
  applyWriting(){const suggestion=this.data.writingSuggestion;if(suggestion&&!suggestion.body.trim()){this.setData({writingError:'请保留有效的建议正文。'});return;}if(!suggestion||this._writingContext!==this.writingContext()){this.setData({writingError:'帖子已修改，请重新生成。'});return;}this.setData({title:suggestion.title,body:suggestion.body,writingOpen:false});this.clearWritingBrief();this.draftChanged();try{markWritingApplied('forum',this.data.draftId,suggestion.requestId);}catch{}},
  _hintTimer:0 as unknown as ReturnType<typeof setTimeout>,
  clearHint(){clearTimeout(this._hintTimer);if(this.data.composeHint)this.setData({composeHint:''});},
  showHint(text:string){
    this.clearHint();this.setData({composeHint:text});
    this._hintTimer=setTimeout(()=>{if(this._visible)this.setData({composeHint:''});},2800);
  },
  publish(){this.clearHint();if(this.data.busy||this.data.picking)return;if(!this.data.body.trim()){this.showHint('请写一点帖子内容再继续。');return;}
    if(this.data.attachments.some(item=>!item.path)){this.setData({error:'请重新添加未保留的照片，或移除占位卡后继续。'});return;}
    setCompose({originDraft:this.data.draftId,title:this.data.title,body:this.data.body,photo:this.data.image,manualCamera:this.data.manualCamera,attachments:this.data.attachments});hub('publish','compose');},
  async saveDraft(){await this.persistPostDraft(false);},
  retirePostRenders(){
    if(!this._postRenders.length||this._draftSave||this._writingJob||this.data.writingBusy||this.data.busy)return;
    // Only retire renders made by this composer after all readers have finished.
    let keep:Set<string>;
    try{keep=new Set([...postDraftMediaPaths(),...this.data.attachments.map(item=>item.path)]);}catch{return;}
    this._postRenders=this._postRenders.filter(path=>{if(keep.has(path))return true;discardJournalOutput(path);return false;});
  },
  async persistPostDraft(silent=true):Promise<boolean>{
    clearTimeout(this._draftTimer);if(this._draftSave){const ok=await this._draftSave;return ok&&this._draftDirty?this.persistPostDraft(silent):ok;}
    if(silent&&(!this._draftDirty||this.data.view!=='compose'))return true;if(this.data.picking)return false;
    const generation=this._composeGeneration,revision=this._draftRevision,input=this.draftInput();this.cacheCurrentDraft();if(!silent)this.setData({busy:true});this.setData({draftStatus:'正在保存'});
    this._draftSave=(async()=>{try{const saved=await savePostDraft(input);if(generation!==this._composeGeneration)return true;
      const attachments=this.data.attachments.map(current=>{const original=input.images.find(p=>p.id===current.id),durable=saved.images.find(p=>p.id===current.id);return original&&durable&&current.path===original.path?{...current,path:durable.path}:current;});
      for(const item of attachments){
        const measured=this._composeSizes[item.id],old=input.images.find(image=>image.id===item.id);
        if(measured&&measured.path===old?.path&&item.path&&item.path===saved.images.find(image=>image.id===item.id)?.path)measured.path=item.path;
      }
      // An unchanged file copied into draft storage is still the same evidence.
      // Never rebase a stale request after an edit, session change or replacement.
      const sameEvidence=this._writingContext&&this._writingContext===this.writingContext()&&saved.id===this.data.draftId
        &&attachments.every((item,i)=>item.path===this.data.attachments[i].path||(
          !!item.path&&input.images.some(p=>p.id===item.id&&p.kind===item.kind&&p.path===this.data.attachments[i].path)
        ));
      this.setData({attachments,draftId:saved.id||input.id||'',image:attachments.find(p=>p.id===this.data.activeAttachment)?.path||attachments[0]?.path||''});
      if(sameEvidence)this._writingContext=this.writingContext();
      this.fitComposePhoto();this.projectWritingPhotos();
      if(revision===this._draftRevision){this._draftDirty=false;this.setData({draftStatus:'已自动保存到本机'});}else{this.cacheCurrentDraft();this.setData({draftStatus:'更改待保存'});}
      this.refreshDrafts();if(!silent)wx.showToast({title:revision===this._draftRevision?'草稿已保存到本机':'已保存开始时的版本',icon:'success'});return true;
    }catch(error){if(generation===this._composeGeneration)this.setData({draftStatus:'完整草稿未保存',error:errorText(error)});return false;}finally{if(!silent&&generation===this._composeGeneration)this.setData({busy:false});}})();
    const ok=await this._draftSave;this._draftSave=null;if(ok)this.retirePostRenders();if(ok&&this._draftDirty&&this._visible)this._draftTimer=setTimeout(()=>{void this.persistPostDraft(true);},900);return ok;
  },
  loadDraft(id?:string){if(this.data.busy)return;try{const d=readPostDraft(id);if(d){this.stopPull();clearTimeout(this._draftTimer);this._composeGeneration++;this._draftCreatedAt=d.createdAt||'';this._draftDirty=false;this.setData({view:'compose',clipStatus:'',feedScrollTop:0,composeMediaIndex:0,draftId:d.id||'legacy-post-draft',title:d.title,body:d.body,writingOpen:false,writingHistoryOpen:false,writingPurposeOpen:false,draftStatus:d.missingMedia?'文字已恢复，照片待重选':'已保存在本机'});this._restoringDraft=true;this.setImages(d.images,d.activeAttachment);this._restoringDraft=false;this.readImageMetadata(d.images);const ids=d.writing.imageIds||((d.writing.includeImage&&this.data.activeAttachment)?[this.data.activeAttachment]:[]);this._draftDirty=false;clearTimeout(this._draftTimer);this.setData({writingPurpose:Number.isInteger(d.writing?.purpose)&&POST_WRITING_PURPOSES[d.writing.purpose]?d.writing.purpose:1,writingInstructions:d.writing.instructions||'',writingPhotoIds:ids,writingIncludeImage:ids.length>0,error:d.missingMedia?'文字与参数已恢复，请重新添加未保留的照片。':''});this.projectWritingPhotos();this.resizeFeed();resetPageScroll(this);}else wx.showToast({title:'还没有草稿',icon:'none'});}catch(error){this._restoringDraft=false;this.setData({error:errorText(error)});}},
  openWritingHistory(){if(!this._visible||!this.data.writingOpen)return;this.ensureDraft();try{this._writingHistorySession=sessionRevision();this.setData({writingHistory:readWritingHistory('forum',this.data.draftId),writingHistoryOpen:true});}catch(error){this.setData({writingError:errorText(error)});}},
  closeWritingHistory(){this.setData({writingHistoryOpen:false});},
  restoreWritingHistory(e:WechatMiniprogram.TouchEvent){if(!this._visible||!this.data.writingOpen||!this.data.writingHistoryOpen||this._writingHistorySession!==sessionRevision())return;let record;try{record=readWritingHistory('forum',this.data.draftId).find(r=>r.id===e.currentTarget.dataset.id);}catch(error){this.setData({writingError:errorText(error)});return;}if(!record)return;this.clearWritingBrief();const ids=record.images.filter(p=>this.data.attachments.some(a=>a.id===p.id)).map(p=>p.id);this.setData({writingInstructions:writingInstructions(record.prompt),writingPhotoIds:ids,writingIncludeImage:ids.length>0,writingSuggestion:record.suggestion,writingHistoryOpen:false,writingHistoryNotice:'已载入历史建议，当前帖子尚未修改。'});this.projectWritingPhotos();this._writingContext=this.writingContext();this.draftChanged();},
  deleteWritingHistory(e:WechatMiniprogram.TouchEvent){try{deleteWritingRecord('forum',this.data.draftId,String(e.currentTarget.dataset.id));this.openWritingHistory();}catch(error){this.setData({writingError:errorText(error)});}},
  thumbnailFailed(e:WechatMiniprogram.TouchEvent){const id=String(e.currentTarget.dataset.id),url=String(e.currentTarget.dataset.url||''),key=id+'|'+url;if(!url||this._failedThumbnails?.has(key))return;(this._failedThumbnails||(this._failedThumbnails=new Set())).add(key);this.setData({remotePosts:this.data.remotePosts.map((post:any)=>post.id===id?{...post,image:post.image===url?'':post.image,gallery:post.gallery?.map((photo:any)=>photo.image===url?{...photo,image:''}:photo)}:post)});},
  async back(){this.clearHint();if(this.data.busy)return;if(this.data.journalPicker){this.closeJournals();return;}if(this.data.writingOpen){this.closeWriting();return;}if(this.data.view==='compose'&&this._draftDirty&&!await this.persistPostDraft(true))return;this._composeGeneration++;this.setData({view:'feed',error:'',picking:false});this.resizeFeed();resetPageScroll(this);void this.loadFeed();}
});
