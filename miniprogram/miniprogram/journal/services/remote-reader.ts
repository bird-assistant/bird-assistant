import {isJournalQuotaError} from '../../services/journal-output-storage';
import {navigate} from '../../services/navigation';
import {reportPublicBook,PUBLIC_REPORT_REASONS} from './public-books';
import {sessionRevision} from '../../services/community';
import {showAppModal,showAppActionSheet} from '../../services/app-dialogs';
import {journalPages,JournalPage} from '../../services/journal-book';
import {JournalDocument} from '../../services/journal-model';
import {readReadingProgress} from './reading-progress';
import {onlineBook,downloadOnlineBook,collectOnlineBook,OnlineBook} from './online-books';
import {openTransientReadOnlyJournal,importReadOnlyJournal} from './read-only-file';
type Download=Awaited<ReturnType<typeof downloadOnlineBook>>;
type Host={data:any;_active:boolean;_remoteId:string;_remoteRun:number;_remoteSession:number;_remoteMeta:OnlineBook|null;_remoteFile:Download|null;_remoteTimer:ReturnType<typeof setTimeout>|null;_loaded:Awaited<ReturnType<typeof openTransientReadOnlyJournal>>|null;_document:JournalDocument|null;_pages:JournalPage[];_bookId:string;_progressWritable:boolean;setData:(values:Record<string,unknown>)=>void;release:()=>void;project:()=>void;measureStage:()=>void;releaseRemote:()=>void;pauseRemote:()=>void;loadRemote:()=>Promise<void>;scheduleRemote:()=>void;checkRemote:()=>Promise<void>;};
const spaceHelp='可在「设置与缓存」清理手帐预览、头像与封面缓存，再回来重试。';
function sameBook(a:OnlineBook,b:OnlineBook){
 return b.available&&a.id===b.id&&a.reader===b.reader&&a.sha256===b.sha256&&a.bytes===b.bytes;
}
export const remoteReaderData={remoteMode:false,remoteQuota:false,remoteChecking:false,remoteCanExport:false,remoteCollected:false,remotePublic:false,remoteReportable:false,remoteNotice:''};
export const remoteReaderMethods={
 _remoteId:'',_remoteRun:0,_remoteSession:0,_remoteMeta:null as OnlineBook|null,_remoteFile:null as Download|null,_remoteTimer:null as ReturnType<typeof setTimeout>|null,
 initRemote(this:Host,id:string){this._remoteId=id;this.setData({remoteMode:true,remoteChecking:true,view:'read',title:'共享的整本手帐',author:'',pages:0});},
 pauseRemote(this:Host){if(!this.data.remoteMode)return;this._remoteRun++;if(this._remoteTimer!==null)clearTimeout(this._remoteTimer);this._remoteTimer=null;this.setData({contentsOpen:false,contentsRows:[],contentsDraft:'',contentsQuery:'',activeClips:{},items:[],preview:null,zoomPreview:null,title:'共享的整本手帐',author:'',pages:0,remoteChecking:true,busy:false});},
 releaseRemote(this:Host){if(this._remoteTimer!==null)clearTimeout(this._remoteTimer);this._remoteTimer=null;this.release();this._remoteFile?.release();this._remoteFile=null;this._remoteMeta=null;this._bookId='';this.setData({remoteCanExport:false,remoteCollected:false,remotePublic:false,remoteReportable:false,contentsOpen:false,contentsRows:[],contentsDraft:'',contentsQuery:''});},
 async loadRemote(this:Host){const token=++this._remoteRun,revision=sessionRevision(),current=()=>this._active&&token===this._remoteRun&&revision===sessionRevision();if(this._remoteMeta&&this._remoteSession!==revision)this.releaseRemote();this.setData({busy:true,remoteChecking:true,remoteQuota:false,contentsOpen:false,contentsRows:[],contentsDraft:'',contentsQuery:'',error:'',items:[],preview:null,zoomPreview:null,title:'共享的整本手帐',author:'',pages:0,status:'正在确认共享权限…'});let staged:Download|null=null,opened:Awaited<ReturnType<typeof openTransientReadOnlyJournal>>|null=null;
  try{let meta=await onlineBook(this._remoteId);if(!current())return;
   if(!meta.available||meta.id!==this._remoteId)throw Error('共享版本已变化，请重新打开。');
   if(this._loaded&&this._document&&this._remoteMeta&&sameBook(this._remoteMeta,meta)&&this._remoteSession===revision){this._remoteMeta=meta;this.setData({title:this._document.title,author:meta.ownerName,pages:this._pages.length,remoteCanExport:meta.allowExport,remoteCollected:meta.collected,remotePublic:meta.public===true,remoteReportable:meta.public===true&&!meta.owned,remoteChecking:false,busy:false,status:''});this.project();this.scheduleRemote();return;}
   this.releaseRemote();staged=await downloadOnlineBook(this._remoteId,{current,progress:(_value,status)=>{if(current())this.setData({status});}},meta);if(!current())return;
   meta=staged.meta;
   opened=await openTransientReadOnlyJournal(staged.path,{current},()=>{
    staged?.release();
    staged=null;
   });
   if(!current())return;
   if(!staged){
    const checked=await onlineBook(this._remoteId);
    if(!current())return;
    if(!sameBook(meta,checked))throw Error('共享版本或账号已变化，请重新打开。');
    meta=checked;
   }
   this._remoteFile=staged;this._loaded=opened;this._document=opened.document;this._remoteMeta=meta;this._remoteSession=revision;this._pages=journalPages(opened.document);this._bookId='received-online-'+meta.id.slice(5)+'-'+meta.reader.slice(5);const state=readReadingProgress(this._bookId),currentPage=Math.max(0,this._pages.findIndex(p=>p.id===state.value?.page)),bookmarkIds=(state.value?.bookmarks||[]).filter(id=>this._pages.some(p=>p.id===id));this._progressWritable=state.writable;
   this.setData({view:'read',title:opened.document.title,author:meta.ownerName,pages:this._pages.length,current:currentPage,bookmarkIds,readingNotice:state.notice,remoteCanExport:meta.allowExport,remoteCollected:meta.collected,remotePublic:meta.public===true,remoteReportable:meta.public===true&&!meta.owned,remoteChecking:false,remoteNotice:'在线整本 · 每次打开与返回时检查权限',busy:false,status:'',zoomed:false,contentsOpen:false});staged=null;opened=null;this.project();this.scheduleRemote();
  }catch(error){if(this._active&&token===this._remoteRun){this.releaseRemote();this.setData({busy:false,remoteChecking:false,status:'',items:[],preview:null,zoomPreview:null,title:'共享的整本手帐',author:'',pages:0,remoteQuota:isJournalQuotaError(error),error:isJournalQuotaError(error)?spaceHelp:error instanceof Error?error.message:'共享权限暂未确认，请重试。'});}}
  finally{opened?.release();staged?.release();if(this._active&&token===this._remoteRun){if(revision!==sessionRevision()){this.releaseRemote();this.setData({remoteChecking:false,remoteQuota:false,error:'社区账号已切换，请重新打开手帐。'});}this.setData({busy:false,status:''});}}
 },
 scheduleRemote(this:Host){if(this._remoteTimer!==null)clearTimeout(this._remoteTimer);if(this._active&&this._remoteMeta)this._remoteTimer=setTimeout(()=>{this._remoteTimer=null;void this.checkRemote();},30000);},
 async checkRemote(this:Host){const token=this._remoteRun;if(!this._active||!this._remoteMeta)return;try{if(this._remoteSession!==sessionRevision())throw Error('社区账号已切换，请重新打开手帐。');const meta=await onlineBook(this._remoteId);if(!this._active||token!==this._remoteRun)return;if(!this._remoteMeta||!sameBook(this._remoteMeta,meta)||this._remoteSession!==sessionRevision())throw Error('共享版本或账号已变化，请重新打开。');this._remoteMeta=meta;this.setData({remoteCanExport:meta.allowExport,remoteCollected:meta.collected});this.scheduleRemote();}catch(error){if(this._active&&token===this._remoteRun){this._remoteRun++;this.releaseRemote();this.setData({items:[],preview:null,zoomPreview:null,pages:0,title:'共享的整本手帐',author:'',error:error instanceof Error?error.message:'在线访问暂未确认，请重试。',remoteChecking:false});}}},
 remoteStorage(this:Host){if(this.data.remoteMode&&this.data.remoteQuota&&!this.data.busy)navigate({url:'/personal/settings/index'});},
 retryRemote(this:Host){if(this.data.remoteMode&&!this.data.busy)void this.loadRemote();},
 async collectRemote(this:Host){if(!this._remoteMeta||this.data.busy)return;const token=this._remoteRun,revision=sessionRevision(),collected=!this.data.remoteCollected;this.setData({busy:true});try{await collectOnlineBook(this._remoteId,collected);if(this._active&&token===this._remoteRun&&revision===sessionRevision())this.setData({remoteCollected:collected,remoteNotice:collected?'已收录到当前社区账号，可在其他设备打开。':'已移出在线收录。'});}catch(error){if(this._active&&token===this._remoteRun)this.setData({remoteNotice:error instanceof Error?error.message:'收录结果未确认。'});}finally{if(this._active&&token===this._remoteRun){this.setData({busy:false});this.measureStage();}}},
 async reportRemote(this:Host){if(!this.data.remoteReportable||this.data.busy||!this._remoteMeta)return;const token=this._remoteRun,revision=sessionRevision(),current=()=>this._active&&token===this._remoteRun&&revision===sessionRevision();const page=this.data.current+1,reasons=PUBLIC_REPORT_REASONS;const answer=await showAppActionSheet({title:'举报这本公开手帐',content:`第 ${page} 页 · 选择问题后提交审核。`,itemList:reasons});if(!current()||!Number.isInteger(answer.tapIndex)||answer.tapIndex<0||answer.tapIndex>=reasons.length)return;const reason='第 '+page+' 页：'+reasons[answer.tapIndex];this.setData({busy:true,remoteNotice:''});try{await reportPublicBook(this._remoteId,reason);if(current())this.setData({remoteNotice:'举报已提交审核。'});}catch(error){if(current())this.setData({remoteNotice:error instanceof Error?error.message:'举报结果未确认，请稍后重试。'});}finally{if(this._active&&token===this._remoteRun){this.setData({busy:false});this.measureStage();}}},
 async saveRemoteCopy(this:Host){if(!this._remoteMeta||!this._loaded||!this.data.remoteCanExport||this.data.busy)return;
  const original=this._remoteMeta;
  const consentRun=this._remoteRun,consentRevision=sessionRevision();const answer=await showAppModal({title:'保存独立整本副本？',content:'保存后可离线阅读，不受停止共享影响。',confirmText:'保存副本'});if(!answer.confirm||!this._active||consentRun!==this._remoteRun||consentRevision!==sessionRevision())return;const token=this._remoteRun,revision=sessionRevision(),current=()=>this._active&&token===this._remoteRun&&revision===sessionRevision();
  let fresh:Download|null=null;
  this.setData({busy:true,remoteNotice:''});
  try{
   const verify=(meta:OnlineBook)=>{
    if(!current()||!meta.allowExport||!sameBook(original,meta))throw Error('共享权限或版本已变化，未保存副本。');
   };
   const permission=async()=>{verify(await onlineBook(this._remoteId));};
   await permission();
   // A recovered view no longer has a download. Fetch only after explicit consent.
   let file=this._remoteFile;
   if(!file){
    file=fresh=await downloadOnlineBook(this._remoteId,{current});
    verify(file.meta);
   }
   await importReadOnlyJournal(file.path,{current,beforeCommit:permission});
   if(current())this.setData({remoteNotice:'已保存到「收到的整本文件」，可独立离线阅读。'});}catch(error){if(this._active&&token===this._remoteRun)this.setData({remoteNotice:isJournalQuotaError(error)?'小程序文件空间不足，未保存副本。'+spaceHelp:error instanceof Error?error.message:'副本保存失败。'});}finally{fresh?.release();if(this._active&&token===this._remoteRun){this.setData({busy:false});this.measureStage();}}}
};
