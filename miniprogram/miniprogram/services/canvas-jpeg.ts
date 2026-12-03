import {nativeDeadline} from './native-deadline';
import {verifyCapture} from './canvas-png';
import {discardJournalOutput,retainJournalOutput,withJournalQuotaRecovery} from './journal-output-storage';
let sequence=0;
/** SOF frame dimensions, checked before a JPEG can enter a PDF. */
export function jpegDimensions(bytes:Uint8Array){
  if(bytes.length<4||bytes[0]!==255||bytes[1]!==216)throw new Error('一页成品图无法读取，整本导出未完成。');
  let i=2;while(i+3<bytes.length){
    if(bytes[i++]!==255)throw new Error('成品图格式不完整。');while(bytes[i]===255)i++;const marker=bytes[i++];
    if(marker===217||marker===218)break;if(marker===1||(marker>=208&&marker<=215))continue;
    const length=(bytes[i]<<8)|bytes[i+1];if(length<2||i+length>bytes.length)break;
    if([192,193,194].includes(marker)){const height=(bytes[i+3]<<8)|bytes[i+4],width=(bytes[i+5]<<8)|bytes[i+6],components=bytes[i+7];if(length>=8&&width>0&&height>0&&components===3)return {width,height};break;}i+=length;
  }
  throw new Error('成品图尺寸无法校验，整本导出未完成。');
}
export async function exportCanvasJpeg(canvas:WechatMiniprogram.Canvas){
  let native='';
  try{
    native=await withJournalQuotaRecovery(()=>nativeDeadline<string>((resolve,reject)=>wx.canvasToTempFilePath({canvas,width:canvas.width,height:canvas.height,destWidth:canvas.width,destHeight:canvas.height,fileType:'jpg',quality:.94,success:r=>resolve(r.tempFilePath),fail:reject}),15000,'这一页导出超时，手帐原件仍保留。','book-page-export'));
    retainJournalOutput(native);await verifyCapture(native,canvas.width,canvas.height);return native;
  }catch(error){
    if(native)discardJournalOutput(native);
    if(typeof canvas.toDataURL!=='function'||typeof wx.base64ToArrayBuffer!=='function')throw error;
    const data=canvas.toDataURL('image/jpeg',.94);if(!data.startsWith('data:image/jpeg;base64,'))throw error;
    const encoded=data.slice(23),size=jpegDimensions(new Uint8Array(wx.base64ToArrayBuffer(encoded)));
    if(size.width<canvas.width||size.height<canvas.height)throw new Error('这一页成品图像素不足，请重新编译后重试。');
    const path=retainJournalOutput(wx.env.USER_DATA_PATH+'/canvas-'+Date.now().toString(36)+'-jpg'+(++sequence).toString(36)+'.jpg');
    try{await withJournalQuotaRecovery(()=>nativeDeadline<void>((resolve,reject)=>wx.getFileSystemManager().writeFile({filePath:path,data:encoded,encoding:'base64',success:()=>resolve(),fail:reject}),12000,'这一页保存超时，原件仍保留。','book-page-save'),[path]);return path;}
    catch(failure){discardJournalOutput(path);throw failure;}
  }
}
