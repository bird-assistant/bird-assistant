import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {mapStyle,resolveMapStyle} from '../../services/map-style';
import {readMapView} from '../../services/map-view';
import {layout} from '../../services/layout';
import {Point} from '../../services/community';

Page({
  data:{...themeData(),mapStyle,mapStyleEnabled:resolveMapStyle('light').configured||resolveMapStyle('dark').configured,mapLayerStyle:1,mapStyleRejected:false,headerHeight:68,availableHeight:600,safeBottom:0,scale:12,latitude:39.92,longitude:116.4,point:null as Point|null,pointLabel:'',placeName:'',allowName:false,markers:[] as Array<{id:number;latitude:number;longitude:number;iconPath:string;width:number;height:number}>,error:''},
  _visible:false,_sent:false,
  onAppThemeChange(){this.setData({mapLayerStyle:resolveMapStyle(this.data.uiTheme,this.data.mapStyleRejected,this.data.mapStyle).layerStyle});},
  mapStyleFailed(event:WechatMiniprogram.CustomEvent){if(event.detail?.ability==='layer-style')this.setData({mapStyleRejected:true,mapLayerStyle:1});},
  onLoad(){bindTheme(this,true);const view=readMapView();if(view)this.setData(view);
    this.getOpenerEventChannel?.()?.on?.('origin',(value:{latitude?:number;longitude?:number;allowName?:boolean})=>{
      if(this._sent||this.data.point||!value)return;
      const {latitude,longitude}=value;
      this.setData({allowName:!!value.allowName});
      if(typeof latitude==='number'&&typeof longitude==='number'&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180)
        this.setData({latitude,longitude});
    });
    this.resizePicker();},
  onShow(){bindTheme(this,true);this._visible=true;this.resizePicker();},
  onHide(){this._visible=false;},onUnload(){unbindTheme(this);this._visible=false;this.cancelSelection();},
  onResize(){this.resizePicker();},
  resizePicker(){const box=layout(true);this.setData({headerHeight:box.headerHeight,availableHeight:Math.max(0,box.height),safeBottom:Math.max(0,box.tabHeight-66)});},
  moved(event:WechatMiniprogram.CustomEvent){const scale=Number(event.detail?.scale);if(scale>=3&&scale<=20)this.data.scale=scale;},
  select(latitude:number,longitude:number){
    if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return;
    this.setData({latitude,longitude,point:{latitude,longitude,system:'GCJ-02'},pointLabel:Math.abs(latitude).toFixed(5)+(latitude>=0?'° N · ':'° S · ')+Math.abs(longitude).toFixed(5)+(longitude>=0?'° E':'° W'),error:'',
      markers:[{id:1,latitude,longitude,iconPath:'/assets/icons/pin.png',width:26,height:30}]});
  },
  pick(event:WechatMiniprogram.CustomEvent<{latitude:number;longitude:number}>){this.select(event.detail.latitude,event.detail.longitude);},
  namePoint(event:WechatMiniprogram.CustomEvent<{value:string}>){this.setData({placeName:event.detail.value.slice(0,40)});},
  cancelSelection(){
    if(this._sent)return;
    this._sent=true;this.getOpenerEventChannel?.()?.emit?.('cancel');
  },
  back(){this.cancelSelection();wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/home/index'})});},
  done(){
    if(!this._visible||this._sent||!this.data.point)return;
    const name=this.data.allowName?this.data.placeName.trim():'';
    this._sent=true;
    this.getOpenerEventChannel?.()?.emit?.('point',{...this.data.point,...(name?{name}:{})});
    this.back();
  }
});
