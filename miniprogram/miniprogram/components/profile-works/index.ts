import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {hub} from '../../services/community';
Component({
  lifetimes:{detached(){unbindTheme(this);},attached(){bindTheme(this);}},
  data:themeData(),
  properties:{items:{type:Array,value:[]},theme:{type:String,value:'forest'},preview:Boolean},
  methods:{open(event:WechatMiniprogram.TouchEvent){
    if (!this.data.preview) hub('record',String(event.currentTarget.dataset.id));
  }}
});
