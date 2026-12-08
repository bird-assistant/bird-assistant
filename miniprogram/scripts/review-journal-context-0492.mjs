// Controlled actual-source WXML/WXSS projections. Native gestures and real AI remain separate acceptance.
import {mkdirSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {delivery092Kinds} from './delivery-0492-fixtures.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),out=resolve(process.env.BIRD_REVIEW_OUT||resolve(root,'.review-output/0.4.92'));
for(const theme of (process.env.BIRD_REVIEW_THEMES||'light,dark').split(',')){
 const html=resolve(out,theme+'-html'),images=resolve(out,theme);mkdirSync(html,{recursive:true});mkdirSync(images,{recursive:true});
 const env={...process.env,BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_OUT:html,BIRD_LAYOUT_PROFILES:resolve(root,'docs/testing/interaction-0490-windows.json'),BIRD_LAYOUT_STATES:delivery092Kinds.join(','),BIRD_AUDIT_HTML:html,BIRD_AUDIT_OUT:images,BIRD_AUDIT_SCROLL:'1'};
 for(const args of [['scripts/review-phone-layouts.mjs','--delivery-0492'],['scripts/review-whole-app-0489.mjs'],['scripts/review-journal-context-focus-0492.mjs']]){const child=spawnSync(process.execPath,args,{cwd:root,env,stdio:'inherit'});if(child.status!==0)process.exit(child.status||1);}
 if(process.env.BIRD_REVIEW_PRUNE_HTML==='1')rmSync(html,{recursive:true,force:true});
}
