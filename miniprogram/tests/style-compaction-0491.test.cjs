const {test}=require('node:test'),assert=require('node:assert/strict');
const {mkdtempSync,writeFileSync,rmSync}=require('node:fs'),{tmpdir}=require('node:os'),{join}=require('node:path');
const tooling=import('../scripts/compact-styles.mjs');
test('compaction preserves WXSS late quoted imports in order and still compiles with WCSC',async()=>{
 const {compactStyle}=await tooling,{compileTemplates}=await import('../scripts/compile-templates.mjs');
 const source='@import "before.wxss";\n.page { color: red; }\n@import "after.wxss";\n.page { color: green; }',output=compactStyle(source);
 assert.ok(output.indexOf('@import "before.wxss";')<output.indexOf('color:red'));assert.ok(output.indexOf('color:red')<output.indexOf('@import "after.wxss";'));assert.ok(output.indexOf('@import "after.wxss";')<output.indexOf('color:green'));assert.doesNotMatch(output,/@import url|BIRD_WXSS_IMPORT/);
 const root=mkdtempSync(join(tmpdir(),'bird-wxss-import-'));try{for(const [path,data]of Object.entries({'page.wxml':'<view class="page"/>','page.json':'{}','page.wxss':output,'before.wxss':'.page{margin:1rpx}','after.wxss':'.page{padding:2rpx}'}))writeFileSync(join(root,path),data);assert.doesNotThrow(()=>compileTemplates(root));}finally{rmSync(root,{recursive:true,force:true});}
});
test('string contents, license comments, custom values, selector order and rpx units survive',async()=>{
 const {compactStyle}=await tooling,output=compactStyle('/*! licensed */\n.a { --label: "@import x;  keep two spaces"; width: calc(100% - 8rpx); }\n.a { color: red; }\n.a { color: green; }');assert.match(output,/licensed/);assert.match(output,/"@import x;  keep two spaces"/);assert.match(output,/calc\(100% - 8rpx\)/);assert.ok(output.indexOf('color:red')<output.indexOf('color:green'));
});
test('generated styles stay synchronized with readable authoring sources',async()=>{const {buildStyles}=await tooling,result=buildStyles({check:true});assert.deepEqual(result.stale,[]);assert.equal(result.files,JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname,'../styles/manifest.json'),'utf8')).length);assert.ok(result.files>=24);assert.ok(result.savedBytes>10000);});
test('zero-percent gradient stops, zero units and color literals are preserved',async()=>{const {compactStyle}=await tooling,output=compactStyle('.a{background:linear-gradient(135deg,#285b49 0%,#1d4939 100%);margin:0px;color:#ffffff;opacity:0.80}');assert.match(output,/#285b49 0%/);assert.match(output,/margin:0px/);assert.match(output,/color:#ffffff/);assert.match(output,/opacity:0.80/);});
