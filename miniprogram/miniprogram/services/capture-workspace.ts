/** Natural content grows one tools viewport; the shutter stays outside its scroll path. */
export interface CaptureMeasurements {tools:number;footer:number;}
export function captureWorkspace(width:number,height:number,measured?:CaptureMeasurements){
  const w=Math.max(0,Number.isFinite(width)?width:0),h=Math.max(0,Number.isFinite(height)?height:0),captureSplit=w>=760&&h>=180;
  const captureToolsWidth=captureSplit?Math.round(w>=1000?Math.min(440,w/3):w/2):w;
  const cameraTiny=!captureSplit&&h<280,maxPanel=captureSplit?h:Math.max(0,h-(cameraTiny?50:h<380?72:132));
  const valid=measured&&Number.isFinite(measured.tools)&&measured.tools>=0&&Number.isFinite(measured.footer)&&measured.footer>0;
  const footer=valid?Math.ceil(measured.footer):cameraTiny?96:h<380?100:108;
  const wanted=valid?Math.ceil(measured.tools)+footer:Math.min(h,350,Math.max(144,h*.54));
  const capturePanelHeight=captureSplit?h:Math.min(maxPanel,Math.max(footer,wanted));
  const captureFooterHeight=Math.min(capturePanelHeight,footer),captureToolsHeight=Math.max(0,capturePanelHeight-captureFooterHeight);
  return {captureSplit,cameraTiny,captureToolsWidth,capturePanelHeight,captureFooterHeight,captureToolsHeight,
    captureScrollable:!!valid&&Math.ceil(measured.tools)>captureToolsHeight+1,
    cameraPaneWidth:captureSplit?w-captureToolsWidth:w,cameraPaneHeight:h,zoomWidth:Math.max(80,captureToolsWidth-32)};
}
