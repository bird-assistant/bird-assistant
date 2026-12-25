import {spaceStorage} from './local-space';
import {readProtectedData,commitProtectedData} from './protected-local-data';
import { ContextInput, ObservationContext, observationContext, validStoredContext } from './observation-context';
import type {Draft} from './community';
import type { RecognitionResult } from './recognition';

export interface StoragePort {
  read(key: string): unknown;
  write(key: string, value: unknown): void;
}

export interface Observation extends Partial<ObservationContext> {
  id: string;
  birdName: string;
  notes: string;
  imagePath: string;
  source: 'camera' | 'album';
  createdAt: string;
  observedAt: string|null;
  visibility: 'private';
  sync: 'local-only';
  mediaKind?: 'photo' | 'video' | 'audio';
  mediaName?: string;
  sample?: boolean;
  analysis?: RecognitionResult;
  communityDraft?: Draft;
  evidenceKind?: 'shutter'|'sample-frame'|'live-frame'|'import'|'recording';
  albumExported?: boolean;
  manualTitle?:boolean;
  targetConfirmations?:Array<{rank:number;species:string|null;name:string;analysis:string|null}>;
  updatedAt?:string;
  restoredFrom?:string;
}

export interface Profile { name: string; avatar: string; }
export const RECORDS_KEY = 'bird-assistant.records.v1';
export const PROFILE_KEY = 'bird-assistant.profile.v1';

export function isSampleObservation(record:Pick<Observation,'sample'|'imagePath'>):boolean {
  // Recognize older packaged examples too; do not remove them from history or journal materials.
  return record.sample===true||/^\/assets\/samples\//.test(record.imagePath)||record.imagePath==='/assets/bird-preview.png';
}
export function observationStats(records:Observation[],favorites:string[]) {
  const actual=records.filter(r=>!isSampleObservation(r));
  const names=new Set(actual.reduce<string[]>((all,r)=>{const targets=Array.isArray(r.targetConfirmations)?r.targetConfirmations.filter(t=>t&&typeof t.name==='string'&&!!r.analysis?.analysisId&&t.analysis===r.analysis.analysisId).map(t=>t.name.trim()):[];return all.concat(targets.length?targets:[r.birdName.trim()]);},[]).filter(name=>name&&name!=='待鉴定'));
  const favoriteIds=new Set(favorites);
  return {observationCount:actual.length,speciesCount:names.size,favoriteCount:actual.filter(r=>favoriteIds.has(r.id)).length};
}

export class RepositoryError extends Error {
  constructor(message: string) { super(message); this.name = 'RepositoryError'; }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function copy<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }

