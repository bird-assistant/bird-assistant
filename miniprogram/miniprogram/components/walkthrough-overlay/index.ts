import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {layout} from '../../services/layout';
import {showAppModal} from '../../services/app-dialogs';
import {watchWalkthrough,currentWalkthrough,seeWalkthrough,stopWalkthrough,stepWalkthrough,walkthroughGeometry} from '../../services/walkthrough';
type TourHost={alive:boolean;generation:number;timer:number;unwatch?:()=>void};
const hosts=new WeakMap<object,TourHost>();
function state(host:object){let s=hosts.get(host);if(!s){s={alive:false,generation:0,timer:0};hosts.set(host,s);}return s;}
Component({
 properties:{paused:{type:Boolean,value:false}},
 data:{...themeData(),shown:false,tourRoute:'',session:0,index:0,total:0,title:'',body:'',...walkthroughGeometry(null,390,650,88,0),viewWidth:390,viewHeight:650},
 observers:{paused(){if(this.properties.paused)this.hide();else this.refresh();}},
 lifetimes:{attached(){state(this).generation=0;state(this).timer=0;state(this).unwatch=undefined;bindTheme(this);state(this).alive=true;state(this).unwatch=watchWalkthrough(()=>this.refresh());this.refresh();},detached(){state(this).alive=false;this.hide();state(this).unwatch?.();unbindTheme(this);}},
 pageLifetimes:{show(){state(this).alive=true;this.refresh();},hide(){state(this).alive=false;this.hide();const page=getCurrentPages().slice(-1)[0];if(page?.route&&this.data.tourRoute&&page.route!==this.data.tourRoute)stopWalkthrough(this.data.session);},resize(){this.refresh();}},
 methods:{
  hide(){state(this).generation++;clearTimeout(state(this).timer);this.setData({shown:false,ready:false});},
  refresh(){
   clearTimeout(state(this).timer);const run=++state(this).generation;if(!state(this).alive||this.properties.paused){this.setData({shown:false,ready:false});return;}
   const pages=getCurrentPages(),page=pages[pages.length-1],s=currentWalkthrough(page?.route||'');if(!s){this.setData({shown:false,ready:false});return;}
   const w=wx.getWindowInfo(),top=layout(true).headerHeight,bottom=Math.max(0,w.screenHeight-(w.safeArea?.bottom||w.screenHeight));
   this.setData({shown:true,tourRoute:page.route,session:s.id,index:s.index,total:s.total,title:s.step.title,body:s.step.body,viewWidth:w.windowWidth,viewHeight:w.windowHeight,...walkthroughGeometry(null,w.windowWidth,w.windowHeight,top,bottom)});
   const measure=(attempt:number)=>{
    if(run!==state(this).generation||!state(this).alive||this.properties.paused)return;
    const owner=s.step.host?page.selectComponent?.(s.step.host):page;
    if(!owner){if(attempt<5)state(this).timer=setTimeout(()=>measure(attempt+1),100);return;}
    const q=wx.createSelectorQuery().in(owner);q.select(s.step.selector).boundingClientRect();if(s.step.fallback)q.select(s.step.fallback).boundingClientRect();q.exec((rows:any[])=>{
     if(run!==state(this).generation||!state(this).alive||this.properties.paused||currentWalkthrough(page.route)?.id!==s.id)return;
     const target=rows.find(r=>r&&r.width>0&&r.height>0)||null;if(attempt===0&&s.step.reveal&&!page.data.personalSplit&&target&&(target.top<top||target.top+target.height>w.windowHeight-bottom)&&wx.pageScrollTo){wx.pageScrollTo({selector:s.step.selector,offsetTop:-top-12,duration:0,complete:()=>{if(run===state(this).generation&&state(this).alive)state(this).timer=setTimeout(()=>measure(1),100);}});return;}const geometry=walkthroughGeometry(target,w.windowWidth,w.windowHeight,top,bottom);this.setData(geometry);if(geometry.ready)seeWalkthrough(s.id,s.index);else if(attempt<5)state(this).timer=setTimeout(()=>measure(attempt+1),100);
    });
   };if(wx.nextTick)wx.nextTick(()=>measure(0));else measure(0);
  },
  noop(){},next(){if(!this.data.ready)return;const result=stepWalkthrough(this.data.session,1);if(result)void showAppModal({title:'导览已结束',content:result,showCancel:false,confirmText:'知道了'});},
  previous(){stepWalkthrough(this.data.session,-1);},skip(){stopWalkthrough(this.data.session);},retry(){this.refresh();}
 }
});
