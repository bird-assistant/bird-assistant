import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import { headerMetrics } from '../../services/layout';
Component({
  properties: { title: { type: String, value: '羽迹' }, back: { type: Boolean, value: false }, portrait:String,variant:String },
  data:{...themeData(), headerHeight: 88, status: 24, right: 100 },
  lifetimes:{detached(){unbindTheme(this);}, attached() {bindTheme(this); this.resizeHeader(); } },
  pageLifetimes:{resize(){this.resizeHeader();}},
  methods: { resizeHeader(){const info=wx.getWindowInfo();let capsule=null;try{capsule=wx.getMenuButtonBoundingClientRect();}catch{}this.setData(headerMetrics(info.windowWidth,info.statusBarHeight,capsule));},goBack() { this.triggerEvent('back'); } }
});
