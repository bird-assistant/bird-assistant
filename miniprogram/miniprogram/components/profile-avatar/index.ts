import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {profileAvatar} from '../../services/profile-initials';

Component({
  lifetimes:{detached(){unbindTheme(this);},attached(){bindTheme(this);}},
  properties:{avatar:{type:String,value:'owl'},name:{type:String,value:''},size:{type:Number,value:64}},
  data:{...themeData(),...profileAvatar('owl','')},
  observers:{'avatar,name'(avatar:string,name:string){
    const next=profileAvatar(avatar,name);
    if(next.initials!==this.data.initials||next.letters!==this.data.letters||next.path!==this.data.path)this.setData(next);
  }},
  methods:{
    imageFailed(event:WechatMiniprogram.CustomEvent){
      if(event.currentTarget.dataset.path===this.data.path&&!this.data.letters)this.setData({letters:true});
    }
  }
});
