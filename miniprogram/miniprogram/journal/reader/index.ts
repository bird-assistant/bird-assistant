import {pinJournalDocument} from '../services/journal-file-io';
import {bookTracks} from '../services/book-audio';
import {takeReaderDraft} from '../services/journal-reader-draft';
import {bindTheme,unbindTheme} from '../../services/theme';
import {layout,windowSafeInsets} from '../../services/layout';
import {readJournals,JournalDocument,journalContent} from '../../services/journal-model';
import {journalPages,journalPageDocument} from '../../services/journal-book';
import {journalThumbnail} from '../../services/journal-thumbnail';
import {prepareJournalFonts,releaseJournalFonts} from '../../services/journal-fonts';
import {getCanvas} from '../../services/canvas';
import {renderJournal} from '../../services/journal-render';
import {nativeDeadline} from '../../services/native-deadline';
import {exportCanvasJpeg} from '../services/canvas-jpeg';
import {saveJournalPngs} from '../services/journal-export';
import {discardJournalOutput} from '../../services/journal-output-storage';
import {errorText} from '../../services/media';
import {exportJournalPdf} from '../pdf';
type Preview=ReturnType<typeof journalThumbnail>;
Page({
  data:{activeClips:{} as Record<string,unknown>,mediaBook:null as JournalDocument|null,mediaPageId:'',mediaCount:0,playingClip:null as import('../../services/journal-model').JournalElement|null,title:'',items:[] as Array<{id:string;preview:Preview|null}>,current:0,isCover:false,zoomed:false,zoomPreview:null as Preview|null,pageWidth:0,pageHeight:0,readerHeight:600,stageHeight:400,error:'',fontError:'',exporting:false,exportKind:'',exportStatus:'',reducedMotion:false},
 openMedia(event:WechatMiniprogram.CustomEvent<{id:string}>){const d=this._document;if(!d)return;const track=journalPages(d)[this.data.current]?.elements.find(e=>e.id===event.detail.id&&(e.type==='audio'||e.type==='video'));if(track)(this.selectComponent?.('#journal-book-audio') as any)?.openMedia?.(track.id);},
 openPlayback(){(this.selectComponent?.('#journal-book-audio') as any)?.show?.();},
 pageMedia(){(this.selectComponent?.('#journal-book-audio') as any)?.stopPage?.();this.setData({playingClip:null});},
 closeMedia(){(this.selectComponent?.('#journal-book-audio') as any)?.stop?.();this.setData({playingClip:null});},
  _releaseDocument:null as (()=>void)|null,_draft:false,_document:null as JournalDocument|null,_id:'',_active:false,_generation:0,_fontGeneration:0,_requestedPage:'',_layoutRevision:0,_ready:false,_pendingMovie:false,_pendingPdf:false,
  onLoad(options:Record<string,string|undefined>){this._id=String(options.id||'');const draft=takeReaderDraft(this._id);if(draft){this._document=draft;this._draft=true;}this._requestedPage=String(options.page||'');this._pendingPdf=options.export==='pdf';this._pendingMovie=options.export==='movie';this.resize();},
  onShow(){this._active=true;this.resize();bindTheme(this,true);this.load();this.runPendingExport();},
  onReady(){this._ready=true;this.measureStage();this.runPendingExport();},
  runPendingExport(){if(this._pendingMovie&&this._ready&&this._active&&this._document){this._pendingMovie=false;wx.nextTick(()=>this.exportMovie());}if(this._pendingPdf&&this._ready&&this._active&&this._document){this._pendingPdf=false;void this.exportPdf();}},
  onHide(){this._layoutRevision++;this.selectComponent?.('#journal-movie-panel')?.suspend?.();this.closeMedia();this._active=false;this._generation++;this._fontGeneration++;this.setData({exporting:false,exportKind:'',exportStatus:''});},
  onUnload(){this._layoutRevision++;this._releaseDocument?.();this._releaseDocument=null;this.selectComponent?.('#journal-movie-panel')?.suspend?.();this.closeMedia();releaseJournalFonts(this);this._active=false;this._generation++;this._fontGeneration++;unbindTheme(this);},
  onResize(){this.resize();this.project();},
  resize(){
    this._layoutRevision++;
    const info=layout(true),window=wx.getWindowInfo(),safe=windowSafeInsets(window).bottom;
    // Budget the first frame before the selector query. On short phones five actions fit in two rows.
    const media=!!this._document&&bookTracks(this._document).length>0;
    const twoRows=window.windowWidth>=320&&window.windowHeight<=640;
    const chrome=(window.windowHeight<=480?216:252)+(media&&!twoRows?52:0);
    this.setData({readerHeight:info.height,stageHeight:this.fitHeight(window,info.height-chrome-safe)});
  },
  fitHeight(window:ReturnType<typeof wx.getWindowInfo>,space:number){
    const scrolling=window.windowWidth<680&&window.windowHeight<=640;
    return Math.max(scrolling?240:1,Math.floor(space));
  },
  measureStage(){
    if(!this._active||typeof wx.createSelectorQuery!=='function')return;
    const revision=++this._layoutRevision,current=()=>this._active&&revision===this._layoutRevision;
    wx.nextTick(()=>{
      if(!current())return;
      const q=wx.createSelectorQuery().in(this);
      for(const selector of ['.reader-body','.reader-heading','.reader-error','.reader-navigation','.reader-footer','.reader-font-note'])q.select(selector).boundingClientRect();
      q.exec(rows=>{
        if(!current()||!rows?.[0]?.height||!rows[1]||!rows[3]||!rows[4])return;
        const window=wx.getWindowInfo(),safe=windowSafeInsets(window).bottom;
        const heights=rows as Array<WechatMiniprogram.BoundingClientRectCallbackResult|null>;
        const chrome=heights.slice(1).reduce((sum,r)=>sum+(r?.height||0),0)+(rows[2]?12:0);
        const height=this.fitHeight(window,heights[0]!.height-chrome-safe);
        if(Number.isFinite(height)&&height!==this.data.stageHeight){
          this.setData({stageHeight:height});
          this.project(false);
        }
      });
    });
  },
  load(){try{const document=this._draft&&this._document?this._document:readJournals().find(d=>d.id===this._id);if(!document)throw new Error('这份手帐暂不可用，可能已在本机删除。');this._releaseDocument?.();this._document=journalContent(document);this._releaseDocument=pinJournalDocument(this._document);const pages=journalPages(document),current=this._requestedPage?Math.max(0,pages.findIndex(p=>p.id===this._requestedPage)):Math.min(this.data.current,pages.length-1);this._requestedPage='';this.setData({title:document.title,current,error:''});this.project();}catch(error){this._releaseDocument?.();this._releaseDocument=null;this._document=null;this._layoutRevision++;this.setData({activeClips:{},mediaBook:null,mediaPageId:'',mediaCount:0,items:[],zoomPreview:null,error:errorText(error)});}},
  project(loadFonts=true){const d=this._document;if(!d)return;const mediaCount=bookTracks(d).length;if(!!mediaCount!==!!this.data.mediaCount)this.resize();const width=Math.max(20,Math.min(720,layout(true).width-40)),height=Math.max(20,Math.min(this.data.stageHeight-32,width*d.height/d.width)),pages=journalPages(d),current=Math.max(0,Math.min(this.data.current,pages.length-1));
    const items=pages.map((p,i)=>({id:p.id,preview:Math.abs(i-current)<=1?journalThumbnail(journalPageDocument(d,p.id),height,this):null}));
    const selected=journalPageDocument(d,pages[current].id),zoomHeight=Math.max(height,width*d.height/d.width)*1.8;
    const activeClips:Record<string,unknown>={};
  for(const e of selected.elements)if(e.media&&(e.type==='video'||e.type==='audio'))activeClips[e.id]={id:e.id,type:e.type,media:e.media,src:e.src};
  this.setData({activeClips,mediaBook:d,mediaPageId:pages[current].id,mediaCount,items,current,isCover:d.version===1||pages[current].id===d.coverPageId,pageHeight:height,pageWidth:d.width*height/d.height,zoomPreview:this.data.zoomed?journalThumbnail(selected,zoomHeight,this):null});
    this.measureStage();if(loadFonts){const generation=++this._fontGeneration;void Promise.all(pages.filter((_p,i)=>Math.abs(i-current)<=1).map(p=>prepareJournalFonts(journalPageDocument(d,p.id),'webview',this))).then(results=>{if(this._active&&generation===this._fontGeneration){const ok=results.every(Boolean);this.setData({fontError:ok?'':'部分字体加载失败，请稍后重试。'});this.project(false);}});}
  },
  pageChanged(event:WechatMiniprogram.CustomEvent<{current:number}>){const current=event.detail.current;if(!Number.isInteger(current)||current<0||current>=this.data.items.length||current===this.data.current)return;this.pageMedia();this.setData({current});this.project();},
  turn(event:WechatMiniprogram.TouchEvent){const delta=Number(event.currentTarget.dataset.delta);if(delta!==1&&delta!==-1)return;const current=this.data.current+delta;if(current<0||current>=this.data.items.length||this.data.exporting)return;this.pageMedia();this.setData({current});this.project();},
  toggleZoom(){this.setData({zoomed:!this.data.zoomed});this.project();},
  photo(event:WechatMiniprogram.CustomEvent<{src:string}>){const d=this._document,src=String(event.detail.src||'');if(!d)return;const page=journalPageDocument(d,this.data.items[this.data.current].id),urls=page.elements.filter(e=>e.type==='photo').map(e=>e.src);if(urls.includes(src))wx.previewImage({urls:Array.from(new Set(urls)),current:src});},
  edit(){if(this.data.exporting||!this._document)return;const pages=getCurrentPages(),previous=pages[pages.length-2];if(previous?.route==='journal/editor/index'){wx.navigateBack();return;}wx.redirectTo({url:'/journal/editor/index?action=open&id='+encodeURIComponent(this._id)});},
  back(){if((this.selectComponent?.('#journal-movie-panel') as any)?.back?.())return;if((this.selectComponent?.('#journal-book-audio') as any)?.back?.())return;if(this.data.playingClip){this.closeMedia();return;}this._generation++;wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/journal/index'})});},
  exportMovie(){if(!this._document||this.data.exporting)return;this.closeMedia();(this.selectComponent?.('#journal-movie-panel') as any)?.show?.();},
  async exportPng(){if(!this._document||this.data.exporting)return;const generation=++this._generation,current=()=>this._active&&generation===this._generation;this.setData({exporting:true,exportKind:'png',exportStatus:'正在准备',error:''});
    try{const result=await saveJournalPngs(this._document,this,'#book-export',{current,progress:(i,total)=>{if(current())this.setData({exportStatus:'第 '+i+' / '+total+' 页'});}});if(current())wx.showToast({title:'已保存 '+result.saved+' 页',icon:'success'});}
    catch(error){if(current())this.setData({error:errorText(error)});}finally{if(generation===this._generation){this.setData({exporting:false,exportKind:'',exportStatus:''});this.measureStage();}}
  },
  async exportPdf(){if(!this._document||this.data.exporting)return;const generation=++this._generation,current=()=>this._active&&generation===this._generation;this.setData({exporting:true,exportKind:'pdf',exportStatus:'正在准备',error:''});
    try{const path=await exportJournalPdf(this._document,async page=>{
      const factor=2,canvas=await getCanvas(this,'#book-export',Math.round(page.width*factor),Math.round(page.height*factor));
      try{canvas.getContext('2d').scale(factor,factor);await renderJournal(canvas,page,{owner:this});const file=await exportCanvasJpeg(canvas);return {path:file,release:()=>discardJournalOutput(file)};}finally{canvas.width=1;canvas.height=1;}
    },{current,progress:(i,total)=>{if(current())this.setData({exportStatus:'第 '+i+' / '+total+' 页'});}});if(current())await nativeDeadline<void>((resolve,reject)=>wx.openDocument({filePath:path,fileType:'pdf',showMenu:true,success:()=>resolve(),fail:reject}),12000,'PDF 已生成，文件预览暂未打开，可重试。','book-pdf-open');
    }catch(error){if(current())this.setData({error:'整本导出未完成。'+errorText(error)});}finally{if(generation===this._generation){this.setData({exporting:false,exportKind:'',exportStatus:''});this.measureStage();}}
  }
});
