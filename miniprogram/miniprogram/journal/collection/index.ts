import {bindTheme,unbindTheme,themeData} from '../../services/theme';
import {api,community,imageUrl,sessionRevision,chatThumbnail} from '../../services/community';
import {sharedJournalCollection,removeSharedJournal,sharedJournalKey,SharedJournalRef} from '../services/shared-journals';
import {showAppModal} from '../../services/app-dialogs';
import {nativeEffect} from '../../services/native-deadline';
import {projectCollection,bookmarkNextPage,CollectionRow} from '../services/collection';
import {sharedPublicationPages} from '../services/journal-share-link';
Page({
 _covers:null as Map<string,string>|null,_requested:null as Set<string>|null,_readers:0,
 _private:null as Map<string,{path:string;release?:()=>void}>|null,
 releaseCovers(){
   this._private?.forEach(photo=>photo.release?.());this._private?.clear();
   this._covers?.clear();this._requested?.clear();
 },
 // Re-authorize thumbnails on every visit. Never persist chat bytes or put them in a public URL.
 async privateCover(row:CollectionRow,generation:number,revision:number){
   try{
     const photo=await chatThumbnail(row.id);
     if(!this._active||generation!==this._generation||revision!==sessionRevision()||!this._private||
       !this.data.items.some(item=>item.key===row.key&&item.source==='message')){
       photo.release?.();return;
     }
     this._private.set(row.key,photo);
     this.project();
   }catch{/* Withdrawn media stays a placeholder. */}
   finally{if(generation===this._generation){this._readers--;this.fillCovers();}}
 },
 fillCovers(){
  const generation=this._generation,revision=this._revision;
  if(!this._active||!this._requested||this.data.busy||this.data.offline||revision!==sessionRevision())return;
  while(this._readers<2){
   const row=this.data.items.find(item=>(item.source==='publication'||item.source==='message'&&!!this._private&&!!item.key)&&!item.cover&&!item.verified&&!this._requested?.has(item.source==='message'?item.key:item.id));
   if(!row)return;
   if(row.source==='message'){
     this._requested.add(row.key);this._readers++;void this.privateCover(row,generation,revision);continue;
   }
   this._requested.add(row.id);this._readers++;
   void this.fetchCovers(row.id,generation,revision);
  }
 },
 async fetchCovers(id:string,generation:number,revision:number){
  try{
   const value=await api(community+'/publications/'+encodeURIComponent(id),'GET',undefined,{publicRead:true});
   if(!this._active||this._generation!==generation||revision!==sessionRevision()||value?.id!==id)return;
   const pages=sharedPublicationPages(value);
   for(const ref of this._refs){
    if(ref.source!=='publication'||ref.id!==id)continue;
    const page=pages.find((p:{index:number})=>p.index===ref.index),cover=imageUrl(page?.image);
    if(cover)this._covers?.set(sharedJournalKey(ref),cover);
   }
   this.project();
  }catch{/* Missing or withdrawn pages keep the local placeholder. */}
  finally{if(generation===this._generation){this._readers--;this.fillCovers();}}
 },
 data:{...themeData(),items:[] as CollectionRow[],busy:false,error:'',notice:'',query:'',filter:'all',total:0,page:1,more:false,remoteMore:false,offline:false},
 _active:false,_generation:0,_revision:-1,_refs:[] as SharedJournalRef[],_posts:[] as any[],_hidden:[] as string[],_page:0,_wanted:20,_offset:0,_more:false,
 onShow(){this._active=true;bindTheme(this,true);void this.load();},
 onHide(){this._active=false;this._generation++;this.releaseCovers();this.setData({items:[],busy:false});},
 onUnload(){this._active=false;this._generation++;this.releaseCovers();this._refs=[];this._posts=[];this._hidden=[];unbindTheme(this);},
 project(){const rows=projectCollection(this._refs,this._posts,this._hidden,this.data.query,this.data.filter);this._page=Math.max(0,Math.min(this._page,Math.floor(Math.max(0,rows.length-1)/20)));const visible=rows.slice(this._page*20,this._page*20+20);
   this._private?.forEach((photo,key)=>{if(!visible.some(r=>r.key===key)||this._revision!==sessionRevision()){
     photo.release?.();this._private?.delete(key);this._requested?.delete(key);
   }});
   this.setData({items:visible.map(row=>({...row,cover:this._private?.get(row.key)?.path||imageUrl(row.cover)||(!row.verified&&this._covers?.get(row.key))||''})),total:rows.length,page:this._page+1,more:rows.length>(this._page+1)*20,remoteMore:this._more});this.fillCovers();},
 async load(){this.releaseCovers();this._private=new Map();this._covers=new Map();this._requested=new Set();this._readers=0;const sequence=++this._generation,revision=sessionRevision();if(this._revision!==revision)this.setData({query:'',filter:'all'});this._revision=revision;this._page=0;this._wanted=20;this._offset=0;this._more=false;this._refs=[];this._posts=[];this._hidden=[];
  this.setData({items:[],busy:true,error:'',notice:'',offline:false,total:0,more:false,remoteMore:false});
  try{const state=await sharedJournalCollection();if(!this._active||sequence!==this._generation||revision!==sessionRevision())return;this._refs=state.refs;this._hidden=state.hidden;this.project();await this.remotePage(sequence,revision);}
  catch(error){if(this._active&&sequence===this._generation&&revision===sessionRevision())this.setData({error:error instanceof Error?error.message:'收录列表暂未读取。'});}
  finally{if(this._active&&sequence===this._generation&&revision===sessionRevision()){this.setData({busy:false});this.fillCovers();}}
 },
 async remotePage(sequence:number,revision:number){
  try{for(let batch=0;batch<3;batch++){
   const value=await api(community+'/bookmarks','GET',{limit:20,offset:this._offset});if(!this._active||sequence!==this._generation||revision!==sessionRevision())return;
   const items=Array.isArray(value.items)?value.items:[],known=new Map(this._posts.map(post=>[post.id,post]));for(const post of items)if(post&&typeof post.id==='string')known.set(post.id,post);this._posts=[...known.values()].slice(0,2000);
   const next=bookmarkNextPage(value,this._offset);this._more=next.more&&next.next<2000;this._offset=next.next;if(next.more&&!this._more)this.setData({notice:'已达到本次公开收藏读取上限，可先整理已读取内容。'});this.setData({offline:false});this.project();
   if(!this._more||this.data.total>=this._wanted)break;
  }}catch{if(this._active&&sequence===this._generation&&revision===sessionRevision()){this.setData({offline:true,notice:'暂未连接公开收藏，已保留本机收录。打开分享页时会重新检查访问权限。'});this.project();}}
 },
 async more(){if(this.data.busy)return;const start=(this._page+1)*20,sequence=this._generation,revision=this._revision;
  if(this.data.total<=start&&this._more){this._wanted=start+20;this.setData({busy:true});await this.remotePage(sequence,revision);}
  if(this._active&&sequence===this._generation&&revision===sessionRevision()){if(this.data.total>start)this._page++;this.setData({busy:false});this.project();}
 },
 previous(){if(this.data.busy||this._page<=0)return;this._page--;this.project();},
 async remoteMore(){if(this.data.busy||!this._more)return;const sequence=this._generation,revision=this._revision;this.setData({busy:true});try{await this.remotePage(sequence,revision);}finally{if(this._active&&sequence===this._generation&&revision===sessionRevision()){this.setData({busy:false});this.fillCovers();}}},
 search(event:WechatMiniprogram.CustomEvent<{value:string}>){this._page=0;this._wanted=20;this.setData({query:event.detail.value.slice(0,100)});this.project();},
 filter(event:WechatMiniprogram.TouchEvent){const filter=String(event.currentTarget.dataset.kind);if(!['all','publication','message'].includes(filter))return;this._page=0;this._wanted=20;this.setData({filter});this.project();},
 open(event:WechatMiniprogram.TouchEvent){if(this._revision!==sessionRevision())return;const row=this.data.items.find(r=>r.key===event.currentTarget.dataset.key);if(!row)return;nativeEffect(fail=>wx.navigateTo({url:'/journal/shared/index?'+(row.source==='message'?'message=':'publication=')+encodeURIComponent(row.id)+'&index='+row.index+'&title='+encodeURIComponent(row.title),fail}),'read-shared-journal');},
 async remove(event:WechatMiniprogram.TouchEvent){if(this.data.busy)return;const row=this.data.items.find(r=>r.key===event.currentTarget.dataset.key),revision=this._revision,sequence=this._generation;if(!row||revision!==sessionRevision())return;
  const answer=await showAppModal({title:'移出我的收录？',content:'只整理当前账号的本机收录列表。原帖、原作者内容和讨论页收藏会保留。可回到原分享页再次收录。',confirmText:'移出收录'});
  if(!answer.confirm||!this._active||sequence!==this._generation||revision!==sessionRevision())return;
  this.setData({busy:true,error:''});try{await removeSharedJournal(row,revision);if(!this._active||sequence!==this._generation||revision!==sessionRevision())return;
   const state=await sharedJournalCollection();if(!this._active||sequence!==this._generation||revision!==sessionRevision())return;this._refs=state.refs;this._hidden=state.hidden;this.setData({notice:'已移出本机收录；原帖及讨论页收藏保留。'});this.project();
  }catch(error){if(this._active&&sequence===this._generation&&revision===sessionRevision())this.setData({error:error instanceof Error?error.message:'整理未完成，原列表仍保留。'});}finally{if(this._active&&sequence===this._generation&&revision===sessionRevision()){this.setData({busy:false});this.fillCovers();}}
 },
 imageFailed(event:WechatMiniprogram.TouchEvent){const index=this.data.items.findIndex(r=>r.key===event.currentTarget.dataset.key);if(index>=0)this.setData({['items['+index+'].cover']:''});},
online(){wx.navigateTo({url:'/journal/network/index'});},
  files(){nativeEffect(fail=>wx.navigateTo({url:'/journal/received/index',fail}),'received-journal-files');},
 back(){nativeEffect(fail=>wx.navigateBack({fail}),'journal-collection-back',()=>nativeEffect(fail=>wx.switchTab({url:'/pages/journal/index',fail}),'journal-collection-home'));}
});
