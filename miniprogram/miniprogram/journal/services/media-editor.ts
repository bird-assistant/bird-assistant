import {JournalDocument,JournalElement,Snapshot} from '../../services/journal-model';
import {journalPageId,journalPages} from '../../services/journal-book';
import {mediaElement,validJournalClip,clipLabel} from '../../services/journal-media-model';
import {pickJournalMedia} from './media-import';

type Host={data:{doc:JournalDocument|null;view:string;busy:boolean;exporting:boolean;selectedId:string;mediaPicking:boolean};_mediaPick:number;selectComponent?:(id:string)=>WechatMiniprogram.Component.TrivialInstance;setData:(data:Record<string,unknown>)=>void;before:()=>Snapshot;commit:(before:Snapshot)=>void;importClip:(kind:'audio'|'video')=>Promise<void>};
export const mediaEditorData={mediaPicking:false,mediaNotice:'',playingClip:null as JournalElement|null};
export const mediaEditorMethods={
 _mediaPick:0,
 addAudio(this:Host){void this.importClip('audio');},addVideo(this:Host){void this.importClip('video');},
 async importClip(this:Host,kind:'audio'|'video'){
  const d=this.data.doc;if(!d||this.data.view!=='editor'||this.data.busy||this.data.exporting||this.data.mediaPicking)return;
  if(journalPages(d).reduce((n,p)=>n+p.elements.filter(e=>mediaElement(e.type)).length,0)>=12){this.setData({error:'一本手帐最多添加 12 个音视频片段。'});return;}
  const token=++this._mediaPick,id=d.id,pageId=journalPageId(d),active=()=>token===this._mediaPick&&this.data.doc?.id===id&&journalPageId(this.data.doc)===pageId&&this.data.view==='editor';this.setData({mediaPicking:true,mediaNotice:'',error:''});
  try{const clip=await pickJournalMedia(kind,active);if(!active()||!clip)return;const before=this.before();this.data.doc!.elements.push(clip);this.setData({selectedId:clip.id,inspectorTab:'element',overview:false,mediaNotice:'已保存素材原件；点「试听/播放」检查片段。'});this.commit(before);}catch(error){if(active())this.setData({error:error instanceof Error?error.message:'素材未添加，原稿仍保留。'});}finally{if(token===this._mediaPick)this.setData({mediaPicking:false});}
 },
 openMedia(this:Host,event?:WechatMiniprogram.TouchEvent){const id=String(event?.currentTarget?.dataset?.id||this.data.selectedId),e=this.data.doc?.elements.find(e=>e.id===id);if(e&&mediaElement(e.type)&&validJournalClip(e.type,e.media))this.setData({playingClip:e});},
 closeMedia(this:Host){(this.selectComponent?.('#journal-media-player') as unknown as {stop?:()=>void}|undefined)?.stop?.();this.setData({playingClip:null});},
 mediaInput(this:Host,event:WechatMiniprogram.CustomEvent<{value:string}>){const key=String(event.currentTarget.dataset.key),e=this.data.doc?.elements.find(e=>e.id===this.data.selectedId);if(!e?.media||!['title','start','end'].includes(key))return;const value=key==='title'?event.detail.value.slice(0,120):Number(event.detail.value),media={...e.media,[key]:value};if(!validJournalClip(e.type,media)){this.setData({error:'片段需在原时长内，起止至少相隔 0.25 秒。'});return;}if(e.media[key as 'title'|'start'|'end']===value){this.setData({error:''});return;}const before=this.before();e.media=media;this.setData({error:''});this.commit(before);},
 mediaToggle(this:Host,event:WechatMiniprogram.TouchEvent){const key=String(event.currentTarget.dataset.key),e=this.data.doc?.elements.find(e=>e.id===this.data.selectedId);if(!e?.media||!['loop','muted'].includes(key))return;const before=this.before();e.media={...e.media,[key]:!e.media[key as 'loop'|'muted']};this.commit(before);}
};
export const editorClipLabel=(e:JournalElement)=>e.media&&mediaElement(e.type)?clipLabel(e.type,e.media):'';
