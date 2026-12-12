import {readFileSync,writeFileSync,existsSync,mkdirSync,renameSync,rmSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
/** Text transport preserves binary source assets through the repository connector. */
export function prepareBundledArt(root){
  const folder=resolve(root,'design/bundled-art'),manifest=JSON.parse(readFileSync(resolve(folder,'manifest.json'),'utf8'));
  if(manifest.version!==1||!Array.isArray(manifest.assets))throw new Error('Bundled art manifest is invalid.');
  // Preserve historical source bundles while preparing the exact delivered encoding.
  const overridePath=resolve(folder,'delivery-overrides.json');
  const delivery=existsSync(overridePath)?JSON.parse(readFileSync(overridePath,'utf8')):{version:1,assets:[]};
  if(delivery.version!==1||!Array.isArray(delivery.assets))throw new Error('Bundled art delivery manifest is invalid.');
  const knownPaths=new Set(manifest.assets.map(asset=>asset.path)),overrides=new Map();
  for(const asset of delivery.assets){
    if(!knownPaths.has(asset.path)||overrides.has(asset.path))throw new Error('Bundled art delivery path is invalid or duplicated.');
    overrides.set(asset.path,asset);
  }
  function decode(asset){
    if(!/^[a-z0-9-]+\.(jpg|png)\.b64$/.test(asset.source)||!/^miniprogram\/(?:assets\/companion|paper-art-[abc]\/assets|calendar-art\/assets|journal\/assets\/papers|field\/assets\/badges-v2)\/[a-z0-9-]+\.(jpg|png)$/.test(asset.path))throw new Error('Bundled art path is invalid.');
    const bytes=Buffer.from(readFileSync(resolve(folder,asset.source),'utf8').trim(),'base64');
    if(bytes.length!==asset.bytes||createHash('sha256').update(bytes).digest('hex')!==asset.sha256)throw new Error('Bundled art failed its checksum: '+asset.source);
    return {path:resolve(root,asset.path),bytes,sha:asset.sha256};
  }
  const excluded=[];
  const staged=manifest.assets.map(asset=>{
    const original=decode(asset),replacement=overrides.get(asset.path);
    const prepared=replacement?decode(replacement):original;
    if(asset.path.startsWith('miniprogram/paper-art-')){excluded.push(prepared.path);return null;}
    return prepared;
  }).filter(Boolean);
  for(const path of excluded)rmSync(path,{force:true});
  let written=0;for(const asset of staged){if(existsSync(asset.path)&&createHash('sha256').update(readFileSync(asset.path)).digest('hex')===asset.sha)continue;mkdirSync(dirname(asset.path),{recursive:true});const temporary=asset.path+'.tmp';writeFileSync(temporary,asset.bytes);renameSync(temporary,asset.path);written++;}
  return {assets:staged.length,written};
}
