import {commitProtectedData,localNoteCopies} from '../../services/protected-local-data';
import {key} from '../../services/community';
import {FieldNote,readFieldNotes,validFieldNotes} from '../../services/field-notes';
import {NoteFolder,readNoteFolders,validNoteFolders} from '../../services/note-folders';

export interface NotesArchive {notes:FieldNote[];folders:NoteFolder[];}
export function validNotesArchive(value:any):value is NotesArchive{return !!value&&validFieldNotes({version:1,items:value.notes})&&validNoteFolders({version:1,items:value.folders});}
export function notesArchive():NotesArchive{return {notes:readFieldNotes(),folders:readNoteFolders()};}
const signature=(n:FieldNote)=>JSON.stringify([n.title,n.body,n.tags,n.observationId,n.pinned,n.folderId||'',n.location||null,n.createdAt,n.updatedAt,n.deletedAt,n.revision]);
function unusedId(ids:Set<string>){for(let i=0;i<20;i++){const id=key();if(!ids.has(id)){ids.add(id);return id;}}throw Error('恢复副本编号暂未生成，请重试。');}
/** Pure merge, followed by one protected commit with places/journals. No original is overwritten. */
export function mergeNotesArchive(current:NotesArchive,incoming:NotesArchive){
 if(!validNotesArchive(current)||!validNotesArchive(incoming))throw Error('备份笔记或文件夹格式不完整，原资料未更改。');
 const folders=current.folders.map(f=>({...f})),notes=current.notes.map(n=>({...n,tags:n.tags.slice(),...(n.location?{location:{...n.location}}:{})}));
 const folderIds=new Set([...folders.map(f=>f.id),...current.notes.map(n=>n.folderId||'').filter(Boolean)]),noteIds=new Set(notes.map(n=>n.id)),mapping=new Map<string,string>();let addedFolders=0,addedNotes=0,noteCopies=0;
 for(const folder of incoming.folders){
  const existing=folders.find(f=>f.name===folder.name);
  if(existing){mapping.set(folder.id,existing.id);continue;}
  const id=folderIds.has(folder.id)?unusedId(folderIds):folder.id;folderIds.add(id);folders.push({...folder,id});mapping.set(folder.id,id);addedFolders++;
 }
 if(folders.length>32)throw Error('恢复后文件夹超过32个，请先整理；现有笔记与文件夹未更改。');
 for(const source of incoming.notes){
  const note:FieldNote={...source,tags:source.tags.slice(),folderId:mapping.get(source.folderId||'')||'',...(source.location?{location:{...source.location}}:{})};
  const existing=notes.find(n=>n.id===note.id);if(existing&&signature({...existing,folderId:current.folders.some(f=>f.id===existing.folderId)?existing.folderId:''})===signature(note))continue;
  if(existing){note.id=unusedId(noteIds);note.title=note.title.slice(0,74)+'（恢复副本）';note.revision=1;noteCopies++;}
  noteIds.add(note.id);notes.push(note);addedNotes++;
 }
 if(notes.length>300)throw Error('恢复后笔记超过300篇，请先整理；现有笔记未更改。');
 return {notes,folders,addedNotes,addedFolders,noteCopies};
}

export function recoverableNotes(){
  const seen=new Set(readFieldNotes().map(n=>n.id)),found=new Map<string,FieldNote>();
  for(const copy of localNoteCopies()){
    if(!validFieldNotes(copy.notes))continue;
    for(const n of copy.notes.items){
      if(seen.has(n.id))continue; // Includes Trash. Do not silently undo intentional deletion.
      const old=found.get(n.id);
      if(!old||old.revision<n.revision)found.set(n.id,n);
    }
  }
  return [...found.values()].filter(n=>!n.deletedAt);
}
export function restoreMissingNotes(reviewed:FieldNote[]){
  const incoming=recoverableNotes();
  if(!incoming.length||JSON.stringify(incoming)!==JSON.stringify(reviewed))throw Error('本机副本已变化，请重新检查。');
  const merged=mergeNotesArchive(notesArchive(),{notes:incoming,folders:[]});
  commitProtectedData({notes:{version:1,items:merged.notes}});
}
