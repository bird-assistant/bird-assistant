# 0.4.39 — interaction, image clarity and caching repairs

The reported close buttons, Members tab and upload/preview failures had several separate causes. This checkpoint separates sheet dragging from button taps, removes the observed spacing regressions, verifies real preview pixels, and preserves identity/avatars while refreshing. It includes the client and backend changes for photo replies and group change notices.

This is a reviewable source checkpoint. It does not establish that the Windows canary render-layer errors or a phone freeze have disappeared. No experience build was uploaded and no hosted service was deployed.

## What changed

| Report | Result |
| --- | --- |
| Brown bookmark control | The shared popup switch and dot use normal green. Map bookmarks retain golden yellow. |
| Close buttons / Members do nothing | Only the independent grab strip starts sheet dragging; close buttons and header tabs remain ordinary taps. A tap no longer sends an unnecessary drag-reset `setData`. The journal picker also closes during a render and rejects its late result. |
| Blurry journal/deck/drafts | Export the Canvas backing PNG, read its IHDR, verify actual dimensions through the native image API, and use a new disposable renderer revision. A native fallback with insufficient pixels is rejected. The previously saved image stays visible during idle upgrades. New post/journal captures render source elements again at bounded high density. |
| Older post snapshots | Rebuild from the original only when its capture timestamp still matches, or a legacy original predates the draft. Replace only the unchanged image attachment, preserving text and timestamps. Changed or missing originals keep the saved snapshot; enlarging that bitmap would not recover its detail. |
| Journal header | Small settings button beside New; remove the full-width filter row. Existing search/date/sort controls remain in the popup. |
| Fog / sharing / birds / glow | Larger green caption without a solid backing; narrow upper fade and soft lower mist into the spotlight; two independently drawn upright clouds; at most six separately timed birds with varied fading, short travel and slight scaling. Green light near the paper fades outward toward white. The final pose remains bounded to the opaque fog core. |
| Editor ratios / slider collision | Three ratio controls remain in one row. Native knobs are 16 px, with space below numeric fields. |
| Post photo flip | Remove the extra Return to photo button. Front/back retain identical supplied dimensions; the front uses `aspectFit` without the old minimum-height mismatch. Tap to flip remains available. |
| Compose / sharing icons | Repository-owned high-density pen nib and shorter CSS share arrow. |
| Reply photos | Up to three photos, including photo-only and nested replies; account-scoped local drafts; retained thread/attachments on failure; uploaded-media reuse on retry; moderation and ownership enforced by the backend. An older hosted service keeps the draft and explains that it needs updating. |
| Messaging tools | A normal bounded view replaces the unbounded scroll-view tray; tools sit directly above the composer. Members selection resets its own scroll position. |
| Group identity | Owner can select/crop/upload the group avatar and rename the group. Backend appends authenticated system events once per actual avatar/name change. Clients cannot spoof the `system` property. Existing membership/history and notification preferences remain enforced. |
| Profile / growth | Chinese observation-ticket label, matching sans-serif numerals, genuinely transparent notches, compact empty-state camera, reduced footer space, compact level emblem and 13 distinct badge illustrations. |
| Calendar / check-in | Blur lives on background pseudo-elements, leaving foreground text independent; lower blur and opaque glass. When hosted check-in is unavailable, an explicitly labelled device-local option is usable, idempotent per Beijing day and account-scoped. Local check-in awards no account XP, does not claim sync and is not silently imported/rewarded when the hosted feature becomes available. |
| Reloading avatars | Retain the current Profile identity and current group-avatar path while refreshing. Short-lived identity reads coalesce and invalidate after account writes. Versioned group avatars/covers use an account-scoped persistent cache capped at 32 files / 8 MB. It checks files, merges concurrent saves, rejects late writes after account changes, and never deletes source media. Cache-write failure preserves the downloaded source. Settings exposes its size and clear action. |
| Camera / null rejection | Suppress repeated remounts of the simulator's unsupported camera. Remove the duplicated quick-mode 60-second status. Own both callback and returned promise failure channels for the remaining nine picker/preview calls, photo upload, live socket and listener shutdown. Async callback rejection and `null` are normalized; busy state and drafts recover. App-level errors remain visible for diagnosis. |

## Review evidence

All records, people and journals below are fictional fixtures. The user's screenshots are not included. Source WXML/WXSS is projected in Chromium; it is not WeChat hardware, native decoding, phone FPS, or an actual platform-share test.

