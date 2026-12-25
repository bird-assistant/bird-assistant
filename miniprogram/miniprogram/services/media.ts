import {userRoot} from './local-space';
import {acceptPickedMedia} from './media-import';
import {isJournalQuotaError,withJournalQuotaRecovery} from './journal-output-storage';
import {nativeOperation,nativeDeadline} from './native-deadline';
export class MediaError extends Error {
  constructor(message: string, readonly detail: { errMsg: string; errno?: number }) { super(message); this.name = 'MediaError'; }
}

export async function choosePhoto(sourceType: Array<'album' | 'camera'>): Promise<string | null> {
  let result:WechatMiniprogram.ChooseImageSuccessCallbackResult;
  try{result=await nativeOperation<WechatMiniprogram.ChooseImageSuccessCallbackResult>((success,fail)=>wx.chooseImage({count:1,sizeType:['original'],sourceType,success,fail}),'图片选择未完成，请重试','photo-picker');}
  catch(error){if(/cancel/i.test(String((error as {errMsg?:string})?.errMsg||'')))return null;if(error&&typeof (error as {errMsg?:string}).errMsg==='string')throw new MediaError('图片选择失败，请重试。',error as WechatMiniprogram.GeneralCallbackResult);throw error;}
  const path=result.tempFilePaths[0];if(!path)throw new MediaError('没有读取到图片，请重新选择。',{errMsg:'empty photo selection'});
  return (await acceptPickedMedia([{path,kind:'photo'}]))[0]?.path||null;
}

export function persistImage(tempFilePath: string): Promise<string> {
  // Direct canvas exports already reside in the durable app data directory.
  if(userRoot()&&tempFilePath.startsWith(userRoot()+'/canvas-'))return Promise.resolve(tempFilePath);
  return withJournalQuotaRecovery(()=>nativeDeadline<string>((resolve, reject) => {
    return wx.getFileSystemManager().saveFile({
      tempFilePath,
      ...(userRoot()&&userRoot()!==wx.env.USER_DATA_PATH?{filePath:userRoot()+'/asset-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+(/\.[a-z0-9]{1,6}$/i.exec(tempFilePath)?.[0]||'.jpg')}:{}),
      success: result => resolve(result.savedFilePath),
      fail: reject
    });
  },12000,'素材保存超时，请检查可用空间后重试','media-save'),[tempFilePath]).catch(error=>{throw new MediaError('素材保存失败，请检查存储空间。',error as WechatMiniprogram.GeneralCallbackResult);});
}

export function errorText(error: unknown): string {
  // Raw platform errors can contain URLs, draft text or file paths.
  const quota=isJournalQuotaError(error);
  const message=error instanceof Error?error.message:'';
  const category=quota?'storage-full':/已有草稿未覆盖|手帐资料读取失败/.test(message)?'draft-protected':
    /offline|network|网络/i.test(message)?'network':'operation';
  console.warn('[Bird Assistant] operation failed',{category});
  if(quota)return '存储空间不足，请清理缓存后重试。';
  return error instanceof Error ? error.message : '操作失败。';
}
