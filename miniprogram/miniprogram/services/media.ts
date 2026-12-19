import {acceptPickedMedia} from './media-import';
import {isJournalQuotaError,withJournalQuotaRecovery} from './journal-output-storage';
import {nativeOperation,nativeDeadline} from './native-deadline';
export class MediaError extends Error {
  constructor(message: string, readonly detail: { errMsg: string; errno?: number }) { super(message); this.name = 'MediaError'; }
}

export async function choosePhoto(sourceType: Array<'album' | 'camera'>): Promise<string | null> {
  let result:WechatMiniprogram.ChooseImageSuccessCallbackResult;
  try{result=await nativeOperation<WechatMiniprogram.ChooseImageSuccessCallbackResult>((success,fail)=>wx.chooseImage({count:1,sizeType:['original'],sourceType,success,fail}),'图片选择未完成，请重试','photo-picker');}
  catch(error){if(/cancel/i.test(String((error as {errMsg?:string})?.errMsg||'')))return null;if(error&&typeof (error as {errMsg?:string}).errMsg==='string')throw new MediaError('图片选择未完成，请重试或使用另一种输入。',error as WechatMiniprogram.GeneralCallbackResult);throw error;}
  const path=result.tempFilePaths[0];if(!path)throw new MediaError('没有读取到图片，请重新选择。',{errMsg:'empty photo selection'});
  return (await acceptPickedMedia([{path,kind:'photo'}]))[0]?.path||null;
}

export function persistImage(tempFilePath: string): Promise<string> {
  // Direct canvas exports already reside in the durable app data directory.
  if(wx.env?.USER_DATA_PATH&&tempFilePath.startsWith(wx.env.USER_DATA_PATH+'/canvas-'))return Promise.resolve(tempFilePath);
  return withJournalQuotaRecovery(()=>nativeDeadline<string>((resolve, reject) => {
    return wx.getFileSystemManager().saveFile({
      tempFilePath,
      success: result => resolve(result.savedFilePath),
      fail: reject
    });
  },12000,'素材保存超时，请检查可用空间后重试','media-save'),[tempFilePath]).catch(error=>{throw new MediaError('素材未能保存在本机。请检查可用空间后重试，当前输入仍保留。',error as WechatMiniprogram.GeneralCallbackResult);});
}

export function errorText(error: unknown): string {
  // Local diagnostics retain native errMsg/errno; nothing is uploaded or reported remotely.
  console.warn('[Bird Assistant] operation failed', error);
  if(isJournalQuotaError(error))return '本机文件空间不足。请保留当前页面，先备份或清理缓存，再重试保存。';
  return error instanceof Error ? error.message : '操作未完成，当前内容仍保留。';
}
