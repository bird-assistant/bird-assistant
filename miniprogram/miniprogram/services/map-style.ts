/** Maintainer-supplied Tencent personalized styles. IDs are scoped to this key, not universal themes. */
export const mapStyle:{subkey:string;light:number;dark:number|null}={subkey:'',light:1,dark:null};
export type MapStyleConfiguration=typeof mapStyle;
/** No guessed style number: a missing/rejected style keeps the native default map usable. */
export function resolveMapStyle(theme:string,rejected=false,configuration:MapStyleConfiguration=mapStyle){
 const key=typeof configuration.subkey==='string'?configuration.subkey.trim():'',style=theme==='dark'?configuration.dark:configuration.light;
 const configured=!!key&&key.length<=200&&Number.isSafeInteger(style)&&Number(style)>0;
 return {layerStyle:!rejected&&configured?Number(style):1,darkRequested:theme==='dark'&&configured&&!rejected,configured:configured&&!rejected};
}
export function mapPalette(theme='light'){
 return theme==='dark'?{publicFill:'#abd5bb',privateFill:'#9ecedb',count:'#112e25',outline:'#284e40',callout:'#20382e',calloutInk:'#e4eee5',ripple:'#a7d2b5',privateRipple:'#9ecedb',density:['#a3d6b13d','#8dcca65c','#6ebb9180','#43a877b3'],densityStroke:'#b2e2bd99'}:{publicFill:'#285b49',privateFill:'#467f88',count:'#ffffff',outline:'#fffef9',callout:'#fffef9',calloutInk:'#285b49',ripple:'#477e65',privateRipple:'#467f88',density:['#9cc5aa50','#69a88166','#397e5d80','#185a4099'],densityStroke:'#2c6c4a66'};
}
export const mapIconVariant=(visibility:string,theme:string)=>(visibility==='private'?'private':'public')+(theme==='dark'?'-dark':'');
