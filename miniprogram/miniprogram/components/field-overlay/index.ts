import {modalLayer} from '../../services/modal-layer';
import {appearanceState,companionImage,watchAppearance,prepareCompanion,invalidateCompanionImage} from '../../services/appearance';
import {nativeEffect} from '../../services/native-deadline';
import {beginSheetDrag,moveSheetDrag,endSheetDrag,resetSheetDrag} from '../../services/sheet-gesture';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {bindAppDialogs,AppDialog} from '../../services/app-dialogs';
import {windowHeader,windowSafeInsets} from '../../services/layout';
import {EditorViewport} from '../../services/editor-viewport';
import {floatingNoteState,floatingNotePlacement,subscribeFloatingNote,expandFloatingNote,editFloatingNote,flushFloatingNote,copyFloatingNote,newFloatingNote,editFloatingTitle,dockFloatingNote,moveFloatingNote,noteBounds,placeNote,dockNote,NoteViewport,noteResizeLimits,resizeFloatingNote,NoteSize} from '../../services/floating-note';
function hasTabBar(){
  // Clamp saved normalized positions again whenever a tab becomes visible.
  const stack=typeof getCurrentPages==='function'?getCurrentPages():[];
  const route=stack[stack.length-1]?.route;
  return !route||/^\/?pages\/(home|journal|identify|community|profile)\/index$/.test(route);
}
type Point={x:number;y:number};
type Drag={x:number;y:number;left:number;top:number;at:number;moved:boolean;view:NoteViewport;point:Point};
type OverlayState={disposed:boolean;changingPanel?:boolean;sheetTimer?:ReturnType<typeof setTimeout>;foldTimer?:ReturnType<typeof setTimeout>;dialogs?:ReturnType<typeof bindAppDialogs>;unsubscribe?:()=>void;appearance?:()=>void;keyboard?:(event:WechatMiniprogram.OnKeyboardHeightChangeListenerResult)=>void;keyboardHeight:number;keyboardViewport:EditorViewport;measure:number;view?:NoteViewport;suppress:number;drag:Drag|null;settling:boolean;panelDragging:boolean;panelSizing:boolean};
const instances=new WeakMap<object,OverlayState>();
function state(host:object){let value=instances.get(host);if(!value){value={disposed:false,keyboardHeight:0,keyboardViewport:new EditorViewport(),measure:0,suppress:0,drag:null,settling:false,panelDragging:false,panelSizing:false};instances.set(host,value);}return value;}
Component({
  data:{...themeData(),sheetLeaving:false,memoTarget:'',foldStyle:'',sheetDragStyle:'',visible:false,keyboardOpen:false,dialog:null as AppDialog|null,dialogValue:'',dialogReady:true,dialogTop:200,dialogBottom:0,dialogSafe:0,dialogMaxHeight:400,dialogBodyHeight:160,dialogCompact:false,dialogKeyboardCompact:false,birdSource:companionImage(),birdMotion:appearanceState().motion,note:floatingNoteState(),x:0,y:280,noteWidth:48,noteHeight:48,panelReset:0,sizeReset:0,panelBodyHeight:202,panelTextHeight:150,railTop:100,railHeight:500,railWidth:390,compactX:0,compactY:180,compactDocked:true,dragging:false},
  lifetimes:{
    attached(){state(this).disposed=false;bindTheme(this);state(this).dialogs=bindAppDialogs(dialog=>{clearTimeout(state(this).sheetTimer||0);modalLayer(this,!!dialog);this.setData({dialog,sheetLeaving:false,dialogReady:!dialog||!this.createSelectorQuery,dialogValue:dialog?.value||'',sheetDragStyle:''},()=>{if(dialog&&!dialog.editable)nativeEffect(fail=>wx.hideKeyboard?.({fail,success:()=>{if(this.data.dialog?.id===dialog.id)this.keyboardChanged(0);}}),'dialog-keyboard');this.fitDialog();});});state(this).appearance=watchAppearance(()=>{if(this.data.visible){this.sync();this.warmBird();}});state(this).unsubscribe=subscribeFloatingNote(()=>{if(this.data.visible)this.sync();});state(this).keyboard=(event:WechatMiniprogram.OnKeyboardHeightChangeListenerResult)=>{this.keyboardChanged(event.height);};wx.onKeyboardHeightChange?.(state(this).keyboard!);this.show();},
    detached(){state(this).disposed=true;this.stopDrag();state(this).dialogs?.hide();state(this).unsubscribe?.();state(this).appearance?.();wx.offKeyboardHeightChange?.(state(this).keyboard!);flushFloatingNote();unbindTheme(this);}
  },
  pageLifetimes:{show(){this.show();},hide(){this.stopDrag();state(this).dialogs?.hide();state(this).keyboardHeight=0;state(this).keyboardViewport=new EditorViewport();state(this).view=undefined;this.setData({visible:false,keyboardOpen:false,memoTarget:''});flushFloatingNote();},resize(){this.stopDrag();state(this).view=undefined;this.fit();}},
  methods:{
    noteControl(expanded?:boolean){const n=floatingNoteState();return !state(this).disposed&&this.data.visible&&n.enabled&&!this.data.dialog&&(expanded===undefined||n.expanded===expanded);},
    currentDialog(event?:WechatMiniprogram.CustomEvent){const id=event?.currentTarget?.dataset?.dialog;return !state(this).disposed&&this.data.visible&&!this.data.sheetLeaving&&!!this.data.dialog&&(id===undefined||Number(id)===this.data.dialog.id);},
    show(){if(state(this).disposed)return;state(this).view=undefined;this.setData({visible:true});state(this).dialogs?.show();this.sync();this.warmBird();},
    warmBird(){if(floatingNoteState().enabled&&appearanceState().bird!=='warbler')void prepareCompanion();},
    birdError(){if(this.data.birdSource!=='/assets/companion/warbler.png')invalidateCompanionImage();},
    viewport():NoteViewport{const s=state(this);if(s.view)return s.view;const info=wx.getWindowInfo();let capsule=null;try{capsule=wx.getMenuButtonBoundingClientRect();}catch{}const top=windowHeader(info,capsule).headerHeight,safe=windowSafeInsets(info).bottom,visible=s.keyboardViewport.keyboardChanged(s.keyboardHeight,info);return s.view={width:info.windowWidth,height:info.windowHeight,top,bottom:s.keyboardHeight?0:(hasTabBar()?66:0)+safe,compactBottom:s.keyboardHeight?0:safe+(hasTabBar()?66:0),keyboard:Math.max(0,info.windowHeight-visible)};},
    geometry(){const view=this.viewport(),note=floatingNoteState(),b=noteBounds(view,false),p=floatingNotePlacement(view,note);const small=floatingNotePlacement(view,{...note,expanded:false}),large=floatingNotePlacement(view,{...note,expanded:true});
      const originX=Math.min(large.width,Math.max(0,small.x+24-large.x)),originY=Math.min(large.height,Math.max(0,small.y+24-large.y));
      return {memoPivot:originX+'px '+originY+'px',panelMinY:noteBounds(view,true).minY,birdSource:companionImage(),birdMotion:appearanceState().motion,note,x:p.x,y:p.y,noteWidth:p.width,noteHeight:p.height,railTop:b.minY,railHeight:b.maxY-b.minY+b.height,railWidth:view.width,compactX:p.x,compactY:p.y-b.minY,compactDocked:note.docked,dragging:false,panelBodyHeight:Math.max(0,p.height-137),panelTextHeight:Math.max(48,p.height-182),panelMaxY:noteBounds(view,true).maxY,resizeLimits:noteResizeLimits(view,p.x,p.y,p.width)};},
    sync(){if(!this.data.visible||state(this).changingPanel)return;if(state(this).drag||state(this).settling||state(this).panelDragging||state(this).panelSizing)this.setData({note:floatingNoteState()});else this.setData(this.geometry());},
    fit(){this.sync();this.fitDialog();},
    keyboardChanged(height:number){if(state(this).disposed||!this.data.visible||(!height&&!state(this).keyboardHeight))return;state(this).keyboardHeight=Math.max(0,Number.isFinite(height)?height:0);state(this).view=undefined;this.setData({keyboardOpen:height>0});this.fit();},
    fitDialog(){const d=this.data.dialog;if(!d)return;const v=this.viewport(),keyboard=v.keyboard||0,keyboardOpen=state(this).keyboardHeight>0,safe=keyboardOpen?0:windowSafeInsets(wx.getWindowInfo()).bottom,measure=++state(this).measure,tight=d.editable&&keyboardOpen&&v.height-v.top-keyboard<180,top=tight?8+windowHeader(wx.getWindowInfo(),null).status:v.top+8,room=Math.max(0,v.height-top-Math.max(keyboard,d.kind==='sheet'?0:safe)-12),available=d.kind==='sheet'?Math.min(room,Math.max(200,Math.floor(v.height*.52))):room,compact=available<300;
      this.setData({dialogTop:top+available/2,dialogBottom:keyboard,dialogSafe:keyboard?0:safe,dialogMaxHeight:available,dialogCompact:compact,dialogKeyboardCompact:tight,dialogBodyHeight:this.data.dialogReady?this.data.dialogBodyHeight:Math.min(160,Math.max(0,available-(tight?68:compact?128:174)-(d.kind==='sheet'?24:0)))},()=>{const q=this.createSelectorQuery?.();if(!q)return;q.select('.dialog-heading').boundingClientRect();q.select(d.kind==='sheet'?'.dialog-sheet-cancel':'.dialog-actions').boundingClientRect();q.select('.dialog-body-content').boundingClientRect();q.exec((rows:any[])=>{if(this.data.dialog?.id!==d.id||measure!==state(this).measure)return;if(!rows?.[0]||!rows[2]){this.setData({dialogReady:true});return;}const padding=tight?24:d.kind==='sheet'?(compact?52:66)+(keyboard?0:safe):compact?40:74;this.setData({dialogReady:true,dialogBodyHeight:Math.max(0,Math.min(rows[2].height,available-rows[0].height-(rows[1]?.height||0)-padding))});});});
    },
    stopDrag(){resetSheetDrag(this);const s=state(this);clearTimeout(s.foldTimer||0);if(this.data.foldStyle&&!s.disposed)this.setData({foldStyle:''});s.drag=null;s.settling=false;s.panelDragging=false;s.panelSizing=false;},
    sheetStart(event:WechatMiniprogram.TouchEvent){if(!this.currentDialog(event)||this.data.dialog?.kind!=='sheet')return;beginSheetDrag(this,event);},sheetMove(event:WechatMiniprogram.TouchEvent){if(!this.currentDialog(event))return;moveSheetDrag(this,event);},sheetEnd(event?:WechatMiniprogram.TouchEvent){if(!this.currentDialog(event))return;endSheetDrag(this);},sheetCancel(){resetSheetDrag(this);},
    noteFocus(event:WechatMiniprogram.CustomEvent){
      this.viewportFocus();
      const memoTarget=event.currentTarget.dataset.target;
      if(memoTarget==='memo-title-field'||memoTarget==='memo-body-field')this.setData({memoTarget});
    },
    noteBlur(event:WechatMiniprogram.CustomEvent){
      if(this.data.memoTarget!==event.currentTarget.dataset.target)return;
      this.viewportBlur();this.setData({memoTarget:''});
    },
    viewportFocus(){const s=state(this);s.keyboardViewport.focus(wx.getWindowInfo());s.view=undefined;},viewportBlur(){state(this).keyboardViewport.blur();},
    noop(){},dialogInput(event:WechatMiniprogram.CustomEvent<{value:string}>){if(!this.currentDialog(event))return;this.setData({dialogValue:event.detail.value});},
    cancelDialog(event?:WechatMiniprogram.CustomEvent){if(!this.currentDialog(event))return;const d=this.data.dialog;if(!d)return;
      if(d.kind!=='sheet'){if(d.showCancel)state(this).dialogs?.respond(d.id,null);return;}
      this.setData({sheetLeaving:true,sheetDragStyle:''});
      state(this).sheetTimer=setTimeout(()=>{
        if(!state(this).disposed&&this.data.visible&&this.data.dialog?.id===d.id)state(this).dialogs?.respond(d.id,null);
      },175);},
    confirmDialog(event?:WechatMiniprogram.CustomEvent<{value:string}>){if(!this.currentDialog(event))return;const d=this.data.dialog;if(d)state(this).dialogs?.respond(d.id,d.editable?(event?.detail?.value??this.data.dialogValue):'');},
    chooseDialog(event:WechatMiniprogram.TouchEvent){if(!this.currentDialog(event))return;const value=Number(event.currentTarget.dataset.index);if(this.data.dialog&&Number.isInteger(value)&&value>=0&&value<this.data.dialog.options.length)state(this).dialogs?.respond(this.data.dialog.id,value);},
    expand(){if(!this.noteControl(false))return;if(Date.now()<state(this).suppress||!floatingNoteState().enabled)return;const s=state(this);clearTimeout(s.foldTimer||0);s.changingPanel=true;
      try{expandFloatingNote(true);}finally{s.changingPanel=false;}
      this.setData({...this.geometry(),foldStyle:''});},
    collapse(){if(!this.noteControl(true))return;const {x,y,noteWidth:w,noteHeight:h}=this.data;
      const s=state(this);s.changingPanel=true;
      try{if(!expandFloatingNote(false)){this.setData({note:floatingNoteState()});return;}}
      finally{s.changingPanel=false;}
      const g=this.geometry();
      const foldStyle='left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px;--fold-x:'+(g.x+24-x-w/2)+'px;--fold-y:'+(g.y+24-y-h/2)+'px';
      this.setData({...g,foldStyle});
      clearTimeout(state(this).foldTimer||0);
      state(this).foldTimer=setTimeout(()=>{if(!state(this).disposed)this.setData({foldStyle:''});},210);},
    inputTitle(event:WechatMiniprogram.CustomEvent<{value:string}>){if(!this.noteControl(true))return;editFloatingTitle(event.detail.value);},
    beginPanelResize(){if(!this.noteControl(true))return;state(this).panelSizing=true;},
    finishPanelResize(point:Point&NoteSize){const s=state(this);if(!this.noteControl(true)||!s.panelSizing)return;s.panelSizing=false;s.settling=true;resizeFloatingNote(this.viewport(),point);s.settling=false;this.setData({sizeReset:this.data.sizeReset+1,...this.geometry()});},
    cancelPanelResize(){state(this).panelSizing=false;this.setData({sizeReset:this.data.sizeReset+1});this.fit();},
    beginPanelDrag(){if(!this.noteControl(true))return;state(this).panelDragging=true;},
    finishPanelDrag(point:Point){const s=state(this);if(!this.noteControl(true)||!s.panelDragging)return;const view=this.viewport(),side=dockNote(view,{x:this.data.x,y:this.data.y},point,0,true);s.panelDragging=false;s.settling=true;if(side){const b=noteBounds(view,false);dockFloatingNote(side,(point.y-b.minY)/Math.max(1,b.maxY-b.minY));}else{const p=placeNote(view,true,point.x,point.y);moveFloatingNote((p.x+p.width/2)/view.width,(p.y+p.height/2)/view.height);}s.settling=false;this.setData({panelReset:this.data.panelReset+1,...this.geometry()});},
    cancelPanelDrag(){state(this).panelDragging=false;this.setData({panelReset:this.data.panelReset+1});this.fit();},
    inputNote(event:WechatMiniprogram.CustomEvent<{value:string}>){if(!this.noteControl(true))return;editFloatingNote(event.detail.value);},
    saveNote(){if(!this.noteControl(true))return;newFloatingNote();},saveCopy(){if(!this.noteControl(true))return;copyFloatingNote();},
    history(){if(!this.noteControl(true))return;if(!flushFloatingNote())return;expandFloatingNote(false);if(typeof getCurrentPages==='function'&&getCurrentPages()[getCurrentPages().length-1]?.route==='field/notes/index')return;wx.navigateTo({url:'/field/notes/index',fail:()=>{expandFloatingNote(true);}});},
    dragStart(event:WechatMiniprogram.TouchEvent){if(!this.noteControl(false))return;const touch=event.touches[0];if(!touch||event.touches.length!==1)return;this.stopDrag();state(this).suppress=0;state(this).drag={x:touch.clientX,y:touch.clientY,left:this.data.x,top:this.data.y,at:Date.now(),moved:false,view:this.viewport(),point:{x:this.data.x,y:this.data.y}};},
    compactMove(event:WechatMiniprogram.CustomEvent<{x:number;y:number;source:string}>){
      const d=state(this).drag;if(!this.noteControl(false)||!d||!String(event.detail.source).startsWith('touch'))return;
      d.point={x:event.detail.x,y:event.detail.y+this.data.railTop};
      if(!d.moved&&Math.hypot(d.point.x-d.left,d.point.y-d.top)>10){d.moved=true;this.setData({compactDocked:false,dragging:true});}
      // Native movable-view owns every position frame; no setData or layout read here.
    },
    dragEnd(event:WechatMiniprogram.TouchEvent){
      const s=state(this),d=s.drag;if(!this.noteControl(false)||!d)return;
      const touch=event.changedTouches[0],dx=touch?touch.clientX-d.x:0,dy=touch?touch.clientY-d.y:0;
      if(Math.hypot(dx,dy)>10)d.moved=true;
      s.drag=null;
      if(!d.moved)return;
      s.suppress=Date.now()+250;
      const expanded=this.data.note.expanded,p=placeNote(d.view,expanded,touch?d.left+dx:d.point.x,touch?d.top+dy:d.point.y),b=noteBounds(d.view,false),side=dockNote(d.view,{x:d.left,y:d.top},p,Date.now()-d.at,expanded);
      // First acknowledge the native position, then apply an optional edge snap on the next view tick.
      s.settling=true;this.setData({x:p.x,y:p.y,compactX:p.x,compactY:p.y-b.minY,dragging:false});
      if(side)dockFloatingNote(side,(p.y-b.minY)/Math.max(1,b.maxY-b.minY));else moveFloatingNote((p.x+p.width/2)/d.view.width,(p.y+p.height/2)/d.view.height);
      const settle=()=>{if(!s.settling)return;s.settling=false;if(this.data.visible)this.fit();};if(wx.nextTick)wx.nextTick(settle);else settle();
    },
    dragCancel(){this.stopDrag();this.setData({dragging:false});this.fit();}
  }
});
