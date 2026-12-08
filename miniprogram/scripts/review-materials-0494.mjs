import {mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {delivery094Kinds} from './delivery-0494-fixtures.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),out=resolve(process.env.BIRD_REVIEW_OUT||resolve(root,'.review-output/0.4.94'));
for(const theme of (process.env.BIRD_REVIEW_THEMES||'light,dark').split(',')){
 const html=resolve(out,theme+'-html'),images=resolve(out,theme);mkdirSync(html,{recursive:true});mkdirSync(images,{recursive:true});
 const env={...process.env,BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_OUT:html,BIRD_LAYOUT_PROFILES:process.env.BIRD_REVIEW_PROFILES||resolve(root,'docs/testing/interaction-0490-windows.json'),BIRD_LAYOUT_STATES:process.env.BIRD_REVIEW_STATES||delivery094Kinds.join(','),BIRD_AUDIT_HTML:html,BIRD_AUDIT_OUT:images,BIRD_AUDIT_SCROLL:process.env.BIRD_REVIEW_SCROLL||'1'};
 for(const args of [['scripts/review-phone-layouts.mjs','--delivery-0494'],['scripts/review-whole-app-0489.mjs'],['scripts/review-materials-focus-0494.mjs']]){const r=spawnSync(process.execPath,args,{cwd:root,env,stdio:'inherit'});if(r.status!==0)process.exit(r.status||1);}
}
