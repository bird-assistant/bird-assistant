# 0.4.41 — species, nearby evidence and focused utility repairs

1 December 2026 (Beijing). The user has not yet checked 0.4.40 in the simulator. Their screenshots are visual requirements and reports, not evidence of a regression verified on that version.

## What changes

- **Species:** remove the facts panel's white card; restore the elastic three-tab underline. The guide tab always returns to the top. Places/discussions only scroll when their bar is below the available viewport midpoint; otherwise the current position stays. A cubic ease-out takes 260–480 ms, is cancellable by touch/new tab/hide, and keeps the hero mounted to avoid height jumps.
- **Map:** a species/place handoff fills the search text with the bird name as well as setting its filter. X clears both. Existing date sorting, location precision, native map zoom and the restored result preview remain.
- **Find bird evidence:** `找鸟线索` inside the advisor keeps up to five temporary birds for the current process session. It queries the existing public species/places endpoint, checks the nearest 50 public areas and filters to 10/30/50/80 km. Shows records, latest dates and distances; each bird can be removed, errors retried, and a place opened with the visible species filter. Late completions cannot overwrite a changed range/origin. A sixth choice never silently evicts an earlier one. This first stage works without Qwen and displays its coverage limit. It is neither a real-time presence feed nor an encounter probability model.
- **Trip page:** shared custom header, improved title/form spacing, explicit search range and 50 km client/server support. Existing dawn plus new generated day/sunset/night imagery follows the selected departure hour (decorative fixed bands, not live weather or astronomical sunrise). Older servers rejecting 50 km receive a useful alternative-range message; 50 km evidence filtering already works through the old endpoint.
- **Qwen source:** an optional lookup round can no longer consume all 48 seconds. Reserve final-answer time, stop late extra lookups, and after a lookup timeout finalize once from already validated evidence. Do not retry the stalled lookup or invent missing information. This is a tested server patch, not proof that the hosted timeout is fixed.
- **Utility pages:** focused notes pane/write-button/search/empty-state refinements; saved-place vertical ellipsis; readable settings rows and cache captions; account/privacy shortcut grid and explanation; backup/export/recovery spacing. Private observations explain how to save from the publishing flow and how that differs from journal backup.
- **Artwork:** one generated contributor-badge art sample is integrated. Three generated departure-time hero photographs are packaged in the field subpackage. The remaining 12 badges and rank emblem retain their current artwork pending individual rendering; the entire collection is not represented as newly rendered. Prompts and packaging metadata: [artwork.json](design/visual-0.4.41/artwork.json).
- **Photo cards:** retain aspectFit and identical supplied face dimensions; allow the perspective stage to overflow while each face clips only its rounded corners. Successive flips increase rotation by 180 degrees. Scrolling the parameters does not trigger a flip. Reduced motion remains supported.

## Evidence and practical limits

- Client: **704/704 tests**, TypeScript, bundled WeChat WCC (34 WXML) and WCSC (41 WXSS) pass.
- Backend: **552 passed / 53 optional-runtime skipped**, **87.64% coverage**; Ruff check and formatting pass. A simulated optional Qwen timeout still produces a validated final response; 50 km is accepted by the updated request contract. No paid model call.
- Source geometry: **234 light + 234 dark cases** over thirteen sizes; **13 photo-window** face-size/ancestor-clipping checks, plus intermediate-turn captures. These are Chromium projections of source, not WeChat layout, native fonts, IME, GPU/FPS or device acceptance.
- Raw source inventory: approximately **2,092 KB main**, **1,184 KB field**. Raw bytes are not actual native upload size; main-package margin is small and actual DevTools package analysis remains required.
- A read-only public `/readyz` probe reported the vision runtime ready. It does not validate trip/Qwen credentials, latency, backend revision or the authenticated business route.
- The trip backend patch is in the team PR and **requires maintainer deployment**. The private mini-program branch contains the client, not the server. No service deploy, experience upload, real message, AppID/domain/base-library change, paid inference or CloudBase activation occurred.

![Species, advisor and nearby evidence source previews](design/visual-0.4.41/bird-trip.jpg)

![Notes, saved places, settings, account, backup and badge source previews](design/visual-0.4.41/tools.jpg)

![Photo-turn source projections](design/visual-0.4.41/photo-turns.jpg)

## Decisions and next work

Full English tracking remains in [NEXT-STEPS.md](NEXT-STEPS.md), including every original and earlier R item. Next priorities: native acceptance of 0.4.40/0.4.41, hosted parity and authenticated trip diagnosis, original system/recognition acceptance and then versioned Qwen content evaluation. Broader occurrence analysis needs vetted source licenses/provenance, freshness/deduplication, sampling effort/absence and calibration before numerical probabilities. Province search needs real administrative boundaries and bounded queries.

Keep a future **System / Light / Dark** selector in Settings. Audit theme tokens across pages and isolated components before adding a manual override. A future day-bird/night-owl outline logo may indicate the active theme; this pass does not replace the logo or implement a partial theme switch.

`云端私人观察`: open a local observation, enter the publishing flow and choose **只保存为云端私人观察**. It saves the account's observation privately for access under the same account on another device. Public-map posting is a separate choice and review. Journal originals use **本机备份与恢复**.

## Windows update

Keep the writing helper on `127.0.0.1:18200` running. Run in PowerShell; local changes stop the update and are not reset.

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
    if ($LASTEXITCODE -eq 0) { Invoke-CheckedGit switch feat/map-b-round-1 }
    else { Invoke-CheckedGit switch --track -c feat/map-b-round-1 origin/feat/map-b-round-1 }
    Invoke-CheckedGit merge --ff-only origin/feat/map-b-round-1
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & npm.cmd run preflight
    if ($LASTEXITCODE -ne 0) { throw 'Inspect the preflight errors.' }
    & node -p "require('./package.json').version"
}
```

Expected version: **0.4.41**. In WeChat DevTools use full **Compile**, preserving the local AppID, chosen base library, legal domains and user storage. Do not clear drafts/originals. Simulator/phone acceptance remains required, especially caret alignment, tab scroll interruption, native flip clipping, map handoff/clear, watchlist results and range selection. Hosted Qwen requires the separately deployed patch and a deliberately authorized end-to-end check.
