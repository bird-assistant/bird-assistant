import {showAppModal} from '../../services/app-dialogs';
import {themeData,bindTheme,unbindTheme,setThemeChoice} from '../../services/theme';
import { windowHeader } from '../../services/layout';
Component({
  properties: { title: { type: String, value: '羽迹' }, back: { type: Boolean, value: false }, portraitFrame:String,portrait:String,variant:String },
  data:{...themeData(), headerHeight: 88, status: 24, left:18, right: 100 },
  lifetimes:{detached(){unbindTheme(this);}, attached() {bindTheme(this); this.resizeHeader(); } },
  pageLifetimes:{resize(){this.resizeHeader();}},
  methods: {toggleTheme(){try{setThemeChoice(this.data.uiTheme==='dark'?'light':'dark');}catch{showAppModal({title:'外观暂未切换',content:'设置未能保存，请稍后重试。',showCancel:false});}}, resizeHeader(){const info=wx.getWindowInfo();let capsule=null;try{capsule=wx.getMenuButtonBoundingClientRect();}catch{}this.setData(windowHeader(info,capsule));},goBack() { this.triggerEvent('back'); } }
});
