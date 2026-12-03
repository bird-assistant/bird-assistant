const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
function fixture(t,source){const root=fs.mkdtempSync(path.join(os.tmpdir(),'bird test output '));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const file=path.join(root,'fixture.cjs');fs.writeFileSync(file,source);return {root,file};}

test('concise test output preserves diagnostics and a successful child summary without printing expected stacks',async t=>{
 const {root,file}=fixture(t,"require('node:test').test('negative-case assertion',()=>{console.warn('FAULT-INJECTION-SENTINEL');});");
 for(const name of ['test-runner.mjs','test-console-reporter.mjs'])fs.copyFileSync(path.join(__dirname,'../scripts',name),path.join(root,name));
 const {runTestFiles}=await import(require('node:url').pathToFileURL(path.join(root,'test-runner.mjs')).href);
 const result=runTestFiles([file],{cwd:root,capture:true});assert.equal(result.status,0);assert.match(result.stdout,/PASS: 1 passed; 0 failed/);assert.doesNotMatch(result.stdout,/FAULT-INJECTION-SENTINEL/);assert.match(fs.readFileSync(result.log,'utf8'),/FAULT-INJECTION-SENTINEL/);const summary=JSON.parse(fs.readFileSync(result.log+'.summary.json'));assert.equal(summary.success,true);assert.equal(summary.counts.tests,1);assert.equal(summary.diagnosticFiles,1);
});
test('a failing assertion stays visible with its location, evidence and nonzero exit status',async t=>{
 const {runTestFiles}=await import('../scripts/test-runner.mjs');const {root,file}=fixture(t,"require('node:test').test('real failure sentinel',()=>{console.error('FAILURE-CONTEXT');require('node:assert/strict').equal(2,1);});");
 const result=runTestFiles([file],{cwd:root,capture:true});assert.notEqual(result.status,0);assert.match(result.stdout,/FAIL: real failure sentinel/);assert.ok(result.stdout.includes(file));assert.match(result.stdout,/2 !== 1/);assert.match(result.stdout,/FAILURE-CONTEXT/);const summary=JSON.parse(fs.readFileSync(result.log+'.summary.json'));assert.equal(summary.success,false);assert.equal(summary.counts.failed,1);assert.match(fs.readFileSync(result.log,'utf8'),/real failure sentinel/);
});
test('uncaught asynchronous errors cannot produce a successful test command',async t=>{
 const {runTestFiles}=await import('../scripts/test-runner.mjs');const {root,file}=fixture(t,"require('node:test').test('unhandled error',async()=>{await new Promise(()=>setImmediate(()=>{throw Error('ASYNC-FAILURE-SENTINEL')}));});");
 const result=runTestFiles([file],{cwd:root,capture:true});assert.notEqual(result.status,0);assert.match(result.stdout,/ASYNC-FAILURE-SENTINEL/);assert.equal(JSON.parse(fs.readFileSync(result.log+'.summary.json')).success,false);
});
test('the compiler wrapper still discovers and compiles real templates with the maintained glob dependency',t=>{
 const {root}=fixture(t,'');fs.writeFileSync(path.join(root,'index.wxml'),'<view class="label">{{title}}</view>');fs.writeFileSync(path.join(root,'index.wxss'),'.label{color:#123456}');fs.writeFileSync(path.join(root,'index.json'),'{}');const compiler=require('miniprogram-compiler');assert.match(compiler.wxmlToJs(root),/\$gwx/);assert.match(compiler.wxssToJs(root),/index\.wxss/);assert.equal(typeof require('glob').sync,'function');
});
