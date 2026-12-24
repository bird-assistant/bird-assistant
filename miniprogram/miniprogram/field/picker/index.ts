import {fuzzyLocation} from '../../services/native-deadline';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {mapStyle,resolveMapStyle} from '../../services/map-style';
import {readMapView} from '../../services/map-view';
import {layout} from '../../services/layout';
import {Point} from '../../services/community';

Page({
  data:{...themeData(),mapStyle,mapStyleEnabled:resolveMapStyle('light').configured||resolveMapStyle('dark').configured,mapLayerStyle:1,mapStyleRejected:false,headerHeight:68,availableHeight:600,safeBottom:0,scale:12,latitude:39.92,longitude:116.4,point:null as Point|null,pointLabel:'',markers:[] as Array<{id:number;latitude:number;longitude:number;iconPath:string;width:number;height:number}>,error:''},
  _visible:false,_locate:0,
  onAppThemeChange(){this.setData({mapLayerStyle:resolveMapStyle(this.data.uiTheme,this.data.mapStyleRejected,this.data.mapStyle).layerStyle});},
  mapStyleFailed(event:WechatMiniprogram.CustomEvent){if(event.detail?.ability==='layer-style')this.setData({mapStyleRejected:true,mapLayerStyle:1});},
  onLoad(){bindTheme(this,true);const view=readMapView();if(view)this.setData(view);this.resizePicker();},
  onShow(){bindTheme(this,true);this._visible=true;this.resizePicker();},
  onHide(){this._visible=false;this._locate++;},onUnload(){unbindTheme(this);this._visible=false;this._locate++;},
  onResize(){this.resizePicker();},
  resizePicker(){const box=layout(true);this.setData({headerHeight:box.headerHeight,availableHeight:Math.max(0,box.height),safeBottom:Math.max(0,box.tabHeight-66)});},
  moved(event:WechatMiniprogram.CustomEvent){const scale=Number(event.detail?.scale);if(scale>=3&&scale<=20)this.data.scale=scale;},
  select(latitude:number,longitude:number){
    if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return;
    this.setData({latitude,longitude,point:{latitude,longitude,system:'GCJ-02'},pointLabel:Math.abs(latitude).toFixed(5)+(latitude>=0?'° N · ':'° S · ')+Math.abs(longitude).toFixed(5)+(longitude>=0?'° E':'° W'),error:'',
      markers:[{id:1,latitude,longitude,iconPath:'/assets/icons/pin.png',width:26,height:30}]});
  },
  pick(event:WechatMiniprogram.CustomEvent<{latitude:number;longitude:number}>){this._locate++;this.select(event.detail.latitude,event.detail.longitude);},
  async locate(){const token=++this._locate;try{const pos=await fuzzyLocation('gcj02');if(this._visible&&token===this._locate)this.select(pos.latitude,pos.longitude);}catch{if(this._visible&&token===this._locate)this.setData({error:'未取得定位，可直接在地图上点选。'});}},
  back(){this._locate++;wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/home/index'})});},
  done(){if(this.data.point){this.getOpenerEventChannel?.().emit?.('point',this.data.point);this.back();}}
});
