import {finishFloatingNote} from '../../services/floating-note';
import {legacyAvailable,legacySelected,managedSpace,stageSignIn,switchLibrary,checkOwner,lockLocalSpace,switchingSpace,restartSpace} from '../../services/local-space';
import {pagePull,stopPagePull} from '../../services/page-pull';
import {takeJournalPage,JournalPageForward} from '../../services/journal-forward';
import {navigate} from '../../services/navigation';
import {takeBookForward} from '../../services/draft-navigation';
import {takeNoteForward} from '../services/note-sharing';
import {showAppModal,showAppActionSheet} from '../../services/app-dialogs';
import {releaseJournalFonts} from '../../services/journal-fonts';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {elasticDestination,elasticTabStyle,moveElasticTab,clearElasticTabs} from '../../services/elastic-tabs';
import {acknowledgeActivity,invalidateAttention,refreshAttention,watchAttention} from '../../services/notification-badges';
import {birdPortraits,classicPortraits,profilePortraits} from '../../services/profile-portraits';
import {readIdentity} from '../../services/birder-identity';
import {choosePhoto} from '../../services/media';
import {layout,windowSafeInsets} from '../../services/layout';
import {keyboardBodyHeight,keyboardLayoutMethods} from '../../services/keyboard-layout';
import {messageClock} from '../../services/personal-layout';
import {messagingLayout,inboxGroupLayout,composerTextHeight,conversationTime,conversationPreview,messageSeparator} from '../services/messaging-layout';
import {api, community, hub, imageUrl, key, sessionState, sessionRevision, setSession, chatPhoto,chatThumbnail, uploadPhoto, Point} from '../../services/community';
import {chatReactions,ChatReaction,ChatQuote,QuoteDraft,reactionRows,forwardLabel,forwardIcon,messagePopover} from '../services/chat-ui';
import type {ObservationPhoto} from '../../services/observation-photo';
import {journalPages,journalPageDocument} from '../../services/journal-book';
import {readJournals} from '../../services/journal-model';
import {renderJournal} from '../../services/journal-render';
import {discardJournalOutput} from '../../services/journal-output-storage';
import {getCanvas,exportCanvas,deadline} from '../../services/canvas';
import {beginSheetDrag,moveSheetDrag,endSheetDrag,resetSheetDrag} from '../../services/sheet-gesture';
import {installAdaptiveSheets,stopAdaptiveSheets,fitAdaptiveSheets} from '../../services/adaptive-sheets';
import {ConversationKind,conversationPrefs,saveConversationPrefs,localInbox,localGroups,localActivity,inboxFingerprint,dismissActivity,restoreActivity,readPublicShare,publicShareBody,PublicShare} from '../../services/social-local';
import {beijingDateTime} from '../../services/observation-context';
import {businessOrigin,connectBusiness,authenticatedOwner,forgetConnection} from '../../services/vision-network';
import {loadPresentation} from '../../services/profile-showcase';

type Tap = WechatMiniprogram.TouchEvent;
type Input = WechatMiniprogram.CustomEvent<{value:string}>;
type Card = {id:string; nickname:string; handle:string; birdNumber?:string; avatar:string; frame?:string; bio:string};
type Friend = Card & {relationship:string};
type CardKind='media'|'observation'|'journal'|'location'|'post'|'publication'|'book';
const cardLabels={media:'媒体附件',book:'整本手帐',observation:'私人观察',journal:'手帐',location:'地图位置',post:'讨论帖',publication:'公开内容'};
type DraftCard={kind:CardKind;id?:string;media?:string;title?:string;latitude?:number;longitude?:number};
type SharedCard=DraftCard & {title:string;note?:string;date?:string;hasPhoto?:boolean;available?:boolean;contentType?:string;canForward?:boolean};
type ChatLine = {id:string; created:string; sender:string; body:string; nickname?:string;avatar?:string;frame?:string;system?:string;card?:SharedCard;reply?:ChatQuote;reactions?:ChatReaction[]};
const screens:Record<string,string> = {account:'鸟友号与隐私', friends:'我的鸟友',member:'鸟友主页',
  inbox:'鸟友与消息',chat:'鸟友私信',groups:'观鸟群聊',group:'观鸟群聊',forward:'转发给鸟友',blocked:'屏蔽名单'};
const defaults = {nickname:'',handle:'',avatar:'owl',bio:'',discoverable:false,dm:'friends',bookmarks:'private'};
const call = (path:string, method:'GET'|'POST'|'PUT'|'DELETE'='GET', body?:object) => api(community+path,method,body);
const encoded = encodeURIComponent;
const explain = (error:unknown) => error instanceof Error ? error.message : '请求失败，请重试。';
function portraitShortcuts(id:string){
  const birds=[birdPortraits[0],birdPortraits[1],birdPortraits[2],birdPortraits[5],birdPortraits[11]];
  const current=profilePortraits.find(item=>item.id===id);
  if(current&&!birds.some(item=>item.id===id))birds[4]=current;
  return birds;
}
function confirmAction(content:string){
  return new Promise<boolean>(resolve=>showAppModal({title:'确认操作',content,success:value=>resolve(value.confirm),fail:()=>resolve(false)}));
}
function merged(history:ChatLine[], incoming:ChatLine[]) {
  const byId=new Map<string,ChatLine>();
  for(const line of history.concat(incoming)) byId.set(line.id,line);
  return Array.from(byId.values()).sort((left,right)=>left.created<right.created?-1:left.created>right.created?1:left.id<right.id?-1:left.id>right.id?1:0)
    .map((line,index,all)=>({...line,cardLabel:line.card?forwardLabel(line.card):'',cardIcon:line.card?forwardIcon(line.card):'',reactionRows:reactionRows(line.reactions),timeLabel:beijingDateTime(line.created),clock:messageClock(line.created),day:beijingDateTime(line.created).slice(0,10),showDay:index===0||beijingDateTime(all[index-1].created).slice(0,10)!==beijingDateTime(line.created).slice(0,10),separator:messageSeparator(line.created,all[index-1]?.created),share:line.card?null:readPublicShare(line.body)}));
}

