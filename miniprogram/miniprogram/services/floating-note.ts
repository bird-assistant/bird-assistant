import {blankFieldNote,FieldNote,saveFieldNote} from './field-notes';
const POSITION='bird-assistant.companion-position.v1';
export interface NoteViewport {width:number;height:number;top:number;bottom:number;keyboard?:number;}
export function noteBounds(view:NoteViewport,expanded:boolean){const bottom=Math.max(view.bottom,view.keyboard||0),available=Math.max(0,view.height-bottom-view.top-28),width=expanded?Math.min(304,view.width-24):46,height=expanded?Math.min(270,Math.max(156,available)):58;return {width,height,minX:expanded?12:0,maxX:Math.max(0,view.width-width-(expanded?12:0)),minY:view.top+12,maxY:Math.max(view.top+12,view.height-bottom-height-16)};}
export function placeNote(view:NoteViewport,expanded:boolean,x:number,y:number){const b=noteBounds(view,expanded);return {x:Math.max(b.minX,Math.min(b.maxX,x)),y:Math.max(b.minY,Math.min(b.maxY,y)),width:b.width,height:b.height};}
/** Drag math is independent of native events; dock only near the edge or on a directional swipe. */
export function dockNote(view:NoteViewport,start:{x:number;y:number},end:{x:number;y:number},elapsed:number){const dx=end.x-start.x,dy=end.y-start.y,swipe=elapsed<550&&Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.25;const edge=end.x<30?'left':end.x+Math.min(304,view.width-24)>view.width-30?'right':swipe?(dx<0?'left':'right'):'';return edge as ''|'left'|'right';}
let note:FieldNote|null=null,dirty=false,error='',saved='',position:{side:'left'|'right';ratio:number}={side:'right',ratio:.5},loaded=false,expanded=false,placement:null|{x:number;y:number}=null;
let timer:ReturnType<typeof setTimeout>|undefined;
const listeners=new Set<()=>void>();
const notify=()=>listeners.forEach(fn=>fn());
export function subscribeFloatingNote(fn:()=>void){listeners.add(fn);return ()=>listeners.delete(fn);}
export function floatingNoteState(){if(!loaded){loaded=true;try{const v=wx.getStorageSync(POSITION);if(v&&(v.side==='left'||v.side==='right')&&Number.isFinite(v.ratio))position={side:v.side,ratio:Math.max(0,Math.min(1,v.ratio))};}catch{/* A position failure must never overwrite note text. */}}return {placement,body:note?.body||'',expanded,side:position.side,ratio:position.ratio,dirty,error,saved};}
export function expandFloatingNote(value:boolean){expanded=value;if(value&&!note)note=blankFieldNote();if(!value)flushFloatingNote();notify();}
export function editFloatingNote(body:string){if(!note)note=blankFieldNote();note={...note,body:body.slice(0,5000)};dirty=true;saved='正在保存…';error='';if(timer!==undefined)clearTimeout(timer);timer=setTimeout(()=>flushFloatingNote(),600);notify();}
export function flushFloatingNote(){if(timer!==undefined)clearTimeout(timer);timer=undefined;if(!note||!dirty)return !error;if(!note.body.trim()&&!note.revision){dirty=false;saved='';notify();return true;}try{note=saveFieldNote(note.id,{...note,title:note.body.trim().split('\n')[0].slice(0,30)},note.revision);dirty=false;error='';saved='已保存在随手记';notify();return true;}catch(reason){error=reason instanceof Error?reason.message:'保存未完成，文字仍在这里。';saved='尚未保存';notify();return false;}}
export function finishFloatingNote(){if(!flushFloatingNote())return false;note=null;expanded=false;placement=null;saved='';notify();return true;}
export function copyFloatingNote(){if(!note)return;note={...note,id:blankFieldNote().id,revision:0,deletedAt:''};dirty=true;error='';flushFloatingNote();}
export function moveFloatingNote(x:number,y:number){placement={x:Math.max(0,Math.min(1,x)),y:Math.max(0,Math.min(1,y))};notify();}
export function dockFloatingNote(side:'left'|'right',ratio:number){position={side,ratio:Math.max(0,Math.min(1,ratio))};expanded=false;placement=null;flushFloatingNote();try{wx.setStorageSync(POSITION,position);}catch{/* Geometry is optional; the note's own save status stays visible. */}notify();}
