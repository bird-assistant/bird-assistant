import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {api,community,sessionRevision,sessionState,hub} from '../../services/community';

type DailyQuestion={day:string;question:string;options:string[];choice:number|null;answer?:number;explanation?:string};
const path=community+'/me/quiz';
Page({
  onLoad(){bindTheme(this,true);},
  data:{...themeData(),quiz:null as DailyQuestion|null,selected:-1, busy:false, error:'', active:false},
  _generation:0,
  onShow(){bindTheme(this,true);void this.load();},
  onHide(){this._generation++;},onUnload(){unbindTheme(this);this._generation++;},
  login(){hub('account');},
  back(){wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/profile/index'})});},
  async load(){
    const generation=++this._generation,revision=sessionRevision(),active=sessionState()==='active';
    this.setData({quiz:null,selected:-1,error:'',busy:active,active});
    if(!active)return;
    try{
      const quiz:DailyQuestion=await api(path);
      if(generation===this._generation && revision===sessionRevision())this.setData({quiz,selected:quiz.choice??-1,busy:false});
    }catch{if(generation===this._generation)this.setData({busy:false,error:'题目未能加载，请重试。'});}
  },
  choose(event:WechatMiniprogram.TouchEvent){
    const index=Number(event.currentTarget.dataset.index),quiz=this.data.quiz;if(quiz?.choice===null&&!this.data.busy&&Number.isInteger(index)&&index>=0&&index<quiz.options.length)this.setData({selected:index});
  },
  async submit(){
    const quiz=this.data.quiz,generation=this._generation,revision=sessionRevision();
    if(!quiz || quiz.choice!==null || !Number.isInteger(this.data.selected) || this.data.selected<0 || this.data.selected>=quiz.options.length || this.data.busy)return;
    this.setData({busy:true,error:''});
    try{
      const result:DailyQuestion=await api(path,'PUT',{day:quiz.day,choice:this.data.selected});
      if(generation===this._generation && revision===sessionRevision())this.setData({quiz:result,selected:result.choice??-1,busy:false});
    }catch(error){if(generation===this._generation)this.setData({busy:false,error:(error as {statusCode?:number}).statusCode===409?'新的一天开始了，重新加载今日题目。':'提交未确认，请重试。'});}
  }
});
