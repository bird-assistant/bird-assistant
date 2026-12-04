import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {layout} from '../../services/layout';
import {readJournals,JournalDocument} from '../../services/journal-model';
import {journalPages,journalPageDocument} from '../../services/journal-book';
import {journalThumbnail} from '../../services/journal-thumbnail';
import {prepareJournalFonts,releaseJournalFonts} from '../../services/journal-fonts';
import {beijingDateTime} from '../../services/observation-context';
import {localRepository} from '../../services/repository';
import {showAppModal} from '../../services/app-dialogs';
import {nativeDeadline,nativeEffect} from '../../services/native-deadline';
import {readOnlyJournals,exportReadOnlyJournal,importReadOnlyJournal,openReadOnlyJournal,deferReadOnlyJournal,deleteReadOnlyJournal,receivedJournalFile,ReadOnlyBook} from '../services/read-only-file';
type Touch=WechatMiniprogram.TouchEvent;
type Preview=ReturnType<typeof journalThumbnail>;
Page({
 data:{...themeData(),view:'list',archived:false,rows:[] as Array<ReadOnlyBook&{dateLabel:string}>,page:1,more:false,total:0,title:'收到的整本手帐',author:'',authorDraft:'',pages:0,current:0,preview:null as Preview|null,busy:false,status:'',error:'',notice:'',damaged:0,readerHeight:600,stageHeight:400,fontError:'',hasReady:false},
 _active:false,_unloaded:false,_generation:0,_native:false,_shareId:'',_bookId:'',_document:null as JournalDocument|null,_loaded:null as Awaited<ReturnType<typeof openReadOnlyJournal>>|null,_readyPath:'',_rows:[] as ReadOnlyBook[],_fontGeneration:0,
 onLoad(options:Record<string,string|undefined>){this._shareId=String(options.share||'').slice(0,128);this.resize();if(this._shareId)this.setData({view:'send',title:'发送整本手帐文件',authorDraft:localRepository().profile().name||'鸟友'});},
 onShow(){this._active=true;bindTheme(this,true);if(this.data.busy)return;if(this.data.view==='send')this.loadOwn();else if(this.data.view==='read')this.project();else this.load();},
 onHide(){this._active=false;this._fontGeneration++;if(!this._native){this._generation++;this.setData({busy:false,status:''});}},
 onUnload(){this._unloaded=true;this._active=false;this._generation++;this._fontGeneration++;this.release();releaseJournalFonts(this);unbindTheme(this);},
 onResize(){this.resize();if(this.data.view==='read')this.project();},
 resize(){const box=layout(true),info=wx.getWindowInfo(),safeBottom=Math.max(0,info.screenHeight-(info.safeArea?.bottom||info.screenHeight));this.setData({readerHeight:Math.max(0,box.height),stageHeight:Math.max(40,box.height-(box.height<500?184:235)-safeBottom)});},
 release(){this._loaded?.release();this._loaded=null;this._document=null;this.setData({preview:null});},
 loadOwn(){try{const d=readJournals().find(j=>j.id===this._shareId);if(!d)throw Error('原手帐暂不可读，请返回手帐页重试。');this._document=d;this.setData({title:d.title,pages:journalPages(d).length,error:''});}catch(error){this._document=null;this.setData({pages:0,error:error instanceof Error?error.message:'原手帐暂不可读。'});}},
 load(){try{const result=readOnlyJournals(this.data.archived);this._rows=result.items;this.setData({damaged:result.damaged,error:result.overflow?'本机文件较多，先显示当前可读取的手帐。':'',total:result.items.length});this.projectList();}catch(error){this.setData({error:error instanceof Error?error.message:'本机手帐文件暂未读取。'});}},
 projectList(){const start=(this.data.page-1)*12,page=start>=this._rows.length&&this.data.page>1?Math.max(1,Math.ceil(this._rows.length/12)):this.data.page;this.setData({page,rows:this._rows.slice((page-1)*12,page*12).map(row=>({...row,dateLabel:beijingDateTime(row.receivedAt||row.created)})),more:page*12<this._rows.length});},
 shelf(event:Touch){if(this.data.busy)return;this.setData({archived:event.currentTarget.dataset.kind==='later',page:1,notice:'',error:''});this.load();},
 listTurn(event:Touch){const delta=Number(event.currentTarget.dataset.delta);if(this.data.busy||![-1,1].includes(delta)||this.data.page+delta<1||delta===1&&!this.data.more)return;this.setData({page:this.data.page+delta});this.projectList();},
 authorInput(event:WechatMiniprogram.CustomEvent<{value:string}>){this.setData({authorDraft:event.detail.value.slice(0,80)});},
 work(generation:number){return {current:()=>!this._unloaded&&generation===this._generation,progress:(status:string)=>{if(this._active&&generation===this._generation)this.setData({status});}};},
 async choose(){if(this.data.busy)return;if(typeof wx.chooseMessageFile!=='function'){this.setData({error:'当前微信暂不支持选择手帐文件，请更新后重试。'});return;}const generation=++this._generation;this._native=true;this.setData({busy:true,error:'',status:'选择鸟友发来的 .birdjournal 文件…'});
  try{const result=await nativeDeadline<{tempFiles:Array<{path:string;name?:string}>}>((resolve,reject)=>wx.chooseMessageFile({count:1,type:'file',extension:['birdjournal'],success:resolve,fail:reject}),120000,'文件选择已暂停，请重试。','readonly-file-picker');this._native=false;if(this._unloaded||generation!==this._generation)return;const file=result.tempFiles[0];if(!file)throw Error('没有选到手帐文件。');const received=await importReadOnlyJournal(file.path,this.work(generation));if(this._active&&generation===this._generation){this.setData({notice:'已收录整本手帐，可在本机离线阅读。',archived:false,page:1,status:'',busy:false});this.load();await this.openBook(received.id);}}
  catch(error){this._native=false;if(this._active&&generation===this._generation&&!/cancel/i.test(String((error as {errMsg?:string})?.errMsg||'')))this.setData({error:error instanceof Error?error.message:'文件未导入，已有手帐仍保留。'});}
  finally{if(generation===this._generation&&!this._unloaded)this.setData({busy:false,status:''});}
 },
 async open(event:Touch){const id=String(event.currentTarget.dataset.id);if(this._rows.some(r=>r.id===id))await this.openBook(id);},
 async openBook(id:string){if(this.data.busy)return;const generation=++this._generation;this.setData({busy:true,error:'',status:'正在校验整本手帐…'});
  try{const result=await openReadOnlyJournal(id,this.data.archived,this.work(generation));if(!this._active||generation!==this._generation){result.release();return;}this.release();this._loaded=result;this._document=result.document;this._bookId=id;this.setData({view:'read',title:result.document.title,author:result.author,pages:journalPages(result.document).length,current:0,busy:false,status:'',notice:''});this.project();}
  catch(error){if(this._active&&generation===this._generation)this.setData({error:error instanceof Error?error.message:'手帐暂未打开，原文件仍保留。'});}
  finally{if(!this._unloaded&&generation===this._generation)this.setData({busy:false,status:''});}
 },
 project(){const d=this._document;if(!d||this.data.view!=='read')return;const pages=journalPages(d),current=Math.max(0,Math.min(this.data.current,pages.length-1)),page=journalPageDocument(d,pages[current].id),width=Math.max(100,Math.min(720,layout(true).width-32)),height=Math.max(40,Math.min(this.data.stageHeight,width*d.height/d.width));this.setData({preview:journalThumbnail(page,height),current});const generation=++this._fontGeneration;void prepareJournalFonts(page,'webview',this).then(ok=>{if(this._active&&generation===this._fontGeneration)this.setData({fontError:ok?'':'部分字体未载入，正以本机可用字体阅读。'});});},
 turn(event:Touch){const delta=Number(event.currentTarget.dataset.delta),current=this.data.current+delta;if(this.data.busy||![-1,1].includes(delta)||current<0||current>=this.data.pages)return;this.setData({current});this.project();},
 photo(event:WechatMiniprogram.CustomEvent<{src:string}>){const src=String(event.detail.src||''),d=this._document;if(!d)return;const page=journalPageDocument(d,journalPages(d)[this.data.current].id),urls=page.elements.filter(e=>e.type==='photo').map(e=>e.src);if(!urls.includes(src))return;this._native=true;nativeEffect(fail=>wx.previewImage({urls:[...new Set(urls)],current:src,fail,complete:()=>{this._native=false;}}),'readonly-photo');},
 async shareFile(path:string,title:string){if(typeof wx.shareFileMessage!=='function')throw Error('当前微信暂不支持发送手帐文件，请更新后重试；本机文件仍保留。');this._native=true;try{await nativeDeadline<void>((resolve,reject)=>wx.shareFileMessage({filePath:path,fileName:(title||'鸟友手帐').replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,60)+'.birdjournal',success:()=>resolve(),fail:reject}),120000,'文件仍保留，可稍后重试发送。','readonly-share');}finally{this._native=false;}},
 async send(){if(this.data.busy||!this._document||this.data.view!=='send')return;if(typeof wx.shareFileMessage!=='function'){this.setData({error:'当前微信暂不支持发送手帐文件，请更新后重试。'});return;}const answer=await showAppModal({title:'发送整本只读手帐？',content:'文件包含全部书页、绘画和原照片。原照片可能带有拍摄信息；接收者可离线保存，发送后无法撤回其本机副本。可编辑原稿保留在你的手帐中。',confirmText:'生成文件'});if(!answer.confirm||!this._active)return;const generation=++this._generation;this.setData({busy:true,error:'',status:'正在准备这次分享的版本…'});
  try{const result=await exportReadOnlyJournal(this._document,this.data.authorDraft,this.work(generation));this._readyPath=result.path;this.setData({hasReady:true});if(!this._active||generation!==this._generation)return;await this.shareFile(result.path,result.title);if(this._active&&generation===this._generation)this.setData({notice:'文件已准备并交给微信。接收者在「整本文件」中选择导入。'});}
  catch(error){if(this._active&&generation===this._generation)this.setData({error:error instanceof Error?error.message:'文件未发送，可重试；原稿仍保留。'});}
  finally{if(!this._unloaded&&generation===this._generation)this.setData({busy:false,status:''});}
 },
 async resend(){if(this.data.busy)return;this.setData({busy:true,error:''});try{const path=this.data.view==='send'?this._readyPath:receivedJournalFile(this._bookId,this.data.archived);if(path)await this.shareFile(path,this.data.title);}catch{if(this._active)this.setData({error:'文件仍在本机，可稍后重试发送。'});}finally{if(!this._unloaded)this.setData({busy:false});}},
 defer(event:Touch){if(this.data.busy)return;const id=String(event.currentTarget.dataset.id);if(!this._rows.some(r=>r.id===id))return;try{deferReadOnlyJournal(id,this.data.archived);this.setData({notice:this.data.archived?'已移回收到的手帐。':'已移到本机回收站，可随时移回。'});this.load();}catch(error){this.setData({error:error instanceof Error?error.message:'暂未移动，原文件仍保留。'});}},
 async remove(event:Touch){if(this.data.busy||!this.data.archived)return;const id=String(event.currentTarget.dataset.id),generation=this._generation;if(!this._rows.some(r=>r.id===id))return;const answer=await showAppModal({title:'永久删除本机文件？',content:'这会删除回收站中的这份整本手帐，无法恢复。请先保留原分享文件；原作者的手帐不会改变。',confirmText:'永久删除',confirmColor:'#b44444'});if(!answer.confirm||!this._active||generation!==this._generation)return;try{deleteReadOnlyJournal(id);this.load();}catch{this.setData({error:'本机文件未删除，请重试。'});}},
 back(){if(this.data.view==='read'){this._generation++;this._fontGeneration++;this.release();this.setData({view:'list',busy:false,current:0,error:'',fontError:''});this.load();return;}this._generation++;nativeEffect(fail=>wx.navigateBack({fail}),'readonly-back',()=>nativeEffect(fail=>wx.switchTab({url:'/pages/journal/index',fail}),'readonly-home'));}
});
