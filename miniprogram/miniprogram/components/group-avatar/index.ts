import {community,sessionRevision,sessionState} from '../../services/community';
import {connectBusiness} from '../../services/vision-network';
import {ObservationPhoto,privateJpegFile,requestPhotoBytes} from '../../services/observation-photo';
type Runtime={visible:boolean;intersecting:boolean;generation:number;inflight:number|null;photo:ObservationPhoto|null;observer:WechatMiniprogram.IntersectionObserver|null};
const states=new WeakMap<object,Runtime>();
function runtime(host:object){let s=states.get(host);if(!s){s={visible:false,intersecting:false,generation:0,inflight:null,photo:null,observer:null};states.set(host,s);}return s;}
Component({
  properties:{room:{type:String,value:''},version:{type:String,value:''},name:{type:String,value:''},size:{type:Number,value:42}},
  data:{path:''},
  observers:{'room,version'(){this.releasePhoto();void this.loadPhoto();}},
  lifetimes:{created(){runtime(this);},attached(){const s=runtime(this);s.visible=true;if(typeof wx.createIntersectionObserver==='function'){s.observer=wx.createIntersectionObserver(this,{thresholds:[0,.01]});s.observer.relativeToViewport().observe('.avatar-observe',entry=>{s.intersecting=entry.intersectionRatio>0;if(s.intersecting)void this.loadPhoto();else this.releasePhoto();});}else{s.intersecting=true;void this.loadPhoto();}},detached(){const s=runtime(this);s.visible=false;s.observer?.disconnect();this.releasePhoto();}},
  pageLifetimes:{hide(){runtime(this).visible=false;this.releasePhoto();},show(){runtime(this).visible=true;this.setData({path:''});void this.loadPhoto();}},
  methods:{
    releasePhoto(){const s=runtime(this);s.generation++;s.photo?.release?.();s.photo=null;if(s.visible)this.setData({path:''});},
    async loadPhoto(){const s=runtime(this),room=this.data.room,version=this.data.version;if(!s.visible||!s.intersecting||s.photo||s.inflight===s.generation||!room||!/^([a-f0-9]{64})$/.test(version)||sessionState()!=='active')return;const token=++s.generation,revision=sessionRevision();s.inflight=token;const current=()=>s.visible&&s.intersecting&&token===s.generation&&revision===sessionRevision()&&room===this.data.room&&version===this.data.version;
      try{for(const refresh of [false,true]){const connection=await connectBusiness(refresh);if(!current())return;const reply=await requestPhotoBytes(connection.origin+community+'/groups/'+encodeURIComponent(room)+'/avatar/'+encodeURIComponent(version),connection.header);if(!current())return;if(reply.statusCode===401&&!refresh)continue;if(reply.statusCode!==200)return;s.photo=privateJpegFile(reply.data);this.setData({path:s.photo.path});return;}}catch{/* A missing private preview falls back to the group initials. */}finally{if(s.inflight===token)s.inflight=null;}
    }
  }
});
