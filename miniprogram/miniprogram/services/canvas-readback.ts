/** The browser simulator reads encoders repeatedly; native Canvas hosts may ignore this hint. */
export interface EncodedCameraFrame {image:ArrayBuffer;width:number;height:number;}
export function readbackContext(canvas:WechatMiniprogram.Canvas){try{return (canvas.getContext as (kind:'2d',options?:{willReadFrequently:boolean})=>WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D).call(canvas,'2d',{willReadFrequently:true});}catch{return canvas.getContext('2d');}}
