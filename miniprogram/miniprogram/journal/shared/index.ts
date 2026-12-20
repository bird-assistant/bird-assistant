import {bindTheme,unbindTheme,themeData} from '../../services/theme';
import {api,community,imageUrl,chatPhoto,hub,sessionRevision,sessionState} from '../../services/community';
import {sharedTitle,collectSharedJournal,sharedJournalCollection,sharedJournalKey} from '../services/shared-journals';
import {nativeEffect} from '../../services/native-deadline';
import {journalShareCard,sharedPublicationPages} from '../services/journal-share-link';
Page({
 data:{...themeData(),headerHeight:88,title:'鸟友手帐',image:'',author:'',busy:false,collected:false,collecting:false,error:'',source:'publication',pages:[] as Array<{index:number;image:string;label:string}>,current:0,canShare:false,collectedKeys:[] as string[]},
 _id:'',_index:0,_message:'',_active:false,_generation:0,_photo:null as {path:string;release?:()=>void}|null,
 onLoad(options:Record<string,string|undefined>){this._id=String(options.publication||'').slice(0,128);this._message=String(options.message||'').slice(0,128);this._index=Math.max(0,Math.min(8,Math.floor(Number(options.index)||0)));this.setData({source:this._message?'message':'publication',title:sharedTitle(options.title)});this.shareMenu(false);},
 shareMenu(show:boolean){nativeEffect(fail=>show?wx.showShareMenu?.({menus:['shareAppMessage'],fail}):wx.hideShareMenu?.({menus:['shareAppMessage','shareTimeline'],fail}),'journal-share-menu');},
 onShareAppMessage(){return this.data.canShare&&!this._message&&!this.data.error?journalShareCard(this._id,this._index,this.data.title,this.data.image):journalShareCard('',0,'');},
 onShow(){this._active=true;bindTheme(this,true);void this.load();},
 onHide(){this._swipe=null;this._active=false;this._generation++;},
 onUnload(){this._active=false;this._generation++;this._photo?.release?.();this._photo=null;unbindTheme(this);},
 async load(){const generation=++this._generation,revision=sessionRevision();this.setData({busy:true,error:'',image:'',pages:[],current:0,canShare:false,collected:false,collectedKeys:[],collecting:false});this.shareMenu(false);try{
  if(this._message){const photo=await chatPhoto(this._message);if(!this._active||generation!==this._generation||revision!==sessionRevision()){photo.release?.();return;}this._photo?.release?.();this._photo=photo;this.setData({image:photo.path,author:'来自鸟友分享'});}
  else {if(!this._id)throw new Error('手帐分享暂不可用。');const value=await api(community+'/publications/'+encodeURIComponent(this._id),'GET',undefined,{publicRead:true});if(!this._active||generation!==this._generation||revision!==sessionRevision())return;
   const pages=sharedPublicationPages(value).map((page:{index:number;image:string;label:string})=>({...page,image:imageUrl(page.image)}));if(!pages.length)throw new Error('这份分享没有可阅读的手帐页，可能已被移除。');const current=Math.max(0,pages.findIndex((page:{index:number})=>page.index===this._index)),item=pages[current];this._index=item.index;const image=item.image;if(!image)throw new Error('分享页暂未读取，请重试。');this.setData({pages,current,image,title:item.label||value.title||'鸟友手帐',author:value.publicName||'鸟友分享',collected:false,canShare:true});this.shareMenu(true);}
 await this.refreshCollected(generation,revision);
 }catch(error){if(this._active&&generation===this._generation)this.setData({error:error instanceof Error?error.message:'分享页暂未读取，可重试。'});}finally{if(this._active&&generation===this._generation)this.setData({busy:false});}},
 async refreshCollected(generation:number,revision:number){if(!sessionState())return;try{const state=await sharedJournalCollection();if(!this._active||generation!==this._generation||revision!==sessionRevision())return;const collectedKeys=state.refs.map(sharedJournalKey);this.setData({collectedKeys,collected:collectedKeys.includes(sharedJournalKey({source:this._message?'message':'publication',id:this._message||this._id,index:this._index}))});}catch{/* Public reading remains independent of a local collection failure. */}},
 imageFailed(){this.setData({image:'',canShare:false,error:'分享页未能显示或已撤回，可重新载入。'});this.shareMenu(false);},
 _swipe:null as {x:number;y:number}|null,
 startSwipe(e:WechatMiniprogram.TouchEvent){const t=e.touches[0];this._swipe=t&&e.touches.length===1?{x:t.clientX,y:t.clientY}:null;},
 cancelSwipe(){this._swipe=null;},
 endSwipe(e:WechatMiniprogram.TouchEvent){
  const start=this._swipe,t=e.changedTouches[0];this._swipe=null;
  if(!start||!t||e.touches.length||!this._active||this.data.pages.length<2)return;
  const dx=t.clientX-start.x,dy=t.clientY-start.y;
  if(Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.6)this.turnBy(dx<0?1:-1);
 },
 turn(event:WechatMiniprogram.TouchEvent){this.turnBy(Number(event.currentTarget.dataset.delta));},
 turnBy(delta:number){const current=this.data.current+delta,page=this.data.pages[current];if(!page||this.data.busy||this.data.collecting)return;this._index=page.index;this.setData({current,image:page.image,title:page.label||'鸟友手帐',error:'',canShare:true,collected:this.data.collectedKeys.includes(sharedJournalKey({source:'publication',id:this._id,index:this._index}))});this.shareMenu(true);},
 async collect(){if(this.data.collecting||!this.data.image)return;const generation=this._generation,revision=sessionRevision();this.setData({collecting:true});try{await collectSharedJournal({source:this._message?'message':'publication',id:this._message||this._id,index:this._index,title:this.data.title});if(this._active&&generation===this._generation&&revision===sessionRevision())this.setData({collected:true,collectedKeys:[...new Set([...this.data.collectedKeys,sharedJournalKey({source:this._message?'message':'publication',id:this._message||this._id,index:this._index})])]});}catch(error){if(this._active&&generation===this._generation&&revision===sessionRevision())this.setData({error:error instanceof Error?error.message:'收录未完成，可重试。'});}finally{if(this._active&&generation===this._generation&&revision===sessionRevision())this.setData({collecting:false});}},
 original(){if(this._id)hub('record',this._id);},
 collection(){nativeEffect(fail=>wx.navigateTo({url:'/journal/collection/index',fail}),'journal-collection');},
 back(){const home=()=>nativeEffect(fail=>wx.switchTab({url:'/pages/journal/index',fail}),'shared-journal-home');if(typeof getCurrentPages!=='function'||getCurrentPages().length<=1){home();return;}nativeEffect(fail=>wx.navigateBack({fail}),'shared-journal-back',home);}
});
