import {FieldNote,noteTitle} from './field-notes';
import {getCanvas,exportCanvas} from './canvas';
import {sessionRevision} from './community';
import {beijingDateTime} from './observation-context';
let forward:{title:string;body:string;revision:number}|null=null;
/** Sharing is an explicit text snapshot; private coordinates and linked observations stay private. */
export function noteShareText(note:FieldNote){return [note.title||noteTitle(note.body)||'随手记',note.body,note.tags.map(t=>'#'+t).join(' ')].filter(Boolean).join('\n\n');}
export function queueNoteForward(note:FieldNote){const body=noteShareText(note);if(body.length>2000)throw Error('笔记较长，请分享图片或复制完整文字。');forward={title:note.title||noteTitle(note.body)||'随手记',body,revision:sessionRevision()};}
export function queueTextForward(title:string,body:string){if(!title.trim()||title.length>120||!body.trim()||body.length>2000)throw Error('分享文字过长或为空，请调整后重试。');forward={title,body,revision:sessionRevision()};}
export function takeNoteForward(){const value=forward;forward=null;return value?.revision===sessionRevision()?value:null;}
export function clearNoteForward(){forward=null;}
function lines(text:string,width:number,measure:(s:string)=>number){const out:string[]=[];for(const para of text.split('\n')){let line='';for(const c of Array.from(para)){if(line&&measure(line+c)>width){out.push(line);line=c;}else line+=c;}out.push(line);}return out;}
export async function noteShareImage(page:WechatMiniprogram.Page.TrivialInstance,note:FieldNote){
 const canvas=await getCanvas(page,'#note-share-canvas',720,100),ctx=canvas.getContext('2d');ctx.font='28px sans-serif';const body=lines(note.body,608,s=>ctx.measureText(s).width);if(body.length>42)throw Error('笔记超过单张分享卡长度，请复制完整文字分享。');
 ctx.font='bold 32px sans-serif';const title=lines(note.title||noteTitle(note.body)||'随手记',608,s=>ctx.measureText(s).width),bodyTop=150+title.length*42;
 const height=Math.max(520,bodyTop+body.length*44+90);canvas.height=height;ctx.fillStyle='#fafbf5';ctx.fillRect(0,0,720,height);ctx.fillStyle='#285b49';ctx.font='22px sans-serif';ctx.fillText('FIELD MEMOS / 羽迹',56,65);ctx.font='bold 32px sans-serif';title.forEach((line,i)=>ctx.fillText(line,56,121+i*42));ctx.font='28px sans-serif';body.forEach((line,i)=>ctx.fillText(line,56,bodyTop+i*44));ctx.fillStyle='#657961';ctx.font='20px sans-serif';ctx.fillText('修改于 '+beijingDateTime(note.updatedAt),56,height-44);return exportCanvas(canvas);
}

let bookForward:{id:string;title:string;revision:number}|null=null;
export function queueBookForward(id:string,title:string){if(!/^book_[0-9a-f]{32}$/.test(id)||typeof title!=='string'||title.length>1000)throw Error('共享手帐信息无效。');bookForward={id,title,revision:sessionRevision()};}
export function takeBookForward(){const value=bookForward;bookForward=null;return value?.revision===sessionRevision()?value:null;}
