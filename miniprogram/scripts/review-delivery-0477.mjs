import {execFileSync} from 'node:child_process';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {delivery077Kinds} from './delivery-0477-fixtures.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const regressions=['finderCandidate','finderUnmapped','finderEvidence','finderDeparture','finderDensity','tripCandidate','deviceStorageReady','journalReader','receivedReader','mixedNine','notesOpen','birdLibrary'];
execFileSync(process.execPath,[resolve(root,'scripts/review-delivery-0475.mjs')],{cwd:root,stdio:'inherit',env:{...process.env,BIRD_DELIVERY_FLAG:'--delivery-0477',BIRD_DELIVERY_VERSION:'0.4.77',BIRD_DELIVERY_OUT:process.env.BIRD_DELIVERY_OUT||'docs/design/delivery-0.4.77/browser',BIRD_DELIVERY_STATES:process.env.BIRD_DELIVERY_STATES||[...delivery077Kinds,...regressions].join(',')}});
