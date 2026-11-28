# 0.4.25 — planner reference 01, first implementation

29 November 2026 (Beijing). Baguette chose **01 — photo first** for the planner, bird information and observation details. This build implements the **planner first**. Bird/observation restyling, the full-map foldable drawer and short-window filter collapse remain the next map steps. White is the default; the dark board is still a future option.

[Selected concept boards and navigation rules](MAP-VISUAL-EXPLORATION.md) · [Earlier 417-window baseline audit](PHONE-REVIEW-2026-11-29.md).

## What changed

The planner starts with a quiet landscape header, a clear heading and one grouped settings surface. Date and time remain separate 44px actions within the departure row; duration and radius retain their existing choices. The origin is a compact row whose Change action offers current location or map picking. The two actions no longer read like another large button group.

The optional question leads to one primary generation action. The action stays in normal document flow so it cannot cover the note field; small screens can scroll to it. Privacy disclosure and quick-question examples remain available beneath it. No response pane or empty decorative column appears before advice exists. Wide windows centre the input page, then use the existing form/results columns after an answer arrives.

The generated header is app-owned decorative artwork, not a photo of the user's selected area or a destination recommendation. Its JPEG export is **119,682 bytes**, stored in the field subpackage; no remote image request is needed. [Prompt and export provenance](../design/trip-0.4.25/hero-provenance.json). Main/field source-file totals were approximately 1.53MB/0.41MB after this change, not an exact DevTools upload-package measurement.

Existing account-owned history, question presets, selected species, date/time, precision disclosure, request endpoint, idempotency and result content remain. Opening the origin menu does not change date/duration/radius. Date, time and origin sheets are mutually exclusive.

## Actual source previews

These project the current WXML/WXSS, not the concept generator. Header/capsule/chrome and data are fixture approximations; the decorative photograph is the shipped local asset. The full phone image includes scrollable content.

| Planner — Pura 80 Pro profile | Origin choice |
| --- | --- |
| ![Planner](../design/trip-0.4.25/planner-phone-full.png) | ![Origin sheet](../design/trip-0.4.25/planner-origin-sheet.png) |

| iPhone mini profile | Narrow window — full content |
| --- | --- |
| ![iPhone](../design/trip-0.4.25/planner-iphone.png) | ![Narrow](../design/trip-0.4.25/planner-narrow-full.png) |

![Wide answer — existing result style retained](../design/trip-0.4.25/planner-wide-advice.png)

[No origin](../design/trip-0.4.25/planner-no-origin.png) · [Long origin and note](../design/trip-0.4.25/planner-long-origin.png) · [Error](../design/trip-0.4.25/planner-error.png).

## Validation

`npm run verify`: **511 tests**, **28 WXML / 31 WXSS** compiled. Two added behavior tests exercise origin routing without accidentally interpreting a menu index as a condition value, and independent date/time changes with a single open sheet.

The planner review contains **417 windows × 10 states = 4,170 cases**, including initial/answer/history/date/time/origin/no-origin/long-text/busy/error states. It also checks real submit-button bounds against the note field, date/time 44px targets and condition text bounds. [Result](../design/trip-0.4.25/layout-result.json). The earlier whole-map 9,591-case audit describes the previous runtime snapshot and is not added to this count.

The first source render exposed a sticky action overlapping the note. That was removed before publishing; the new overlap assertion guards it. Source geometry is distinct from native WeChat/hardware acceptance. No live/paid advice request, server deployment, CloudBase activation or WeChat experience upload was performed.

R135: 01 selected; planner implemented for visual review, detail pages follow. R139 tracks this focused planner implementation. R136/R138 still track the proposed full-map auxiliary pane and collapsed filters.

## Update the existing standalone Windows checkout

Use **`C:\Workspace\bird-assistant\bird-assistant-miniprogram`** with its existing DevTools project. Expected package/startup/diagnostic version: **0.4.25**. This is the same review branch; preserve local configuration, AppID and data.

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

For the team monorepo, run npm commands from its `miniprogram` directory. The existing standalone Windows path above does not change.
