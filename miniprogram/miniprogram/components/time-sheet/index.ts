import {renewSheet,sheetAction,sheetVisibility} from '../../services/sheet-interaction';
import {modalBottomInset} from '../../services/adaptive-sheets';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {beginSheetDrag,moveSheetDrag,endSheetDrag,resetSheetDrag} from '../../services/sheet-gesture';

export function timeSheetState(value:string,height:number,bottom=0,max='23:59'){
 height=Number.isFinite(height)?height:650;bottom=modalBottomInset(height,bottom);
 const pattern=/^(?:[01]\d|2[0-3]):[0-5]\d$/,limit=pattern.test(max)?max:'23:59',valid=(pattern.test(value)?value:'12:00')>limit?limit:pattern.test(value)?value:'12:00';
 return {sheetBottom:bottom,hour:valid.slice(0,2),minute:valid.slice(3),limitHour:limit.slice(0,2),limitMinute:limit.slice(3),hourTarget:'hour-'+valid.slice(0,2),minuteTarget:'minute-'+valid.slice(3),bodyHeight:Math.min(220,Math.max(44,Math.min(height*.52-148,height-230-Math.max(0,bottom))))};
}
Component({
 properties:{open:Boolean,value:String,max:{type:String,value:'23:59'},bottomOffset:{type:Number,value:0}},
 data:{...themeData(),interactionSession:0,...timeSheetState('12:00',650),sheetDragStyle:'',hours:Array.from({length:24},(_,n)=>String(n).padStart(2,'0')),minutes:Array.from({length:60},(_,n)=>String(n).padStart(2,'0'))},
 observers:{'open, value, max':function(open:boolean,value:string,max:string){renewSheet(this);resetSheetDrag(this);if(open){this.setData(timeSheetState(value,wx.getWindowInfo().windowHeight,this.data.bottomOffset,max));}},bottomOffset(){if(this.data.open)this.setData({bodyHeight:timeSheetState('',wx.getWindowInfo().windowHeight,this.data.bottomOffset).bodyHeight,sheetBottom:modalBottomInset(wx.getWindowInfo().windowHeight,this.data.bottomOffset)});}},
 lifetimes:{attached(){bindTheme(this);},detached(){sheetVisibility(this,false,true);resetSheetDrag(this);unbindTheme(this);}},
 pageLifetimes:{hide(){sheetVisibility(this,false);resetSheetDrag(this);},show(){sheetVisibility(this,true);},resize(){resetSheetDrag(this);this.setData({bodyHeight:timeSheetState('',wx.getWindowInfo().windowHeight,this.data.bottomOffset).bodyHeight,sheetBottom:modalBottomInset(wx.getWindowInfo().windowHeight,this.data.bottomOffset),hourTarget:'hour-'+this.data.hour,minuteTarget:'minute-'+this.data.minute});}},
 methods:{
  noop(){},close(event?:WechatMiniprogram.TouchEvent){if(sheetAction(this,event))this.triggerEvent('close');},
  choose(event:WechatMiniprogram.TouchEvent){if(!sheetAction(this,event))return;const {field,value}=event.currentTarget.dataset;if((field!=='hour'&&field!=='minute')||!/^\d{2}$/.test(String(value))||Number(value)>(field==='hour'?Number(this.data.limitHour):this.data.hour===this.data.limitHour?Number(this.data.limitMinute):59))return;this.setData({[field]:String(value),...(field==='hour'&&value===this.data.limitHour&&this.data.minute>this.data.limitMinute?{minute:this.data.limitMinute,minuteTarget:'minute-'+this.data.limitMinute}:{})});},
  apply(event?:WechatMiniprogram.TouchEvent){if(!sheetAction(this,event))return;this.triggerEvent('change',{value:this.data.hour+':'+this.data.minute});},
  sheetDragStart(event:WechatMiniprogram.TouchEvent){if(sheetAction(this,event))beginSheetDrag(this,event);},sheetDragMove(event:WechatMiniprogram.TouchEvent){if(sheetAction(this,event))moveSheetDrag(this,event);},sheetDragEnd(event?:WechatMiniprogram.TouchEvent){if(sheetAction(this,event))endSheetDrag(this);},sheetDragCancel(event?:WechatMiniprogram.TouchEvent){if(sheetAction(this,event))resetSheetDrag(this);}
 }
});
