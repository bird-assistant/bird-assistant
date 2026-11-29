import {api,community,imageUrl,privatePhoto,hub} from '../../services/community';
import {previewMedia} from '../../services/native-ui';
import {photoInfo} from '../../services/photo-info';
import {nativeDeadline} from '../../services/native-deadline';
type Tap=WechatMiniprogram.TouchEvent;
/** One replaceable detail surface. The parent owns its back stack and the map camera. */
Component({
  properties:{screen:String,recordId:String,paneWidth:{type:Number,value:360},paneHeight:{type:Number,value:600}},
  data:{busy:false,error:'',record:null as any,photo:'',photoWidth:280,photoHeight:200,tab:'identity',places:[] as any[],photoInfo:null as ReturnType<typeof photoInfo>,_seq:0,_alive:true,_iw:0,_ih:0},
  observers:{'screen,recordId':function(){void this.load();},'paneWidth,paneHeight':function(){this.fit();}},
  lifetimes:{attached(){this.data._alive=true;},detached(){this.data._alive=false;this.data._seq++;}},
  methods:{
    hold(){},
    fit(){const w=this.data._iw,h=this.data._ih;if(!w||!h)return;const height=Math.min(420,Math.max(80,this.data.paneHeight*.56),Math.max(0,this.data.paneWidth-40)*h/w);this.setData({photoHeight:height,photoWidth:height*w/h});},
    photoLoaded(event:WechatMiniprogram.CustomEvent<{width:number;height:number}>){this.data._iw=event.detail.width;this.data._ih=event.detail.height;this.fit();},
    photoFailed(){this.setData({photo:''});},
    async load(){
      const seq=++this.data._seq,id=this.data.recordId,screen=this.data.screen;if(!id)return;
      this.setData({busy:true,error:'',record:null,photo:'',places:[],tab:'identity'});
      try{
        const record=await api(screen==='species'?'/api/v1/species/'+encodeURIComponent(id):id.startsWith('obs_')?'/api/v1/map/observations/'+encodeURIComponent(id):community+'/publications/'+encodeURIComponent(id));
        if(!this.data._alive||seq!==this.data._seq)return;
        this.setData({record,photo:imageUrl(record.image),photoInfo:photoInfo(record.camera),busy:false});
        if(screen!=='species'&&record.visibility==='private'&&record.media){const photo=await privatePhoto(id);if(this.data._alive&&seq===this.data._seq)this.setData({photo});}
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
    async savePhoto(){const src=this.data.photo;if(!src||this.data.record?.visibility!=='public')return;try{const path=/^https?:/.test(src)?(await nativeDeadline<WechatMiniprogram.DownloadFileSuccessCallbackResult>((resolve,reject)=>wx.downloadFile({url:src,success:resolve,fail:reject}),15000,'照片下载超时。')).tempFilePath:src;await wx.saveImageToPhotosAlbum({filePath:path});}catch{wx.showToast({title:'未能保存，可放大后长按保存',icon:'none'});}}
  }
});
