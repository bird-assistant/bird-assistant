import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {delivery097Kinds,journalGesture097Kinds} from './delivery-0497-fixtures.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),out=resolve(process.env.BIRD_REVIEW_OUT||resolve(root,'.review-output/0.4.97'));
const profiles=JSON.parse(readFileSync(resolve(root,'docs/testing/compatibility-0.4.96.json'),'utf8'));
const styles=JSON.parse(readFileSync(resolve(root,'docs/testing/journal-style-0.4.97.json'),'utf8')).states;
const other=['journalDeck','journalShare','libraryTools','libraryCalendar','editorPages','editorFonts','editorCrop','editorLayers','editorFocus','editorInk'];
const gesture=journalGesture097Kinds;
const groups=[{id:'flows',states:delivery097Kinds,profiles:profiles.profiles,reduced:true},{id:'style-anchor',states:styles,profiles:profiles.profiles.filter(p=>p.id==='anchor-phone')},{id:'style-other',states:other,profiles:profiles.profiles.filter(p=>p.id!=='anchor-phone')},{id:'gestures',states:gesture,profiles:profiles.profiles.filter(p=>['anchor-phone','phone-small','phone-large-notch','phone-landscape'].includes(p.id))},{id:'font',states:['forumRepairChosen','forumRepairPlan','forumRepairWarning','forumRepairHeld','forumRepairDetails','forumRepairConfirm','helpMediaRepair'],profiles:profiles.profiles.filter(p=>['anchor-phone','phone-small','phone-large-notch','phone-landscape'].includes(p.id)),font:1.25,reduced:true}];
groups.push({id:'consent',states:['forumRepairConfirm'],profiles:profiles.profiles,font:1.25,reduced:true});
groups.push({id:'targets',states:['editorPages','libraryTools'],profiles:profiles.profiles});
const selected=(process.env.BIRD_REVIEW_GROUPS||groups.map(g=>g.id).join(',')).split(','),renderOnly=process.argv.includes('--render-only');
if(process.argv.slice(2).some(a=>a!=='--render-only')||selected.some(id=>!groups.some(g=>g.id===id)))throw Error('Unknown review group/option');
for(const theme of (process.env.BIRD_REVIEW_THEMES||'light,dark').split(','))for(const group of groups.filter(g=>selected.includes(g.id))){
 const directory=resolve(out,group.id+'-html-'+theme),audit=resolve(out,group.id+'-'+theme),file=resolve(out,group.id+'-profiles.json');mkdirSync(directory,{recursive:true});
 writeFileSync(file,JSON.stringify({...profiles,profiles:group.profiles},null,2)+'\n');
 const env={...process.env,BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_PROFILES:file,BIRD_LAYOUT_STATES:group.states.join(','),BIRD_LAYOUT_OUT:directory,BIRD_LAYOUT_CAPSULE:'1',BIRD_COMPAT_HTML:directory,BIRD_COMPAT_OUT:audit,BIRD_COMPAT_CAPTURE:'0',BIRD_COMPAT_SCROLL:'1',BIRD_COMPAT_WORKERS:process.env.BIRD_COMPAT_WORKERS||'6',BIRD_COMPAT_FONT:String(group.font||1),BIRD_COMPAT_REDUCED:group.reduced?'1':'0'};
 const commands=[['scripts/review-phone-layouts.mjs','--delivery-0497'],...(renderOnly?[]:[['scripts/review-compatibility-0496.mjs'],...(group.id==='targets'?[['scripts/check-journal-targets-0497.mjs']]:[])])];
 for(const args of commands){const result=spawnSync(process.execPath,args,{cwd:root,env,stdio:'inherit'});if(result.status!==0)process.exit(result.status||1);}
 console.log(JSON.stringify({group:group.id,theme,sourceViews:group.states.length*group.profiles.length,renderOnly}));
}
