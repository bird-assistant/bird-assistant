> Historical first pass. Use [0.4.24](MAP-0.4.24.md) for current previews and update instructions; Baguette accepted the main map direction.

# Map B — first focused review

29 November 2026 (Beijing). Branch `feat/map-b-round-1`, based on team main `ed907d93e5096ab8774d0f3289ef10ecf4d24818`. This is an isolated map iteration on the merged 0.4.22 baseline. The earlier broad 0.4.23 candidate and frozen 0.4.20 experience baseline remain separate. R124 stays open pending visual feedback. The next page is the journal, after map review.

## Comparing the actual composition

[Original B reference](../design/reference-B.png). The changes target B's floating search/filter card, compact photo preview sheet, inline trip action, white surfaces, green accents and system sans-serif typography. Existing search/filter/location/bookmark routes, map ripple and record-focus behavior remain.

| Merged baseline | Map round 1 |
| --- | --- |
| ![Before](../design/map-b-round-1/before-phone.png) | ![Map round 1](../design/map-b-round-1/home-phone.png) |

These screenshots project the checked-in WXML and WXSS with fixture data. The basemap and marker positions are illustrative; they do not emulate Tencent map tiles, native layering, 3D gestures, the OS status bar or the WeChat capsule. The same illustrative map is used on both sides. This is code-layout evidence, not a native DevTools screenshot or visual acceptance.

## Panels and boundaries

| Records | Scope filter | Species search |
| --- | --- | --- |
| ![Records](../design/map-b-round-1/records-phone.png) | ![Scope](../design/map-b-round-1/scope-phone.png) | ![Search](../design/map-b-round-1/search-phone.png) |

- One actual record is requested for the settled map region, using the active filters and `limit=1`. Debouncing, query deduplication and generation guards suppress stale responses after movement or hide. No invented live observation is inserted into the runtime.
- Public photo thumbnails, private placeholders, failed images, empty results, loading and retry states have bounded layouts. Private summaries never become public photo requests.
- Phone map height ends above the bottom sheet so its native provider attribution remains visible. The header grip opens the list on an upward swipe; the list header supports downward dismissal, with an explicit close button. Filter panels retain close, backdrop and header-drag dismissal.
- Short windows use a compact action bar. An expanded list hides floating controls if there is insufficient room below search; the row location action remains. Wide windows use a floating left panel. Labels truncate rather than squeezing controls.
- Search remains species search. The separate 地点 button invokes the native location chooser; this round does not claim a new typed POI service.

![Narrow phone, long labels](../design/map-b-round-1/narrow-phone.png)

![Wide window](../design/map-b-round-1/wide.png)

The trip-adviser page, record-detail page, bookmark-management page, demo map, journal, forum, messages and identification pages retain the merged baseline UI. Review those map destinations in a later map pass before moving on to journal. No server/API contract, deployment or CloudBase resource changed.

## Validation and next review

`npm run verify`: 502 client tests, 28 WXML and 30 WXSS compilations. The layout runner checked 12 map states across 38 windows (456 cases) for overflow, panel bounds, usable control space and attribution separation. It does not prove visual quality or native gesture behavior. [Evidence](../design/map-b-round-1/evidence.json).

Native DevTools Compile and phone checks remain: map layering and attribution, rotate/tilt/reset, place chooser return, keyboard/search, upward preview gesture, downward list/filter dismissal, photo failure, real account records and reduced motion. Existing native auth/passive warnings and two-account public-map visibility are separate unresolved checks; this visual round does not claim to fix them.

The next feedback should focus on search/filter proportions, bottom-sheet density, type sizes and side margins. Then refine the map's remaining destinations; journal stays deferred.

## Update the existing Windows app checkout

Use the existing app terminal and DevTools project. The helper terminal is separate. This branch deliberately reports package **0.4.22** because it isolates map work on the merged team baseline; it is not an uploaded 0.4.23 release. Existing AppID/private config and local data must be preserved.

~~~powershell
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
    & node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0) { throw 'Version check stopped.' }
}
~~~

For a full team monorepo checkout, run npm commands inside its `miniprogram` directory. The Windows path above is specifically the existing standalone app checkout. Do not reset/clean files or clear WeChat storage.

## Reproducing the source projections

From the app package directory after `npm ci`:

```bash
npm test
BIRD_LAYOUT_OUT=/tmp/map-b-round-1 node scripts/review-phone-layouts.mjs --map-review
python3 scripts/review-map-layouts.py /tmp/map-b-round-1 --browser /path/to/chromium
```

The Python runner needs Playwright and an installed Chromium executable; it is an optional local review tool, not an app runtime dependency. `BIRD_LAYOUT_REF=<commit>` uses that commit's templates, styles and map sizing helpers for baseline comparisons. The full monorepo checkout supplies the licensed guide photo; the standalone checkout falls back to the existing sample illustration.

Photo fixture: Георгий Виноградов (Georgy Vinogradov), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [iNaturalist photo 605652534](https://www.inaturalist.org/photos/605652534). The runtime uses photos returned by the existing API.
