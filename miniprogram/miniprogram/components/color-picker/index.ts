import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {hexColor,colorRgb,colorHsv,rgbColor,hsvColor} from '../../services/color';
type Surface={bounds:{left:number;top:number;width:number;height:number}|null;touch:{clientX:number;clientY:number}|null;generation:number};
const surfaces=new WeakMap<object,Surface>();
function surfaceState(owner:object){let state=surfaces.get(owner);if(!state){state={bounds:null,touch:null,generation:0};surfaces.set(owner,state);}return state;}
Component({
  lifetimes:{detached(){unbindTheme(this);},attached(){bindTheme(this);}},
  properties:{open:Boolean,value:{type:String,value:'#285b49'},title:{type:String,value:'选择颜色'},side:Boolean,top:Number,width:Number},
  data:{...themeData(),h:150,s:50,v:40,draft:'#285b49',hexDraft:'#285b49',valid:true,hue:'#00ff80',rgb:{r:40,g:91,b:73},swatches:['#ffffff','#eeeeee','#cccccc','#888888','#444444','#000000','#e45252','#ed8b3a','#e3c448','#5caa6a','#38a8a3','#4f92cd','#8962bd','#cb6b9b','#785748','#fff3d2']},
  pageLifetimes:{resize(){this.surfaceEnd();}},
  observers:{'open,value'(open:boolean,value:string){this.surfaceEnd();if(open)this.project(hexColor(value)||'#285b49');},'side,top,width'(){this.surfaceEnd();}},
  methods:{
    project(color:string){const hsv=colorHsv(color);this.projectHsv(hsv.h,hsv.s,hsv.v);},
    projectHsv(h:number,s:number,v:number){const color=hsvColor(h,s,v);this.setData({h,s,v,draft:color,hexDraft:color,valid:true,hue:hsvColor(h,100,100),rgb:colorRgb(color)});},
    hsv(e:WechatMiniprogram.CustomEvent<{value:number}>){const key=String(e.currentTarget.dataset.key),value=Number(e.detail.value);if(!['h','s','v'].includes(key)||!Number.isFinite(value))return;const hsv={h:this.data.h,s:this.data.s,v:this.data.v,[key]:value};this.projectHsv(hsv.h,hsv.s,hsv.v);},
    surfaceStart(e:WechatMiniprogram.TouchEvent){this.surfaceEnd();const state=surfaceState(this),generation=state.generation;state.touch=e.touches[0]||null;this.createSelectorQuery().select('.color-surface').boundingClientRect(result=>{if(generation!==state.generation||!state.touch||!result||Array.isArray(result)||result.width<=0||result.height<=0)return;state.bounds=result;this.projectSurface();}).exec();},
    surface(e:WechatMiniprogram.TouchEvent){surfaceState(this).touch=e.touches[0]||null;this.projectSurface();},
    projectSurface(){const state=surfaceState(this),touch=state.touch,box=state.bounds;if(!touch||!box)return;const s=Math.max(0,Math.min(100,(touch.clientX-box.left)/box.width*100)),v=100-Math.max(0,Math.min(100,(touch.clientY-box.top)/box.height*100));this.projectHsv(this.data.h,s,v);},
    surfaceEnd(){const state=surfaceState(this);state.generation++;state.bounds=null;state.touch=null;},
    preset(e:WechatMiniprogram.TouchEvent){const color=hexColor(String(e.currentTarget.dataset.color));if(color)this.project(color);},
    hex(e:WechatMiniprogram.CustomEvent<{value:string}>){const value=e.detail.value.slice(0,7),color=hexColor(value);if(color){this.project(color);this.setData({hexDraft:value});}else this.setData({hexDraft:value,valid:false});},
    channel(e:WechatMiniprogram.CustomEvent<{value:string}>){const key=String(e.currentTarget.dataset.key),value=Number(e.detail.value);if(!['r','g','b'].includes(key)||!/^\d{1,3}$/.test(e.detail.value)||value>255)return;const rgb={...this.data.rgb,[key]:value};this.project(rgbColor(rgb.r,rgb.g,rgb.b));},
    apply(){if(this.data.valid)this.triggerEvent('change',{color:this.data.draft});},close(){this.triggerEvent('close');},hold(){}
  }
});
