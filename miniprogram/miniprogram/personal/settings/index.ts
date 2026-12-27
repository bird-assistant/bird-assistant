import {fileStorageInfo} from '../services/file-storage-info';
import {displayMediaCacheInfo,clearDisplayMediaCache} from '../../services/display-media-cache';
import {publicGuideCacheInfo,clearPublicGuideCache} from '../../services/public-guide-photos';
import {previewCacheInfo,clearPreviewCache,PreviewCacheInfo} from '../services/preview-cache';
import {inspectWritingConnection,usesLocalWriting,writingConnectionName,LOCAL_WRITING_SETTING} from '../../services/writing-network';
import {diagnosticText} from '../../services/diagnostics';
import {themeData,bindTheme,unbindTheme,setThemeChoice,ThemeChoice} from '../../services/theme';
import {showAppModal} from '../../services/app-dialogs';
import {api,hub,sessionState,sessionRevision} from '../../services/community';
import {navigate} from '../../services/navigation';
import {errorText} from '../../services/media';
import {liveAreaEnabled,setLiveArea} from '../../services/approximate-area';

Page({
  data:{androidCode:'',pairBusy:false,...themeData(),error:'',areaEnabled:false,areaWorking:false,
    cacheSize:'',guideSize:'',avatarSize:'',
    themeError:'',writingRoute:'在线写作服务',localWritingAvailable:false,localWritingSelected:false,tripReady:false,tripChecking:false,tripStatus:'',displayCacheInfo:{files:0,kilobytes:0},
    speechReady:false,speechChecking:false,speechStatus:'',
    guideCacheInfo:null as {files:number;kilobytes:number}|null,guideCacheError:'',guideCacheNotice:'',
    storageKB:0,fileStorage:null as Awaited<ReturnType<typeof fileStorageInfo>>|null,fileStorageBusy:false,fileStorageError:'',
    cacheInfo:null as PreviewCacheInfo|null,cacheError:'',cacheNotice:'',writingChecking:false,writingStatus:'',writingReady:false,
  },
  _visible:false,_fileStorageToken:0,_tripCheck:0,_writingCheck:0,_speechCheck:0,
  onShow(){this._visible=true;bindTheme(this,true);this.setData({areaEnabled:liveAreaEnabled(),areaWorking:false});this.scheduleSettings();},
  onHide(){
    this.invalidate();
    this.setData({fileStorageBusy:false,tripChecking:false,writingChecking:false,speechChecking:false,
      ...(this.data.tripChecking?{tripStatus:'检查已暂停，可返回后重试。'}:{}),
      ...(this.data.writingChecking?{writingStatus:'检查已暂停，可返回后重试。'}:{}),
      ...(this.data.speechChecking?{speechStatus:'检查已暂停，可返回后重试。'}:{})});
  },
  _pairTimer:0,
  async androidLink(e:WechatMiniprogram.TouchEvent){
    if(this.data.pairBusy)return;
    if(sessionState()!=='active'){hub('account');return;}
    const revision=sessionRevision(), revoke=e.currentTarget.dataset.id==='revoke',privateData=e.currentTarget.dataset.id==='originals';
    const current=()=>this._visible&&sessionRevision()===revision;
    const answer=await showAppModal(revoke?
      {title:'断开安卓端？',content:'将同时撤销当前连接和未使用的连接码。',confirmText:'断开'}:
      {title:privateData?'允许安卓访问私人原稿？':'连接自己的安卓设备？',content:(privateData?'额外允许读取和上传私人原稿、备份安卓收藏地点。仅连接自己的设备。':'')+'仅在自己的羽迹应用输入。连接一小时，可收发私信、发帖、答题和更换内置头像。也可读取、保存、分享和撤回在线手帐，授权网页阅读。使用 AI 排版时仅发送所选缩图和提示词。不会自动上传本机原稿。请勿转发连接码。',confirmText:'生成连接码'});
    if(!answer.confirm||!current())return;
    this.setData({pairBusy:true,androidCode:''});
    try{
      const result=await api('/api/v1/community/android/link',revoke?'DELETE':'POST',revoke?undefined:{journals:true,privateData});
      if(!current())return;
      if(revoke){await showAppModal({title:'已断开',content:'连接码与安卓会话均已失效。',showCancel:false});return;}
      if(!/^[A-Z2-9]{12}$/.test(result.code))throw Error();
      clearTimeout(this._pairTimer);
      this.setData({androidCode:result.code.match(/.{4}/g).join(' ')});
      this._pairTimer=setTimeout(()=>this.setData({androidCode:''}),120000);
    }catch{
      if(current())await showAppModal({title:'连接服务暂不可用',content:'请检查登录状态和网络，并确认服务器已启用安卓连接。',showCancel:false});
    }finally{if(this._visible)this.setData({pairBusy:false});}
  },
  invalidate(){
    clearTimeout(this._pairTimer);this.setData({androidCode:'',pairBusy:false});
    this._visible=false;this._areaSeq++;clearTimeout(this._settingsTimer);this._fileStorageToken++;
    this._tripCheck++;this._writingCheck++;this._speechCheck++;
  },
  onUnload(){this.invalidate();unbindTheme(this);},
  back(){wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/profile/index'})});},
  menu(e:WechatMiniprogram.TouchEvent){
    const id=e.currentTarget.dataset.id;
    if(id==='backup')navigate({url:'/field/backup/index'});
    if(id==='account')hub('account');
  },
  openCaptureRecovery(){wx.navigateTo({url:'/field/capture-recovery/index'});},
  cleanDisplayCache(){try{clearDisplayMediaCache();this.setData({cacheNotice:'头像与封面缓存已清理，下次查看时重新读取。'});this.refreshSettings();}catch(error){this.setData({cacheError:errorText(error)});}},
  chooseAppTheme(event:WechatMiniprogram.TouchEvent){
    const value=String(event.currentTarget.dataset.theme);if(!['system','light','dark'].includes(value))return;
    try{setThemeChoice(value as ThemeChoice);this.setData({themeError:''});}catch{this.setData({themeError:'外观偏好未能保存，请重试。'});}
  },
  async inspectFileStorage(){if(this.data.fileStorageBusy)return;const token=++this._fileStorageToken,current=()=>this._visible&&token===this._fileStorageToken;this.setData({fileStorageBusy:true,fileStorageError:''});try{const value=await fileStorageInfo(current);if(current())this.setData({fileStorage:value});}catch(error){if(current())this.setData({fileStorageError:errorText(error)});}finally{if(token===this._fileStorageToken)this.setData({fileStorageBusy:false});}},
  _settingsTimer:0 as ReturnType<typeof setTimeout>,
  scheduleSettings(){
    clearTimeout(this._settingsTimer);
    this._settingsTimer=setTimeout(()=>{if(this._visible)this.refreshSettings();},240);
  },
  cacheSizeLabel(kb:number){return kb>=1024?(kb/1024).toFixed(1)+' MB':kb+' KB';},
  refreshSettings(){
    const displayCacheInfo=displayMediaCacheInfo();this.setData({displayCacheInfo,avatarSize:this.cacheSizeLabel(displayCacheInfo.kilobytes),writingRoute:writingConnectionName(),localWritingAvailable:wx.getDeviceInfo?.().platform==='devtools',localWritingSelected:usesLocalWriting()});
    try{const guideCacheInfo=publicGuideCacheInfo();this.setData({guideCacheInfo,guideSize:this.cacheSizeLabel(guideCacheInfo.kilobytes),guideCacheError:''});}catch(error){this.setData({guideCacheInfo:null,guideCacheError:errorText(error)});}
    try{const cacheInfo=previewCacheInfo();this.setData({storageKB:wx.getStorageInfoSync().currentSize,cacheInfo,cacheSize:this.cacheSizeLabel(cacheInfo.kilobytes),cacheError:''});}
    catch(error){this.setData({cacheInfo:null,cacheError:errorText(error)});}
  },
  appearanceSettings(){navigate({url:'/personal/appearance/index'});},
  _areaSeq:0,
  async toggleArea(){
    if(!this._visible||this.data.areaWorking)return;
    if(sessionState()!=='active'){hub('account');return;}
    const turn=++this._areaSeq,revision=sessionRevision(),enable=!this.data.areaEnabled;
    const current=()=>this._visible&&turn===this._areaSeq&&revision===sessionRevision();
    this.setData({areaWorking:true,error:''});
    try{
      if(enable){
        const answer=await showAppModal({title:'按附近鸟种筛选候选？',content:'开启后，每次开始实时识别时，羽迹会尝试获取微信模糊位置，将按经纬度一位小数取整的区域中心传给识别服务。不会自动标记观测点。可随时关闭。',confirmText:'允许辅助',cancelText:'暂不开启'});
        if(!answer.confirm||!current())return;
      }
      await setLiveArea(enable,current);
      if(current())this.setData({areaEnabled:liveAreaEnabled()});
    }catch{if(current())this.setData({error:'设置未保存，请检查存储空间或微信定位权限。实时识别仍可用。',areaEnabled:liveAreaEnabled()});}
    finally{if(current())this.setData({areaWorking:false});}
  },
  openMicrophoneSettings(){wx.openSetting({fail:()=>this.setData({speechReady:false,speechStatus:'未能打开权限设置，可在微信中手动管理麦克风权限。'})});},
  async checkSpeech(){if(this.data.speechChecking)return;if(sessionState()!=='active'){this.setData({speechReady:false,speechStatus:'请先登录社区账号，再检查语音服务。'});return;}const revision=sessionRevision(),token=++this._speechCheck,current=()=>this._visible&&revision===sessionRevision()&&token===this._speechCheck;this.setData({speechReady:false,speechChecking:true,speechStatus:'正在检查语音转写服务…'});try{const result=await api('/api/v1/journal/capabilities');if(current()){const speechReady=result.version===1&&result.asrEnabled===true;this.setData({speechReady,speechStatus:speechReady?'语音转写已就绪，使用时需联网。':'语音转写尚未启用，仍可直接输入文字。'});}}catch(error){if(current())this.setData({speechStatus:errorText(error)});}finally{if(current())this.setData({speechChecking:false});}},
  cleanGuideCache(){
    try{const result=clearPublicGuideCache();this.setData({guideCacheNotice:'已清理 '+result.removed+' 张公开图鉴照片'+(result.remaining?'，'+result.remaining+' 张稍后可重试清理':'')+'。',guideCacheError:''});this.refreshSettings();}
    catch(error){this.setData({guideCacheError:errorText(error)});}
  },
  cleanPreviewCache(){
    if(!this.data.cacheInfo||(!this.data.cacheInfo.files&&!this.data.cacheInfo.entries))return;
    showAppModal({title:'清理手帐预览缓存？',content:'仅清理缩略图与缓存，不影响手帐、草稿与原图。',confirmText:'清理预览',success:reply=>{
      if(!reply.confirm||!this._visible)return;
      try{const result=clearPreviewCache();this.setData({cacheNotice:result.failed?'部分缓存清理失败，请稍后重试。':'预览缓存已清理，下次打开手帐时重新生成。'});this.refreshSettings();}
      catch(error){this.setData({cacheError:errorText(error)});}
    }});
  },
  toggleLocalWriting(event:WechatMiniprogram.CustomEvent<{value:boolean}>){
    if(wx.getDeviceInfo?.().platform!=='devtools')return;
    try{wx.setStorageSync(LOCAL_WRITING_SETTING,event.detail.value===true);this._writingCheck++;this.setData({localWritingSelected:usesLocalWriting(),writingRoute:writingConnectionName(),writingChecking:false,writingReady:false,writingStatus:''});}catch{this.setData({writingReady:false,writingStatus:'写作连接偏好未能保存，请重试。'});}
  },
  async checkTrip(){
    if(this.data.tripChecking)return;if(sessionState()!=='active'){this.setData({tripReady:false,tripStatus:'请先登录羽迹，再检查出行顾问。'});return;}const generation=++this._tripCheck,revision=sessionRevision();
    const current=()=>generation===this._tripCheck&&this._visible&&revision===sessionRevision()&&sessionState()==='active';
    this.setData({tripReady:false,tripChecking:true,tripStatus:'正在检查出行顾问…'});
    try{const result=await api('/api/v1/map/trip-capabilities');if(!current())return;
      const tripReady=result.version===1&&result.configured===true&&result.budgetedLookups===1;
      this.setData({tripReady,tripStatus:tripReady?'出行顾问已就绪。':result.configured===false?'出行顾问暂未配置。':'出行顾问服务暂不可用。'});
    }catch(error){if(current())this.setData({tripStatus:'出行顾问检查未完成：'+errorText(error)});}
    finally{if(generation===this._tripCheck&&this._visible)this.setData({tripChecking:false});}
  },
  async checkWriting(){
    if(this.data.writingChecking)return;
    if(!usesLocalWriting()&&sessionState()!=='active'){this.setData({writingStatus:'请先登录羽迹，再检查手机写作服务。',writingReady:false});return;}
    const generation=++this._writingCheck,revision=sessionRevision();this.setData({writingChecking:true,writingStatus:'正在检查服务配置…',writingReady:false});
    const current=()=>this._visible&&generation===this._writingCheck&&revision===sessionRevision()&&(usesLocalWriting()||sessionState()==='active');
    try{const result=await inspectWritingConnection();
      if(current())this.setData({writingReady:true,writingStatus:result.name+'AI 写作服务已就绪。'});
    }catch(error){if(current())this.setData({writingReady:false,writingStatus:errorText(error)});}
    finally{if(current())this.setData({writingChecking:false});}
  },
  copyDiagnostics(){try{wx.setClipboardData({data:diagnosticText()});}catch(error){this.setData({error:errorText(error)});}},
});
