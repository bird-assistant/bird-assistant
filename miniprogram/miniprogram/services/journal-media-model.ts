/** Media is explicit content; previews never autoplay or silently discard its original bytes. */
export type JournalClip={version:1;duration:number;start:number;end:number;loop:boolean;muted:boolean;title:string;format:'mp4'|'mov'|'mp3'|'m4a'|'aac'|'wav'|'ogg';poster?:string;posterPersisted?:boolean};
export const mediaElement=(type:string)=>type==='audio'||type==='video';
export function validJournalClip(type:string,value:unknown):value is JournalClip{
 if(!mediaElement(type))return value==null;
 const c=value as JournalClip|undefined,maximum=type==='video'?60:300;
 return !!c&&c.version===1&&Number.isFinite(c.duration)&&c.duration>0&&c.duration<=maximum&&Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end<=c.duration+.05&&c.end-c.start>=.25&&typeof c.loop==='boolean'&&typeof c.muted==='boolean'&&typeof c.title==='string'&&c.title.length<=120&&(type==='video'?['mp4','mov']:['mp3','m4a','aac','wav','ogg','mp4']).includes(c.format)&&(c.poster==null||typeof c.poster==='string'&&c.poster.length<=2000)&&(c.posterPersisted==null||typeof c.posterPersisted==='boolean');
}
export function clipDuration(seconds:number){const n=Math.max(0,Math.round(seconds));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
export function clipLabel(type:string,clip:JournalClip){return (type==='video'?'视频':'音频')+' · '+clipDuration(clip.end-clip.start);}
export function cleanJournalClip(type:string,clip:JournalClip):JournalClip{
 if(!validJournalClip(type,clip))throw Error('音视频片段格式无效，原稿仍保留。');
 return {version:1,duration:clip.duration,start:clip.start,end:clip.end,loop:clip.loop,muted:clip.muted,title:clip.title,format:clip.format,...(clip.poster?{poster:clip.poster,posterPersisted:!!clip.posterPersisted}:{})};
}
