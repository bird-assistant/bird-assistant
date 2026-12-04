import {beginSheetDrag,moveSheetDrag,endSheetDrag,resetSheetDrag} from '../../services/sheet-gesture';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {bindAppDialogs,AppDialog} from '../../services/app-dialogs';
import {headerMetrics} from '../../services/layout';
import {floatingNoteState,subscribeFloatingNote,expandFloatingNote,editFloatingNote,flushFloatingNote,finishFloatingNote,copyFloatingNote,dockFloatingNote,moveFloatingNote,noteBounds,placeNote,dockNote,NoteViewport} from '../../services/floating-note';
type OverlayState={dialogs?:ReturnType<typeof bindAppDialogs>;unsubscribe?:()=>void;keyboard?:(event:WechatMiniprogram.OnKeyboardHeightChangeListenerResult)=>void;keyboardHeight:number;free:boolean;suppress:number;drag:null|{x:number;y:number;left:number;top:number;at:number;moved:boolean}};
const instances=new WeakMap<object,OverlayState>();
const dragThreshold=10;
function state(host:object){let value=instances.get(host);if(!value){value={keyboardHeight:0,free:false,suppress:0,drag:null};instances.set(host,value);}return value;}
Component({
  data:{...themeData(),sheetDragStyle:'',visible:false,keyboardOpen:false,dialog:null as AppDialog|null,dialogValue:'',note:floatingNoteState(),x:0,y:280,noteWidth:46,noteHeight:58,dragging:false},
  lifetimes:{attached(){bindTheme(this);state(this).dialogs=bindAppDialogs(dialog=>this.setData({dialog,dialogValue:dialog?.value||'',sheetDragStyle:''}));state(this).unsubscribe=subscribeFloatingNote(()=>{if(this.data.visible)this.sync();});state(this).keyboard=(event:WechatMiniprogram.OnKeyboardHeightChangeListenerResult)=>{state(this).keyboardHeight=event.height;this.setData({keyboardOpen:event.height>0});this.fit();};wx.onKeyboardHeightChange?.(state(this).keyboard!);this.show();},detached(){state(this).dialogs?.hide();state(this).unsubscribe?.();wx.offKeyboardHeightChange?.(state(this).keyboard!);flushFloatingNote();unbindTheme(this);}},
  pageLifetimes:{show(){this.show();},hide(){state(this).dialogs?.hide();this.setData({visible:false});flushFloatingNote();},resize(){this.fit();}},
  methods:{
    show(){this.setData({visible:true});state(this).dialogs?.show();this.sync();},
    viewport():NoteViewport{const info=wx.getWindowInfo();let capsule=null;try{capsule=wx.getMenuButtonBoundingClientRect();}catch{}const top=headerMetrics(info.windowWidth,info.statusBarHeight,capsule).headerHeight;return {width:info.windowWidth,height:info.windowHeight,top,bottom:90+(info.safeArea?Math.max(0,info.screenHeight-info.safeArea.bottom):0),keyboard:state(this).keyboardHeight||0};},
    sync(){this.setData({note:floatingNoteState()});this.fit();},
    fit(){if(!this.data.visible)return;const view=this.viewport(),b=noteBounds(view,this.data.note.expanded);let x=this.data.x,y=this.data.y;if(this.data.note.expanded&&this.data.note.placement&&!state(this).drag?.moved){x=b.minX+(b.maxX-b.minX)*this.data.note.placement.x;y=b.minY+(b.maxY-b.minY)*this.data.note.placement.y;}else if(!this.data.note.expanded||!state(this).free){x=this.data.note.side==='left'?b.minX:b.maxX;y=b.minY+(b.maxY-b.minY)*this.data.note.ratio;}const p=placeNote(view,this.data.note.expanded,x,y);this.setData({x:p.x,y:p.y,noteWidth:p.width,noteHeight:p.height});},
    sheetStart(event:WechatMiniprogram.TouchEvent){beginSheetDrag(this,event);},sheetMove(event:WechatMiniprogram.TouchEvent){moveSheetDrag(this,event);},sheetEnd(){endSheetDrag(this);},sheetCancel(){resetSheetDrag(this);},
    noop(){},dialogInput(event:WechatMiniprogram.CustomEvent<{value:string}>){this.setData({dialogValue:event.detail.value});},
    cancelDialog(){if(this.data.dialog)state(this).dialogs?.respond(this.data.dialog.id,null);},
    confirmDialog(){if(this.data.dialog)state(this).dialogs?.respond(this.data.dialog.id,this.data.dialog.editable?this.data.dialogValue:'');},
    chooseDialog(event:WechatMiniprogram.TouchEvent){const value=Number(event.currentTarget.dataset.index);if(this.data.dialog&&Number.isInteger(value)&&value>=0&&value<this.data.dialog.options.length)state(this).dialogs?.respond(this.data.dialog.id,value);},
    expand(){if(this.data.note.expanded||Date.now()<state(this).suppress)return;state(this).free=false;expandFloatingNote(true);},
    collapse(){const view=this.viewport(),b=noteBounds(view,false);state(this).free=false;dockFloatingNote(this.data.x+this.data.noteWidth/2<view.width/2?'left':'right',(this.data.y-b.minY)/Math.max(1,b.maxY-b.minY));},
    inputNote(event:WechatMiniprogram.CustomEvent<{value:string}>){editFloatingNote(event.detail.value);},
    saveNote(){if(finishFloatingNote())state(this).free=false;},
    saveCopy(){copyFloatingNote();},
    history(){if(!flushFloatingNote())return;expandFloatingNote(false);if(typeof getCurrentPages==='function'&&getCurrentPages()[getCurrentPages().length-1]?.route==='field/notes/index')return;wx.navigateTo({url:'/field/notes/index',fail:()=>{expandFloatingNote(true);}});},
    dragStart(event:WechatMiniprogram.TouchEvent){
      const touch=event.touches[0];if(!touch)return;
      const gesture=state(this);
      gesture.suppress=0;
      gesture.drag={x:touch.clientX,y:touch.clientY,left:this.data.x,top:this.data.y,at:Date.now(),moved:false};
    },
    dragMove(event:WechatMiniprogram.TouchEvent){
      const touch=event.touches[0],gesture=state(this),drag=gesture.drag;
      if(!touch||!drag)return;
      const dx=touch.clientX-drag.x,dy=touch.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<dragThreshold)return;
      drag.moved=true;gesture.free=true;
      const position=placeNote(this.viewport(),this.data.note.expanded,drag.left+dx,drag.top+dy);
      this.setData({x:position.x,y:position.y,dragging:true});
    },
    dragEnd(event:WechatMiniprogram.TouchEvent){
      const gesture=state(this),drag=gesture.drag;
      if(!drag)return;
      gesture.drag=null;
      const touch=event.changedTouches?.[0];
      const end=touch?{x:drag.left+touch.clientX-drag.x,y:drag.top+touch.clientY-drag.y}:{x:this.data.x,y:this.data.y};
      if(!drag.moved&&Math.hypot(end.x-drag.left,end.y-drag.top)<dragThreshold){
        if(!this.data.note.expanded)this.expand();
        return;
      }
      gesture.suppress=Date.now()+300;
      const view=this.viewport(),expanded=this.data.note.expanded;
      const position=placeNote(view,expanded,end.x,end.y);
      this.setData({x:position.x,y:position.y,dragging:false});
      const side=expanded?dockNote(view,{x:drag.left,y:drag.top},end,Date.now()-drag.at):(position.x+position.width/2<view.width/2?'left':'right');
      const bounds=noteBounds(view,!side),ratio=(position.y-bounds.minY)/Math.max(1,bounds.maxY-bounds.minY);
      gesture.free=!side;
      if(side)dockFloatingNote(side,ratio);
      else moveFloatingNote((position.x-bounds.minX)/Math.max(1,bounds.maxX-bounds.minX),ratio);
    },
    dragCancel(){const gesture=state(this);gesture.drag=null;gesture.suppress=Date.now()+300;this.setData({dragging:false});this.fit();}
  }
});
