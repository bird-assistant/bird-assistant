import {bindTheme,unbindTheme,themeData} from '../../services/theme';
Page({data:{...themeData(),error:''},_url:'/travel/trip/index',
 onLoad(options:Record<string,string>){const query=Object.entries(options).slice(0,24).filter(e=>e[0].length<=64&&typeof e[1]==='string'&&e[1].length<=1024).map(e=>encodeURIComponent(e[0])+'='+encodeURIComponent(e[1])).join('&');this._url='/travel/trip/index'+(query?'?'+query:'');this.open();},
 onShow(){bindTheme(this,true);},onUnload(){unbindTheme(this);},
 open(){wx.redirectTo({url:this._url,fail:()=>this.setData({error:'出行顾问暂未打开，请重试。原有咨询记录仍保留。'})});},
 back(){wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/home/index'})});}
});
