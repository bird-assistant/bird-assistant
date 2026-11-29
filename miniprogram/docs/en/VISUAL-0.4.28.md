# 0.4.28 — journal refinement, field feed and camera kit

30 November 2026 (Beijing). This candidate applies Baguette's feedback to the journal and implements the selected discussion/identification directions. Continue on personal `feat/map-b-round-1`; the team submission stays in [draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36), on fork branch `feat/journal-visual-0.4.27`. The branch name is historical; package/startup version is **0.4.28**. Team main baseline remains `4be4db2`, with its gallery, recognition, community and chat work retained. Profile prototype PR #35 remains a separate coordination point.

## Implemented journal changes

- Corrected the carousel turn: the outer edge of each neighboring paper recedes. The current paper and two neighbors still form the entire mounted deck. [Corrected motion study](../design/visual-0.4.28/carousel-corrected.mp4).
- Removed the green editor surround. Normal editing fills the available paper width without reducing it to fit a maximum height. Tall pages scroll. Selecting an element focuses it with a modest 1.08 scale and gives the phone inspector more room; the whole-page button fits the complete paper and returns to focused editing. Dragging keeps the viewport stable.
- Removed redundant general controls from the selected-element pane; those tools remain in Page/Decoration. Layer access sits beside the element heading, and width/height controls share a row. The inspector scrolls independently.
- Portrait/square pages keep paper left and tools right in wide windows. The top whole-page action stays within that pane. Landscape pages can expand the canvas across the window and restore tools; changing back to portrait or folding restores the normal workspace.
- Added four paper overlays (botanical, pressed flowers, aged paper and soft color edges), nine original vector ornaments, six font choices, twelve paper colors, twelve text/tape colors, text alignment/bold, opacity and duplication. Font choices use device font stacks with fallbacks; custom fonts are not embedded. Original vector sources and their PNG build script are versioned.
- Typography/opacity/alignment use the same document attributes in editor, thumbnails and canvas export. New preview-renderer metadata refreshes old derived caches once in idle time; originals/history stay independent. Tests cover stale revisions and avoiding repeated regeneration.
- Setup labels and notes have their own layout space. Sharing is reviewed at all three ratios. Wide related sheets have square edges and retain the horizontal handle/downward dismissal, matching their vertical gesture.

![Journal and sharing](../design/visual-0.4.28/journal-board.png)

![Selected-element controls](../design/visual-0.4.28/editor-tools-board.png)

[Lower photo controls](../design/visual-0.4.28/photo-tools-lower.png) · [Lower text controls](../design/visual-0.4.28/text-tools-phone-lower.png) · [Paper choices](../design/visual-0.4.28/paper-options-lower.png) · [Decoration choices](../design/visual-0.4.28/decorations-lower.png).

## Discussion and identification

The generated [direction board](../design/visual-0.4.28/forum-identify-directions.png) compares two options for each page. **A / Field feed** and **C / Camera field kit** were selected. These concepts are references; the following board comes from the implemented source.

![Implemented discussion and capture](../design/visual-0.4.28/forum-identify-board.png)

Discussion now uses a clear heading/action row, three feed tabs, a separate species-library entry, photo-led post cards and aligned actions. The chronological order, votes, likes, bookmarks, pagination, drafts and publication preview remain. Wide windows put navigation in the left rail and the ordered feed on the right. The composer places writing and attachments beside each other when space permits. Post detail remains a child route, not a second peer tab.

Identification separates the native viewfinder from a bounded tool pane. The shutter/import/review actions stay outside the tool scroll. Wide windows put the camera left and tools right; larger windows give about two thirds to the camera. Wide defaults expose clue details; explicit manual collapse/expand choices survive resize. Camera bounds are measured after the new layout is applied. The audio view prioritizes audio controls while retaining camera mode state and captured assets. Quick/wait modes, zoom, capture buffering, photos/video/audio, candidate review and saving remain.

## Window and navigation policy

| Surface | Narrow/short window | Wide window |
| --- | --- | --- |
| Journal editor | Paper above tools. Selection grows the tool area to roughly 44% of body height, bounded by available space. | Width ≥700 and body height ≥380: half/half below width 1000, then roughly two-thirds/one-third, with inspector capped at 480px. Portrait stays split; landscape can expand. |
| Material/setup flow | Stacked independently scrolling sections; Next/Start outside their scroll content. | Main material/preview area plus selected/settings area, with its 280px minimum preserved. |
| Discussion | One ordered stream; composer flows vertically. | Width ≥760 and body height ≥380: navigation rail and stream; writing/attachments use columns. |
| Capture | Viewfinder above a bounded scrolling tool area and pinned shutter footer. | Width ≥760 and body height ≥300: half/half below width 1000, then about two-thirds camera/one-third tools (440px cap). |

