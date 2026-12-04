import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {captureRecoveryRows,retryCaptureReceipt,deferCaptureReceipt,CaptureRecoveryRow} from '../../services/capture-receipts';
import {nativeCallbacks,nativeEffect} from '../../services/native-deadline';
import {queueProfileHistory} from '../../services/draft-navigation';
Page({
 data:{...themeData(),items:[] as CaptureRecoveryRow[],archived:false,busy:false,working:'',error:'',notice:'',damaged:0},_active:false,_generation:0,
 onShow(){this._active=true;bindTheme(this,true);this.load();},onHide(){this._active=false;this._generation++;this.setData({busy:false,working:''});},onUnload(){this._active=false;this._generation++;unbindTheme(this);},
 load(){try{const state=captureRecoveryRows(this.data.archived);this.setData({items:state.items,damaged:state.damaged,error:state.error||(state.overflow?'恢复记录较多，先处理当前可见的照片。':'')});}catch{this.setData({error:'恢复列表暂未读取，原照片未改动。'});}},
 shelf(event:WechatMiniprogram.TouchEvent){if(this.data.busy)return;this.setData({archived:event.currentTarget.dataset.kind==='later',notice:''});this.load();},
 async retry(event:WechatMiniprogram.TouchEvent){if(this.data.busy)return;const id=String(event.currentTarget.dataset.id),generation=this._generation;if(!this.data.items.some(r=>r.id===id))return;this.setData({busy:true,working:id,error:'',notice:''});
  try{await retryCaptureReceipt(id);if(this._active&&generation===this._generation)this.setData({notice:'已恢复到「我的观察」，原照片仍保留。'});}catch(error){if(this._active&&generation===this._generation)this.setData({error:error instanceof Error?error.message:'恢复未完成，原照片仍保留。'});}finally{if(this._active&&generation===this._generation){this.setData({busy:false,working:''});const error=this.data.error;this.load();if(error)this.setData({error});}}
 },
 defer(event:WechatMiniprogram.TouchEvent){if(this.data.busy)return;try{deferCaptureReceipt(String(event.currentTarget.dataset.id),this.data.archived);this.setData({notice:this.data.archived?'已移回待恢复列表。':'已放入「稍后处理」，原照片未删除。'});this.load();}catch(error){this.setData({error:error instanceof Error?error.message:'暂未移动，原照片未改动。'});}},
 preview(event:WechatMiniprogram.TouchEvent){const row=this.data.items.find(r=>r.id===String(event.currentTarget.dataset.id));if(row?.path)nativeCallbacks(wx.previewImage,{urls:[row.path],fail:()=>this.setData({error:'原照片暂未显示，恢复记录仍保留。'})},'capture-recovery-preview');},
 observations(){queueProfileHistory();nativeEffect(fail=>wx.switchTab({url:'/pages/profile/index',fail}),'capture-recovery-observations',()=>{queueProfileHistory(false);this.setData({error:'观察列表暂未打开，请重试。'});});},
 back(){nativeEffect(fail=>wx.navigateBack({fail}),'capture-recovery-back',()=>nativeEffect(fail=>wx.switchTab({url:'/pages/identify/index',fail}),'capture-recovery-home'));}
});
