# 0.4.26 — full map, predictable panels and photo-led details

29 November 2026 (Beijing). Candidate branch: `feat/map-b-round-1`. [Team draft PR 34](https://github.com/bird-assistant/bird-assistant/pull/34). This advances 0.4.25; it does not replace the frozen experience baseline or upload a WeChat experience build.

## Changes for this review

- The native map fills the complete field at a stable size. Expanding, collapsing and dragging overlays no longer shorten the map or expose an unrendered band. A narrow strip of the actual map remains visible for provider attribution.
- Both the short bird-sighting preview and observation list collapse on map operation. Automatic reopening starts enabled. A manual downward collapse disables it; upward expansion or tapping to expand enables it again. Late list responses respect that preference. A missing native region-end callback has a recovery path; hide cancels motion, preview, filter and native-map state.
- Loading previews keep a white surface and ordinary actions; disabled native buttons no longer draw gray blocks or lock the preview while requests are pending. The redundant bird-search submit arrow is removed.
- All locating links reuse the saved user zoom, including fractional zoom, rather than picking 11/13/16/17 according to the destination. The native map's center offset places a located point between the search block and lower overlay, or in the map portion beside an unfolded detail panel. Cluster expansion remains an intentional zoom-to-group operation.
- Short windows collapse filter rows into the search block. Tap the filter control or pull downward to expose them. Locate/bookmark actions stay vertical and clear the collapsed result header; an expanded list hides those floating actions when it needs their space. Search suggestions stay within the available field. Similar map and planner choice sheets have a 270px body cap; overflowing choices scroll inside. The panels catch inner touch moves and app touch listeners are explicitly non-passive, avoiding passive-listener cancellation warnings.
- Unfolded home remains a full map with centered floating search and individual source/date/visibility filters when space permits. Controls move left. Expanded records and one shared bird/observation detail surface overlay the right half on dual-width windows and the right third on windows at least 1000 CSS pixels wide. Bird → observation replaces the same surface; Back restores the previous detail; Close clears it. Folding retains that detail as a full-width overlay. These are available-window rules, not claims about physical hinge detection.
- Observation details now place a compact author row before the photograph, then the title, note, facts and location/species actions. Species pages put the photograph before the name and facts. Images keep their full aspect ratio with max dimensions; the image rectangle has no solid backdrop or cropped filler. Photo actions use the page width. The planner's phone hero has square edges; its inset wide layout rounds all corners.

## Location precision: prepared source fix, service update required

The business service's existing public preview rounds coordinates to **one decimal degree** in `display_point`. That explains kilometre-scale pin movement. The WGS84 → GCJ-02 conversion already exists; this defect is the additional public-coordinate rounding.

The new opt-in contract is `location_precision: "selected"`, advertised by `GET /api/v1/community/capabilities` as `mapSelectedLocation: 1`. New selected-location map previews retain the chosen GCJ-02 point (or convert WGS84 once), label it “作者所选位置”, and use it consistently in approved map records and species places. Sharing a selected point is explicit in the map-publication flow. Requests that omit the new option keep the old approximate contract. Existing public payloads and externally supplied approximate records are not rewritten or falsely labelled precise; private originals are unchanged.

The client checks that capability before requesting a selected-location preview. An older service cannot silently publish another displaced pin: it shows an update-required message and retains the draft. Related forum posts continue to link to the map observation rather than acquiring a second, differently rounded point. Existing coarse posts require their author to re-share from the retained original or reselect the position after the service update. No server deployment or data migration is performed here.

## Actual source previews

![0.4.26](../design/map-0.4.26/phone-board.png)

![Foldable](../design/map-0.4.26/foldable-board.png)

These are WXML/WXSS projections with fixtures, not generated concept art. The basemap and OS/native chrome are illustrative. The shipped image-fit rules and panel geometry are rendered from the candidate source. [Selected reference 01](../design/map-exploration-2026-11-29/01-photo-led.png).

| Map loading — no gray block | Manual collapse |
| --- | --- |
| ![Loading](../design/map-0.4.26/map-loading.png) | ![Collapsed](../design/map-0.4.26/map-collapsed.png) |

| Observation | Species |
| --- | --- |
| ![Observation](../design/map-0.4.26/observation.png) | ![Species](../design/map-0.4.26/species.png) |

![Pura X Max-sized available window, full map](../design/map-0.4.26/pura-x-max-map.png)
![Dual-width window, shared detail slot](../design/map-0.4.26/pura-x-max-detail.png)
![Trifold-width window, one-third detail over two-thirds map](../design/map-0.4.26/trifold-detail.png)

[Full observation](../design/map-0.4.26/observation-full.png) · [Full species page](../design/map-0.4.26/species-full.png) · [Phone records](../design/map-0.4.26/map-records.png) · [iPhone](../design/map-0.4.26/iphone-map.png) · [Short window](../design/map-0.4.26/short-window.png) · [Planner](../design/map-0.4.26/planner.png) · [Filter panel](../design/map-0.4.26/filter.png).

## Validation and remaining acceptance

- `npm run verify`: 523 client tests; 29 WXML and 32 WXSS files compile. New behavior tests cover manual versus automatic panel state, late responses, missing end callbacks, repeated hide/show and filter access, shared detail navigation, centering geometry and cross-page fractional zoom preservation.
- Business-service community tests: 28 pass, including selected-point preview → moderation → map detail → species places and legacy approximate compatibility. Targeted Ruff checks pass.
- Source layout: **417 windows × 32 states = 13,344 cases**, with zero detected geometry violations. Photo states execute the actual compiled image-fit methods. Checks include search/result/control overlap and the full native surface, with a separate 12-window gallery review. The result is in [layout-result.json](../design/map-0.4.26/layout-result.json). Review profiles are labelled available CSS windows, not confirmed hardware postures.
- The reported app-wide loss of clicks still needs a long native DevTools/phone run. Source fixes address stale map-motion state, pending-preview action gates, overlay cleanup and touch ownership. A browser projection and mocked bridge tests cannot certify the entire native failure has disappeared.

Accept the map on native WeChat before starting the journal redesign. Check a long session with repeated search/filter/detail/back actions, map gestures and manual panel collapse; selected-point publication also waits for the reviewed business-service update. Journal, identification, messaging and dark mode remain separate work. No paid/live advice call, CloudBase activation, backend deployment or experience upload was performed.

## Update the existing Windows checkout

Use **`C:\Workspace\bird-assistant\bird-assistant-miniprogram`** and its existing DevTools project. Expected package/startup/diagnostic version: **0.4.26**.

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