Decisions use the available app window, not an inferred device model. Physical hinge avoidance is not claimed. Journal Back closes the active overlay, restores landscape expanded tools, then saves successfully before leaving the editor. Setup returns to material selection with its selection intact. Discussion composition saves its draft before returning to feed; post detail and identification import/review keep their existing child ordering. Resize does not create navigation levels or replace documents/media.

[Wide workspaces](../design/visual-0.4.28/wide-board.png) · [Dual editor](../design/visual-0.4.28/editor-dual.png) · [Trifold editor](../design/visual-0.4.28/editor-trifold.png) · [Wide AI tool](../design/visual-0.4.28/ai-trifold.png) · [Landscape expansion](../design/visual-0.4.28/landscape-focus.png) · [Cover gallery](../design/visual-0.4.28/cover-gallery.png).

## Qwen status and journal creation

Qwen runs on Alibaba. The current phone implementation uses the team business service as an authenticated gateway that holds the provider key. DevTools can explicitly use the existing Windows helper at `127.0.0.1:18200` instead. The gateway can be hosted separately from the vision server; it does not require a GPU.

Baguette's local check returned `configured=true`, `qwen-plus`, `qwen3-vl-plus`, and shared planning credentials. That confirms local configuration, not a successful provider generation. At **00:25 Beijing on 30 November**, the default hosted journal capabilities/suggestions routes still returned **404/404**; trip GET returned 405 and vision readiness returned 200. This does not mean the entire friend's server is down. The active writing gateway/proxy needs verification by its operator. No new key was requested or copied.

The journal assistant now identifies its selected connection and can inspect it without sending draft text/photos or calling a model. Existing AI design application now applies the selected curated paper and heading font, alongside its layout variant. [Editable AI journal design and independent gateway options](JOURNAL-AI-DESIGN-0.4.28.md) · [Current route evidence](../design/visual-0.4.28/writing-route-check.json) · [Maintainer handoff](https://github.com/NoctisBaguette/bird-assistant/blob/feat/journal-visual-0.4.27/backend/deploy/course/JOURNAL-WRITING.md).

## Evidence and remaining acceptance

Client verification passes **565 tests**, strict source/type checks, WCC compilation of 29 WXML files and WCSC compilation of 32 WXSS files. The full source audit uses 417 available-window profiles: **12,510 journal cases** and **7,089 discussion/capture cases**, with zero failures. It now checks setup label/paper separation, besides bounds, paper fit, reachable actions, fixture loading and camera/tool/shutter partitioning. See [validation fingerprints](../design/visual-0.4.28/validation.json), [journal result](../design/visual-0.4.28/journal-layout-result.json), [discussion/capture result](../design/visual-0.4.28/studio-layout-result.json) and [capture provenance](../design/visual-0.4.28/capture-provenance.json).

The existing warm-shelf proxy measured 132,217 bridge bytes for 100 deck changes with zero full-shelf reads during those changes. It excludes migration, native decoding, memory pressure and FPS. Backend runtime source is unchanged from 0.4.27; hosted check results must be read against the final PR head, rather than borrowing older results.

Boards are WXML/WXSS/compiled-controller projections with credited fixture content. Native camera chrome and slider controls are illustrative. The motion clip drives the real pose function, not a native recording. Native WeChat acceptance remains: touch/scroll ownership, text/numeric keyboard, fonts on the actual OS, real camera/zoom/buffering, fold continuity and long-session map use. No service deployment, experience upload or live Qwen generation was performed in this workspace.

## Existing Windows checkout — expect 0.4.28

Keep the existing app terminal, DevTools project, AppID/configuration, journals/media and separate Qwen helper terminal. The following block stops on local changes and command failures. Personal main remains documentation/evidence only.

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
    $birdVersion = & node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0) { throw 'Version check stopped.' }
    if ($birdVersion -ne '0.4.28') { throw "Unexpected version: $birdVersion" }
    Write-Output $birdVersion
}
```

## Reproduce source review

From the client root, run `npm run verify` first. Python helpers require Playwright/Pillow, Chromium, and FFmpeg for motion; these remain outside the app runtime. Use `BIRD_LAYOUT_PROFILES=docs/testing/phone-2020-2026-matrix.json` and `BIRD_LAYOUT_OUT` with `scripts/review-phone-layouts.mjs --journal-review` or `--studio-review`; audit with `review-journal-layouts.py` / `review-studio-layouts.py`, passing the generated directory and `--browser /path/to/chromium`. Capture both directories using `capture-studio-0428.py JOURNAL_DIR STUDIO_DIR OUTPUT_DIR --browser /path/to/chromium --motion`. Rebuild original decorative assets with `scripts/build-journal-assets.py` (Pillow/CairoSVG). Photo credits stay in the earlier [fixture register](../design/journal-0.4.27/fixtures/credits.json).
