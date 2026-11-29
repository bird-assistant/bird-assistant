import {readMapView} from '../../services/map-view';
import {Point} from '../../services/community';

Page({
  data:{scale:12,latitude:39.92,longitude:116.4,point:null as Point|null,markers:[] as Array<{id:number;latitude:number;longitude:number;iconPath:string;width:number;height:number}>,error:''},
  onLoad(){const view=readMapView();if(view)this.setData(view);},
  moved(event:WechatMiniprogram.CustomEvent){const scale=Number(event.detail?.scale);if(scale>=3&&scale<=20)this.data.scale=scale;},
  select(latitude:number,longitude:number){
    this.setData({latitude,longitude,point:{latitude,longitude,system:'GCJ-02'},
      markers:[{id:1,latitude,longitude,iconPath:'/assets/icons/pin.png',width:26,height:30}]});
  },
  pick(event:WechatMiniprogram.CustomEvent<{latitude:number;longitude:number}>){this.select(event.detail.latitude,event.detail.longitude);},
  async locate(){try{const pos=await wx.getLocation({type:'gcj02'});this.select(pos.latitude,pos.longitude);}catch{this.setData({error:'未取得定位，可在地图上点选。'});}},
  done(){if(this.data.point){this.getOpenerEventChannel?.().emit?.('point',this.data.point);wx.navigateBack();}}
});
