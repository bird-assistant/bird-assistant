# Journal Studio 0.4.27 — visual review

29 November 2026 (Beijing). This review completes the unfinished map adjustment and reworks the journal library, material picker, setup and editor. It is based on team main `4be4db2`, including the team's bird gallery, recognition, community, chat and push changes. [Team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). Source changes are available for review; native WeChat acceptance remains open.

## Visual direction selected

I compared three rendered directions: a quiet Airy Studio, a denser editorial layout, and a broad editing workbench. I chose Airy Studio for the phone flow and the workbench's pane arrangement for unfolded windows. The interface uses white, restrained green and system typography; the journal itself retains its paper, photos, fonts and decorations.

[Concept alternatives](../design/journal-0.4.27/concept-directions.png) are generated design references. The following boards are projections of the implemented WXML/WXSS with compiled-controller geometry, using credited fixture photographs and fictional review content. They are not native device screenshots. The map basemap and native chrome are illustrative.

![Implemented phone flow](../design/journal-0.4.27/phone-board.png)

| Surface | Implemented behavior |
| --- | --- |
| Library | Larger central paper; neighboring pages turn in perspective during a horizontal drag. Name, date and actions sit below the paper. Search/filter controls collapse on short windows. Only the current page and its two neighbors are mounted. |
| Material picker | Source tabs and date filters above the photo grid; selected photos and ordering in a separate bounded area; Next remains reachable. Existing album/observation/favorite/sample sources remain. |
| Setup | The actual selected photos, title, style, notes and ratio produce a live starting-page preview. Browsing this preview does not save a new document. Start stays outside the independently scrolling form. |
| Editor | Paper is the main surface. Page, Element and Decoration tabs group tools; tapping an element selects its tools. Undo/redo, crop, layers, templates, background, ratio, AI history, saving and export remain available. |
| Related tools | Crop, layers, templates, AI, AI history and sharing use the right tool slot in wide windows. Close, backdrop and the existing downward header drag dismiss the overlay. More uses the shared choice sheet. |
| Map | Bottom preview/results panels meet the top of the tab bar. On wide windows the compact preview is centered; expansion moves search left and opens results right at the same top margin. The native map keeps its full size. |

[Carousel drag and return study](../design/journal-0.4.27/carousel-drag-return.mp4) drives the implemented pose function. It demonstrates perspective and cancellation geometry, not native frame rate or touch latency. The existing long-hold, swipe-up share and swipe-down delete gestures remain; deletion still requires its existing confirmation.

## Available-window and pane policy

Layout follows the available WeChat window, rather than guessing the device model or physical fold posture. A narrow app window on an unfolded device uses the narrow layout. Dimensions below are logical pixels; body height excludes the app header and any applicable tab area.

| Available window | Gallery / creation | Editor / related tools |
| --- | --- | --- |
| Width below 700, or body height below 380 | Stacked flow; compact filters on short windows; independently scrolling material/form areas | Canvas above a bounded scrolling inspector. Tiny windows reduce chrome. |
| Width 700–999 and body height at least 380 | Gallery controls about one third, paper stage the remainder. Creation gives about two thirds to material/preview and one third to selection/settings, with a 280px minimum settings pane. | Half canvas, half inspector. The related tool replaces the inspector slot while open. |
| Width at least 1000 and body height at least 380 | Same main/auxiliary hierarchy; the gallery and material grid use the extra width | About two thirds canvas, one third inspector. Inspector is capped at 480px on larger desktop windows. No artificial third navigation column. |
| Wide window, Focus enabled | Creation retains its task-specific layout | Whole available editor width for paper. Back or Exit focus restores the inspector. Folding into a narrow/short window restores normal tools automatically. |

![Implemented wide workspaces](../design/journal-0.4.27/wide-board.png)

Physical hinge avoidance is not claimed: WeChat must expose usable display segments before a hinge can be positioned reliably. The current policy works from the reported available window. Cover screens, unusually short/wide windows, safe areas, dual-width and three-panel-width fixtures are included in source audits; physical devices and the host keyboard still need acceptance.

## Navigation and continuity

| Surface / overlay | Logical place and Back behavior |
| --- | --- |
| Library | Journal root; opening a document does not create a parallel journal list. |
| Material picker | Child of library. Back returns to library. |
| Setup | Child of material picker. Back returns to the picker with selection retained. |
| Editor | Opens a saved or newly created document. Back saves pending changes successfully before returning to the refreshed library. A failed save keeps the editor open. |
| Focus | Editor display mode. Back restores its inspector before leaving the document. |
| Crop / layers / templates / AI / AI history / sharing | Related overlays over the owning flow, not independent peer pages. Back closes the active overlay first. AI history returns to the AI tool when opened from it. |
| Filter / calendar / More | Temporary controls owned by their current surface. Back dismisses them before changing the parent flow. |

Resize finishes the current adjustment/text edit and recalculates geometry without replacing the document, selection or undo/redo history. The focus-mode and fold tests exercise this continuity. Full editor-session behavior and keyboard composition on a physical device are still native acceptance items.

## Data and performance boundaries

Original media and saved documents retain their existing IDs and storage. Edit history and AI suggestions/history remain intact. AI still previews a suggestion before application; this visual pass made no live model requests.

The carousel sends three cached page previews through the bridge. Idle preview generation adapts to pixel ratio, caps each edge at 1440px and bounds area near 1.6 megapixels per preview. Old 384px cached previews can upgrade without invalidating originals. Revision guards reject stale asynchronous results. Gallery derivatives use a 1024px edge cap; originals and export content remain independent.

