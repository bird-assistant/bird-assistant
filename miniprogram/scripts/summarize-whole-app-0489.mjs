// Summarize inspected source projections without converting reviewed exceptions into zero raw flags.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const out=resolve(process.env.BIRD_REVIEW_SUMMARY_OUT||'docs/design/visual-0.4.89');mkdirSync(out,{recursive:true});
const names=['private-light','private-dark','stress-light','stress-dark','scroll-light','scroll-dark','team-light','team-dark'];
const reasons={
 'G1':'Wide sheet drag strip (at least44px wide/12px high), with an independent44px close/cancel action. Native gesture feel remains open.',
 'C1':'Authored/scaled journal content or adjustment handle; preserve page geometry.44px zoom, playback or numeric controls provide an alternative.',
 'C2':'Perspective carousel side cover; full-size active cover, swipe and navigation remain available.',
 'O1':'Sibling action above a full-card open target; separate handlers, labelled44px actions and source hit/event-boundary review.',
 'O2':'Page deletion above its own page chip; labelled44px action and themed confirmation. Reviewed target overlay, not adjacent-control overlap.',
 'O3':'Scrolling content beneath the opaque fixed header; hit testing selects the upper header layer.'
};
const has=(x,c)=>String(x?.class||'').split(/\s+/).includes(c);
function smallReason(x){if(has(x,'sheet-grab')&&x.width>=44&&x.height>=12)return 'G1';if(['reader-media-card','reader-photo-clip','width-handle'].some(c=>has(x,c)))return 'C1';if(has(x,'deck-card'))return 'C2';return null;}
function overlapReason(x,r){for(const[a,b]of[[x.a,x.b],[x.b,x.a]]){if(has(a,'note-row-open')&&['note-row-pin','note-row-more'].some(c=>has(b,c)))return 'O1';if(has(a,'collection-row')&&has(b,'collection-remove'))return 'O1';if(has(a,'book-page-chip')&&has(b,'book-page-remove'))return 'O2';if(r.path==='field/capture-recovery/index'&&r.fraction!==undefined&&has(a,'back')&&has(b,'recovery-selected'))return 'O3';}return null;}
const phases=[],coverage=[],exceptions={},untriaged=[];
for(const name of names){const file=resolve(process.env.BIRD_REVIEW_REPORT_ROOT||'/tmp','bird0489-release-'+name+'-images/audit.json'),data=JSON.parse(readFileSync(file,'utf8'));assert.ok(data.cases>0);const components=new Set(),routes=new Set();let controls=0,small=0,overlap=0,clipped=0,missing=0,fidelity=0,errors=0;
 for(const r of data.results){routes.add(r.path);for(const c of r.components||[])components.add(c);controls+=r.controls||0;small+=r.small?.length||0;overlap+=r.overlap?.length||0;clipped+=r.clipped?.length||0;missing+=r.missing?.length||0;fidelity+=r.fidelity?.length||0;errors+=r.error?1:0;
  const accepted=[];for(const[type,items,fn]of[['small',r.small||[],smallReason],['overlap',r.overlap||[],x=>overlapReason(x,r)]])for(const item of items){const reason=fn(item);if(!reason)untriaged.push({phase:name,state:r.state,path:r.path,type,item});else{accepted.push(reason);const key=reason+'|'+(item.class||item.a?.class+' / '+item.b?.class);exceptions[key]??={reason,description:reasons[reason],count:0,examples:[]};exceptions[key].count++;if(exceptions[key].examples.length<4)exceptions[key].examples.push({phase:name,state:r.state,path:r.path});}}
  if((r.clipped?.length||0)+(r.missing?.length||0)+(r.fidelity?.length||0)||(r.error))untriaged.push({phase:name,state:r.state,path:r.path,type:'render',clipped:r.clipped,missing:r.missing,fidelity:r.fidelity,error:r.error});
  if(r.bodyWidth>r.width+2)untriaged.push({phase:name,state:r.state,type:'horizontal-body-overflow',width:r.width,body:r.bodyWidth});
  coverage.push({phase:name,state:r.state,path:r.path,width:r.width,height:r.height,controls:r.controls,rawSmall:r.small?.length||0,rawOverlap:r.overlap?.length||0,reviewedReasons:[...new Set(accepted)]});
 }
 phases.push({name,cases:data.cases,sourceBodies:routes.size,components:components.size,controls,rawSmall:small,rawOverlap:overlap,clipped,missing,fidelity,errors,targetedRefreshes:data.targetedRefreshes||[]});
 if(name.startsWith('private')||name.startsWith('team')){assert.equal(data.cases,654);assert.equal(components.size,33);}assert.equal(routes.size,36);
}
const summary={version:'0.4.89',basis:'Production-source browser projections and explicit manual geometry triage; not native rendering, native gesture/FPS, provider accuracy or deployment acceptance',registeredRoutes:{private:46,team:38,visibleScreens:35,redirects:2,privateAssetLoaders:9,teamAssetLoaders:1},sourceBodiesExplanation:'35 visible registered screens use the real field-map body for home; the trip-redirect recovery screen adds one body. Asset-only loaders and the nearby redirect have no independent product screen.',distinctFullStatesPerThemePerVariant:654,stress:{states:64,windows:10,themes:2},scroll:'64 selected states plus middle/end scroll positions in each theme; counts include the initial view and overlap other phases',phases,totalChecks:phases.reduce((n,p)=>n+p.cases,0),reviewedExceptions:Object.values(exceptions),untriaged,limits:['Native map/camera/canvas/keyboard/OS-picker rendering and real hit testing remain open.','No claim of every possible user document, asynchronous service response or device state.','Authored canvas geometry and intentional layer relationships are retained; raw flags remain counted.','The complete suite was followed by targeted rerenders of actual CSS jelly samples and compact-note states.']};
writeFileSync(resolve(out,'coverage.json'),JSON.stringify({summary:phases,cases:coverage})+'\n');writeFileSync(resolve(out,'audit-summary.json'),JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify({checks:summary.totalChecks,phases:phases.length,untriaged:untriaged.length}));assert.equal(untriaged.length,0,JSON.stringify(untriaged.slice(0,8)));
