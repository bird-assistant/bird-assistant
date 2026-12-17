import {nativeOperation} from '../../services/native-deadline';
import {persistImage} from '../../services/media';
import {validatePickedMedia} from '../../services/media-import';
import {localRepository,isSampleObservation} from '../../services/repository';

function local(path:string,picking=false){
 if(!path||/[\\?#%\u0000-\u001f]/.test(path)||path.split('/').some(x=>x==='..'||x==='.'))return false;
 if(picking&&/^(?:wxfile:\/\/tmp(?:\/|_)|https?:\/\/tmp\/)[^/]/.test(path))return true;
 return !!(wx.env?.USER_DATA_PATH&&path.startsWith(wx.env.USER_DATA_PATH+'/'))||/^(?:wxfile:\/\/(?:store|usr)(?:\/|_)|https?:\/\/(?:store|usr)\/)[^/]/.test(path);
}

export async function selectNoteVideo(current:()=>boolean){
 const picked=await nativeOperation<WechatMiniprogram.ChooseMediaSuccessCallbackResult>((success,fail)=>
  wx.chooseMedia({count:1,mediaType:['video'],sourceType:['album'],sizeType:['original'],success,fail}),'没有取得视频。','note-video');
 if(!current())return '';
 const file=picked?.tempFiles?.[0];
 if(!file||!local(file.tempFilePath,true)||file.fileType&&file.fileType!=='video')throw Error('请选择一段本机视频。');
 await validatePickedMedia({path:file.tempFilePath,kind:'video'});
 if(!current())return '';
 const path=await persistImage(file.tempFilePath);
 if(!local(path))throw Error('视频尚未保存在本机，请重新选择。');
 return path;
}

export function addNoteObservation(path:string){
 if(!local(path))throw Error('无法读取本机视频。');
 const repo=localRepository();
 return repo.list().find(o=>o.imagePath===path&&o.mediaKind==='video'&&!isSampleObservation(o))
  ||repo.save({source:'album',imagePath:path,mediaKind:'video',mediaName:'随手记视频',birdName:'待鉴定',notes:''});
}

export async function playNoteVideo(id:string){
 const o=localRepository().list().find(o=>o.id===id&&o.mediaKind==='video'&&!isSampleObservation(o));
 if(!o||!local(o.imagePath))throw Error('关联视频已移除，可重新关联。');
 await nativeOperation<void>((success,fail)=>wx.previewMedia({sources:[{url:o.imagePath,type:'video'}],
  current:0,showmenu:false,success:()=>success(),fail}),'视频暂时无法播放。','note-preview');
}
