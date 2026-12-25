import {spaceStorage} from '../../services/local-space';
import {api,community,sessionRevision} from '../../services/community';
import {readIdentity} from '../../services/birder-identity';
export type SharedJournalRef={source:'publication'|'message';id:string;index:number;title:string;at:string};
type State={version:2;refs:SharedJournalRef[];hidden:string[]};
const storage=(id:string)=>'bird-assistant.shared-journals.v1.'+id;
const key=(id:string)=>'bird-assistant.shared-journals.v2.'+id;
export const sharedJournalKey=(r:Pick<SharedJournalRef,'source'|'id'|'index'>)=>JSON.stringify([r.source,r.id,r.index]);
async function owner(){const revision=sessionRevision(),identity=await readIdentity();if(revision!==sessionRevision()||!identity?.id)throw new Error('请登录后收录手帐。');return {id:identity.id,revision};}
function validRef(r:SharedJournalRef){return r&&['publication','message'].includes(r.source)&&typeof r.id==='string'&&!!r.id&&r.id.length<=128&&Number.isInteger(r.index)&&r.index>=0&&r.index<=8&&typeof r.title==='string'&&r.title.length<=100&&typeof r.at==='string'&&r.at.length<=40;}
function read(id:string):State{
 const value=spaceStorage.getStorageSync(key(id));if(value!==''&&value!==undefined&&value!==null){if(value.version!==2||!Array.isArray(value.refs)||value.refs.length>300||!value.refs.every(validRef)||!Array.isArray(value.hidden)||value.hidden.length>1000||!value.hidden.every((r:unknown)=>typeof r==='string'&&r.length<=220))throw Error('收录列表读取失败。');return JSON.parse(JSON.stringify(value));}
 const old=spaceStorage.getStorageSync(storage(id));if(old!==''&&old!=null&&(!Array.isArray(old)||!old.every(validRef)))throw Error('旧版收录读取失败。');return {version:2,refs:(old||[]).slice(0,300),hidden:[]};
}
function write(id:string,state:State){spaceStorage.setStorageSync(key(id),state);try{spaceStorage.setStorageSync(storage(id),state.refs.slice(0,100));}catch{/* The new canonical collection has already been acknowledged. */}}
export async function sharedJournalCollection(){const scope=await owner();return {...read(scope.id),owner:scope.id,revision:scope.revision};}
export async function sharedJournalRefs(){return (await sharedJournalCollection()).refs;}
export async function collectSharedJournal(ref:Omit<SharedJournalRef,'at'>){
 const scope=await owner(),row={...ref,at:new Date().toISOString()};if(!validRef(row))throw Error('手帐分享信息无效。');
 const ensure=(s:State)=>{if(s.refs.length>=300&&!s.refs.some(r=>sharedJournalKey(r)===sharedJournalKey(row)))throw Error('本机收录已满，请先整理已有收录。');};ensure(read(scope.id));
 if(scope.revision!==sessionRevision())throw Error('账号已切换，请重新收录。');
 if(ref.source==='publication')await api(community+'/publications/'+encodeURIComponent(ref.id)+'/bookmark','PUT');
 if(scope.revision!==sessionRevision())throw Error('账号已切换，请重新收录。');const state=read(scope.id);ensure(state);
 write(scope.id,{version:2,refs:[row,...state.refs.filter(r=>sharedJournalKey(r)!==sharedJournalKey(row))],hidden:state.hidden.filter(k=>k!==sharedJournalKey(row))});
}
export async function removeSharedJournal(ref:Pick<SharedJournalRef,'source'|'id'|'index'>,expectedRevision:number){
 const scope=await owner();if(scope.revision!==expectedRevision||expectedRevision!==sessionRevision())throw Error('账号已切换，请重新整理收录。');
 const state=read(scope.id),entry=sharedJournalKey(ref);if(state.hidden.length>=1000&&!state.hidden.includes(entry))throw Error('移出记录较多，请暂时保留当前列表。');
 write(scope.id,{version:2,refs:state.refs.filter(r=>sharedJournalKey(r)!==entry),hidden:[...new Set([...state.hidden,entry])]});
}

// A route carries one URI component. Some older collections stored that component verbatim.
export function sharedTitle(value?:string,legacy=false){
  const raw=String(value||'鸟友手帐');
  if(legacy&&!/%[c-f][0-9a-f]%[89ab][0-9a-f]/i.test(raw))return raw;
  try{return decodeURIComponent(raw).slice(0,100);}catch{return raw.slice(0,100);}
}
