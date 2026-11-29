/** Space belongs to the viewfinder first; the shutter stays outside scrolling tools. */
export function captureWorkspace(width:number,height:number){
  const w=Math.max(0,width),h=Math.max(0,height),captureSplit=w>=760&&h>=300;
  const captureToolsWidth=captureSplit?Math.round(w>=1000?Math.min(440,w/3):w/2):w;
  const capturePanelHeight=captureSplit?h:Math.min(h,320,Math.max(h<300?144:180,h*.44));
  const captureFooterHeight=h<380?84:108;
  return {captureSplit,captureToolsWidth,capturePanelHeight,captureFooterHeight,
    cameraPaneWidth:captureSplit?w-captureToolsWidth:w,cameraPaneHeight:captureSplit?h:Math.max(0,h-capturePanelHeight),
    captureToolsHeight:Math.max(0,capturePanelHeight-captureFooterHeight),zoomWidth:Math.max(80,captureToolsWidth-32)};
}
