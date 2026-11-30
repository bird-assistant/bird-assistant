# 0.4.31 — transparent cover corners and a complete media-review pass

30 November 2026 (Beijing). Continue on the existing review branches and draft PRs. Package and startup version: **0.4.31**. The accepted neighboring-cover perspective is unchanged.

![Journal and forum source screens](../design/visual-0.4.31/journal-forum-field-guide.png)

## Journal covers and the short cover window

The old higher-specificity active/neighbor rules gave the outer card a 2px radius while its content used 12px. All cover hosts now use the same 12px radius, with a separate flat clipping surface inside the 3D transform. Cover hosts and bitmap layers are transparent outside the rounded paper. This applies to both cached images and the live composition; it does not alter a journal's ratio, artwork, content or the accepted carousel geometry.

[Dark-backdrop composition](../design/visual-0.4.31/corner-dark-composition.png) · [Opaque bitmap clipping probe](../design/visual-0.4.31/corner-dark-opaque-bitmap.png) · [Pixel results](../design/visual-0.4.31/corner-probe.json).

On short cover windows, Open, Share and More form a vertical rail on the right. The carousel is centered within the remaining left area. The rail scrolls if the available height is exceptionally short and disappears during a paper operation. [327 × 327 source window](../design/visual-0.4.31/deck-cover.png). This is a supplied review-window size, not a claim that every cover screen runs WeChat.

The agreed hold/share/bin behavior remains. Replays execute the production touch handlers and timers, using measured rectangles. The phone and cover recordings each check 327 frames: no bin during upward sharing, no inactive journals or normal actions during an operation, no hint overlap, and no focused paper exposed before sharing closes. Native deletion confirmation is simulated and cancelled; no original is removed.

[Phone carousel](../design/visual-0.4.31/motion/carousel-controller.mp4) · [Phone share](../design/visual-0.4.31/motion/share-controller.mp4) · [Phone bin](../design/visual-0.4.31/motion/delete-controller.mp4) · [Cover share](../design/visual-0.4.31/motion-cover/share-controller.mp4) · [Cover bin](../design/visual-0.4.31/motion-cover/delete-controller.mp4).

## Colors and selection

Photo borders and individual text/tape elements can use a full hue/saturation/brightness picker, a two-dimensional color field, HEX, RGB channels, grayscale and color presets. Changes stay in the picker until Apply, which creates one undoable edit. Cancel does not change the document. An obsolete target cannot receive a color after another photo or journal is selected. Resizing keeps the picker draft and remeasures the touch surface; leaving the page discards the uncommitted choice.

Green photo frames receive white selection dashes on dark green or dark dashes on light green, with a contrasting halo and a separate gap outside the actual frame. The dashes move slowly clockwise, pause while dragging/resizing or adjusting an element, and stop for reduced motion. These selection marks never enter thumbnails or Canvas output. [Dark-green frame](../design/visual-0.4.31/selection-dark-green.png) · [Light-green frame](../design/visual-0.4.31/selection-light-green.png).

The existing per-photo shadows, borders and integer corners 0–5, crop/size tools, metadata insertion, per-text-box fonts, undo/redo and original files remain. The earlier [font study](VISUAL-0.4.29.md) still awaits native font loading, measurement and export work.

## Forum consistency

Composer images and their preview tiles have square corners so the actual image remains visible while editing. Published feed/detail media keep the shared 12px corners and transparent image fronts. The composer, publication, post detail, field-guide destinations and comparison now use the same custom header component and measured capsule/status-bar spacing.

Public Share and Forward sit on one row with separate icons and an 8–10px gap. Reply groups have an explicit conversation heading, count, gray vertical rail and parent-reply label. The existing real parent graph, three-level collapsed preview, bounded indentation, expansion, pending rows, account-scoped drafts and backend capability gate are preserved. [Share/forward row](../design/visual-0.4.31/share-forward.png) · [Reply group](../design/visual-0.4.31/reply-group.png) · [Expanded group](../design/visual-0.4.31/reply-group-expanded.png).

## Identification subpages

![Identification source screens](../design/visual-0.4.31/identification-field-guide.png)

Import, photo review, audio review, video review, batch progress, candidate results, unknown results, notes/time/place, saved receipts and retryable errors now share the calmer white/green treatment. After analysis, import/scope controls collapse behind an explicit button, so candidates are not buried below the original import form. Model score semantics, manual confirmation, cancellation, original media and existing save/share paths remain.

