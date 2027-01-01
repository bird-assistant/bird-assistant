import {api,hub,sessionRevision,sessionState} from '../../services/community';
import {bindTheme,themeData,unbindTheme} from '../../services/theme';
import {showAppModal} from '../../services/app-dialogs';
import {navigate} from '../../services/navigation';

const root='/api/v1/community/android/';
const options={
  private:{title:'允许私人同步？',label:'私人同步码',confirm:'生成私人同步码',
    text:'仅用于自己的羽迹安卓端。临时连接一小时，可访问鸟友资料、消息、讨论、在线手帐、AI 服务，以及私人原稿、地点和账号备份。请勿转发。'},
  pair:{title:'临时连接鸟友号？',label:'临时连接码',confirm:'生成连接码',
    text:'连接一小时，可收发私信、发帖、使用在线手帐与 AI 服务。无法取回私人备份。仅在自己的设备输入。'},
  bind:{title:'为原鸟友号设置独立登录？',label:'独立登录绑定码',confirm:'生成绑定码',
    text:'输入此码的人可以为当前鸟友号设置长期有效的用户名和密码，访问账号资料和私人备份。只在自己的安卓端使用。断开临时连接不会解除绑定。'},
  revoke:{title:'断开临时连接？',label:'',confirm:'断开并撤销',
    text:'撤销当前安卓临时会话与未使用的码。已设置的独立密码和已导入的本机资料会保留。'}
};
type Mode=keyof typeof options;
Page({
  data:{...themeData(),code:'',label:'',seconds:0,busy:false,status:'',binding:false},
  _visible:false,_epoch:0,_timer:0,_deadline:0,_owner:-1,
  onShow(){this._visible=true;bindTheme(this,true);},
  onHide(){this.pause();},
  onUnload(){this.pause();unbindTheme(this);},
  pause(){
    this._visible=false;this._epoch++;
    this.clearCode();this.setData({busy:false,status:''});
  },
  clearCode(){
    clearTimeout(this._timer);this._deadline=0;this._owner=-1;
    this.setData({seconds:0,code:'',label:'',binding:false});
  },
  tick(){
    if(!this._visible||!this._deadline)return;
    const seconds=Math.ceil((this._deadline-Date.now())/1000);
    if(seconds<=0||this._owner!==sessionRevision()||sessionState()!=='active'){
      this.clearCode();this.setData({status:'此码已失效或登录已变化，请重新生成。'});return;
    }
    this.setData({seconds});
    this._timer=setTimeout(()=>this.tick(),1000);
  },
  async issue(e:WechatMiniprogram.TouchEvent){
    const kind=e.currentTarget.dataset.kind as Mode;
    if(!this._visible||this.data.busy||!Object.prototype.hasOwnProperty.call(options,kind))return;
    if(sessionState()!=='active'){hub('account');return;}
    const epoch=++this._epoch,revision=sessionRevision(),option=options[kind];
    const active=()=>this._visible&&epoch===this._epoch;
    const same=()=>active()&&revision===sessionRevision()&&sessionState()==='active';
    this.setData({busy:true,status:''});
    try{
      const answer=await showAppModal({title:option.title,content:option.text,confirmText:option.confirm});
      if(!same()||!answer.confirm)return;
      this.clearCode();
      const started=Date.now();
      const reply=kind==='revoke'?await api(root+'link','DELETE'):kind==='bind'?await api(root+'binding-code','POST'):
        await api(root+'link','POST',{journals:true,privateData:kind==='private'});
      if(!same())return;
      if(kind==='revoke'){this.setData({status:'临时连接已断开。'});return;}
      if(!reply||typeof reply.code!=='string'||!/^[2-9A-HJ-NP-Z]{12}$/.test(reply.code)||
         !Number.isInteger(reply.expires_in)||reply.expires_in<=0||reply.purpose!==(kind==='bind'?'bind':'pair')){
        this.setData({status:'服务端需要升级后才能安全区分临时连接与绑定。请先用文件迁移。'});return;
      }
      this._deadline=started+Math.min(reply.expires_in,120)*1000;
      this._owner=revision;
      if(this._deadline>Date.now())this.setData({code:reply.code.match(/.{4}/g).join(' '),label:option.label,binding:kind==='bind'});
      this.tick();
      wx.pageScrollTo?.({scrollTop:0,duration:180});
    }catch(error){
      if(!same())return;
      const err=error as {code?:string};
      this.setData({status:err?.code==='ALREADY_BOUND'?'已设置独立登录，请在安卓端直接登录。':
       kind==='bind'?'绑定服务暂不可用。请确认已升级服务端，或先用文件迁移。':'连接服务暂不可用，请检查登录与网络，也可先用文件迁移。'});
    }finally{if(active())this.setData({busy:false});}
  },
  copyCode(){
    if(this._owner!==sessionRevision()||sessionState()!=='active'||this._deadline<=Date.now()||!this.data.code){this.clearCode();return;}
    wx.setClipboardData({data:this.data.code.replace(/ /g,''),fail:()=>wx.showToast({title:'请手动输入',icon:'none'})});
  },
  file(){if(!this.data.busy)navigate({url:'/field/backup/index?target=android'});},
  backup(){if(!this.data.busy)navigate({url:'/field/backup/index'});},
  back(){wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/profile/index'})});}
});
