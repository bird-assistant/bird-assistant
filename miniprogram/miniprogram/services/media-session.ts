/** One app-wide audible owner; a book owner can contain an explicitly selected mix. No background autoplay. */
let current:(()=>void)|null=null;
export function claimJournalPlayback(stop:()=>void){if(current&&current!==stop)current();current=stop;}
export function releaseJournalPlayback(stop:()=>void){if(current===stop)current=null;}
