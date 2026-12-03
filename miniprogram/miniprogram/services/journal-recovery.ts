import type {JournalDocument,JournalEditHistory} from './journal-model';
const prefix='bird-assistant.journal.recovery.v1.',indexKey='bird-assistant.journal.recovery-index.v1';
type Recovery={version:1;id:string;at:string;document:JournalDocument};
function ids(){const value=wx.getStorageSync(indexKey);return Array.isArray(value)?value.filter((v):v is string=>typeof v==='string').slice(-100):[];}
export function pendingJournalRecovery(id:string){try{return !!wx.getStorageSync(prefix+id);}catch{return false;}}
/** A verified independent key is a recovery draft, never a successful protected-file commit. */
export function saveJournalRecovery(document:JournalDocument,history:JournalEditHistory){
 const value:Recovery={version:1,id:document.id,at:new Date().toISOString(),document:{...document,updatedAt:new Date().toISOString(),editHistory:JSON.parse(JSON.stringify(history))}};
 const state=value.document.editHistory!;
 while(JSON.stringify(value).length>250000&&(state.past.length||state.future.length)){if(state.past.length>=state.future.length)state.past.shift();else state.future.shift();}
 const raw=JSON.stringify(value);if(raw.length>250000)throw new Error('恢复草稿过大，当前编辑仍保留，请先导出备份。');
 wx.setStorageSync(prefix+document.id,raw);
 if(wx.getStorageSync(prefix+document.id)!==raw)throw new Error('恢复草稿未能核验，当前编辑仍保留。');
 const keys=[...new Set([...ids(),document.id])];wx.setStorageSync(indexKey,keys);
 if(!ids().includes(document.id))throw new Error('恢复草稿索引未能核验，当前编辑仍保留。');
 return value.document;
}
export function clearJournalRecovery(id:string){try{wx.removeStorageSync(prefix+id);wx.setStorageSync(indexKey,ids().filter(key=>key!==id));}catch{/* A stale matching recovery never replaces a newer protected save. */}}
export function mergeJournalRecoveries(originals:JournalDocument[],valid:(value:unknown)=>boolean){
 let keys:string[];try{keys=ids();}catch{return originals;}
 const result=originals.slice();
 for(const id of keys){try{
  const raw=wx.getStorageSync(prefix+id),value=(typeof raw==='string'?JSON.parse(raw):raw) as Recovery;if(value?.version!==1||value.id!==id||!valid(value.document)||value.document.id!==id||!Number.isFinite(Date.parse(value.at)))continue;
  const index=result.findIndex(d=>d.id===id);if(index>=0&&result[index].updatedAt>value.at)continue;
  if(index>=0)result[index]=value.document;else result.unshift(value.document);
 }catch{/* Other verified journals remain readable. */}}
 return result;
}