- [Journal, fog/glow and ratio controls](design/visual-0.4.39/journal-editor.jpg)
- [Badges, message tools, Members and calendar glass](design/visual-0.4.39/profile-messaging.jpg)
- [Profile footer with Settings reachable](design/visual-0.4.39/profile-end.png)
- [Equal photo/parameter faces](design/visual-0.4.39/post-flip.jpg)
- [Source-rendered 1440 × 1920 PNG](design/visual-0.4.39/verified-backing-1440x1920.png) and [capture dimensions](design/visual-0.4.39/capture-dimensions.json)
- Actual compiled Page-controller replays: [carousel](design/visual-0.4.39/carousel-controller.mp4), [share/cancel](design/visual-0.4.39/share-controller.mp4), [delete/cancel](design/visual-0.4.39/delete-controller.mp4)
- [Normal replay: 327 frames](design/visual-0.4.39/controller-replay.json) and [327 × 327 replay: 327 frames](design/visual-0.4.39/controller-replay-tiny.json)
- [Light geometry: 1,885 cases](design/visual-0.4.39/alignment-0439-light.json), [dark: 1,885 cases](design/visual-0.4.39/alignment-0439-dark.json), [photo faces: 26 cases](design/visual-0.4.39/alignment-0439-photos.json), [final badge sizing: 13 follow-up cases](design/visual-0.4.39/alignment-0439-growth.json), and [Profile footer: 13 follow-up cases](design/visual-0.4.39/alignment-0439-footer.json). Thirteen representative available windows include 216 × 215, 327 × 327, narrow phones, landscape, 940 × 666 split/unfolded and 1108 × 776. Zero outstanding failures in these checks.

The source renderer produced 1440 × 1920 files for all three cover fixtures. These are measured bitmap dimensions, not a claim about the native Windows canary export. Runtime diagnostics now record actual/required capture dimensions so that discrepancy can be checked without sending private journal content.

Artwork is original repository-owned SVG, rasterized at high density. Bird-photo and monthly-image attribution remains in [the journal fixture credits](design/journal-0.4.27/fixtures/credits.json) and existing calendar spotlight metadata. Artwork reproduction: `python scripts/build-ui-artwork-0439.py --browser <Chromium executable>`; source projection/capture scripts are under `scripts/` and require their stated Python/Playwright dependencies.

## Validation

- `npm run verify`: **688 passed**, including source checks, TypeScript, native template compilation and regression tests.
- `npm run verify:cloud`: **4 offline tests passed**, zero audit vulnerabilities. No CloudBase activation.
- Full backend suite: **551 passed, 53 optional skips, 87.64% coverage**; full backend Ruff check passed. Local Python is 3.12; CI separately uses the repository's pinned environment.
- Preflight source/configuration passed. Raw source inventory is not the native upload-package size. The review checkout uses the tourist AppID; setup preserves the user's real local identity/configuration.
- Final GitHub checks must be read against the exact candidate commit; a previous merged checkpoint is not validation of this one.

## What still needs the hosted/native environment

The friend-maintained backend needs this revision for `replyMedia`, `groupRename` and `groupEvents`; it introduces only additive `reply_media` and `group_events` tables. Existing account check-in was already implemented in source. The local fallback lets this client check in while hosted capability is absent, with the limits above.

`鉴权失败：网络请求失败` and the render-layer `Uncaught (in promise) null` are distinct observations. This patch fixes identified unowned asynchronous operations and repeated simulator camera failures. It does not prove the cause of a renderer-wide freeze or establish that Tencent's native authentication/network issue is resolved. Preserve AppID, base-library choice, domain settings and local originals; check an actual full DevTools Compile and a real phone against this exact version. The new error/capture diagnostics help separate a remaining native failure from business requests.

## Windows / WeChat update

Keep the writing helper on `127.0.0.1:18200` running in its other terminal. Run this in PowerShell. It stops before changing a dirty checkout and performs a fast-forward only.

```powershell
& {
 $ErrorActionPreference='Stop'
 Set-Location 'C:\Workspace\bird-assistant\bird-assistant-miniprogram'
 function Invoke-CheckedGit {
  & git @args
  if($LASTEXITCODE -ne 0){throw 'Git stopped; inspect the error before continuing.'}
 }
 $birdChanges=& git status --porcelain
 if($LASTEXITCODE -ne 0){throw 'Cannot inspect the working tree.'}
 if($birdChanges){throw 'Preserve local changes before upgrading; nothing was reset.'}
 Invoke-CheckedGit fetch origin feat/map-b-round-1
 & git show-ref --verify --quiet refs/heads/feat/map-b-round-1
 if($LASTEXITCODE -eq 0){Invoke-CheckedGit switch feat/map-b-round-1}
 else{Invoke-CheckedGit switch --track -c feat/map-b-round-1 origin/feat/map-b-round-1}
 Invoke-CheckedGit merge --ff-only origin/feat/map-b-round-1
 & npm.cmd ci
 if($LASTEXITCODE -ne 0){throw 'Dependency installation stopped.'}
 & npm.cmd run setup
 if($LASTEXITCODE -ne 0){throw 'Setup stopped.'}
 & npm.cmd run verify
 if($LASTEXITCODE -ne 0){throw 'Verification stopped.'}
 & npm.cmd run preflight
 if($LASTEXITCODE -ne 0){throw 'Inspect the preflight errors.'}
 & node -p "require('./package.json').version"
}
```

Expected version: **0.4.39**. Open this directory in WeChat DevTools and use a full Compile. The updater does not request any storage reset.
