/** Narrow windows keep the full viewfinder behind translucent tools; wide windows use adjacent panes. */
export function captureWorkspace(width:number,height:number){
  const w=Math.max(0,width),h=Math.max(0,height),captureSplit=w>=760&&h>=300;
  const captureToolsWidth=captureSplit?Math.round(w>=1000?Math.min(440,w/3):w/2):w;
  const cameraTiny=!captureSplit&&h<280;
  const capturePanelHeight=captureSplit?h:cameraTiny?Math.max(0,h-50):Math.min(h,350,Math.max(144,h*.54));
  const captureFooterHeight=Math.min(capturePanelHeight,cameraTiny?64:h<380?84:108);
  return {captureSplit,cameraTiny,captureToolsWidth,capturePanelHeight,captureFooterHeight,
    cameraPaneWidth:captureSplit?w-captureToolsWidth:w,cameraPaneHeight:h,
    captureToolsHeight:Math.max(0,capturePanelHeight-captureFooterHeight),zoomWidth:Math.max(80,captureToolsWidth-32)};
}
