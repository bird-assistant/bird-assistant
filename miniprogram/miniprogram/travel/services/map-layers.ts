import {spaceStorage} from '../../services/local-space';
const key='bird-assistant.map.bookmarks-visible.v1';
export function readBookmarksVisible(){try{return spaceStorage.getStorageSync(key)!==false;}catch{return true;}}
export function saveBookmarksVisible(visible:boolean){try{spaceStorage.setStorageSync(key,visible);}catch{/* Visibility still works in the current view. */}}
