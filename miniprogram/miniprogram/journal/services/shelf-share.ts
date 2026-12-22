import {forwardJournalPage} from '../../services/journal-forward';
import {sessionRevision} from '../../services/community';
import {previewWithoutLetters} from '../../services/journal-cover';
import {journalBitmap} from '../../services/journal-bitmap';
import {journalPages,journalPageDocument} from '../../services/journal-book';
import {journalFingerprint,JournalDocument,readJournals} from '../../services/journal-model';
import {saveJournalPngs} from './journal-export';
import {confirmStaticMedia,hasJournalClips} from './journal-static';
import {discardJournalOutput,releaseJournalOutput} from '../../services/journal-output-storage';
import {newPostDraft,savePostDraft,postDraftMediaPaths} from '../../services/post-draft';
import {JOURNAL_CAPTURE,postImage} from '../../services/post-media';
import {queuePostDraft} from '../../services/draft-navigation';
import {nativeOperation} from '../../services/native-deadline';
import {syncNavigation} from '../../services/tabs';
export type ShareHost=WechatMiniprogram.Page.TrivialInstance & {_active:boolean;_shareGeneration:number;_shareBefore:string;data:{busy:boolean;exporting:boolean;shareOpen:boolean;sharePageIndex:number};};
export async function shareImage(host:ShareHost,id:string,destination:number){

    if(host.data.busy||host.data.exporting||![0,1,2,3].includes(destination)||destination===3&&!host.data.shareOpen)return;
    const revision=sessionRevision(),pageIndex=host.data.sharePageIndex||0;
    const generation=host._shareGeneration,current=()=>generation===host._shareGeneration&&host._active;
    host.setData({exporting:true,shareError:'',shareStatus:'',error:''});let output='',keepOutput=false;
    try{

      if(!current())return;
      const document=readJournals().find(item=>item.id===id);if(!document)throw new Error('手帐未找到，请重新打开。');
      if(host.data.shareOpen&&host._shareBefore!==journalFingerprint(document))throw new Error('手帐内容已更新，请关闭分享后重新预览。');
      if(destination===0){
        const result=await saveJournalPngs(document,host,'#journal-export',{current,progress:(i,total)=>{if(current())host.setData({shareStatus:'正在保存第 '+i+' / '+total+' 页'});}});
        if(current()){host.setData({shareStatus:'已保存全部 '+result.saved+' 页 PNG 到相册。'});wx.showToast({title:'已保存 '+result.saved+' 页',icon:'success'});}return;
      }
      if(hasJournalClips(document)&&!await confirmStaticMedia(document)||!current())return;
      output=await journalBitmap(host,'#journal-export',journalPageDocument(document,journalPages(document)[host.data.sharePageIndex||0]?.id));if(!current())return;
      if(destination===3){
        if(!host.data.shareOpen||pageIndex!==(host.data.sharePageIndex||0)||!journalPages(document)[pageIndex])return;
        forwardJournalPage({revision,path:output,title:document.title.slice(0,80)+' · 第 '+(pageIndex+1)+' 页'});
        output='';return;
      }
      if(destination===1){
        const draft=newPostDraft();draft.title=document.title;draft.images=[{...postImage(output,'journal',document.title+' · 第 '+((host.data.sharePageIndex||0)+1)+' 页',document.id),journalPage:(host.data.sharePageIndex||0)+1,journalCapturedAt:document.updatedAt,journalRenderer:JOURNAL_CAPTURE}];
        keepOutput=true;const saved=await savePostDraft(draft);keepOutput=saved.images.some(item=>item.path===output)||postDraftMediaPaths().includes(output);if(!current())return;queuePostDraft(saved.id!);
        wx.switchTab({url:'/pages/community/index',fail:()=>{if(host._active)host.setData({error:'所选手帐页已放入帖子草稿，可从讨论页草稿箱继续。'});}});
      }else if(typeof wx.showShareImageMenu==='function')await nativeOperation<void>((resolve,reject)=>wx.showShareImageMenu({path:output,needShowEntrance:false,success:()=>resolve(),fail:reject}),'图片分享未完成，请重试。','journal-image-share');
      else throw new Error('当前微信版本暂不支持图片分享菜单，可先保存到相册。');
      if(current())host.setData({shareStatus:destination===1?'所选页已加入帖子草稿，可继续分享。':'已返回，可继续选择分享方式。'});
    }catch(error){if(current())host.setData(/cancel/i.test(String((error as {errMsg?:string})?.errMsg||''))?{shareStatus:'已取消，可继续选择分享方式。'}:{shareError:error instanceof Error?error.message:'分享失败。'});}
    finally{if(output){if(keepOutput)releaseJournalOutput(output);else discardJournalOutput(output);}if(host._active){host.setData({exporting:false});syncNavigation(host);}else host.data.exporting=false;}
  
}
export async function preview(host:WechatMiniprogram.Page.TrivialInstance,document:JournalDocument,index:number,width:number,height:number,readerLetters=false){
 const page=journalPages(document)[index];if(!page)throw Error('所选页面已不存在，请重新打开分享。');
 const scene=journalPageDocument(document,page.id);
 return journalBitmap(host,'#journal-share-preview-export',readerLetters?previewWithoutLetters(scene):scene,{width:Math.max(1,Math.round(width*3)),height:Math.max(1,Math.round(height*3))});
}
