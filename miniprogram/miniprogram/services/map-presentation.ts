import {mapPalette} from './map-style';
/** Window coordinates only; the paper/map data never depend on a phone brand. */
export function mapToolbarHeight(tiny:boolean,compact:boolean,expanded=false){
  return tiny?(expanded?90:52):compact?(expanded?104:60):104;
}
export function mapPanes(width:number,height:number,expanded=false){
  const fieldHeight=Math.max(0,Math.floor(height)),wide=width>=680&&fieldHeight>=320,compact=!wide&&fieldHeight<420,tiny=fieldHeight<260,short=fieldHeight<520;
  const toolbarHeight=mapToolbarHeight(tiny,compact,expanded),mapHeight=fieldHeight;
  const dockHeight=Math.min(fieldHeight,compact?(fieldHeight<300?44:64):186),creditReserve=0;
  // Overlays never resize the native surface. Fold ratios describe the overlay, not a blank rail.
  const nativeHeight=fieldHeight,nativeLeft=0,nativeWidth=width;
  const drawerWidth=wide?Math.round(width/(width>=1000?3:2)):width;
  const sheetHeight=tiny?Math.max(0,fieldHeight-54):wide?Math.max(0,fieldHeight-16):Math.min(340,Math.floor(fieldHeight*.46));
  const sheetHeaderHeight=Math.min(compact?64:88,sheetHeight);
  return {fieldHeight,toolbarHeight,mapHeight,nativeHeight,nativeLeft,nativeWidth,dockHeight,sheetHeight,sheetHeaderHeight,creditReserve,compact,tiny,short,
    searchHeight:Math.max(0,Math.min(132,mapHeight-toolbarHeight-80)),
    drawerWidth,listHeight:Math.max(0,sheetHeight-sheetHeaderHeight),wide};
}

/** Center a located point in the uncovered map, not underneath a search/result panel. */
export function mapCenterOffset(width:number,height:number,top:number,bottom:number,right=0):number[]{
  if(width<=0||height<=0)return [.5,.5];
  return [Math.max(.25,Math.min(.75,(width-right)/width/2)),Math.max(.25,Math.min(.75,(top+Math.max(top,height-bottom))/height/2))];
}
/** Exactly one to three 44px options; additional matches scroll. */
export function speciesResultsHeight(count:number,more:boolean,available:number,row=44){return Math.min(Math.max(0,available),row*Math.min(3,Math.max(0,count)+(more?1:0)));}
export function speciesResultsSpace(height:number,toolbar:number,tiny:boolean){
  // Match the 44px close target and leave the raised centre tab clear.
  const space=Math.max(0,height-toolbar-(tiny?12:24)-44-26);
  return space<44?space:Math.floor(space/44)*44;
}
export const INDIVIDUAL_PIN_ZOOM=16;
export function clusterMarker(group:{latitude:number;longitude:number;count:number},index:number,_zoom=4,theme='light'){
  const palette=mapPalette(theme);
  return {id:index+1,latitude:group.latitude,longitude:group.longitude,
    iconPath:'/assets/icons/map-cluster.png',width:40,height:40,anchor:{x:.5,y:.5},
    callout:{content:group.count+' 条',display:'BYCLICK' as const,padding:6,borderRadius:10,color:palette.calloutInk,bgColor:palette.callout}};
}

/** Short result drawers use only the space their rows need. */
export function recordPane(maximum:number,header:number,count:number,more:boolean,loading=false){
  const body=Math.min(Math.max(0,maximum-header),Math.max(64,count*74+(more?64:48)+(loading?30:0)));
  return {sheetHeight:header+body,listHeight:body};
}
