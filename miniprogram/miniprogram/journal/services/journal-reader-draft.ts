import type {JournalDocument} from '../../services/journal-model';
let pending:JournalDocument|null=null;
/** Reading the current editor snapshot does not require a successful disk write. */
export function queueReaderDraft(document:JournalDocument){pending=JSON.parse(JSON.stringify(document));}
export function takeReaderDraft(id:string){if(pending?.id!==id)return null;const value=pending;pending=null;return value;}
