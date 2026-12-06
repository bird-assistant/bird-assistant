// Older editor-controller fixtures model native save completion, not image decoding.
// Keep that boundary explicit after persistence moved into the journal subpackage.
// The byte-verified copy/checkpoint/index behavior has separate integration tests.
const originals=require('../../.test-build/journal/services/journal-originals.js');
originals.preserveJournalImage=(path)=>require('../../.test-build/services/media.js').persistImage(path);
