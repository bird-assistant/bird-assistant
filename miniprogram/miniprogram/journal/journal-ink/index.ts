import {erasePart} from '../services/erase-part';
import {drawJournalInk,inkHit,appendInkPoint,JournalStroke,InkPoint} from '../../services/journal-ink';
type Runtime={parts?:JournalStroke[];last?:InkPoint;limited?:boolean;canvas?:WechatMiniprogram.Canvas;base?:WechatMiniprogram.Canvas;baseDirty:boolean;baseErase:string;box?:{left:number;top:number;width:number;height:number};drawing:boolean;stroke:JournalStroke|null;erased:Set<string>;owner:string;signature:string;pending:boolean;alive:boolean;frame:ReturnType<typeof setTimeout>|null};
const sessions=new WeakMap<object,Runtime>();
const runtime=(host:object)=>{let value=sessions.get(host);if(!value){value={baseDirty:true,baseErase:'',drawing:false,stroke:null,erased:new Set(),owner:'',signature:'',pending:false,alive:true,frame:null};sessions.set(host,value);}return value;};
Component({
 data:{rasterizing:false,paperInk:'',paperOwner:''},
 properties:{strokes:{type:Array,value:[]},width:Number,height:Number,scale:{type:Number,value:1},active:Boolean,owner:String,tool:{type:String,value:'pen'},color:{type:String,value:'#285b49'},size:{type:Number,value:4},softness:{type:Number,value:.65}},
 observers:{'strokes,width,height,scale,active,owner,tool,color,size,softness':function(){const state=runtime(this),signature=[this.data.owner,this.data.width,this.data.height,this.data.scale,this.data.active,this.data.tool,this.data.color,this.data.size,this.data.softness].join('/');if(state.signature&&state.signature!==signature){state.parts=undefined;state.last=undefined;state.limited=false;state.baseDirty=true;state.drawing=false;state.stroke=null;state.erased.clear();}state.signature=signature;state.baseDirty=true;
 if(!this.data.active&&state.canvas){state.canvas.width=1;state.canvas=undefined;state.box=undefined;}
 if(!this.data.strokes.length||this.data.paperOwner!==this.data.owner){
   if(this.data.paperInk||this.data.rasterizing)this.setData({paperInk:'',paperOwner:'',rasterizing:false});
 }
 this.queueDraw();}},
 lifetimes:{ready(){runtime(this).alive=true;this.queueDraw();},detached(){const state=runtime(this);state.alive=false;if(state.canvas)state.canvas.width=1;if(state.frame)clearTimeout(state.frame);if(state.base){state.base.width=1;state.base.height=1;}sessions.delete(this);}},
 methods:{
  hold(){},
  // A native canvas can escape the scroll-view clip on mobile. In browse mode
  // let an ordinary image travel with the paper. Source strokes remain editable.
  snapshotFailed(){
    if(!this.data.active)this.setData({paperInk:'',paperOwner:'',rasterizing:false});
  },
  paperSnapshot(){
    const state=runtime(this),canvas=state.canvas;
    if(!canvas||this.data.active)return false;
    try{
      let value=canvas.toDataURL('image/png',1);
      if(value.length>=780000){
        this.paint(480);
        value=canvas.toDataURL('image/png',1);
      }
      if(value.startsWith('data:image/png;base64,')&&value.length<780000){
        canvas.width=1;state.canvas=undefined;
        if(this.data.rasterizing||value!==this.data.paperInk||this.data.paperOwner!==this.data.owner)
          this.setData({paperInk:value,paperOwner:this.data.owner,rasterizing:false});
        return true;
      }
    }catch{}
    return false;
  },
  queueDraw(){
    const state=runtime(this);if(state.pending)return;state.pending=true;
    wx.nextTick(()=>{
      state.pending=false;if(!state.alive)return;
      const key=state.signature;
      if(!this.data.active){
        if(!this.data.strokes.length)return;
        try{
          state.canvas=wx.createOffscreenCanvas({type:'2d',width:1,height:1}) as unknown as WechatMiniprogram.Canvas;
          this.paint();if(this.paperSnapshot())return;
        }catch{}
        state.canvas=undefined;
        this.setData({rasterizing:true});
      }
      wx.nextTick(()=>{
        if(!state.alive||key!==state.signature)return;
        wx.createSelectorQuery().in(this).select('#ink').fields({node:true,size:true,rect:true}).exec(values=>{
          const v=values[0];if(!state.alive||key!==state.signature)return;
          if(!v?.node){this.snapshotFailed();return;}
          state.canvas=v.node;state.box={left:v.left,top:v.top,width:v.width,height:v.height};
          this.paint();
          if(this.data.active&&this.data.paperInk)wx.nextTick(()=>{
            if(state.alive&&state.signature===key&&this.data.active&&state.canvas===v.node)
              this.setData({paperInk:'',paperOwner:'',rasterizing:false});
          });
          if(!this.data.active&&!this.paperSnapshot()){
            v.node.width=1;state.canvas=undefined;this.snapshotFailed();
          }
        });
      });
    });
  },
  schedulePaint(){const state=runtime(this);if(state.frame)return;state.frame=setTimeout(()=>{state.frame=null;if(state.alive)this.paint();},32);},
  paint(limit=1024){const state=runtime(this),canvas=state.canvas;if(!canvas||!this.data.width||!this.data.height)return;const factor=Math.min(2,limit/Math.max(1,this.data.width*this.data.scale))*this.data.scale,width=Math.max(1,Math.round(this.data.width*factor)),height=Math.max(1,Math.round(this.data.height*factor));
   if(canvas.width!==width){canvas.width=width;state.baseDirty=true;}if(canvas.height!==height){canvas.height=height;state.baseDirty=true;}const erased=[...state.erased].sort().join('|');if(erased!==state.baseErase){state.baseErase=erased;state.baseDirty=true;}
   if(!state.base&&typeof wx.createOffscreenCanvas==='function')try{state.base=wx.createOffscreenCanvas({type:'2d',width,height}) as unknown as WechatMiniprogram.Canvas;}catch{}
   const ctx=canvas.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,width,height);
   if(state.base){if(state.baseDirty){state.base.width=width;state.base.height=height;const base=state.base.getContext('2d');base.setTransform(factor,0,0,factor,0,0);drawJournalInk(base,(state.parts||this.data.strokes as JournalStroke[]).filter(stroke=>!state.erased.has(stroke.id)));state.baseDirty=false;}ctx.drawImage(state.base,0,0);ctx.setTransform(factor,0,0,factor,0,0);if(state.stroke)drawJournalInk(ctx,[state.stroke]);}
   else {ctx.setTransform(factor,0,0,factor,0,0);drawJournalInk(ctx,[...(state.parts||this.data.strokes as JournalStroke[]).filter(stroke=>!state.erased.has(stroke.id)),...(state.stroke?[state.stroke]:[])]);}
  },
  point(event:WechatMiniprogram.TouchEvent):InkPoint|null{const touch=event.touches[0]||event.changedTouches[0],box=runtime(this).box;if(!touch||!box||!box.width||!box.height)return null;return [Math.round(Math.max(0,Math.min(this.data.width,(touch.clientX-box.left)*this.data.width/box.width))*10)/10,Math.round(Math.max(0,Math.min(this.data.height,(touch.clientY-box.top)*this.data.height/box.height))*10)/10];},
  start(event:WechatMiniprogram.TouchEvent){if(!this.data.active)return;if(event.touches.length!==1){this.cancel();return;}const point=this.point(event);if(!point)return;const state=runtime(this);state.owner=this.data.owner;state.drawing=true;state.erased.clear();state.stroke=this.data.tool==='eraser'||this.data.tool==='rub'?null:{id:'ink-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),tool:this.data.tool==='marker'?'marker':'pen',color:this.data.color,width:this.data.size,softness:this.data.softness,points:[point]};this.move(event);},
  move(event:WechatMiniprogram.TouchEvent){if(event.touches.length>1){this.cancel();return;}const state=runtime(this);if(!state.drawing||!this.data.active||state.owner!==this.data.owner)return;const point=this.point(event);if(!point)return;if(this.data.tool==='rub'){
    if(state.limited)return;
    const current=state.parts||this.data.strokes as JournalStroke[];
    const pieces=erasePart(current,state.last||point,point,this.data.size);
    state.last=point;
    if(!pieces){state.limited=true;state.parts=undefined;state.baseDirty=true;}
    else if(current!==pieces){state.parts=pieces;state.baseDirty=true;}
   }else if(this.data.tool==='eraser'){for(const stroke of this.data.strokes as JournalStroke[])if(inkHit(stroke,point,this.data.size))state.erased.add(stroke.id);}else if(state.stroke)appendInkPoint(state.stroke.points,point);this.schedulePaint();},
  end(event:WechatMiniprogram.TouchEvent){const state=runtime(this);if(!state.drawing||!this.data.active||state.owner!==this.data.owner){this.cancel();return;}this.move(event);if(state.frame){clearTimeout(state.frame);state.frame=null;}this.paint();if(state.stroke||state.erased.size||state.parts||state.limited)this.triggerEvent('change',{owner:state.owner,stroke:state.stroke,remove:[...state.erased],...(state.parts?{parts:state.parts}:{}),...(state.limited?{limited:true}:{})});state.parts=undefined;state.last=undefined;state.limited=false;state.baseDirty=true;state.drawing=false;state.stroke=null;state.erased.clear();},
  cancel(){const state=runtime(this);if(state.frame){clearTimeout(state.frame);state.frame=null;}state.parts=undefined;state.last=undefined;state.limited=false;state.baseDirty=true;state.drawing=false;state.stroke=null;state.erased.clear();this.paint();}
 }
});
