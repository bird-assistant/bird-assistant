import {openFindBirds} from '../../services/find-birds-navigation';
Page({onLoad(options:Record<string,string|undefined>){const latitude=Number(options.lat),longitude=Number(options.lon);openFindBirds({...(Number.isFinite(latitude)&&Number.isFinite(longitude)?{point:{latitude,longitude}}:{})});},back(){wx.switchTab({url:'/pages/home/index'});}});
