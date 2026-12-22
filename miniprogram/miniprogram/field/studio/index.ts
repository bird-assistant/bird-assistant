import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {layout,windowSafeInsets} from '../../services/layout';
import {personalLayout} from '../../services/personal-layout';
import {api,community,imageUrl,downloadMemberCover,saveAlbumCover,sessionRevision,sessionState} from '../../services/community';
import {choosePhoto} from '../../services/media';
import {navigate} from '../../services/navigation';
import {CoverPreset,freshLayout,Layout,loadPresentation,present,previewLayout,profileImageUrl,profileFrames,profileStatuses,profileTags,profileThemes,Work} from '../../services/profile-showcase';

type Tap = WechatMiniprogram.TouchEvent;
const localPresets:CoverPreset[] = [
  {id:'woodland',name:'林间枝影',image:'',thumb:'/field/assets/cover-thumbs/woodland.jpg'},
  {id:'waterside',name:'水岸鸟踪',image:'',thumb:'/field/assets/cover-thumbs/waterside.jpg'}
];
Page({
  onLoad(){bindTheme(this,true);},
  data:{...themeData(),...personalLayout(390,650),studioHeaderHeight:68,studioPaneHeight:588,studioFooterHeight:62,profile:null as {nickname:string;birdNumber:string;level:number;featured:string[];avatar:string;bio:string}|null,
    catalogue:[] as Work[], presets:[] as CoverPreset[], layout:freshLayout(), display:present(), horizontalCrop:false,albumPath:'',albumTile:'',savedVersion:null as Layout['coverPhoto'],picking:false,
    frames:profileFrames,frameSample:'',framesEnabled:false,themes:profileThemes, tags:[] as {name:string;selected:boolean}[], statuses:profileStatuses,
    choices:[] as {id:string;title:string;image?:string;rank:number}[],
    studioAnchor:'',preview:false, loading:true, saving:false, error:'', dirty:false,dragId:'',previousOrder:[] as string[],
    publicPosts:[] as Work[], publicBookmarks:[] as Work[], previewTab:'posts',bookmarksVisible:false},
  _owner:'',_revision:-1,_load:0,_syncIdentity:false,_rows:[] as number[],_savedCover:'',
  resizeStudio(){if(typeof wx.getWindowInfo!=='function')return;const box=layout(true),panes=personalLayout(box.width,box.height),info=wx.getWindowInfo(),safe=windowSafeInsets(info).bottom,footer=(panes.personalShort?52:62)+safe;this.setData({...panes,studioHeaderHeight:box.headerHeight,studioFooterHeight:footer,studioPaneHeight:Math.max(0,box.height-footer),studioPreviewWidth:Math.round(box.width>=1000?box.width*2/3:box.width/2)});},
  onResize(){this.resizeStudio();},
  onShow(){bindTheme(this,true);
    this.resizeStudio();
    if(!this.data.profile || this._revision!==sessionRevision()){void this.load();return;}
    if(this._syncIdentity){this._syncIdentity=false;void this.refreshIdentity();}
  },
  async refreshIdentity(){
    const revision=this._revision;
    try{const account=await api(community+'/account');
      if(revision===sessionRevision() && account.id===this._owner)this.setData({profile:account.profile,bookmarksVisible:account.profile?.bookmarks==='public'});
    }catch{this.setData({error:'资料刷新失败，请重新进入主页。'});}
  },
  _noticeTimer:0 as ReturnType<typeof setTimeout>,
  coverHint(text:string){
    clearTimeout(this._noticeTimer);
    const run=this._load;
    this.setData({error:text});
    this._noticeTimer=setTimeout(()=>{if(this._load===run&&this.data.error===text)this.setData({error:''});},4500);
  },
  onUnload(){clearTimeout(this._noticeTimer);unbindTheme(this);this._load++;},
  async load(){
    const generation=++this._load, revision=sessionRevision();
    this._owner='';this._revision=revision;this._syncIdentity=false;this._rows=[];this._savedCover='';
    this.setData({framesEnabled:false,frameSample:'',profile:null,catalogue:[],presets:[],choices:[],display:present(),layout:freshLayout(),error:'',loading:true,
      preview:false,dirty:false,saving:false,publicPosts:[],publicBookmarks:[],previewTab:'posts',
      bookmarksVisible:false,previousOrder:[],dragId:'',horizontalCrop:false,albumPath:'',albumTile:'',savedVersion:null,picking:false});
    const current=()=>generation===this._load && revision===sessionRevision();
    try{
      if(sessionState()!=='active')throw new Error('请先登录羽迹。');
      const account=await api(community+'/account');
      if(!current())return;
      if(!account.profile)throw new Error('请先完善社区资料。');
      const result=await api(community+'/members/'+encodeURIComponent(account.id));
      if(!current())return;
      if(!result.showcase)throw new Error('主页布置服务尚未就绪。');
      const display=await loadPresentation(account.id,result.showcase);
      if(!current())return;
      this._savedCover=display.layout.coverPhoto?display.coverImage:'';
      const catalogue=new Map<string,Work>();
      for(const post of [...display.items,...result.posts.map((item:Work)=>({...item,image:imageUrl(item.image)}))])catalogue.set(post.id,post);
      if(display.layout.cover && !catalogue.has(display.layout.cover))catalogue.set(display.layout.cover,{id:display.layout.cover,title:'当前封面',image:display.coverImage});
      const remotePresets=(result.coverPresets || []).map((preset:CoverPreset)=>({
        ...preset,image:profileImageUrl(preset.image),thumb:profileImageUrl(preset.thumb)
      }));
      const presets=[...localPresets,...remotePresets];
      this._owner=account.id;this.setData({profile:account.profile,albumTile:this._savedCover,savedVersion:display.layout.coverPhoto,catalogue:Array.from(catalogue.values()),presets,
        publicPosts:result.posts,publicBookmarks:result.bookmarks,bookmarksVisible:account.profile.bookmarks==='public'});
      this.update(display.layout,false);
      if(display.coverNotice)this.coverHint(display.coverNotice+(display.coverImage?'，请稍后检查同步情况。':'，可以重新选择照片。'));
    }catch(error){if(current())this.setData({error:error instanceof Error?error.message:'主页读取失败'});}
    finally{if(current())this.setData({loading:false});}
  },
  update(layout:Layout,dirty=true){
    const albumImage=this.data.albumPath || (layout.coverPhoto?this._savedCover:'');
    this.setData({layout,dirty,frameSample:layout.frame??(dirty?this.data.frameSample:''),framesEnabled:typeof layout.frame==='string',display:previewLayout(layout,this.data.catalogue,albumImage,this.data.presets),
      tags:profileTags.map(name=>({name,selected:layout.tags.includes(name)})),
      choices:this.data.catalogue.map(item=>({...item,rank:layout.works.indexOf(item.id)+1})),error:''});
  },
  choose(event:Tap){
    if(this.data.saving)return;
    const {field,value}=event.currentTarget.dataset;
    if(field==='landscape' || field==='cover'){
      this.setData({albumPath:'',horizontalCrop:false});
      this.update({...this.data.layout,coverPhoto:null,...(field==='cover'?{cover:value}:{landscape:value,cover:null})});
    }
    if(field==='frame' && (value==='' || profileFrames.some(b=>b.id===value))){
      // A legacy service has no frame field. A fitting must never dirty or change the PUT payload.
      if(!this.data.framesEnabled){this.setData({frameSample:value});return;}
      this.update({...this.data.layout,frame:value});
    }
    if(field==='theme'||field==='status')this.update({...this.data.layout,[field]:value});
    if(field==='tags'||field==='works'){
      const selected=this.data.layout[field as 'tags'|'works'];
      if(!selected.includes(value)&&selected.length>=3){wx.showToast({title:'最多可选三项',icon:'none'});return;}
      if(field==='works')this.setData({previousOrder:[]});
      this.update({...this.data.layout,[field]:selected.includes(value)?selected.filter(item=>item!==value):[...selected,value]});
    }
  },
  restoreAlbum(){
    const d=this.data;
    if(!d.albumTile||d.saving||d.picking||d.albumPath||d.layout.coverPhoto)return;
    this.setData({albumPath:d.savedVersion?'':d.albumTile,horizontalCrop:false});
    this.update({...d.layout,cover:null,coverPhoto:d.savedVersion||null,focus:50});
  },
  async chooseAlbum(){
    if(this.data.saving || this.data.picking)return;
    const generation=this._load;
    const current=()=>generation===this._load && this._revision===sessionRevision();
    this.setData({picking:true});
    try{
      const path=await choosePhoto(['album']);
      if(!path || !current())return;
      this.setData({albumPath:path,albumTile:path,savedVersion:null,horizontalCrop:false});
      this.update({...this.data.layout,coverPhoto:null,cover:null,focus:50});
    }catch(error){if(current())this.setData({error:error instanceof Error?error.message:'无法选择照片，请重试。'});}
    finally{if(current())this.setData({picking:false});}
  },
  promote(event:Tap){
    if(this.data.saving)return;
    const id=String(event.currentTarget.dataset.id),works=[...this.data.layout.works],index=works.indexOf(id);
    if(index<=0)return;
    this.setData({previousOrder:this.data.layout.works});works.splice(index,1);works.splice(index-1,0,id);this.update({...this.data.layout,works});
  },
  dragStart(event:Tap){
    if(this.data.saving)return;
    this._rows=[];this.setData({dragId:String(event.currentTarget.dataset.id)});
    wx.createSelectorQuery().in(this).selectAll('.selected-work').boundingClientRect(rows=>{
      if(Array.isArray(rows))this._rows=rows.map(row=>row.top+row.height/2);
    }).exec();
  },
  dragEnd(event:Tap){
    const id=this.data.dragId,touch=event.changedTouches[0];this.setData({dragId:''});
    if(!id || !touch || !this._rows.length)return;
    const works=[...this.data.layout.works],source=works.indexOf(id);
    const closest=this._rows.reduce((best,center,index)=>Math.abs(center-touch.clientY)<Math.abs(this._rows[best]-touch.clientY)?index:best,0);
    if(source<0 || source===closest)return;
    this.setData({previousOrder:this.data.layout.works});works.splice(source,1);works.splice(closest,0,id);this.update({...this.data.layout,works});
  },
  dragCancel(){this.setData({dragId:''});},
  undoOrder(){if(!this.data.saving && this.data.previousOrder.length){this.update({...this.data.layout,works:this.data.previousOrder});this.setData({previousOrder:[]});}},
  previewSection(event:Tap){this.setData({previewTab:event.currentTarget.dataset.tab==='bookmarks' && this.data.bookmarksVisible?'bookmarks':'posts'});},
  coverAxis(event:WechatMiniprogram.CustomEvent<{horizontal:boolean}>){
    this.setData({horizontalCrop:event.detail.horizontal});
  },
  focus(event:WechatMiniprogram.CustomEvent<{value:number}>){
    const focus=Math.round(event.detail.value);
    if(this.data.saving||!Number.isFinite(focus)||focus<0||focus>100||focus===this.data.layout.focus)return;
    // Keep the live slider update small and leave the catalogue and frame fitting intact.
    const layout={...this.data.layout,focus};
    this.setData({layout,dirty:true});
  },
  togglePreview(){this.setData({preview:!this.data.preview,studioAnchor:''},()=>this.setData({studioAnchor:'studio-start'}));},
  back(){if(this.data.saving)return;if(this.data.preview){this.togglePreview();return;}wx.navigateBack();},
  async save(){
    if(this.data.saving || this.data.picking || !this._owner || this._revision!==sessionRevision())return;
    const generation=this._load;this.setData({saving:true,error:''});
    try{
      let unreadable=false;
      if(this.data.albumPath){
        const version=await saveAlbumCover(this.data.albumPath,this.data.layout,this._owner);
        if(generation!==this._load || this._revision!==sessionRevision())return;
        try{await downloadMemberCover(this._owner,version);}
        catch{unreadable=true;}
      }
      else await api(community+'/account/showcase','PUT',this.data.layout);
      if(generation!==this._load || this._revision!==sessionRevision())return;
      this.setData({dirty:false});wx.showToast({title:unreadable?'已保存，封面暂未加载':!this.data.framesEnabled&&this.data.frameSample?'已保存，头像框仅供试戴':'主页已保存',icon:unreadable?'none':'success'});wx.navigateBack();
    }catch(error){if(generation===this._load)this.setData({error:error instanceof Error?error.message:'保存失败，请重试'});}
    finally{if(generation===this._load)this.setData({saving:false});}
  },
  editIdentity(){this._syncIdentity=true;navigate({url:'/field/social/index?screen=account&edit=1'});}
});
