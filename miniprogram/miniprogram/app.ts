import {APP_VERSION} from './services/build';
import {faultSummary} from './services/diagnostics';
import {offerDailyQuiz} from './services/birder-identity';
declare const require:(path:string)=>{protectLocalCollections:()=>void};
App({
  foreground:false,
  onShow(){this.foreground=true;void offerDailyQuiz(()=>this.foreground);},
  onHide(){this.foreground=false;},
  onLaunch() {
    // Registration and service configuration are explicit. No location, login or cloud initialization here.
    setTimeout(()=>{try{require('./services/startup-protection').protectLocalCollections();}catch(error){faultSummary('local-data-protection',error);}},0);
    console.info('[Bird Assistant] native local checkpoint '+APP_VERSION+' · map destinations / phone layouts');
  },
  onError(message){faultSummary('app-error',message);console.error('[Bird Assistant] uncaught',message);},
  onUnhandledRejection(event){faultSummary('unhandled-promise',event.reason);console.error('[Bird Assistant] unhandled rejection',event.reason);}
});
