// Translate one local bird-display-v1 report to window-relative CSS pixels.
// Only these numeric fields leave this function. Never use device strings as paths.
function displayWindow(report, keyboard) {
  if (report?.schema !== 'bird-display-v1') throw Error('Expected a bird-display-v1 display report');
  const {window: win, insets} = report;
  function px(value, key, min, max) {
    if (!Number.isFinite(value) || value < min || value > max) throw Error('Invalid display metric: ' + key);
    return Math.round(value);
  }
  const width = px(win?.width, 'width', 200, 4096);
  const height = px(win?.height, 'height', 240, 4096);
  const offset = px(win?.screenTop ?? 0, 'screenTop', 0, 10000);
  const statusBarHeight = Math.max(0, px(win?.statusBarHeight, 'statusBarHeight', 0, 10000) - offset);
  const headerHeight = px(report.headerHeight, 'headerHeight', statusBarHeight + 43, Math.min(height - 80, statusBarHeight + 124));
  const safeBottom = px(insets?.bottom, 'bottom', 0, height - headerHeight - 80);
  const safeLeft = px(insets?.left, 'left', 0, width / 2);
  const safeRight = px(insets?.right, 'right', 0, width - safeLeft - 100);
  // The existing report has neither the IME nor the menu button rectangle.
  // Use the measured total header height to position a synthetic menu button.
  const bar = Math.max(44, headerHeight - statusBarHeight);
  const capsuleHeight = Math.max(32, bar - 64);
  const capsuleGap = (bar - capsuleHeight) / 2;
  const ime = px(keyboard ?? height * .39, 'keyboard height', 1, height - 1);
  return {
    id: 'local-window', width, height, statusBarHeight, safeLeft, safeRight, safeBottom,
    ime, headerHeight: statusBarHeight + bar, capsuleHeight, capsuleGap
  };
}

module.exports = {displayWindow};
