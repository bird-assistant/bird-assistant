import {api, community, sessionRevision, sessionState} from './community';
import {beijingDate} from './observation-context';
import {navigate} from './navigation';

export async function readIdentity(){
  const revision=sessionRevision();
  const account=await api(community+'/account');
  if(!account.profile && 'birdNumber' in account && revision===sessionRevision() && sessionState()==='active'){
    return api(community+'/account/identity','PUT');
  }
  return account;
}

let pendingRevision:number|undefined;
let checked='';
export function openQuiz(){ navigate({url:'/field/daily-quiz/index'}); }

export async function offerDailyQuiz(visible:()=>boolean){
  if(sessionState()!=='active' || !visible() || !wx.showModal)return;
  const revision=sessionRevision(), key=revision+'@'+beijingDate();
  if(pendingRevision===revision || checked===key)return;
  pendingRevision=revision;
  try{
    const result=await api(community+'/me/quiz/prompt','POST');
    if(revision!==sessionRevision() || !visible())return;
    checked=key;
    if(result.prompt)wx.showModal({title:'每日观鸟问答',content:result.question,confirmText:'去答题',cancelText:'稍后',
      success:reply=>{if(reply.confirm && revision===sessionRevision() && visible())openQuiz();}});
  }catch{}finally{if(pendingRevision===revision)pendingRevision=undefined;}
}
