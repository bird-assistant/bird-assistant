const {test}=require('node:test'),assert=require('node:assert/strict');
const fonts=require('../.test-build/services/journal-fonts.js');
const appearance=require('../.test-build/services/journal-appearance.js');
const {journalFontRuns}=require('../.test-build/services/journal-font-catalog.js');
const {journalThumbnail}=require('../.test-build/services/journal-thumbnail.js');
const {makeJournal}=require('../.test-build/services/journal-model.js');
const {renderJournal}=require('../.test-build/services/journal-render.js');
const sample='黑天鹅把每一次发现，留在纸上。';
function row(font){return {text:sample,font,size:28,y:12,bold:true,italic:true,underline:true,color:'#315840',textAlign:'center'};}
for(const font of ['serif','hand','brush','running','cursive']){
 test(font+' uses one uniform fallback until every shard in this WebView is ready',t=>{
  t.mock.method(fonts,'journalFontReady',()=>false);
  const v=appearance.journalLineView(row(font),.5);assert.equal(v.runs.length,1);assert.equal(v.runs[0].text,sample);assert.doesNotMatch(v.runs[0].style,/Yuji/);assert.match(v.style,/font-size:16px/);assert.match(v.style,/scale\(0\.875\)/);assert.match(v.style,/font-weight:700/);assert.match(v.style,/text-align:center/);
 });
 test(font+' WebView runs match the exact Canvas shard sequence after loading',t=>{
  t.mock.method(fonts,'journalFontReady',()=>true);
  const v=appearance.journalLineView(row(font)),runs=journalFontRuns(font,sample);assert.equal(v.runs.map(r=>r.text).join(''),sample);assert.deepEqual(v.runs.map(r=>r.family),runs.map(r=>r.family));assert.ok(v.runs.length>3);for(const run of v.runs)assert.match(run.family,/^"Yuji\w+S\d+",serif$/);
 });
}
test('thumbnail reprojection switches all runs after readiness without changing the editable original',t=>{
 const d=makeJournal([],sample),before=structuredClone(d);let ready=false;t.mock.method(fonts,'journalFontReady',()=>ready);
 const cold=journalThumbnail(d);ready=true;const warm=journalThumbnail(d);assert.deepEqual(d,before);
 const collect=p=>p.elements.filter(e=>e.type==='text').flatMap(e=>e.rows).flatMap(r=>r.runs);
 assert.ok(collect(cold).every(run=>!run.family.includes('Yuji')));assert.ok(collect(warm).some(run=>run.family.includes('YujiBrush')));
});
test('a font-incomplete Canvas cover never consults a partially loaded custom stack',async t=>{
 t.mock.method(fonts,'prepareJournalFonts',async()=>false);global.wx={};const d=makeJournal([],sample);d.paper='plain';d.elements=d.elements.filter(e=>e.type==='text');const before=structuredClone(d),painted=[];
 const ctx=new Proxy({fillText(text){painted.push({text,font:this.font});}},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
 const r=await renderJournal({getContext:()=>ctx},d,{allowFontFallback:true});assert.equal(r.fontsReady,false);assert.ok(painted.length);assert.ok(painted.every(line=>!line.font.includes('Yuji')));assert.deepEqual(d,before);
});
test('native export refuses a failed custom font even on a runtime without require.async',async t=>{
 t.mock.method(fonts,'prepareJournalFonts',async()=>false);global.wx={loadFontFace(){}};let painted=false;await assert.rejects(renderJournal({getContext(){painted=true;}},makeJournal([],sample)),/字体暂未载入/);assert.equal(painted,false);
});
test('old cover cache is invalidated without changing journal storage identity',()=>{
 const shelf=require('../.test-build/services/journal-shelf.js');assert.notEqual(shelf.JOURNAL_PREVIEW_RENDERER,'cover-0453-soft-ink');assert.equal(shelf.JOURNAL_SHELF_KEY,'bird-assistant.journal.shelf.v1');
});

test('a page-owned thumbnail cannot borrow another Page wrapper’s readiness',t=>{
 const owner={},other={};t.mock.method(fonts,'journalFontReady',(_font,_scope,page)=>page===owner);const d=makeJournal([],sample);
 const runs=p=>p.elements.filter(e=>e.type==='text').flatMap(e=>e.rows).flatMap(r=>r.runs);
 assert.ok(runs(journalThumbnail(d,196,owner)).some(r=>r.family.includes('Yuji')));assert.ok(runs(journalThumbnail(d,196,other)).every(r=>!r.family.includes('Yuji')));
});
