import {changeJournalRatio,journalContent,JournalDocument} from './journal-model';
import {journalThumbnail} from './journal-thumbnail';

/** Disposable cover composition only. Never save this back into the authored document/history. */
export function journalCoverDocument(source:JournalDocument){
  const cover=journalContent(source);
  if(cover.width!==900){
    const scale=900/cover.width;cover.width=900;cover.height*=scale;
    for(const e of cover.elements){e.x*=scale;e.y*=scale;e.w*=scale;e.h*=scale;e.fontSize*=scale;}
  }
  if(cover.ratio!=='3:4'||cover.height!==1200)changeJournalRatio(cover,'3:4');
  return cover;
}
export function journalCoverPreview(source:JournalDocument,height=384){return journalThumbnail(journalCoverDocument(source),height);}
