import {bindTheme,unbindTheme,themeData} from '../../services/theme';
import {api,community,imageUrl,sessionRevision} from '../../services/community';
import {sharedJournalRefs,SharedJournalRef} from '../../services/shared-journals';
import {nativeEffect} from '../../services/native-deadline';
Page({
 data:{...themeData(),items:[] as Array<SharedJournalRef&{cover:string;author:string}>,busy:false,error:''},_active:false,_generation:0,
 onShow(){this._active=true;bindTheme(this,true);void this.load();},onHide(){this._active=false;this._generation++;},onUnload(){this._active=false;this._generation++;unbindTheme(this);},
 async load(){const sequence=++this._generation,revision=sessionRevision();this.setData({busy:true,error:''});try{
  const refs=await sharedJournalRefs();let posts:any[]=[];try{posts=(await api(community+'/bookmarks')).items||[];}catch{if(!refs.length)throw new Error('收录列表暂未读取，请登录后重试。');}
  if(!this._active||sequence!==this._generation||revision!==sessionRevision())return;
  const items=refs.filter(ref=>ref.source==='message').map(ref=>({...ref,cover:'',author:'鸟友分享 · 本机收录'}));
  for(const post of posts)for(let index=0;index<(post.gallery||[]).length;index++){const media=post.gallery[index];if(media.kind==='journal')items.push({source:'publication',id:post.id,index,title:media.label||post.title||'鸟友手帐',at:post.created||'',cover:imageUrl(media.image),author:post.publicName||'鸟友分享'});}
  this.setData({items});
 }catch(error){if(this._active&&sequence===this._generation)this.setData({error:error instanceof Error?error.message:'收录列表暂未读取。'});}finally{if(this._active&&sequence===this._generation)this.setData({busy:false});}},
 open(event:WechatMiniprogram.TouchEvent){const row=this.data.items[Number(event.currentTarget.dataset.index)];if(!row)return;nativeEffect(fail=>wx.navigateTo({url:'/journal/shared/index?'+(row.source==='message'?'message=':'publication=')+encodeURIComponent(row.id)+'&index='+row.index+'&title='+encodeURIComponent(row.title),fail}),'read-shared-journal');},
 back(){wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/journal/index'})});}
});
