import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {previewMedia} from '../../services/native-ui';
const gestures=new WeakMap<object,{x:number;y:number;moved:boolean;until:number}>();
Component({
  lifetimes:{detached(){unbindTheme(this);},attached(){bindTheme(this);}},
  properties:{variant:String,canSave:{type:Boolean,value:false},saving:{type:Boolean,value:false},src:{type:String,value:''},width:{type:Number,value:300},height:{type:Number,value:300},fileInfo:{type:Object,value:null},manualInfo:{type:Object,value:null},resolution:{type:String,value:''}},
  data:{...themeData(),fittedSource:'',fitStyle:'',pixelRatio:0,rotation:0,flipped:false,canFlip:false},
  observers:{src(){if(this.data.src&&this.data.fittedSource===this.data.src)return;this.setData({fittedSource:this.data.src,rotation:0,flipped:false,pixelRatio:0,fitStyle:''});},
  'height,width,pixelRatio'(){
    const ratio=this.data.pixelRatio;
    if(!(ratio>0))return;
    const {src,width:stageWidth,height:stageHeight}=this.data;
    this.createSelectorQuery?.().select('.photo-stage').boundingClientRect(box=>{
      if(stageWidth!==this.data.width||stageHeight!==this.data.height||src!==this.data.src||ratio!==this.data.pixelRatio||!box||!box.width||!box.height)return;
      const width=Math.min(box.width,ratio*box.height),height=width/ratio;
      const fitStyle='width:'+width+'px;height:'+height+'px';
      if(this.data.fitStyle!==fitStyle)this.setData({fitStyle});
    }).exec();
  },'fileInfo,manualInfo'(fileInfo:unknown,manualInfo:unknown){const canFlip=!!(fileInfo||manualInfo);this.setData(canFlip?{canFlip}:{canFlip,rotation:0,flipped:false});}},
  methods:{
    touchStart(event:WechatMiniprogram.TouchEvent){const touch=event.touches[0];if(touch)gestures.set(this,{x:touch.clientX,y:touch.clientY,moved:false,until:gestures.get(this)?.until||0});},
    touchMove(event:WechatMiniprogram.TouchEvent){const state=gestures.get(this),touch=event.touches[0];if(state&&touch&&Math.hypot(touch.clientX-state.x,touch.clientY-state.y)>8)state.moved=true;},
    parametersScrolled(){const state=gestures.get(this)||{x:0,y:0,moved:false,until:0};state.until=Date.now()+180;gestures.set(this,state);},
    tapCard(){const state=gestures.get(this);if(state&&(state.moved||Date.now()<state.until)){state.moved=false;return;}this.flip();},
    save(){if(this.data.canSave&&!this.data.saving)this.triggerEvent('save');},
    flip(){if(!this.data.fileInfo&&!this.data.manualInfo){wx.showToast({title:'暂无可用拍摄参数',icon:'none'});return;}this.setData({flipped:!this.data.flipped,rotation:this.data.rotation+180});},
    loaded(event:WechatMiniprogram.CustomEvent<{width:number;height:number}>){const src=event.currentTarget.dataset.src;if(src!==this.data.src)return;const {width,height}=event.detail;
      if(width>0&&height>0)this.setData({pixelRatio:width/height});
      this.triggerEvent('loaded',{...event.detail,src});},
    failed(event:WechatMiniprogram.CustomEvent){this.triggerEvent('failed',{src:event.currentTarget.dataset.src});},
    preview(){if(this.data.src)previewMedia([this.data.src],this.data.src);}
  }
});
