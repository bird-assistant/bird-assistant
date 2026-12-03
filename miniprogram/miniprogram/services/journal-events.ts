/** In-process shelf invalidation; protected storage remains the source of truth. */
const listeners=new Set<()=>void>();
export function subscribeJournalChanges(listener:()=>void){listeners.add(listener);return ()=>listeners.delete(listener);}
export function notifyJournalChanges(){for(const listener of listeners)try{listener();}catch{/* A stale projection cannot undo a committed original. */}}
