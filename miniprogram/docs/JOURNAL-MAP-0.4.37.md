# 0.4.37 — saved journal covers, map layers and native alignment

30 November 2026 (Beijing). This candidate starts from team `main` at `6afb674abc2c6b15673cc2ae9dbf55d5e566797d`, including the merged journal/profile/quiz work and asset compression. The previous team PR #36 is merged. The existing personal runtime branch remains `feat/map-b-round-1`; private `main` remains documentation and evidence only.

[Current English plan](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md) · [Personal runtime review](https://github.com/NoctisBaguette/bird-assistant-miniprogram/pull/5) · [Team review branch](https://github.com/NoctisBaguette/bird-assistant/tree/feat/journal-visual-0.4.27)

## Review the result

![Journal: spotlight, hold, sharing fog and hidden background](design/visual-0.4.37/carousel-board.png)

![Map: gold bookmark pins, persistent layer toggle and full dates](design/visual-0.4.37/map-board.png)

[Carousel and dot movement](design/visual-0.4.37/carousel-controller.mp4) · [Hold → share → dismissal → return](design/visual-0.4.37/share-controller.mp4) · [Hold → bin → cancelled deletion → return](design/visual-0.4.37/delete-controller.mp4)

[Short cover window](design/visual-0.4.37/short-cover.png) · [Dual window](design/visual-0.4.37/dual-screen.png) · [Trifold window](design/visual-0.4.37/trifold.png)

These are current WXML/WXSS source projections with fictional journals and the [existing credited fixture photographs](design/journal-0.4.27/fixtures/credits.json). The clips replay the compiled Page touch handlers and timers using measured browser rectangles. The map is schematic. Native WeChat decoding, phone input and device FPS remain acceptance checks.

## What changed

| Area | Current behavior |
| --- | --- |
| Journal cover cache | Swipes mount at most three saved PNG covers. They no longer read and rebuild authored-page layouts for each remount. Missing captures bake sequentially in idle time; new captures use a bounded 1080 × 1440 cover. Existing valid captures survive tab returns and density/window changes. |
| Save invalidation | A timestamp/history-only save retains the exact capture path and content revision. A real content edit invalidates only that journal. Clearing derived caches permits rebuilding from the protected originals. |
| Native image loading | A cheap paper placeholder remains underneath a saved image until its matching load event. Remounted native image nodes may still decode a PNG; the original photos and page composition are not regenerated during a warm swipe. |
| Gallery | A muted forest spotlight separates pale paper from the stage. The accepted E perspective, transparent rounded covers and uniform 3:4 gallery frame remain. Authored ratios remain in the editor and actual sharing/export. |
| Hold and share | Two transparent signal rings pulse outward. Gesture/flight/return states have no card shadow or solid backplate. Fog fades at both edges; the central message is larger and darker. The existing measured upward stop, shrink/rotation, birds/clouds, hidden background and fade-up return remain. The bin is absent during sharing. |
| Dots and footer | Exactly three visible dot positions at rest; two invisible buffer nodes allow the requested entry/exit, color and size morph. Ratio/date sit above a separate title. Long-press the title to rename. Actions are 打开 / 分享 / 删除. |
| Map layers | The existing visibility sheet includes a persistent “显示收藏地点” switch. Gold pins distinguish saved places. “我的观察与收藏” uses the existing own-sightings scope; bookmarks remain a separately toggleable personal layer. Toggling it does not refetch sightings or reset their filters. |
| Map dates | Full YYYY年M月D日 labels appear in previews and record rows. Names and dates use separate lines. The current team regional-summary dock remains integrated. |
| Native alignment | Custom components now have their own button/image resets and class-only selectors. Map action icons, loading spinner, locate label stacks and the raised Identify icon use explicit centering. The reported guide/palette selectors and another profile-work selector are repaired. |
| Small windows | Personal-avatar crop size adapts to available width while retaining its normalized crop and export. Choice sheets compact their header and bound the scrolling body on very short windows. |

## Simulator freeze: evidence and limits

The supplied log reports canary base library 3.17.1, rejected component selectors, an authentication network failure and an unhandled promise rejection with `null`. It does not establish one cause for the whole-app freeze or prove that the hosted server is down.

Optional page scrolling now observes both callback failures and rejected native promises across the navigation, profile, atlas/reply, studio and trip paths. Overlapping map events share one bounded native viewport read, while network responses retain their existing sequence guards and do not serialize later pans behind old requests. Derivative-image preparation also has bounded native deadlines. A failed derivative remains disposable and cannot replace the journal.

The local base-library choice is preserved. After a full Compile, compare the same flow with a supported non-canary library if the whole simulator still freezes. Phone/experience acceptance, authenticated hosted capabilities and actual inference/message delivery were not exercised here.

## Validation

- 656 client tests pass; bundled WCC/WCSC compile all 34 WXML and 38 WXSS files; all 15 routes pass source checks.
- A compiled-Page test runs 200 warm swipes plus tab returns with zero authored-page reads and zero Canvas exports. This is a behavior test, not a native FPS measurement.
- 5,416 light source cases pass, including 417 recorded carousel/window profiles and representative full-flow windows. The audit checks 3,681 icon/stack centers and 1,264 action groups; 39 cases also remove page-level application styles as a component-isolation stress test.
- 2,041 night-theme fixed-header cases pass. Browser projections use Noto CJK fonts and remain separate from host rendering and physical-device posture.
- 327 compiled-controller replay frames cover carousel, share and cancelled deletion. Assertions check hidden neighbors/caption, no sharing bin and no hint/card overlap.

[Machine-readable results](design/visual-0.4.37/validation.json) · [Alignment report](design/visual-0.4.37/alignment-light.json) · [Night header report](design/visual-0.4.37/fixed-chrome-dark.json) · [Controller replay](design/visual-0.4.37/controller-replay.json)

## Update the existing Windows checkout

Keep the writing helper on `127.0.0.1:18200` running in its own terminal. Use a second PowerShell window for this block. It stops on local changes or a failed command and performs no reset or cache clear.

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

Expected version: **0.4.37**. Reopen the same project in WeChat DevTools and run a full **Compile / 编译**. Setup preserves an existing real AppID and local configuration. Check native upload-package analysis before manually uploading an experience version.

First acceptance pass: cross several cached journals and switch tabs; hold/cancel/share/close/delete-cancel; rename by holding the title; toggle gold pins in the map visibility sheet; read old and new dates; check the example icon centers; then resize/fold and repeat. Normal source updates require no journal/cache deletion.

After these fixes are accepted, continue with quick/wait capture-session ownership and cancellation, then authenticated synchronization and hosted writing/speech acceptance. Keep those engineering items distinct from visual completion.
