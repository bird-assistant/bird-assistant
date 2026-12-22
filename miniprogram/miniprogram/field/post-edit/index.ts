import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {api,community,sessionRevision,invalidateByline,hub} from '../../services/community';
import {showAppModal} from '../../services/app-dialogs';
import {readPhotoDetails,readEmbeddedPhotoDetails} from '../../services/photo-details';

type Post={id:string;version:string;title:string;body:string;anonymous:boolean;nickname:string;
  publishedName:string;attributionLock:string;canEmptyBody:boolean;status:string};
type Change=WechatMiniprogram.CustomEvent<{value:string}>;

Page({
  data:{...themeData(),loading:true,saving:false,dirty:false,error:'',title:'',body:'',limit:2000,
    anonymous:true,signature:'',lock:'',ready:false,approved:false,conflict:false,emptyAllowed:false},
  _post:null as Post|null,_suffix:'',_request:0,_session:0,_path:'',_closed:false,
  onLoad(options:Record<string,string|undefined>){
    bindTheme(this,true);
    this._session=sessionRevision();
    this._path=community+'/publications/'+encodeURIComponent(options.id||'')+'/edit';
    void this.load();
  },
  onShow(){bindTheme(this,true);this.current();},
  onUnload(){this._closed=true;this._post=null;this._suffix='';unbindTheme(this);},
  current(){
    if(this._closed)return false;
    if(this._session===sessionRevision())return true;
    this._post=null;this._suffix='';
    this.setData({title:'',body:'',signature:'',ready:false,saving:false,dirty:false,loading:false,error:'账号已切换，请返回后重新打开。'});
    return false;
  },
  async load(){
    if(!this.current()||this.data.saving)return;
    const request=++this._request;
    this.setData({loading:true,error:''});
    try{
      const post:Post=await api(this._path);
      if(!this.current()||request!==this._request)return;
      if(!post.version||typeof post.body!=='string'||typeof post.anonymous!=='boolean')throw new Error('无法读取帖子版本。');
      const body=readEmbeddedPhotoDetails(readPhotoDetails(post.body).body).body;
      this._post=post;
      this._suffix=post.body.slice(body.length);
      this.setData({title:post.title,body,limit:2000-this._suffix.length,anonymous:post.anonymous,
        signature:post.anonymous?post.nickname:post.publishedName,lock:post.attributionLock,
        approved:post.status==='approved',emptyAllowed:post.canEmptyBody,ready:true,conflict:false,dirty:false});
    }catch(error){
      if(this.current()&&request===this._request)this.setData({error:error instanceof Error?error.message:'读取失败，请重试。'});
    }finally{if(this.current()&&request===this._request)this.setData({loading:false});}
  },
  update(){
    const p=this._post;
    if(p)this.setData({dirty:this.data.title.trim()!==p.title||this.data.body.trim()+this._suffix!==p.body||this.data.anonymous!==p.anonymous,
      error:this.data.conflict?this.data.error:''});
  },
  titleInput(e:Change){if(this.data.saving)return;this.setData({title:e.detail.value});this.update();},
  bodyInput(e:Change){if(this.data.saving)return;this.setData({body:e.detail.value});this.update();},
  toggle(){
    if(this.data.lock||this.data.saving)return;
    this.setData({anonymous:!this.data.anonymous});this.update();
  },
  async reload(){
    if(this.data.dirty&&!(await showAppModal({title:'丢弃本次修改？',content:'将重新读取最新内容。',confirmText:'重新读取'})).confirm)return;
    await this.load();
  },
  async back(){
    if(this.data.saving)return;
    if(this.data.dirty&&!(await showAppModal({title:'放弃修改？',content:'本次编辑尚未提交。',confirmText:'放弃修改',cancelText:'继续编辑'})).confirm)return;
    if(!this._closed)wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/community/index'})});
  },
  async save(){
    const p=this._post;
    if(!p||this.data.loading||!this.current()||this.data.saving||!this.data.dirty||this.data.conflict)return;
    const body=this.data.body.trim(),title=this.data.title.trim(),anonymous=this.data.anonymous;
    if(!body&&!p.canEmptyBody){this.setData({error:'请填写正文。'});return;}
    if(body.length>this.data.limit||title.length>100){this.setData({error:'内容过长，请精简后重试。'});return;}
    const disclose=p.anonymous&&!anonymous;
    const hideOnly=p.status==='approved'&&!p.anonymous&&anonymous&&title===p.title&&body+this._suffix===p.body;
    const change=disclose?'这篇匿名帖将公开署名「'+p.nickname+'」并显示头像和头像框，读者可以查看你的主页。不会附带简介。':
      !p.anonymous&&anonymous?'帖子将隐藏署名和简介。已发出的评论和他人保存的内容不会改变。':'';
    this.setData({saving:true,error:''});
    try{
      const result=await showAppModal({title:disclose?'确认公开署名？':hideOnly?'改为匿名？':'提交修改？',content:change+
        (hideOnly?'本次只更改署名，立即生效。':this.data.approved?'原帖会暂时隐藏，审核通过后重新公开。':'修改后将重新送审。'),confirmText:'确认提交',cancelText:'继续编辑'});
      if(!result.confirm||!this.current())return;
      const saved=await api(this._path,'PUT',{version:p.version,title,body:body+this._suffix,anonymous,confirm_attribution:disclose});
      if(!this.current())return;
      if(saved?.id!==p.id||typeof saved.changed!=='boolean')throw new Error('未能确认保存结果，请重新读取。');
      this._post=null;
      this.setData({dirty:false,ready:false});
      wx.showToast({title:!saved.changed?'内容未变化':saved.status==='approved'?'本帖已匿名':'已提交审核',icon:'none'});
      invalidateByline();hub('mine');
    }catch(error){
      if(!this.current())return;
      const conflict=(error as {statusCode?:number})?.statusCode===409;
      this.setData({conflict,error:conflict?'帖子或署名已变化。请先复制要保留的文字，再重新读取。':error instanceof Error?error.message:'提交失败，请重试。'});
    }finally{if(this.current())this.setData({saving:false});}
  }
});
