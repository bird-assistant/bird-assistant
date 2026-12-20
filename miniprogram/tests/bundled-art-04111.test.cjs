const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const sourceManifest=JSON.parse(fs.readFileSync(path.join(root,'design/bundled-art/manifest.json'),'utf8'));
const delivery=JSON.parse(fs.readFileSync(path.join(root,'design/bundled-art/delivery-overrides.json'),'utf8'));
const originals=sourceManifest.assets.filter(asset=>delivery.assets.some(item=>item.path===asset.path));

function fixture(t){
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'bird-bundled-04111-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const copy=file=>{const destination=path.join(folder,file);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.copyFileSync(path.join(root,file),destination);};
  for(const file of ['scripts/setup.mjs','scripts/bundled-art.mjs'])copy(file);
  for(const asset of [...originals,...delivery.assets])copy('design/bundled-art/'+asset.source);
  for(const asset of delivery.assets)copy(asset.path);
  fs.writeFileSync(path.join(folder,'design/bundled-art/manifest.json'),JSON.stringify({version:1,assets:originals}));
  fs.writeFileSync(path.join(folder,'design/bundled-art/delivery-overrides.json'),JSON.stringify(delivery));
  fs.writeFileSync(path.join(folder,'project.config.template.json'),JSON.stringify({appid:'touristappid'}));
  return folder;
}
const read=(folder,file)=>fs.readFileSync(path.join(folder,file));
const legacy=(folder,asset)=>Buffer.from(read(folder,'design/bundled-art/'+asset.source).toString().trim(),'base64');
const canonical=(folder,asset)=>Buffer.from(read(folder,'design/bundled-art/'+asset.source).toString().trim(),'base64');
const load=async folder=>(await import(pathToFileURL(path.join(folder,'scripts/bundled-art.mjs')).href)).prepareBundledArt;
const writeDelivery=(folder,value)=>fs.writeFileSync(path.join(folder,'design/bundled-art/delivery-overrides.json'),JSON.stringify(value));
const git=(folder,...args)=>execFileSync('git',args,{cwd:folder,encoding:'utf8',stdio:'pipe'}).trim();

test('real Git checkout stays clean after two actual setup commands and preserves private config',async t=>{
  const folder=fixture(t);
  fs.writeFileSync(path.join(folder,'.gitignore'),'/project.config.json\n');
  const config={appid:'wx0123456789abcdef',libVersion:'3.17.2',setting:{localChoice:true}};
  fs.writeFileSync(path.join(folder,'project.config.json'),JSON.stringify(config));
  git(folder,'init');git(folder,'config','core.autocrlf','true');git(folder,'add','.');
  git(folder,'-c','user.name=Bird fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture');
  const before=delivery.assets.map(asset=>read(folder,asset.path));
  for(let run=0;run<2;run++){
    const output=execFileSync(process.execPath,['scripts/setup.mjs'],{cwd:folder,encoding:'utf8'});
    assert.match(output,/0 prepared/);assert.equal(git(folder,'status','--porcelain'),'');
    assert.deepEqual(JSON.parse(read(folder,'project.config.json')),config);
    delivery.assets.forEach((asset,index)=>assert.deepEqual(read(folder,asset.path),before[index]));
  }
});

test('missing, corrupt and legacy-generated PNGs rebuild to exact delivered bytes then become no-ops',async t=>{
  assert.equal(originals.length,delivery.assets.length);
  const folder=fixture(t),prepare=await load(folder);
  fs.unlinkSync(path.join(folder,delivery.assets[0].path));
  fs.writeFileSync(path.join(folder,delivery.assets[1].path),'corrupt');
  const old=originals.find(asset=>asset.path===delivery.assets[2].path);
  fs.writeFileSync(path.join(folder,old.path),legacy(folder,old));
  assert.deepEqual(prepare(folder),{assets:delivery.assets.length,written:3});
  for(const asset of delivery.assets)assert.deepEqual(read(folder,asset.path),canonical(folder,asset));
  assert.deepEqual(prepare(folder),{assets:originals.length,written:0});
});

test('corrupt delivery transport fails before replacing any existing destination',async t=>{
  const folder=fixture(t),prepare=await load(folder),before=delivery.assets.map(asset=>read(folder,asset.path));
  fs.writeFileSync(path.join(folder,'design/bundled-art/'+delivery.assets.at(-1).source),'Y29ycnVwdA==');
  assert.throws(()=>prepare(folder),/checksum/);
  delivery.assets.forEach((asset,index)=>assert.deepEqual(read(folder,asset.path),before[index]));
});

test('legacy source checksum remains mandatory even when a valid delivery override exists',async t=>{
  const folder=fixture(t),prepare=await load(folder);
  fs.writeFileSync(path.join(folder,'design/bundled-art/'+originals[0].source),'Y29ycnVwdA==');
  assert.throws(()=>prepare(folder),/checksum/);
});

test('unknown, duplicate, traversing or wrong-version delivery entries are rejected',async t=>{
  const folder=fixture(t),prepare=await load(folder),first=delivery.assets[0];
  for(const value of [
    {version:2,assets:[]},
    {version:1,assets:[{...first,path:'miniprogram/assets/companion/unlisted.png'}]},
    {version:1,assets:[first,first]},
    {version:1,assets:[{...first,source:'../escape.png.b64'}]}
  ]){writeDelivery(folder,value);assert.throws(()=>prepare(folder),/manifest|path/);}
});

test('older source-only bundles remain supported when delivery metadata is absent',async t=>{
  const folder=fixture(t),prepare=await load(folder);
  fs.unlinkSync(path.join(folder,'design/bundled-art/delivery-overrides.json'));
  assert.deepEqual(prepare(folder),{assets:originals.length,written:originals.length});
  for(const asset of originals)assert.deepEqual(read(folder,asset.path),legacy(folder,asset));
  assert.deepEqual(prepare(folder),{assets:originals.length,written:0});
});
