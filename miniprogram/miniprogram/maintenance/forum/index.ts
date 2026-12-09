import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {layout} from '../../services/layout';
import {softHaptic} from '../../services/touch-feedback';
import {showAppModal} from '../../services/app-dialogs';
import {api,community,sessionRevision,sessionState} from '../../services/community';
import {businessOrigin} from '../../services/vision-network';
import {forumFileSends,acknowledgeForumSends} from '../../services/forum-storage';
import {inspectForumDirectory,prepareForumDirectoryRepair,applyForumDirectoryRepair,ForumRepairInspection,ForumRepairPlan} from '../services/forum-directory-repair';
type Scope={owner:string;origin:string;revision:number};
const explain=(e:unknown)=>e instanceof Error?e.message:'本次核对未完成，旧目录与文件保留。';
Page({
 data:{...themeData(),height:600,ready:false,busy:false,confirming:false,completed:false,details:false,account:'',held:0,inspection:null as ForumRepairInspection|null,selected:'',plan:null as ForumRepairPlan|null,error:'',notice:'',progress:''},
 _active:false,_disposed:false,_generation:0,_scope:null as Scope|null,_inspection:null as ForumRepairInspection|null,_plan:null as ForumRepairPlan|null,
 onLoad(){this.resize();},onShow(){this._active=true;bindTheme(this,true);void this.scan();},
 onHide(){this._active=false;this._generation++;this.redact();},onUnload(){this._active=false;this._disposed=true;this._generation++;this._scope=null;this._inspection=null;this._plan=null;unbindTheme(this);},onResize(){this.resize();},
 resize(){this.setData({height:Math.max(60,layout(true).height)});},
 valid(g?:number){return !this._disposed&&this._active&&(g??this._generation)===this._generation&&!!this._scope&&this._scope.origin===businessOrigin()&&this._scope.revision===sessionRevision()&&sessionState()!=='out';},
 redact(){this._scope=null;this._inspection=null;this._plan=null;if(!this._disposed)this.setData({ready:false,busy:false,confirming:false,completed:false,details:false,account:'',held:0,inspection:null,selected:'',plan:null,error:'',notice:'',progress:''});},
 async fresh(g:number){if(!this.valid(g))throw Error('页面、账号或服务已变化，请重新检查。');const scope=this._scope!,account=await api(community+'/account');if(!this.valid(g)||this._scope!==scope||account?.id!==scope.owner)throw Error('当前账号已变化，目录与原件没有覆盖。');},
 work(g:number){return {current:()=>this.valid(g),progress:(progress:string)=>{if(this.valid(g))this.setData({progress});},beforeCommit:()=>this.fresh(g)};},
 fail(e:unknown,g:number){if(!this._active||this._disposed||g!==this._generation)return;const message=explain(e);if(!this.valid(g)||message.includes('账号已变化'))this.redact();this.setData({error:message});},
 async scan(){
  if(!this._active||this._disposed||this.data.busy||this.data.confirming)return;const g=++this._generation,origin=businessOrigin(),revision=sessionRevision();this.redact();this.setData({busy:true,progress:'正在核对当前鸟友号…'});
  try{if(sessionState()==='out')throw Error('请先登录鸟友号，再检查本账号目录。');const account=await api(community+'/account');if(!this._active||this._disposed||g!==this._generation)return;
   if(origin!==businessOrigin()||revision!==sessionRevision()||sessionState()==='out'||!/^bird_[a-f0-9]{32}$/.test(account?.id||''))throw Error('账号或服务已变化，请重新检查。');
   this._scope={owner:account.id,origin,revision};const held=forumFileSends(account.id).length;this.setData({ready:true,held,account:'当前鸟友号 · '+account.id.slice(-6)});
   const inspection=inspectForumDirectory(account.id);if(!this.valid(g))return;this._inspection=inspection;this.setData({inspection});
  }catch(e){this.fail(e,g);}finally{if(this._active&&!this._disposed&&g===this._generation)this.setData({busy:false,progress:''});}
 },
 choose(e:WechatMiniprogram.TouchEvent){if(!this.data.ready||this.data.busy||this.data.confirming)return;if(!this.valid()){this.redact();return;}const key=String(e.currentTarget.dataset.key);if(key===this.data.selected||!this._inspection?.options.some(o=>o.key===key))return;this._plan=null;this.setData({selected:key,plan:null,error:'',notice:''});softHaptic();},
 disclosure(){if(this.data.busy||this.data.confirming)return;if(!this.valid()){this.redact();return;}this.setData({details:!this.data.details});},
 async prepare(){
  if(!this.data.ready||this.data.busy||this.data.confirming||!this._inspection||!this.data.selected)return;if(!this.valid()){this.redact();return;}const g=this._generation;this._plan=null;this.setData({busy:true,plan:null,error:'',notice:'',progress:'正在核对目录与现有文件…'});
  try{await this.fresh(g);const plan=await prepareForumDirectoryRepair(this._inspection!,this.data.selected,this.work(g));if(!this.valid(g))return;this._plan=plan;this.setData({plan});softHaptic();}catch(e){this.fail(e,g);}finally{if(this._active&&!this._disposed&&g===this._generation)this.setData({busy:false,progress:''});}
 },
 reselect(){if(this.data.busy||this.data.confirming||!this.valid())return;this._plan=null;this.setData({plan:null,error:'',notice:''});},
 async repair(){
  if(!this._plan||this.data.busy||this.data.confirming||!this.valid())return;const plan=this._plan,g=this._generation;this.setData({confirming:true,error:''});
  try{const answer=await showAppModal({title:plan.resuming?'继续素材目录修复？':'保留旧目录并修复？',content:plan.label+'，共 '+plan.items+' 项记录。缺失 '+plan.missing+'、大小或类型变化 '+plan.changed+'、重复位置 '+plan.collisions+'；不会补回或删除这些文件。只替换素材管理目录，先保留 '+plan.snapshots+' 份旧目录的完整字节。草稿与发送回执不变，本机副本不等于外部备份。',confirmText:plan.resuming?'继续修复':'保留副本并修复',cancelText:'继续核对'});
   if(!this.valid(g)){if(this._active&&g===this._generation)this.redact();return;}if(!answer.confirm)return;this.setData({busy:true,progress:'正在保留旧目录并提交修复…'});await this.fresh(g);const notice=await applyForumDirectoryRepair(plan,this.work(g));if(!this.valid(g))return;this._plan=null;this._inspection=null;this.setData({plan:null,inspection:null,selected:'',completed:true,notice});softHaptic();
  }catch(e){if(this.valid(g)){this._plan=null;this.setData({plan:null});}this.fail(e,g);}finally{if(this._active&&!this._disposed&&g===this._generation)this.setData({busy:false,confirming:false,progress:''});}
 },
 async acknowledge(){
  if(!this.data.ready||this.data.busy||this.data.confirming||!this.valid())return;const g=this._generation;this.setData({confirming:true,error:''});
  try{const expected=forumFileSends(this._scope!.owner);if(!expected.length){this.setData({held:0});return;}const answer=await showAppModal({title:'系统文件发送已全部结束？',content:'本账号有 '+expected.length+' 条发送保留。只有在旧发送界面全部结束、不会继续读取文件后确认。这里只解除保留标记，不删除文件，也不代表接收端已经保存。',confirmText:'我已结束发送',cancelText:'继续保留'});
   if(!this.valid(g)){if(this._active&&g===this._generation)this.redact();return;}if(!answer.confirm)return;await this.fresh(g);acknowledgeForumSends(this._scope!.owner,expected,this.work(g));if(this.valid(g)){this._plan=null;this.setData({held:0,plan:null,notice:'发送保留已解除，文件继续保留；请重新核对目录。'});}
  }catch(e){this.fail(e,g);}finally{if(this._active&&!this._disposed&&g===this._generation)this.setData({confirming:false});}
 },
 cancel(){this._generation++;this._plan=null;if(!this._disposed)this.setData({busy:false,confirming:false,plan:null,progress:'',notice:'本次等待已停止。文件与旧目录保留；若修复已开始，请重新检查后继续。'});},
 back(){if(this.data.busy||this.data.confirming){this.cancel();return;}wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/community/index'})});}
});
