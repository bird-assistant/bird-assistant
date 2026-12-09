import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {layout,windowSafeInsets} from '../../services/layout';
import {openFindBirdsChecked,FindBirdIntent} from '../../services/find-birds-navigation';
import {nativeEffect} from '../../services/native-deadline';
Page({
 data:{...themeData(),height:600,busy:false,error:''},_active:false,_run:0,_intent:{} as FindBirdIntent,
 onLoad(options:Record<string,string|undefined>={}){const latitude=Number(options.lat),longitude=Number(options.lon);this._intent=options.lat?.trim()&&options.lon?.trim()&&Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180?{point:{latitude,longitude}}:{};this._active=true;this.resize();void this.open();},
 onShow(){this._active=true;bindTheme(this,true);this.resize();},onHide(){this._active=false;this._run++;this.setData({busy:false});},onUnload(){this._active=false;this._run++;this._intent={};unbindTheme(this);},onResize(){this.resize();},
 resize(){this.setData({height:Math.max(0,layout(true).height-windowSafeInsets(wx.getWindowInfo()).bottom)});},
 async open(){if(!this._active||this.data.busy)return;const run=++this._run;this.setData({busy:true,error:''});try{await openFindBirdsChecked(this._intent);}catch{if(this._active&&run===this._run)this.setData({error:'地图暂时没打开。可以重试，也可以先返回上一页。'});}finally{if(this._active&&run===this._run)this.setData({busy:false});}},
 back(){nativeEffect(fail=>wx.navigateBack({fail}),'nearby-back',()=>nativeEffect(fail=>wx.switchTab({url:'/pages/home/index',fail}),'nearby-home',()=>{if(this._active)this.setData({error:'暂时没能返回，请稍后重试。'});}));}
});
