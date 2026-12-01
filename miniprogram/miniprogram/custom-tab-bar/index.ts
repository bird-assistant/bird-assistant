import {themeData,bindTheme,unbindTheme} from '../services/theme';
import {refreshAttention,watchAttention} from '../services/notification-badges';
const attentionWatchers=new WeakMap<object,{dispose:()=>void;timer:ReturnType<typeof setTimeout>|null}>();
import {nativeEffect} from '../services/native-deadline';
import { markTabTap, playTabArrival, TABS } from '../services/tabs';

Component({
  data:{...themeData(), profileAttention:false,forumAttention:false,hidden: false, selected: 0, pulse: -1, tabs: TABS },
  lifetimes: {
    attached() {bindTheme(this);
      attentionWatchers.set(this,{dispose:watchAttention(value=>{const forumAttention=value.posts||value.messages||value.requests||value.activity;if(this.data.profileAttention!==value.any||this.data.forumAttention!==forumAttention)this.setData({profileAttention:value.any,forumAttention});}),timer:null});this.resumeAttention();
      const pages = getCurrentPages();
      const current = pages[pages.length - 1];
      if (current) {
        const index = TABS.findIndex(tab => tab.route === '/' + current.route);
        this.setData({ selected: Math.max(0, index), hidden: !!current.data.focusedPage });
        playTabArrival(this, index);
      }
    },
    detached(){unbindTheme(this);this.pauseAttention();attentionWatchers.get(this)?.dispose();attentionWatchers.delete(this);}
  },
  pageLifetimes:{show(){this.resumeAttention();},hide(){this.pauseAttention();}},
  methods: {
    refreshNotifications(){void refreshAttention();},
    resumeAttention(){this.pauseAttention();this.refreshNotifications();const watch=attentionWatchers.get(this);if(watch)watch.timer=setTimeout(()=>this.resumeAttention(),60000);},
    pauseAttention(){const watch=attentionWatchers.get(this);if(watch?.timer){clearTimeout(watch.timer);watch.timer=null;}},
    pulseTab(index: number) {
      if (this.data.pulse === index) {
        this.setData({ pulse: -1 }, () => this.setData({ pulse: index }));
      } else {
        this.setData({ pulse: index });
      }
    },
    switchTab(event: WechatMiniprogram.TouchEvent) {
      const index = Number(event.currentTarget.dataset.index);
      if (!TABS[index]) return;
      if (index === this.data.selected) { this.pulseTab(index); return; }
      markTabTap(index);
      nativeEffect(fail=>wx.switchTab({url:TABS[index].route,fail}),'tab-switch',()=>{
        markTabTap(undefined);
        nativeEffect(fail=>wx.showToast({title:'页面暂时无法打开，请重试',icon:'none',fail}),'tab-error-toast');
      });
    }
  }
});
