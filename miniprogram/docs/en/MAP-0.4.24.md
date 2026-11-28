> Visual follow-up: the current wide map implementation remains the safe fallback. The new [full-map/auxiliary-pane proposal](MAP-VISUAL-EXPLORATION.md) supersedes its permanent left-rail design; it is awaiting reference review.

# 0.4.24 — map destinations and phone/foldable layouts

29 November 2026 (Beijing). Continue on `feat/map-b-round-1`. Baguette confirmed that the first map render matches the DevTools result and accepted the detached search/filter card. This round extends that direction to observation details, species information and trip planning. Journal, messaging, identification and optional dark mode remain outside this revision.

## What changed

- The default observation preview has a separate locate action. It keeps the actual native zoom and uses the server-provided display location: a public region or the owner's private point. Late native callbacks cannot recenter a changed/hidden map. Opening the observation remains a separate action.
- Drag the preview header upward to open all observations in the current region. The header gives drag feedback; a tap, horizontal gesture or cancellation keeps the preview. Existing list/filter close buttons, backdrop dismissal and downward header drag remain.
- Narrow phones keep the photo preview whenever height permits. Short windows put map controls side by side. Exceptionally short cover/split windows use compact controls with an observation-list entry; opening it uses the available content height so records remain readable. Search remains detached.
- Unfolded map windows use a left controls/records pane and a larger native map pane on the right. Native centering operates inside the visible map. Three-panel scenario width expands that map pane. Labels fit the left pane even when the overall window is wide.
- Trip planning has a form/result layout on wide windows and a scrolling column on phones. The condition labels/values are larger, advice is grouped into compact sections, and a new or restored answer scrolls into view after rendering. Starting position, conditions, history ownership and existing AI endpoint remain.
- Species information has a compact save action, clearer title/Latin-name hierarchy, photo/facts columns on wide windows and aligned places/discussion tabs. Observation detail has a clearer header, photo actions and wrapping location facts. A resize refits an observation photo from its original dimensions.
- Map-only component variants keep the existing photo flip, image preview, map ripple and other modules' appearance. A resize preserves current filters, selected observation and its focus state. It cancels a partial header drag.

## Phone previews

These are actual WXML/WXSS source projections with labelled fixtures, not fresh image-generation concepts. Basemap/marker positions and OS/WeChat chrome are illustrative; observation, advice and weather content are fixtures. Baguette's simulator confirmation applies to the earlier map pass, not every new device/module in this round. Portrait record and planner images include their scrollable content. The advice image shows the result after scrolling to it.

| Map — Pura 80 Pro profile, 365×814 | Trip setup — same profile |
| --- | --- |
| ![Map](../design/map-0.4.24/map-phone.png) | ![Planner](../design/map-0.4.24/trip-phone-full.png) |

| Bird information — same profile | Observation detail — same profile | Advice after generation — fixture |
| --- | --- | --- |
| ![Bird](../design/map-0.4.24/bird-phone-full.png) | ![Observation](../design/map-0.4.24/record-phone-full.png) | ![Advice](../design/map-0.4.24/advice-phone.png) |

[Bird places tab](../design/map-0.4.24/bird-places-phone.png) · [Time sheet](../design/map-0.4.24/time-phone.png) · [Date sheet](../design/map-0.4.24/date-phone.png).

## Compatibility previews and navigation

The two extra images in the first round were the **synthetic 320×568 boundary** and an **820px iPad-sized window**. They were not two additional phone measurements. This round excludes iPad profiles and labels device-list profiles separately from synthetic foldable/cover/split-window scenarios.

| iPhone 12/13 mini DevTools profile, 375×812 | Synthetic narrow window, 320×568 | Samsung-style cover scenario, 320×780 |
| --- | --- | --- |
| ![iPhone](../design/map-0.4.24/map-iphone.png) | ![Narrow](../design/map-0.4.24/map-narrow.png) | ![Cover](../design/map-0.4.24/map-cover.png) |

