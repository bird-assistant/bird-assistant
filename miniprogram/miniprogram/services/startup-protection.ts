import {reconcileCaptureReceipts} from './capture-receipts';
import {validPostShelf} from './post-draft';
import {validFieldNotes} from './field-notes';
import {validNoteFolders} from './note-folders';
import {validJournalCollection} from './journal-model';
import {validSavedPlaces} from './saved-places';
import {migrateProtectedCollections} from './protected-local-data';
/** Loaded after App.onLaunch returns; no login/network and no repeated parsing of both complete snapshots. */
export function protectLocalCollections(){reconcileCaptureReceipts();migrateProtectedCollections({posts:validPostShelf,journals:validJournalCollection,places:validSavedPlaces,notes:validFieldNotes,folders:validNoteFolders});}
