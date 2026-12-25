import {bindTheme,unbindTheme,themeData} from '../../services/theme';
Page({data:{...themeData(),error:'',opening:false},_url:'/travel/trip/index',
 onLoad(options:Record<string,string>){const query=Object.entries(options).slice(0,24).filter(e=>e[0].length<=64&&typeof e[1]==='string'&&e[1].length<=1024).map(e=>encodeURIComponent(e[0])+'='+encodeURIComponent(e[1])).join('&');this._url='/travel/trip/index'+(query?'?'+query:'');this.open();},
 onShow(){bindTheme(this,true);},onUnload(){this._attempt++;unbindTheme(this);},
 open(){
   if(this.data.opening)return;
   const token=++this._attempt;
   this.setData({opening:true,error:''});
   const fail=()=>{if(token===this._attempt)this.setData({opening:false,error:'出行顾问打开失败，已有咨询记录仍保留。请重试或返回地图。'});};
   try{wx.redirectTo({url:this._url,fail});}catch{fail();}
 },
 _attempt:0,
 home(){this._attempt++;wx.switchTab({url:'/pages/home/index',fail:()=>this.setData({opening:false,error:'地图暂未打开，请返回上一页。'})});},
 back(){this._attempt++;wx.navigateBack({fail:()=>this.home()});}
});
