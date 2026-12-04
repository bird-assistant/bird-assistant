import {readFileSync,writeFileSync,existsSync,mkdirSync,renameSync,rmSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
/** Text transport preserves binary source assets through the repository connector. */
export function prepareBundledArt(root){
  const folder=resolve(root,'design/bundled-art'),manifest=JSON.parse(readFileSync(resolve(folder,'manifest.json'),'utf8'));
  if(manifest.version!==1||!Array.isArray(manifest.assets))throw new Error('Bundled art manifest is invalid.');
  const staged=manifest.assets.map(asset=>{
    if(!/^[a-z0-9-]+\.(jpg|png)\.b64$/.test(asset.source)||!/^miniprogram\/(?:assets\/companion|paper-art-[abc]\/assets|calendar-art\/assets|journal\/assets\/papers|field\/assets\/badges-v2)\/[a-z0-9-]+\.(jpg|png)$/.test(asset.path))throw new Error('Bundled art path is invalid.');
    const bytes=Buffer.from(readFileSync(resolve(folder,asset.source),'utf8').trim(),'base64');
    if(bytes.length!==asset.bytes||createHash('sha256').update(bytes).digest('hex')!==asset.sha256)throw new Error('Bundled art failed its checksum: '+asset.source);
    if(asset.path.startsWith('miniprogram/paper-art-')){
      rmSync(resolve(root,asset.path),{force:true});
      return null;
    }
    return {path:resolve(root,asset.path),bytes,sha:asset.sha256};
  }).filter(Boolean);
  let written=0;for(const asset of staged){if(existsSync(asset.path)&&createHash('sha256').update(readFileSync(asset.path)).digest('hex')===asset.sha)continue;mkdirSync(dirname(asset.path),{recursive:true});const temporary=asset.path+'.tmp';writeFileSync(temporary,asset.bytes);renameSync(temporary,asset.path);written++;}
  return {assets:staged.length,written};
}
