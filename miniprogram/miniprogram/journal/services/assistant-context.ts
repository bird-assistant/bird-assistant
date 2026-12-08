import type {JournalDocument} from '../../services/journal-model';
import {journalPageId,journalPages} from '../../services/journal-book';

export type AssistReference={id:string;number:number;text:string};
export type AssistReferences={notes:string;pages:AssistReference[]};
export const REFERENCE_LIMIT=3,REFERENCE_TEXT_LIMIT=1200,REFERENCE_NOTES_LIMIT=1000;
/** Read only the working book. Deliberately exclude paths, media metadata and hidden source notes. */
export function assistReferencePages(document:JournalDocument){
 return journalPages(document).map((page,i)=>{
  const full=page.elements.filter(e=>e.type==='text').map(e=>[e.title,e.text].filter(s=>s.trim()).join('\n')).filter(Boolean).join('\n\n'),chars=Array.from(full);
  return {id:'page-'+(i+1),number:i+1,text:chars.slice(0,REFERENCE_TEXT_LIMIT).join(''),truncated:chars.length>REFERENCE_TEXT_LIMIT,current:page.id===journalPageId(document),available:!!full.trim(),selected:false};
 });
}
export function prepareAssistReferences(document:JournalDocument,notes:string,ids:string[]):AssistReferences|undefined{
 if(typeof notes!=='string'||Array.from(notes).length>REFERENCE_NOTES_LIMIT||!Array.isArray(ids)||ids.length>REFERENCE_LIMIT||new Set(ids).size!==ids.length)throw Error('补充说明最多1000字，参考页最多3页，请缩小范围。');
 const candidates=assistReferencePages(document),pages=ids.map(id=>candidates.find(p=>p.id===id&&p.available));
 if(pages.some(p=>!p))throw Error('参考页已变化或没有文字，请重新选择。');
 const context={notes:notes.trim(),pages:pages.map(p=>({id:p!.id,number:p!.number,text:p!.text}))};
 return context.notes||pages.length?context:undefined;
}
