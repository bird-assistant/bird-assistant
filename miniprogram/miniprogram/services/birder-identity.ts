import {cachedIdentity,invalidateIdentity} from './identity-cache';
import {setDisplayMediaOwner} from './display-media-cache';
import {api, community, sessionRevision, sessionState} from './community';
import {navigate} from './navigation';

export async function readIdentity(fresh=false){
  // Refresh the account editor's server capabilities even after a recent profile view.
  if(fresh)invalidateIdentity();
  const revision=sessionRevision();
  const account=await cachedIdentity(revision,()=>api(community+'/account'));
  if(!account.profile && 'birdNumber' in account && revision===sessionRevision() && sessionState()==='active'){
    const assigned=await api(community+'/account/identity','PUT');if(typeof assigned?.id==='string'&&revision===sessionRevision())setDisplayMediaOwner(assigned.id);return assigned;
  }
  if(typeof account?.id==='string'&&revision===sessionRevision())setDisplayMediaOwner(account.id);
  return account;
}

export function openQuiz(){ navigate({url:'/field/daily-quiz/index'}); }
