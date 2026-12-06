// Preserve full and scoped rechecks, then prove the final case set is complete and unique.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const args=process.argv.slice(2),out=args.shift();if(!out||args.length<1)throw Error('Usage: node merge-delivery-0481-audits.mjs OUTPUT FULL [RECHECK ...]');
const read=path=>{const raw=readFileSync(path),value=JSON.parse(raw);return {path,value,sha256:createHash('sha256').update(raw).digest('hex')};};
const sources=args.map(read),base=sources[0].value,key=r=>[r.theme,r.kind,r.profile].join('|'),rows=new Map(base.results.map(r=>[key(r),r]));
if(rows.size!==base.results.length||base.checked!==base.results.length)throw Error('The full audit contains duplicate/incomplete cases');
for(const source of sources.slice(1)){
 const check=source.value;if(check.version!==base.version||JSON.stringify(check.profiles)!==JSON.stringify(base.profiles)||check.failed||check.checked!==check.results.length||check.checked!==check.states.length*check.profiles.length*2)throw Error('Recheck version/profile/coverage/result mismatch');
 const seen=new Set();for(const row of check.results){const id=key(row),old=rows.get(id);if(seen.has(id)||!old||row.width!==old.width||row.height!==old.height||row.errors.length)throw Error('Invalid replacement case '+id);seen.add(id);rows.set(id,row);}
}
const results=base.results.map(r=>rows.get(key(r))),failed=results.filter(r=>r.errors.length);if(results.length!==base.states.length*base.profiles.length*2||failed.length)throw Error('Final audit is incomplete or still failing: '+failed.map(key).join(', '));
const record={...base,checked:results.length,failed:0,results,sourceReports:sources.map((s,i)=>({file:s.path,sha256:s.sha256,checked:s.value.checked,failed:s.value.failed,kind:i?'scoped recheck':'full matrix'})),rechecked:sources.slice(1).reduce((sum,s)=>sum+s.value.checked,0),allFinalCasesUnique:true};
writeFileSync(resolve(out),JSON.stringify(record,null,2)+'\n');console.log(JSON.stringify({output:out,checked:record.checked,rechecked:record.rechecked,failed:0}));
