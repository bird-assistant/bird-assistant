const {environment,build,host}=require('./received-books.cjs');
const OWNER='bird_'+'a'.repeat(32),OTHER='bird_'+'b'.repeat(32),ROOT='/user/bird-assistant-originals',work={current:()=>true};
function reload(path){const p=require.resolve('../../.test-build/'+path+'.js');delete require.cache[p];return require(p);}
function setup(){
 const e=environment(),rename=e.f.renameSync;e.f.renameSync=(a,b)=>{if(e.fail.rename)throw Error('rename failed');e.files.delete(b);rename(a,b);};
 e.f.mkdirSync=path=>{const parts=path.split('/').filter(Boolean);for(let i=1;i<=parts.length;i++)e.dirs.add('/'+parts.slice(0,i).join('/'));};
 wx.getStorageInfoSync=()=>({keys:[...e.store.keys()]});
 const s=reload('services/forum-storage'),repair=reload('maintenance/services/forum-directory-repair');return {...e,s,repair};
}
function source(e,name='sound',owner=OWNER){const path=ROOT+'/forum-clips/'+name+'.mp3',raw=Buffer.alloc(40,7);raw.write('ID3');e.files.set(path,raw);return {...build('field/services/post-clips').blankClipDraft(owner),clip:{kind:'audio',path,name:name+'.mp3',bytes:40,duration:2,width:0,height:0},title:'本机原件',body:'保留文字与原始文件。'};}
const directory=owner=>ROOT+'/forum-storage/'+owner;
function rawSlots(e,owner=OWNER){return Object.fromEntries([...e.files].filter(([p])=>p.startsWith(directory(owner)+'/index-')&&!p.endsWith('.repair')).map(([p,b])=>[p,Buffer.from(b)]));}
function damage(e,owner=OWNER){const slots=Object.keys(rawSlots(e,owner)).filter(p=>!p.endsWith('.pending'));const p=slots[slots.length-1];e.files.set(p,Buffer.from('{broken old bytes'));return p;}
function envelope(value,revision){let h=2166136261;const text=JSON.stringify(value);for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)>>>0;return {revision,value,checksum:h};}
async function plan(e,key,custom=work){const inspection=e.repair.inspectForumDirectory(OWNER);return e.repair.prepareForumDirectoryRepair(inspection,key||inspection.options[0].key,custom);}
function seed(){const e=setup(),a=source(e,'first'),b=source(e,'second');e.s.rememberForumDraft(a);e.s.rememberForumDraft(b);damage(e);return {e,a,b};}
module.exports={setup,source,seed,rawSlots,damage,envelope,plan,directory,reload,OWNER,OTHER,ROOT,work,build,host};
