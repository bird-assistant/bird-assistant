import {beijingDateTime} from '../../services/observation-context';
import {FinderBird,FinderSource} from '../../services/finder-evidence';

const kinds={'habitat':'一般生境','season':'季节资料','local-record':'本地记录','access':'公共通行'};
function invalid():never{throw Error('逐条依据与目标或来源不一致，请重新查询。');}
/** Conservative duplicate grouping, not a test of independent or truthful evidence. */
export function finderSourceKey(url:string){
 const match=/^(https?):\/\/([^/?#]+)([^#]*)/i.exec(url);if(!match)return url;
 const scheme=match[1].toLowerCase(),host=match[2].toLowerCase().replace(scheme==='https'?/:443$/:/:80$/,'');
 const path=match[3]||'/';return scheme+'://'+host+(path.startsWith('?')?'/'+path:path);
}
export function finderRetrieval(value:any){
 if(value===undefined)return '检索时间未提供';
 if(typeof value!=='string'||value.length>64||!Number.isFinite(Date.parse(value)))invalid();
 return '检索于 '+beijingDateTime(value);
}
export function finderClaims(raw:any,parent:string[],sourceIds:string[],sources:FinderSource[],birds:FinderBird[]){
 const values=raw===undefined?[]:raw;if(!Array.isArray(values)||values.length>3)invalid();
 const ids=new Set<string>();
 const evidence=values.map((claim:any)=>{
  if(!claim||typeof claim.id!=='string'||!claim.id.trim()||claim.id.length>100||ids.has(claim.id)||typeof claim.kind!=='string'||!Object.prototype.hasOwnProperty.call(kinds,claim.kind)||typeof claim.text!=='string'||!claim.text.trim()||claim.text.length>180||!Array.isArray(claim.speciesIds)||claim.speciesIds.length>5||new Set(claim.speciesIds).size!==claim.speciesIds.length||claim.speciesIds.some((id:any)=>!parent.includes(id))||(claim.kind!=='access'&&!claim.speciesIds.length)||!Array.isArray(claim.sourceIds)||!claim.sourceIds.length||claim.sourceIds.length>3||new Set(claim.sourceIds).size!==claim.sourceIds.length||claim.sourceIds.some((id:any)=>!sourceIds.includes(id)))invalid();
  ids.add(claim.id);const kind=claim.kind as keyof typeof kinds;
  return {id:claim.id,kind,kindLabel:kinds[kind],text:claim.text,birdLabel:claim.speciesIds.map((id:string)=>birds.find(b=>b.id===id)!.name).join('、')||'公共通行信息',sources:claim.sourceIds.map((id:string)=>sources.find(s=>s.id===id)!)};
 });
 const coverage=birds.map(b=>({id:b.id,name:b.name,habitat:values.some((c:any)=>c.kind==='habitat'&&c.speciesIds.includes(b.id))?'已引用':'未提供',season:values.some((c:any)=>c.kind==='season'&&c.speciesIds.includes(b.id))?'已引用':'未提供',localRecord:values.some((c:any)=>c.kind==='local-record'&&c.speciesIds.includes(b.id))?'已引用':'未提供'}));
 return {evidence,coverage,sourceCount:new Set(sourceIds.map(id=>finderSourceKey(sources.find(s=>s.id===id)!.url))).size};
}
