// Exercise existing callback fixtures through the real custom-dialog controller.
// These functions are test drivers; no native dialog API is called by production.
const {beforeEach,afterEach}=require('node:test');
const {bindAppDialogs}=require('../../.test-build/services/app-dialogs.js');
let host;
beforeEach(t=>{const diagnostics=require('../../.test-build/services/diagnostics.js'),record=diagnostics.faultSummary;t.mock.method(diagnostics,'faultSummary',(stage,error)=>{if(stage==='app-dialog-callback')throw error;record(stage,error);});host=bindAppDialogs(dialog=>{
 if(!dialog)return;
 const handler=global.wx?.[dialog.kind==='modal'?'showModal':'showActionSheet'];
 if(typeof handler!=='function')return;
 handler({...dialog,itemList:dialog.options,success:value=>host.respond(dialog.id,dialog.kind==='sheet'?value.tapIndex:value.confirm?value.content||'':null),fail:()=>host.respond(dialog.id,null)});
});host.show();});
afterEach(()=>host.hide());
