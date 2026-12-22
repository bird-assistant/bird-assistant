import {JournalDocument,JournalElement,journalContent,element} from '../../services/journal-model';
import {journalPages,journalPageDocument,switchJournalPage} from '../../services/journal-book';
import {newJournalBackground} from '../../services/journal-background';
import {journalBitmap} from '../../services/journal-bitmap';
import {discardJournalOutput} from '../../services/journal-output-storage';
import {validJournalClip} from '../../services/journal-media-model';
import {BookWork} from './online-books';
const clone=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
export function moviePlan(document:JournalDocument){
 const pages=journalPages(document),settings=document.playback,music=settings?.soundtrack;
 if(!pages.length||pages.length>8)throw Error('视频最多制作 8 页，请先分册。');
 const target=music&&pages.find(p=>p.id===music.pageId)?.elements.find(e=>e.id===music.elementId&&e.type==='audio');
 if(music&&!target)throw Error('配乐原片段已移除，请在「配乐与播放」重新选择或清除。');
 const audibleMusic=!!(target?.media&&!target.media.muted&&music!.volume>0);
 let count=0,total=0;
 const scenes=pages.map((p,index)=>{let seconds=5,audio=audibleMusic?1:0,video=0;
  const clips=p.elements.filter(e=>{
   if(e.type!=='video'&&e.type!=='audio')return false;
   if(!e.media||!validJournalClip(e.type,e.media))throw Error('第 '+(index+1)+' 页的片段信息无效，请检查原片段。');
   if(e===target)return audibleMusic;
   if(e.type==='audio'&&e.media.muted)return false;
   if(e.type==='video'){video++;if(e.x<0||e.y<0||e.x+e.w>document.width+.1||e.y+e.h>document.height+.1)throw Error('第 '+(index+1)+' 页的视频超出页面，请先调整位置。');}else audio++;
   seconds=Math.max(seconds,e.media.end-e.media.start);return true;
  });
  if(video>1||audio>3)throw Error('第 '+(index+1)+' 页最多同时制作 1 段视频、3 路音频（含整本配乐），请先调整。');
  count+=clips.length;seconds=Math.ceil(seconds*24-1e-6)/24;total+=seconds;return {id:p.id,seconds,clips};
 });
 if(total>120||count>12)throw Error('视频总长最多 120 秒、12 个片段，请缩短片段或分册。');
 const scale=Math.min(1,720/Math.max(document.width,document.height)),width=Math.max(2,Math.round(document.width*scale/2)*2),height=Math.max(2,Math.round(document.height*scale/2)*2);
 return {scenes,seconds:total,width,height,clips:count,music:audibleMusic?clone(music):undefined};
}
/** Only rendered page layers and needed audio/video are uploaded. Originals are never rewritten. */
export async function prepareMovieInput(source:JournalDocument,host:WechatMiniprogram.Page.TrivialInstance,work:BookWork){
 const document=journalContent(source),plan=moviePlan(document),files:string[]=[];
 const active=()=>{if(!work.current())throw Error('页面准备已暂停。');};
 try{
  const pages=[];
  for(let i=0;i<plan.scenes.length;i++){
   active();work.progress?.(Math.round(i/plan.scenes.length*100),'正在绘制第 '+(i+1)+' / '+plan.scenes.length+' 页');
   const scene=plan.scenes[i],page=journalPageDocument(document,scene.id),video=page.elements.findIndex(e=>e.type==='video');
   const under=clone(page);if(video>=0){under.elements=under.elements.slice(0,video);delete under.strokes;}
   // Sound is mixed separately. Playback buttons do not belong in rendered video.
   under.elements=under.elements.filter(e=>e.type!=='audio');
   const base=await journalBitmap(host,'#book-export',under,plan);files.push(base);active();
   const elements:JournalElement[]=scene.clips.map(e=>{const c=e.media!;return element(e.type,{id:e.id,src:e.src,x:e.x,y:e.y,w:e.w,h:e.h,rotation:e.rotation,opacity:e.opacity??1,persisted:true,media:{version:1,format:c.format,duration:c.duration,start:c.start,end:c.end,loop:c.loop,muted:c.muted,title:''}});});
   if(video>=0&&(page.elements.slice(video+1).some(e=>e.type!=='audio')||page.strokes?.length)){
    const over=clone(page);over.elements=over.elements.slice(video+1).filter(e=>e.type!=='video'&&e.type!=='audio');
    const top=await journalBitmap(host,'#book-export',over,{...plan,transparent:true});files.push(top);active();
    elements.push(element('photo',{id:'movie-overlay-'+i,src:top,x:0,y:0,w:document.width,h:document.height,iw:plan.width,ih:plan.height,persisted:true,cornerRadius:0,borderWidth:0,photoShadow:'none'}));
   }
   const backgroundImage=newJournalBackground(base,plan.width,plan.height,true);backgroundImage.textureOpacity=0;
   pages.push({id:scene.id,style:'minimal',background:'#ffffff',variant:1,backgroundImage,elements});
  }
  const prepared:JournalDocument={version:2,id:document.id,title:document.title,ratio:document.ratio,width:document.width,height:document.height,style:'minimal',background:'#ffffff',variant:1,updatedAt:document.updatedAt,elements:[],pages,activePageId:pages[0].id,coverPageId:pages[0].id,playback:{version:1,mode:'layered',...(plan.music?{soundtrack:plan.music}:{})}};
  // Project directly; syncing an empty flat working copy would erase the first prepared page.
  Object.assign(prepared,{...pages[0],id:document.id});delete (prepared as any).strokes;
  return {document:switchJournalPage(prepared,pages[0].id),plan,release(){for(const file of files)discardJournalOutput(file);}};
 }catch(error){for(const file of files)discardJournalOutput(file);throw error;}
}
