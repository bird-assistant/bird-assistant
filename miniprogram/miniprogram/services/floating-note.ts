import {spaceStorage} from './local-space';
import {blankFieldNote,FieldNote,saveFieldNote,noteTitle,readFieldNotes} from './field-notes';
const POSITION='bird-assistant.companion-position.v1';
const ENABLED='bird-assistant.companion-enabled.v1';
const SIZE='bird-assistant.companion-size.v1';
export interface NoteViewport {width:number;height:number;top:number;bottom:number;keyboard?:number;compactBottom?:number;}
export interface NoteSize {width:number;height:number;}
let preferredSize:NoteSize|null=null;
type Side='left'|'right';
type Point={x:number;y:number};
const unit=(value:number)=>Math.max(0,Math.min(1,value));
const panelGap=4;
export function noteSizeLimits(view:NoteViewport){
  const available=Math.max(0,view.height-Math.max(view.bottom,view.keyboard||0)-view.top-panelGap*2);
  const maxWidth=Math.max(0,Math.min(520,view.width-24)),maxHeight=available;
  return {minWidth:Math.min(240,maxWidth),maxWidth,minHeight:Math.min(220,maxHeight),maxHeight};
}
export function noteBounds(view:NoteViewport,expanded:boolean,size:NoteSize|null=preferredSize){
  const bottom=Math.max(expanded?view.bottom:view.compactBottom??view.bottom,view.keyboard||0),available=Math.max(0,view.height-bottom-view.top-panelGap*2);
  const limits=noteSizeLimits(view),width=expanded?Math.max(limits.minWidth,Math.min(size?.width||304,limits.maxWidth)):48,height=expanded?Math.max(limits.minHeight,Math.min(size?.height||324,available,limits.maxHeight)):48;
  return {width,height,minX:expanded?12:0,maxX:Math.max(0,view.width-width-(expanded?12:0)),minY:view.top+(expanded?panelGap:0),maxY:Math.max(view.top+(expanded?panelGap:0),view.height-bottom-height-(expanded?panelGap:0))};
}
/** Bottom-left resizing keeps the top-right corner anchored and stays inside usable space. */
export function noteResizeLimits(view:NoteViewport,x:number,y:number,width:number){
  const b=noteSizeLimits(view),right=Math.max(12+b.minWidth,Math.min(view.width-12,x+width));
  return {...b,right,maxWidth:Math.min(b.maxWidth,right-12),maxHeight:Math.max(0,Math.min(b.maxHeight,view.height-Math.max(view.bottom,view.keyboard||0)-y-panelGap))};
}
export function resizeNote(view:NoteViewport,start:Point&NoteSize,dx:number,dy:number){
  const b=noteResizeLimits(view,start.x,start.y,start.width),width=Math.max(Math.min(b.minWidth,b.maxWidth),Math.min(b.maxWidth,start.width-dx)),height=Math.max(Math.min(b.minHeight,b.maxHeight),Math.min(b.maxHeight,start.height+dy));
  return {x:b.right-width,y:start.y,width,height};
}
export function placeNote(view:NoteViewport,expanded:boolean,x:number,y:number){const b=noteBounds(view,expanded);return {x:Math.max(b.minX,Math.min(b.maxX,x)),y:Math.max(b.minY,Math.min(b.maxY,y)),width:b.width,height:b.height};}
/** Expanded notes dock after a quarter of their width crosses a physical side. */
export function dockNote(view:NoteViewport,_start:Point,end:Point,_elapsed:number,expanded=false):''|Side{
  const width=noteBounds(view,expanded).width;
  if(expanded)return end.x<=-width*.25?'left':end.x+width>=view.width+width*.25?'right':'';
  return end.x<=12?'left':view.width-end.x-width<=12?'right':'';
}
export function dragNote(view:NoteViewport,x:number,y:number){
  const b=noteBounds(view,true);return {x:Math.max(-b.width*.36,Math.min(view.width-b.width*.64,x)),y:Math.max(b.minY,Math.min(b.maxY,y)),width:b.width,height:b.height};
}
let note:FieldNote|null=null,dirty=false,error='',saved='',enabled=false,preferenceError='',loaded=false,expanded=false,docked=true,manualTitle=false;
let position:{side:Side;ratio:number}={side:'right',ratio:.5},placement:Point|null=null;
let timer:ReturnType<typeof setTimeout>|undefined;
const listeners=new Set<()=>void>();
const notify=()=>listeners.forEach(fn=>fn());
export function subscribeFloatingNote(fn:()=>void){listeners.add(fn);return ()=>listeners.delete(fn);}
export function floatingNoteState(){
  if(!loaded){loaded=true;
    try{enabled=spaceStorage.getStorageSync(ENABLED)===true;}catch{/* An unreadable preference defaults to off. */}
    try{const size=spaceStorage.getStorageSync(SIZE);if(Number.isFinite(size?.width)&&Number.isFinite(size?.height)&&size.width>=240&&size.width<=520&&size.height>=220&&size.height<=4096)preferredSize={width:size.width,height:size.height};}catch{/* Optional geometry never blocks the note. */}
    try{const v=spaceStorage.getStorageSync(POSITION);if(v&&(v.side==='left'||v.side==='right')&&Number.isFinite(v.ratio)){
      position={side:v.side,ratio:unit(v.ratio)};
      if(v.docked===false&&Number.isFinite(v.placement?.x)&&Number.isFinite(v.placement?.y)){docked=false;placement={x:unit(v.placement.x),y:unit(v.placement.y)};}
    }}catch{/* Geometry must never overwrite note text. */}
  }
  return {id:note?.id||'',size:preferredSize?{...preferredSize}:null,enabled,preferenceError,docked,placement,title:manualTitle?note?.title||'':'',titleHint:noteTitle(note?.body||''),body:note?.body||'',expanded,side:position.side,ratio:position.ratio,dirty,error,saved};
}
export function floatingNotePlacement(view:NoteViewport,current=floatingNoteState()){
  const b=noteBounds(view,current.expanded);
  return placeNote(view,current.expanded,current.docked||!current.placement?(current.side==='left'?b.minX:b.maxX):current.placement.x*view.width-b.width/2,current.docked||!current.placement?b.minY+(b.maxY-b.minY)*current.ratio:current.placement.y*view.height-b.height/2);
}
export function setFloatingNoteEnabled(value:boolean){
  floatingNoteState();
  if(!value&&!flushFloatingNote()){preferenceError='当前文字尚未保存，请先重试或另存一份。';notify();return false;}
  try{spaceStorage.setStorageSync(ENABLED,value);}catch{preferenceError='浮窗设置未保存，请重试。';notify();return false;}
  enabled=value;preferenceError='';if(!value)expanded=false;notify();return true;
}
export function refreshFloatingNote(silent=false){if(!note?.revision||dirty||error)return;const fresh=readFieldNotes().find(n=>n.id===note!.id&&!n.deletedAt);if(fresh){note=fresh;manualTitle=fresh.title!==noteTitle(fresh.body);}else{note=null;manualTitle=false;saved='';}if(!silent)notify();}
export function expandFloatingNote(value:boolean){floatingNoteState();if(!value&&!flushFloatingNote())return false;if(value){try{refreshFloatingNote(true);}catch{/* A later save will retain its conflict error. */}}expanded=value;if(value&&!note)note=blankFieldNote();notify();return true;}
export function openFloatingFieldNote(id:string){
  floatingNoteState();if(!flushFloatingNote())return false;
  const target=readFieldNotes().find(n=>n.id===id&&!n.deletedAt);if(!target)throw new Error('这篇笔记已移入回收站或不存在，请重新选择。');
  if(!enabled&&!setFloatingNoteEnabled(true))return false;
  note=target;manualTitle=target.title!==noteTitle(target.body);dirty=false;error='';saved='已保存在随手记';expanded=true;notify();return true;
}
export function forgetFloatingNote(id:string){if(note?.id!==id)return;note=null;dirty=false;error='';saved='';manualTitle=false;expanded=false;if(timer!==undefined)clearTimeout(timer);timer=undefined;notify();}
export function resizeFloatingNote(view:NoteViewport,point:Point&NoteSize){
  floatingNoteState();const b=noteSizeLimits(view),width=Math.max(b.minWidth,Math.min(b.maxWidth,point.width)),height=Math.max(b.minHeight,Math.min(b.maxHeight,point.height));
  preferredSize={width:Math.max(240,width),height:Math.max(220,height)};
  try{spaceStorage.setStorageSync(SIZE,preferredSize);}catch{/* Keep the current window usable when optional geometry cannot persist. */}
  const p=placeNote(view,true,point.x,point.y);moveFloatingNote((p.x+p.width/2)/view.width,(p.y+p.height/2)/view.height);
}
export function editFloatingTitle(title:string){if(!note)note=blankFieldNote();note={...note,title:title.slice(0,80)};manualTitle=!!title.trim();scheduleSave();}
function scheduleSave(){dirty=true;saved='正在保存…';error='';if(timer!==undefined)clearTimeout(timer);timer=setTimeout(()=>flushFloatingNote(),600);notify();}
export function editFloatingNote(body:string){if(!note)note=blankFieldNote();note={...note,body:body.slice(0,5000)};scheduleSave();}
export function flushFloatingNote(){if(timer!==undefined)clearTimeout(timer);timer=undefined;if(!note||!dirty)return !error;if(!note.body.trim()&&!note.title.trim()&&!note.revision){dirty=false;saved='';notify();return true;}try{note=saveFieldNote(note.id,{...note,title:manualTitle?note.title:noteTitle(note.body)},note.revision);dirty=false;error='';saved='已保存在随手记';notify();return true;}catch(reason){error=reason instanceof Error?reason.message:'保存未完成，文字仍在这里。';saved='尚未保存';notify();return false;}}
export function newFloatingNote(){if(!flushFloatingNote())return false;note=blankFieldNote();manualTitle=false;saved='';expanded=true;notify();return true;}
export function finishFloatingNote(){if(!flushFloatingNote())return false;note=null;manualTitle=false;expanded=false;saved='';notify();return true;}
export function copyFloatingNote(){if(!note)return;note={...note,id:blankFieldNote().id,revision:0,deletedAt:''};dirty=true;error='';flushFloatingNote();}
function savePosition(){try{spaceStorage.setStorageSync(POSITION,{...position,docked,placement});}catch{/* Geometry is optional; note save failures stay visible separately. */}}
/** Free placement is the viewport-normalized centre, shared by compact and expanded forms. */
export function moveFloatingNote(x:number,y:number){floatingNoteState();docked=false;placement={x:unit(x),y:unit(y)};savePosition();notify();}
export function dockFloatingNote(side:Side,ratio:number){floatingNoteState();if(!flushFloatingNote())return false;position={side,ratio:unit(ratio)};docked=true;expanded=false;placement=null;savePosition();notify();return true;}

export function recoverFloatingNotePosition(){if(!flushFloatingNote())return false;preferredSize=null;position={side:'right',ratio:.5};docked=true;placement=null;expanded=false;try{spaceStorage.setStorageSync(POSITION,{...position,docked,placement});spaceStorage.removeStorageSync(SIZE);preferenceError='';}catch{preferenceError='本次位置已恢复，重启后的设置尚未确认保存。';notify();return false;}notify();return true;}
