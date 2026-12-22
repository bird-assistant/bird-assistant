import {themeData,bindTheme,unbindTheme} from '../../services/theme';
Component({
  lifetimes:{detached(){unbindTheme(this);},attached(){bindTheme(this);}},
  data:themeData(),
  properties: {
    cover: {type: String, value: 'woodland'},
    frame: String,
    avatar: {type: String, value: 'owl'},
    name: String,
    level: Number,
    badges: {type:Array,value:[]},
    subtitle: String,
    bio: String,
    customImage: String,
    manualFraming: Boolean,
    focus: {type:Number,value:25},
    theme: {type:String,value:'forest'},
    tags: {type:Array,value:[]},
    status: String,
    action: {type:String,value:'编辑资料'},
    showCoverButton: {type:Boolean,value:true},
    editable: Boolean
  },
  methods: {
    changeCover() { this.triggerEvent('coverchange'); },
    editProfile() { this.triggerEvent('profileedit'); }
  }
});
