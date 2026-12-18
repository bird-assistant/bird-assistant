// Run after npm test. Exercise the same compiled model used by both editors.
// Synthetic image dimensions and a deterministic proposal, no network or user data.
const model = require('../.test-build/services/journal-model');
const writing = require('../.test-build/journal/services/journal-writing');
const assert = require('node:assert/strict');
const aspects = [.56, .75, 1, 1.333, 1.778];
let pages = 0, proposals = 0;
const failures = [];
function bounds(e) {
  const t = Math.abs(e.rotation || 0) * Math.PI / 180;
  const width = Math.abs(e.w * Math.cos(t)) + Math.abs(e.h * Math.sin(t));
  const height = Math.abs(e.h * Math.cos(t)) + Math.abs(e.w * Math.sin(t));
  const x = e.x + (e.w - width) / 2, y = e.y + (e.h - height) / 2;
  return {x, y, right: x + width, bottom: y + height, type: e.type};
}
function check(d, count) {
  const boxes = d.elements.map(bounds);
  assert.equal(boxes.filter(e => e.type === 'photo').length, count);
  for (const [i, e] of boxes.entries()) {
    assert.ok([e.x, e.y, e.right, e.bottom].every(Number.isFinite));
    assert.ok(e.x >= -.05 && e.y >= -.05 && e.right <= d.width + .05 && e.bottom <= d.height + .05, 'clipped ' + e.type);
    for (const other of boxes.slice(i + 1)) {
      const dx = Math.min(e.right, other.right) - Math.max(e.x, other.x);
      const dy = Math.min(e.bottom, other.bottom) - Math.max(e.y, other.y);
      assert.ok(dx <= .05 || dy <= .05, 'overlap ' + e.type + '/' + other.type);
    }
  }
}
for (const style of ['nature', 'magazine', 'minimal']) for (const ratio of ['1:1', '3:4', '4:3']) {
  for (const count of [1, 2, 3, 4, 5, 6]) for (const a of aspects) for (const b of count === 1 ? [1] : aspects) {
    let stage = 'local';
    try {
      const inputs = Array.from({length: count}, (_, i) => ({
        src: '/test' + i, width: Math.round(1000 * (i % 2 ? b : a)), height: 1000, label: '照片 ' + (i + 1)
      }));
      const d = model.makeJournal(inputs, '晴天里的湖边', ratio, style);
      assert.ok(model.composePage(d, {}, true));
      check(d, count);
      pages++;
      if (count > 4) continue;
      stage = 'brief';
      const {context, input} = writing.journalWritingBrief(d, {
        purpose: '照片手帐', prompt: '', destination: 'overview', selectedId: '', placement: 2,
        includeTitle: true, includeCaptions: true, photoIds: d.elements.filter(p => p.type === 'photo').map(e => e.id)
      });
      for (const layout of ['stack', 'columns', 'side']) {
        stage = layout;
        const {document} = writing.applyJournalWriting(d, context, {
          title: '羽色', body: '文字'.repeat(Math.min(50, Math.floor(input.maxChars / 2))),
          captions: context.photoIds.map(id => ({id, text: '细枝间的身影'})),
          design: {style, variant: 1, layout, prints: context.photoIds.map((id, i) => ({
            id, rotation: i % 2 ? 4 : -5, size: 82, anchor: 'end'
          }))}
        }, true);
        check(document, count);
        proposals++;
      }
    } catch (e) {
      failures.push({stage, style, ratio, count, a, b, message: e.message});
    }
  }
}
console.log({pages, proposals, failures: failures.length, examples: failures.slice(0, 6)});
if (failures.length) process.exitCode = 1;
