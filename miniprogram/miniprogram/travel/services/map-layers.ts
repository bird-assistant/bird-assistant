const key='bird-assistant.map.bookmarks-visible.v1';
export function readBookmarksVisible(){try{return wx.getStorageSync(key)!==false;}catch{return true;}}
export function saveBookmarksVisible(visible:boolean){try{wx.setStorageSync(key,visible);}catch{/* Visibility still works in the current view. */}}
