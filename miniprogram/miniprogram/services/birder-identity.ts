import {api, community, sessionRevision, sessionState} from './community';
import {navigate} from './navigation';

export async function readIdentity(){
  const revision=sessionRevision();
  const account=await api(community+'/account');
  if(!account.profile && 'birdNumber' in account && revision===sessionRevision() && sessionState()==='active'){
    return api(community+'/account/identity','PUT');
  }
  return account;
}

export function openQuiz(){ navigate({url:'/field/daily-quiz/index'}); }
