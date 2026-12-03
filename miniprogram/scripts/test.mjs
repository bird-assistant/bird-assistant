import {spawnSync} from 'node:child_process';
import {rmSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runTestFiles} from './test-runner.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2);
if(args.some(arg=>arg!=='--verbose'))throw new Error('Usage: npm test -- [--verbose]');
rmSync(resolve(root,'.test-build'),{recursive:true,force:true});
// Keep modern Node options in the pinned CLI, not DevTools' older config reader.
const compile=spawnSync(process.execPath,[resolve(root,'node_modules/typescript/bin/tsc'),'--noEmit','false','--module','Node16','--moduleResolution','Node16','--outDir','.test-build','--rootDir','miniprogram'],{cwd:root,stdio:'inherit'});
if(compile.status!==0)process.exit(compile.status||1);
const tests=readdirSync(resolve(root,'tests')).filter(name=>name.endsWith('.test.cjs')).map(name=>resolve(root,'tests',name));
const result=runTestFiles(tests,{cwd:root,verbose:args.includes('--verbose')});
if(result.error)console.error('Test runner could not start:',result.error.message);
process.exit(result.status??1);
