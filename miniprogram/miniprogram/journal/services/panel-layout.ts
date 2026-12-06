import {layout} from '../../services/layout';
/** A journal overlay fits the real header, bottom safe area and currently usable window. */
export function journalPanelLayout(maximum:number,normal=90,small=64){
 const w=wx.getWindowInfo(),l=layout(true),safe=Math.max(0,w.screenHeight-(w.safeArea?.bottom||w.screenHeight)),top=l.headerHeight+8,compact=w.windowHeight<450,panelHeight=Math.max(0,Math.min(maximum,w.windowHeight-top-safe-12));
 return {top,panelHeight,bodyHeight:Math.max(0,panelHeight-(compact?small:normal)),compact};
}
