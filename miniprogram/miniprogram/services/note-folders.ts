import {key} from './community';
import {readProtectedData,commitProtectedData} from './protected-local-data';
export interface NoteFolder {id:string;name:string;}
export function validNoteFolders(value:any):value is {version:1;items:NoteFolder[]}{return !!value&&value.version===1&&Array.isArray(value.items)&&value.items.length<=32&&value.items.every((f:any)=>f&&typeof f.id==='string'&&!!f.id&&f.id.length<=160&&typeof f.name==='string'&&!!f.name.trim()&&f.name.length<=20)&&new Set(value.items.map((f:NoteFolder)=>f.id)).size===value.items.length;}
export function readNoteFolders():NoteFolder[]{const value=readProtectedData('folders',validNoteFolders);if(value==null||value==='')return [];if(!validNoteFolders(value))throw Error('文件夹暂不能读取，原内容未覆盖。');return value.items.map(f=>({...f}));}
function persist(items:NoteFolder[]){commitProtectedData({folders:{version:1,items}});}
export function createNoteFolder(name:string){const clean=name.trim();if(!clean||clean.length>20)throw Error('文件夹名称请填写1–20个字。');const folders=readNoteFolders();const found=folders.find(f=>f.name===clean);if(found)return found;if(folders.length>=32)throw Error('最多保留32个文件夹，请先使用已有文件夹。');const folder={id:key(),name:clean};persist([...folders,folder]);return folder;}
function selectedFolder(id:string,expected:string){const folders=readNoteFolders(),folder=folders.find(f=>f.id===id);if(!folder||folder.name!==expected)throw Error('文件夹已变化，请重新打开后操作。');return {folders,folder};}
export function renameNoteFolder(id:string,name:string,expected:string){
  const clean=name.trim();if(!clean||clean.length>20)throw Error('文件夹名称请填写1–20个字。');
  const {folders,folder}=selectedFolder(id,expected);if(folders.some(f=>f.id!==id&&f.name===clean))throw Error('已有同名文件夹，请换一个名称。');
  persist(folders.map(f=>f.id===id?{...f,name:clean}:f));return {...folder,name:clean};
}
/** One atomic folder-store write. Orphan folder IDs are displayed/filtered as unfiled; notes are never rewritten or removed. */
export function removeNoteFolder(id:string,expected:string){const {folders}=selectedFolder(id,expected);persist(folders.filter(f=>f.id!==id));}
