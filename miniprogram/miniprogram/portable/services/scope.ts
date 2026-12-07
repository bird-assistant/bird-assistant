import {api,community,sessionRevision,sessionState} from '../../services/community';
import {businessOrigin} from '../../services/vision-network';
import {ownerOK} from './model';
export type Scope={owner:string;origin:string;revision:number};
export function scopeCurrent(s:Scope|null,active:()=>boolean){return !!s&&active()&&s.origin===businessOrigin()&&s.revision===sessionRevision()&&sessionState()!=='out';}
export async function openScope(active:()=>boolean):Promise<Scope>{const origin=businessOrigin(),revision=sessionRevision();if(!active()||sessionState()==='out')throw Error('请先登录鸟友号，再核对本账号原件。');const account=await api(community+'/account');if(!active()||origin!==businessOrigin()||revision!==sessionRevision()||sessionState()==='out'||!ownerOK(account?.id))throw Error('账号或页面已变化，请重新核对。');return {owner:account.id,origin,revision};}
export async function checkFresh(s:Scope,active:()=>boolean){if(!scopeCurrent(s,active))throw Error('原件操作已暂停。');const current=await openScope(active);if(current.owner!==s.owner||current.origin!==s.origin||current.revision!==s.revision)throw Error('当前账号已变化，原件与草稿未覆盖。');}