export function createRepository(port: StoragePort, now: () => string = () => new Date().toISOString(), id: () => string = () => 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9)) {
  function list(): Observation[] {
    const stored = port.read(RECORDS_KEY);
    if (stored === '' || stored === undefined || stored === null) return [];
    if (!isObject(stored) || stored.version !== 1 || !Array.isArray(stored.records)) throw new RepositoryError('记录读取失败。');
    const valid = stored.records.every((r: unknown) => isObject(r) && typeof r.id === 'string' && typeof r.birdName === 'string' && typeof r.notes === 'string' && typeof r.imagePath === 'string' && typeof r.createdAt === 'string' && (r.source === 'camera' || r.source === 'album') && validStoredContext(r) && r.visibility === 'private' && r.sync === 'local-only');
    if (!valid) throw new RepositoryError('部分记录无法读取。');
    return copy(stored.records as Observation[]);
  }
  function save(draft: Pick<Observation, 'birdName' | 'notes' | 'imagePath' | 'source'> & Partial<Pick<Observation, 'mediaKind' | 'mediaName' | 'sample' | 'analysis' | 'communityDraft' | 'targetConfirmations' | 'albumExported' | 'evidenceKind' | 'manualTitle' | 'timeSource' | 'restoredFrom'>> & Partial<ContextInput>): Observation {
    const existing = list();
    if (!draft.imagePath.trim()) throw new RepositoryError('请先选择或拍摄照片。');
    const createdAt=now(),context=observationContext({observedDate:draft.observedDate||'',observedTime:draft.observedTime||'',placeName:draft.placeName||''},createdAt);
    const record: Observation = { imagePath:draft.imagePath,source:draft.source,notes:draft.notes,mediaKind:draft.mediaKind,mediaName:typeof draft.mediaName==='string'?draft.mediaName.slice(0,160):undefined,sample:draft.sample,analysis:draft.analysis,communityDraft:draft.communityDraft,targetConfirmations:draft.targetConfirmations,
      ...(draft.restoredFrom?{restoredFrom:draft.restoredFrom}:{}),evidenceKind:draft.evidenceKind,albumExported:draft.albumExported,manualTitle:draft.manualTitle,
      birdName:draft.birdName.trim()||'待鉴定',id:id(),createdAt,...context,visibility:'private',sync:'local-only' };
    if(context.observedDate&&(draft.timeSource==='photo'||draft.timeSource==='capture'))record.timeSource=draft.timeSource;
    // Synchronous storage must acknowledge the write before the caller shows success.
    port.write(RECORDS_KEY, { version: 1, records: [record, ...existing] });
    return copy(record);
  }
  function profile(): Profile {
    const stored = port.read(PROFILE_KEY);
    if (stored === '' || stored === undefined || stored === null) return { name: '观鸟者', avatar: '/assets/avatars/owl.png' };
    if (!isObject(stored) || stored.version !== 1 || !isObject(stored.profile) || typeof stored.profile.name !== 'string' || typeof stored.profile.avatar !== 'string') throw new RepositoryError('资料读取失败。');
    return copy(stored.profile as unknown as Profile);
  }
  function saveProfile(value: Profile): Profile {
    profile();
    if (!value.name.trim()) throw new RepositoryError('请填写显示名称。');
    const result = { name: value.name.trim(), avatar: value.avatar };
    port.write(PROFILE_KEY, { version: 1, profile: result });
    return copy(result);
  }
  function update(recordId:string,draft:Partial<Pick<Observation,'birdName'|'notes'|'analysis'|'communityDraft'|'targetConfirmations'|'timeSource'|'manualTitle'|'evidenceKind'|'albumExported'>> & Partial<ContextInput>):Observation {
    const records=list(),index=records.findIndex(record=>record.id===recordId);if(index<0)throw new RepositoryError('未找到原观察记录。');
    const current=records[index],context=observationContext({observedDate:draft.observedDate??current.observedDate??'',observedTime:draft.observedTime??current.observedAt?.slice(11,16)??'',placeName:draft.placeName??current.placeName??''},now());
    const result={...current,...context,updatedAt:now()};
    const source=draft.timeSource??(draft.observedDate===undefined&&draft.observedTime===undefined?current.timeSource:undefined);
    if(context.observedDate&&(source==='photo'||source==='capture'))result.timeSource=source;
    if(draft.analysis&&draft.analysis.analysisId!==current.analysis?.analysisId&&!draft.communityDraft&&current.communityDraft){
      result.communityDraft={...current.communityDraft,analysis:draft.analysis.analysisId,target:null,species:null,speciesName:'待鉴定'};
    }
    for(const key of ['birdName','notes','analysis','communityDraft','targetConfirmations','manualTitle','evidenceKind','albumExported'] as const)if(draft[key]!==undefined)Object.assign(result,{[key]:copy(draft[key])});
    result.birdName=result.birdName.trim()||'待鉴定';records[index]=result;
    port.write(RECORDS_KEY,{version:1,records});return copy(result);
  }
  return { list, save, update, profile, saveProfile };
}

export function localRepository() {
  return createRepository({
    read:key=>key===RECORDS_KEY?readProtectedData('observations',value=>{
      try{createRepository({read:()=>value,write:()=>{}}).list();return true;}catch{return false;}
    }):spaceStorage.getStorageSync(key),
    write:(key,value)=>{if(key===RECORDS_KEY)commitProtectedData({observations:value});else spaceStorage.setStorageSync(key,value);}
  });
}
