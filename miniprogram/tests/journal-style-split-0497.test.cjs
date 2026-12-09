const {test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs');
const tooling=import('../scripts/journal-style-split.mjs'),compact=import('../scripts/compact-styles.mjs');
test('journal style partition keeps declarations, literals, import positions and all keyframes',async()=>{
 const {splitJournalStyle}=await tooling,{styleTokens}=await compact;
 const source='/*! licence */\n@import "before.wxss";.shelf,.editor{--copy:"a  b; }";width:calc(100% - 8rpx);color:red}.editor{color:blue}@import "late.wxss";@media(min-width:600px){.editor{width:99px}.shelf{width:80px}}@keyframes editor-motion{from{opacity:0}to{opacity:1}}';
 const r=splitJournalStyle(source,new Set(['shelf']));assert.equal(styleTokens(source),styleTokens(r.roundtrip));
 assert.match(r.source,/licence/);assert.match(r.source,/"a  b; }"/);assert.match(r.source,/@keyframes editor-motion/);assert.doesNotMatch(r.source,/\.editor/);assert.match(r.source,/@media/);assert.ok(r.source.indexOf('color:red')<r.source.indexOf('@import "late.wxss"'));assert.match(r.source,/width:80px/);assert.doesNotMatch(r.source,/99px/);
});
test('partition conservatively retains functional, attribute, dynamic and unknown selectors',async()=>{
 const {classInventory,splitJournalStyle}=await tooling;
 const source='.shelf:not(.hidden){color:red}[class~="unknown"]{color:blue}.paper-depart-delete{opacity:.5}.share-text.hand{font-size:12px}.editor{width:2px}';
 const classes=classInventory(['<view class="shelf {{uiThemeClass}}"><view class="share-text {{item.font}}"/></view>']);
 const r=splitJournalStyle(source,classes);assert.match(r.source,/:not\(\.hidden\)/);assert.match(r.source,/unknown/);assert.match(r.source,/paper-depart-delete/);assert.match(r.source,/share-text.hand/);assert.doesNotMatch(r.source,/\.editor/);
 const unknown=classInventory(['<view class="{{laterComputedClass}}"/>']);assert.match(splitJournalStyle('.future{width:2px}',unknown).source,/\.future/);
});
test('class inventory follows ternary outputs and hover/placeholder classes without guessing variable outputs',async()=>{
 const {classInventory,splitJournalStyle}=await tooling;
 const a=classInventory(['<view class="base {{selected ? \'picked\' : \'\'}}" hover-class="pressed" placeholder-class="hint"/>']);
 for(const c of ['base','picked','pressed','hint'])assert.ok(a.has(c));assert.doesNotMatch(splitJournalStyle('.absent{color:red}',a).source,/absent/);
 const b=classInventory(['<view class="{{selected ? variableName : \'\'}}"/>']);assert.match(splitJournalStyle('.keep{color:red}',b).source,/keep/);
});
test('the editor retains the complete original style tokens while main shelf generation stays reproducible',async()=>{
 const {buildStyles,styleTokens}=await compact,r=buildStyles({check:true});assert.deepEqual(r.stale,[]);assert.ok(r.journalShelf.removedSelectors>500);
 const full=readFileSync('styles/authoring/journal/editor/base.wxss','utf8'),runtime=readFileSync('miniprogram/journal/editor/base.wxss','utf8');assert.equal(styleTokens(full),styleTokens(runtime));
 assert.match(readFileSync('miniprogram/journal/editor/index.wxss','utf8'),/@import '\.\/base.wxss'/);
 assert.ok(Buffer.byteLength(readFileSync('miniprogram/pages/journal/index.wxss','utf8'))<55000);
});
