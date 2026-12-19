// Optional desktop repair for the English IDE. Never part of the mini-program bundle.
// Pass the exact File System folder for <local AppID>/usr/miniprogramLog.
// Default is inspection only. Exit DevTools first before using --archive-closed-logs.
import {lstatSync,realpathSync,readdirSync,readFileSync,renameSync,mkdirSync,mkdtempSync} from 'node:fs';
import {homedir} from 'node:os';
import {basename,dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=fileURLToPath(import.meta.url);
const config=join(dirname(here),'..','project.config.json');
function requireSafe(condition,message){
  if(!condition)throw Error(message);
}
function plainDirectory(path){
  const info=lstatSync(path);
  requireSafe(info.isDirectory()&&!info.isSymbolicLink()&&relative(realpathSync.native(path),path)==='','Unexpected link or directory.');
  return info;
}
function inspectLogs(path,appid){
  requireSafe(/^wx[0-9a-f]{16}$/.test(appid)&&isAbsolute(path)&&!path.startsWith('\\\\')&&!path.startsWith('//')&&!path.split(/[\\/]/).some(x=>x==='..'||x==='.'),
    'Select the exact local project log directory.');
  const dir=resolve(path),usr=dirname(dir),project=dirname(usr);
  requireSafe(basename(dir)==='miniprogramLog'&&basename(usr)==='usr'&&basename(project)===appid,'Directory does not match this project.');
  plainDirectory(project);plainDirectory(usr);
  const root=plainDirectory(dir);
  let bytes=0;
  const entries=readdirSync(dir).sort().map(name=>{
    const stat=lstatSync(join(dir,name));
    requireSafe(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1,'Unexpected entry in log directory.');
    bytes+=stat.size;
    return [name,stat.ino,stat.size,stat.mtimeMs];
  });
  const recognized=entries.every(([name])=>/^(?:(?:miniProgramLog|log)[-_0-9.]*|[\w.-]+\.log(?:\.\d+)?|\d{6,})$/i.test(name));
  return {dir,project,device:root.dev,identity:JSON.stringify([root.ino,entries]),summary:{files:entries.length,bytes,recognized}};
}

export function devtoolsLogs(path,{archive=false,configFile=config,home=homedir()}={}){
  const appid=JSON.parse(readFileSync(configFile,'utf8').replace(/^\uFEFF/,'')).appid;
  const before=inspectLogs(path,appid);
  if(!archive)return before.summary;
  requireSafe(before.summary.recognized&&before.summary.bytes>0,'Unrecognized or empty logs. No move.');
  const parent=realpathSync.native(home);
  const toParent=relative(before.project,parent);
  requireSafe((toParent==='..'||toParent.startsWith('..'+sep))&&plainDirectory(parent).dev===before.device,
    'The archive must be outside simulator data on the same volume.');
  // Same-volume directory rename leaves a complete, private, reversible local copy.
  const backup=mkdtempSync(join(parent,'Bird-DevTools-logs-'));
  const again=inspectLogs(path,appid);
  requireSafe(again.identity===before.identity,'Logs changed. Exit DevTools and inspect again.');
  renameSync(before.dir,join(backup,'miniprogramLog'));
  try{mkdirSync(before.dir);}catch{
    return {...before.summary,archiveFolder:basename(backup),warning:'Logs archived. Check the empty directory before reopening.'};
  }
  return {...before.summary,archiveFolder:basename(backup)};
}

if(process.argv[1]&&resolve(process.argv[1])===here){
  try{
    const [folder,flag,...extra]=process.argv.slice(2);
    requireSafe(folder&&!extra.length&&(flag===undefined||flag==='--archive-closed-logs'),'Invalid arguments.');
    const summary=devtoolsLogs(folder,{archive:!!flag});
    console.log('[Bird DevTools logs]',JSON.stringify(summary));
  }catch{
    console.error('Stopped. Check project AppID, exact log directory, file types and permissions. Keep the project data intact.');
    process.exitCode=1;
  }
}
