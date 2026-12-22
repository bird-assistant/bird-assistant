import {EditorViewport} from './editor-viewport';
import {layout,windowSafeInsets} from './layout';

const viewports=new WeakMap<object,EditorViewport>();
function viewport(host:object){let value=viewports.get(host);if(!value){value=new EditorViewport();viewports.set(host,value);}return value;}

/** Focus tracks the legacy fallback; current screenTop geometry is order independent. */
export const keyboardLayoutMethods={
  viewportFocus(){viewport(this).focus(wx.getWindowInfo());},
  viewportBlur(){viewport(this).blur();},
  viewportReset(){viewports.delete(this);focused.delete(this);pendingBlur.delete(this);}
};

/** Fixed pages own avoidance; their inputs must use adjust-position=false too. */
export function keyboardBodyHeight(host:object,keyboard:number){
  const w=wx.getWindowInfo(),k=Number.isFinite(keyboard)?Math.max(0,keyboard):0;
  const visible=viewport(host).keyboardChanged(k,w);
  return Math.max(0,visible-layout(true).headerHeight-(k?0:windowSafeInsets(w).bottom));
}

// Fixed, scrollable forms own keyboard avoidance. Keep drawing the scrollport
// under overlay keyboards and reserve only the part not clipped by the OS.
type FormHost={
  _active:boolean;data:{keyboard:number;focusTarget:string};
  viewportFocus():void;viewportBlur():void;resize():void;
  setData(values:{keyboard?:number;focusTarget?:string}):void;
};
type FieldEvent=WechatMiniprogram.CustomEvent<{height?:number}>;
const focused=new WeakMap<object,string>();
const pendingBlur=new WeakMap<object,object>();
export function formGeometry(host:FormHost){
  const keyboard=host.data.keyboard,height=keyboardBodyHeight(host,keyboard);
  const overlap=keyboard?Math.max(0,layout(true).height-height):0;
  return {height,overlap,focusTarget:keyboard?focused.get(host)||'':''};
}
export function formKeyboard(host:FormHost,event:FieldEvent){
  const key=event.currentTarget?.dataset?.key,h=event.detail.height;
  if(!host._active||typeof h!=='number'||!Number.isFinite(h)||h<0)return;
  if(key&&focused.get(host)!=='field-'+key)return;
  host.setData({keyboard:h});host.resize();
}
export const formFields={
  focusForm(this:FormHost,event:FieldEvent){
    if(!this._active)return;
    const id='field-'+event.currentTarget.dataset.key;
    pendingBlur.delete(this);this.viewportFocus();focused.set(this,id);
    if((event.detail.height||0)>0)formKeyboard(this,event);
    else if(this.data.keyboard)this.setData({focusTarget:id});
  },
  blurForm(this:FormHost,event:FieldEvent){
    if(focused.get(this)!=='field-'+event.currentTarget.dataset.key)return;
    focused.delete(this);
    // A direct field change may fire blur first with no new height event.
    // Invalidate callbacks on focus, page reset, or a newer blur.
    const token={};pendingBlur.set(this,token);
    setTimeout(()=>{
      if(pendingBlur.get(this)!==token)return;
      pendingBlur.delete(this);this.viewportBlur();
      if(this._active){this.setData({keyboard:0,focusTarget:''});this.resize();}
    },100);
  }
};
