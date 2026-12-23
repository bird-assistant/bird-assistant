import {windowSafeInsets} from '../../services/layout';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {avatarCrop} from '../../services/crop';
import {getCanvas,loadCanvasImage,exportCanvas} from '../../services/canvas';
import {round2} from '../../services/numbers';
type State={generation:number;active:boolean;drag:null|{x:number;y:number;startX:number;startY:number;distance:number;zoom:number;count:number};exporting:boolean};
const states=new WeakMap<object,State>();
function runtime(host:object){let s=states.get(host);if(!s){s={generation:0,active:true,drag:null,exporting:false};states.set(host,s);}return s;}
Component({
  properties:{personal:Boolean,headerInset:{type:Number,value:68},src:{type:String,value:''},busy:{type:Boolean,value:false},error:{type:String,value:''}},
  data:{...themeData(),ready:false,loadError:'',imagePath:'',iw:1,ih:1,side:220,wide:false,safeBottom:0,zoom:1,rotation:0,x:0,y:0,displayW:220,displayH:220},
  observers:{headerInset(){if(this.data.ready)this.resize();},src(){void this.load();}},
  lifetimes:{created(){runtime(this);},attached(){bindTheme(this);this.resize();if(!this.data.ready)void this.load();},detached(){unbindTheme(this);runtime(this).active=false;runtime(this).generation++;}},
  pageLifetimes:{hide(){runtime(this).active=false;runtime(this).generation++;},show(){runtime(this).active=true;if(!this.data.ready)void this.load();},resize(){this.resize();}},
  methods:{
    block(){},
    resize(){const info=wx.getWindowInfo(),wide=info.windowWidth>=700&&info.windowHeight>=250,safeBottom=windowSafeInsets(info).bottom,side=Math.max(80,Math.min(wide?400:320,(wide?info.windowWidth/2:info.windowWidth)-48,info.windowHeight-safeBottom-(Number(this.data.headerInset)||0)-(wide?120:220))),k=side/this.data.side;this.setData({wide,safeBottom,side,x:this.data.x*k,y:this.data.y*k});this.fit();},
    async load(){const s=runtime(this),token=++s.generation,src=this.data.src;if(!src)return;this.setData({ready:false,loadError:''});try{const info=await wx.getImageInfo({src});if(!s.active||token!==s.generation||src!==this.data.src)return;this.setData({imagePath:info.path,iw:info.width,ih:info.height,ready:true,zoom:1,rotation:0,x:0,y:0});this.fit();}catch{if(s.active&&token===s.generation)this.setData({loadError:'图片读取失败。'});}},
    fit(){const d=this.data,v=avatarCrop(d.iw,d.ih,d.zoom,d.rotation,d.x,d.y,d.side);this.setData({displayW:round2(v.cropDisplayW),displayH:round2(v.cropDisplayH),x:round2(v.cropX),y:round2(v.cropY)});},
    zoomChange(e:WechatMiniprogram.CustomEvent<{value:number}>){if(this.data.busy)return;this.setData({zoom:round2(Math.min(3,Math.max(1,Number(e.detail.value)||1)))});this.fit();},
    rotate(){if(this.data.busy)return;this.setData({rotation:(this.data.rotation+90)%360,x:0,y:0});this.fit();},
    reset(){if(this.data.busy)return;this.setData({zoom:1,rotation:0,x:0,y:0});this.fit();},
    dragStart(e:WechatMiniprogram.TouchEvent){const a=e.touches[0],b=e.touches[1];if(a&&!this.data.busy)runtime(this).drag={startX:b?(a.clientX+b.clientX)/2:a.clientX,startY:b?(a.clientY+b.clientY)/2:a.clientY,distance:b?Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY):0,zoom:this.data.zoom,count:e.touches.length,x:this.data.x,y:this.data.y};},
    dragMove(e:WechatMiniprogram.TouchEvent){const g=runtime(this).drag,a=e.touches[0],b=e.touches[1];if(!g||!a||this.data.busy)return;if(g.count!==e.touches.length){this.dragStart(e);return;}const x=b?(a.clientX+b.clientX)/2:a.clientX,y=b?(a.clientY+b.clientY)/2:a.clientY,zoom=b&&g.distance>0?round2(Math.max(1,Math.min(3,g.zoom*Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/g.distance))):this.data.zoom;this.setData({x:g.x+x-g.startX,y:g.y+y-g.startY,zoom});this.fit();},
    dragEnd(e?:WechatMiniprogram.TouchEvent){if(e?.touches.length)this.dragStart(e);else runtime(this).drag=null;},
    cancel(){if(runtime(this).active)this.triggerEvent('cancel',{saving:this.data.busy||runtime(this).exporting});},
    async confirm(){const s=runtime(this);if(this.data.busy||s.exporting||!this.data.ready)return;s.exporting=true;const d={...this.data},token=s.generation;try{const canvas=await getCanvas(this,'#crop-export',512,512),ctx=canvas.getContext('2d'),image=await loadCanvasImage(canvas,d.imagePath),k=512/d.side;ctx.clearRect(0,0,512,512);ctx.save();ctx.translate(256+d.x*k,256+d.y*k);ctx.rotate(d.rotation*Math.PI/180);ctx.drawImage(image,-d.displayW*k/2,-d.displayH*k/2,d.displayW*k,d.displayH*k);ctx.restore();const path=await exportCanvas(canvas);if(s.active&&token===s.generation)this.triggerEvent('confirm',{path});}catch{if(s.active&&token===s.generation)this.setData({loadError:'裁切导出失败，请重试。'});}finally{s.exporting=false;}}
  }
});
