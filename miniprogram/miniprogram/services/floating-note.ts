import {blankFieldNote,FieldNote,saveFieldNote,noteTitle} from './field-notes';
const POSITION='bird-assistant.companion-position.v1';
const ENABLED='bird-assistant.companion-enabled.v1';
export interface NoteViewport {width:number;height:number;top:number;bottom:number;keyboard?:number;}
type Side='left'|'right';
type Point={x:number;y:number};
const unit=(value:number)=>Math.max(0,Math.min(1,value));
export function noteBounds(view:NoteViewport,expanded:boolean){
  const bottom=Math.max(view.bottom,view.keyboard||0),available=Math.max(0,view.height-bottom-view.top-28);
  const width=expanded?Math.min(304,view.width-24):48,height=expanded?Math.min(324,available):48;
  return {width,height,minX:expanded?12:0,maxX:Math.max(0,view.width-width-(expanded?12:0)),minY:view.top+12,maxY:Math.max(view.top+12,view.height-bottom-height-16)};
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
    try{enabled=wx.getStorageSync(ENABLED)===true;}catch{/* An unreadable preference defaults to off. */}
    try{const v=wx.getStorageSync(POSITION);if(v&&(v.side==='left'||v.side==='right')&&Number.isFinite(v.ratio)){
      position={side:v.side,ratio:unit(v.ratio)};
      if(v.docked===false&&Number.isFinite(v.placement?.x)&&Number.isFinite(v.placement?.y)){docked=false;placement={x:unit(v.placement.x),y:unit(v.placement.y)};}
    }}catch{/* Geometry must never overwrite note text. */}
  }
  return {enabled,preferenceError,docked,placement,title:manualTitle?note?.title||'':'',titleHint:noteTitle(note?.body||''),body:note?.body||'',expanded,side:position.side,ratio:position.ratio,dirty,error,saved};
}
export function floatingNotePlacement(view:NoteViewport,current=floatingNoteState()){
  const b=noteBounds(view,current.expanded);
  return placeNote(view,current.expanded,current.docked||!current.placement?(current.side==='left'?b.minX:b.maxX):current.placement.x*view.width-b.width/2,current.docked||!current.placement?b.minY+(b.maxY-b.minY)*current.ratio:current.placement.y*view.height-b.height/2);
}
export function setFloatingNoteEnabled(value:boolean){
  floatingNoteState();
  if(!value&&!flushFloatingNote()){preferenceError='当前文字尚未保存，请先重试或另存一份。';notify();return false;}
  try{wx.setStorageSync(ENABLED,value);}catch{preferenceError='浮窗设置未保存，请重试。';notify();return false;}
  enabled=value;preferenceError='';if(!value)expanded=false;notify();return true;
}
export function expandFloatingNote(value:boolean){floatingNoteState();expanded=value;if(value&&!note)note=blankFieldNote();if(!value)flushFloatingNote();notify();}
export function editFloatingTitle(title:string){if(!note)note=blankFieldNote();note={...note,title:title.slice(0,80)};manualTitle=!!title.trim();scheduleSave();}
function scheduleSave(){dirty=true;saved='正在保存…';error='';if(timer!==undefined)clearTimeout(timer);timer=setTimeout(()=>flushFloatingNote(),600);notify();}
export function editFloatingNote(body:string){if(!note)note=blankFieldNote();note={...note,body:body.slice(0,5000)};scheduleSave();}
export function flushFloatingNote(){if(timer!==undefined)clearTimeout(timer);timer=undefined;if(!note||!dirty)return !error;if(!note.body.trim()&&!note.title.trim()&&!note.revision){dirty=false;saved='';notify();return true;}try{note=saveFieldNote(note.id,{...note,title:manualTitle?note.title:noteTitle(note.body)},note.revision);dirty=false;error='';saved='已保存在随手记';notify();return true;}catch(reason){error=reason instanceof Error?reason.message:'保存未完成，文字仍在这里。';saved='尚未保存';notify();return false;}}
export function newFloatingNote(){if(!flushFloatingNote())return false;note=blankFieldNote();manualTitle=false;saved='';expanded=true;notify();return true;}
export function finishFloatingNote(){if(!flushFloatingNote())return false;note=null;manualTitle=false;expanded=false;saved='';notify();return true;}
export function copyFloatingNote(){if(!note)return;note={...note,id:blankFieldNote().id,revision:0,deletedAt:''};dirty=true;error='';flushFloatingNote();}
function savePosition(){try{wx.setStorageSync(POSITION,{...position,docked,placement});}catch{/* Geometry is optional; note save failures stay visible separately. */}}
/** Free placement is the viewport-normalized centre, shared by compact and expanded forms. */
export function moveFloatingNote(x:number,y:number){floatingNoteState();docked=false;placement={x:unit(x),y:unit(y)};savePosition();notify();}
export function dockFloatingNote(side:Side,ratio:number){floatingNoteState();position={side,ratio:unit(ratio)};docked=true;expanded=false;placement=null;flushFloatingNote();savePosition();notify();}
