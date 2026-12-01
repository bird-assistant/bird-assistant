import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {profileInitials} from '../../services/profile-initials';
Component({
  lifetimes:{detached(){unbindTheme(this);},attached(){bindTheme(this);}},
  properties:{avatar:{type:String,value:'owl'},name:{type:String,value:''},size:{type:Number,value:64}},
  data:{...themeData(),initials:'鸟',letters:false,path:'/assets/avatars/owl.png'},
  observers:{'avatar,name'(avatar:string,name:string){const next={initials:profileInitials(name),letters:avatar==='letter'||avatar==='/assets/avatars/letter.png',path:avatar.includes('/')?avatar:'/assets/avatars/'+avatar+'.png'};if(next.initials!==this.data.initials||next.letters!==this.data.letters||next.path!==this.data.path)this.setData(next);}}
});
