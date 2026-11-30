# 0.4.30 — E carousel, restored paper gestures and media editing

30 November 2026 (Beijing). Continue on the existing review branches and draft PRs. The 0.4.29 joined-prism interpretation and hand-authored paper clips were rejected; this revision supersedes them. Runtime/package version is **0.4.30**.

## Journal deck and gestures

![E comparison](../design/visual-0.4.30/deck-reference.png)

The main cover occupies up to 74% of its gallery width. Each neighbor has a 5%-of-cover inner gap and a near edge 90% as high as the main cover; its outer edge recedes. Covers have 12px corners. The turn interpolates those poses continuously and still mounts only the current journal and its two neighbors. Existing content, document identity and 3:4, 1:1 or 4:3 ratios remain intact; the reference artwork is not substituted for a user's journal.

[Carousel replay](../design/visual-0.4.30/motion/carousel-controller.mp4) · [Share replay](../design/visual-0.4.30/motion/share-controller.mp4) · [Bin replay](../design/visual-0.4.30/motion/delete-controller.mp4).

The replays execute the production Page touch handlers and timers. Holding for one second arms the outward glow. Upward movement keeps its hint below the paper, reveals fog/clouds/birds and flies a shrinking, rotating paper into sharing; it never exposes the bin. Downward movement puts its hint above the paper and reveals the closed bin. The paper's lower edge reaches the measured mouth before red/open-lid readiness; release then shrinks and rotates it into the mouth. The original confirmation and storage behavior remain.

Neighbors and the normal gallery caption are hidden throughout an operation. Sharing keeps the focused paper hidden until the sheet closes; cancel/close returns the deck with a fade upward. The old manual recording script is retired because it incorrectly showed the bin during sharing. These new clips simulate the wx adapter and cancel native deletion confirmation; no real file is deleted. Native WeChat motion and share menus still need acceptance.

## Photo appearance and importable metadata

![Photo tools](../design/visual-0.4.30/editor-board.png)

Each photo now supports border width/color, no/soft/lift shadow and integer corner values 0–5. Preview, thumbnail and Canvas export use the same appearance settings. Crop, stretch/cover, sizing, rotation, opacity, undo/redo and originals remain. Each text box retains its own font.

The inspector reads available camera data locally: camera/lens, ISO, focal length, shutter, aperture, resolution, white balance and exposure compensation. Journal-only context extraction also supports the file's capture date, Artist field and validated GPS coordinates. Missing values remain blank and can be filled manually. EXIF dates retain the camera clock value without inventing a timezone; GPS is labelled WGS84, without inventing a place name. Serial numbers and MakerNotes are ignored. Reads remain bounded to the first 256KiB and support JPEG/PNG/WebP/classic TIFF metadata; unsupported or unreadable formats remain usable as photos.

Choose individual fields and insert them into a new or existing editable text box. Manual values are labelled separately from file values. Location is not selected by default. New text uses available whitespace; appending to an existing box is rejected if it would overflow the page or grow into another photo/text. Reading the inspector does not dirty the document or invalidate an export. Stale completions cannot change another selected photo or journal. The shared camera-metadata path continues to omit journal context.

## Forum, publication and field guide

![Forum screens](../design/visual-0.4.30/forum-board.png)

Actual image stages are transparent in the composer and shared photo front. Related cards, controls and thumbnails use a consistent corner family. Publication search/location controls have explicit spacing, and settings retain gaps even when labels wrap. New post uses a pencil; draft tray/count/label and existing reaction feedback remain.

Reply presentation follows the real parent graph in chronological branch order. Three levels are visible initially; deeper continuations collapse behind an explicit count. Long wide branches also have a bounded preview. Expansion keeps every descendant and its actual reply target, while indentation stops increasing after two small steps. Pending replies, backend feature gates, reply drafts and pagination remain. Cycles and unavailable parents are handled without dropping rows. [Reply composer](../design/visual-0.4.30/reply-composer.png).

The field-guide index now uses quieter paper groups and the same control/corner family. [Field guide](../design/visual-0.4.30/field-guide.png). The earlier custom-font and post-opening studies remain directions for later native integration; this release does not claim those prototypes are native features.

## Available-window checks

![Cover and unfolded editor](../design/visual-0.4.30/compatibility-board.png)

Narrow windows retain paper above tools. Unfolded editors keep the journal on the left and tools on the right; larger three-panel windows devote roughly two thirds to the canvas and one third to tools. Portrait overview retains the inspector. Landscape expansion remains explicit. Small cover windows keep an accessible filter icon and compact gallery actions. [Unfolded gallery](../design/visual-0.4.30/unfolded-gallery.png).

Validation: **579 client tests**, strict source/type checks, WCC29/WCSC33. The 417-window matrix passes 13,344 journal and 10,425 forum/capture cases. Follow-up scans cover all 137 sub-500px-high profiles (1,507 journal states after the compact-filter change) and all 417 publication windows after fixing isolated-component projection. These are rechecks of affected cases, not additional unique devices. The three controller replays check 327 frames for bin gating, hidden paper/background/caption and hint separation.

[Validation](../design/visual-0.4.30/validation.json) · [Journal audit](../design/visual-0.4.30/journal-layout-result.json) · [Forum audit](../design/visual-0.4.30/studio-layout-result.json) · [Replay provenance](../design/visual-0.4.30/motion/controller-replay.json) · [Photo credits](../design/journal-0.4.27/fixtures/credits.json).

The boards are source projections with credited fixture content. Camera metadata shown as manual layout examples is not asserted to belong to those fixture photographs. Native touch/keyboard, physical fold/hinge behavior, custom font loading and final device rendering remain separate acceptance work. No service deployment, experience upload or model call was performed. Existing recognition-mode engineering, native post-opening integration and the hosted writing route remain tracked in the English plan.

## Reproduce

Run `npm run verify`, then generate the matrix with `review-phone-layouts.mjs --journal-review` / `--studio-review` and the existing 417-window profile file. Run `review-journal-layouts.py` and `review-studio-layouts.py` against the generated directories. `capture-review-0430.py` captures the boards from those manifests.

For motion, generate `journalDeck,journalArmed` with `BIRD_CAPTURE_DATA_OUT=1` and a profile set containing the 365×814 review window. `review-paper-controller.py PROJECTION_DIRECTORY OUTPUT_DIRECTORY --browser /path/to/chromium` measures that rendered page, calls `record-paper-controller.cjs` and projects the recorded Page states. It does not manually invent a paper pose or bin visibility.


## Existing Windows checkout — expect 0.4.30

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
    if ($birdVersion -ne '0.4.30') { throw "Unexpected version: $birdVersion" }
    Write-Output $birdVersion
}
```
