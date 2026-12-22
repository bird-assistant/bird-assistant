import {themeData,bindTheme,unbindTheme} from '../../services/theme';
Component({
  lifetimes:{
    detached(){this.data._ready=false;this.data._measure++;unbindTheme(this);},
    attached(){bindTheme(this);},
    ready(){this.data._ready=true;this.measureCover();}
  },
  pageLifetimes:{resize(){this.measureCover();}},
  observers:{
    customImage(src:string){
      if(src===this.data._measuredSource)return;
      this.data._measuredSource=src;
      this.data._measure++;
      this.data._ratio=0;
      this.setData({extraX:0,extraY:0});
    },
    manualFraming(){if(this.data._ready)this.measureCover();}
  },
  data:{...themeData(),_ready:false,_measuredSource:'',_ratio:0,_box:0,_measure:0,extraX:0,extraY:0},
  properties: {
    cover: {type: String, value: 'woodland'},
    frame: String,
    avatar: {type: String, value: 'owl'},
    name: String,
    level: Number,
    badges: {type:Array,value:[]},
    subtitle: String,
    bio: String,
    customImage: String,
    manualFraming: Boolean,
    landscapeOnly: Boolean,
    focus: {type:Number,value:25},
    theme: {type:String,value:'forest'},
    tags: {type:Array,value:[]},
    status: String,
    action: {type:String,value:'编辑资料'},
    showCoverButton: {type:Boolean,value:true},
    editable: Boolean
  },
  methods: {
    measureCover(){
      if(!this.data.manualFraming||!this.data.customImage||!this.data._ratio||typeof wx.createSelectorQuery!=='function')return;
      const token=++this.data._measure;
      wx.createSelectorQuery().in(this).select('.landscape').boundingClientRect(rect=>{
        const box=rect as WechatMiniprogram.BoundingClientRectCallbackResult;
        if(!this.data._ready||token!==this.data._measure||!box?.width||!box.height)return;
        this.data._box=box.width/box.height;
        this.framePhoto();
      }).exec();
    },
    photoLoaded(event:WechatMiniprogram.CustomEvent<{width:number;height:number}>){
      const {width,height}=event.detail;
      if(event.currentTarget.dataset.source!==this.data.customImage||!this.data.manualFraming||!(width>0&&height>0))return;
      this.data._ratio=width/height;
      if(this.data._ready)this.measureCover();
    },
    framePhoto(){
      const {_ratio:photo,_box:box,manualFraming,landscapeOnly}=this.data;
      if(!manualFraming||!photo||!box)return;
      // Scale to cover. The existing 0–100 focus can pan only the overflowing axis.
      const extraX=Math.max(0,photo/box-1),extraY=Math.max(0,box/photo-1);
      this.setData({extraX,extraY});
      if(landscapeOnly)this.triggerEvent('cropaxis',{horizontal:extraX>0});
    },
    changeCover() { this.triggerEvent('coverchange'); },
    editProfile() { this.triggerEvent('profileedit'); }
  }
});
