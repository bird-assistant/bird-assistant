import {batches,journalSize} from '../services/local-backup';
import {pairing,sendToDesk} from '../services/desk';
import {archivePath,listArchives,removeVerified,SavedArchive} from '../services/rescue-files';
import {readJournals} from '../../services/journal-model';
import {protectedDirectory} from '../../services/protected-local-data';
import * as account from '../services/account-backup';
import {readPostDrafts} from '../../services/post-draft';
import {backupClock} from '../../services/backup-clock';
import type {SyncScope} from '../services/sync-records';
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
import {BackupInfo,exportLocalBackup,inspectLocalBackup,restoreLocalBackup} from '../services/local-backup';
import {beijingDateTime} from '../../services/observation-context';
type Tap=WechatMiniprogram.TouchEvent;
const explain=(e:unknown)=>e instanceof Error?e.message:'备份失败。';
Page({
  data:{...themeData(),archives:[] as SavedArchive[],archivesOpen:false,progress:0,throughDesk:false,androidMode:false,includePlaces:true,omitted:0,postCount:0,includePosts:false,automatic:false,cloudStatus:'',cloudOwner:'',cloudRows:[] as Array<{id:string;date:string;size:string}>,observations:[] as Array<{id:string;title:string;chosen:boolean}>,selectedObservations:0,listHeight:68,rows:[] as Array<{id:string;title:string;chosen:boolean;image:string;detail:string}>,placeCount:0,noteCount:0,folderCount:0,includeNotes:true,selected:0,working:false,picking:false,sharing:false,status:'',error:'',
    readyPath:'',readySize:'',readyPhotos:0 as number|string,importInfo:null as (BackupInfo&{date:string;size:string})|null},
  _directory:null as Awaited<ReturnType<typeof account.directory>>|null,
  _cloudImport:null as SyncScope|null,
  _scanEpoch:0,_folder:'',_visible:false,_disposed:false,_native:false,_generation:0,_importPath:'',
  onLoad(query?:{target?:string}){bindTheme(this,true);if(query?.target==='android')this.setData({androidMode:true});},onReady(){if(!this._disposed)this.refresh();},onShow(){this._visible=true;this.cloudState();
    if(this._folder&&this._folder!==protectedDirectory()){this.cancel();this.setData({archives:[],archivesOpen:false,readyPath:'',rows:[],observations:[],selected:0,selectedObservations:0});this.refresh();}
  },
  onHide(){this._visible=false;this._directory=null;this.setData({cloudRows:[],cloudOwner:''});if(!this._native){if(this._cloudImport)this.clearImport();this._generation++;if(this.data.working||this.data.picking||this.data.sharing)this.setData({working:false,picking:false,sharing:false,status:'操作已暂停。'});}},onUnload(){this._scanEpoch++;this.clearImport();unbindTheme(this);this._disposed=true;this.cancel();},
  refresh(){try{const shelf=readJournalShelf(),places=readSavedPlaces();
    const originals=readJournals(),byId=new Map(originals.map(j=>[j.id,j]));
    const journals=originals.map(d=>{
      const row=shelf.find(r=>r.id===d.id);
      return {id:d.id,title:d.title,chosen:true,image:row?.thumbnail||row?.cover||'',
        detail:(d.updatedAt?beijingDateTime(d.updatedAt):'日期未知')+' · '+(d.pages?.length||1)+' 页'};
    });
    const epoch=++this._scanEpoch,cache=new Map<string,number>();
    this._folder=protectedDirectory();
    const measure=(i:number)=>{
      if(this._disposed||epoch!==this._scanEpoch||i>=journals.length)return;
      const row=journals[i];let size='素材待读取';
      try{size=(journalSize(byId.get(row.id)!,cache)/1048576).toFixed(2)+' MiB';}catch{}
      if(this.data.rows[i]?.id===row.id)this.setData({['rows['+i+'].detail']:row.detail+' · '+size});
      setTimeout(()=>measure(i+1),0);
    };
    setTimeout(()=>measure(0),0);const android=this.data.androidMode;
    const all=localRepository().list().filter(o=>!isSampleObservation(o));
    const observations=all.filter(o=>!android||o.imagePath&&(o.mediaKind==='audio'?/\.(mp3|m4a|aac|wav|ogg|mp4)$/i.test(o.imagePath):
      o.mediaKind==='video'?/\.(mp4|mov)$/i.test(o.imagePath):!/\.(gif|bmp|heic|heif|mp4|mov|mp3|m4a|aac|wav|ogg)$/i.test(o.imagePath)))
      .map(o=>({id:o.id,title:(android?(o.mediaKind==='audio'?'录音 · ':o.mediaKind==='video'?'视频 · ':'照片 · '):'')+(o.observedDate||'日期未知')+' · '+o.birdName,chosen:android}));
    let postCount=0,postError='';
    try{if(!android)postCount=readPostDrafts().length;}catch{postError='帖子草稿暂不可读，可先分开导出其他资料。';}
    this.setData({postCount,observations,omitted:all.length-observations.length,selectedObservations:android?observations.length:0,listHeight:Math.min(210,journals.length*68),rows:journals,selected:journals.length,placeCount:places.length,noteCount:readFieldNotes().filter(n=>!android||!n.deletedAt).length,folderCount:readNoteFolders().length,error:postError});}catch(e){this.setData({error:explain(e)});}},
  chooseObservation(event:Tap){
    if(this.data.working||this.data.picking||this.data.sharing)return;
    const id=event.currentTarget.dataset.id,all=this.data.selectedObservations!==this.data.observations.length;
    const observations=this.data.observations.map(o=>({...o,chosen:!id?all:o.id===id?!o.chosen:o.chosen}));
    this.setData({observations,selectedObservations:observations.filter(o=>o.chosen).length,readyPath:'',status:'',throughDesk:false,error:''});
  },
  locateLibrary(){hub('account');},
  journalCloud(){navigate({url:'/field/sync/index'});},
  observationCloud(){hub(sessionState()==='active'?'observations':'account');},
  choose(event:Tap){if(this.data.working||this.data.picking||this.data.sharing)return;const rows=this.data.rows.map(r=>r.id===event.currentTarget.dataset.id?{...r,chosen:!r.chosen}:r);this.setData({readyPath:'',throughDesk:false,status:'',error:'',rows,selected:rows.filter(r=>r.chosen).length});},
  all(){if(this.data.working||this.data.picking||this.data.sharing)return;const chosen=this.data.selected!==this.data.rows.length;this.setData({readyPath:'',status:'',throughDesk:false,error:'',rows:this.data.rows.map(r=>({...r,chosen})),selected:chosen?this.data.rows.length:0});},
  togglePlaces(){if(this.data.androidMode&&!this.data.working&&!this.data.sharing&&!this.data.picking)this.setData({readyPath:'',status:'',throughDesk:false,error:'',includePlaces:!this.data.includePlaces});},
  togglePosts(){if(!this.data.working)this.setData({readyPath:'',status:'',throughDesk:false,error:'',includePosts:!this.data.includePosts});},
  clearImport(){
    if(this._cloudImport)account.removeTransfer(this._importPath);
    this._cloudImport=null;this._importPath='';
    if(!this._disposed)this.setData({importInfo:null});
  },
  cloudState(){
    try{
      const pref=account.preference();
      this.setData({automatic:!!pref,cloudStatus:pref?(pref.warning||'上次确认备份 · '+beijingDateTime(pref.created)):'自动备份未开启'});
    }catch{this.setData({cloudStatus:'本机备份状态暂不可读。'});}
  },
  stopAuto(){
    try{account.disableAuto();backupClock(false);this.cloudState();this.setData({status:'自动备份已关闭，已存云端版本会保留。'});}
    catch{this.setData({error:'暂未确认关闭，请重试。'});}
  },
  async accountAction(event:Tap){
    if(!this._visible||this._disposed||this.data.working||this.data.picking||this.data.sharing)return;
    const action=String(event.currentTarget.dataset.action),id=String(event.currentTarget.dataset.id||'');
    const generation=++this._generation,current=()=>!this._disposed&&this._visible&&generation===this._generation;
    const work={current,progress:(status:string)=>{if(current())this.setData({status});}};
    if(action==='list'){this._directory=null;this.setData({cloudRows:[],cloudOwner:''});}
    this.setData({working:true,throughDesk:false,error:'',status:'正在检查私人副本…'});
    try{
      const dir=action==='list'?await account.directory(work):this._directory;
      if(!current())return;
      if(!dir)throw Error('请先检查账号和云端副本。');
      account.assertAccount(dir.scope);
      const copy=dir.items.find(r=>r.id===id);
      if(action==='download'&&copy){
        this.clearImport();
        const file=await account.download(dir.scope,copy,work);
        if(!current()){account.removeTransfer(file.path);return;}
        this._cloudImport=dir.scope;this._importPath=file.path;
        this.setData({importInfo:{...file.info,date:beijingDateTime(file.info.created),size:(file.info.bytes/1048576).toFixed(2)+' MiB'},status:'已核验下载文件。请在下方「从备份恢复」核对内容后确认。'});
        wx.pageScrollTo?.({selector:'#backup-restore',duration:250});return;
      }
      if(action==='list'){
        this._directory=dir;
        this.setData({cloudOwner:dir.scope.name,cloudRows:dir.items.map(r=>({id:r.id,date:beijingDateTime(r.created),size:(r.bytes/1048576).toFixed(2)+' MiB'})),status:dir.items.length?'请选择要下载的版本。':'当前账号还没有私人备份。'});return;
      }
      const auto=action==='auto'||account.preference()?.owner===dir.scope.owner,remove=action==='delete';
      if(remove&&!copy||!['save','auto','delete'].includes(action))throw Error('请重新检查副本。');
      this.setData({status:''});
      const reply=await showAppModal({title:remove?'删除这个云端版本？':auto?'开启或更新私人备份？':'上传一次私人备份？',
        content:remove?'将永久移除 '+beijingDateTime(copy!.created)+' 的云端副本并关闭自动备份，本机资料不受影响。':
          '将本机手帐、草稿、观察、笔记与地点（含原图和位置）备份到「'+dir.scope.name+'」的私人空间。保留最近两版。'+(auto?'首次立即上传，之后在前台使用无线局域网时每 15 分钟检查更改。':'本次使用当前网络。'),
        confirmText:remove?'删除副本':'确认上传'});
      if(!reply.confirm||!current())return;
      account.assertAccount(dir.scope);
      if(remove){await account.forget(dir.scope,id,work);if(current())this.clearImport();}
      else{
        if(!flushFloatingNote())throw Error('随手记尚未保存，请先保留文字。');
        await account.upload(dir,auto,work);
        if(auto&&current())backupClock(true);
      }
      if(current()){this._directory=null;this.cloudState();this.setData({cloudRows:[],cloudOwner:'',status:remove?'已移除该版本。':'云端已确认保存，重新检查可查看版本。'});}
    }catch(e){if(current())this.setData({status:'',error:explain(e)});}
    finally{if(current())this.setData({working:false});}
  },
  toggleNotes(){if(!this.data.working)this.setData({readyPath:'',status:'',throughDesk:false,error:'',includeNotes:!this.data.includeNotes});},
  cancel(){this._generation++;this._native=false;if(!this._disposed)this.setData({working:false,picking:false,sharing:false,status:'操作已暂停。'});},
  reloadArchives(){
    if(this._disposed)return;
    try{this.setData({archives:listArchives(),archivesOpen:true});}catch{this.setData({error:'备份目录暂不可读。'});}
  },
  async resend(e:Tap){
    if(this.data.working||this.data.sharing||this.data.picking||this._folder!==protectedDirectory())return;
    const row=this.data.archives[Number(e.currentTarget.dataset.index)];
    if(!row?.valid)return;
    this.setData({readyPath:archivePath(row),readySize:row.size,readyPhotos:'',error:'',status:''});
    await this.share();
  },
  async verifyCopy(e:Tap){
    const row=this.data.archives[Number(e.currentTarget.dataset.index)];
    if(!row?.valid||!row.manual||this.data.working||this.data.sharing||this.data.picking||this._folder!==protectedDirectory())return;
    const epoch=++this._generation,current=()=>this._visible&&!this._disposed&&this._generation===epoch&&this._folder===protectedDirectory();
    this.setData({picking:true,status:'请从文件传输助手选回同一份文件核对。',error:''});
    this._native=true;
    try{
      const res=await nativeOperation<{tempFiles:Array<{path:string}>}>((success,fail)=>wx.chooseMessageFile({count:1,type:'file',extension:['birdbackup'],success,fail}),'已停止核对。','original-backup-picker');
      this._native=false;
      if(!current())return;
      this.setData({status:'正在逐字节核对副本…'});
      const ok=await removeVerified(row,res.tempFiles[0].path,current,async()=>{
        const reply=await showAppModal({title:'副本校验一致',content:'请确认已另存到微信之外。仅移除这份 '+row.size+' 的本机导出文件。手帐、原件与其他备份均保留。',confirmText:'已另存，移除',cancelText:'继续保留'});
        return !!reply.confirm;
      });
      if(current()){
        if(ok&&this.data.readyPath===archivePath(row))this.setData({readyPath:''});
        this.reloadArchives();this.setData({status:ok?'已移除这一份导出副本。':'文件保留。'});
      }
    }catch{if(current())this.setData({error:'未能确认相同的外部副本，未清理。',status:''});}
    finally{if(epoch===this._generation){this._native=false;this.setData({picking:false});}}
  },
  async desk(){
    if(this.data.working||this.data.picking||this.data.sharing||!this._visible)return;
    const epoch=++this._generation,root=protectedDirectory();
    const current=()=>this._visible&&!this._disposed&&this._generation===epoch&&root===protectedDirectory();
    this.setData({working:true,error:'',readyPath:'',status:'请扫描自己电脑上的接收码。',progress:0,throughDesk:true});
    this._native=true;
    try{
      const code=await nativeOperation<{result:string}>((success,fail)=>wx.scanCode({onlyFromCamera:true,scanType:['qrCode'],success,fail}),'扫码未完成，请重新扫码。','original-backup-picker');
      for(let i=0;i<15&&!this._visible&&!this._disposed;i++)await new Promise<void>(r=>setTimeout(r,60));
      this._native=false;
      if(!current())return;
      if(this._folder!==root)throw Error('资料空间已变化，请重新打开。');
      const peer=pairing(code.result),d=this.data;
      const ids=d.rows.filter(r=>r.chosen).map(r=>r.id);
      const answer=await showAppModal({title:'发到自己的电脑？',content:'接收地址 '+peer.ip+'。将传输 '+ids.length+' 份手帐、'+d.selectedObservations+' 条观察和勾选的其他资料，包含原件、编辑历史和可能的定位。仅扫描自己电脑上的码。',confirmText:'确认传输',cancelText:'取消'});
      if(!current())return;
      if(!answer.confirm){this.setData({status:'已取消，未传输。'});return;}
      if(d.includeNotes&&!flushFloatingNote())throw Error('请先保存随手记。');
      this.setData({status:'正在核对原件并自动分批…'});
      await new Promise<void>(r=>setTimeout(r,20));
      if(!current())return;
      const selection={current,observationIds:d.observations.filter(o=>o.chosen).map(o=>o.id),
        includeNotes:d.includeNotes&&!!(d.noteCount||(!d.androidMode&&d.folderCount)),includePlaces:(!d.androidMode||d.includePlaces)&&!!d.placeCount,includePosts:!d.androidMode&&d.includePosts&&!!d.postCount,android:d.androidMode};
      const plans=batches(ids,selection);
      this.setData({status:'连接电脑 · 共 '+plans.length+' 份文件，请保持页面打开'});
      let last=-1;
      await sendToDesk(peer,plans,selection,(n,status)=>{
        const progress=Math.floor(n);
        if(current()&&(progress!==last||status.includes('核对'))){this.setData({progress,status});last=progress;}
      });
    }catch(e){if(current())this.setData({error:/cancel/i.test(String((e as any)?.errMsg||e))?'已取消扫码。原件保留。':explain(e),status:''});}
    finally{if(this._generation===epoch){this._native=false;this.setData({working:false});}}
  },
  async generate(){if(this.data.working||this.data.picking||this.data.sharing||!this._visible)return;const generation=++this._generation;this.setData({working:true,error:'',throughDesk:false,status:'正在读取收藏与手帐…',readyPath:''});
    try{if(this.data.includeNotes&&!flushFloatingNote())throw Error('浮窗笔记尚未保存，请先保留文字或另存一份。');const result=await exportLocalBackup(this.data.rows.filter(r=>r.chosen).map(r=>r.id),{manual:true,observationIds:this.data.observations.filter(o=>o.chosen).map(o=>o.id),includeNotes:this.data.includeNotes,android:this.data.androidMode,includePlaces:!this.data.androidMode||this.data.includePlaces,includePosts:!this.data.androidMode&&this.data.includePosts,current:()=>!this._disposed&&generation===this._generation,progress:status=>{if(generation===this._generation)this.setData({status});}});
      if(this._disposed||generation!==this._generation)return;if(this.data.archivesOpen)this.reloadArchives();this.setData({readyPath:result.path,readySize:(result.info.bytes/1024/1024).toFixed(2)+' MiB',readyPhotos:result.info.photos,status:'备份文件已生成。请继续发送或另存到微信之外。'});
    }catch(e){if(generation===this._generation)this.setData({error:explain(e),status:''});}finally{if(generation===this._generation)this.setData({working:false});}
  },
  async share(){const path=this.data.readyPath;if(!path||this.data.working||this.data.picking||this.data.sharing||!this._visible)return;if(typeof wx.shareFileMessage!=='function'){this.setData({error:'当前微信不支持发送备份文件，请更新微信后再导出。'});return;}const generation=++this._generation;this._native=true;this.setData({sharing:true,error:'',status:'正在打开文件分享，可取消等待。'});try{await nativeOperation<unknown>((success,fail)=>wx.shareFileMessage({filePath:path,fileName:'羽迹-'+path.split('/').pop(),success,fail}),'备份文件尚未发送，可再次操作。','original-backup-share');if(!this._disposed&&generation===this._generation)this.setData({status:'请确认文件已保存到外部位置，再清理小程序数据。'});}catch(e){if(!this._disposed&&generation===this._generation)this.setData({error:/cancel/i.test(String((e as {errMsg?:string})?.errMsg||''))?'':explain(e)});}finally{if(!this._disposed&&generation===this._generation){this._native=false;this.setData({sharing:false});}}},
  async chooseBackup(){if(this.data.working||this.data.picking||this.data.sharing||!this._visible)return;if(typeof wx.chooseMessageFile!=='function'){this.setData({error:'当前微信暂不支持选择备份文件，请更新后重试。'});return;}const generation=++this._generation;this._native=true;this.setData({picking:true,error:''});try{const result=await nativeOperation<{tempFiles:Array<{path:string}>}>((success,fail)=>wx.chooseMessageFile({count:1,type:'file',extension:['birdbackup'],success,fail}),'备份文件选择未完成，请重试。','original-backup-picker');if(this._disposed||generation!==this._generation)return;const file=result.tempFiles[0];if(!file)throw Error('没有选到备份文件。');const info=inspectLocalBackup(file.path);this.clearImport();this._importPath=file.path;this.setData({importInfo:{...info,date:beijingDateTime(info.created),size:(info.bytes/1024/1024).toFixed(2)+' MiB'},status:'已读取备份目录；确认恢复时会校验全部素材。'});}catch(e){if(!this._disposed&&generation===this._generation){this.clearImport();this.setData({error:/cancel/i.test(String((e as {errMsg?:string})?.errMsg||''))?'':explain(e),importInfo:null});}}finally{if(!this._disposed&&generation===this._generation){this._native=false;this.setData({picking:false});}}},
  async restore(){if(this.data.working||this.data.picking||this.data.sharing||!this._visible||!this._importPath||!this.data.importInfo)return;const generation=this._generation,path=this._importPath;
    try{const reply=await showAppModal({title:'合并恢复这份备份？',content:'本次含 '+(this.data.importInfo?.observations||0)+' 条私人观察、'+(this.data.importInfo?.posts||0)+' 份帖子草稿。恢复会合并现有资料，冲突内容新增副本。',confirmText:'合并恢复'});
      if(reply.confirm&&!this._disposed&&this._visible&&generation===this._generation&&path===this._importPath)await this.performRestore();
    }catch(e){if(!this._disposed)this.setData({error:explain(e)});}
  },
  async performRestore(){if(this.data.working||this.data.picking||this.data.sharing||!this._visible||!this._importPath)return;const generation=++this._generation,path=this._importPath;this.setData({working:true,error:'',status:'正在校验备份…'});
    try{const scope=this._cloudImport;
      if(scope)account.assertAccount(scope);
      const result=await restoreLocalBackup(path,{restorePosts:!!this.data.importInfo?.posts,restoreObservations:!!this.data.importInfo?.observations,current:()=>{if(scope)account.assertAccount(scope);return !this._disposed&&generation===this._generation;},progress:status=>{if(generation===this._generation)this.setData({status});}});
      if(this._disposed||generation!==this._generation)return;this.clearImport();this.refresh();this.setData({importInfo:null,status:'已恢复 '+(result.posts||0)+' 份帖子草稿、'+(result.observations||0)+' 条观察、'+result.places+' 个收藏地点、'+result.journals+' 份手帐'+(result.copies?'（其中 '+result.copies+' 份为恢复副本）':'')+'、'+result.notes+'篇笔记与'+result.folders+'个文件夹'+(result.noteCopies?'（'+result.noteCopies+'篇笔记恢复副本）':'')+'。现有原件保留。'});
    }catch(e){if(generation===this._generation)this.setData({error:explain(e),status:''});}finally{if(generation===this._generation)this.setData({working:false});}
  },
  reading(){if(!this.data.working&&!this.data.picking&&!this.data.sharing)navigate({url:'/journal/library-backup/index'});},
  originals(e:WechatMiniprogram.TouchEvent){if(!this.data.working&&!this.data.picking&&!this.data.sharing)navigate({url:'/portable/transfer/index?kind='+(e.currentTarget.dataset.kind==='encounter'?'encounter':'studio')});},
  cloud(){wx.navigateTo({url:'/field/cloud-vault/index'});},
  back(){if(this.data.working||this.data.picking||this.data.sharing){this.cancel();return;}wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/profile/index'})});}
});
