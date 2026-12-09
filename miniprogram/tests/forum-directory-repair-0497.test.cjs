const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {setup,source,seed,rawSlots,damage,envelope,plan,directory,reload,OWNER,OTHER,ROOT,work,build}=require('./helpers/forum-repair.cjs');
const signature=files=>JSON.stringify([...files].map(([p,b])=>[p,crypto.createHash('sha256').update(b).digest('hex')]).sort());

test('healthy directories need no repair, damaged slots offer only checksum-validated current-owner candidates',()=>{
 const e=setup();e.s.rememberForumDraft(source(e));assert.deepEqual(e.repair.inspectForumDirectory(OWNER).options,[]);e.s.rememberForumDraft(source(e,'next'));damage(e);const before=signature(e.files),v=e.repair.inspectForumDirectory(OWNER);assert.equal(v.options.length,1);assert.equal(v.options[0].items,1);assert.equal(signature(e.files),before);assert.equal(JSON.stringify(v).includes('/user/'),false);
});
test('all-damaged records and unlisted originals never become an invented empty repair',()=>{
 const e=setup(),d=source(e);e.s.rememberForumDraft(d);damage(e);const before=signature(e.files),v=e.repair.inspectForumDirectory(OWNER);assert.deepEqual(v.options,[]);assert.match(v.message,/不会按文件名/);assert.equal(signature(e.files),before);assert.throws(()=>e.repair.inspectForumDirectory('../'+OWNER));
});
test('pending metadata is an explicit choice, never silently applied during inspection',async()=>{
 const e=setup(),a=source(e),b=source(e,'second');e.s.rememberForumDraft(a);e.s.rememberForumDraft(b);const p=directory(OWNER)+'/index-0.json',next=p+'.pending';e.files.set(next,Buffer.from(e.files.get(p)));const before=signature(e.files),v=e.repair.inspectForumDirectory(OWNER);assert.ok(v.options.some(o=>o.key==='index-0.json.pending'&&o.pending));await e.repair.prepareForumDirectoryRepair(v,'index-0.json.pending',work);assert.equal(signature(e.files),before);
});
test('forged metadata, duplicate IDs, foreign owner and unsafe paths cannot authorize repair',()=>{
 for(const change of [v=>{v.owner=OTHER},v=>{v.items[0].relative='../secret.mp3'},v=>{v.items.push(v.items[0])},v=>{v.items[0].duration=Infinity}]){
  const e=setup();e.s.rememberForumDraft(source(e));const p=Object.keys(rawSlots(e))[0],r=JSON.parse(e.files.get(p));change(r.value);e.files.set(p,Buffer.from(JSON.stringify(envelope(r.value,r.revision))));assert.deepEqual(e.repair.inspectForumDirectory(OWNER).options,[]);
 }
});
test('repair archives every old slot byte-for-byte and changes no original, draft or submission record',async()=>{
 const {e,a,b}=seed();build('field/services/post-clips').saveClipDraft({...a,pending:true,preview:'preview_'+'c'.repeat(32)});const before=rawSlots(e),drafts=[...e.files].filter(([p])=>p.includes('/forum-clips/')),p=await plan(e);assert.equal(p.snapshots,2);assert.equal(p.items,1);assert.equal(p.originals,1);await e.repair.applyForumDirectoryRepair(p,work);
 for(const [old,bytes]of Object.entries(before)){const archived=[...e.files].find(([p])=>p.endsWith('/'+old.split('/').pop()+'.bin'));assert.ok(archived);assert.deepEqual(archived[1],bytes);}
 for(const [p,bytes]of drafts)assert.deepEqual(e.files.get(p),bytes);assert.ok(e.files.has(b.clip.path));for(let i=0;i<2;i++){const v=JSON.parse(e.files.get(directory(OWNER)+'/index-'+i+'.json'));assert.ok(e.s.forumRepairSupport.validEnvelope(v,OWNER));}
 assert.equal(e.files.has(directory(OWNER)+'/directory-repair-v1.json'),false);assert.ok([...e.files.keys()].some(p=>p.endsWith('/completed.json')));await assert.rejects(e.repair.applyForumDirectoryRepair(p,work),/重新核对/);
});
test('missing, changed and collision positions remain explicit; repair never recreates or overwrites them',async()=>{
 const e=setup(),a=source(e),b=source(e,'missing'),c=source(e,'changed');for(const d of [a,b,c])e.s.rememberForumDraft(d);const state=JSON.parse(e.files.get(directory(OWNER)+'/index-1.json')),entry=state.value.items.find(v=>v.relative.endsWith('/sound.mp3'));e.files.set(directory(OWNER)+'/recycle/'+entry.id+'.mp3',Buffer.alloc(40,8));e.files.delete(b.clip.path);e.files.set(c.clip.path,Buffer.alloc(41,9));e.files.set(directory(OWNER)+'/index-0.json',Buffer.from('bad'));const kept=new Map([...e.files].filter(([p])=>!p.includes('/index-'))),p=await plan(e);assert.equal(p.collisions,1);assert.equal(p.missing,1);assert.equal(p.changed,1);await e.repair.applyForumDirectoryRepair(p,work);for(const [path,bytes]of kept)assert.deepEqual(e.files.get(path),bytes);assert.equal(e.files.has(b.clip.path),false);
});
test('same-size original changes and metadata changes after preview invalidate consent before any commit',async()=>{
 for(const kind of ['original','metadata']){const {e,a}=seed(),p=await plan(e);if(kind==='original'){const bytes=Buffer.from(e.files.get(a.clip.path));bytes[39]^=1;e.files.set(a.clip.path,bytes);}else e.files.set(directory(OWNER)+'/index-0.json',Buffer.from('new metadata'));const before=signature(e.files);await assert.rejects(e.repair.applyForumDirectoryRepair(p,work),/变化/);assert.equal(signature(e.files),before);}
});
test('cancelled and forged inspection/plan handles cannot commit or expose another owner',async()=>{
 const {e}=seed(),before=signature(e.files);await assert.rejects(e.repair.prepareForumDirectoryRepair({...e.repair.inspectForumDirectory(OWNER)},'index-1.json',work),/重新检查/);await assert.rejects(plan(e,undefined,{current:()=>false}),/暂停/);await assert.rejects(e.repair.applyForumDirectoryRepair({},work),/重新核对/);const p=await plan(e);await assert.rejects(e.repair.applyForumDirectoryRepair(p,{current:()=>false}),/暂停/);assert.equal(signature(e.files),before);assert.equal(e.repair.inspectForumDirectory(OTHER).options.length,0);
});
test('a live account refresh failure prevents both prepare and repair writes',async()=>{
 const {e}=seed(),before=signature(e.files),bad={current:()=>true,beforeCommit:async()=>{throw Error('owner changed')}};await assert.rejects(plan(e,undefined,bad),/owner changed/);const p=await plan(e);await assert.rejects(e.repair.applyForumDirectoryRepair(p,bad),/owner changed/);assert.equal(signature(e.files),before);
});
test('active viewers and restart send markers block repair, while acknowledgement works with a damaged index',async()=>{
 const {e,a}=seed(),release=e.s.holdForumFile(a.clip.path);await assert.rejects(plan(e),/仍在使用/);release();e.f.mkdirSync(directory(OWNER)+'/sending');const marker=directory(OWNER)+'/sending/send-12345.json',value={version:1,owner:OWNER,id:'entry-12345',created:new Date().toISOString()};e.files.set(marker,Buffer.from(JSON.stringify({value,checksum:envelope(value,1).checksum})));await assert.rejects(plan(e),/发送/);const expected=e.s.forumFileSends(OWNER);assert.equal(expected.length,1);assert.equal(e.s.acknowledgeForumSends(OWNER,expected,work),1);assert.ok(e.files.has(a.clip.path));await plan(e);
});
test('new, malformed or actively used send holds cannot be acknowledged from a stale list',()=>{
 const {e,a}=seed();e.f.mkdirSync(directory(OWNER)+'/sending');const empty=e.s.forumFileSends(OWNER),path=directory(OWNER)+'/sending/new-12345.json',value={version:1,owner:OWNER,id:'entry-12345',created:new Date().toISOString()};e.files.set(path,Buffer.from(JSON.stringify({value,checksum:envelope(value,1).checksum})));assert.throws(()=>e.s.acknowledgeForumSends(OWNER,empty,work),/变化/);const expected=e.s.forumFileSends(OWNER),release=e.s.holdForumFile(a.clip.path);assert.throws(()=>e.s.acknowledgeForumSends(OWNER,expected,work),/仍在使用/);release();e.files.set(path,Buffer.from('{broken'));assert.throws(()=>e.s.forumFileSends(OWNER),/不完整|不可读|校验|JSON/);assert.ok(e.files.has(path));
});
test('an archive preserves known ownership even if a selected older directory omits a later original',async()=>{
 const e=setup(),a=source(e,'first'),b=source(e,'second');e.s.rememberForumDraft(a);const earlier=Buffer.from(e.files.get(directory(OWNER)+'/index-1.json'));e.s.rememberForumDraft(b);e.s.rememberForumDraft(source(e,'third'));damage(e);e.files.set(directory(OWNER)+'/index-1.json.pending',earlier);await e.repair.applyForumDirectoryRepair(await plan(e,'index-1.json.pending'),work);assert.match(e.s.rememberForumDraft({...b,owner:OTHER}),/归属/);assert.equal((await e.s.forumStorageView(OTHER,'active',0,work)).items.length,0);assert.equal(e.s.rememberForumDraft(b),'');
});
test('a candidate cannot claim an original owned by another readable account',async()=>{
 const {e,a}=seed();const target=JSON.parse(e.files.get(directory(OWNER)+'/index-1.json')).value;e.files.set(directory(OTHER)+'/index-1.json',Buffer.from(JSON.stringify(envelope({...target,owner:OTHER},1))));await assert.rejects(plan(e),/其他账号/);assert.ok(e.files.has(a.clip.path));
});
test('normal registration and file sending cannot overwrite damaged or unfinished metadata',()=>{
 const {e,a}=seed(),before=rawSlots(e);assert.match(e.s.rememberForumDraft(source(e,'new')),/修复/);assert.throws(()=>e.s.beginForumFileShare(OWNER,a.clip.path),/核对/);assert.deepEqual(rawSlots(e),before);
});
test('equal-revision conflicting slots pause cleanup and remain separate explicit choices',async()=>{
 const e=setup();e.s.rememberForumDraft(source(e));e.s.rememberForumDraft(source(e,'next'));const a=JSON.parse(e.files.get(directory(OWNER)+'/index-0.json')),b=JSON.parse(e.files.get(directory(OWNER)+'/index-1.json'));a.revision=b.revision;e.files.set(directory(OWNER)+'/index-0.json',Buffer.from(JSON.stringify(a)));const v=e.repair.inspectForumDirectory(OWNER);assert.equal(v.options.length,2);assert.match((await e.s.forumStorageView(OWNER,'active',0,work)).problem,/目录/);
});
test('oversized metadata and unsafe revision overflow fail before writes',async()=>{
 const {e}=seed(),p=directory(OWNER)+'/index-1.json',v=JSON.parse(e.files.get(p));v.revision=Number.MAX_SAFE_INTEGER;e.files.set(p,Buffer.from(JSON.stringify(v)));const before=signature(e.files);await assert.rejects(plan(e),/版本/);assert.equal(signature(e.files),before);e.files.set(p,Buffer.alloc(262145));assert.throws(()=>e.repair.inspectForumDirectory(OWNER),/读取范围/);
});
test('large checks yield, use bounded reads and stop without writing when cancelled',async()=>{
 const {e,a}=seed(),p=directory(OWNER)+'/index-1.json',v=JSON.parse(e.files.get(p));v.value.items[0].bytes=700000;e.files.set(a.clip.path,Buffer.alloc(700000,1));e.files.set(p,Buffer.from(JSON.stringify(envelope(v.value,v.revision))));let active=true;const read=e.f.readFileSync,lengths=[];e.f.readFileSync=(path,enc,at,n)=>{if(n!==undefined){lengths.push(n);setTimeout(()=>active=false,0);}return read(path,enc,at,n);};const before=signature(e.files);await assert.rejects(plan(e,undefined,{current:()=>active}),/暂停/);assert.ok(lengths.length);assert.ok(Math.max(...lengths)<=262144);assert.equal(signature(e.files),before);
});
test('a verified completed receipt can recover both missing indexes, without listing unknown originals',async()=>{
 const {e}=seed();await e.repair.applyForumDirectoryRepair(await plan(e),work);for(let i=0;i<2;i++)e.files.delete(directory(OWNER)+'/index-'+i+'.json');const v=e.repair.inspectForumDirectory(OWNER);assert.ok(v.options.some(o=>o.key.startsWith('archive:')));await e.repair.applyForumDirectoryRepair(await e.repair.prepareForumDirectoryRepair(v,v.options[0].key,work),work);assert.deepEqual(e.repair.inspectForumDirectory(OWNER).options,[]);
});
test('corrupted completed receipts or archived bytes never authorize a replacement',async()=>{
 for(const corruption of ['receipt','archive']){const {e}=seed();await e.repair.applyForumDirectoryRepair(await plan(e),work);for(let i=0;i<2;i++)e.files.delete(directory(OWNER)+'/index-'+i+'.json');const target=[...e.files.keys()].find(p=>corruption==='receipt'?p.endsWith('/completed.json'):p.endsWith('/index-1.json.bin'));e.files.set(target,Buffer.from('corrupt'));assert.deepEqual(e.repair.inspectForumDirectory(OWNER).options,[]);}
});
test('archive allocation and byte-copy failures leave all current directory slots intact',async()=>{
 const {e}=seed(),p=await plan(e),before=rawSlots(e);e.fail.write=true;await assert.rejects(e.repair.applyForumDirectoryRepair(p,work),/disk full/);assert.deepEqual(rawSlots(e),before);assert.equal(e.files.has(directory(OWNER)+'/directory-repair-v1.json'),false);
});
test('interruption at intent, each index, pending cleanup and final receipt resumes after fresh modules',async t=>{
 for(const stage of ['intent','first','second','pending','receipt','finish'])await t.test(stage,async()=>{
  const {e}=seed();const pending=directory(OWNER)+'/index-0.json.pending';e.files.set(pending,Buffer.from(e.files.get(directory(OWNER)+'/index-1.json')));const p=await plan(e),raw=new Map([...e.files].filter(([p])=>p.includes('/forum-clips/'))),rename=e.f.renameSync,unlink=e.f.unlinkSync,write=e.f.writeFileSync;let failed=false;
  e.f.renameSync=(a,b)=>{if(!failed&&(stage==='intent'&&b.endsWith('/directory-repair-v1.json')||stage==='first'&&b.endsWith('/index-0.json')||stage==='second'&&b.endsWith('/index-1.json'))){failed=true;throw Error('simulated restart');}return rename(a,b);};
  e.f.unlinkSync=p=>{if(!failed&&(stage==='pending'&&p===pending||stage==='finish'&&p.endsWith('/directory-repair-v1.json'))){failed=true;throw Error('simulated restart');}return unlink(p);};
  e.f.writeFileSync=(p,...args)=>{if(!failed&&stage==='receipt'&&p.endsWith('/completed.json')){failed=true;throw Error('simulated restart');}return write(p,...args);};
  await assert.rejects(e.repair.applyForumDirectoryRepair(p,work),/simulated restart/);assert.equal(failed,true);e.f.renameSync=rename;e.f.unlinkSync=unlink;e.f.writeFileSync=write;e.s=reload('services/forum-storage');e.repair=reload('maintenance/services/forum-directory-repair');const inspection=e.repair.inspectForumDirectory(OWNER);assert.equal(inspection.interrupted,true);assert.equal(inspection.options[0].key,'resume');assert.match(e.s.rememberForumDraft(source(e,'arriving')),/修复|校验/);await e.repair.applyForumDirectoryRepair(await e.repair.prepareForumDirectoryRepair(inspection,'resume',work),work);for(const [path,bytes]of raw)assert.deepEqual(e.files.get(path),bytes);assert.equal(e.repair.inspectForumDirectory(OWNER).interrupted,false);
 });
});
test('a new directory write during interrupted repair stops resumption without overwriting it',async()=>{
 const {e}=seed(),p=await plan(e),rename=e.f.renameSync;e.f.renameSync=(a,b)=>{if(b.endsWith('/index-1.json'))throw Error('restart');return rename(a,b);};await assert.rejects(e.repair.applyForumDirectoryRepair(p,work),/restart/);e.f.renameSync=rename;const path=directory(OWNER)+'/index-0.json';e.files.set(path,Buffer.from('new content after restart'));const before=signature(e.files);assert.throws(()=>e.repair.inspectForumDirectory(OWNER),/新的目录/);assert.equal(signature(e.files),before);
});
test('orphan repair scratch files and conflicting active intents stay untouched',async()=>{
 const {e}=seed();e.files.set(directory(OWNER)+'/index-0.json.repair',Buffer.from('unknown'));const before=signature(e.files);assert.throws(()=>e.repair.inspectForumDirectory(OWNER),/未归属/);assert.equal(signature(e.files),before);
});
test('the byte-check budget rejects an oversized selection before reading original contents or writing metadata',async()=>{
 const e=setup();for(let i=0;i<10;i++)e.s.rememberForumDraft(source(e,'bounded-'+i));const keep=directory(OWNER)+'/index-0.json',v=JSON.parse(e.files.get(keep));for(const entry of v.value.items)entry.bytes=16*1048576;e.files.set(keep,Buffer.from(JSON.stringify(envelope(v.value,v.revision))));e.files.set(directory(OWNER)+'/index-1.json',Buffer.from('damaged'));const stat=e.f.statSync,read=e.f.readFileSync;e.f.statSync=path=>{const s=stat(path);return path.endsWith('.mp3')?{size:16*1048576,isFile:()=>true}:s;};let originalReads=0;e.f.readFileSync=(path,...args)=>{if(path.endsWith('.mp3'))originalReads++;return read(path,...args);};const before=rawSlots(e);await assert.rejects(plan(e,'index-0.json'),/128 MiB/);assert.equal(originalReads,0);assert.deepEqual(rawSlots(e),before);
});
test('the archive retention limit never deletes a previous group to make room for another repair',async()=>{
 const {e}=seed();for(let i=0;i<20;i++)e.f.mkdirSync(directory(OWNER)+'/directory-repairs/repair-group-'+String(i).padStart(5,'0'));const before=rawSlots(e),p=await plan(e);await assert.rejects(e.repair.applyForumDirectoryRepair(p,work),/20组/);assert.deepEqual(rawSlots(e),before);assert.equal(e.f.readdirSync(directory(OWNER)+'/directory-repairs').length,20);
});
test('raw corrupted metadata from another owner or an active intent never leaks through error messages',async()=>{
 const {e}=seed();await e.repair.applyForumDirectoryRepair(await plan(e),work);const path=[...e.files.keys()].find(p=>p.endsWith('/completed.json'));e.files.set(path,Buffer.from('{"privateOtherTitle":"do not reveal me"'));const other=source(e,'other',OTHER),warning=e.s.rememberForumDraft(other);assert.match(warning,/旧素材归属/);assert.doesNotMatch(warning,/privateOtherTitle|do not reveal|bird_[a-f0-9]{32}/);e.files.set(directory(OWNER)+'/directory-repair-v1.json',Buffer.from('{"privateOwnTitle":"keep hidden"'));assert.throws(()=>e.repair.inspectForumDirectory(OWNER),err=>!String(err).includes('privateOwnTitle')&&!String(err).includes('keep hidden'));
});
test('Unicode metadata is archived exactly and does not depend on ASCII-only checksums',async()=>{
 const e=setup(),d=source(e);d.clip.name='林间声音🪶.mp3';e.s.rememberForumDraft(d);e.s.rememberForumDraft(source(e,'second'));damage(e);const before=rawSlots(e);await e.repair.applyForumDirectoryRepair(await plan(e),work);for(const [old,raw]of Object.entries(before))assert.deepEqual([...e.files].find(([p])=>p.endsWith('/'+old.split('/').pop()+'.bin'))[1],raw);assert.equal((await e.s.forumStorageView(OWNER,'active',0,work)).items[0].name,'林间声音🪶.mp3');
});
test('a changed archived receipt or source byte snapshot after preview invalidates an archive recovery plan',async()=>{
 const {e}=seed();await e.repair.applyForumDirectoryRepair(await plan(e),work);for(let i=0;i<2;i++)e.files.delete(directory(OWNER)+'/index-'+i+'.json');const inspection=e.repair.inspectForumDirectory(OWNER),p=await e.repair.prepareForumDirectoryRepair(inspection,inspection.options[0].key,work),file=[...e.files.keys()].find(p=>p.endsWith('/index-1.json.bin'));const raw=Buffer.from(e.files.get(file));raw[0]^=1;e.files.set(file,raw);const before=signature(e.files);await assert.rejects(e.repair.applyForumDirectoryRepair(p,work),/变化/);assert.equal(signature(e.files),before);
});
test('a divergent archived plan cannot authorize interrupted resumption or a completed receipt',async()=>{
 const {e}=seed(),p=await plan(e),write=e.f.writeFileSync;e.f.writeFileSync=(path,...args)=>{if(path.endsWith('.repair'))throw Error('restart before slot');return write(path,...args);};await assert.rejects(e.repair.applyForumDirectoryRepair(p,work),/restart/);e.f.writeFileSync=write;const path=[...e.files.keys()].find(p=>p.endsWith('/plan.json'));e.files.set(path,Buffer.from('different archived plan'));assert.throws(()=>e.repair.inspectForumDirectory(OWNER),/计划/);
});
test('the final account check runs after the file reads and blocks a changed owner before archive allocation',async()=>{
 const {e}=seed(),p=await plan(e),before=signature(e.files);let calls=0;await assert.rejects(e.repair.applyForumDirectoryRepair(p,{current:()=>true,beforeCommit:async()=>{if(++calls===2)throw Error('final owner changed')}}),/final owner changed/);assert.equal(calls,2);assert.equal(signature(e.files),before);
});
test('a valid near-limit interrupted revision can resume without allocating an overflowing new revision',async()=>{
 const {e}=seed(),p=await plan(e),write=e.f.writeFileSync;e.f.writeFileSync=(path,...args)=>{if(path.endsWith('.repair'))throw Error('restart before slot');return write(path,...args);};await assert.rejects(e.repair.applyForumDirectoryRepair(p,work),/restart/);e.f.writeFileSync=write;const active=directory(OWNER)+'/directory-repair-v1.json',record=JSON.parse(e.files.get(active));record.value.revision=Number.MAX_SAFE_INTEGER-3;record.checksum=envelope(record.value,1).checksum;const raw=Buffer.from(JSON.stringify(record));e.files.set(active,raw);const saved=[...e.files.keys()].find(p=>p.endsWith('/plan.json'));e.files.set(saved,raw);const inspection=e.repair.inspectForumDirectory(OWNER),next=await e.repair.prepareForumDirectoryRepair(inspection,'resume',work);await e.repair.applyForumDirectoryRepair(next,work);assert.equal(JSON.parse(e.files.get(directory(OWNER)+'/index-1.json')).revision,Number.MAX_SAFE_INTEGER-2);
});
