import {userRoot} from '../../services/local-space';
import {jpegDimensions} from '../../services/jpeg-dimensions';
export {jpegDimensions} from '../../services/jpeg-dimensions';
import {nativeDeadline} from '../../services/native-deadline';
import {verifyCapture} from '../../services/canvas-png';
import {discardJournalOutput,retainJournalOutput,withJournalQuotaRecovery} from '../../services/journal-output-storage';
let sequence=0;
export async function exportCanvasJpeg(canvas:WechatMiniprogram.Canvas){
  let native='';
  try{
    native=await withJournalQuotaRecovery(()=>nativeDeadline<string>((resolve,reject)=>wx.canvasToTempFilePath({canvas,width:canvas.width,height:canvas.height,destWidth:canvas.width,destHeight:canvas.height,fileType:'jpg',quality:.94,success:r=>resolve(r.tempFilePath),fail:reject}),15000,'该页导出超时。','book-page-export'));
    retainJournalOutput(native);await verifyCapture(native,canvas.width,canvas.height);return native;
  }catch(error){
    if(native)discardJournalOutput(native);
    if(typeof canvas.toDataURL!=='function'||typeof wx.base64ToArrayBuffer!=='function')throw error;
    const data=canvas.toDataURL('image/jpeg',.94);if(!data.startsWith('data:image/jpeg;base64,'))throw error;
    const encoded=data.slice(23),size=jpegDimensions(new Uint8Array(wx.base64ToArrayBuffer(encoded)));
    if(size.width<canvas.width||size.height<canvas.height)throw new Error('该页图片清晰度不足，请重试。');
    const path=retainJournalOutput(userRoot()+'/canvas-'+Date.now().toString(36)+'-jpg'+(++sequence).toString(36)+'.jpg');
    try{await withJournalQuotaRecovery(()=>nativeDeadline<void>((resolve,reject)=>wx.getFileSystemManager().writeFile({filePath:path,data:encoded,encoding:'base64',success:()=>resolve(),fail:reject}),12000,'该页保存超时。','book-page-save'),[path]);return path;}
    catch(failure){discardJournalOutput(path);throw failure;}
  }
}
