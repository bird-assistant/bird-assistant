# 0.4.38 — journal and map corrections

30 November 2026 (Beijing). Candidate on `feat/map-b-round-1`; team review continues in [draft PR #38](https://github.com/bird-assistant/bird-assistant/pull/38). The team baseline remains `6afb674`; this preserves the integrated profile, daily-question, asset and backend work. This checkpoint corrects the latest simulator feedback without replacing the accepted E carousel perspective.

## What to review

![First, interior and last journal positions](design/visual-0.4.38/endpoints-board.png)

- First journal: left dot green/larger. Interior: middle dot. Last journal: right dot. The three-position window still exchanges dot positions, colors and sizes during a swipe. One/two-journal libraries remain usable.
- Covers remain uniform 3:4 in the carousel. Authored 3:4, 1:1 and 4:3 documents and exported pages keep their own ratio.
- Captures now reach **1440 × 1920** at high density. A one-time renderer-quality migration upgrades previous captures during idle time, keeping the previous PNG available until the replacement is saved. Warm swipes, ordinary tab returns and fold changes use persisted captures; they do not reconstruct the authored page. Real content edits invalidate only that journal. Originals and Undo/Redo are untouched.
- Capture generation stays serial and pauses around gestures/settling. Each edge is bounded at 1920; cover pixels at 2.77 MP. Only the focused cover and its two neighbors mount.
- `打开 / 分享 / 删除` have equal widths/heights; delete is red. Long-pressing the name still renames.

![Current hold, fog and sharing sheet](design/visual-0.4.38/carousel-board.png)

Sharing fog has an opaque body covering the resume/search controls. **Only its top 8 CSS pixels fade.** The rotated card's endpoint fits inside the opaque area, with an inset below that fade; upward travel saturates and the cover fades out at the endpoint. Direction instructions are white, with share instructions below and delete instructions above the card lane. The bin appears only on downward drag. Other covers and footer actions stay hidden during an operation; dismissal brings the deck back with the existing fade-up return.

The prominent white cloud caption has a dark backing for contrast. The original cloud ornaments, individually drifting birds, transparent hold pulse and shrink/rotate motion remain. The sharing sheet keeps the gallery hidden until it closes.

[Carousel motion](design/visual-0.4.38/carousel-controller.mp4) · [Upward share and dismissal](design/visual-0.4.38/share-controller.mp4) · [Downward bin landing and cancellation](design/visual-0.4.38/delete-controller.mp4)

![Map badge and crosshair](design/visual-0.4.38/map-board.png)

Saved places use a **solid #F6C344 gold bookmark silhouette**, without a brown plaque or white inner icon. A bookmark near a sighting circle becomes a top-right badge anchored to that circle, leaving its count clear. The badge retains the actual saved-place target. Multiple nearby bookmarks share a counted badge and an explicit place picker. Zoom changes recompute proximity; separate markers return when there is room. Native targets remain stable across merge/split, ordering and delayed taps. The bookmark visibility preference and sighting filters remain independent.

Record-row `定位` uses the original crosshair asset again. The floating map and preview locate controls retain the same asset and centered alignment. Dates retain the year.

![Optional daily question beside check-in](design/visual-0.4.38/optional-quiz.png)

The daily question is now an explicit activity under **我的 → 日历 → 每日签到**. Foregrounding and successful login no longer claim a question or show the modal. Check-in does not require answering. The existing quiz page, account guards and backend progression remain available through that explicit entry.

## Native `null` rejection and freeze

The reported render-layer `Uncaught (in promise) null` does not identify a single cause or establish server downtime. This revision fixes concrete unobserved native rejection paths:

- callback-based native adapters also observe a returned Promise, including a rejected `null`;
- map region, scale and center reads, optional map movement/centering, keyboard dismissal, page navigation, scroll restoration and tab switching own their failures;
- cover export, preview-media preparation and persistent capture saving observe bridge rejection and retain bounded deadlines;
- a timed-out operation observes late rejections and aborts its native task when supported;
- callback and Promise failure channels trigger recovery once; a failed tab switch keeps the current tab available for retry;
- diagnostics record a bounded, privacy-limited operation stage such as `map-region`, `journal-export` or `tab-switch`, including empty native errors.

No global rejection suppressor was installed. The simulator-wide freeze still requires a **native retest**; source tests cannot prove it is eliminated. Existing AppID, legal-domain settings and the local base-library selection are preserved. This checkpoint does not deploy or diagnose the hosted server as down.

## Validation

- **672 client tests**, strict TypeScript, native route/configuration checks and **34 WXML / 38 WXSS** compilation; **15 routes**.
- **3,530 light alignment cases**, including 3,337 icon/stack centers and 1,316 action groups; **611 dark fixed-chrome cases**, all with zero failures. Final reports: [light alignment](design/visual-0.4.38/alignment-light.json), [dark fixed chrome](design/visual-0.4.38/chrome-dark.json), [endpoint/button measurements](design/visual-0.4.38/visual-checks.json).
- A seven-state journal sweep uses **417 available-window profiles**, including short cover windows, landscape, dual and trifold layouts. This is source layout coverage, not 417 physical devices.
- **327 frames** run the compiled Page touch handlers through the current WXML/WXSS with real rendered cover PNGs: endpoint hiding, no bin during share, no background journals/metadata during an operation, and no instruction/card overlap.
- [Full-resolution capture](design/visual-0.4.38/cover-high-resolution.png) and [capture dimensions](design/visual-0.4.38/captures.json) use the actual journal renderer on browser Canvas 2D. Native canvas decoding, device font fallback and device memory remain acceptance checks.
- A very short positive gallery frame now retains a visible pending/cached cover instead of losing it to a fixed 22px internal allowance.
- Fictional journal/account data only. Photo credits and licenses remain in [the fixture attribution](design/journal-0.4.27/fixtures/credits.json). User screenshots and private journals are not published.

## Update the existing Windows checkout

Keep the local writing helper at `127.0.0.1:18200` running in its existing terminal. Run this in a **second PowerShell** window. Change only the first path if the existing checkout lives elsewhere.

```powershell
& {
  $ErrorActionPreference = 'Stop'
  Set-Location 'C:\Workspace\bird-assistant\bird-assistant-miniprogram'
  function Invoke-CheckedGit {
    & git @args
    if ($LASTEXITCODE -ne 0) { throw 'Git stopped; inspect the error before continuing.' }
  }
  $birdChanges = & git status --porcelain
  if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect the working tree.' }
  if ($birdChanges) { throw 'Preserve local changes before upgrading; nothing was reset.' }
  Invoke-CheckedGit fetch origin feat/map-b-round-1
  & git show-ref --verify --quiet refs/heads/feat/map-b-round-1
  if ($LASTEXITCODE -eq 0) {
    Invoke-CheckedGit switch feat/map-b-round-1
  } else {
    Invoke-CheckedGit switch --track -c feat/map-b-round-1 origin/feat/map-b-round-1
  }
  Invoke-CheckedGit merge --ff-only origin/feat/map-b-round-1
  & npm.cmd ci
  if ($LASTEXITCODE -ne 0) { throw 'Dependency installation stopped.' }
  & npm.cmd run setup
  if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
  & npm.cmd run verify
  if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
  & npm.cmd run preflight
  if ($LASTEXITCODE -ne 0) { throw 'Inspect the preflight errors.' }
  & node -p "require('./package.json').version"
}
```

Expected version: **0.4.38**. No manual preview-cache clearing is needed for the quality migration.

In the existing WeChat project, run **full Compile**, then check first/last dots, capture sharpening after idle time, hold → share → close, hold → bin → cancel, tab switching after background/foreground, bookmark badge splitting at zoom, and record-row locate. If the null error recurs, **我的 → 设置与偏好 → 复制故障摘要** now identifies the native operation stage without including message/media/location contents or keys.

Run DevTools' actual upload-package analysis before manually uploading an experience version. Raw source inventory is not the upload-package size. Phone gestures, native canvas/font behavior, private drafts, share and fold continuity remain manual acceptance gates. No experience upload, deployment, real message/model request or CloudBase activation was performed.
