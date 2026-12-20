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

Page({
  data:{...themeData(),error:'',
    cacheSize:'',guideSize:'',avatarSize:'',
    themeError:'',writingRoute:'在线写作服务',localWritingAvailable:false,localWritingSelected:false,tripChecking:false,tripStatus:'',displayCacheInfo:{files:0,kilobytes:0},
    speechChecking:false,speechStatus:'',
    guideCacheInfo:null as {files:number;kilobytes:number}|null,guideCacheError:'',guideCacheNotice:'',
    storageKB:0,fileStorage:null as Awaited<ReturnType<typeof fileStorageInfo>>|null,fileStorageBusy:false,fileStorageError:'',
    cacheInfo:null as PreviewCacheInfo|null,cacheError:'',cacheNotice:'',writingChecking:false,writingStatus:'',writingReady:false,
  },
  _visible:false,_fileStorageToken:0,_tripCheck:0,_writingCheck:0,_speechCheck:0,
  onShow(){this._visible=true;bindTheme(this,true);this.scheduleSettings();},
  onHide(){
    this.invalidate();
    this.setData({fileStorageBusy:false,tripChecking:false,writingChecking:false,speechChecking:false,
      ...(this.data.tripChecking?{tripStatus:'检查已暂停，可返回后重试。'}:{}),
      ...(this.data.writingChecking?{writingStatus:'检查已暂停，可返回后重试。'}:{}),
      ...(this.data.speechChecking?{speechStatus:'检查已暂停，可返回后重试。'}:{})});
  },
  invalidate(){
    this._visible=false;clearTimeout(this._settingsTimer);this._fileStorageToken++;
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
  openMicrophoneSettings(){wx.openSetting({fail:()=>this.setData({speechStatus:'未能打开权限设置，可在微信中手动管理麦克风权限。'})});},
  async checkSpeech(){if(this.data.speechChecking)return;if(sessionState()!=='active'){this.setData({speechStatus:'请先登录社区账号，再检查语音服务。'});return;}const revision=sessionRevision(),token=++this._speechCheck,current=()=>this._visible&&revision===sessionRevision()&&token===this._speechCheck;this.setData({speechChecking:true,speechStatus:'正在检查…'});try{const result=await api('/api/v1/journal/capabilities');if(current())this.setData({speechStatus:result.version===1&&result.asrEnabled?'语音转写已配置，可在会话中录音后转写；实际识别需网络。':'语音转写尚未启用，仍可直接输入文字。'});}catch(error){if(current())this.setData({speechStatus:errorText(error)});}finally{if(current())this.setData({speechChecking:false});}},
  cleanGuideCache(){
    try{const result=clearPublicGuideCache();this.setData({guideCacheNotice:'已清理 '+result.removed+' 张公开图鉴照片'+(result.remaining?'，'+result.remaining+' 张稍后可重试清理':'')+'。',guideCacheError:''});this.refreshSettings();}
    catch(error){this.setData({guideCacheError:errorText(error)});}
  },
  cleanPreviewCache(){
    if(!this.data.cacheInfo||(!this.data.cacheInfo.files&&!this.data.cacheInfo.entries))return;
    showAppModal({title:'清理手帐预览缓存？',content:'只移除可重新生成的缩略图与索引。手帐、撤销历史、帖子草稿、AI建议、观察原图和账号资料保留。',confirmText:'清理预览',success:reply=>{
      if(!reply.confirm||!this._visible)return;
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
  copyDiagnostics(){try{wx.setClipboardData({data:diagnosticText()});}catch(error){this.setData({error:errorText(error)});}},
});
