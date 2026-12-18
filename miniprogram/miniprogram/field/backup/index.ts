import {localRepository,isSampleObservation} from '../../services/repository';
import {hub,sessionState} from '../../services/community';
import {nativeOperation} from '../../services/native-deadline';
import {navigate} from '../../services/navigation';
import {readFieldNotes} from '../../services/field-notes';
import {readNoteFolders} from '../../services/note-folders';
import {flushFloatingNote} from '../../services/floating-note';
import {showAppModal} from '../../services/app-dialogs';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {readJournalShelf} from '../../services/journal-shelf';
import {readSavedPlaces} from '../../services/saved-places';
import {BackupInfo,exportLocalBackup,inspectLocalBackup,restoreLocalBackup} from '../../services/local-backup';
import {beijingDateTime} from '../../services/observation-context';
type Tap=WechatMiniprogram.TouchEvent;
const explain=(e:unknown)=>e instanceof Error?e.message:'备份操作未完成，现有资料仍保留。';
Page({
  data:{...themeData(),observations:[] as Array<{id:string;title:string;chosen:boolean}>,selectedObservations:0,listHeight:68,rows:[] as Array<{id:string;title:string;chosen:boolean}>,placeCount:0,noteCount:0,folderCount:0,includeNotes:true,selected:0,working:false,picking:false,sharing:false,status:'',error:'',
    readyPath:'',readySize:'',readyPhotos:0,importInfo:null as (BackupInfo&{date:string;size:string})|null},
  _visible:false,_disposed:false,_native:false,_generation:0,_importPath:'',
  onLoad(){bindTheme(this,true);},onReady(){if(!this._disposed)this.refresh();},onShow(){this._visible=true;},
  onHide(){this._visible=false;if(!this._native){this._generation++;if(this.data.working||this.data.picking||this.data.sharing)this.setData({working:false,picking:false,sharing:false,status:'操作已暂停，现有资料仍保留。'});}},onUnload(){unbindTheme(this);this._disposed=true;this.cancel();},
  refresh(){try{const journals=readJournalShelf(),places=readSavedPlaces();const observations=localRepository().list().filter(o=>!isSampleObservation(o)).map(o=>({id:o.id,title:(o.observedDate||'日期未知')+' · '+o.birdName,chosen:false}));
    this.setData({observations,selectedObservations:0,listHeight:Math.min(210,journals.length*68),rows:journals.map(j=>({id:j.id,title:j.title,chosen:true})),selected:journals.length,placeCount:places.length,noteCount:readFieldNotes().length,folderCount:readNoteFolders().length,error:''});}catch(e){this.setData({error:explain(e)});}},
  chooseObservation(event:Tap){
    if(this.data.working||this.data.picking||this.data.sharing)return;
    const id=event.currentTarget.dataset.id,all=this.data.selectedObservations!==this.data.observations.length;
    const observations=this.data.observations.map(o=>({...o,chosen:!id?all:o.id===id?!o.chosen:o.chosen}));
    this.setData({observations,selectedObservations:observations.filter(o=>o.chosen).length,readyPath:'',status:''});
  },
  journalCloud(){navigate({url:'/journal/sync/index'});},
  observationCloud(){hub(sessionState()==='active'?'observations':'account');},
  choose(event:Tap){if(this.data.working)return;const rows=this.data.rows.map(r=>r.id===event.currentTarget.dataset.id?{...r,chosen:!r.chosen}:r);this.setData({readyPath:'',rows,selected:rows.filter(r=>r.chosen).length});},
  all(){if(this.data.working)return;const chosen=this.data.selected!==this.data.rows.length;this.setData({readyPath:'',rows:this.data.rows.map(r=>({...r,chosen})),selected:chosen?this.data.rows.length:0});},
  toggleNotes(){if(!this.data.working)this.setData({readyPath:'',includeNotes:!this.data.includeNotes});},
  cancel(){this._generation++;this._native=false;if(!this._disposed)this.setData({working:false,picking:false,sharing:false,status:'操作已暂停，现有资料仍保留。'});},
  async generate(){if(this.data.working||this.data.picking||this.data.sharing||!this._visible)return;const generation=++this._generation;this.setData({working:true,error:'',status:'正在读取收藏与手帐…',readyPath:''});
    try{if(this.data.includeNotes&&!flushFloatingNote())throw Error('浮窗笔记尚未保存，请先保留文字或另存一份。');const result=await exportLocalBackup(this.data.rows.filter(r=>r.chosen).map(r=>r.id),{observationIds:this.data.observations.filter(o=>o.chosen).map(o=>o.id),includeNotes:this.data.includeNotes,current:()=>!this._disposed&&generation===this._generation,progress:status=>{if(generation===this._generation)this.setData({status});}});
      if(this._disposed||generation!==this._generation)return;this.setData({readyPath:result.path,readySize:(result.info.bytes/1024/1024).toFixed(2)+' MiB',readyPhotos:result.info.photos,status:'备份文件已生成。请继续发送或另存到微信之外。'});
    }catch(e){if(generation===this._generation)this.setData({error:explain(e),status:''});}finally{if(generation===this._generation)this.setData({working:false});}
  },
  async share(){const path=this.data.readyPath;if(!path||this.data.working||this.data.picking||this.data.sharing||!this._visible)return;if(typeof wx.shareFileMessage!=='function'){this.setData({error:'当前微信不支持发送备份文件，请更新微信后再导出。'});return;}const generation=++this._generation;this._native=true;this.setData({sharing:true,error:'',status:'正在打开文件分享，可取消等待。'});try{await nativeOperation<unknown>((success,fail)=>wx.shareFileMessage({filePath:path,fileName:'羽迹本机资料备份.birdbackup',success,fail}),'备份文件尚未发送，可再次操作。','original-backup-share');if(!this._disposed&&generation===this._generation)this.setData({status:'已从文件发送界面返回。请确认文件已在电脑或手机「文件」中保存，再清除小程序全部数据。'});}catch(e){if(!this._disposed&&generation===this._generation)this.setData({error:/cancel/i.test(String((e as {errMsg?:string})?.errMsg||''))?'':explain(e)});}finally{if(!this._disposed&&generation===this._generation){this._native=false;this.setData({sharing:false});}}},
  async chooseBackup(){if(this.data.working||this.data.picking||this.data.sharing||!this._visible)return;if(typeof wx.chooseMessageFile!=='function'){this.setData({error:'当前微信暂不支持选择备份文件，请更新后重试。'});return;}const generation=++this._generation;this._native=true;this.setData({picking:true,error:''});try{const result=await nativeOperation<{tempFiles:Array<{path:string}>}>((success,fail)=>wx.chooseMessageFile({count:1,type:'file',extension:['birdbackup'],success,fail}),'备份文件选择未完成，请重试。','original-backup-picker');if(this._disposed||generation!==this._generation)return;const file=result.tempFiles[0];if(!file)throw Error('没有选到备份文件。');const info=inspectLocalBackup(file.path);this._importPath=file.path;this.setData({importInfo:{...info,date:beijingDateTime(info.created),size:(info.bytes/1024/1024).toFixed(2)+' MiB'},status:'已读取备份目录；确认恢复时会校验全部素材。'});}catch(e){if(!this._disposed&&generation===this._generation){this._importPath='';this.setData({error:/cancel/i.test(String((e as {errMsg?:string})?.errMsg||''))?'':explain(e),importInfo:null});}}finally{if(!this._disposed&&generation===this._generation){this._native=false;this.setData({picking:false});}}},
  async restore(){if(this.data.working||this.data.picking||this.data.sharing||!this._visible||!this._importPath||!this.data.importInfo)return;const generation=this._generation,path=this._importPath;
    try{const reply=await showAppModal({title:'合并恢复这份备份？',content:'本次含 '+(this.data.importInfo?.observations||0)+' 条私人观察。保留现有资料。内容冲突时新增恢复副本，同名文件夹合并；全部资料与素材校验成功后一次保存。',confirmText:'合并恢复'});
      if(reply.confirm&&!this._disposed&&this._visible&&generation===this._generation&&path===this._importPath)await this.performRestore();
    }catch(e){if(!this._disposed)this.setData({error:explain(e)});}
  },
  async performRestore(){if(this.data.working||this.data.picking||this.data.sharing||!this._visible||!this._importPath)return;const generation=++this._generation,path=this._importPath;this.setData({working:true,error:'',status:'正在校验备份…'});
    try{const result=await restoreLocalBackup(path,{restoreObservations:!!this.data.importInfo?.observations,current:()=>!this._disposed&&generation===this._generation,progress:status=>{if(generation===this._generation)this.setData({status});}});
      if(this._disposed||generation!==this._generation)return;this._importPath='';this.refresh();this.setData({importInfo:null,status:'已恢复 '+(result.observations||0)+' 条观察、'+result.places+' 个收藏地点、'+result.journals+' 份手帐'+(result.copies?'（其中 '+result.copies+' 份为恢复副本）':'')+'、'+result.notes+'篇笔记与'+result.folders+'个文件夹'+(result.noteCopies?'（'+result.noteCopies+'篇笔记恢复副本）':'')+'。现有原件保留。'});
    }catch(e){if(generation===this._generation)this.setData({error:explain(e),status:''});}finally{if(generation===this._generation)this.setData({working:false});}
  },
  reading(){if(!this.data.working&&!this.data.picking&&!this.data.sharing)navigate({url:'/journal/library-backup/index'});},
  originals(e:WechatMiniprogram.TouchEvent){if(!this.data.working&&!this.data.picking&&!this.data.sharing)navigate({url:'/portable/transfer/index?kind='+(e.currentTarget.dataset.kind==='encounter'?'encounter':'studio')});},
  cloud(){wx.navigateTo({url:'/field/cloud-vault/index'});},
  back(){if(this.data.working||this.data.picking||this.data.sharing){this.cancel();return;}wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/profile/index'})});}
});
