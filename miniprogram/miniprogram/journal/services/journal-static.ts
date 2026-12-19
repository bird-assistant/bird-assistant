import type {JournalDocument} from '../../services/journal-model';
import {showAppModal} from '../../services/app-dialogs';
export function hasJournalClips(d:JournalDocument){return [d,...(d.pages||[])].some(page=>page.elements.some(e=>e.type==='audio'||e.type==='video'));}
/** A static export is a deliberate alternative to a complete playable book file. */
export async function confirmStaticMedia(d:JournalDocument){
 if(!hasJournalClips(d))return true;
 const result=await showAppModal({title:'生成静态成品？',content:'PNG、PDF 和帖子图片不支持播放音视频，如需保留可发送「整本只读文件」。',confirmText:'生成静态成品',cancelText:'返回'});return result.confirm;
}
