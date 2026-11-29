> Superseded by [0.4.30](VISUAL-0.4.30.md). The user rejected the joined-prism geometry and these hand-authored sharing/bin clips. The old driver incorrectly exposed the bin during sharing; it is retired. These assets are historical, not current acceptance evidence.

# 0.4.29 — connected paper faces, restored camera and forum refinement

30 November 2026 (Beijing). Continue on personal `feat/map-b-round-1`; the team candidate remains [draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). The historical fork branch name is still `feat/journal-visual-0.4.27`. Runtime/package version is **0.4.29**. Personal main remains documentation/evidence only.

## Journal geometry and choreography

The three visible bitmap faces now share the axis of an octagonal prism. Each inner edge has the full height of the central face; the outer edge recedes. The pages are no longer independently shrunk cards. One shared pivot transform also keeps their seams together during a settling transition. The gallery still mounts only the current paper and its two neighbors; documents and original ratios are preserved.

![Implemented journal](../design/visual-0.4.29/journal-board.png)

[Prism turn](../design/visual-0.4.29/carousel-corrected.mp4) · [Sharing motion study](../design/visual-0.4.29/paper-share-study.mp4) · [Bin landing study](../design/visual-0.4.29/paper-delete-study.mp4).

Holding for one second still arms the outward glow. Upward travel reveals the cloud layer and birds with positions/phases sampled once per gesture. Opening sharing keeps the focused journal hidden, including across a resize/fold; closing the sheet returns it with a fade upward. The gallery can refit while that paper remains hidden. This behavior is covered by controller tests, rather than inferred from a static share screenshot.

Downward travel now targets the measured bin mouth in both axes. The page reaches it before the bin turns red and the lid opens; it no longer stops at a fixed 116 pixels. The existing confirmation and deletion/storage behavior remain. Motion clips are source studies, not native sharing or deletion recordings; no user file is deleted by the capture scripts.

The editor keeps its accepted paper/tools arrangement. Its Page/Element/Decoration underline now stretches toward the next module and catches up. Reduced-motion styles disable the decorative animation.

## Forum and camera

![Implemented forum and camera](../design/visual-0.4.29/forum-identify-board.png)

The forum uses a white elastic pill on a quiet segmented surface. The draft entry is a paper tray with a count badge and label. Likes and bookmarks have short icon animations; the existing pending locks and server-confirmed state remain.

The composer starts with an uncropped media preview and compact attachment shelf, then caption writing. The large preview mounts at most the current item and its neighbors. Next remains available above the media; draft saving, photo parameters, journal attachments and publication preview remain. Wide windows place media and writing beside each other.

![Forum child screens](../design/visual-0.4.29/forum-detail-board.png)

Post detail/replies and publication settings now share the feed's spacing, typography and control scale. The publication settings use consistent checked tiles. Polls, draft shelf, reply composition and lower publication controls are included in the review evidence. [Lower reply controls](../design/visual-0.4.29/post-detail-lower.png) · [Lower publication settings](../design/visual-0.4.29/publish-settings-lower.png).

Identification restores the earlier translucent overlay: smaller modes at the top, independently folding zoom/clue controls over the full narrow camera, and a pinned shutter. Very short windows put collapsed handles side by side. Wide windows retain adjacent camera/tools panes, with about half/half below width 1000 and a larger camera pane above that. Existing post-layout camera measurement and explicit clue choices survive. [Wide workspaces](../design/visual-0.4.29/wide-board.png) · [Short cover window](../design/visual-0.4.29/identify-cover.png).

Quick/wait system engineering is still open. The source has a bounded sparse-frame prototype; it does not establish high-frame-rate pre-capture, continuous audio/vision association or device heat/battery performance. [Current source and remaining engineering](RECOGNITION-MODES-0.4.29.md).

## Post-opening exploration

[Interactive opening study](../design/visual-0.4.29/forum-opening-study.html) · [Card reveal video](../design/visual-0.4.29/forum-opening-study.mp4).