| Samsung-style unfolded scenario, 690×790 | Huawei-style trifold expanded scenario, 1080×820 |
| --- | --- |
| ![Unfolded](../design/map-0.4.24/map-fold.png) | ![Expanded](../design/map-0.4.24/map-trifold.png) |

![Wide trip form/results](../design/map-0.4.24/trip-wide.png)

![Wide photo/facts](../design/map-0.4.24/bird-wide.png)

The map gets two panes from 680px usable width when height permits. The planner gets two columns from 720px; bird photo/facts from 700px. These are content-fit decisions in logical window pixels. A cover or split window uses the narrow layout, even on a physically large phone. Closing the observation pane retains the map; native Back from a trip, record or species page returns to the previous page. Resizing adds no navigation entry and does not clear the consultation inputs.

The review set contains **38 phone/foldable/safe-area windows × 23 states = 874 cases**, including 34px iPhone-style and 24px Android-style bottom-inset stress scenarios. Device-list dimensions came from the user's DevTools list; new Samsung/Huawei-style foldable scenarios are not claimed as measured hardware viewports. Physical posture/hinge behavior and whether WeChat runs on a particular cover screen remain device checks. The implementation follows usable window size reported by WeChat and consumes no hinge geometry.

## Validation and version identity

`npm run verify`: **509 tests**, **28 WXML / 31 WXSS** compiled. Layout checks cover page/modal overflow, preview/locate separation, left-pane label space, map attribution separation, close-button shape, planner columns, photo/facts separation and long-page scrolling. Behavioral tests cover public/private locating, stale callbacks, cover→unfolded→cover state retention, photo refitting, answer-scroll cancellation and version consistency. [Evidence](../design/map-0.4.24/evidence.json).

Package, startup checkpoint and diagnostic report all use **0.4.24**. The previous 0.4.22 label was retained from the merged baseline and caused avoidable confusion; review versions now advance past 0.4.23. This is a pushed review build, not a WeChat console upload or hardware certification. No server change, deployment, paid AI execution or CloudBase activation occurred.

R124: main map direction accepted; remaining map visual review continues. R131: phone/foldable layout and continuity checks. R132: map destination visual pass. R133: preview locate and upward drag. R134: consistent 0.4.24 identity. All earlier backlog IDs remain.

Remaining map destinations for later review include bird comparison, bookmark management and the location-picker page; this round retains their existing behavior. New record/species/planner visuals need feedback before journal work begins. Server-dependent shared-map visibility and existing native auth/passive warnings are separate unresolved items.

## Update the existing Windows app checkout

The existing directory remains `C:\Workspace\bird-assistant\bird-assistant-miniprogram`. Use its app terminal and current DevTools project. Preserve local AppID/configuration, media and drafts. Expected package version is **0.4.24** on `feat/map-b-round-1`.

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

For the team monorepo, npm commands run in its `miniprogram` directory. This distinction does not change the existing standalone Windows path above.

## Reproduce the labelled review

From the app package directory, after dependency installation:

```bash
npm test
BIRD_LAYOUT_OUT=/tmp/map-review node scripts/review-phone-layouts.mjs --map-destinations
python3 scripts/review-map-destinations.py /tmp/map-review --browser /path/to/chromium
```

The optional review runner needs Python Playwright and an installed Chromium executable. It writes a manifest naming every profile/scenario and screenshot state. It is not a runtime dependency. The full source repo supplies the licensed bird photo; the standalone repo falls back to the existing illustration when regenerating fixtures.

Layout references: [Samsung window classes](https://developer.samsung.com/one-ui/largescreen-and-foldable/large_screen_layout.html), [Huawei screen/window differences](https://developer.huawei.com/consumer/en/doc/doccenter-multi-device/bpta-multi-device-screen-diff/). These inform the design; the code uses WeChat APIs, not native ArkUI/Android APIs.

Fixture photo: Георгий Виноградов (Georgy Vinogradov), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [iNaturalist photo 605652534](https://www.inaturalist.org/photos/605652534). The runtime uses photos returned by the existing services.
