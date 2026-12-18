// Paste into WeChat DevTools > Console. Counts only. No changes to files or storage.
(async function birdStorage() {
  const report = {inventory: 'unavailable', savedList: 'unavailable', keyValueKiB: null, files: 0, bytes: 0, groups: {}};
  try {
    const {currentSize, limitSize} = wx.getStorageInfoSync();
    report.keyValueKiB = {used: currentSize, limit: limitSize};
  } catch {}
  try {
    const fs = wx.getFileSystemManager(), root = wx.env.USER_DATA_PATH, seen = new Set();
    const read = (method, options) => new Promise(resolve => {
      const timer = setTimeout(() => resolve(null), 8000);
      const done = data => { clearTimeout(timer); resolve(data); };
      try { fs[method]({...options, success: done, fail: () => done(null)}); } catch { done(null); }
    });
    const group = path => {
      if (/^(bird-assistant-originals|portable-originals)\//.test(path)) return 'originals';
      if (/^journal-previews\//.test(path)) return 'legacyCovers';
      if (/^journal-presets-v1\//.test(path)) return 'papers';
      if (/^(display-media-cache|guide-photo-cache-v1|bird-private-photo-previews)\//.test(path)) return 'previews';
      if (/^(journal-exports\/|post-media-exports\/|readonly-exports\/|canvas-)/.test(path)) return 'outputs';
      return 'other';
    };
    const add = (name, bytes) => {
      if (typeof name !== 'string' || !Number.isFinite(bytes) || bytes < 0) return false;
      const path = (name.startsWith(root + '/') ? name.slice(root.length) : name).replace(/^\/+/, '');
      if (!path || seen.has(path)) return true;
      seen.add(path);
      const key = group(path), row = report.groups[key] || (report.groups[key] = {files: 0, bytes: 0});
      row.files++; row.bytes += bytes; report.files++; report.bytes += bytes;
      return true;
    };
    const [tree, saved] = await Promise.all([read('stat', {path: root, recursive: true}), read('getSavedFileList', {})]);
    if (Array.isArray(tree?.stats)) {
      report.inventory = 'ok';
      for (const {path, stats} of tree.stats) {
        if (!stats || typeof stats.isFile !== 'function') { report.inventory = 'partial'; continue; }
        if (stats.isFile() && !add(path, stats.size)) report.inventory = 'partial';
      }
    }
    if (Array.isArray(saved?.fileList)) {
      report.savedList = 'ok';
      for (const {filePath, size} of saved.fileList) if (!add(filePath, size)) report.savedList = 'partial';
    }
  } catch { report.inventory = 'partial'; }
  console.log('[Bird storage]', JSON.stringify(report));
  return report;
})()
