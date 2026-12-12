import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {cachedDisplayMedia} from '../../services/display-media-cache';
import {community,sessionRevision,sessionState} from '../../services/community';
import {connectBusiness} from '../../services/vision-network';
import {ObservationPhoto,requestPhotoBytes} from '../../services/observation-photo';
type Runtime={visible:boolean;identity:string;intersecting:boolean;generation:number;revision:number;inflight:number|null;photo:ObservationPhoto|null;observer:WechatMiniprogram.IntersectionObserver|null};
const states=new WeakMap<object,Runtime>();
function runtime(host:object){let s=states.get(host);if(!s){s={visible:false,identity:'',intersecting:false,generation:0,revision:-1,inflight:null,photo:null,observer:null};states.set(host,s);}return s;}
Component({
  properties:{room:{type:String,value:''},version:{type:String,value:''},name:{type:String,value:''},size:{type:Number,value:42}},
  data:{...themeData(),path:''},
  observers:{'room,version'(){const s=runtime(this),identity=this.data.room+'|'+this.data.version;if(s.identity===identity)return;s.identity=identity;this.releasePhoto();this.setData({path:''});void this.loadPhoto();}},
  lifetimes:{created(){runtime(this);},attached(){bindTheme(this);const s=runtime(this);s.visible=true;if(typeof wx.createIntersectionObserver==='function'){s.observer=wx.createIntersectionObserver(this,{thresholds:[0,.01],nativeMode:true});s.observer.relativeToViewport().observe('.avatar-observe',entry=>{s.intersecting=entry.intersectionRatio>0;if(s.intersecting)void this.loadPhoto();else this.releasePhoto();});}else{s.intersecting=true;void this.loadPhoto();}},detached(){unbindTheme(this);const s=runtime(this);s.visible=false;s.observer?.disconnect();this.releasePhoto();}},
  pageLifetimes:{hide(){runtime(this).visible=false;this.releasePhoto();},show(){runtime(this).visible=true;void this.loadPhoto();}},
  methods:{
    releasePhoto(){const s=runtime(this);s.generation++;s.photo?.release?.();s.photo=null;/* Keep a decoded versioned path while offscreen; a changed identity clears it in the observer. */},
    async loadPhoto(){const s=runtime(this);if(s.revision!==sessionRevision()&&this.data.path){this.setData({path:''});s.photo=null;}if(this.data.path&&s.revision===sessionRevision())return;const room=this.data.room,version=this.data.version;if(!s.visible||!s.intersecting||s.photo||s.inflight===s.generation||!room||!/^([a-f0-9]{64})$/.test(version)||sessionState()!=='active')return;const token=++s.generation,revision=sessionRevision();s.inflight=token;const current=()=>s.visible&&s.intersecting&&token===s.generation&&revision===sessionRevision()&&room===this.data.room&&version===this.data.version;
      try{const path=await cachedDisplayMedia('group-avatar:'+room+':'+version,async()=>{for(const refresh of [false,true]){const connection=await connectBusiness(refresh);if(!current())throw new Error('头像读取已取消');const reply=await requestPhotoBytes(connection.origin+community+'/groups/'+encodeURIComponent(room)+'/avatar/'+encodeURIComponent(version),connection.header);if(!current())throw new Error('头像读取已取消');if(reply.statusCode===401&&!refresh)continue;if(reply.statusCode!==200)throw new Error('群头像读取失败');return reply.data;}throw new Error('群头像读取未完成');});if(current()){s.revision=revision;s.photo={path,release:()=>{}};if(this.data.path!==path)this.setData({path});}}catch{/* A missing private preview falls back to the group initials. */}finally{if(s.inflight===token)s.inflight=null;}
    }
  }
});
