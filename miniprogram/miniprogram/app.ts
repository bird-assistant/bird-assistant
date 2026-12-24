import {openLocalSpace,privateSpace} from './services/local-space';
import {businessOrigin} from './services/vision-network';
import {backupClock} from './services/backup-clock';
import {refreshTheme} from './services/theme';
import {APP_VERSION} from './services/build';
import {faultSummary} from './services/diagnostics';
declare const require:(path:string)=>{protectLocalCollections:()=>void};
App({
  foreground:false,
  onShow(){refreshTheme();this.foreground=true;backupClock(true);},
  onHide(){this.foreground=false;backupClock(false);},
  onLaunch() {
    let origin='';
    try{origin=businessOrigin();}catch{/* Stay signed out on invalid configuration. */}
    openLocalSpace(origin);
    refreshTheme();
    // Registration and service configuration are explicit. No location, login or cloud initialization here.
    setTimeout(()=>{if(!privateSpace())return;try{require('./services/startup-protection').protectLocalCollections();}catch(error){faultSummary('local-data-protection',error);}},0);
    console.info('[Bird Assistant] native local checkpoint '+APP_VERSION+' · book sharing, pan controls and finder review');
  },
  onError(message){faultSummary('app-error',message);console.error('[Bird Assistant] uncaught');},
  onUnhandledRejection(event){faultSummary('unhandled-promise',event.reason);console.error('[Bird Assistant] unhandled rejection');}
});