Page({
  _messageMenuGeneration:0,_tapId:'',_tapAt:0,_tapTimer:0 as ReturnType<typeof setTimeout>,_reactionTimer:0 as ReturnType<typeof setTimeout>,_reactionSequence:0,_reactionLocal:{} as Record<string,{revision:number;reactions:ChatReaction[]}>,_thumbGeneration:0,_thumbs:null as Map<string,ObservationPhoto>|null,_thumbFailures:null as Set<string>|null,
  sheetDragStart(event:Tap){beginSheetDrag(this,event);},sheetDragMove(event:Tap){moveSheetDrag(this,event);},sheetDragEnd(){endSheetDrag(this);},sheetDragCancel(){resetSheetDrag(this);},
  data:{...themeData(),forwardPage:null as JournalPageForward|null,chatKeyboard:false,unreadMessages:false,unreadActivity:false,chatFeatures:{replies:false,reactions:false,thumbnails:false,typedForwards:false},reactionChoices:chatReactions,replyTarget:null as QuoteDraft|null,messageMenuOpen:false,messageMenuMode:'actions',messageActionId:'',messageActionOwn:false,messageMenuStyle:'',messageMenuError:'',reactionBusy:'',reactionPulse:'',quoteFlash:'',cardThumbnails:{} as Record<string,string>,thumbnailErrors:{} as Record<string,boolean>,composerFocus:false,forwardTyped:false,forwardLabel:'公开内容',forwardPreview:'',...messagingLayout(390,650),groupSettingsTab:'info',settingsScrollTop:0,avatarCropOpen:false,avatarCropPath:'',groupAvatarBusy:false,groupAvatarError:'',inboxView:false,inboxSection:'groups',directFilter:'all',directIndicatorStyle:elasticTabStyle(0,0,3,true),friendListReady:false,filteredInbox:[] as any[],inboxGroupScroll:0,inboxDirectScroll:0,indexGroupScroll:0,indexDirectScroll:0,inboxGroupRows:3,inboxGroupSectionHeight:239,inboxGroupViewport:204,indexGroupRows:2,indexGroupSectionHeight:171,groupFade:true,directFade:true,indexGroupFade:true,indexDirectFade:true,composerLines:1,composerHeight:22,groupsCollapsed:false,groupQuery:'',creatingGroup:false,shownGroups:[] as any[],socialBottomInset:0,speechScrollTop:0,speechOpen:false,speechApplied:'',socialHeaderHeight:68,threadView:false,threadSplit:false,chatScrollTarget:'',messageViewportHeight:300,atLatest:true,indexError:'',inboxIndicatorStyle:elasticTabStyle(0,0,2,true),inboxTab:'messages',cardLabels,cardTools:false,pickKind:'' as CardKind|'',choices:[] as {id:string;bookId?:string;pageId?:string;title:string;summary?:string;thumb?:string}[],moreChoices:false,
    pendingCard:null as DraftCard|null,pendingTitle:'',openedCard:null as SharedCard|null,cardImage:'',imageError:'',openedId:'',
    reminderReady:false,reminderMuted:false,reminderAuthorized:false,reminderCredits:0,
    reminderTemplate:'',reminderArmed:false,reminderHint:'',memberTab:'posts',relationshipMenu:false,settingsOpen:false,sheetDragStyle:'',sheetHeights:{} as Record<string,number>,localError:'',showHidden:false,aliasDraft:'',memberQuery:'',visibleMembers:[] as Card[],prefs:{alias:'',pinned:false,quiet:false},forwardBook:null as {id:string;title:string}|null,forwardText:'',forwardTextTitle:'',forwardShare:null as PublicShare|null,forwardTarget:null as {id:string;name:string;kind:ConversationKind}|null,forwardReceipt:'',friendTab:'accepted',pageTitle:'社区账号',screen:'account',id:'',self:'',active:false,ready:false,working:false,editing:false,error:'',
    logoutError:false,hasOriginals:false,usingOriginals:false,registered:false,form:{...defaults},dmIndicator:elasticTabStyle(0,0,2,true),bookmarkIndicator:elasticTabStyle(0,0,3,true),account:null as (Card & typeof defaults)|null,
    portraitUpload:false,personalCrop:false,portraitDraft:'',portraitBase:'',portraitsOpen:false,birdAvatarsEnabled:false,portraitSample:'',quickPortraits:portraitShortcuts(defaults.avatar),
    birdPortraits,classicPortraits,visibilities:['private','friends','public'],
    visibilityNames:['仅自己','好友','公开'], term:'', searched:false, matches:[] as Card[],friends:[] as (Friend & {alias?:string})[],
    incoming:[] as Friend[],outgoing:[] as Friend[],accepted:[] as (Friend & {alias?:string})[],blocked:[] as Card[],
    inbox:[] as any[],activity:[] as any[],identifications:[] as any[],groups:[] as any[],invites:[] as any[],group:null as any,
    member:null as any, lines:[] as ChatLine[], earlier:false, text:'',groupName:'', invitees:[] as Friend[]},

  _avatarChoice:0,_avatarChoosing:false,_avatarBase:'',_avatarContext:'',
  _speechContext:'',_speechDraft:'',_draftThread:'',_indexRequest:0,_indexPending:false,_stickToLatest:true,
  _pageRequest:false,_pageMedia:'',
  _rawInbox:null as any[]|null,_rawActivity:null as any[]|null,_sessionSeen:0,_draftOwner:'',_draftRevision:0,_draftTimer:0,
  _reminderLoad:0,_rememberedConsent:false,_requestingConsent:false,
  _sharedPhoto:null as ObservationPhoto|null,_photoRequest:0,
  _composerFocused:false,_composerKeyboard:0,_timer:0,_coverTimer:0,_generation:0,_operation:0,_pending:false,_visible:false,_reference:'',_groupReference:'',_seen:'',
  onLoad(options:Record<string,string|undefined>){bindTheme(this,true);
    if(options.logoutError==='1')this.setData({logoutError:true});
    this._thumbs=new Map();this._thumbFailures=new Set();this._sessionSeen=sessionRevision();this._rawInbox=[];this._rawActivity=[];installAdaptiveSheets(this,()=>this.data.settingsOpen||this.data.portraitsOpen);
    this._openEdit=options.screen==='account' && options.edit==='1';
    const screen=options.screen && screens[options.screen]?options.screen:'account';
    this.setData({screen,id:options.id || '',pageTitle:screens[screen],friendTab:['accepted','incoming','outgoing'].includes(options.tab||'')?options.tab!:'accepted'});
    if(screen==='forward'&&options.page!==undefined){
      this._pageRequest=true;
      const page=!options.book&&!options.note&&!options.id&&takeJournalPage(options.page);
      if(page)this.setData({forwardPage:page,pageTitle:'发送单页手帐'});
      else this.setData({localError:'这次图片分享已结束，请返回手帐重新选择。'});
    }
    if(!this._pageRequest&&screen==='forward'&&options.book==='1'){const book=takeBookForward();if(book)this.setData({forwardBook:book,forwardLabel:'整本手帐'});else this.setData({localError:'这次共享已结束，请返回整本手帐重新选择。'});}
    if(!this._pageRequest&&screen==='forward'&&options.note==='1'){const note=takeNoteForward();if(note)this.setData({forwardText:note.body,forwardTextTitle:note.title});else this.setData({localError:'这次文字分享已结束，请返回原内容重新选择。'});}
    wx.setNavigationBarTitle({title:this.data.pageTitle});this.resizeSocial();
  },
  _openEdit:false,
  _attentionStop:null as (()=>void)|null,
  onShow(){this._leaving=false;bindTheme(this,true);this._attentionStop?.();this._attentionStop=watchAttention(value=>this.setData({unreadMessages:value.messages,unreadActivity:value.activity}));
    this.resizeSocial();clearInterval(this._timer);this._visible=true;
    this._rememberedConsent=false;
    if(sessionState()==='active')void this.start();
    else this.clearPrivate();
    if(['inbox','chat','group','groups','friends'].includes(this.data.screen)){
      this._timer=setInterval(()=>{if(this.data.registered && !this.data.working)void this.refresh();},10000);
    }
  },
  onHide(){stopPagePull(this);this.closeCard();this.saveDraft();this.stop();},
  releasePageForward(){
    if(this.data.forwardPage){discardJournalOutput(this.data.forwardPage.path);this.setData({forwardPage:null});}
    this._pageMedia='';
  },
  onUnload(){stopPagePull(this);clearTimeout(this._coverTimer);
    this.releasePageForward();
    releaseJournalFonts(this);unbindTheme(this);
    if(this._visible){this.closeCard();this.saveDraft();this.stop();}
    stopAdaptiveSheets(this);
  },
  stop(){clearElasticTabs(this);this._composerFocused=false;this._composerKeyboard=0;keyboardLayoutMethods.viewportReset.call(this);this._attentionStop?.();this._attentionStop=null;this.closeMessageMenu();this.releaseThumbnails();clearTimeout(this._tapTimer);clearTimeout(this._reactionTimer);const index=this.data.inboxTab==='activity'?1:0;this.setData({inboxIndicatorStyle:elasticTabStyle(index,index,2,true)});invalidateAttention();if(!this._avatarChoosing)this.cancelGroupAvatar(true);this.closeSpeech();this._indexRequest++;this._indexPending=false;clearTimeout(this._draftTimer);resetSheetDrag(this);this.setData({settingsOpen:false,portraitsOpen:false});this._visible=false;this._generation++;this._operation++;this._pending=false;clearInterval(this._timer);this.setData({working:false,reactionBusy:'',composerFocus:false});},
  onPullDownRefresh():Promise<void>{return pagePull(this,()=>this.start(),!this.data.settingsOpen&&!this.data.portraitsOpen&&!this.data.avatarCropOpen&&!this.data.editing&&!this.data.working);},
  clearPrivate(){this.releasePageForward();this.closeMessageMenu();this.releaseThumbnails();this._reactionLocal={};this._reactionSequence=0;this.setData({forwardBook:null,replyTarget:null,chatFeatures:{replies:false,reactions:false,thumbnails:false,typedForwards:false}});this.cancelGroupAvatar(true);this._avatarChoosing=false;this.closeSpeech();this._indexRequest++;this._indexPending=false;this._draftThread='';clearTimeout(this._draftTimer);this._draftOwner='';this._rawInbox=[];this._rawActivity=[];this._generation++;this._operation++;this._pending=false;this._reference='';this._groupReference='';this._seen='';
    this._reminderLoad++;this._rememberedConsent=false;
    this.setData({reminderReady:false,reminderMuted:false,reminderAuthorized:false,reminderCredits:0});
    this.closeCard();this.setData({pendingCard:null,pendingTitle:'',choices:[],pickKind:'',moreChoices:false,cardTools:false,reminderTemplate:'',reminderArmed:false,reminderHint:''});
    this.setData({portraitUpload:false,personalCrop:false,portraitDraft:'',portraitBase:'',portraitsOpen:false,birdAvatarsEnabled:false,portraitSample:'',quickPortraits:portraitShortcuts(defaults.avatar),
      active:false,ready:true,working:false,registered:false,self:'',account:null,editing:false,form:{...defaults},dmIndicator:elasticTabStyle(0,0,2,true),bookmarkIndicator:elasticTabStyle(0,0,3,true),
      friends:[],incoming:[],outgoing:[],accepted:[],matches:[],blocked:[],inbox:[],activity:[],identifications:[],groups:[],invites:[],
      settingsOpen:false,prefs:{alias:'',pinned:false,quiet:false},aliasDraft:'',memberQuery:'',showHidden:false,localError:'',forwardShare:null,forwardPreview:'',forwardBook:null as {id:string;title:string}|null,forwardText:'',forwardTextTitle:'',forwardTarget:null,forwardReceipt:'',threadView:false,threadSplit:false,inboxView:false,filteredInbox:[],shownGroups:[],friendListReady:false,directFilter:'all',directIndicatorStyle:elasticTabStyle(0,0,3,true),groupQuery:'',inboxGroupScroll:0,inboxDirectScroll:0,indexGroupScroll:0,indexDirectScroll:0,indexError:'',visibleMembers:[],member:null,memberTab:'posts',relationshipMenu:false,group:null,invitees:[],lines:[],earlier:false,text:'',groupName:'',term:'',searched:false,error:''});},
  async start(){
    if(this._sessionSeen!==sessionRevision()){this._sessionSeen=sessionRevision();this.clearPrivate();this.setData({ready:false});}
    if(sessionState()!=='active'){this.clearPrivate();return;}
    const generation=++this._generation,revision=sessionRevision();
    this._pending=false;this.setData({active:true,error:''});
    try{
      const account=await readIdentity(this.data.screen==='account');
      if(!this._visible||generation!==this._generation||revision!==sessionRevision()||sessionState()!=='active')return;
      checkOwner(account.id,businessOrigin());
      if(this.data.screen==='account'){
        try{this.setData({hasOriginals:legacyAvailable(),usingOriginals:legacySelected()});}
        catch{this.setData({hasOriginals:false,localError:'暂时无法核对旧版资料，请保留原件。'});}
      }
      const enabled=account.avatarSet==='birds-v1';
      this.setData({self:account.id,account:account.profile,registered:!!account.profile,ready:true,
        portraitUpload:account.portraitUpload===true,birdAvatarsEnabled:enabled,...(enabled&&this.data.portraitSample?
          {portraitSample:'',quickPortraits:portraitShortcuts(this.data.form.avatar)}:{})});this.resizeSocial();
      if(this._openEdit && account.profile){this._openEdit=false;this.edit();}
      if(account.profile){
        this.restoreDraft();
        if(['chat','group'].includes(this.data.screen))void this.loadReminder();
        await this.refresh();
      }
    }catch(error){if(this._visible&&generation===this._generation&&revision===sessionRevision())this.setData({error:explain(error),ready:true});}
  },
  async changeLibrary(){
    if(this.data.working||!this.data.hasOriginals||sessionState()!=='active')return;
    const revision=sessionRevision(),old=legacySelected();
    this.setData({working:true});
    try{
      const reply=await showAppModal({title:old?'切回账号资料库？':'打开旧版资料库？',
        content:old?'旧版资料仍保留在本机。重新打开后显示你在新版中保存的内容。':'请确认旧版手帐、笔记和观察记录都属于你。关联后只有当前鸟友号可打开旧版库，不能转给其他账号。两套资料分开保留，不会自动合并或上传。羽迹将重新打开。',
        confirmText:old?'切回新版':'确认关联',cancelText:'取消'});
      if(!reply.confirm||!this._visible||revision!==sessionRevision()||sessionState()!=='active')return;
      // The cold token check verifies the account before the library can be bound.
      const connection=await connectBusiness(true);
      if(!this._visible||revision!==sessionRevision()||sessionState()!=='active')return;
      checkOwner(this.data.self,connection.origin);
      if(!finishFloatingNote())throw Error('请先保存浮动笔记。');
      switchLibrary();forgetConnection();this.clearPrivate();restartSpace();
    }catch{this.setData({localError:'切换未完成。请检查网络、笔记和本机空间，原件仍保留。'});}
    finally{this.setData({working:false});}
  },
  async login(){if(this.data.working)return;
    if(switchingSpace()){restartSpace();return;}
    this.setData({working:true,error:''});
    const revision=sessionRevision();
    try{const connection=await connectBusiness(true,true);
      if(!this._visible||revision!==sessionRevision())return;
      const id=managedSpace()?await authenticatedOwner(connection):'';
      if(!this._visible||revision!==sessionRevision())return;
      try{
        if(managedSpace()){
          if(connection.origin!==businessOrigin())throw Error();
          stageSignIn(id,connection.origin);
        }
        setSession(true);
        if(managedSpace()){lockLocalSpace();restartSpace();return;}
        if(sessionState()!=='active')throw Error();
      }catch{this.setData({error:'登录状态未能保存在本机。请检查微信存储空间后重试，切勿清除小程序数据。'});return;}
      await this.start();}
    catch(error){this.setData({error:explain(error)});}finally{this.setData({working:false});}},
  async logout(){
    if(this.data.working)return;
    const before=sessionRevision();
    if(!await confirmAction('退出后将重新打开羽迹并隐藏本机资料。再次登录同一鸟友号可查看。手机相册和已导出的文件仍保留。'))return;
    if(this.data.working||!this._visible||before!==sessionRevision())return;
    if(!finishFloatingNote()){this.setData({localError:'浮动笔记尚未保存，请先保存再退出。'});return;}
    try{setSession(false);this.clearPrivate();if(managedSpace())restartSpace();}
    catch{
      this.clearPrivate();
      if(managedSpace()){
        try{wx.reLaunch({url:'/field/social/index?screen=account&logoutError=1'});}catch{/* Already locked. */}
      }
      this.setData({error:'当前会话已关闭，但退出状态未能保存。请检查微信存储空间，重新打开后确认账号状态。'});
    }
  },
  openStudio(){navigate({url:'/field/studio/index'});},
  openPortraits(){
    if(!this._visible||!this.data.active||this.data.working||this.data.portraitsOpen||
      this._sessionSeen!==sessionRevision()||(this.data.registered&&!this.data.editing))return;
    wx.hideKeyboard?.({fail:()=>{}});
    resetSheetDrag(this);
    this.setData({portraitsOpen:true});
  },
  closePortraits(){
    if(!this.data.portraitsOpen)return;
    resetSheetDrag(this);
    this.setData({portraitsOpen:false});
  },
  choosePortrait(event:Tap){
    const {value,source}=event.currentTarget.dataset;
    if(!this._visible||!this.data.active||this.data.working||(this.data.registered&&!this.data.editing)||
      source!==(this.data.portraitsOpen?'picker':'quick')||this._sessionSeen!==sessionRevision())return;
    const selected=profilePortraits.find(item=>item.id===value);
    if(!selected)return;
    const preview=!this.data.birdAvatarsEnabled&&birdPortraits.some(item=>item.id===value);
    // Never put a preview-only ID in the account form, even for an unrelated bio edit.
    this.setData({portraitSample:preview?selected.id:'',quickPortraits:portraitShortcuts(selected.id),
      ...(!preview?{portraitDraft:'',form:{...this.data.form,avatar:selected.id}}:{})});
    this.closePortraits();
  },
  edit(){
    clearElasticTabs(this);
    const dm=this.data.account?.dm==='everyone'?1:0;
    const visibility=this.data.visibilities.indexOf(this.data.account?.bookmarks||defaults.bookmarks);
    this.setData({portraitDraft:'',portraitBase:this.data.account?.avatar||'owl',editing:true,dmIndicator:elasticTabStyle(dm,dm,2,true),
      bookmarkIndicator:elasticTabStyle(visibility,visibility,3,true),portraitSample:'',quickPortraits:portraitShortcuts(this.data.account?.avatar||defaults.avatar),form:{...defaults,...this.data.account,handle:this.data.account?.birdNumber||this.data.account?.handle||''},error:''});},
  cancel(){this.closePortraits();this.setData({portraitDraft:'',editing:false,portraitSample:'',error:''});},
  formInput(event:Input){const field=String(event.currentTarget.dataset.field);this.setData({['form.'+field]:event.detail.value});},
  choice(event:Tap){
    const {field,value}=event.currentTarget.dataset;
    if(this.data.working||(field!=='dm'&&field!=='bookmarks'))return;
    const choices=field==='dm'?['friends','everyone']:this.data.visibilities;
    const key=field==='dm'?'dmIndicator':'bookmarkIndicator';
    const from=choices.indexOf(this.data.form[field as 'dm'|'bookmarks']),to=choices.indexOf(value);
    if(to<0||to===from)return;
    this.setData({['form.'+field]:value,[key]:elasticDestination(this,key,from,to,choices.length)});
  },
  toggleSearch(event:WechatMiniprogram.CustomEvent<{value:boolean}>){this.setData({'form.discoverable':event.detail.value});},
  async save(){
    if(this.data.portraitsOpen)return;
    if(this.data.avatarCropOpen||this._avatarChoosing)return;
    const draft=this.data.portraitDraft,expectedAvatar=this.data.portraitBase;
    if(draft&&!this.data.portraitUpload){this.setData({error:'服务尚未支持相册头像，请稍后重试。'});return;}
    const preview=!!this.data.portraitSample;
    const form=this.data.form;
    if(!this.data.birdAvatarsEnabled&&birdPortraits.some(item=>item.id===form.avatar)){
      this.setData({error:'服务暂不支持保存此头像，请刷新资料或选择经典头像。'});return;
    }
    if(!form.nickname.trim()){this.setData({error:'请填写昵称'});return;}
    const birdNumber=form.handle.trim();
    const currentHandle=this.data.account?.birdNumber||this.data.account?.handle||'';
    const changed=birdNumber!==currentHandle;
    if(preview&&!changed&&this.data.account&&
      (['nickname','bio','avatar','dm','bookmarks','discoverable'] as const).every(key=>form[key]===(this.data.account?.[key]??defaults[key]))){
      wx.showToast({title:'小鸟仅供预览，请选经典或文字头像',icon:'none'});return;
    }
    if(changed && (!/^[A-Za-z][A-Za-z0-9]{2,23}$/.test(birdNumber) || !/[0-9]/.test(birdNumber))){
      this.setData({error:'鸟友号需为 3–24 位，以英文字母开头，只能用字母和数字，至少含一位数字。'});return;
    }
    await this.run(async current=>{
      // Only the cropped export is uploaded. Apply the portrait and profile in one account transaction.
      const portrait=draft?{avatarMedia:(await uploadPhoto(draft)).id,expectedAvatar}:
        form.avatar.startsWith('portrait:')?{}:{avatar:form.avatar,...(this.data.portraitUpload&&expectedAvatar?{expectedAvatar}:{})};
      if(!current())return;
      await call('/account','PUT',{...(changed?{birdNumber}:{}),nickname:form.nickname,bio:form.bio,...portrait,
        discoverable:!!form.discoverable,dm:form.dm,bookmarks:form.bookmarks});
      if(current()){
        this.setData({portraitDraft:'',editing:false,portraitSample:''});
        if(preview)wx.showToast({title:'资料已保存，预览头像未保存',icon:'none'});
        await this.start();
      }
    });
  },
  friendTab(event:Tap){const tab=String(event.currentTarget.dataset.tab);if(['accepted','incoming','outgoing'].includes(tab))this.setData({friendTab:tab});},
  copyAccountIdentity(){if(!this.data.self||sessionState()!=='active')return;let appId='未提供';try{appId=wx.getAccountInfoSync?.().miniProgram.appId||appId;}catch{}const data=['羽迹账号核对','小程序：'+appId,'服务：'+businessOrigin(),'社区ID：'+this.data.self,'鸟友号：'+(this.data.account?.birdNumber||'待分配')].join('\n');wx.setClipboardData({data,fail:()=>this.setData({localError:'账号核对信息未能复制，请重试。'})});},
  copyHandle(){const handle=this.data.account?.birdNumber;if(handle)wx.setClipboardData({data:handle,fail:()=>this.setData({localError:'鸟友号未能复制，请重试。'})});},
  friendRemark(event:Tap){const id=String(event.currentTarget.dataset.id||this.data.id),friend=this.data.accepted.find(f=>f.id===id);if(!friend)return;const owner=this.data.self,revision=sessionRevision();let previous='';try{previous=conversationPrefs(owner,'chat',id).alias;}catch(error){this.setData({localError:explain(error)});return;}showAppModal({title:'设置鸟友备注',content:previous,editable:true,placeholderText:'最多40字；留空恢复原昵称',confirmText:'保存',success:value=>{if(!value.confirm||!this._visible||owner!==this.data.self||revision!==sessionRevision())return;try{saveConversationPrefs(owner,'chat',id,{alias:(value.content||'').trim()});this.projectFriends(this.data.friends);this.projectInbox();wx.showToast({title:'本机备注已保存',icon:'success'});}catch(error){this.setData({localError:explain(error)});}}});},
  friendRequests(){navigate({url:'/field/social/index?screen=friends&tab=incoming'});},
  selectMemberTab(event:Tap){
    this.setData({memberTab:event.currentTarget.dataset.tab==='bookmarks' && this.data.member?.showBookmarks ? 'bookmarks' : 'posts'});
  },
  toggleRelationshipMenu(){this.setData({relationshipMenu:!this.data.relationshipMenu});},
  _leaving:false,
  back(){if(this.data.portraitsOpen){this.closePortraits();return;}if(this.data.avatarCropOpen){this.cancelGroupAvatar();return;}if(this.data.speechOpen){this.closeSpeech();return;}if(this.data.settingsOpen){this.closeSettings();return;}if(this.data.openedCard){this.closeCard();return;}if(this.data.threadView&&this.data.text&&!this.saveDraft())return;if(this._leaving)return;this._leaving=true;
    wx.navigateBack({fail:()=>{this._leaving=false;if(typeof getCurrentPages==='function'&&getCurrentPages().length>1)return;wx.switchTab({url:'/pages/profile/index'});}});},
  resizeSocial(keyboardChange=false){
    if(typeof wx.getWindowInfo!=='function')return;
    const box=layout(true),insets=windowSafeInsets(wx.getWindowInfo());
    const threadView=['chat','group'].includes(this.data.screen)&&this.data.active&&this.data.registered;
    const keyboard=threadView&&this._composerFocused?this._composerKeyboard:0;
    const height=keyboard?keyboardBodyHeight(this,keyboard):box.height;
    const panes=messagingLayout(box.width-insets.left-insets.right,height);
    const newlySplit=!this.data.threadSplit&&panes.personalSplit;
    this.setData({...panes,chatKeyboard:keyboard>0,socialBottomInset:keyboard?0:insets.bottom,socialHeaderHeight:box.headerHeight,inboxGroupScroll:this.data.inboxGroupScroll,inboxDirectScroll:this.data.inboxDirectScroll,indexGroupScroll:this.data.indexGroupScroll,indexDirectScroll:this.data.indexDirectScroll,threadView,inboxView:this.data.screen==='inbox'&&this.data.active&&this.data.registered,threadSplit:threadView&&panes.personalSplit});this.fitComposer();this.fitInboxRows();
    if(this._visible&&threadView&&panes.personalSplit&&(newlySplit||(!keyboardChange&&!keyboard)))void this.loadThreadIndex();
  },
  fitInboxRows(){if(typeof wx.createSelectorQuery!=='function'||typeof wx.nextTick!=='function')return;wx.nextTick(()=>{if(!this._visible)return;wx.createSelectorQuery().in(this).select('.inbox-lists').boundingClientRect().select('.thread-index').boundingClientRect().select('.index-error').boundingClientRect().exec(boxes=>{if(!this._visible)return;const first=boxes[0],second=boxes[1],changes:Record<string,number>={};if(first&&this.data.personalSplit){changes.inboxGroupViewport=Math.max(1,Math.floor((first.height-8-this.data.socialBottomInset-44)/this.data.conversationRowHeight))*this.data.conversationRowHeight;}if(first&&!this.data.personalSplit){const v=inboxGroupLayout(Math.max(0,first.height-8-this.data.socialBottomInset),this.data.groups.length,this.data.conversationRowHeight,this.data.inboxCompact);changes.inboxGroupRows=v.rows;changes.inboxGroupSectionHeight=v.sectionHeight;changes.inboxGroupViewport=v.viewportHeight;}if(second){const v=inboxGroupLayout(Math.max(0,second.height-106-(boxes[2]?boxes[2].height+6:0)),this.data.groups.length,this.data.conversationRowHeight);changes.indexGroupRows=v.rows;changes.indexGroupSectionHeight=v.sectionHeight;}if(Object.keys(changes).some(k=>this.data[k as 'inboxGroupRows']!==changes[k]))this.setData(changes);});});},
  fitComposer(){const h=composerTextHeight(this.data.composerLines,this.data.personalHeight,this.data.speechOpen||this.data.cardTools);if(h!==this.data.composerHeight)this.setData({composerHeight:h});this.measureMessages();},
  composerLineChange(event:WechatMiniprogram.CustomEvent<{lineCount:number}>){if(!Number.isFinite(event.detail.lineCount)||event.detail.lineCount<1)return;this.data.composerLines=event.detail.lineCount;this.fitComposer();},
  onResize(){this.resizeSocial();fitAdaptiveSheets(this);},
  inboxTab(event:Tap){const tab=String(event.currentTarget.dataset.tab);if(!['messages','activity'].includes(tab)||tab===this.data.inboxTab)return;const from=this.data.inboxTab==='activity'?1:0,to=tab==='activity'?1:0;this.setData({inboxTab:tab,inboxIndicatorStyle:elasticDestination(this,'inboxIndicatorStyle',from,to,2)});if(tab==='activity')acknowledgeActivity(this.data.self,this._rawActivity||[],this.data.identifications);this.fitInboxRows();},
  measureMessages(){if(!this.data.threadView||typeof wx.createSelectorQuery!=='function'||typeof wx.nextTick!=='function')return;wx.nextTick(()=>wx.createSelectorQuery().in(this).select('.thread-messages').boundingClientRect(box=>{if(this._visible&&this.data.threadView&&box&&!Array.isArray(box)&&box.height>0){const changed=Math.abs(this.data.messageViewportHeight-box.height)>1;if(changed){this.setData({messageViewportHeight:box.height});if(this._stickToLatest)this.latestMessages();}}}).exec());},
  messageScrolled(event:WechatMiniprogram.CustomEvent<{scrollTop:number;scrollHeight:number}>){this._stickToLatest=event.detail.scrollHeight-event.detail.scrollTop-this.data.messageViewportHeight<80;if(this.data.atLatest!==this._stickToLatest)this.setData({atLatest:this._stickToLatest});},
  latestMessages(){this._stickToLatest=true;this.setData({atLatest:true,chatScrollTarget:''});wx.nextTick?.(()=>{if(this._visible)this.setData({chatScrollTarget:'chat-end'});});},
  async loadThreadIndex(){if(this._indexPending||!this.data.threadSplit||!this.data.registered||!this._visible)return;const token=++this._indexRequest,revision=sessionRevision(),owner=this.data.self;this._indexPending=true;
    const current=()=>this._visible&&token===this._indexRequest&&revision===sessionRevision()&&owner===this.data.self&&sessionState()==='active';
    try{const results=await Promise.all([call('/inbox'),call('/groups'),call('/friends')]);if(!current())return;this.projectFriends(results[2].items);this._rawInbox=results[0].items.map((item:any)=>({...item,timeLabel:beijingDateTime(item.created)}));this.projectInbox();const joined=results[1].items.filter((item:any)=>item.state==='joined');this.projectGroups(joined);this.setData({indexError:''});}catch(error){if(current())this.setData({indexError:explain(error)});}finally{if(token===this._indexRequest)this._indexPending=false;}
  },
  switchThread(event:Tap){const kind=String(event.currentTarget.dataset.kind),id=String(event.currentTarget.dataset.id);if(!['chat','group'].includes(kind)||!id||this.data.working||kind===this.data.screen&&id===this.data.id)return;if(this.data.avatarCropOpen){this.setData({localError:'请先保存或关闭群头像裁切。'});return;}if(this.data.speechOpen){this.setData({localError:'请先加入或关闭语音输入，再切换会话。'});return;}if(this.data.pendingCard){this.setData({localError:'请先发送或移除待发送附件，再切换会话。'});return;}if(!this.saveDraft())return;
    this.closeSettings();this.closeCard();this._generation++;this._operation++;this._pending=false;this._seen='';this._reference='';this._draftOwner='';this._draftThread='';this._stickToLatest=true;this._reminderLoad++;this._rememberedConsent=false;
    this.closeMessageMenu();this.releaseThumbnails();this._reactionLocal={};this._reactionSequence=0;this.setData({replyTarget:null,reactionBusy:'',reactionPulse:'',quoteFlash:'',chatFeatures:{replies:false,reactions:false,thumbnails:false,typedForwards:false},screen:kind,id,pageTitle:screens[kind],member:null,group:null,lines:[],text:'',chatScrollTarget:'',atLatest:true,earlier:false,pendingCard:null,pendingTitle:'',cardTools:false,pickKind:'',choices:[],error:'',localError:'',reminderReady:false,reminderArmed:false});this.restoreDraft();this.resizeSocial();void this.loadReminder();void this.refresh();
  },
  go(event:Tap){hub(String(event.currentTarget.dataset.screen),String(event.currentTarget.dataset.id||''));},
  input(event:Input){const field=String(event.currentTarget.dataset.field);this.setData({[field]:event.detail.value});
    if(field==='text'){if(!event.detail.value)this.setData({composerLines:1});this.fitComposer();this._reference='';clearTimeout(this._draftTimer);this._draftTimer=setTimeout(()=>this.saveDraft(),450);}if(field==='memberQuery')this.projectMembers();if(field==='groupName')this._groupReference='';},
  async run(action:(current:()=>boolean)=>Promise<void>){
    if(this.data.working)return;const operation=++this._operation,revision=sessionRevision();this.setData({working:true,error:''});
    const current=()=>this._visible&&operation===this._operation&&revision===sessionRevision()&&sessionState()==='active';
    try{await action(current);}catch(error){if(current())this.setData({error:explain(error)});}finally{if(current())this.setData({working:false});}
  },
  async refresh(older=false){
    if(!this.data.registered || sessionState()!=='active' || this._pending || this.data.avatarCropOpen || this.data.groupAvatarBusy)return;
    const generation=this._generation,revision=sessionRevision(),reactionVersion=this._reactionSequence;
    this._pending=true;
    const valid=()=>this._visible && generation===this._generation && revision===sessionRevision() && sessionState()==='active';
    const screen=this.data.screen, peer=encoded(this.data.id);if(this.data.threadSplit)void this.loadThreadIndex();
    try{
      if(screen==='friends' || screen==='inbox' || screen==='group' || screen==='forward'){
        const friends:Friend[]=(await call('/friends')).items;
        if(!valid())return;
        this.projectFriends(friends);
      }
      if(screen==='member'||screen==='chat'){
        const member=await call('/members/'+peer);if(!valid())return;
        if(screen==='member') {
          member.showcase=await loadPresentation(this.data.id,member.showcase);
          if(!valid())return;
          clearTimeout(this._coverTimer);
          if(member.showcase.coverNotice)this._coverTimer=setTimeout(()=>{
            if(this.data.member===member || valid())this.setData({'member.showcase.coverNotice':''});
          },5000);
          const withPhoto=(item:{image?:string})=>({...item,thumb:imageUrl(item.image)});
          member.posts=(member.posts || []).map(withPhoto);
          member.bookmarks=member.showBookmarks ? (member.bookmarks || []).map(withPhoto) : [];
        }
        this.setData({member,memberTab:member.showBookmarks ? this.data.memberTab : 'posts'});
        if(screen==='chat'){wx.setNavigationBarTitle({title:member.profile.nickname});this.setData({pageTitle:member.profile.nickname});}
      }
      if(screen==='inbox'||screen==='groups'||screen==='forward'){
        const groups=(await call('/groups')).items;if(!valid())return;
        this.projectGroups(groups.filter((item:any)=>item.state==='joined'));this.setData({invites:groups.filter((item:any)=>item.state==='invited')});
        if(screen==='inbox'){
          const result=await Promise.all([call('/inbox'),call('/activity')]);if(!valid())return;
          this._rawInbox=result[0].items.map((item:any)=>({...item,timeLabel:beijingDateTime(item.created)}));this._rawActivity=result[1].items.map((item:any)=>({...item,timeLabel:beijingDateTime(item.created)}));this.projectInbox();this.setData({identifications:result[1].identifications||[]});if(this.data.inboxTab==='activity')acknowledgeActivity(this.data.self,this._rawActivity||[],this.data.identifications);
        }
      }
      if(screen==='forward'&&this.data.forwardBook){const book=await call('/books/'+encoded(this.data.forwardBook.id));if(!valid())return;if(!book.owned||!book.available)throw Error('当前账号不能授予这份手帐的访问权限。');this.setData({forwardBook:{id:book.id,title:String(book.title||'整本手帐')}});}
      if(screen==='forward'&&!this._pageRequest&&!this.data.forwardText&&!this.data.forwardBook){const post=await call('/publications/'+peer);if(!valid())return;if(post.visibility!=='public')throw new Error('仅可转发公开内容。');const share:PublicShare={kind:'publication',id:post.id,title:String(post.title||post.speciesName||'羽迹公开内容')};publicShareBody(share);let typed=false;try{typed=(await call('/capabilities')).typedForwardCards===2;}catch{}if(!valid())return;const contentType=post.channel==='map'?'discovery':post.gallery?.length&&post.gallery.every((v:any)=>v.kind==='journal')?'journal':'post';this.setData({forwardShare:share,forwardTyped:typed,forwardLabel:forwardLabel({kind:'publication',contentType}),forwardPreview:imageUrl(post.image)});}
      if(screen==='blocked'){const result=await call('/blocks');if(valid())this.setData({blocked:result.items});}
      if(screen==='chat'||screen==='group'){
        const history=this.data.lines;
        const cursor=older && history.length?'?before='+encoded(history[0].created)+'&before_id='+encoded(history[0].id):'';
        const path=(screen==='chat'?'/messages/':'/groups/')+peer;
        const result=await call(path+cursor);if(!valid())return;
        // Resolve every line, including earlier pages, against the current roster.
        const roster=new Map<string,Card>((result.members||[]).map((card:Card)=>[card.id,card]));
        const portrait=(sender:string)=>{
          const peer=screen==='chat'&&sender!==this.data.self;
          const card=roster.get(sender) || (peer?this.data.member?.profile:sender===this.data.self?this.data.account:null);
          return {...(card?.nickname?{nickname:card.nickname}:{}),avatar:card?.avatar||'letter',frame:card?.frame??(peer?this.data.member?.showcase?.layout?.frame:'')??''};
        };
        const incoming:ChatLine[]=result.items.map((line:ChatLine)=>{const local=this._reactionLocal[line.id];if(local&&local.revision>reactionVersion)return {...line,reactions:local.reactions};if(local)delete this._reactionLocal[line.id];return line;});this.setData({chatFeatures:{replies:result.features?.messageReplies===1,reactions:result.features?.messageReactions===1,thumbnails:result.features?.chatThumbnails===1,typedForwards:result.features?.typedForwardCards===2}});
        this.setData({...(older?{chatScrollTarget:''}:{}),lines:merged(history,incoming).map(line=>({...line,...portrait(line.sender)})),earlier:older||!history.length?(typeof result.hasMore==='boolean'?result.hasMore:incoming.length===60):this.data.earlier},()=>{
          if(valid()){void this.refreshThumbnails();this.measureMessages();if(older&&history.length)this.setData({chatScrollTarget:'chat-line-'+history[0].id});else if(this._stickToLatest&&incoming.length)this.latestMessages();}
        });
        if(screen==='group'){
          const members=new Set(result.members.map((member:Card)=>member.id));
          this.setData({group:result,invitees:this.data.accepted.filter(friend=>!members.has(friend.id))});this.projectMembers();
          wx.setNavigationBarTitle({title:result.name});this.setData({pageTitle:result.name});
        }
        const received=incoming.filter(line=>line.sender!==this.data.self);
        const last=received[received.length-1];
        if(!older && last && this._seen!==last.id){await call(path+'/read/'+encoded(last.id),'PUT');if(valid()){this._seen=last.id;invalidateAttention();void refreshAttention();}}
      }
    }catch(error){if(valid()){this.setData({error:explain(error)});}}
    finally{if(valid())this._pending=false;}
  },
  older(){void this.refresh(true);},
  async search(){const term=this.data.term.trim();if(!term)return;await this.run(async current=>{
    const result=await call('/members?q='+encoded(term));if(current()&&this.data.term.trim()===term)this.setData({matches:result.items,searched:true});});},
  async mutate(event:Tap){
    const op=String(event.currentTarget.dataset.op), id=encoded(String(event.currentTarget.dataset.id||this.data.id));
    const confirmations:Record<string,string>={remove:'解除好友关系？',block:'屏蔽后将解除好友关系并停止私信。',leave:'退出这个群聊？',disband:'解散后将删除该群和聊天记录。'};
    if(confirmations[op] && !await confirmAction(confirmations[op]))return;
    await this.run(async current=>{
      if(['request','accept','decline','cancel','remove'].includes(op))await call('/friends/'+id+'/'+op,'PUT');
      else if(op==='block'||op==='unblock')await call('/blocks/'+id,op==='block'?'PUT':'DELETE');
      else if(op==='invite')await call('/groups/'+encoded(this.data.id)+'/invites/'+id,'PUT');
      else if(['join','reject','leave','disband'].includes(op))await call('/groups/'+id+'/membership/'+({join:'accept',reject:'decline'}[op]||op),'PUT');
      else if(op==='report')await call('/reports/'+id,'POST',{reason:'举报不当聊天内容，请审核'});
      if(!current())return;wx.showToast({title:'已处理',icon:'success'});
      if(['leave','disband','block'].includes(op)){wx.navigateBack();return;}
      await this.start();
    });
  },
  toggleCreateGroup(){this.setData({creatingGroup:!this.data.creatingGroup});},
  async createGroup(){const name=this.data.groupName.trim();if(!name)return;
    await this.run(async current=>{if(!this._groupReference)this._groupReference=key();const reference=this._groupReference;
      const result=await call('/groups','POST',{name,reference});if(!current())return;
      if(this._groupReference===reference)this._groupReference='';
      if(this.data.groupName.trim()===name){this.setData({groupName:'',creatingGroup:false});hub('group',result.id);}else{wx.showToast({title:'群聊已创建，可从群聊列表查看',icon:'none'});await this.refresh();}
    });},
  restoreDraft(){
    if(!['chat','group'].includes(this.data.screen)||this._draftOwner===this.data.self&&this._draftRevision===sessionRevision()&&this._draftThread===this.data.screen+':'+this.data.id)return;
    this._draftOwner=this.data.self;this._draftThread=this.data.screen+':'+this.data.id;this._draftRevision=sessionRevision();this.setData({replyTarget:null,text:'',lines:[],prefs:{alias:'',pinned:false,quiet:false},aliasDraft:'',localError:''});this._reference='';
    try{const prefs=conversationPrefs(this.data.self,this.data.screen as ConversationKind,this.data.id);this._reference=prefs.reference;this.setData({text:prefs.draft,replyTarget:prefs.reply||null,prefs,aliasDraft:prefs.alias,composerLines:Math.max(1,prefs.draft.split('\n').length)});this.fitComposer();}
    catch(error){this.setData({localError:explain(error)});}
  },
  saveDraft(){
    clearTimeout(this._draftTimer);if(!this._draftOwner||this._draftOwner!==this.data.self||this._draftRevision!==sessionRevision()||sessionState()!=='active')return !this.data.text;
    try{saveConversationPrefs(this._draftOwner,this.data.screen as ConversationKind,this.data.id,{draft:this.data.text,reference:this.data.pendingCard?'':this._reference,reply:this.data.replyTarget});return true;}
    catch(error){this.setData({localError:explain(error)});return false;}
  },
  projectFriends(friends:Friend[]){let decorated:(Friend & {alias?:string})[]=friends;try{decorated=localInbox(this.data.self,friends.map(f=>({...f,peer:f.id})),true);}catch(error){this.setData({localError:explain(error)});}this.setData({friends:decorated,friendListReady:true,incoming:friends.filter(item=>item.relationship==='incoming'),outgoing:friends.filter(item=>item.relationship==='outgoing'),accepted:decorated.filter(item=>item.relationship==='friends')});this.projectInbox();},
  projectGroups(items:any[]){let groups=items;try{groups=localGroups(this.data.self,items);}catch(error){this.setData({localError:explain(error)});}groups=groups.map(item=>({...item,stampLabel:conversationTime(item.lastMessage?.created||item.created),previewText:item.hasDraft?item.excerpt:item.lastMessage?conversationPreview(item.lastMessage,this.data.self,item.lastMessage.nickname):'仅成员可见 · '+(item.memberCount?item.memberCount+'位鸟友':'进入群聊'),hasUnread:!!item.unread&&!item.quiet&&!item.muted}));this.setData({groups});this.filterGroups();this.fitInboxRows();},
  projectInbox(){
    try{const accepted=new Set(this.data.accepted.map(item=>item.id));const inbox=localInbox(this.data.self,this._rawInbox||[],this.data.showHidden).map(item=>({...item,isFriend:item.relationship==='friends'||accepted.has(item.peer),relationshipKnown:typeof item.relationship==='string'||this.data.friendListReady,stampLabel:conversationTime(item.created),hasUnread:!!item.unread&&!item.quiet&&!item.muted,previewText:conversationPreview(item,this.data.self)}));this.setData({inbox,activity:localActivity(this.data.self,this._rawActivity||[],this.data.showHidden)});this.filterInbox();}
    catch(error){this.setData({inbox:[],filteredInbox:[],activity:[],localError:explain(error)});}
  },
  filterInbox(){this.setData({filteredInbox:this.data.inbox.filter(item=>this.data.directFilter==='all'||this.data.directFilter==='friends'&&item.isFriend||this.data.directFilter==='others'&&item.relationshipKnown&&!item.isFriend)});},
  selectDirectFilter(event:Tap){
    const value=String(event.currentTarget.dataset.value),filters=['all','friends','others'];
    const from=filters.indexOf(this.data.directFilter),to=filters.indexOf(value);
    if(to<0||from===to)return;
    moveElasticTab(this,'directIndicatorStyle',Math.max(0,from),to,3);
    this.setData({directFilter:value});this.filterInbox();
  },
  selectInboxSection(event:Tap){const section=String(event.currentTarget.dataset.section);if(['groups','direct'].includes(section))this.setData({inboxSection:section,inboxGroupScroll:this.data.inboxGroupScroll,inboxDirectScroll:this.data.inboxDirectScroll});},
  toggleGroups(){this.setData({groupsCollapsed:!this.data.groupsCollapsed,inboxGroupScroll:this.data.inboxGroupScroll,indexGroupScroll:this.data.indexGroupScroll});this.fitInboxRows();},
  listScrolled(event:WechatMiniprogram.CustomEvent<{scrollTop:number;scrollHeight?:number}>){const field=String(event.currentTarget.dataset.field);if(['inboxGroupScroll','inboxDirectScroll','indexGroupScroll','indexDirectScroll'].includes(field)){this.data[field as 'inboxGroupScroll']=event.detail.scrollTop;const fade={inboxGroupScroll:'groupFade',inboxDirectScroll:'directFade',indexGroupScroll:'indexGroupFade',indexDirectScroll:'indexDirectFade'}[field as 'inboxGroupScroll'];if(fade&&typeof event.detail.scrollHeight==='number'&&typeof wx.createSelectorQuery==='function'){const selector={inboxGroupScroll:'.inbox-group-scroll',inboxDirectScroll:'.inbox-direct-scroll',indexGroupScroll:'.index-group-scroll',indexDirectScroll:'.index-direct-scroll'}[field as 'inboxGroupScroll'];wx.createSelectorQuery().in(this).select(selector).boundingClientRect(box=>{if(box&&!Array.isArray(box)){const value=event.detail.scrollHeight!-event.detail.scrollTop>box.height+2;if(this.data[fade as 'groupFade']!==value)this.setData({[fade]:value});}}).exec();}}},
  filterGroups(){const query=this.data.groupQuery.trim().toLocaleLowerCase();this.setData({shownGroups:this.data.groups.filter(item=>!query||String(item.alias||item.name).toLocaleLowerCase().includes(query))});},
  groupSearch(event:Input){this.setData({groupQuery:event.detail.value});this.filterGroups();},
  openConversation(event:Tap){if(this.data.threadSplit)this.switchThread(event);else hub(event.currentTarget.dataset.kind==='group'?'group':'chat',String(event.currentTarget.dataset.id));},
  moreConversation(event:Tap){const id=String(event.currentTarget.dataset.id);const item=this.data.inbox.find(item=>item.peer===id);if(!item)return;showAppActionSheet({itemList:['打开会话',item.hidden?'恢复显示':'隐藏会话'],success:result=>{if(result.tapIndex===0)hub('chat',id);else if(result.tapIndex===1){if(item.hidden)this.restoreConversation(event);else this.hideConversation(event);}}});},
  voiceHoldStart(event:Tap){if(this._visible&&this.data.threadView&&!this.data.working)this.selectComponent?.('#chat-speech')?.startFromComposer?.(event);},
  voiceHoldMove(event:Tap){this.selectComponent?.('#chat-speech')?.move?.(event);},
  voiceHoldEnd(){this.selectComponent?.('#chat-speech')?.end?.();},
  voiceHoldCancel(){this.selectComponent?.('#chat-speech')?.cancelGesture?.();},
  toggleSpeech(){this.closeSpeech();},
  voiceVisibility(event:WechatMiniprogram.CustomEvent<{open:boolean}>){if(event.detail.open){if(!this._visible||!this.data.threadView||this.data.working)return;this._speechContext=this.data.self+'|'+this.data.screen+'|'+this.data.id+'|'+sessionRevision();this._speechDraft=this.data.text;this.setData({speechOpen:true,speechApplied:'',cardTools:false,localError:''});}else{this._speechContext='';this.setData({speechOpen:false});}this.fitComposer();},
  voicePreviewReady(){},
  closeSpeech(){this.selectComponent?.('#chat-speech')?.stopWork?.();this._speechContext='';if(this.data.speechOpen){this.setData({speechOpen:false});this.fitComposer();}},
  confirmChatSpeech(event:WechatMiniprogram.CustomEvent<{id:string;text:string;send?:boolean}>){const expected=this.data.self+'|'+this.data.screen+'|'+this.data.id+'|'+sessionRevision();if(!this._visible||!this.data.speechOpen||sessionState()!=='active'||expected!==this._speechContext||event.detail.id===this.data.speechApplied)return;const addition=event.detail.text?.trim();if(!addition||!event.detail.id)return;const unchanged=this._speechDraft===this.data.text,text=[this.data.text.trim(),addition].filter(Boolean).join('\n');if(text.length>2000){this.setData({localError:'消息最多2000字，请缩短后发送。'});return;}this._reference='';this.setData({text,speechApplied:event.detail.id,composerLines:Math.max(1,text.split('\n').length)});const saved=this.saveDraft();this.fitComposer();this.latestMessages();if(event.detail.send&&unchanged&&saved&&!this.data.pendingCard)void this.send();else if(event.detail.send)this.setData({localError:'文字已加入草稿，请核对后发送。'});},
  closeMessageMenu(){this._messageMenuGeneration++;clearTimeout(this._tapTimer);this._tapId='';this.setData({messageMenuOpen:false,messageActionId:'',messageMenuError:''});},
  holdMessageMenu(){},
  composerFocused(event:WechatMiniprogram.CustomEvent<{height?:number}>){
    if(!this._visible||!this.data.threadView)return;
    this._composerFocused=true;
    keyboardLayoutMethods.viewportFocus.call(this);
    if(event.detail.height)this.composerKeyboard(event);
  },
  composerKeyboard(event:WechatMiniprogram.CustomEvent<{height?:number}>){
    if(!this._visible||!this._composerFocused||!this.data.threadView)return;
    const height=event.detail.height;
    if(typeof height!=='number'||!Number.isFinite(height)||height<0||height===this._composerKeyboard)return;
    this._composerKeyboard=height;
    if(!height)keyboardBodyHeight(this,0);
    this.resizeSocial(true);
  },
  composerBlur(){
    this._composerFocused=false;keyboardLayoutMethods.viewportReset.call(this);
    this.setData({composerFocus:false});
    if(this._composerKeyboard){this._composerKeyboard=0;if(this._visible)this.resizeSocial(true);}
  },
  messageMenu(event:Tap){void this.openMessageMenu(String(event.currentTarget.dataset.id||''),'actions');},
  messageTap(event:Tap){this.queueMessageTap(event,false);},
  cardTap(event:Tap){this.queueMessageTap(event,true);},
  queueMessageTap(event:Tap,card:boolean){
    const id=String(event.currentTarget.dataset.id||''),line=this.data.lines.find(v=>v.id===id);if(!line||line.system)return;
    const open=()=>{if(line.card)void this.openCard(event);else if(readPublicShare(line.body))this.openShared(event);};
    if(!this.data.chatFeatures.reactions){if(card)open();return;}
    const now=Date.now();if(this._tapId===id&&now-this._tapAt<=280){clearTimeout(this._tapTimer);this._tapId='';void this.openMessageMenu(id,'emoji');return;}
    clearTimeout(this._tapTimer);this._tapId=id;this._tapAt=now;if(card)this._tapTimer=setTimeout(()=>{if(this._visible&&this._tapId===id){this._tapId='';open();}},280);
  },
  async openMessageMenu(id:string,mode:string){
    const line=this.data.lines.find(v=>v.id===id);if(!this._visible||!line||line.system||this.data.working)return;if(mode==='emoji'&&!this.data.chatFeatures.reactions)return;
    clearTimeout(this._tapTimer);this._tapId='';const generation=++this._messageMenuGeneration,revision=sessionRevision();wx.hideKeyboard?.();
    const own=line.sender===this.data.self;let bounds:WechatMiniprogram.BoundingClientRectCallbackResult|null=null;
    if(typeof wx.createSelectorQuery==='function'&&/^[A-Za-z0-9_-]{1,160}$/.test(id))bounds=await deadline<WechatMiniprogram.BoundingClientRectCallbackResult|null>(new Promise(resolve=>wx.createSelectorQuery().in(this).select('#chat-line-'+id+' .bubble').boundingClientRect(r=>resolve(r as WechatMiniprogram.BoundingClientRectCallbackResult|null)).exec()),'消息操作暂未就绪',300).catch(()=>null);
    if(!this._visible||generation!==this._messageMenuGeneration||revision!==sessionRevision())return;const window=wx.getWindowInfo(),pose=messagePopover(bounds,window.windowWidth,window.windowHeight,this.data.socialHeaderHeight,own,mode==='emoji');
    this.setData({messageActionId:id,messageActionOwn:own,messageMenuMode:mode,messageMenuOpen:true,messageMenuStyle:'left:'+pose.left+'px;top:'+pose.top+'px;width:'+pose.width+'px',messageMenuError:''});
  },
  replyMessage(){const line=this.data.lines.find(v=>v.id===this.data.messageActionId);if(!line||!this.data.chatFeatures.replies)return;const name=line.sender===this.data.self?(this.data.account?.nickname||'我'):(line.nickname||this.data.member?.profile?.nickname||'鸟友'),excerpt=line.card?forwardLabel(line.card)+' · '+line.card.title:readPublicShare(line.body)?'公开内容':line.body;
    this._reference='';this.setData({replyTarget:{id:line.id,name:String(name).slice(0,100),excerpt:String(excerpt).slice(0,160)},cardTools:false});this.closeMessageMenu();this.saveDraft();this.measureMessages();wx.nextTick?.(()=>{if(this._visible&&this.data.replyTarget?.id===line.id)this.setData({composerFocus:true});});
  },
  cancelReply(){this._reference='';this.setData({replyTarget:null});this.saveDraft();this.measureMessages();},
  copyMessage(){const line=this.data.lines.find(v=>v.id===this.data.messageActionId);if(!line)return;wx.setClipboardData({data:line.card?line.card.title:readPublicShare(line.body)?.title||line.body});this.closeMessageMenu();},
  reportMessage(){const id=this.data.messageActionId;this.closeMessageMenu();if(id)void this.mutate({currentTarget:{dataset:{op:'report',id}}} as unknown as Tap);},
  quoteJump(event:Tap){const id=String(event.currentTarget.dataset.id||'');if(!this.data.lines.some(v=>v.id===id)){wx.showToast({title:'原消息未在当前记录中，可加载更早消息',icon:'none'});return;}this.setData({chatScrollTarget:'',quoteFlash:id},()=>this.setData({chatScrollTarget:'chat-line-'+id}));clearTimeout(this._reactionTimer);this._reactionTimer=setTimeout(()=>{if(this._visible)this.setData({quoteFlash:''});},1000);},
  async reactMessage(event:Tap){
    const id=String(event.currentTarget.dataset.id||this.data.messageActionId||''),emoji=String(event.currentTarget.dataset.emoji||''),line=this.data.lines.find(v=>v.id===id);if(!line||!this._visible||!this.data.chatFeatures.reactions||this.data.reactionBusy||!chatReactions.some(v=>v.id===emoji))return;
    const own=line.reactions?.some(r=>r.emoji===emoji&&r.mine),generation=this._generation,revision=sessionRevision(),thread=this.data.screen+':'+this.data.id,current=()=>this._visible&&generation===this._generation&&revision===sessionRevision()&&thread===this.data.screen+':'+this.data.id;
    this.setData({reactionBusy:id,messageMenuError:''});
    try{const result=await call('/chat-messages/'+encoded(id)+'/reaction',own?'DELETE':'PUT',own?undefined:{emoji});if(!current())return;const reactions=reactionRows(result.reactions).map(r=>({emoji:r.emoji,count:r.count,mine:r.mine}));this._reactionLocal[id]={revision:++this._reactionSequence,reactions};this.setData({lines:this.data.lines.map(v=>v.id===id?{...v,reactions,reactionRows:reactionRows(reactions)}:v),reactionPulse:id});this.closeMessageMenu();clearTimeout(this._reactionTimer);this._reactionTimer=setTimeout(()=>{if(current())this.setData({reactionPulse:''});},420);this.measureMessages();}
    catch(error){if(current())this.setData(this.data.messageMenuOpen?{messageMenuError:explain(error)}:{error:explain(error)});}finally{if(current())this.setData({reactionBusy:''});}
  },
  releaseThumbnails(){this._thumbGeneration++;for(const photo of this._thumbs?.values()||[])photo.release?.();this._thumbs?.clear();this._thumbFailures?.clear();this.setData({cardThumbnails:{},thumbnailErrors:{}});},
  async refreshThumbnails(){
    if(!this._visible||!this.data.chatFeatures.thumbnails)return;this._thumbs=this._thumbs||new Map();this._thumbFailures=this._thumbFailures||new Set();const generation=++this._thumbGeneration,revision=sessionRevision(),wanted=this.data.lines.filter(v=>v.card?.hasPhoto&&v.card.available!==false).slice(-12).map(v=>v.id),cache=this._thumbs,failures=this._thumbFailures;
    for(const id of Array.from(cache.keys()))if(!wanted.includes(id)){cache.get(id)?.release?.();cache.delete(id);}for(const id of Array.from(failures))if(!wanted.includes(id))failures.delete(id);
    const project=()=>{const thumbnails:Record<string,string>={},errors:Record<string,boolean>={};for(const id of wanted){const photo=cache.get(id);if(photo)thumbnails[id]=photo.path;else if(failures.has(id))errors[id]=true;}this.setData({cardThumbnails:thumbnails,thumbnailErrors:errors});};project();
    let position=0;const current=()=>this._visible&&generation===this._thumbGeneration&&revision===sessionRevision();const worker=async()=>{while(current()&&position<wanted.length){const id=wanted[position++];if(cache.has(id)||failures.has(id))continue;try{const photo=await chatThumbnail(id);if(!current()){photo.release?.();return;}cache.set(id,photo);}catch{if(current())failures.add(id);}if(current())project();}};await Promise.all([worker(),worker()]);
  },
  retryThumbnail(event:Tap){const id=String(event.currentTarget.dataset.id||'');this._thumbs?.get(id)?.release?.();this._thumbs?.delete(id);this._thumbFailures?.delete(id);void this.refreshThumbnails();},
  thumbnailFailed(event:Tap){const id=String(event.currentTarget.dataset.id||'');this._thumbs?.get(id)?.release?.();this._thumbs?.delete(id);this._thumbFailures?.add(id);const thumbnails={...this.data.cardThumbnails};delete thumbnails[id];this.setData({cardThumbnails:thumbnails,thumbnailErrors:{...this.data.thumbnailErrors,[id]:true}});},
  selectSettingsTab(event:Tap){const tab=String(event.currentTarget.dataset.tab);if(['info','members','invite'].includes(tab))this.setData({groupSettingsTab:tab,settingsScrollTop:1},()=>this.setData({settingsScrollTop:0}));},
  hidden(){this.setData({showHidden:!this.data.showHidden});this.projectInbox();},
  toggleHiddenConversation(event:Tap){const item=this.data.inbox.find(row=>row.peer===event.currentTarget.dataset.id);if(item?.hidden)this.restoreConversation(event);else this.hideConversation(event);},
  hideConversation(event:Tap){const item=this._rawInbox?.find(row=>row.peer===event.currentTarget.dataset.id);if(!item)return;
    try{saveConversationPrefs(this.data.self,'chat',item.peer,{hidden:inboxFingerprint(item)});this.projectInbox();}catch(error){this.setData({localError:explain(error)});}},
  restoreConversation(event:Tap){try{saveConversationPrefs(this.data.self,'chat',String(event.currentTarget.dataset.id),{hidden:''});this.projectInbox();}catch(error){this.setData({localError:explain(error)});}},
  hideActivity(event:Tap){try{dismissActivity(this.data.self,String(event.currentTarget.dataset.id));this.projectInbox();}catch(error){this.setData({localError:explain(error)});}},
  restoreNotifications(){try{restoreActivity(this.data.self);this.projectInbox();}catch(error){this.setData({localError:explain(error)});}},
  async choosePersonalAvatar(){
    const d=this.data;
    if(!d.portraitUpload||!d.editing||!d.self||d.screen!=='account'||d.working||this._avatarChoosing||d.avatarCropOpen)return;
    const token=++this._avatarChoice,context=d.self+'|'+sessionRevision();
    const current=()=>token===this._avatarChoice&&context===this.data.self+'|'+sessionRevision()&&this.data.editing&&this._visible;
    this._avatarChoosing=true;
    try{
      const path=await choosePhoto(['album']);
      if(!path||!current())return;
      this._avatarContext=context;
      this.setData({personalCrop:true,avatarCropPath:path,avatarCropOpen:true,groupAvatarError:'',error:''});
    }catch(error){if(current())this.setData({error:explain(error)});}
    finally{if(token===this._avatarChoice)this._avatarChoosing=false;}
  },
  acceptPersonalAvatar(path:string){
    if(!path||!this.data.editing||!this._visible||!this.data.personalCrop||!this.data.avatarCropOpen||
      this.data.screen!=='account'||this._avatarContext!==this.data.self+'|'+sessionRevision())return;
    this.cancelGroupAvatar();
    this.setData({portraitDraft:path,portraitSample:''});
  },
  async chooseGroupAvatar(){if(!this.data.group||this.data.group.canEditAvatar===false||this.data.group.owner!==this.data.self||this.data.groupAvatarBusy)return;const choice=++this._avatarChoice,owner=this.data.self,room=this.data.id,revision=sessionRevision();this._avatarChoosing=true;this.setData({groupAvatarError:''});try{const path=await choosePhoto(['album']);if(path&&this._visible&&choice===this._avatarChoice&&owner===this.data.self&&room===this.data.id&&revision===sessionRevision()){this._avatarBase=this.data.group.avatarVersion||'';this._avatarContext=owner+'|'+room+'|'+revision;this._generation++;this._pending=false;this.setData({avatarCropPath:path,avatarCropOpen:true});}}catch(error){if(choice===this._avatarChoice)this.setData({groupAvatarError:explain(error)});}finally{if(choice===this._avatarChoice)this._avatarChoosing=false;}},
  cancelGroupAvatar(force=false){const saving=this.data.groupAvatarBusy;this._avatarChoice++;this._avatarContext='';this.setData({personalCrop:false,avatarCropOpen:false,avatarCropPath:'',groupAvatarBusy:false,groupAvatarError:''});if(saving&&force!==true)wx.showToast({title:'已关闭，请回群设置确认保存结果',icon:'none'});},
  async confirmGroupAvatar(event:WechatMiniprogram.CustomEvent<{path:string}>){if(this.data.personalCrop){this.acceptPersonalAvatar(event.detail.path);return;}const context=this.data.self+'|'+this.data.id+'|'+sessionRevision();if(this.data.groupAvatarBusy||!this._visible||!this.data.avatarCropOpen||context!==this._avatarContext||!event.detail.path||this.data.group?.owner!==this.data.self)return;const choice=this._avatarChoice,room=this.data.id;this._generation++;this._pending=false;const current=()=>this._visible&&choice===this._avatarChoice&&context===this._avatarContext&&context===this.data.self+'|'+this.data.id+'|'+sessionRevision();this.setData({groupAvatarBusy:true,groupAvatarError:''});try{const media=await deadline(uploadPhoto(event.detail.path),'群头像上传尚未确认，请重新加载后重试。',70000);if(!current())return;const result=await call('/groups/'+encoded(room)+'/avatar','PUT',{media:media.id,expectedVersion:this._avatarBase});if(!current())return;if(typeof result?.avatarVersion!=='string'||!/^([a-f0-9]{64})$/.test(result.avatarVersion))throw new Error('群头像保存结果无法确认，请重新加载后重试。');this.setData({group:{...this.data.group,avatarVersion:result.avatarVersion},avatarCropOpen:false,avatarCropPath:'',groupAvatarBusy:false});this._avatarContext='';if(this.data.groups.length)this.projectGroups(this.data.groups.map(g=>g.id===room?{...g,avatarVersion:result.avatarVersion}:g));wx.showToast({title:'群头像已更新',icon:'success'});void this.refresh();}catch(error){if(current())this.setData({groupAvatarError:explain(error)});}finally{if(current())this.setData({groupAvatarBusy:false});}},
  async renameGroup(){const group=this.data.group,name=this.data.groupName.trim();if(!group||group.owner!==this.data.self||!name||name===group.name)return;await this.run(async current=>{const result=await call('/groups/'+encoded(group.id)+'/name','PUT',{name,expectedName:group.name});if(current()){this.setData({group:{...this.data.group,name:result.name},pageTitle:result.name,groupName:''});await this.refresh();}});},
  openSettings(){if(!this.data.self)return;try{const prefs=conversationPrefs(this.data.self,this.data.screen as ConversationKind,this.data.id);this.setData({prefs,aliasDraft:prefs.alias,settingsOpen:true,groupSettingsTab:'info',memberQuery:'',localError:''});this.projectMembers();void this.loadReminder();}catch(error){this.setData({localError:explain(error)});}},
  closeSettings(){resetSheetDrag(this);this.setData({settingsOpen:false});},
  stopTouch(){},
  preference(event:Tap){const field=String(event.currentTarget.dataset.field);if(field!=='pinned'&&field!=='quiet')return;
    try{const prefs=saveConversationPrefs(this.data.self,this.data.screen as ConversationKind,this.data.id,{[field]:!this.data.prefs[field]});this.setData({prefs,localError:''});}catch(error){this.setData({localError:explain(error)});}},
  saveAlias(){try{const prefs=saveConversationPrefs(this.data.self,this.data.screen as ConversationKind,this.data.id,{alias:this.data.aliasDraft.trim()});this.setData({prefs,localError:''});wx.showToast({title:'本机备注已保存',icon:'success'});}catch(error){this.setData({localError:explain(error)});}},
  projectMembers(){const q=this.data.memberQuery.trim().toLocaleLowerCase();this.setData({visibleMembers:(this.data.group?.members||[]).filter((m:Card)=>!q||(m.nickname+' '+(m.birdNumber||m.handle)).toLocaleLowerCase().includes(q))});},
  openShared(event:Tap){const line=this.data.lines.find(item=>item.id===event.currentTarget.dataset.id),share=line?readPublicShare(line.body):null;if(share)hub('record',share.id);},
  chooseForward(event:Tap){if(this.data.working||this._pageRequest&&!this.data.forwardPage)return;const kind=String(event.currentTarget.dataset.kind),id=String(event.currentTarget.dataset.id);const item=kind==='chat'?this.data.accepted.find(m=>m.id===id):kind==='group'?this.data.groups.find(m=>m.id===id):null;if(!item)return;if(this.data.forwardTarget?.id===id&&this.data.forwardTarget.kind===kind)return;this.setData({forwardTarget:{id,kind:kind as ConversationKind,name:item.nickname||item.name},forwardReceipt:''});this._reference='';},
  onShareAppMessage():{title:string;path:string;imageUrl:string}{
    const item=this.data.forwardShare;
    if(this.data.screen==='forward'&&item?.kind==='publication'&&!this.data.forwardBook&&!this.data.forwardText&&item.id)
      return {title:item.title.slice(0,80),path:'/field/hub/index?screen=record&id='+encodeURIComponent(item.id),imageUrl:this.data.forwardPreview||'/assets/brand/yuji.png'};
    return {title:'羽迹 · 一起去观鸟',path:'/pages/home/index',imageUrl:'/assets/brand/yuji.png'};
  },
  async sendForward(){const share=this.data.forwardShare,target=this.data.forwardTarget;if(!target||(!share&&!this.data.forwardPage&&!this.data.forwardText&&!this.data.forwardBook))return;
    await this.run(async current=>{
      if(this._pageRequest){
        const page=this.data.forwardPage;
        const valid=()=>current()&&page&&page.revision===sessionRevision()&&this.data.forwardPage?.path===page.path&&
          this.data.forwardTarget?.kind===target.kind&&this.data.forwardTarget?.id===target.id&&
          (target.kind==='group'?this.data.groups:this.data.accepted).some(row=>row.id===target.id);
        if(!page||!valid())return;
        if(!this._pageMedia){
          const photo=await uploadPhoto(page.path);
          if(!valid())return;
          this._pageMedia=photo.id;
        }
        if(!this._reference)this._reference=key();
        const path=target.kind==='group'?'/groups/'+encoded(target.id)+'/messages':'/messages/'+encoded(target.id);
        await call(path,'POST',{body:'[手帐]',card:{kind:'journal',media:this._pageMedia,title:page.title},reference:this._reference});
        if(valid()){this._reference='';this.setData({forwardReceipt:'已发送单页手帐给 '+target.name,forwardTarget:null});}
        return;
      }
      if(this.data.forwardBook){const book=this.data.forwardBook;if(!this._reference)this._reference=key();const path=target.kind==='group'?'/groups/'+encoded(target.id)+'/messages':'/messages/'+encoded(target.id);await call(path,'POST',{body:'[整本手帐]',card:{kind:'book',id:book.id},reference:this._reference});if(current()){this._reference='';this.setData({forwardReceipt:'已共享给 '+target.name,forwardTarget:null});}return;}
      if(this.data.forwardText){if(this.data.forwardText.length>2000)throw Error('笔记较长，请返回分享图片或复制文字。');if(!this._reference)this._reference=key();const path=target.kind==='group'?'/groups/'+encoded(target.id)+'/messages':'/messages/'+encoded(target.id);await call(path,'POST',{body:this.data.forwardText,reference:this._reference});if(current()){this._reference='';this.setData({forwardReceipt:'已发送给 '+target.name,forwardTarget:null});}return;}
      if(!share)return;
      const post=await call('/publications/'+encoded(share.id));if(!current())return;if(post.visibility!=='public')throw new Error('内容已撤回或不再公开。');
      if(!this._reference)this._reference=key();const path=target.kind==='group'?'/groups/'+encoded(target.id)+'/messages':'/messages/'+encoded(target.id);
      if(!this.data.forwardTyped&&post.channel==='map')throw new Error('暂不支持转发发现卡片。');const card={kind:this.data.forwardTyped?'publication':'post',id:share.id};await call(path,'POST',{body:this.data.forwardTyped?'[公开内容]':'[讨论帖]',card,reference:this._reference});if(!current())return;
      this._reference='';this.setData({forwardReceipt:'已转发给 '+target.name,forwardTarget:null});
    });
  },
  reminderPath(){return '/chat-reminders/'+this.data.screen+'/'+encoded(this.data.id);},
  async loadReminder(background=false){
    const generation=this._generation,revision=sessionRevision(),sequence=++this._reminderLoad;
    const current=()=>this._visible&&generation===this._generation&&revision===sessionRevision()&&sequence===this._reminderLoad;
    this._rememberedConsent=false;
    if(background!==true)this.setData({reminderReady:false,reminderHint:'正在读取提醒设置…'});
    try{
      const result=await call(this.reminderPath());
      if(!current())return;
      if(typeof result.muted!=='boolean')throw new Error();
      this.setData({reminderReady:true,reminderMuted:result.muted,reminderTemplate:result.template,reminderArmed:result.armed,
        reminderAuthorized:result.authorized,reminderCredits:result.credits,reminderHint:result.template?'':'服务尚未配置微信提醒模板'});
      if(result.authorized&&result.template)await this.checkRememberedConsent(result.template,current);
    }catch{if(current())this.setData({reminderReady:false,reminderHint:'提醒设置读取失败，点击重试'});}
  },
  async checkRememberedConsent(template:string,current:()=>boolean){
    try{
      const settings=await wx.getSetting({withSubscriptions:true});
      if(current())this._rememberedConsent=!!settings.subscriptionsSetting?.mainSwitch&&settings.subscriptionsSetting.itemSettings?.[template]==='accept';
    }catch{if(current())this._rememberedConsent=false;}
  },
  async setReminderMuted(event:WechatMiniprogram.CustomEvent<{value:boolean}>){
    if(!this.data.reminderReady||this.data.working)return;
    const muted=event.detail.value,previous=this.data.reminderMuted;
    await this.run(async current=>{
      this._reminderLoad++;
      this.setData({reminderMuted:muted});
      try{
        const result=await call(this.reminderPath()+'/mute','PUT',{muted});
        if(current()){
          this.setData({reminderMuted:result.muted});
          await this.loadReminder(true);
        }
      }catch(error){
        if(current()){
          this.setData({reminderMuted:previous});
          await this.loadReminder(true);
        }
        throw error;
      }
    });
  },
  async authorizeReminder(){
    await this.grantReminder(false);
  },
  async grantReminder(rememberedOnly:boolean){
    const template=this.data.reminderTemplate;
    if(!this.data.reminderReady||this.data.reminderMuted||!template||this._requestingConsent)return;
    if(rememberedOnly&&(!this._rememberedConsent||!this.data.reminderAuthorized))return;
    const generation=this._generation,revision=sessionRevision(),path=this.reminderPath();
    const current=()=>this._visible&&revision===sessionRevision()&&generation===this._generation;
    this._requestingConsent=true;
    try{
      const result=await wx.requestSubscribeMessage({tmplIds:[template]});
      if(!current())return;
      if(result[template]!=='accept'){this._rememberedConsent=false;this.setData({reminderHint:'微信未授权提醒'});return;}
      const login=await wx.login({timeout:8000});
      if(!current())return;
      const version=wx.getAccountInfoSync?.().miniProgram.envVersion;
      const environments={develop:'developer',trial:'trial',release:'formal'};
      const saved=await call(path,'PUT',{scope:'unmuted_chats',code:login.code,...(version?{environment:environments[version]}:{})});
      if(!current())return;
      this.setData({reminderAuthorized:saved.authorized,reminderCredits:saved.credits,reminderHint:''});
      if(!rememberedOnly)await this.checkRememberedConsent(template,current);
    }catch{if(current()){this._rememberedConsent=false;this.setData({reminderHint:'未获取提醒授权，点击重试'});}}
    finally{this._requestingConsent=false;}
  },
  viewConversation(){if(this.data.screen==='chat')hub('member',this.data.id);else this.openSettings();},
  composeMedia(){if(!this.data.threadView||this.data.working)return;this.saveDraft();wx.navigateTo({url:'/field/media-studio/index?kind='+this.data.screen+'&target='+encodeURIComponent(this.data.id)});},
  sentMedia(){wx.navigateTo({url:'/field/media-studio/index?screen=sent'});},
  backToTools(){if(this.data.cardTools){this.setData({pickKind:'',choices:[],moreChoices:false});this.fitComposer();}},
  tools(){this.closeSpeech();wx.hideKeyboard?.();this.setData({cardTools:!this.data.cardTools,pickKind:'',choices:[],moreChoices:false});this.fitComposer();},
  stageCard(card:DraftCard|null,title=''){
    this._reference='';this.setData({pendingCard:card,pendingTitle:title,cardTools:false,pickKind:'',choices:[],moreChoices:false});
  },
  discardCard(){this.stageCard(null);},
  async pickCard(event:Tap){
    const kind=event.currentTarget.dataset.kind as CardKind;
    if(this.data.working)return;
    if(kind==='location'){
      const revision=sessionRevision(),owner=this.data.self;
      wx.navigateTo({url:'/field/picker/index',events:{point:(point:Point)=>{
        if(revision===sessionRevision()&&owner===this.data.self)this.stageCard({kind,latitude:point.latitude,longitude:point.longitude},point.latitude.toFixed(5)+'，'+point.longitude.toFixed(5));
      }}});return;
    }
    this.setData({pickKind:kind,choices:[],moreChoices:false});
    await this.loadChoices();
  },
  async loadChoices(){
    const kind=this.data.pickKind,previous=this.data.choices;
    await this.run(async current=>{
      if(kind==='journal'){
        this.setData({choices:readJournals().reduce<typeof this.data.choices>((list,doc,bi)=>{
          const pages=journalPages(doc);
          return list.concat(pages.map((page,i)=>({id:pages.length===1?doc.id:'page-'+bi+'-'+i,bookId:doc.id,pageId:page.id,
            title:(doc.title||'未命名手帐')+(pages.length>1?' · 第'+(i+1)+'页':''),thumb:page.elements.find(e=>e.type==='photo')?.src||''})));
        },[])});return;
      }
      const path=kind==='post'?community+'/posts':'/api/v2/observations';
      const result=await api(path,'GET',{offset:previous.length,limit:30});
      if(!current()||this.data.pickKind!==kind)return;
      const choices=result.items.map((row:any)=>({id:row.id,title:row.title||row.speciesName||row.note||'待鉴定观察',thumb:kind==='post'?imageUrl(row.image||row.gallery?.[0]?.image):'',summary:[row.date,kind==='observation'?row.note?.slice(0,32):''].filter(Boolean).join(' · ')}));
      this.setData({choices:previous.concat(choices),moreChoices:choices.length===30});
    });
  },
  async chooseCard(event:Tap){
    const kind=this.data.pickKind,choice=this.data.choices.find(row=>row.id===event.currentTarget.dataset.id);
    if(!choice||!kind)return;
    if(kind!=='journal'){this.stageCard({kind,id:choice.id},choice.title);return;}
    await this.run(async current=>{
      const book=readJournals().find(row=>row.id===(choice.bookId||choice.id));
      const document=book&&choice.pageId?journalPageDocument(book,choice.pageId):book;
      if(!document)throw new Error('这份手账已移除，请重新选择。');
      const canvas=await getCanvas(this,'#chat-journal',document.width,document.height);
      await renderJournal(canvas,document,{owner:this});
      const file=await exportCanvas(canvas);
      try{
        if(!current())return;
        const photo=await uploadPhoto(file);
        if(current())this.stageCard({kind,media:photo.id,title:choice.title.slice(0,100)},choice.title);
      }finally{discardJournalOutput(file);}
    });
  },
  closeCard(){this._photoRequest++;this._sharedPhoto?.release?.();this._sharedPhoto=null;if(this.data.openedCard||this.data.openedId||this.data.cardImage||this.data.imageError)this.setData({openedId:'',openedCard:null,cardImage:'',imageError:''});},
  async readCardPhoto(){
    const sequence=++this._photoRequest,revision=sessionRevision();this.setData({imageError:''});
    try{
      const photo=await chatPhoto(this.data.openedId);
      if(sequence!==this._photoRequest||revision!==sessionRevision()){photo.release?.();return;}
      this._sharedPhoto?.release?.();this._sharedPhoto=photo;this.setData({cardImage:photo.path});
    }catch(error){if(sequence===this._photoRequest)this.setData({imageError:explain(error)});}
  },
  cardImageFailed(){this.setData({cardImage:'',imageError:'照片未能显示，请重试'});},
  async openCard(event:Tap){
    const line=this.data.lines.find(row=>row.id===event.currentTarget.dataset.id),card=line?.card;
    if(!line||!card)return;
    if(card.kind==='media'){if(card.available!==false)wx.navigateTo({url:'/field/media-studio/index?message='+encodeURIComponent(line.id)});return;}
    if(card.kind==='book'){if(card.available!==false&&card.id)wx.navigateTo({url:'/journal/received/index?remote='+encoded(card.id)});else this.setData({error:'这份共享手帐已不可访问。'});return;}
    if(card.kind==='journal'){wx.navigateTo({url:'/journal/shared/index?message='+encodeURIComponent(line.id)+'&title='+encodeURIComponent(card.title||'鸟友手帐')});return;}
    if(card.kind==='publication'&&card.contentType==='journal'&&card.id&&card.available!==false){wx.navigateTo({url:'/journal/shared/index?publication='+encodeURIComponent(card.id)});return;}
    if(card.kind==='post'||card.kind==='publication'){if(card.available!==false&&card.id)hub('record',card.id);return;}
    if(card.kind==='location'&&card.latitude!=null&&card.longitude!=null){wx.openLocation({latitude:card.latitude,longitude:card.longitude,name:'鸟友分享的位置',scale:16});return;}
    this.closeCard();this.setData({openedCard:card,openedId:line.id});
    if(card.hasPhoto)await this.readCardPhoto();
  },
  async send(){const draft=this.data.text,card=this.data.pendingCard,reply=this.data.replyTarget,body=draft.trim()||(card?'['+cardLabels[card.kind]+']':'');if(!body)return;if(reply&&!this.data.chatFeatures.replies){this.setData({error:'暂不支持引用消息，取消引用后可发送普通消息。'});return;}
    if(!this.data.working)void this.grantReminder(true);
    await this.run(async current=>{if(!this._reference)this._reference=key();const reference=this._reference;
      const path=this.data.screen==='group'?'/groups/'+encoded(this.data.id)+'/messages':'/messages/'+encoded(this.data.id);
      await call(path,'POST',{body,reference,...(card?{card}:{}),...(reply?{replyTo:reply.id}:{})});if(!current())return;
      if(this._reference===reference)this._reference='';if(this.data.text===draft){this.setData({text:''});if(this.data.replyTarget?.id===reply?.id)this.setData({replyTarget:null});}if(card)this.setData({pendingCard:null,pendingTitle:''});this.saveDraft();await this.refresh();
      if(current())this.latestMessages();});}
});
