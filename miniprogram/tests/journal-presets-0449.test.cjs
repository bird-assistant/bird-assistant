const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createRequire}=require('node:module');
const {runInNewContext}=require('node:vm');
const presets=require('../.test-build/services/journal-presets.js');
const m=require('../.test-build/services/journal-model.js');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
test('every background family has three separately composed checked delivery images and matching previews',()=>{
 const all=new Set();for(const ratio of ['3:4','1:1','4:3']){const options=presets.journalPresetOptions(ratio);assert.equal(options.length,10);assert.equal(new Set(options.map(p=>p.id)).size,10);for(const p of options){assert.ok(p.variant.bytes>10000);assert.ok(readFileSync('miniprogram/'+p.package+'/assets/'+p.variant.file).length===p.variant.bytes);assert.ok(readFileSync('miniprogram'+p.thumb).length>200);all.add(p.variant.file);}}
 assert.equal(all.size,30);const badges=require('../.test-build/field/services/badge-art.js').BADGE_ART;assert.equal(Object.values(badges).filter(v=>v.includes('/badges-v2/')).length,10);for(const path of Object.values(badges))assert.ok(readFileSync('miniprogram'+path).length>0);
});
test('a previously retained paper needs no package download; a failed copy preserves the earlier file',async()=>{
 const option=presets.journalPresetOptions('3:4')[0],target='/user/journal-presets-v1/'+option.variant.file;global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>({statSync:p=>{assert.equal(p,target);return {size:option.variant.bytes};}})};
 const old=await presets.prepareJournalPreset(option.id,'3:4');assert.equal(old.src,target);assert.equal(old.persisted,true);assert.equal(old.iw,900);assert.equal(old.ih,1200);await assert.rejects(presets.prepareJournalPreset(option.id,'bad'),/比例/);
 const file=require.resolve('../.test-build/services/journal-presets.js'),real=createRequire(file),loaded=[],files=new Map(),deleted=[];const req=path=>real(path);req.async=path=>{loaded.push(path);return Promise.resolve({ready:true});};
 const fs={statSync:path=>{if(!files.has(path))throw Error('missing');return {size:files.get(path)};},mkdirSync(){},copyFile:o=>{files.set(o.destPath,23);o.fail(Error('disk full'));},unlinkSync:p=>{deleted.push(p);files.delete(p);},renameSync(){throw Error('must not publish');}};
 global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>fs};const exports={};runInNewContext(readFileSync(file,'utf8'),{exports,require:req,wx:global.wx,setTimeout,clearTimeout,console});await assert.rejects(exports.prepareJournalPreset(option.id,'3:4'),/disk full/);assert.equal(loaded.length,1);assert.ok(deleted.every(p=>p.endsWith('.pending')));assert.equal(files.size,0);
});
function host(t){t.mock.timers.enable({apis:['setTimeout']});global.wx={canIUse:()=>false,getStorageSync:()=>'',setStorageSync(){},getWindowInfo:()=>({windowWidth:360,windowHeight:780,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({left:260,top:30,bottom:62}),nextTick:f=>f(),pageScrollTo(){}};
 let d;global.Page=v=>d=v;const file=require.resolve('../.test-build/journal/editor/index.js');delete require.cache[file];require(file);const p={data:structuredClone(d.data),setData(v){Object.assign(this.data,v);},getTabBar:()=>({setData(){}})};for(const[k,v]of Object.entries(d))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);registerPage(p);p.onLoad();p._active=true;p.openDocument(m.makeJournal([],'Paper test'),true);return p;
}
test('applying dark paper adapts text only when chosen, is one undo step and retains independent original colors',async t=>{
 const p=host(t),before=m.journalContent(p.data.doc);t.mock.method(presets,'prepareJournalPreset',async()=>require('../.test-build/services/journal-background.js').newJournalBackground('/user/dark.jpg',900,1200,true));
 await p.choosePresetBackground({currentTarget:{dataset:{id:'midnight-botanical'}}});assert.equal(p.data.doc.backgroundImage.src,'/user/dark.jpg');assert.equal(p.data.doc.backgroundImage.textureOpacity,0);assert.equal(p._past.length,1);assert.ok(p.data.doc.elements.filter(e=>e.type==='text').every(e=>e.color==='#e8edda'));p.undo();assert.deepEqual(m.journalContent(p.data.doc),before);
 p.data.presetMatchInk=false;await p.choosePresetBackground({currentTarget:{dataset:{id:'midnight-botanical'}}});assert.equal(p.data.doc.elements[0].color,before.elements[0].color);
});
test('a paper download completing on another page cannot replace that page background or alter its text',async t=>{
 const p=host(t);let resolve;t.mock.method(presets,'prepareJournalPreset',()=>new Promise(r=>resolve=r));const pending=p.choosePresetBackground({currentTarget:{dataset:{id:'willow-linen'}}});p.applyPageChange('add');const before=m.journalContent(p.data.doc);resolve(require('../.test-build/services/journal-background.js').newJournalBackground('/user/late.jpg',900,1200,true));await pending;assert.deepEqual(m.journalContent(p.data.doc),before);assert.equal(p.data.backgroundPicking,false);
});
