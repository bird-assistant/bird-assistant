import {modalBottomInset} from '../../services/adaptive-sheets';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {beginSheetDrag,moveSheetDrag,endSheetDrag,resetSheetDrag} from '../../services/sheet-gesture';
import {calendarCells,calendarDate,calendarMonth,orderedDates} from '../../services/calendar';
import {beijingDate} from '../../services/observation-context';
import {renewSheet,sheetAction,sheetVisibility} from '../../services/sheet-interaction';
type Tap=WechatMiniprogram.TouchEvent;
// A scrolling month starts at a week boundary. Keep 44px day targets, with
// the first and last visible rows clear of the fixed confirmation bar.
export function calendarBodyHeight(height:number,single:boolean,bottom=0){
  const available=height-modalBottomInset(height,bottom);
  const lead=44+30+(single?0:height<=730?44:52);
  const chrome=height<=480?116:height<=730?151:222;
  const capacity=Math.floor((available-chrome-48-lead)/44);
  if(capacity<1)return Math.max(44,Math.floor(Math.min(available-138,height*.64-98)));
  const target=Math.round((height*.58-chrome-lead)/44);
  return lead+44*Math.min(6,capacity,Math.max(height<=480?1:height<=730?2:3,target));
}
function calendarDayTarget(height:number,date:string){return height<420?'calendar-day-'+(date||beijingDate()):'';}
const touches=new WeakMap<object,{date:string;x:number;y:number;dragged:boolean}>();
const grids=new WeakMap<object,WechatMiniprogram.BoundingClientRectCallbackResult>();
const suppressed=new WeakSet<object>();
function resetRange(owner:object){touches.delete(owner);grids.delete(owner);suppressed.delete(owner);}
function allowed(value:string,min:string,max:string){return calendarDate(value)&&(!min||value>=min)&&(!max||value<=max);}
Component({
  lifetimes:{detached(){sheetVisibility(this,false,true);resetRange(this);resetSheetDrag(this);unbindTheme(this);},attached(){bindTheme(this);}},
  properties:{variant:String,title:{type:String,value:''},bottomOffset:{type:Number,value:0},open:{type:Boolean,value:false},from:{type:String,value:''},to:{type:String,value:''},min:{type:String,value:''},max:{type:String,value:''},single:{type:Boolean,value:false}},
  data:{...themeData(),interactionSession:0,selectionValid:false,sheetDragStyle:'',activeEdge:'',dragging:false,month:'',label:'',draftFrom:'',draftTo:'',stage:0,dayTarget:'',sheetBottom:0,bodyHeight:350,weekdays:['一','二','三','四','五','六','日'],cells:[] as ReturnType<typeof calendarCells>},
  observers:{open:function(open:boolean){renewSheet(this);resetSheetDrag(this);resetRange(this);this.setData({dragging:false});if(open){const first=calendarDate(this.data.from)?this.data.from:calendarDate(this.data.min)?this.data.min:beijingDate();this.setData({month:calendarMonth(first),draftFrom:this.data.from,draftTo:this.data.to,stage:0,activeEdge:'',dayTarget:calendarDayTarget(wx.getWindowInfo().windowHeight,first),sheetBottom:modalBottomInset(wx.getWindowInfo().windowHeight,this.data.bottomOffset),bodyHeight:calendarBodyHeight(wx.getWindowInfo().windowHeight,this.data.single,this.data.bottomOffset)});this.project();}},'min,max,single'(){renewSheet(this);resetRange(this);this.setData({dragging:false});if(this.data.open){this.setData({bodyHeight:calendarBodyHeight(wx.getWindowInfo().windowHeight,this.data.single,this.data.bottomOffset)});this.project();}},bottomOffset(){resetRange(this);resetSheetDrag(this);this.setData({dragging:false,dayTarget:calendarDayTarget(wx.getWindowInfo().windowHeight,this.data.draftFrom||this.data.min),sheetBottom:modalBottomInset(wx.getWindowInfo().windowHeight,this.data.bottomOffset),bodyHeight:calendarBodyHeight(wx.getWindowInfo().windowHeight,this.data.single,this.data.bottomOffset)});}},
  pageLifetimes:{hide(){sheetVisibility(this,false);resetRange(this);resetSheetDrag(this);this.setData({dragging:false});},show(){sheetVisibility(this,true);},resize(){resetRange(this);resetSheetDrag(this);this.setData({dragging:false,dayTarget:calendarDayTarget(wx.getWindowInfo().windowHeight,this.data.draftFrom||this.data.min),sheetBottom:modalBottomInset(wx.getWindowInfo().windowHeight,this.data.bottomOffset),bodyHeight:calendarBodyHeight(wx.getWindowInfo().windowHeight,this.data.single,this.data.bottomOffset)});}},
  methods:{sheetDragStart(event:Tap){if(sheetAction(this,event))beginSheetDrag(this,event);},sheetDragMove(event:Tap){if(sheetAction(this,event))moveSheetDrag(this,event);},sheetDragEnd(event?:Tap){if(sheetAction(this,event))endSheetDrag(this);},sheetDragCancel(event?:Tap){if(sheetAction(this,event))resetSheetDrag(this);},
    noop(){},close(event?:Tap){if(!sheetAction(this,event))return;resetRange(this);resetSheetDrag(this);this.setData({dragging:false});this.triggerEvent('close');},
    project(){const {draftFrom:from,draftTo:to,min,max}=this.data;let month=this.data.month;if(calendarDate(min)&&month<calendarMonth(min))month=calendarMonth(min);if(calendarDate(max)&&month>calendarMonth(max))month=calendarMonth(max);this.setData({month,selectionValid:allowed(from,min,max)&&(!to||allowed(to,min,max)&&to>=from),label:month.slice(0,4)+'年 '+Number(month.slice(5,7))+'月',cells:calendarCells(month,from,to,min,max)});},
    monthChange(event:Tap){if(!sheetAction(this,event))return;const delta=Number(event.currentTarget.dataset.delta);if(delta!==1&&delta!==-1)return;const next=calendarMonth(this.data.month,delta);if(this.data.min&&next.slice(0,7)<this.data.min.slice(0,7)||this.data.max&&next.slice(0,7)>this.data.max.slice(0,7))return;resetRange(this);this.setData({month:next,dragging:false});this.project();},
    edge(event:Tap){if(sheetAction(this,event))this.setData({activeEdge:event.currentTarget.dataset.edge==='end'?'end':'start'});},
    select(event:Tap){
      if(!sheetAction(this,event))return;if(suppressed.has(this)){suppressed.delete(this);return;}
      const value=String(event.currentTarget.dataset.date);if(!this.data.cells.some(cell=>cell.value===value&&!cell.disabled))return;
      const from=allowed(this.data.draftFrom,this.data.min,this.data.max)?this.data.draftFrom:'',to=allowed(this.data.draftTo,this.data.min,this.data.max)?this.data.draftTo:'',edge=this.data.activeEdge;
      if(this.data.single){this.setData({draftFrom:value,draftTo:value,stage:2});this.project();return;}
      if(from===value&&to===value){this.setData({draftFrom:'',draftTo:'',activeEdge:'',stage:0});}
      else if(from&&to&&value===from){this.setData({draftFrom:'',activeEdge:'start',stage:0});}
      else if(from&&to&&value===to){this.setData({draftTo:'',activeEdge:'end',stage:1});}
      else if(!from&&!to){this.setData({draftFrom:value,draftTo:'',activeEdge:'end',stage:1});}
      else if(!from){const range=orderedDates(value,to);this.setData({draftFrom:range.from,draftTo:range.to,activeEdge:'',stage:2});}
      else if(!to){const range=orderedDates(from,value);this.setData({draftFrom:range.from,draftTo:range.to,activeEdge:'',stage:2});}
      else {const start=edge==='start'||!edge&&(Math.abs(Date.parse(value)-Date.parse(from))<=Math.abs(Date.parse(value)-Date.parse(to)));const range=start?orderedDates(value,to):orderedDates(from,value);this.setData({draftFrom:range.from,draftTo:range.to,activeEdge:edge?'':start?'end':'start',stage:2});}
      this.project();
    },
    dragStart(event:Tap){if(!sheetAction(this,event))return;resetRange(this);const date=String(event.currentTarget.dataset.date),touch=event.touches[0];if(event.touches.length!==1||this.data.single||this.data.stage!==1||date!==this.data.draftFrom||!touch||!this.data.cells.some(cell=>cell.value===date&&!cell.disabled))return;const start={date,x:touch.clientX,y:touch.clientY,dragged:false};touches.set(this,start);
      wx.createSelectorQuery().in(this).select('.calendar-grid').boundingClientRect(rect=>{if(sheetAction(this)&&touches.get(this)===start&&rect&&!Array.isArray(rect)&&rect.width>0&&rect.height>0)grids.set(this,rect);}).exec();},
    dragMove(event:Tap){if(!sheetAction(this,event))return;const start=touches.get(this),touch=event.touches[0],box=grids.get(this);if(event.touches.length!==1){resetRange(this);this.setData({dragging:false});return;}if(!start||!touch||!box)return;if(!start.dragged&&Math.hypot(touch.clientX-start.x,touch.clientY-start.y)<8)return;
      const column=Math.floor((touch.clientX-box.left)/(box.width/7)),row=Math.floor((touch.clientY-box.top)/(box.height/6));if(column<0||column>6||row<0||row>5)return;const cell=this.data.cells[row*7+column];if(!cell||cell.disabled)return;const range=orderedDates(start.date,cell.value);if(start.dragged&&this.data.dragging&&this.data.draftFrom===range.from&&this.data.draftTo===range.to)return;start.dragged=true;this.setData({dragging:true,draftFrom:range.from,draftTo:range.to,activeEdge:'',stage:2});this.project();},
    dragEnd(event?:Tap){if(!sheetAction(this,event))return;this.setData({dragging:false});if(touches.get(this)?.dragged&&event?.type!=='touchcancel')suppressed.add(this);touches.delete(this);grids.delete(this);},
    apply(event?:Tap){if(!sheetAction(this,event)||!allowed(this.data.draftFrom,this.data.min,this.data.max)||this.data.draftTo&&(!allowed(this.data.draftTo,this.data.min,this.data.max)||this.data.draftTo<this.data.draftFrom))return;this.triggerEvent('change',{from:this.data.draftFrom,to:this.data.draftTo||this.data.draftFrom});},
    clear(event?:Tap){if(sheetAction(this,event))this.triggerEvent('change',{from:'',to:''});}
  }
});
