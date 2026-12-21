import {validJournalPlayback,JournalPlayback} from '../../services/journal-playback';
import {bookTracks} from './book-audio';
import {JournalDocument,JournalElement,Snapshot} from '../../services/journal-model';
import {journalPageId,journalPages,switchJournalPage} from '../../services/journal-book';
import {mediaElement,validJournalClip,clipLabel} from '../../services/journal-media-model';
import {SpeechCapture,SpeechClip} from '../../services/speech-capture';
import {isJournalQuotaError} from '../../services/journal-output-storage';
import {pickJournalMedia} from './media-import';

type Host={_voice:SpeechCapture|null;cancelVoice:()=>void;data:{doc:JournalDocument|null;view:string;busy:boolean;exporting:boolean;selectedId:string;mediaPicking:boolean};_mediaPick:number;selectComponent?:(id:string)=>WechatMiniprogram.Component.TrivialInstance;setData:(data:Record<string,unknown>)=>void;before:()=>Snapshot;commit:(before:Snapshot)=>void;importClip:(kind:'audio'|'video',recording?:SpeechClip)=>Promise<void>};
const idleImport={mediaPicking:false,mediaPreview:'',mediaProgress:''};
export const mediaEditorData={voiceState:'idle',playbackPageId:'',...idleImport,mediaNotice:'',playingClip:null as JournalElement|null};
export const mediaEditorMethods={
 _mediaPick:0,_voice:null as SpeechCapture|null,
 cancelVoice(this:Host){this._voice?.dispose();this._voice=null;this.setData({voiceState:'idle'});},
 recordVoice(this:Host){
  if(this._voice){this._voice.release();return;}
  const doc=this.data.doc;if(!doc||this.data.view!=='editor'||this.data.busy||this.data.mediaPicking||this.data.exporting)return;
  const pageId=journalPageId(doc),current=()=>this.data.doc?.id===doc.id&&journalPageId(this.data.doc)===pageId&&this.data.view==='editor';
  try{
   this._voice=new SpeechCapture(state=>{this.setData({voiceState:state});if(state==='idle')this._voice=null;},
    clip=>{if(current())void this.importClip('audio',clip);},
    error=>{this._voice=null;if(current())this.setData({error,voiceState:'idle'});},'post');
   this._voice.start();
  }catch{this.cancelVoice();this.setData({error:'当前微信无法打开麦克风。'});}
 },
 addAudio(this:Host){void this.importClip('audio');},addVideo(this:Host){void this.importClip('video');},
 cancelMediaImport(this:Host){
  if(!this.data.mediaPicking)return;
  this._mediaPick++;
  this.setData({...idleImport,mediaNotice:'已取消添加。'});
 },
 async importClip(this:Host,kind:'audio'|'video',recording?:SpeechClip){
  if(this._voice)return;
  const d=this.data.doc;if(!d||this.data.view!=='editor'||this.data.busy||this.data.exporting||this.data.mediaPicking)return;
  if(journalPages(d).reduce((n,p)=>n+p.elements.filter(e=>mediaElement(e.type)).length,0)>=12){this.setData({error:'一本手帐最多添加 12 个音视频片段。'});return;}
  const token=++this._mediaPick,id=d.id,pageId=journalPageId(d);
  const active=()=>token===this._mediaPick&&this.data.doc?.id===id&&journalPageId(this.data.doc)===pageId&&this.data.view==='editor';
  this.setData({mediaPicking:true,mediaPreview:'',mediaProgress:kind==='video'?'等待相册返回视频…':'正在添加音频…',mediaNotice:'',error:''});
  const progress=(mediaProgress:string,poster?:string)=>{
   if(active())this.setData({mediaProgress,...(poster?{mediaPreview:poster}:{})});
  };
  try{
   const clip=await pickJournalMedia(kind,active,recording,progress);
   if(!active()||!clip)return;
   const before=this.before();this.data.doc!.elements.push(clip);
   this.setData({selectedId:clip.id,inspectorTab:'element',mediaNotice:clip.media?.title==='视频片段 · 压缩副本'?'已添加压缩视频。':'已保存素材，点击「试听/播放」检查片段。'});
   this.commit(before);
  }catch(error){
   if(active())this.setData({error:isJournalQuotaError(error)?'本机存储空间不足，请先备份手帐并检查可用空间。':error instanceof Error?error.message:'素材添加失败。'});
  }finally{if(token===this._mediaPick)this.setData({...idleImport});}
 },
 openPlayback(this:Host){(this as any).finishAdjustment?.();(this as any).endTextEdit?.();const component=this.selectComponent?.('#journal-book-audio') as any;if(!this.data.doc||!bookTracks(this.data.doc).length&&!this.data.doc.playback){this.setData({error:'先添加音频或视频片段，再打开播放面板。'});return;}component?.show?.();},
 openMedia(this:Host,event?:WechatMiniprogram.TouchEvent){const id=String(event?.currentTarget?.dataset?.id||this.data.selectedId);(this.selectComponent?.('#journal-book-audio') as any)?.openMedia?.(id);},
 pageMedia(this:Host){(this.selectComponent?.('#journal-book-audio') as any)?.stopPage?.();this.setData({playingClip:null});},
 closeMedia(this:Host){if(this._voice)this.cancelVoice();(this.selectComponent?.('#journal-book-audio') as any)?.stop?.();(this.selectComponent?.('#journal-media-player') as any)?.stop?.();this.setData({playingClip:null});},
 playbackChange(this:Host,event:WechatMiniprogram.CustomEvent<{settings:JournalPlayback}>){const d=this.data.doc,settings=event.detail.settings;if(!d||this.data.busy||this.data.exporting||!validJournalPlayback(settings)||!settings)return;if(settings.soundtrack&&!bookTracks(d).some(t=>t.element.type==='audio'&&t.pageId===settings.soundtrack!.pageId&&t.element.id===settings.soundtrack!.elementId)){this.setData({error:'配乐片段已经变化，请重新选择。'});return;}if(JSON.stringify(d.playback)===JSON.stringify(settings))return;const before=this.before(),doc=switchJournalPage(d,journalPageId(d));doc.playback=JSON.parse(JSON.stringify(settings));this.setData({doc,error:''});this.commit(before);},
 mediaInput(this:Host,event:WechatMiniprogram.CustomEvent<{value:string}>){const key=String(event.currentTarget.dataset.key),e=this.data.doc?.elements.find(e=>e.id===this.data.selectedId);if(!e?.media||!['title','start','end'].includes(key))return;const value=key==='title'?event.detail.value.slice(0,120):Number(event.detail.value),media={...e.media,[key]:value};if(!validJournalClip(e.type,media)){this.setData({error:'片段需在原时长内，起止至少相隔 0.25 秒。'});return;}if(e.media[key as 'title'|'start'|'end']===value){this.setData({error:''});return;}const before=this.before();e.media=media;this.setData({error:''});this.commit(before);},
 mediaToggle(this:Host,event:WechatMiniprogram.TouchEvent){const key=String(event.currentTarget.dataset.key),e=this.data.doc?.elements.find(e=>e.id===this.data.selectedId);if(!e?.media||!['loop','muted'].includes(key))return;const before=this.before();e.media={...e.media,[key]:!e.media[key as 'loop'|'muted']};this.commit(before);}
};
export const editorClipLabel=(e:JournalElement)=>e.media&&mediaElement(e.type)?clipLabel(e.type,e.media):'';
