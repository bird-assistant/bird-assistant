import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {layout} from '../../services/layout';
import {hub} from '../../services/community';
import {comparisonWidth,SubjectPhoto} from '../../services/field-guide';

type Tap=WechatMiniprogram.TouchEvent;
Page({
  onUnload(){unbindTheme(this);},
  onShow(){bindTheme(this,true);},
  data:{...themeData(),compareSplit:false,headerHeight:88,paneHeight:600,columnWidth:340,ids:[] as string[],candidates:[] as string[],eligible:{} as Record<string,boolean>,subject:null as SubjectPhoto|null,term:'',matches:[] as any[],notice:''},
  onLoad(options:Record<string,string|undefined>){bindTheme(this,true);
    const ids=(options.ids||'').split(',').filter(id=>/^[a-zA-Z0-9_-]{1,100}$/.test(id)).slice(0,3);
    const candidates=options.select==='1'?(options.candidates||options.ids||'').split(',').filter(id=>/^[a-zA-Z0-9_-]{1,100}$/.test(id)).slice(0,20):[];this.setData({ids,candidates,eligible:candidates.reduce<Record<string,boolean>>((map,id)=>{map[id]=true;return map;},{})});this.resizeColumns();
    this.getOpenerEventChannel?.().on?.('subject',(subject:SubjectPhoto)=>{this.setData({subject});this.resizeColumns();});
  },
  onResize(){this.resizeColumns();},
  resizeColumns(){const box=layout(true),split=!!this.data.subject&&box.width>=760&&box.height>=380;this.setData({compareSplit:split,headerHeight:box.headerHeight,paneHeight:box.height,columnWidth:comparisonWidth(split?Math.floor(box.width*2/3)-1:box.width,this.data.ids.length)});},
  back(){wx.navigateBack({delta:1,fail:()=>wx.switchTab({url:'/pages/identify/index'})});},
  add(event:Tap&{detail?:{id?:string}}){const id=String(event.detail?.id||event.currentTarget.dataset.id||'');const ids=this.data.ids;
    if(id&&!ids.includes(id)&&ids.length<3){this.setData({ids:ids.concat(id),notice:''});this.resizeColumns();}},
  remove(event:Tap){this.setData({ids:this.data.ids.filter(id=>id!==event.currentTarget.dataset.id)});this.resizeColumns();},
  detail(event:Tap){hub('species',event.currentTarget.dataset.id);},
  choose(event:Tap){const id=String(event.currentTarget.dataset.id);if(!this.data.candidates.includes(id))return;
    this.getOpenerEventChannel?.().emit?.('choose',{id});wx.navigateBack();}
});
