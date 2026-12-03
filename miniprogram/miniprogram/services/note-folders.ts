import {key} from './community';
export interface NoteFolder {id:string;name:string;}
const KEY='bird-assistant.note-folders.v1';
export function readNoteFolders():NoteFolder[]{const value=wx.getStorageSync(KEY);if(value==null||value==='')return [];if(value.version!==1||!Array.isArray(value.items)||value.items.length>32||value.items.some((f:any)=>!f||typeof f.id!=='string'||!f.id||typeof f.name!=='string'||!f.name.trim()||f.name.length>20)||new Set(value.items.map((f:NoteFolder)=>f.id)).size!==value.items.length)throw Error('文件夹暂不能读取，原内容未覆盖。');return value.items.map((f:NoteFolder)=>({...f}));}
export function createNoteFolder(name:string){const clean=name.trim();if(!clean||clean.length>20)throw Error('文件夹名称请填写1–20个字。');const folders=readNoteFolders();const found=folders.find(f=>f.name===clean);if(found)return found;if(folders.length>=32)throw Error('最多保留32个文件夹，请先使用已有文件夹。');const folder={id:key(),name:clean};wx.setStorageSync(KEY,{version:1,items:[...folders,folder]});return folder;}
