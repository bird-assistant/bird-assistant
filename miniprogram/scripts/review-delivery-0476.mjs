import {execFileSync} from 'node:child_process';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {delivery076Kinds} from './delivery-0476-fixtures.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const regressions=['personalSettings','journalDeck','journalReader','receivedReader','receivedContents','storageFiles','storageRecycle','mixedTransferConsent','birdLibrary','notesOpen','finderCandidate','introTransfer'];
execFileSync(process.execPath,[resolve(root,'scripts/review-delivery-0475.mjs')],{cwd:root,stdio:'inherit',env:{...process.env,BIRD_DELIVERY_FLAG:'--delivery-0476',BIRD_DELIVERY_VERSION:'0.4.76',BIRD_DELIVERY_OUT:process.env.BIRD_DELIVERY_OUT||'docs/design/delivery-0.4.76/browser',BIRD_DELIVERY_STATES:process.env.BIRD_DELIVERY_STATES||[...delivery076Kinds,...regressions].join(',')}});
