import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {profileFrames} from '../../services/profile-portraits';
import {profileAvatar} from '../../services/profile-initials';

Component({
  lifetimes:{detached(){unbindTheme(this);},attached(){bindTheme(this);}},
  properties:{frame:String,avatar:{type:String,value:'owl'},name:{type:String,value:''},size:{type:Number,value:64}},
  data:{ring:'',...themeData(),...profileAvatar('owl','')},
  observers:{
    frame(id:string){
      const ring=profileFrames.some(item=>item.id===id)?id:'';
      if(ring!==this.data.ring)this.setData({ring});
    },
    'avatar,name'(avatar:string,name:string){
    const next=profileAvatar(avatar,name);
    if(next.initials!==this.data.initials||next.letters!==this.data.letters||next.path!==this.data.path)this.setData(next);
  }},
  methods:{
    imageFailed(event:WechatMiniprogram.CustomEvent){
      if(event.currentTarget.dataset.path===this.data.path&&!this.data.letters)this.setData({letters:true});
    }
  }
});
