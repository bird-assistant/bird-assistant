# 0.4.36 — uniform journal covers, reliable previews and a bounded share gesture

30 November 2026 (Beijing). Continue the existing `feat/map-b-round-1` personal branch and [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). The team candidate is pushed for review, not merged into team main. This round addresses the reported carousel, preview-loading, upward-drag and fixed-header issues.

![Implemented carousel and loading states](../design/visual-0.4.36/carousel-board.png)

## What changed

Every carousel card uses the same **3:4** frame, pitch and perspective. The carousel no longer resizes when focus changes between 3:4, square and landscape journals. A disposable cover copy reflows into 3:4 so the title and photos do not get cropped merely to fill that frame. The saved document, editor, Undo/Redo, original media and export retain their authored ratio. Square/landscape sharing uses the real page preview rather than the cover derivative. Existing caches are upgraded lazily under a new cover-renderer tag; no journal migration or data reset is required.

A complete lightweight page layout stays visible while the bitmap loads. It uses paper, text and photo placeholders rather than decoding full-size original photos into every pending neighbor. Only the matching image-load event removes it. A failed/missing preview marks that row for retry and the idle queue continues to the other cards without another drag. Returning from the editor or remounting a neighboring card resets decode readiness. Late load/error events for an old path cannot clear a newer preview. Only the current card and its two neighbors are mounted. Idle work resumes after a cancelled hold and pauses while a share/delete operation owns the page.

Carousel settlement now updates the index and final poses together, and an obsolete layout measurement cannot reset a current drag or overwrite a newer resize. Side darkening uses an inner overlay rather than a filter on the transformed cover; the accepted E perspective and rounded transparent outer surface remain.

Upward sharing shrinks the paper more strongly. The final rotated cover fits **inside the measured fog region**, with a hard stop after the threshold; further finger travel produces the same pose. Departure shrinks/fades inside that region. The one-second hold/glow, clouds/birds, separate hints, hidden background until dismissal, fade/glide return and existing bin landing are preserved.

The journal control block is a non-scrolling `view`, with its contents fitting the measured available window. Search/filter detail stays in its existing sheet on compact windows. The broader review checks each fixed header/control block's own height budget, distinguishes ordinary scrollable page content from fixed chrome, and checks both themes. No remaining fixed header/toolbar `scroll-view` was found in the current source inventory.

## Actual review evidence

- [Mixed-ratio carousel: four turns through portrait, square and landscape journals](../design/visual-0.4.36/carousel-controller.mp4)
- [Actual upward handler: hold, stronger shrink, hard stop, sheet and return](../design/visual-0.4.36/share-controller.mp4)
- [Bin landing and cancellation regression](../design/visual-0.4.36/delete-controller.mp4)
- [Short cover window](../design/visual-0.4.36/short-cover.png), [dual-size window](../design/visual-0.4.36/dual-screen.png), [trifold-size pending covers](../design/visual-0.4.36/trifold-pending.png)

These are source projections with fictional journal content and credited fixture photographs, not native WeChat recordings. Motion replays execute the real compiled Page touch handlers and timers against an in-memory wx adapter. They do not send a share or delete a saved journal. Native image decoding/compositing, actual device responsiveness and phone share destinations still require a DevTools/device check.

| Verification | Result |
| --- | --- |
| Client source/compiler/behavior | **639 tests**, **33 WXML / 37 WXSS** pass |
| Carousel/fixed controls | **3,336 cases = 8 states × 417 window profiles**; uniform frames, visible loading covers, fixed-header budgets and geometry |
| Journal bounds/reachability | Same 3,336 source cases checked by the existing journal layout audit; not an additional phone count |
| Broader fixed-header pass | **1,947 cases per theme**, 165 distinct state names across journal, personal/social, forum/identification, map and utility fixtures |
| Actual controller replay | **327 frames**, three clips; mixed-ratio turns, share and bin cancellation |
| Data/API/backend scope | Original journal content/history unchanged by cover generation; no backend change, provider request, real message, deployment or experience upload |

Detailed results: [validation](../design/visual-0.4.36/validation.json), [light header audit](../design/visual-0.4.36/fixed-chrome-light.json), [dark header audit](../design/visual-0.4.36/fixed-chrome-dark.json), [carousel/header audit](../design/visual-0.4.36/carousel-chrome.json), [journal audit](../design/visual-0.4.36/journal-layout-result.json) and [motion provenance](../design/visual-0.4.36/controller-replay.json). Repeated source scenarios are not physical-device certifications.

## Update the existing Windows/DevTools checkout

Keep the localhost writing helper running and use a second PowerShell window. This preserves the existing local AppID/configuration and journal data, stopping for local changes or a non-fast-forward branch. Change only the path if the existing checkout is elsewhere.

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
    if ($LASTEXITCODE -ne 0) { throw 'Inspect the preflight source/configuration errors.' }
    & node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0) { throw 'Version check stopped.' }
}
```

Expected **0.4.36 / 639 client tests / 33 WXML / 37 WXSS**. Fully Compile the same DevTools project after updating. Keep its real AppID and existing data. Check the actual native package size before uploading; raw source inventory is not upload size. The existing [DevTools/release handoff](DEVTOOLS-UPDATE-0.4.35.md) still explains the optional read-only service check and native gates, while its version-specific test counts are historical.

For this phone review, swipe repeatedly between all three authored ratios, stop and wait for both neighbors, return from editing, and try a failed/retried preview if available. Hold for one second, drag up past the threshold and then much farther: the card should stay within the fog; cancel/close sharing and check the returning deck. Check that dragging the top controls does not scroll them. Retain a down/bin cancellation and resize/background-return check. This is a targeted acceptance pass; no storage clearing is needed.

Approximate visual progress remains around90%; it is an estimate rather than a cap. After this regression round, continue the native/hosted integration checkpoint, fix actual-device findings, and then proceed with unified quick/wait capture ownership/cancellation and scoped synchronization. Team main and unmerged PR #35 remain separate from this candidate.
