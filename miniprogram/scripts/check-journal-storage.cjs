// After npm test. Run the real shelf controller against synthetic decks and native-file failures.
// Counts app-owned files only. The host does not measure actual WeChat storage or memory.
const assert = require('node:assert/strict');
const {environment, build, host} = require('../tests/helpers/received-books.cjs');
const {store, writes, f} = environment();
const model = build('services/journal-model');
const page = host('pages/journal');
const live = new Set();
const originals = new Map();
let created = 0, removed = 0, peak = 0, copies = 0, quota = 0, transitions = 0;

page.scheduleDeckThumbnail = () => {};
page._documents = Array.from({length: 15}, (_, i) => {
  const d = model.makeJournal([], 'Page ' + i);
  const key = 'bird-assistant.journal.preview.v1.' + d.id;
  store.set(key, d);
  originals.set(key, structuredClone(d));
  return {id:d.id, title:d.title, ratio:d.ratio, updatedAt:d.updatedAt, revision:'a'};
});
page.data.libraryRows = page._documents;
const unexpectedRemovals = [];
f.unlinkSync = path => {
  if (!live.delete(path)) unexpectedRemovals.push(path);
  else removed++;
};
f.copyFile = () => {
  copies++;
  throw Error('unexpected copy');
};
wx.getImageInfo = o => o.success({width:720, height:960});
wx.canvasToTempFilePath = o => {
  if ((quota + created) % 3 === 0) {
    quota++;
    o.fail({errMsg:'writeFile:fail the maximum size of the file storage limit is exceeded'});
    return;
  }
  const path = 'wxfile://tmp/cover-' + (++created) + '.jpg';
  live.add(path);
  o.success({tempFilePath:path});
};
build('services/canvas').getCanvas = async () => ({
  getContext: () => ({scale(){}}),
  toDataURL: () => 'data:image/jpeg;base64,' + 'x'.repeat(80000)
});
build('services/journal-render').renderJournal = async () => ({fontsReady:true});

async function run() {
  for (let visit = 0; visit < 10; visit++) {
    page._active = true;
    for (let step = 0; step < 30; step++) {
      page.projectDeck(step < 15 ? step : 29 - step, true);
      for (let i = 0; i < 5; i++) await page.prepareDeckThumbnail();
      transitions++;
      peak = Math.max(peak, Object.keys(page._sessionCovers).length);
      assert.ok(peak <= 5 && live.size <= 5);
      for (const row of page.data.deckSlots) {
        const path = page.data.deckThumbnails[row.id];
        assert.ok(path && (live.has(path) || path.startsWith('data:image/jpeg')));
        page.thumbnailLoaded({currentTarget:{dataset:{id:row.id, path}}});
      }
      const payload = JSON.stringify([page.data.deckThumbnails, page.data.deckReady]);
      assert.ok(Buffer.byteLength(payload) < 900000);
    }
    page.onHide();
    const visible=page.data.deckSlots.map(r=>r.id);
    const cached=Object.keys(page._sessionCovers);
    assert.ok(cached.length>0&&cached.length<=5&&cached.every(id=>visible.includes(id)));
    assert.ok(live.size<=cached.length);
    const count=created;
    page._active=true;
    page.projectDeck(0,true);
    await page.prepareDeckThumbnail();
    assert.equal(created,count,'return should reuse the existing cover');
  }
  page.onUnload();
  assert.equal(live.size,0);
  assert.equal(Object.keys(page._sessionCovers).length,0);
  for (const [key, original] of originals) assert.deepEqual(store.get(key), original);
  assert.deepEqual(unexpectedRemovals, []);
  assert.equal(copies, 0);
  assert.equal(writes.length, 0);
  assert.equal(created, removed);
  assert.ok(quota && created);
  console.log({transitions, created, removed, quota, peak, copies, fileWrites:writes.length, live:live.size});
}
run().catch(e => {console.error(e); process.exitCode = 1;});
