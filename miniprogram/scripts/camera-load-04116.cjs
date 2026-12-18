// Run after npm run verify. Controlled source pressure, no device timings.
const assert = require('node:assert/strict');
const {mock} = require('node:test');
const S = require('../tests/helpers/camera-pump-04110.cjs');
const {CAPTURE_LIMITS: limits} = require('../.test-build/services/capture-window.js');

function run(mode, seconds, taps, idleNoFrame = false) {
  const f = S.host({mock, after() {}});
  const {CameraBuffer} = S.cameraModule();
  wx.base64ToArrayBuffer = () => new ArrayBuffer(limits.frameBytes);
  let peak = 0, complete = 0, tap = null, expired = false;
  const e = new CameraBuffer(f.camera, f.canvas, mode, (event, frames) => {
    if (event === 'expired') expired = true;
    if (event !== 'burst') return;
    assert.ok(frames.some(v => v.at <= tap && v.at >= tap - limits.replayMs));
    assert.ok(frames.some(v => v.at > tap && v.at <= tap + limits.burstMs));
    complete++;
  }, () => {}, v => f.errors.push(v), () => false, {paced:true, idleNoFrame});
  try {
    e.start();
    for (let i = 0; i < seconds * 10; i++) {
      if (taps.includes(i / 10)) {
        tap = Date.now();
        assert.ok(e.trigger());
      }
      f.setScene(i);
      f.pump(100);
      peak = Math.max(peak, e.policy.bytes);
      assert.ok(e.policy.bytes <= limits.bytes);
    }
    f.tick(1);
    assert.deepEqual(f.errors, []);
    assert.equal(complete, taps.length);
    assert.equal(expired, mode === 'quick');
    if (idleNoFrame) assert.equal(f.delivered, 0);
    else assert.ok(peak >= 2 * limits.frameBytes);
    e.stop();
    assert.equal(e.policy.bytes, 0);
    assert.equal(f.isActive(), false);
    return {mode, seconds, idleNoFrame, offers:f.offered, callbacks:f.delivered,
      encodes:f.puts.length, burstsWithBothSides:complete, peakRetainedBytes:peak,
      retainedAfterStop:e.policy.bytes, activeAfterStop:f.isActive(), expired};
  } finally {
    e.stop();
    mock.timers.reset();
  }
}
console.log(JSON.stringify({
  scope:'Production CameraBuffer with virtual clock and a 30 Hz controlled source. Each mock JPEG occupies 160 KiB. Byte counts cover retained images only, excluding the camera, canvas, worker, network and runtime overhead.',
  limits, cases:[run('quick', 60, []), run('wait', 600, []),
    run('wait', 600, Array.from({length:10}, (_, i) => 25 + 60*i)),
    run('wait', 600, [], true)]
}, null, 2));
