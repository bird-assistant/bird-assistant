import {api,community,sessionRevision} from './community';
import {readIdentity} from './birder-identity';
export type SharedJournalRef={source:'publication'|'message';id:string;index:number;title:string;at:string};
const storage=(id:string)=>'bird-assistant.shared-journals.v1.'+id;
async function owner(){const revision=sessionRevision(),identity=await readIdentity();if(revision!==sessionRevision()||!identity?.id)throw new Error('请登录后收录手帐。');return identity.id;}
export async function sharedJournalRefs(){const id=await owner(),value=wx.getStorageSync(storage(id));return Array.isArray(value)?value.filter((r):r is SharedJournalRef=>r&&['publication','message'].includes(r.source)&&typeof r.id==='string'&&Number.isInteger(r.index)&&typeof r.title==='string').slice(-100):[];}
export async function collectSharedJournal(ref:Omit<SharedJournalRef,'at'>){
 const id=await owner(),revision=sessionRevision();if(ref.source==='publication')await api(community+'/publications/'+encodeURIComponent(ref.id)+'/bookmark','PUT');
 if(revision!==sessionRevision())throw new Error('账号已切换，请重新收录。');const values=wx.getStorageSync(storage(id)),rows=Array.isArray(values)?values:[];
 wx.setStorageSync(storage(id),[{...ref,at:new Date().toISOString()},...rows.filter((r:SharedJournalRef)=>!(r.source===ref.source&&r.id===ref.id&&r.index===ref.index))].slice(0,100));
}
