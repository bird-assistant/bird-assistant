/** Book settings reference an existing audio element; they never copy its source path. */
export type JournalPlayback = {
  version: 1;
  mode: 'single' | 'layered';
  soundtrack?: {pageId: string; elementId: string; volume: number; loop: boolean};
};
export function validJournalPlayback(value: unknown): value is JournalPlayback {
  if (value == null) return true;
  const p = value as JournalPlayback;
  if (typeof p !== 'object' || Array.isArray(p) || p.version !== 1 || !['single','layered'].includes(p.mode) || Object.keys(p).some(k => !['version','mode','soundtrack'].includes(k))) return false;
  const s = p.soundtrack;
  return s === undefined || !!s && typeof s === 'object' && !Array.isArray(s) && Object.keys(s).length === 4 && Object.keys(s).every(k => ['pageId','elementId','volume','loop'].includes(k)) && [s.pageId,s.elementId].every(id => typeof id === 'string' && id.length > 0 && id.length <= 200) && typeof s.volume === 'number' && Number.isFinite(s.volume) && s.volume >= 0 && s.volume <= 1 && typeof s.loop === 'boolean';
}
