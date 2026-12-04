import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyJournalFontAssets} from './journal-font-assets.mjs';

const root=fileURLToPath(new URL('../', import.meta.url));
const output=process.argv[2];
for (const face of verifyJournalFontAssets(root)) {
  for (const part of face.parts) {
    const extension=part.decoded.toString('ascii',0,4)==='OTTO'?'otf':'ttf';
    writeFileSync(join(output,`${part.decodedSha256}-${part.family}.${extension}`),part.decoded);
  }
  const directory=join(root,'design/journal-fonts',face.packageRoot);
  const license=[directory,join(directory,'assets')].flatMap(folder=>readdirSync(folder).filter(name=>name.endsWith('.txt')).map(name=>join(folder,name)))[0];
  writeFileSync(join(output,face.family+'-OFL.txt'),readFileSync(license));
}