The existing warm-shelf Node proxy (18 six-photo documents, 100 deck changes) measured 132,217 serialized bridge bytes and zero full-document shelf reads during those changes. Its historical comparison is the script's 0.4.13 baseline, not 0.4.26. This excludes migration, thumbnail generation, native decoding, memory pressure and FPS. [Raw proxy result](../design/journal-0.4.27/deck-proxy.json).

## Validation

| Evidence | Result and limit |
| --- | --- |
| Client `npm run verify` | 555 tests pass; strict source/type checks; bundled WCC compiles 29 WXML files and WCSC 32 WXSS files. |
| Journal layout projections | 417 available-window profiles × 30 states = 12,510 cases; zero failures. Checks include bounds, paper fit, pane separation, reachable actions, tool overlays and loaded fixture images. |
| Map layout projections | 417 profiles × 16 states = 6,672 cases; zero failures. Checks include zero bottom gap, centered compact preview, aligned search/results and retained native-map size. |
| Backend local suite | 524 passed, 53 skipped with deprecation warnings treated as errors. This was a local Python 3.12 environment, not a claim about hosted CI. |
| Backend formatting | Four existing Python files were formatted with Ruff 0.17.2. AST comparison confirmed no semantic change; backend-wide Ruff lint and formatting checks pass. |

[Journal audit](../design/journal-0.4.27/journal-layout-result.json) · [Map audit](../design/journal-0.4.27/map-panel-result.json) · [Source fingerprints and validation scope](../design/journal-0.4.27/validation.json) · [Capture provenance](../design/journal-0.4.27/capture-provenance.json) · [Photo credits](../design/journal-0.4.27/fixtures/credits.json).

Source checks do not establish native touch performance, keyboard handling, physical hinge placement or visual acceptance. There was no backend deployment, experience upload or paid inference. The earlier selected-location server contract still requires a maintainer service update; historical approximate points are not corrected by this UI change.

## Review and next work

1. Review the phone board, perspective motion and wide editor. Give feedback on paper size, tool density and pane proportions.
2. Native acceptance: long-hold then up-share/down-delete and cancel; inner sheet scrolling and close/backdrop/drag dismissal; keyboard text/numeric editing; fold/resize with a selected element and dirty history; large existing documents and idle thumbnail upgrades.
3. Continue identification and discussion/chat after that feedback. Coordinate profile work with the teammate's pending [prototype PR #35](https://github.com/bird-assistant/bird-assistant/pull/35), which changes account, badges, quick notes and daily quiz flows. That PR currently changes prototype/docs rather than the Mini Program runtime. Keep the existing accepted bird/observation detail treatment unless feedback asks for changes.
4. Review/deploy the selected-location service contract separately; verify two-account visibility with the same AppID/service. Upload an experience build only when explicitly requested.

## Existing Windows checkout — expect 0.4.27

Use the existing app checkout and DevTools project. This update stops on local changes and Git/npm failures. It preserves local AppID/configuration and journal data; the separate helper terminal needs no change. The personal review branch remains `feat/map-b-round-1`; personal main contains the review plan and evidence, not the runtime candidate.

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
    if ($birdVersion -ne '0.4.27') { throw "Unexpected version: $birdVersion" }
    Write-Output $birdVersion
}
```

## Reproduce source review

Run inside the client project (`miniprogram/` in the team repository). The Python audit/capture helpers require Playwright, Pillow and a locally installed Chromium; the motion helper also requires FFmpeg. Pass its executable using `--browser`. These are review dependencies, outside the Mini Program runtime. The four credited fixture photos live in docs and are not bundled in the app.

```sh
npm ci
npm run setup
npm run verify
BIRD_LAYOUT_OUT=/tmp/bird-journal-review BIRD_LAYOUT_PROFILES=docs/testing/phone-2020-2026-matrix.json node scripts/review-phone-layouts.mjs --journal-review
python scripts/review-journal-layouts.py /tmp/bird-journal-review --browser /path/to/chromium --workers 2
BIRD_LAYOUT_OUT=/tmp/bird-map-review BIRD_LAYOUT_PROFILES=docs/testing/phone-2020-2026-matrix.json node scripts/review-phone-layouts.mjs --map-destinations
python scripts/review-map-panels-0427.py /tmp/bird-map-review --browser /path/to/chromium
python scripts/capture-journal-0427.py /tmp/bird-journal-review /tmp/bird-map-review /tmp/bird-review-captures --browser /path/to/chromium --motion
```

Individual captures: [gallery](../design/journal-0.4.27/phone-gallery.png), [materials](../design/journal-0.4.27/phone-materials.png), [setup](../design/journal-0.4.27/phone-setup.png), [editor](../design/journal-0.4.27/phone-editor.png), [element tools](../design/journal-0.4.27/phone-elements.png), [lower element tools](../design/journal-0.4.27/phone-elements-bottom.png), [More](../design/journal-0.4.27/phone-more.png), [share](../design/journal-0.4.27/phone-share.png), [crop](../design/journal-0.4.27/phone-crop.png), [empty](../design/journal-0.4.27/phone-empty.png), [cover screen](../design/journal-0.4.27/cover-gallery.png), [dual editor](../design/journal-0.4.27/dual-editor.png), [dual setup](../design/journal-0.4.27/dual-setup.png), [wide AI](../design/journal-0.4.27/trifold-ai.png), [wide crop](../design/journal-0.4.27/trifold-crop.png), [focus](../design/journal-0.4.27/trifold-focus.png), [map board](../design/journal-0.4.27/map-board.png).
