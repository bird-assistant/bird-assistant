import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {beginSheetDrag,moveSheetDrag,endSheetDrag,resetSheetDrag} from '../../services/sheet-gesture';
type ChoiceInstance=WechatMiniprogram.Component.TrivialInstance&{data:{open:boolean;options:string[];maxBody:number;bottomOffset:number;descriptions:string[];subtitle:string;toggleVisible:boolean}};
Component({
  lifetimes:{detached(){unbindTheme(this);},attached(){bindTheme(this);}},
  properties:{open:{type:Boolean,value:false},title:{type:String,value:'选择'},options:{type:Array,value:[] as string[]},selected:{type:Number,value:0},maxBody:{type:Number,value:270},bottomOffset:{type:Number,value:0},variant:String,subtitle:String,descriptions:{type:Array,value:[] as string[]},toggleVisible:{type:Boolean,value:false},toggleChecked:{type:Boolean,value:false},toggleLabel:String},
  data:{...themeData(),sheetDragStyle:'',bodyHeight:100},
  observers:{'open, options, maxBody, bottomOffset':function(this:ChoiceInstance,open:boolean,options:string[],maxBody:number){fitChoices(this,open,options,maxBody);},'descriptions, subtitle, toggleVisible':function(this:ChoiceInstance){fitChoices(this,this.data.open,this.data.options,this.data.maxBody);}},
  pageLifetimes:{resize(){fitChoices(this,this.data.open,this.data.options,this.data.maxBody);}},
  methods:{sheetDragStart(event:WechatMiniprogram.TouchEvent){beginSheetDrag(this,event);},sheetDragMove(event:WechatMiniprogram.TouchEvent){moveSheetDrag(this,event);},sheetDragEnd(){endSheetDrag(this);},sheetDragCancel(){resetSheetDrag(this);},noop(){},close(){this.triggerEvent('close');},toggle(){if(this.data.toggleVisible)this.triggerEvent('toggle',{value:!this.data.toggleChecked});},choose(event:WechatMiniprogram.TouchEvent){const value=Number(event.currentTarget.dataset.value);if(Number.isInteger(value)&&value>=0&&value<this.data.options.length)this.triggerEvent('change',{value});}}
});

function fitChoices(instance:ChoiceInstance,open:boolean,options:string[],maxBody:number){resetSheetDrag(instance);const row=instance.data.descriptions?.length?70:54;if(open)instance.setData({bodyHeight:Math.min(Math.max(row,options.length*row+(instance.data.toggleVisible?64:0)),Math.max(row,Number(maxBody)||270),Math.max(row,wx.getWindowInfo().windowHeight-180-(instance.data.subtitle?44:0)-Math.max(0,instance.data.bottomOffset||0)))});}
