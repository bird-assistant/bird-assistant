import {themeData,bindTheme,unbindTheme} from '../../../services/theme';
import {api,community,imageUrl,privatePhoto,hub,sessionRevision} from '../../../services/community';
import {previewMedia} from '../../../services/native-ui';
import {photoInfo} from '../../../services/photo-info';
import type {ObservationPhoto} from '../../../services/observation-photo';
import {readPublishedPhoto,savePublishedPhoto} from '../../../services/publication-photo';
type Tap=WechatMiniprogram.TouchEvent;
const previews=new WeakMap<object,ObservationPhoto>();
function releasePreview(owner:object){
  previews.get(owner)?.release?.();
  previews.delete(owner);
}
/** One replaceable detail surface. The parent owns its back stack and the map camera. */
Component({
  properties:{screen:String,recordId:String,paneWidth:{type:Number,value:360},paneHeight:{type:Number,value:600}},
  data:{...themeData(),savingPhoto:false,busy:false,error:'',record:null as any,photo:'',photoLoading:false,photoError:'',photoWidth:280,photoHeight:200,tab:'identity',places:[] as any[],photoInfo:null as ReturnType<typeof photoInfo>,_seq:0,_alive:true,_iw:0,_ih:0},
  observers:{'screen,recordId':function(){void this.load();},'paneWidth,paneHeight':function(){this.fit();}},
  lifetimes:{attached(){bindTheme(this);this.data._alive=true;},detached(){unbindTheme(this);this.data._alive=false;this.data._seq++;releasePreview(this);}},
  methods:{
    hold(){},
    fit(){const w=this.data._iw,h=this.data._ih;if(!w||!h)return;const height=Math.min(420,Math.max(80,this.data.paneHeight*.56),Math.max(0,this.data.paneWidth-40)*h/w);this.setData({photoHeight:height,photoWidth:height*w/h});},
    photoLoaded(event:WechatMiniprogram.CustomEvent<{width:number;height:number}>){this.data._iw=event.detail.width;this.data._ih=event.detail.height;this.fit();},
    photoFailed(event:WechatMiniprogram.CustomEvent<{src:string}>){
      if(!this.data.photo||this.data.photo!==event.detail.src)return;
      const preview=previews.get(this);
      if(!preview)return this.readPhoto();
      if(this.data.photo===preview.path){
        try{const inline=preview.inlinePreview?.();if(inline){this.setData({photo:inline});return;}}catch{}
      }
      this.setData({photo:'',photoError:'微信未能显示这张照片。'});
    },
    async readPhoto(){
      const {record,recordId,_seq:sequence}=this.data;
      if(!record||this.data.photoLoading)return;
      const revision=sessionRevision();
      const current=()=>this.data._alive&&sequence===this.data._seq&&revision===sessionRevision();
      this.setData({photo:'',photoLoading:true,photoError:''});
      try{
        const preview=record.visibility==='private'?await privatePhoto(recordId):await readPublishedPhoto(record.image);
        if(!current()){preview.release?.();return;}
        releasePreview(this);
        previews.set(this,preview);
        this.setData({photo:preview.path});
      }catch(error){if(current())this.setData({photoError:error instanceof Error?error.message:'照片加载失败。'});}
      finally{if(current())this.setData({photoLoading:false});}
    },
    async load(){
      const seq=++this.data._seq,id=this.data.recordId,screen=this.data.screen,revision=sessionRevision();
      releasePreview(this);
      this.setData({busy:!!id,error:'',record:null,photo:'',photoLoading:false,photoError:'',places:[],tab:'identity'});
      if(!id)return;
      try{
        const record=await api(screen==='species'?'/api/v1/species/'+encodeURIComponent(id):id.startsWith('obs_')?'/api/v1/map/observations/'+encodeURIComponent(id):community+'/publications/'+encodeURIComponent(id));
        if(!this.data._alive||seq!==this.data._seq||revision!==sessionRevision())return;
        this.setData({record,photo:imageUrl(record.image),photoInfo:photoInfo(record.camera),busy:false});
        if(screen!=='species'&&record.visibility==='private'&&record.media)await this.readPhoto();
      }catch(error){if(this.data._alive&&seq===this.data._seq)this.setData({error:error instanceof Error?error.message:'资料暂未加载，请重试。'});}
      finally{if(this.data._alive&&seq===this.data._seq)this.setData({busy:false});}
    },
    openSpecies(){const id=this.data.record?.speciesId||this.data.record?.species;if(id)this.triggerEvent('open',{screen:'species',id});},
    async locate(){
      const record=this.data.record;if(!record)return;let point=record.displayLocation;
      if(!point&&record.ownedSighting){try{const original=await api('/api/v1/map/observations/'+record.ownedSighting);if(original.visibility==='private')point=original.displayLocation;}catch{}}
      if(point)this.triggerEvent('locate',{point,label:record.placeName||record.precisionLabel||record.speciesName||'所选位置',scope:record.visibility==='private'?2:1});
    },
    changeTab(event:Tap){const tab=String(event.currentTarget.dataset.tab);this.setData({tab});if(tab==='places')void this.loadPlaces();},
    async loadPlaces(){const seq=this.data._seq;try{const result=await api('/api/v1/species/'+this.data.recordId+'/places','GET',{limit:50,sort:'recent'});if(this.data._alive&&seq===this.data._seq)this.setData({places:result.items});}catch(error){if(this.data._alive&&seq===this.data._seq)this.setData({error:error instanceof Error?error.message:'出现地点未加载。'});}},
    locatePlace(event:Tap){const place=this.data.places[Number(event.currentTarget.dataset.index)];if(place?.displayLocation)this.triggerEvent('locate',{point:place.displayLocation,label:place.placeName||'公开位置',scope:1});},
    fullPage(){hub(this.data.screen,this.data.recordId);},
    preview(){if(this.data.photo)previewMedia([this.data.photo]);},
    copySource(){const url=this.data.record?.sourceUrl||this.data.record?.guide?.photo?.sourceUrl;if(url)void wx.setClipboardData({data:url});},
    async savePhoto(){
      const record=this.data.record;
      if(this.data.savingPhoto||!this.data.photo||record?.visibility!=='public')return;
      const seq=this.data._seq,revision=sessionRevision();
      const current=()=>this.data._alive&&this.data._seq===seq&&sessionRevision()===revision;
      this.setData({savingPhoto:true});
      try{
        await savePublishedPhoto(record.image,current);
        if(current())wx.showToast({title:'已保存公开图片',icon:'success'});
      }catch(error){
        if(current())wx.showToast({title:error instanceof Error?error.message:'未能保存，请稍后重试。',icon:'none'});
      }finally{if(this.data._alive)this.setData({savingPhoto:false});}
    }
  }
});