This standalone study uses the implemented feed/detail styling and compares card reveal, gentle lift and quiet fade. Card reveal is the selected visual direction; quiet fade is the fallback. It sends no service requests and does not publish or react. Production retains the existing native route. A true shared-container transition needs supported routing or a reusable inline detail container, plus Back/scroll/reply/media-state integration; that migration is not claimed here.

## Real font comparison

![Actual font files](../design/visual-0.4.29/fonts/font-board.png)

| Font | Intended use | Corpus result |
| --- | --- | --- |
| Ma Shan Zheng | Short brush-style titles, closest to the reference direction | Missing some bird-name characters, traditional characters and accented Latin; requires fallback. |
| LXGW WenKai | Handwritten Chinese notes, with Latin/numbers | Covered the tested simplified/traditional Chinese, English and numeric/punctuation corpus. |
| Noto Serif CJK SC | Quiet book-like reading and CJK fallback | Covered that same corpus. |
| Cormorant Garamond | English headings and editorial accents | Latin face; requires CJK fallback and a separate choice for small numeric metadata. |

The board renders the actual upstream files. Selected direction: Ma Shan Zheng for short titles, WenKai for notes, with Noto Serif fallback; Cormorant is optional for English headings. It is a typography study, not a claim that these fonts are already embedded in WeChat. Existing runtime font choices remain device stacks. Native loading, glyph fallback, font-aware text measurement and editor/thumbnail/export parity must be verified before enabling custom faces. Full Chinese font files stay outside the startup package.

All four upstream projects supply SIL Open Font License 1.1. Original license texts, pinned download URLs, SHA-256 values, the exact test corpus and missing glyphs are in the [font register](../design/visual-0.4.29/fonts/font-study.json) and accompanying OFL files. The photo fixture credits remain in [the existing register](../design/journal-0.4.27/fixtures/credits.json).

## Validation and acceptance

571 client tests, strict source/type checks, 29 WXML and 33 WXSS compilations pass. The final source audit covers 417 available-window profiles: 12,510 journal and 8,757 discussion/capture cases. It checks visible template expressions and hidden background paper during sharing, as well as bounds, setup separation, shutter reachability and wide pane partitioning. [Validation](../design/visual-0.4.29/validation.json) · [Journal audit](../design/visual-0.4.29/journal-layout-result.json) · [Forum/capture audit](../design/visual-0.4.29/studio-layout-result.json).

Boards use actual WXML/WXSS/compiled-controller projections with credited fixture content. Native camera chrome/sliders are illustrative. Font specimens and the opening study have their own provenance and scope. Native touch, keyboard, font loading/export, camera alignment, fold continuity and long-session resource acceptance remain. Read hosted CI against the final PR head. No production deployment, experience upload, model call or font-provider integration was performed.

The earlier hosted writing gateway issue remains separate; keep the existing local helper terminal and key. This pass does not change provider routing.

## Existing Windows checkout — expect 0.4.29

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
    if ($birdVersion -ne '0.4.29') { throw "Unexpected version: $birdVersion" }
    Write-Output $birdVersion
}
```


## Reproduce the studies

Run `npm run verify` before generating projections. Use the existing 417-window matrix with `review-phone-layouts.mjs --journal-review` / `--studio-review`, then the two audit scripts. Capture boards and the prism with `capture-studio-0429.py`; capture paper choreography with `review-paper-motion-0429.py`, and build the standalone post-opening study with `review-forum-motion-0429.py`. Each accepts its projection directories, an output directory and `--browser /path/to/chromium`.

For the font study, install Pillow/fontTools in a review environment, then run `python scripts/review-fonts-0429.py EXTERNAL_FONT_CACHE OUTPUT --download`. The script downloads pinned upstream files outside the app package, verifies SHA-256, copies original licenses and renders the same specimen board. Existing caches work without `--download`. Full font files are not committed into the runtime.
