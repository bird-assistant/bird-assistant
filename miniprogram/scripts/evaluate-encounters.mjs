// Offline evaluation of the compiled decision policy. Built-ins are controlled contract cases, not model accuracy.
// Optional --input path.json accepts {cases:[{id,sources,principal,linked,expectedStatus?,groundTruthSpeciesId?}]}.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const {source,candidate,principal}=require(resolve(root,'tests/helpers/encounter.cjs')),engine=require(resolve(root,'.test-build/encounter/services/evidence.js'));
const clone=v=>structuredClone(v),a=()=>source('photo-a'),b=()=>source('photo-b'),audio=()=>source('audio','audio');
const changed=(s,fn)=>{fn(s);return s;};
const builtins=[
 {id:'agree-two-frames',sources:[a(),b()],expectedStatus:'visual-agreement'},
 {id:'two-frames-plus-sound',sources:[a(),b(),audio()],expectedStatus:'cross-modal-overlap'},
 {id:'different-visual-leaders',sources:[a(),source('other','photo',[candidate('parus')])],expectedStatus:'conflict'},
 {id:'unknown-stays-unknown',sources:[source('unknown','photo',[]),source('noise','audio',[])],expectedStatus:'no-evidence'},
 {id:'same-original-not-another-vote',sources:[a(),changed(b(),s=>s.originalSha=a().originalSha)],expectedStatus:'single-modality'},
 {id:'taxonomic-id-collision',sources:[a(),changed(b(),s=>s.result.subjects[0].candidates[0].scientificName='Passer domesticus')],expectedStatus:'conflict'},
 {id:'catalogue-version-difference',sources:[a(),changed(b(),s=>s.result.model.catalogVersion='other')],expectedStatus:'conflict'},
 {id:'multiple-birds-await-target',sources:[changed(a(),s=>{s.result.subjects.push({...clone(s.result.subjects[0]),rank:2});s.target=null;}),b()],expectedStatus:'needs-targets'},
 {id:'association-consent-missing',sources:[a(),b(),audio()],linked:false,expectedStatus:'unlinked'},
 {id:'wrong-account-has-no-evidence',sources:[a(),b()],principal:'0'.repeat(64),expectedStatus:'no-evidence'},
 {id:'sound-does-not-identify-visible-caller',sources:[audio()],expectedStatus:'single-modality'},
 {id:'one-modality-fails-independent-photo-survives',sources:[a(),changed(audio(),s=>s.error='controlled timeout')],expectedStatus:'single-modality'},
 {id:'unmapped-result-not-guessed',sources:[changed(a(),s=>s.result.subjects[0].candidates[0].mapped=false)],expectedStatus:'no-evidence'},
 {id:'replayed-analysis-not-new-frame',sources:[a(),changed(b(),s=>s.result.analysisId=a().result.analysisId)],expectedStatus:'single-modality'},
];
const args=process.argv.slice(2);if(args.length&&!(args.length===2&&args[0]==='--input'))throw Error('Usage: node scripts/evaluate-encounters.mjs [--input labelled-cases.json]');
const external=!!args.length,data=external?JSON.parse(readFileSync(resolve(args[1]),'utf8')):{cases:builtins};
if(!Array.isArray(data.cases)||!data.cases.length||data.cases.length>10000)throw Error('Provide 1–10000 explicitly labelled cases.');
let nativeScores=0,changedScores=0,autoConfirmed=0,labelled=0,hits=0,expectations=0,mismatches=0;const confusion={},results=[];
for(const c of data.cases){const r=engine.combineEvidence(c.sources,c.principal||principal,c.linked??true);if(r.automaticConfirmation)autoConfirmed++;
 if(c.expectedStatus){expectations++;mismatches+=r.status!==c.expectedStatus?1:0;confusion[c.expectedStatus]??={};confusion[c.expectedStatus][r.status]=(confusion[c.expectedStatus][r.status]||0)+1;}
 for(const row of r.rows)for(const support of row.supports){const s=c.sources.find(v=>v.id===support.source),items=s.kind==='audio'?s.result.candidates:s.result.subjects.find(v=>v.rank===support.target).candidates,raw=items.find(v=>v.rank===support.rank);nativeScores++;if(!raw||raw.score!==support.score)changedScores++;}
 if(typeof c.groundTruthSpeciesId==='string'&&c.groundTruthSpeciesId){labelled++;if(r.rows[0]?.speciesId===c.groundTruthSpeciesId)hits++;}
 results.push({id:String(c.id||results.length+1),status:r.status,expectedStatus:c.expectedStatus||null,topSpecies:r.rows[0]?.speciesId||null,photos:r.photos,audio:r.audio,duplicates:r.duplicates.length,flags:r.flags});
}
console.log(JSON.stringify({version:'0.4.86',basis:external?'user-supplied labelled inference cases; provenance and representativeness require separate review':'14 controlled decision-policy cases; no live model or field recordings',cases:results.length,expectedStatusChecks:expectations,statusMismatches:mismatches,automaticConfirmations:autoConfirmed,nativeScoresChecked:nativeScores,nativeScoresChanged:changedScores,labelledSpeciesCases:labelled,topSpeciesHits:labelled?hits:null,topSpeciesHitRate:labelled?hits/labelled:null,realModelAccuracy:external?'not established by this harness alone':'not measured',latencyThermalBattery:'requires device/provider measurements',confusion,results},null,2));
if(mismatches||changedScores||autoConfirmed)process.exitCode=1;
