import {spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),backend=process.env.BIRD_CONTEXT_BACKEND||resolve(root,'../backend');
const run=(command,args,cwd,env=process.env)=>{const r=spawnSync(command,args,{cwd,env,stdio:'inherit'});if(r.error)throw r.error;if(r.status!==0)process.exit(r.status??1);};
run(process.execPath,['node_modules/typescript/bin/tsc','--noEmit','false','--module','Node16','--moduleResolution','Node16','--outDir','.test-build','--rootDir','miniprogram'],root);
run(process.env.BIRD_CONTEXT_PYTHON||'python',['scripts/test_journal_context_http.py','--client-root',root,'--goals'],backend,{...process.env,PYTHONPATH:resolve(backend,'src')});
