import {sendJournalFile} from '../services/journal-files';
import {bookTracks} from '../services/book-audio';
import {publicBookCard} from '../services/public-books';
import {navigate} from '../../services/navigation';
import {switchBookDelivery} from '../services/book-delivery';
import {remoteReaderData,remoteReaderMethods} from '../services/remote-reader';
import {readingContents,readingDocument,readingViewport,readingPageHeight,ContentsRow} from '../services/reading-navigation';
import {readReadingProgress,saveReadingProgress} from '../services/reading-progress';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {layout,windowSafeInsets} from '../../services/layout';
import {readJournals,JournalDocument} from '../../services/journal-model';
import {journalPages,JournalPage} from '../../services/journal-book';
import {journalThumbnail} from '../../services/journal-thumbnail';
import {prepareJournalFonts,releaseJournalFonts} from '../../services/journal-fonts';
import {beijingDateTime} from '../../services/observation-context';
import {localRepository} from '../../services/repository';
import {showAppModal} from '../../services/app-dialogs';
import {nativeDeadline,nativeEffect} from '../../services/native-deadline';
import {readOnlyJournals,exportReadOnlyJournal,importReadOnlyJournal,openReadOnlyJournal,deferReadOnlyJournal,deleteReadOnlyJournal,receivedJournalFile,ReadOnlyBook} from '../services/read-only-file';
type Touch=WechatMiniprogram.TouchEvent;
type Preview=ReturnType<typeof journalThumbnail>;
Page({...remoteReaderMethods,
 data:{...remoteReaderData,activeClips:{} as Record<string,unknown>,mediaBook:null as JournalDocument|null,mediaPageId:'',mediaCount:0,playingClip:null as import('../../services/journal-model').JournalElement|null,...themeData(),view:'list',archived:false,rows:[] as Array<ReadOnlyBook&{dateLabel:string}>,page:1,more:false,total:0,title:'收到的整本手帐',author:'',authorDraft:'',pages:0,current:0,preview:null as Preview|null,busy:false,status:'',error:'',notice:'',damaged:0,readerHeight:600,stageHeight:400,fontError:'',hasReady:false,items:[] as Array<{id:string;preview:Preview|null}>,zoomed:false,zoomPreview:null as Preview|null,readerSplit:false,stageWidth:340,isCover:false,reducedMotion:true,bookmarkIds:[] as string[],bookMarked:false,readingNotice:'',contentsOpen:false,contentsRows:[] as ContentsRow[],contentsDraft:'',contentsQuery:'',contentsMarked:false,contentsTotal:0,contentsPage:1,contentsMore:false,contentsTarget:'',contentsHeight:600,contentsKeyboard:0,contentsCompact:false,contentsTiny:false},
 openMedia(event:WechatMiniprogram.CustomEvent<{id:string}>){const d=this._document;if(!d)return;const track=journalPages(d)[this.data.current]?.elements.find(e=>e.id===event.detail.id&&(e.type==='audio'||e.type==='video'));if(track)(this.selectComponent?.('#journal-book-audio') as any)?.openMedia?.(track.id);},
 openPlayback(){(this.selectComponent?.('#journal-book-audio') as any)?.show?.();},
 pageMedia(){(this.selectComponent?.('#journal-book-audio') as any)?.stopPage?.();this.setData({playingClip:null});},
 closeMedia(){(this.selectComponent?.('#journal-book-audio') as any)?.stop?.();this.setData({playingClip:null});},
 _active:false,_unloaded:false,_generation:0,_native:false,_requestedBook:'',_shareId:'',_bookId:'',_document:null as JournalDocument|null,_loaded:null as Awaited<ReturnType<typeof openReadOnlyJournal>>|null,_readyPath:'',_rows:[] as ReadOnlyBook[],_fontGeneration:0,_pages:[] as JournalPage[],_measuring:false,_progressWritable:true,_contentsOffset:0,
 onShareAppMessage():WechatMiniprogram.Page.IAsyncCustomShareContent{return publicBookCard(this.data.remoteMode?this._remoteId:'');},
 remoteWeb(){if(this.data.remoteMode&&this._remoteId&&!this.data.busy&&!this.data.remoteChecking&&this.data.pages)navigate({url:'/journal/web/index?book='+this._remoteId});},
 remoteLogin(){navigate({url:'/field/social/index?screen=account'});},
 onLoad(options:Record<string,string|undefined>){if(options.remote){this.resize();this.initRemote(String(options.remote).slice(0,128));return;}this._requestedBook=String(options.open||'').slice(0,128);this._shareId=String(options.share||'').slice(0,128);this.resize();if(this._shareId)this.setData({view:'send',title:'发送整本手帐文件',authorDraft:localRepository().profile().name||'鸟友'});},
 onShow(){this._active=true;bindTheme(this,true);if(this.data.remoteMode){void this.loadRemote();return;}if(this.data.busy)return;if(this.data.view==='send')this.loadOwn();else if(this.data.view==='read')this.project();else{this.load();if(this._requestedBook){const id=this._requestedBook;this._requestedBook='';if(this._rows.some(r=>r.id===id))void this.openBook(id);}}},
 onHide(){this.pauseRemote();this.closeMedia();this._active=false;this._fontGeneration++;if(!this._native){this._generation++;this.setData({busy:false,status:'',contentsOpen:false,contentsKeyboard:0});}},
 onUnload(){if(this.data.remoteMode)this.releaseRemote();this.closeMedia();this._unloaded=true;this._active=false;this._generation++;this._fontGeneration++;this.release();releaseJournalFonts(this);unbindTheme(this);},
 onResize(){this.resize();if(this.data.view==='read')this.project();},
 resize(){const box=layout(true),info=wx.getWindowInfo(),safeBottom=windowSafeInsets(info).bottom;this.setData(readingViewport(box.width,box.height,safeBottom));this.resizeContents();},
 resizeContents(){const box=layout(true),height=Math.max(0,Math.min(560,wx.getWindowInfo().windowHeight*.52,box.height-this.data.contentsKeyboard-12));this.setData({contentsHeight:height,contentsCompact:height<360,contentsTiny:height<270});},
 release(){this.closeMedia();this._loaded?.release();this._loaded=null;this._document=null;this._pages=[];this.setData({activeClips:{},mediaBook:null,mediaPageId:'',mediaCount:0,preview:null,items:[],zoomPreview:null});},
 loadOwn(){try{const d=readJournals().find(j=>j.id===this._shareId);if(!d)throw Error('原手帐读取失败，请返回重试。');if(this._document&&JSON.stringify(this._document)!==JSON.stringify(d))this.resetExport();
 this._document=d;this.setData({title:d.title,pages:journalPages(d).length,error:''});}catch(error){this.resetExport();this._document=null;this.setData({pages:0,error:error instanceof Error?error.message:'原手帐读取失败。'});}},
 load(){try{const result=readOnlyJournals(this.data.archived);this._rows=result.items;this.setData({damaged:result.damaged,error:result.overflow?'本机文件较多，先显示当前可读取的手帐。':'',total:result.items.length});this.projectList();}catch(error){this.setData({error:error instanceof Error?error.message:'手帐文件读取失败。'});}},
 projectList(){const start=(this.data.page-1)*12,page=start>=this._rows.length&&this.data.page>1?Math.max(1,Math.ceil(this._rows.length/12)):this.data.page;this.setData({page,rows:this._rows.slice((page-1)*12,page*12).map(row=>({...row,dateLabel:beijingDateTime(row.receivedAt||row.created)})),more:page*12<this._rows.length});},
 shelf(event:Touch){if(this.data.busy)return;this.setData({archived:event.currentTarget.dataset.kind==='later',page:1,notice:'',error:''});this.load();},
 listTurn(event:Touch){const delta=Number(event.currentTarget.dataset.delta);if(this.data.busy||![-1,1].includes(delta)||this.data.page+delta<1||delta===1&&!this.data.more)return;this.setData({page:this.data.page+delta});this.projectList();},
 backup(){if(!this.data.busy)navigate({url:'/journal/library-backup/index'});},
 authorInput(event:WechatMiniprogram.CustomEvent<{value:string}>){if(this.data.busy)return;this.resetExport();this.setData({authorDraft:event.detail.value.slice(0,80)});},
 work(generation:number){return {current:()=>!this._unloaded&&generation===this._generation,progress:(status:string)=>{if(this._active&&generation===this._generation)this.setData({status});}};},
 async choose(){if(this.data.busy)return;if(typeof wx.chooseMessageFile!=='function'){this.setData({error:'当前微信暂不支持选择手帐文件，请更新后重试。'});return;}const generation=++this._generation;this._native=true;this.setData({busy:true,error:'',status:'选择鸟友发来的 .birdjournal 文件…'});
  try{const result=await nativeDeadline<{tempFiles:Array<{path:string;name?:string}>}>((resolve,reject)=>wx.chooseMessageFile({count:1,type:'file',extension:['birdjournal'],success:resolve,fail:reject}),120000,'文件选择已暂停，请重试。','readonly-file-picker');this._native=false;if(this._unloaded||generation!==this._generation)return;const file=result.tempFiles[0];if(!file)throw Error('没有选到手帐文件。');const received=await importReadOnlyJournal(file.path,this.work(generation));if(this._active&&generation===this._generation){this.setData({notice:'已收录整本手帐，可在本机离线阅读。',archived:false,page:1,status:'',busy:false});this.load();await this.openBook(received.id);}}
  catch(error){this._native=false;if(this._active&&generation===this._generation&&!/cancel/i.test(String((error as {errMsg?:string})?.errMsg||'')))this.setData({error:error instanceof Error?error.message:'文件导入失败。'});}
  finally{if(generation===this._generation&&!this._unloaded)this.setData({busy:false,status:''});}
 },
 async open(event:Touch){const id=String(event.currentTarget.dataset.id);if(this._rows.some(r=>r.id===id))await this.openBook(id);},
 async openBook(id:string){if(this.data.busy)return;const generation=++this._generation;this.setData({busy:true,error:'',status:'正在校验整本手帐…'});
  try{const result=await openReadOnlyJournal(id,this.data.archived,this.work(generation));if(!this._active||generation!==this._generation){result.release();return;}this.release();this._loaded=result;this._document=result.document;this._pages=journalPages(result.document);this._bookId=id;const state=readReadingProgress(id),current=Math.max(0,this._pages.findIndex(page=>page.id===state.value?.page)),bookmarkIds=(state.value?.bookmarks||[]).filter(mark=>this._pages.some(page=>page.id===mark));this._progressWritable=state.writable;this.setData({view:'read',title:result.document.title,author:result.author,pages:this._pages.length,current,busy:false,status:'',notice:'',zoomed:false,contentsOpen:false,bookmarkIds,readingNotice:state.notice});this.project();}
  catch(error){if(this._active&&generation===this._generation)this.setData({error:error instanceof Error?error.message:'手帐打开失败。'});}
  finally{if(!this._unloaded&&generation===this._generation)this.setData({busy:false,status:''});}
 },
 project(measure=true,loadFonts=true){
  const d=this._document;if(!d||this.data.view!=='read')return;if(!this._pages.length)this._pages=journalPages(d);
  const current=Math.max(0,Math.min(this.data.current,this._pages.length-1)),page=this._pages[current],height=readingPageHeight(this.data.stageWidth,this.data.stageHeight,d),selected=readingDocument(d,page),preview=journalThumbnail(selected,height,this);
  const items=this._pages.map((p,i)=>({id:p.id,preview:Math.abs(i-current)<=1?(i===current?preview:journalThumbnail(readingDocument(d,p),height,this)):null}));
  const zoomHeight=Math.max(height,Math.max(40,this.data.stageWidth-24)*d.height/d.width)*1.8;
  const activeClips:Record<string,unknown>={};
  for(const e of selected.elements)if(e.media&&(e.type==='video'||e.type==='audio'))activeClips[e.id]={id:e.id,type:e.type,media:e.media,src:e.src};
  this.setData({activeClips,mediaBook:d,mediaPageId:page.id,mediaCount:bookTracks(d).length,preview,items,current,isCover:d.version===1||page.id===d.coverPageId,bookMarked:this.data.bookmarkIds.includes(page.id),zoomPreview:this.data.zoomed?journalThumbnail(selected,zoomHeight,this):null});
  if(measure)this.measureStage();if(loadFonts){const generation=++this._fontGeneration;void Promise.all(this._pages.filter((_p,i)=>Math.abs(i-current)<=1).map(p=>prepareJournalFonts(readingDocument(d,p),'webview',this))).then(results=>{if(this._active&&generation===this._fontGeneration){const ok=results.every(Boolean);this.setData({fontError:ok?'':'部分字体未载入，正以本机可用字体阅读。'});this.project(true,false);}});}
 },
 measureStage(){
  if(!this._active||this._measuring||typeof wx.createSelectorQuery!=='function'||typeof wx.nextTick!=='function')return;this._measuring=true;const generation=this._generation;
  wx.nextTick(()=>{try{wx.createSelectorQuery().in(this).select('.received-stage').boundingClientRect().exec(rows=>{this._measuring=false;const r=rows[0] as WechatMiniprogram.BoundingClientRectCallbackResult|null;if(!this._active||generation!==this._generation||this.data.view!=='read'||!r||r.width<1||r.height<1)return;if(Math.abs(r.width-this.data.stageWidth)>.5||Math.abs(r.height-this.data.stageHeight)>.5){this.setData({stageWidth:r.width,stageHeight:r.height});this.project(false);}});}catch{this._measuring=false;}});
 },
 savePosition(value?:string[]){
  const bookmarks=value||this.data.bookmarkIds;
  const page=this._pages[this.data.current];if(!page||!this._bookId)return false;
  if(!this._progressWritable){this.setData({readingNotice:'阅读进度读取失败。'});return false;}
  try{saveReadingProgress(this._bookId,page.id,bookmarks);this.setData({readingNotice:''});return true;}catch{this.setData({readingNotice:'阅读进度保存失败。'});return false;}
 },
 turn(event:Touch){const delta=Number(event.currentTarget.dataset.delta),current=this.data.current+delta;if(this.data.view!=='read'||this.data.busy||![-1,1].includes(delta)||current<0||current>=this.data.pages)return;this.pageMedia();this.setData({current});this.savePosition();this.project();},
 pageChanged(event:WechatMiniprogram.CustomEvent<{current:number}>){const current=event.detail.current;if(this.data.view!=='read'||this.data.busy||!Number.isInteger(current)||current<0||current>=this.data.pages||current===this.data.current)return;this.pageMedia();this.setData({current});this.savePosition();this.project();},
 toggleZoom(){if(this.data.view!=='read'||this.data.busy)return;this.setData({zoomed:!this.data.zoomed});this.project();},
 toggleBookmark(event?:Touch){
  if(this.data.view!=='read'||this.data.busy)return;const id=String(event?.currentTarget?.dataset?.id||this._pages[this.data.current]?.id||'');if(!this._pages.some(p=>p.id===id))return;
  const bookmarks=this.data.bookmarkIds.includes(id)?this.data.bookmarkIds.filter(p=>p!==id):[...this.data.bookmarkIds,id];if(this.savePosition(bookmarks)){this.setData({bookmarkIds:bookmarks,bookMarked:bookmarks.includes(this._pages[this.data.current].id)});if(this.data.contentsOpen)this.projectContents();}
 },
 openContents(){if(this.data.view!=='read'||this.data.busy)return;this._contentsOffset=Math.floor(this.data.current/8)*8;this.setData({contentsOpen:true,contentsDraft:'',contentsQuery:'',contentsMarked:false,contentsKeyboard:0});this.resizeContents();this.projectContents();},
 closeContents(){this.setData({contentsOpen:false,contentsKeyboard:0});try{wx.hideKeyboard?.({fail:()=>{}});}catch{}},
 contentsInput(event:WechatMiniprogram.CustomEvent<{value:string}>){this.setData({contentsDraft:event.detail.value.slice(0,60)});},
 contentsSearch(){this._contentsOffset=0;this.setData({contentsQuery:this.data.contentsDraft.trim(),contentsKeyboard:0});try{wx.hideKeyboard?.({fail:()=>{}});}catch{}this.resizeContents();this.projectContents();},
 contentsKeyboard(event:WechatMiniprogram.CustomEvent<{height:number}>){const height=event.detail.height;if(!this.data.contentsOpen||!Number.isFinite(height)||height<0)return;this.setData({contentsKeyboard:height});this.resizeContents();},
 contentsFilter(event:Touch){this._contentsOffset=0;this.setData({contentsMarked:event.currentTarget.dataset.kind==='marked'});this.projectContents();},
 projectContents(){const d=this._document;if(!d)return;const result=readingContents(this._pages,d.version===1?this._pages[0].id:d.coverPageId||'',this.data.current,this.data.bookmarkIds,this.data.contentsQuery,this.data.contentsMarked,this._contentsOffset);this._contentsOffset=(result.page-1)*8;this.setData({contentsRows:result.rows,contentsTotal:result.total,contentsPage:result.page,contentsMore:result.more,contentsTarget:result.rows.some(row=>row.current)?'received-page-'+this.data.current:result.rows.length?'received-page-'+result.rows[0].index:''});},
 contentsTurn(event:Touch){const delta=Number(event.currentTarget.dataset.delta);if(this.data.busy||![-1,1].includes(delta)||delta<0&&this._contentsOffset===0||delta>0&&!this.data.contentsMore)return;this._contentsOffset+=delta*8;this.projectContents();},
 choosePage(event:Touch){const current=this._pages.findIndex(p=>p.id===String(event.currentTarget.dataset.id));if(this.data.view!=='read'||this.data.busy||current<0)return;this.pageMedia();this.setData({current,zoomed:false});this.closeContents();this.savePosition();this.project();},
 photo(event:WechatMiniprogram.CustomEvent<{src:string}>){const src=String(event.detail.src||''),page=this._pages[this.data.current];if(!page)return;const urls=page.elements.filter(e=>e.type==='photo').map(e=>e.src);if(!urls.includes(src))return;this._native=true;nativeEffect(fail=>wx.previewImage({urls:[...new Set(urls)],current:src,fail,complete:()=>{this._native=false;}}),'readonly-photo');},
 noop(){},
 async shareFile(path:string,title:string){this._native=false;const generation=this._generation;try{await sendJournalFile(path,title,{current:()=>!this._unloaded&&this._active&&generation===this._generation,native:()=>{this._native=true;}});}finally{this._native=false;}},
 resetExport(){this._readyPath='';this.setData({hasReady:false,notice:''});},
 online(){if(!this.data.busy&&this._shareId)switchBookDelivery('network',this._shareId);},
 async send(){if(this.data.busy||!this._document||this.data.view!=='send')return;if(typeof wx.shareFileMessage!=='function'){this.setData({error:'当前微信暂不支持发送手帐文件，请更新后重试。'});return;}const answer=await showAppModal({title:'生成整本只读文件？',content:'文件包含全部书页、绘画与照片/音视频原件。原件可能带有拍摄信息；接收者可离线保存，发送后无法撤回其本机副本。可编辑原稿保留在你的手帐中。',confirmText:'生成文件'});if(!answer.confirm||!this._active||this.data.busy||!this._document||this.data.hasReady)return;const generation=++this._generation;this.setData({busy:true,error:'',status:'正在准备这次分享的版本…'});
  try{const result=await exportReadOnlyJournal(this._document,this.data.authorDraft,this.work(generation));if(!this._active||generation!==this._generation)return;this._readyPath=result.path;this.setData({hasReady:true,notice:'文件已生成。点「发给微信好友」选择接收人。'});}
  catch(error){if(this._active&&generation===this._generation)this.setData({error:error instanceof Error?error.message:'文件发送失败，请重试。'});}
  finally{if(!this._unloaded&&generation===this._generation)this.setData({busy:false,status:''});}
 },
 async resend(){if(this.data.busy)return;this.setData({busy:true,error:'',notice:''});try{const path=this.data.view==='send'?this._readyPath:receivedJournalFile(this._bookId,this.data.archived);if(!path)throw Error('请先生成整本文件。');await this.shareFile(path,this.data.title);
 if(!this._unloaded)this.setData({notice:'已交给微信处理，请在聊天中确认。'});
 }catch(error){
   if(this._unloaded)return;
   const reason=String((error as {errMsg?:string})?.errMsg||(error instanceof Error?error.message:''));
   if(/cancel|取消/i.test(reason))this.setData({notice:'已取消发送，文件仍保留，可再次选择好友。'});
   else this.setData({error:error instanceof Error?error.message:this.data.view==='send'?'微信未确认发送。可重试，或改用在线共享。':'微信未确认发送，请返回书架检查文件后重试。'});
 }finally{if(!this._unloaded)this.setData({busy:false});}},
 defer(event:Touch){if(this.data.busy)return;const id=String(event.currentTarget.dataset.id);if(!this._rows.some(r=>r.id===id))return;try{deferReadOnlyJournal(id,this.data.archived);this.setData({notice:this.data.archived?'已移回收到的手帐。':'已移到本机回收站，可随时移回。'});this.load();}catch(error){this.setData({error:error instanceof Error?error.message:'移动失败。'});}},
 async remove(event:Touch){if(this.data.busy||!this.data.archived)return;const id=String(event.currentTarget.dataset.id),generation=this._generation;if(!this._rows.some(r=>r.id===id))return;const answer=await showAppModal({title:'永久删除这份文件？',content:'删除后无法恢复，不影响原作者手帐。',confirmText:'永久删除',confirmColor:'#b44444'});if(!answer.confirm||!this._active||generation!==this._generation)return;try{deleteReadOnlyJournal(id);this.load();}catch{this.setData({error:'删除失败，请重试。'});}},
 back(){if((this.selectComponent?.('#journal-book-audio') as any)?.back?.())return;if(this.data.remoteMode&&!this.data.playingClip&&!this.data.contentsOpen){this._remoteRun++;this.releaseRemote();wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/journal/index'})});return;}if(this.data.playingClip){this.closeMedia();return;}if(this.data.contentsOpen){this.closeContents();return;}if(this.data.view==='read'){this._generation++;this._fontGeneration++;this.release();this.setData({view:'list',busy:false,current:0,error:'',fontError:'',readingNotice:'',contentsOpen:false,zoomed:false,bookmarkIds:[]});this.load();return;}this._generation++;nativeEffect(fail=>wx.navigateBack({fail}),'readonly-back',()=>nativeEffect(fail=>wx.switchTab({url:'/pages/journal/index',fail}),'readonly-home'));}
});
