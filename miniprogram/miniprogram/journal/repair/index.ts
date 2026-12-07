import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {layout} from '../../services/layout';
import {showAppModal} from '../../services/app-dialogs';
import {inspectJournalDirectory,prepareJournalDirectoryRepair,applyJournalDirectoryRepair,directoryRepairArchives,RepairInspection,RepairPlan} from '../services/directory-repair';
Page({
 data:{...themeData(),height:600,busy:false,confirming:false,status:'',error:'',notice:'',inspection:null as RepairInspection|null,selected:'',plan:null as RepairPlan|null,archives:0},
 _visible:false,_generation:0,
 onLoad(){this.resize();},onShow(){this._visible=true;bindTheme(this,true);this.scan();},onResize(){this.resize();},
 onHide(){this._visible=false;this.cancel();},onUnload(){this._visible=false;this.cancel();unbindTheme(this);},
 resize(){const l=layout(true),w=wx.getWindowInfo(),safe=Math.max(0,w.screenHeight-(w.safeArea?.bottom||w.screenHeight));this.setData({height:Math.max(0,l.height-safe)});},
 work(run:number){return {current:()=>this._visible&&run===this._generation,progress:(status:string)=>{if(this._visible&&run===this._generation)this.setData({status});}};},
 cancel(){this._generation++;this.setData({busy:false,status:'',plan:null});},
 scan(){if(this.data.busy||this.data.confirming)return;this._generation++;try{const inspection=inspectJournalDirectory();this.setData({inspection,selected:inspection.options[0]?.key||'',plan:null,error:'',notice:'',archives:directoryRepairArchives()});}catch(error){this.setData({inspection:null,plan:null,error:error instanceof Error?error.message:'目录暂不可读，原件继续保留。'});}},
 choose(event:WechatMiniprogram.TouchEvent){if(this.data.busy||this.data.confirming)return;const selected=String(event.currentTarget.dataset.key);if(this.data.inspection?.options.some(o=>o.key===selected))this.setData({selected,plan:null,error:'',notice:''});},
 async prepare(){if(this.data.busy||this.data.confirming||!this.data.inspection||!this.data.selected)return;const run=++this._generation;this.setData({busy:true,error:'',notice:'',plan:null,status:'正在完整核对原件与目录…'});try{const plan=await prepareJournalDirectoryRepair(this.data.inspection,this.data.selected,this.work(run));if(this.work(run).current())this.setData({plan});}catch(error){if(this.work(run).current())this.setData({error:error instanceof Error?error.message:'核对未完成，原件仍保留。'});}finally{if(this.work(run).current())this.setData({busy:false,status:''});}},
 async repair(){const plan=this.data.plan;if(!plan||this.data.busy||this.data.confirming)return;const before=this._generation;this.setData({confirming:true});let yes=false;try{yes=(await showAppModal({title:plan.resuming?'继续修复管理目录？':'保留副本并修复管理目录？',content:plan.label+'，包含 '+plan.items+' 条记录。'+(plan.missing||plan.changed?'其中 '+plan.missing+' 份缺失、'+plan.changed+' 份已变化或有重名；只保留记录，不修补、不删除文件。':'原件已完成字节核对。')+'只更换管理目录；修复前副本继续保存在这台设备，不等于外部备份。',confirmText:'确认修复'})).confirm;}finally{this.setData({confirming:false});}if(!yes||!this._visible||before!==this._generation)return;
  const run=++this._generation;this.setData({busy:true,error:'',status:'正在保留副本并提交目录…'});try{const notice=await applyJournalDirectoryRepair(plan,this.work(run));if(this.work(run).current())this.setData({plan:null,inspection:null,notice,archives:directoryRepairArchives()});}catch(error){if(this.work(run).current())this.setData({plan:null,error:error instanceof Error?error.message:'修复尚未结束，所有副本仍保留。请重新检查。'});}finally{if(this.work(run).current())this.setData({busy:false,status:''});}
 },
 backup(){if(!this.data.busy&&!this.data.confirming)wx.navigateTo({url:'/field/backup/index'});},
 back(){if(this.data.busy||this.data.confirming){this.cancel();return;}wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/journal/index'})});}
});
