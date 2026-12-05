/** One audible journal clip at a time across editor and readers. No background autoplay. */
let current:(()=>void)|null=null;
export function claimJournalPlayback(stop:()=>void){if(current&&current!==stop)current();current=stop;}
export function releaseJournalPlayback(stop:()=>void){if(current===stop)current=null;}