Audio playback uses the real local player, pause/resume, seek and native time/duration events. There is no fabricated waveform or inferred playback duration. Switching evidence or leaving the page stops and releases the previous owner; late callbacks cannot update a different file. Video retains native local preview and private saving; it does not become a supported photo-recognition input.

At usable widths of at least 760px and heights of at least 380px, media and review tools scroll separately: half/half below 1000px wide, then two-thirds media and one-third tools. Narrow or short windows use one vertical flow. Candidate comparison reserves a third for the observed target and two thirds for reference cards on wide windows, with the original candidate-choice event intact. [Dual window](../design/visual-0.4.31/identify-dual.png) · [Three-panel window](../design/visual-0.4.31/identify-trifold.png) · [Candidate comparison](../design/visual-0.4.31/identify-compare.png).

The [generated reference study](../design/visual-0.4.31/identification-reference.png) is a concept only. Implemented boards are compiled-controller/WXML/WXSS browser projections with credited photo fixtures and deliberately supplied result data, not live identification outputs or native WeChat screenshots. Audio/video fixtures do not establish native decoding or playback acceptance.

## Page inventory and the next checkpoint

| Area | Current review state | Remaining work |
| --- | --- | --- |
| Home/map, observation and bird detail, trip advisor | Earlier visual direction retained; shared destination headers aligned | Native long-session, map/fold/scroll and service-contract acceptance |
| Journal gallery, creation, ratio/style, editor, layers, crop, templates, AI/history and sharing | Previous rework retained; corners, palette, selection and short rail improved here | Native gesture/Canvas/keyboard checks; font-aware embedding/export |
| Forum feed, composer, draft tray, publication, post detail, replies and poll | Reworked source views; spacing, headers and reply grouping refined here | Device reaction/transition checks; native post-opening study remains open |
| Field-guide index/species and candidate comparison | Prior index/destination treatment retained; comparison and shared chrome aligned | Real-image, long-label and native navigation review |
| Identification import/review/result/unknown/saved/error | Reworked here, including wide and short windows | Native media playback, keyboard, real file metadata and result confirmation |
| Quick/wait capture system | Accepted camera visuals and existing bounded sparse sampler retained | Session authority, shutter priority/backpressure, evidence timing, quality, latency, heat and battery work; see [engineering baseline](RECOGNITION-MODES-0.4.29.md) |
| Profile, private/group messages, social settings, notes and backup/cloud tools | Next visual round; not represented as completed by this release | Coordinate profile work with the team, then review these routes explicitly |

The Windows Qwen helper configuration remains in place. A configured capability response is not a successful phone generation. Hosted writing routes and device generation remain separate open work; no credential, service deployment or model call changes are included here.

## Validation and reproduction

587 client tests, strict source/type checks and WCC30/WCSC34 pass. The 417-profile source matrix covers 14,595 journal and 15,012 forum/capture/review cases. Three projection states containing the isolated native bird-crop component are rechecked across all 417 profiles after correcting its browser wrapper (1,251 affected cases, not additional devices). [Validation](../design/visual-0.4.31/validation.json).

Run `npm run verify`, then `review-phone-layouts.mjs --journal-review` / `--studio-review` with `BIRD_LAYOUT_PROFILES=docs/testing/phone-2020-2026-matrix.json` and distinct `BIRD_LAYOUT_OUT` directories. Audit with `review-journal-layouts.py` and `review-studio-layouts.py`. Use `capture-review-0431.py JOURNAL_DIR STUDIO_DIR OUTPUT_DIR` for boards. Controller replay uses `review-paper-controller.py CALIBRATION_DIR OUTPUT_DIR`, optionally `--width 327 --height 327`; generate calibration files with `BIRD_CAPTURE_DATA_OUT=1` first. `check-corners-0431.py JOURNAL_DIR OUTPUT_DIR` reproduces the dark clipping probe.

These are source checks. Native keyboard, share menus, media decoding, touch timing, physical folds/hinges and final WeChat rendering remain device acceptance. No merge, deployment or experience upload is included.

## Update the existing Windows checkout

Keep uncommitted work. Check `git status --short` first; with a clean checkout, run from your personal repository:

```powershell
git fetch origin feat/map-b-round-1 main
git switch feat/map-b-round-1
git pull --ff-only origin feat/map-b-round-1
npm ci
npm run setup
npm run verify
```

Open the repository root in WeChat DevTools. Compile there and confirm the startup version is 0.4.31. Do not switch to personal main for runtime testing; main holds documentation and review evidence. Native preview/experience upload remains an explicit later step.
