import {notesKinds as priorKinds,notesFixture as priorFixture} from './notes-companion-0459-fixtures.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
export const notesKinds=[...priorKinds,'notesTrashEmpty','notesTrashList','notesLongList','notesOptions','notesFolderMenu','notesSmall','notesLarge','notesUntitled','notesKeyboard'];
export function notesFixture(kind,width,height,defaults,theme){
 const mapped=['notesTrashEmpty','notesTrashList','notesLongList','notesOptions','notesFolderMenu'].includes(kind)?'notesList':['notesSmall','notesLarge','notesUntitled','notesKeyboard'].includes(kind)?'notesOpen':kind;
 const fixture=priorFixture(mapped,width,height,defaults,theme),{data,overlay}=fixture;if(!overlay)return fixture;
 const service=require('../.test-build/services/floating-note.js');
 if(kind==='notesTrashEmpty'||kind==='notesTrashList')Object.assign(data,{trash:true,folder:'',rows:kind==='notesTrashList'?data.rows:[],count:2,trashCount:kind==='notesTrashList'?2:0});
 if(kind==='notesLongList')Object.assign(data,{rows:[{...data.rows[0],title:'很长很长的观察标题应该只显示一行而且用省略号',excerpt:'第一行\n第二行\n第三行\n第四行不能扩高卡片。'.repeat(9)},{...data.rows[1],excerpt:''}]});
 if(kind==='notesUntitled')Object.assign(overlay.note,{title:'',titleHint:'标题（可选）',body:''});
 if(kind==='notesSmall'||kind==='notesLarge'){
  const v={width,height,top:68,bottom:90},limits=service.noteSizeLimits(v),w=kind==='notesSmall'?limits.minWidth:limits.maxWidth,h=kind==='notesSmall'?limits.minHeight:limits.maxHeight;
  Object.assign(overlay,{x:(width-w)/2,y:80,noteWidth:w,noteHeight:h,panelMaxY:height-90-h-16});
 }
 if(kind==='notesKeyboard'){
  const v={width,height,top:68,bottom:90,keyboard:Math.min(300,height*.4)},b=service.noteBounds(v,true);
  Object.assign(overlay,{keyboardOpen:true,noteWidth:b.width,noteHeight:b.height,x:Math.max(12,(width-b.width)/2),y:b.minY,panelMaxY:b.maxY});
 }
 Object.assign(overlay,{panelBodyHeight:Math.max(0,overlay.noteHeight-122),panelTextHeight:Math.max(64,overlay.noteHeight-174),resizeLimits:service.noteResizeLimits({width,height,top:68,bottom:90},overlay.x,overlay.y,overlay.noteWidth),sizeReset:0});
 if(kind==='notesOptions')overlay.dialog={id:1,kind:'sheet',title:'笔记操作',options:['在浮窗继续写','分享笔记','移到文件夹','移入回收站'],descriptions:[],thumbnails:[]};
 if(kind==='notesFolderMenu')overlay.dialog={id:1,kind:'sheet',title:'文件夹管理',options:['新建文件夹','湖边','路线'],descriptions:[],thumbnails:[]};
 if(kind==='notesEdit')data.noteFolderLabel='湖边';
 if(data.rows?.length&&kind!=='notesLongList'){data.rows[0].excerpt='两只水鸟慢慢游近。\n\n记下嘴与羽色，回去再核对。';data.rows[0].pinned=true;}
 if(kind==='notesShare'&&overlay.dialog)overlay.dialog.icons=['chat','people','photo','copy'];
 return fixture;
}
