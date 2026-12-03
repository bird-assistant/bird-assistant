import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import {resolve,dirname} from 'node:path';

export function runTestFiles(files,{cwd=process.cwd(),outputDirectory='.test-output',capture=false,verbose=false}={}){
  const log=resolve(cwd,outputDirectory,'tests.log');mkdirSync(dirname(log),{recursive:true});
  // A file URL also works for Windows drive letters and paths containing spaces.
  const reporter=new URL('./test-console-reporter.mjs',import.meta.url).href;
  // This is a new CLI run, including when an integration test invokes it.
  const env={...process.env,BIRD_TEST_FULL_LOG:log};delete env.NODE_TEST_CONTEXT;
  const result=spawnSync(process.execPath,['--test','--test-concurrency='+Math.min(4,availableParallelism()),
    '--test-reporter='+reporter,'--test-reporter=spec','--test-reporter-destination=stdout',
    '--test-reporter-destination='+log,...files],{cwd,stdio:capture?'pipe':'inherit',encoding:'utf8',
    maxBuffer:8*1024*1024,env});
  if(verbose&&!capture)process.stdout.write(readFileSync(log,'utf8'));
  return {...result,log};
}
