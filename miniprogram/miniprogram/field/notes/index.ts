import {privateSpace} from '../../services/local-space';
import {pickMapPoint} from '../../services/manual-place';
import {recoverableNotes,restoreMissingNotes} from '../services/notes-backup';
import {companionImage,prepareCompanion,watchAppearance} from '../../services/appearance';
import {readNoteFolders,createNoteFolder,renameNoteFolder,removeNoteFolder,NoteFolder} from '../../services/note-folders';
import {noteShareText,queueNoteForward,clearNoteForward,noteShareImage} from '../services/note-sharing';
import {selectNoteVideo,playNoteVideo,addNoteObservation} from '../services/note-video';
import {setCompose,hub,sessionRevision} from '../../services/community';
import {nativeDeadline} from '../../services/native-deadline';
import {openFloatingFieldNote,flushFloatingNote,forgetFloatingNote,refreshFloatingNote,expandFloatingNote,subscribeFloatingNote,floatingNoteState,setFloatingNoteEnabled} from '../../services/floating-note';
import {showAppModal,showAppActionSheet} from '../../services/app-dialogs';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {blankFieldNote,noteExcerpt,FieldNote,findFieldNotes,noteTags,readFieldNotes,saveFieldNote,trashFieldNote} from '../../services/field-notes';
import {beijingDateTime} from '../../services/observation-context';
import {isSampleObservation,localRepository} from '../../services/repository';
import {workspaceLayout} from '../services/workspace-layout';
import {layout} from '../../services/layout';
type Input=WechatMiniprogram.CustomEvent<{value:string}>;
type Tap=WechatMiniprogram.TouchEvent;
const explain=(error:unknown)=>error instanceof Error?error.message:'保存未完成，请重试。';
Page({
  data:{...themeData(),folders:[] as NoteFolder[],companionSource:companionImage(),floatingId:'',folder:'',noteFolderLabel:'未分类',swipeId:'',sharing:false,locationBusy:false,floatingEnabled:false,floatingError:'',split:false,workspaceTop:88,workspaceHeight:600,listScroll:0,observationError:'',screen:'list',query:'',tag:'',trash:false,rows:[] as Array<Pick<FieldNote,'id'|'title'|'tags'|'pinned'|'revision'>&{when:string;excerpt:string;linked:string;folderName:string;hasLocation:boolean}>,
    tags:[] as string[],count:0,trashCount:0,note:null as FieldNote|null,tagText:'',dirty:false,saved:'',modifiedLabel:'',error:'',linkOpen:false,
    observations:[] as Array<{id:string;name:string;video?:boolean}>,linkedName:'',linkedVideo:false,videoBusy:false,videoRetry:false,videoNotice:''},
  _videoOp:0,_pendingVideo:null as {id:string;owner:number;path:string}|null,
  _rowSuppressId:'',_rowSuppressUntil:0,_appearanceStop:null as (()=>void)|null,_rowTouch:null as {id:string;x:number;y:number}|null,_locationToken:0,_floatingSaved:'',_floatingUnsubscribe:null as (()=>void)|null,_saveTimer:0,_visible:false,_leaveGuard:false,
  onLoad(){this._appearanceStop=watchAppearance(()=>{if(this._visible)this.syncFloating();});bindTheme(this,true);this.resizeWorkspace();this.reload();this.syncFloating();this._floatingUnsubscribe=subscribeFloatingNote(()=>{if(!this._visible)return;const current=floatingNoteState();this.syncFloating();if(current.saved!==this._floatingSaved){this._floatingSaved=current.saved;if(this.data.screen==='list'&&current.saved==='已保存在随手记')this.reload();}});},onShow(){bindTheme(this,true);this._visible=true;this.syncFloating();void prepareCompanion();if(this.data.screen==='list'||this.data.note?.observationId&&!this.data.dirty)this.reload();},
  onResize(){this.resizeWorkspace();},
  resizeWorkspace(){if(typeof wx.getWindowInfo!=='function')return;const info=wx.getWindowInfo(),header=layout(true).headerHeight;
    this.setData({...workspaceLayout(info.windowWidth,info.windowHeight,header),workspaceTop:header});},
  listScrolled(event:WechatMiniprogram.CustomEvent<{scrollTop:number}>){this.data.listScroll=event.detail.scrollTop;},
  onHide(){this.rowCancel();clearTimeout(this._saveTimer);this.flush();this._visible=false;},
  onUnload(){this._videoOp++;this._pendingVideo=null;this._locationToken++;this._floatingUnsubscribe?.();this._appearanceStop?.();unbindTheme(this);clearTimeout(this._saveTimer);this.flush();this.guardLeaving(false);this._visible=false;},
  guardLeaving(enabled:boolean){if(this._leaveGuard===enabled)return;this._leaveGuard=enabled;
    try{const ignore=()=>{},result=enabled?wx.enableAlertBeforeUnload?.({message:'当前笔记尚未保存，请先重试或另存一份。',fail:ignore}):wx.disableAlertBeforeUnload?.({fail:ignore});(result as unknown as {catch?:(fn:()=>void)=>void}|undefined)?.catch?.(ignore);}catch{/* Unsupported hosts still retain the editor and its explicit save error. */}
  },
  reload(){try{
    const items=readFieldNotes(),folders=readNoteFolders();this.setData({folders,noteFolderLabel:folders.find(f=>f.id===this.data.note?.folderId)?.name||'未分类'});let observations:Array<{id:string;name:string;video?:boolean}>=[];
    try{observations=localRepository().list().filter(n=>!isSampleObservation(n)).map(n=>({id:n.id,video:n.mediaKind==='video',name:(n.mediaKind==='video'?'视频 · ':'')+(n.birdName||'未标注鸟名')}));this.setData({observationError:''});}catch{this.setData({observationError:'观察列表暂不可用。'});}
    const id=this.data.note?.observationId,linked=observations.find(o=>o.id===id);
    this.setData({observations,linkedName:linked?.name||(id?'关联记录已移除':''),linkedVideo:!!linked?.video,rows:findFieldNotes(items,this.data.query,this.data.tag,this.data.trash).filter(n=>!this.data.folder||(this.data.folder==='unfiled'?!folders.some(f=>f.id===n.folderId):n.folderId===this.data.folder)).map(n=>({id:n.id,revision:n.revision,folderName:folders.find(f=>f.id===n.folderId)?.name||'未分类',hasLocation:!!n.location,title:n.title,tags:n.tags,pinned:n.pinned,when:beijingDateTime(n.updatedAt),excerpt:noteExcerpt(n.body),linked:observations.find(o=>o.id===n.observationId)?.name||(n.observationId?'关联记录已移除':'')})),
      tags:Array.from(new Set(items.filter(n=>!n.deletedAt).reduce<string[]>((tags,n)=>tags.concat(n.tags),[]))).sort(),count:items.filter(n=>!n.deletedAt).length,trashCount:items.filter(n=>n.deletedAt).length,error:''});
  }catch(error){this.setData({error:explain(error)});}},
  search(event:Input){this.setData({query:event.detail.value});this.reload();},
  tag(event:Tap){const tag=String(event.currentTarget.dataset.tag||'');this.setData({tag:this.data.tag===tag?'':tag});this.reload();},
  async lookForNotes(){
    if(this.data.dirty||this.data.screen!=='list')return;
    try{
      const found=recoverableNotes();
      if(!found.length){
        const action=await showAppModal({title:'未找到其他本机副本',content:'已检查本机保护文件与存储记录。回收站有 '+this.data.trashCount+' 篇。可在资料备份页检查账号副本或导入文件。',confirmText:'查看备份'});
        if(this._visible&&action.confirm)wx.navigateTo({url:'/field/backup/index'});
      }else{
        const reply=await showAppModal({title:'找回 '+found.length+' 篇笔记？',content:'仅合并缺失的笔记到未分类，现有内容不受影响。',confirmText:'合并找回'});
        if(this._visible&&reply.confirm&&!this.data.dirty){restoreMissingNotes(found);this.reload();}
      }
    }catch(e){this.setData({error:explain(e)});}
  },
  toggleTrash(){if(!this.flush())return;this.setData({trash:!this.data.trash,folder:'',noteFolderLabel:'未分类',swipeId:'',tag:'',query:'',screen:'list',note:null,linkOpen:false});this.reload();},
  syncFloating(){const current=floatingNoteState();this.setData({companionSource:companionImage(),floatingEnabled:current.enabled,floatingId:current.id,floatingError:current.preferenceError});},
  toggleFloating(){if(!privateSpace()){hub('account');return;}setFloatingNoteEnabled(!floatingNoteState().enabled);this.syncFloating();},
  floatNote(){if(floatingNoteState().enabled)expandFloatingNote(true);},
  selectFolder(event:Tap){if(!this.flush())return;this.setData({folder:String(event.currentTarget.dataset.id||''),swipeId:''});this.reload();},
  addFolder(){this.createFolder();},
  companionSettings(){if(!this.flush()||!flushFloatingNote())return;wx.navigateTo({url:'/personal/appearance/index'});},
  backup(){if(!this.flush()||!flushFloatingNote())return;wx.navigateTo({url:'/field/backup/index'});},
  folderMenu(){try{const folders=readNoteFolders();showAppActionSheet({title:'文件夹管理',itemList:['新建文件夹',...folders.map(f=>f.name)],success:r=>{if(!r.tapIndex)this.createFolder();else if(folders[r.tapIndex-1])this.editFolder(folders[r.tapIndex-1]);}});}catch(error){this.setData({error:explain(error)});}},
  folderOptions(event:Tap){try{const f=readNoteFolders().find(f=>f.id===String(event.currentTarget.dataset.id));if(f)this.editFolder(f);}catch(error){this.setData({error:explain(error)});}},
  editFolder(folder:NoteFolder){showAppActionSheet({title:folder.name,itemList:['重命名','移除文件夹'],success:r=>{
    if(r.tapIndex===0)showAppModal({title:'重命名文件夹',editable:true,placeholderText:folder.name,confirmText:'保存',success:v=>{if(!v.confirm)return;try{renameNoteFolder(folder.id,v.content||'',folder.name);this.reload();}catch(error){this.setData({error:explain(error)});}}});
    else showAppModal({title:'移除这个文件夹？',content:'里面的笔记保留在「未分类」，不会删除任何笔记。',confirmText:'移除',success:v=>{if(!v.confirm)return;try{removeNoteFolder(folder.id,folder.name);if(this.data.folder===folder.id)this.setData({folder:'unfiled'});this.reload();}catch(error){this.setData({error:explain(error)});}}});
  }});},
  createFolder(note?:FieldNote){showAppModal({title:'新建文件夹',editable:true,placeholderText:'例如：湖边、路线',confirmText:'创建',success:r=>{
    if(!r.confirm)return;
    try{const folder=createNoteFolder(r.content||'');if(note){const saved=saveFieldNote(note.id,{...note,folderId:folder.id},note.revision);if(this.data.note?.id===note.id)this.setData({note:saved});}this.setData({folder:folder.id,swipeId:''});this.reload();}
    catch(error){this.setData({error:explain(error)});}
  }});},
  rowStart(event:Tap){this._rowTouch=null;const t=event.touches.length===1?event.touches[0]:null;if(t)this._rowTouch={id:String(event.currentTarget.dataset.id),x:t.clientX,y:t.clientY};},
  rowCancel(){this._rowTouch=null;},
  rowEnd(event:Tap){const t=event.changedTouches[0],start=this._rowTouch;this._rowTouch=null;if(!t||!start)return;const dx=t.clientX-start.x,dy=t.clientY-start.y;if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.4){this._rowSuppressId=start.id;this._rowSuppressUntil=Date.now()+300;this.setData({swipeId:dx<0?start.id:''});}},
  pinRow(event:Tap){void this.handleNoteAction(String(event.currentTarget.dataset.id),'pin');},
  rowOptions(event:Tap){const id=String(event.currentTarget.dataset.id);showAppActionSheet({title:'笔记操作',itemList:this.data.trash?['还原笔记']:['在浮窗继续写','分享笔记','移到文件夹','移入回收站'],success:r=>{void this.handleNoteAction(id,this.data.trash?'trash':['float','share','folder','trash'][r.tapIndex]);}});},
  floatCurrent(){if(!this.flush()||!this.data.note)return;this.useFloating(this.data.note.id);},
  useFloating(id:string){if(!this.flush())return;try{if(!openFloatingFieldNote(id)){this.syncFloating();this.setData({error:floatingNoteState().error||floatingNoteState().preferenceError||'当前笔记尚未保存，请先重试。'});return;}this.syncFloating();this.setData({screen:'list',note:null,dirty:false,swipeId:'',linkOpen:false});this.reload();}catch(error){this.setData({error:explain(error)});}},
  async rowAction(event:Tap){return this.handleNoteAction(String(event.currentTarget.dataset.id),String(event.currentTarget.dataset.action));},
  async handleNoteAction(id:string,action:string){if(!this.flush())return;if(action==='float'){this.useFloating(id);return;}let note:FieldNote|undefined;try{if(!flushFloatingNote()){this.setData({error:floatingNoteState().error});return;}note=readFieldNotes().find(n=>n.id===id);}catch(error){this.setData({error:explain(error)});return;}if(!note)return;
    if(action==='pin'){try{saveFieldNote(note.id,{...note,pinned:!note.pinned},note.revision);refreshFloatingNote();this.reload();}catch(error){this.setData({error:explain(error)});}return;}
    if(action==='share'){this.shareNote(note);return;}if(action==='folder'){this.moveNote(note);return;}
    if(action==='trash')showAppModal({title:note.deletedAt?'还原这篇笔记？':'移入回收站？',content:'笔记可在回收站还原。',confirmText:note.deletedAt?'还原':'移入',success:r=>{if(!r.confirm)return;try{trashFieldNote(note!.id,note!.revision,!!note!.deletedAt);if(!note!.deletedAt)forgetFloatingNote(note!.id);this.setData({swipeId:''});this.reload();}catch(error){this.setData({error:explain(error)});}}});
  },
  moveNote(note:FieldNote){const folders=readNoteFolders();showAppActionSheet({title:'移到文件夹',itemList:['未分类',...folders.map(f=>f.name),'新建文件夹'],success:r=>{if(r.tapIndex===folders.length+1){this.createFolder(note);return;}try{const saved=saveFieldNote(note.id,{...note,folderId:r.tapIndex===0?'':folders[r.tapIndex-1]?.id||''},note.revision);if(this.data.note?.id===note.id)this.setData({note:saved});this.setData({swipeId:''});this.reload();}catch(error){this.setData({error:explain(error)});}}});},
  shareNote(note:FieldNote){showAppActionSheet({title:'分享这篇随手记',icons:['chat','people','photo','copy'],itemList:['鸟友讨论 · 先检查草稿','发给鸟友或群聊','保存分享图 · 用于微信/朋友圈','复制完整文字'],descriptions:['只带标题、正文与标签，不带位置或关联观察','选择收件人后确认发送','保存到相册后，从微信或其他应用发送','保留全部文字，位置不自动分享'],success:r=>{void this.shareChoice(note,r.tapIndex);}});},
  async shareChoice(note:FieldNote,index:number){try{
    if(index===0){setCompose({title:note.title,body:note.body,photo:''});hub('publish','compose');}
    else if(index===1){queueNoteForward(note);wx.navigateTo({url:'/field/social/index?screen=forward&note=1',fail:()=>{clearNoteForward();this.setData({error:'分享页面打开失败。'});}});}
    else if(index===2){if(this.data.sharing)return;this.setData({sharing:true,error:''});try{const filePath=await noteShareImage(this,note);if(!this._visible)return;await nativeDeadline<void>((resolve,reject)=>wx.saveImageToPhotosAlbum({filePath,success:()=>resolve(),fail:reject}),12000,'相册保存未完成，请检查权限后重试。','note-share-album');this.setData({saved:'分享图已保存到相册'});}finally{this.setData({sharing:false});}}
    else if(index===3)wx.setClipboardData({data:noteShareText(note),fail:()=>this.setData({error:'复制未完成，请重试。'})});
  }catch(error){this.setData({error:explain(error)});}},
  noteFolder(){if(this.data.note&&!this.data.note.deletedAt&&this.flush())this.moveNote(this.data.note);},
  async chooseLocation(){if(this.data.locationBusy||!this.data.note||this.data.note.deletedAt)return;const token=++this._locationToken,id=this.data.note.id;this.setData({locationBusy:true});try{const picked=await pickMapPoint({});if(token!==this._locationToken||this.data.note?.id!==id)return;this.setData({note:{...this.data.note,location:{name:String(picked.name||picked.address||'自选地点').slice(0,120),latitude:picked.latitude,longitude:picked.longitude}},dirty:true});this.flush();}catch(error){if(token===this._locationToken&&!/cancel/i.test(String((error as {errMsg?:string})?.errMsg)))this.setData({error:'地点添加失败。'});}finally{if(token===this._locationToken)this.setData({locationBusy:false});}},
  clearLocation(){if(!this.data.note||this.data.note.deletedAt)return;const note={...this.data.note};delete note.location;this.setData({note,dirty:true});this.flush();},
  create(){if(!privateSpace()){hub('account');return;}if(!this.flush())return;this.setData({screen:'edit',trash:false,query:'',tag:'',note:{...blankFieldNote(),folderId:this.data.folder==='unfiled'?'':this.data.folder},dirty:false,noteFolderLabel:this.data.folders.find(f=>f.id===this.data.folder)?.name||'未分类',modifiedLabel:'',tagText:'',saved:'尚未填写',error:'',linkedName:'',linkedVideo:false,videoNotice:'',videoRetry:false,linkOpen:false});if(this.data.split)this.reload();},
  open(event:Tap){if(this._rowSuppressId===event.currentTarget.dataset.id&&Date.now()<this._rowSuppressUntil)return;if(this.data.swipeId){this.setData({swipeId:''});return;}if(this.data.note?.id===event.currentTarget.dataset.id)return;if(!this.flush())return;try{const note=readFieldNotes().find(n=>n.id===event.currentTarget.dataset.id);if(!note)return;
    this.setData({screen:'edit',note,noteFolderLabel:this.data.folders.find(f=>f.id===note.folderId)?.name||'未分类',modifiedLabel:beijingDateTime(note.updatedAt),tagText:note.tags.join('，'),saved:'已保存在本机',dirty:false,error:'',linkOpen:false,
      videoNotice:'',videoRetry:this._pendingVideo?.id===note.id,linkedVideo:!!this.data.observations.find(n=>n.id===note.observationId)?.video,linkedName:this.data.observations.find(n=>n.id===note.observationId)?.name||(note.observationId?'关联记录已移除':'')});
  }catch(error){this.setData({error:explain(error)});}},
  input(event:Input){const field=String(event.currentTarget.dataset.field),note=this.data.note;if(!note||note.deletedAt)return;
    if(field==='tags')this.setData({tagText:event.detail.value,note:{...note,tags:noteTags(event.detail.value)},dirty:true,saved:'正在保存…'});
    else if(field==='title'||field==='body')this.setData({note:{...note,[field]:event.detail.value},dirty:true,saved:'正在保存…'});
    else return;
    this.guardLeaving(true);
    clearTimeout(this._saveTimer);this._saveTimer=setTimeout(()=>this.flush(),450);
  },
  flush(){clearTimeout(this._saveTimer);const note=this.data.note;if(!note||!this.data.dirty||note.deletedAt)return true;
    try{const saved=saveFieldNote(note.id,note,note.revision);this.setData({note:saved,modifiedLabel:beijingDateTime(saved.updatedAt),dirty:false,saved:'已保存在本机',error:''});this.guardLeaving(false);try{refreshFloatingNote();}catch{}if(this.data.split)this.reload();return true;}
    catch(error){this.setData({saved:'尚未保存',error:explain(error)});return false;}},
  pin(){if(!this.data.note||this.data.note.deletedAt)return;this.setData({note:{...this.data.note,pinned:!this.data.note.pinned},dirty:true});this.flush();},
  async noteVideo(){
    const note=this.data.note;
    if(!note||note.deletedAt||this.data.videoBusy||!this.flush())return;
    const {id,observationId}=note,owner=sessionRevision(),op=++this._videoOp;
    const same=()=>this._videoOp===op&&owner===sessionRevision()&&this.data.screen==='edit'&&this.data.note?.id===id&&!this.data.note.deletedAt;
    const current=()=>same()&&this.data.note?.observationId===observationId;
    this.setData({videoBusy:true,videoNotice:''});
    try{
      if(observationId){if(this.data.linkedVideo)await playNoteVideo(observationId);return;}
      const pending=this._pendingVideo;
      const path=pending?.id===id&&pending.owner===owner?pending.path:await selectNoteVideo(current);
      if(!path||!current())return;
      this._pendingVideo={id,path,owner};
      const saved=addNoteObservation(path);
      this._pendingVideo=null;
      this.setData({note:{...this.data.note!,observationId:saved.id},linkedName:'视频 · '+saved.birdName,linkedVideo:true,videoRetry:false,dirty:true,linkOpen:false});
      if(this.flush()){this.reload();this.setData({videoNotice:'视频已保存到本机观察。'});}
      else this.setData({videoNotice:'视频已保存，但笔记保存失败，请重试。'});
    }catch(error){
      if(current()&&!/cancel/i.test(String((error as {errMsg?:string})?.errMsg||''))){
        const retry=this._pendingVideo?.id===id&&this._pendingVideo.owner===owner;
        this.setData({videoRetry:retry,videoNotice:retry?'本机观察写入失败，可在本页重试保存。':error instanceof Error&&/[一-龥]/.test(error.message)?error.message:observationId?'无法播放，请检查本机原件。':'未能添加视频，请重试。'});
      }
    }finally{if(this._videoOp===op)this.setData({videoBusy:false});}
  },
  links(){this.setData({linkOpen:!this.data.linkOpen});},
  link(event:Tap){const note=this.data.note,id=String(event.currentTarget.dataset.id||'');if(!note||note.deletedAt)return;
    if(id&&!this.data.observations.some(n=>n.id===id))return;
    this.setData({note:{...note,observationId:id},linkedVideo:!!this.data.observations.find(n=>n.id===id)?.video,videoNotice:'',videoRetry:false,linkedName:this.data.observations.find(n=>n.id===id)?.name||'',linkOpen:false,dirty:true});this.flush();},
  back(){if(this.data.trash&&this.data.screen==='list'){this.toggleTrash();return;}if(this.data.linkOpen){this.setData({linkOpen:false});return;}if(this.data.screen==='edit'){if(!this.flush())return;this.setData({screen:'list',note:null,linkOpen:false});this.reload();}
    else wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/profile/index'})});},
  save(){
    if(!this.flush())return;
    const stored=!!this.data.note?.revision;
    wx.showToast({title:stored?'笔记已保存到本机':'写下内容后自动保存',icon:stored?'success':'none'});
  },
  saveCopy(){const note=this.data.note;if(!note)return;const copy=blankFieldNote();this.setData({note:{...note,id:copy.id,revision:0,deletedAt:'',createdAt:copy.createdAt},dirty:true});this.flush();},
  copy(){const note=this.data.note;if(!note)return;wx.setClipboardData({data:[note.title,note.body,note.tags.length?'#'+note.tags.join(' #'):''].filter(Boolean).join('\n\n'),fail:()=>this.setData({error:'复制未完成，请重试。'})});},
  trash(){const note=this.data.note;if(!note)return;if(!this.flush())return;
    const saved=this.data.note!;if(!saved.revision){this.setData({screen:'list',note:null});this.reload();return;}
    showAppModal({title:saved.deletedAt?'还原这篇笔记？':'移入笔记回收站？',content:saved.deletedAt?'将恢复到我的随手记。':'可以在回收站还原。',confirmText:saved.deletedAt?'还原':'移入',success:reply=>{
      if(!reply.confirm||this.data.note?.id!==saved.id)return;try{trashFieldNote(saved.id,saved.revision,!!saved.deletedAt);if(!saved.deletedAt)forgetFloatingNote(saved.id);this.setData({screen:'list',note:null,dirty:false});this.reload();}catch(error){this.setData({error:explain(error)});}
    }});
  }
});
