import {sessionRevision} from '../../services/community';
import {businessOrigin} from '../../services/vision-network';

// switchTab destroys the consultation page. Keep one in-memory continuation;
// completed answers still use the separately validated account-owned history.
let current:{revision:number;origin:string;value:object}|null=null;
export function keepTripSession(value:object){current={revision:sessionRevision(),origin:businessOrigin(),value:JSON.parse(JSON.stringify(value))};}
export function takeTripSession<T>():T|null{
 const saved=current;current=null;
 return saved&&saved.revision===sessionRevision()&&saved.origin===businessOrigin()?saved.value as T:null;
}
export function clearTripSession(){current=null;}
