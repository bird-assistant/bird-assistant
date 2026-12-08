// Focused source projections for the .90 fixes. Requires npm test first.
import {readFileSync,mkdirSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),out=resolve(process.env.BIRD_REVIEW_OUT||resolve(root,'.review-output/0.4.90')),states=JSON.parse(readFileSync(resolve(root,'docs/testing/interaction-0490-states.json'),'utf8')).states;
const selected=process.env.BIRD_REVIEW_STATES?process.env.BIRD_REVIEW_STATES.split(','):states;if(!selected.length||selected.some(s=>!states.includes(s)))throw Error('Unknown or empty review state selection');
for(const theme of (process.env.BIRD_REVIEW_THEMES||'light,dark').split(',')){const html=resolve(out,theme+'-html'),images=resolve(out,theme);mkdirSync(html,{recursive:true});mkdirSync(images,{recursive:true});const env={...process.env,BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_OUT:html,BIRD_LAYOUT_PROFILES:resolve(root,'docs/testing/interaction-0490-windows.json'),BIRD_LAYOUT_STATES:selected.join(','),BIRD_AUDIT_HTML:html,BIRD_AUDIT_OUT:images,BIRD_AUDIT_SCROLL:'1'};for(const args of [['scripts/review-phone-layouts.mjs','--delivery-0490'],['scripts/review-whole-app-0489.mjs']]){const child=spawnSync(process.execPath,args,{cwd:root,env,stdio:'inherit'});if(child.status!==0)process.exit(child.status||1);}if(process.env.BIRD_REVIEW_PRUNE_HTML==='1')rmSync(html,{recursive:true,force:true});}
