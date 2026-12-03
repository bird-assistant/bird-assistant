import {bindTheme,unbindTheme,themeData} from '../../services/theme';
import {api,community,imageUrl,chatPhoto,hub,sessionRevision} from '../../services/community';
import {collectSharedJournal} from '../../services/shared-journals';
import {nativeEffect} from '../../services/native-deadline';
Page({
 data:{...themeData(),headerHeight:88,title:'鸟友手帐',image:'',author:'',busy:false,collected:false,collecting:false,error:'',source:'publication'},
 _id:'',_index:0,_message:'',_active:false,_generation:0,_photo:null as {path:string;release?:()=>void}|null,
 onLoad(options:Record<string,string|undefined>){this._id=String(options.publication||'');this._message=String(options.message||'');this._index=Math.max(0,Math.floor(Number(options.index)||0));this.setData({source:this._message?'message':'publication',title:String(options.title||'鸟友手帐').slice(0,100)});},
 onShow(){this._active=true;bindTheme(this,true);void this.load();},
 onHide(){this._active=false;this._generation++;},
 onUnload(){this._active=false;this._generation++;this._photo?.release?.();this._photo=null;unbindTheme(this);},
 async load(){const generation=++this._generation,revision=sessionRevision();this.setData({busy:true,error:'',image:''});try{
  if(this._message){const photo=await chatPhoto(this._message);if(!this._active||generation!==this._generation||revision!==sessionRevision()){photo.release?.();return;}this._photo?.release?.();this._photo=photo;this.setData({image:photo.path,author:'来自鸟友分享'});}
  else {if(!this._id)throw new Error('手帐分享暂不可用。');const value=await api(community+'/publications/'+encodeURIComponent(this._id));if(!this._active||generation!==this._generation||revision!==sessionRevision())return;
   const gallery=Array.isArray(value.gallery)?value.gallery:[],item=gallery[this._index]?.kind==='journal'?gallery[this._index]:gallery.find((row:any)=>row.kind==='journal');if(!item)throw new Error('这份分享没有可阅读的手帐页，可能已被移除。');this._index=gallery.indexOf(item);const image=imageUrl(item.image);if(!image)throw new Error('分享页暂未读取，请重试。');this.setData({image,title:item.label||value.title||'鸟友手帐',author:value.publicName||'鸟友分享',collected:!!value.bookmarked});}
 }catch(error){if(this._active&&generation===this._generation)this.setData({error:error instanceof Error?error.message:'分享页暂未读取，可重试。'});}finally{if(this._active&&generation===this._generation)this.setData({busy:false});}},
 imageFailed(){this.setData({error:'分享页未能显示，可重新载入。'});},
 async collect(){if(this.data.collecting||!this.data.image)return;this.setData({collecting:true});try{await collectSharedJournal({source:this._message?'message':'publication',id:this._message||this._id,index:this._index,title:this.data.title});if(this._active)this.setData({collected:true});}catch(error){if(this._active)this.setData({error:error instanceof Error?error.message:'收录未完成，可重试。'});}finally{if(this._active)this.setData({collecting:false});}},
 original(){if(this._id)hub('record',this._id);},
 collection(){nativeEffect(fail=>wx.navigateTo({url:'/journal/collection/index',fail}),'journal-collection');},
 back(){nativeEffect(fail=>wx.navigateBack({fail}),'shared-journal-back');}
});
