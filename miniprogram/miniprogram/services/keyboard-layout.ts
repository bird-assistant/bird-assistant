import {EditorViewport} from './editor-viewport';
import {layout,windowSafeInsets} from './layout';

const viewports=new WeakMap<object,EditorViewport>();
function viewport(host:object){let value=viewports.get(host);if(!value){value=new EditorViewport();viewports.set(host,value);}return value;}

/** Focus tracks the legacy fallback; current screenTop geometry is order independent. */
export const keyboardLayoutMethods={
  viewportFocus(){viewport(this).focus(wx.getWindowInfo());},
  viewportBlur(){viewport(this).blur();},
  viewportReset(){viewports.delete(this);}
};

/** Fixed pages own avoidance; their inputs must use adjust-position=false too. */
export function keyboardBodyHeight(host:object,keyboard:number){
  const w=wx.getWindowInfo(),k=Number.isFinite(keyboard)?Math.max(0,keyboard):0;
  const visible=viewport(host).keyboardChanged(k,w);
  return Math.max(0,visible-layout(true).headerHeight-(k?0:windowSafeInsets(w).bottom));
}
