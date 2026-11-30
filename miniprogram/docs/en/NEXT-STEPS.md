# Current: 0.4.41 — species interactions, nearby evidence and focused page repairs

1 December 2026 (Beijing). [English repair review, source screenshots, limits and Windows update commands](REPAIR-0.4.41.md). Runtime: `feat/map-b-round-1`, [private draft PR #5](https://github.com/NoctisBaguette/bird-assistant-miniprogram/pull/5). Team source including the trip backend: [draft PR #39](https://github.com/bird-assistant/bird-assistant/pull/39). Private main remains documentation/evidence only. The user has not yet simulator-tested 0.4.40; their supplied screenshots are not represented as verified failures of that revision.

All prior history, including the original 48 items and every earlier R item, remains below unchanged. This newest status supersedes older descriptions of the same feature.

| ID | State / next action |
| --- | --- |
| R303 | SOURCE-COMPLETE — transparent species facts panel, elastic three-tab underline; identity always eases to the top; places/posts only move a below-midpoint bar up under the header; above-midpoint position remains. Stable mounted hero prevents content-height jumps; finger/new tab/hide cancels scrolling |
| R304 | SOURCE-COMPLETE — species/place-to-map handoff fills the bird search name as well as its filter; X clears both. Existing public scope, sorting, zoom and location precision remain |
| R305 | FIRST STAGE SOURCE-COMPLETE — `找鸟线索` inside the advisor, up to five deduplicated temporary watched birds, no silent sixth-item eviction; existing public species/place API, nearest 50 areas, radius filter, observation dates/counts/distances, per-bird retry and stale-result cancellation. Works without Qwen. No-record does not mean absent; this is recorded evidence, not an encounter probability |
| R306 | SOURCE-COMPLETE / SERVER UPDATE FOR 50 KM — 10/30/50/80 km search ranges; existing dawn plus generated daylight/sunset/night backgrounds chosen by selected departure hour, shared custom header and refined form/overlays. Time bands are decorative, not astronomical sunrise or weather forecasts. An older server rejecting 50 km gets a useful alternative-range message; the evidence explorer can already filter to 50 km |
| R307 | SERVER SOURCE-COMPLETE / HOSTED ACCEPTANCE OPEN — reserve final-answer time in the 48-second Qwen budget; after an optional model lookup times out, finalize once from existing validated evidence instead of repeating the slow tool round; stop late extra evidence calls. Offline timeout/finalization regression passes. Hosted model latency, credentials, proxy and deployed revision still require authenticated diagnosis. Public readiness only proved the vision service ready; no paid inference, credentials change or deployment occurred |
| R308 | SOURCE-COMPLETE — scoped notes pane spacing, full write target, quieter empty/list surfaces; saved-place vertical ellipsis; readable settings rows, account/privacy shortcut grid and account explanation, backup/export/recovery spacing. Private-observation page now explains the actual save flow and the distinction from journal backup |
| R309 | FIRST RENDERED SAMPLE INTEGRATED — generated enamel/embroidered community-contributor badge replaces that badge's old icon; generated day/dusk/night hero art, packaged under the field subpackage. Remaining 12 badge designs and the rank emblem still need individual art direction/rendering; this checkpoint does not claim the whole badge collection is redesigned |
| R310 | DESIGN DECISION / NEXT — keep manual System / Light / Dark selection in Settings. Current automatic system theme remains. Audit token usage and isolated components before implementing a manual override; do not ship a toggle that only changes some surfaces. Future day-bird/night-owl outline logo can indicate theme; no logo replacement or hidden logo gesture yet |
| R311 | SOURCE-COMPLETE — photo and parameter faces keep the supplied dimensions, photo uses aspectFit, rounded clipping belongs to faces rather than the perspective stage; successive flips advance by +180 degrees; scroll gestures do not flip; reduced-motion transition preserved |
| R312 | LOCAL VALIDATION — 704 client tests, typecheck/native WXML/WXSS compilation; 552 backend passes / 53 optional-runtime skips, 87.64% coverage; 234 light + 234 dark source geometry cases over thirteen windows, 13 photo-window geometry checks and intermediate-turn captures. Source projections are not WeChat/device acceptance; native fonts, IME, 3D rendering, package size and phone service flows remain open |
| R313 | P1 / OCCURRENCE EXPLORER — extend the evidence-first view with provenance/freshness/deduplication, vetted association/public sources and licensed bounded web retrieval. Add seasonal/time/weather context only with stated support. Validate effort/negative observations and calibration before any encounter probabilities. Province search requires real administrative boundaries and bounded spatial queries; blank must never mean an unbounded expensive search. Current radius/first-50 limitation remains visible |
| R314 | NEXT EXECUTION ORDER — native acceptance of 0.4.40/0.4.41 and actual upload package → hosted parity including trip patch, replies/group events and Qwen writing → original R298 system/cache/cancellation work and R299 recognition acceptance → R300 bilingual content evaluation. Keep all prior open items; avoid another unrelated visual rewrite |

The existing central Identify control, journal gestures/fog, map result deck, notification semantics, profile ticket and twelve-month background coverage are not redesigned here. No experience upload, server deployment, real message, paid inference or CloudBase activation was performed.

---

# Current: 0.4.40 — targeted restoration, no unrelated redesign

1 December 2026 (Beijing). [English repair review, screenshots, real-controller clips and complete Windows update commands](REPAIR-0.4.40.md). Runtime: `feat/map-b-round-1`, [private draft PR #5](https://github.com/NoctisBaguette/bird-assistant-miniprogram/pull/5). Team: [draft PR #39](https://github.com/bird-assistant/bird-assistant/pull/39). Private main remains documentation/evidence only.

The complete prior history, including all original 48 items and every earlier R item, remains below. The newest status here supersedes older descriptions of the same feature; earlier records are not removed.

| ID | State / next action |
| --- | --- |
| R290 | SOURCE-COMPLETE — restore accepted map photo/information preview and observation rows from the earlier layout; independent centred grab strip; locate crosshair and repeatable row/map ripple; keep date sorting and native zoom |
| R291 | SOURCE-COMPLETE — no fog at rest/arming; shallow progressive fog with a lower blend; packaged brush caption; stronger sharing/deletion perspective; equal cue typography; button-opened sharing shows the deck, completed swipe sharing hides it; keep mounted covers for warm return/resizing |
| R292 | SOURCE-COMPLETE — scoped catalogue search/tabs/family/index spacing; header-aware rail positioning and late-selection guard; shared native placeholder/input metrics across 60 fields; vector share glyph; centred transparent ticket punches |
| R293 | SOURCE-COMPLETE — elastic inbox indicator; discussion Messages entry; My red dot for check-in/messages/replies/requests/invitations, coalesced reads, visible-page refresh, mute/quiet preferences, activity receipts and account guards |
| R294 | SOURCE-COMPLETE — all twelve months select an existing bundled background, with image failure fallback; three existing scenes are reused with honest attribution, not presented as twelve newly sourced photographs |
| R295 | LOCAL VALIDATION — 698 client tests, native template compilation; 338 light + 338 dark source-geometry cases over thirteen windows; 327 normal + 327 small-square compiled-controller frames. Native hardware/IME, real map/auth, package upload size and paid/live service acceptance remain separate |
| R296 | P0 / NATIVE COMPATIBILITY — exact-version full Windows Compile and actual package analysis; reproduce the null render rejection and Tencent authentication/network error; real-phone keyboard/caret, camera/mic, capture/export/share, interrupted/background return and fold/resize. Preserve AppID, base-library selection, domains, drafts and originals |
| R297 | P0 / HOSTED PARITY — maintainer deployment of reply-media/group-event source and account check-in capability; authenticated end-to-end validation afterwards. Confirm hosted Qwen writing readiness separately from localhost helper readiness. No implicit deployment, real message or paid model call |
| R298 | P1 / SYSTEM ENGINEERING — measure cold/warm requests, decode/memory/bridge cost and actual package headroom; bounded caches already exist. Validate low-storage recovery, remote invalidation, account changes, cache/sync ownership, conflict/retry. Complete legacy native/readiness adapters and cross-session cancellation from traces |
| R299 | P1 / RECOGNITION — quick/wait, live sampling and sparse capture buffers already exist. Real-device/model acceptance for photo/audio/video, batch and uncertain-result review, interruption/late callbacks, socket teardown, retries and original/result continuity; avoid another unrequested UI rewrite |
| R300 | P2 / QWEN CONTENT — existing structured contract and natural/no-invention prompts need a versioned bilingual evaluation set: grounding, uncertainty, title/body/caption quality, prompt leakage, mixed speech, image scope, retries and adoption preserving originals. Tune against evidence after hosted readiness |
| R301 | LATER / TICKET — consider tapping the three statistics into their existing local lists, restrained paper motion and reduced-motion behavior; no changed statistics, reward claims or extra interaction is implemented by this checkpoint |
| R302 | LATER / MONTHLY CURATION — consider twelve distinct licensed monthly photographs once package/delivery/cache limits are established; all months are usable with bundled coverage now |

This pass does not change recognition modes, model configuration, publishing policy, hosted services or account identity. No experience upload, server deployment, real messaging, paid inference or CloudBase activation was performed. Native freeze/auth acceptance remains open.

---

# Current: 0.4.39 — interaction, clarity and caching repairs

[English review, screenshots, controller clips and complete Windows / WeChat update steps](REPAIR-0.4.39.md). Runtime remains on `feat/map-b-round-1`; [private draft PR #5](https://github.com/NoctisBaguette/bird-assistant-miniprogram/pull/5) tracks the candidate. Team PR #38 was merged as `ebc7b21e7b4ca18c0d047f5d5efe8c19c11f586d`; this revision is a new review based on that merge. [Team candidate branch](https://github.com/NoctisBaguette/bird-assistant/tree/feat/journal-visual-0.4.27).

The original 48 items and every earlier R item remain below unchanged. Private main contains documentation/evidence; use the runtime branch for WeChat development.

- **R278 — source-complete:** independent drag grips; working close targets and group Members tab; cancel a rendering journal picker without accepting its late result. Shared bookmark switch is green.
- **R279 — source-complete:** direct backing PNG and actual-dimension validation, bounded high-density re-rendering for new journal/post captures, retained old preview during idle refresh. Older post snapshots upgrade only from an unchanged matching original; edited/deleted source journals keep their saved captures.
- **R280 — source-complete:** compact journal tools beside New, green larger sharing caption, lower mist blend, upright cloud artwork, at most six independently animated birds, green-to-white outward glow and the bounded final fog position.
- **R281 — source-complete:** one-row ratio controls and 16 px knobs with proper spacing; remove redundant photo-return control, equal photo/parameter faces, shorter share arrow and a pen-nib compose icon.
- **R282 — client/backend source-complete, hosted deployment pending:** up to three photos in ordinary/nested replies, local draft retention, photo-only replies, idempotent upload retry, server ownership and moderation. Old services retain the draft with an explicit update message.
- **R283 — client/backend source-complete, hosted deployment pending:** compact attachment tray, clickable Members, group avatar selection/crop, owner rename and genuine server-authored avatar/name notices; existing member/history/notification rules remain enforced.
- **R284 — source-complete:** Chinese ticket, matching numerals and transparent notches, compact empty state/footer, 13 distinct badge illustrations, smaller level emblem, sharper/lighter calendar glass and an honest local check-in fallback without cloud-sync or account-XP claims.
- **R285 — source-complete:** identity reads coalesce/invalidate; current Profile/group-avatar display survives refresh; account/version-scoped avatar/cover cache is limited to 32 files / 8 MB, rejects late account writes, tolerates cache-save failure and exposes a clear action that preserves originals.
- **R286 — source-complete; native root cause still open:** own callbacks and returned/async-callback promises in remaining picker/preview paths, upload and live task cleanup; normalize null and release busy states. Stop repeated unsupported simulator-camera remounts and remove the duplicate quick-mode duration label. App-level errors stay visible for diagnosis.
- **R287 — validated locally:** 688 client tests; 4 offline cloud-vault tests and zero audit vulnerabilities; full backend 551 passed / 53 optional skipped / 87.64% coverage; full backend Ruff passed. Source projections cover 13 available-window sizes in light/dark, plus photo-face and final badge follow-ups. Actual Page-controller replay passes 327 normal frames and 327 small-square frames. These are source/Chromium checks, not native device acceptance.
- **R288 — pending maintainer deployment:** deploy the additive `reply_media` / `group_events` schema and new reply-media/group-rename/event behavior from the team candidate. Do not send real messages or trigger deployment implicitly. Hosted check-in capability should use the existing account implementation; local history is not silently imported or rewarded.
- **R289 — pending exact-version native acceptance:** preserve local AppID, configuration and originals; full Compile on Windows and verify on a real phone. Confirm actual capture diagnostic dimensions, close/drag/member controls, post flips, check-in, cache warm return, reply uploads and group notices once the backend is updated. Recheck both reported render-layer errors. No source test proves the native Tencent authentication/network issue or a renderer-wide freeze is resolved.

No experience upload, paid inference, server deployment or CloudBase activation was performed. Current GitHub check results belong to the exact new candidate commit, not to the already merged 0.4.38 PR.

---

# Current: 0.4.38 — journal and map feedback corrections

30 November 2026 (Beijing). [Screenshots, controller clips and complete Windows / WeChat update steps](JOURNAL-MAP-0.4.38.md). Runtime remains on `feat/map-b-round-1`; team review continues in [draft PR #38](https://github.com/bird-assistant/bird-assistant/pull/38). Personal [draft PR #5](https://github.com/NoctisBaguette/bird-assistant-miniprogram/pull/5) mirrors the runtime candidate. Keep the original 48 items and all following revision history below.

- **R268 — done:** Remove foreground/login daily-question claims and modals. Keep the existing quiz as an explicit optional entry inside My → Calendar → Daily check-in; check-in never requires answering.
- **R269 — done:** Quality-versioned persisted cover migration, high-density 1440×1920 PNGs, higher-quality bounded photo derivatives. Keep the previous capture until its replacement saves. Warm swipes/tab returns/folding do not regenerate authored pages. Originals and Undo/Redo remain intact.
- **R270 — done:** Finite three-dot roles: first journal activates the left dot, last activates right, interior activates center. Preserve travelling morphs and accepted E perspective. One/two-item libraries are covered.
- **R271 — done:** Restore opaque sharing fog over resume/search controls, with only an 8px top fade. Bound the whole rotated cover inside the opaque area and hide it at the saturated drag endpoint. Preserve birds/clouds, shrink/rotate motion, no bin during share, hidden background until dismissal and fade-up return.
- **R272 — done:** White direction hints in clear top/bottom lanes; same-size Open/Share/Delete actions and red deletion. Name long-press remains rename.
- **R273 — done:** Bright solid gold saved-place silhouette; nearby bookmarks become top-right cluster badges, leaving counts readable. Grouped bookmarks retain selectable real targets, zoom recalculates proximity, target IDs survive delayed native taps, and visibility/filter preferences remain independent.
- **R274 — done:** Restore the original crosshair in record-row locate actions. Retain centered preview/floating controls and full-year dates.
- **R275 — done:** Own both native callback and returned Promise failure channels, including null, late rejection, abort/deadline and exactly-once recovery. Cover map reads/movement, navigation/scroll/tab switching, image preparation, capture export and persistence. Add bounded private diagnostics by operation stage. Do not suppress global failures or claim the simulator-wide freeze is proven fixed.
- **R276 — done:** Keep positive very-short gallery frames visible rather than subtracting all their height as fixed internal space. Review endpoint/action measurements, source layouts and actual-controller motion with rendered PNG covers.
- **R277 — next, native gate:** Full Compile and actual upload-package analysis in the existing WeChat project; first/last dots, idle sharpening, hold/share/close, bin/cancel, background/foreground and tab retry, gold badge zoom/split/taps, crosshair locate and fold continuity. Retest the reported render-layer null error; operation-level diagnostics are now available under Settings → Copy fault summary. Do not infer server outage from this log.

Validation and limits: 672 client tests, strict types, 34 WXML / 38 WXSS, 15 routes; seven-state journal sweep over 417 available-window profiles; source geometry and motion reports linked in the review. These are not native-device/font/FPS/hardware emulation results. No deployment, experience upload, real model/message operation or CloudBase activation. Existing local AppID and base-library configuration are preserved. The local writing helper at 127.0.0.1:18200 stays running separately.

After native acceptance, continue the existing engineering plan for quick/wait identification sessions, authenticated writing/speech/sync and explicit CloudBase fallback decisions. Keep plan notes in English here and team handoff in Chinese.

---

# Current: 0.4.37 — persistent journal covers, gold map layers and native alignment

30 November 2026 (Beijing). [Screenshots, three controller clips, validation and the full Windows/WeChat DevTools update block](JOURNAL-MAP-0.4.37.md). Continue the existing personal `feat/map-b-round-1` and [personal draft PR #5](https://github.com/NoctisBaguette/bird-assistant-miniprogram/pull/5). The previous team PR #36 is now merged. This candidate includes current team main `6afb674abc2c6b15673cc2ae9dbf55d5e566797d`, including merged quiz/profile work, compressed assets and backend changes; the new review is [team draft PR #38](https://github.com/bird-assistant/bird-assistant/pull/38). Private main stays docs/evidence only. Package/startup **0.4.37**.

| ID | Current state / next action |
| --- | --- |
| R259 | DONE — warm carousel swipes use saved PNG covers only; unchanged saves preserve capture paths; actual content edits invalidate only their own capture; new/missing captures bake sequentially in idle time at bounded high resolution |
| R260 | DONE — muted forest spotlight; transparent outward double pulse; no gesture/flight/return shadow block; upper/lower fog fades and stronger sharing message; accepted perspective and measured share/bin behavior retained |
| R261 | DONE — exactly three visible dots at rest, with continuous position/size/color entry and exit; ratio/date above a separate title; hold title to rename; 打开 / 分享 / 删除 |
| R262 | DONE — persistent bookmark-layer switch in the existing map visibility sheet; gold saved pins; own observations/bookmarks choice; full years on separate readable preview/record lines |
| R263 | DONE — local button/image/default-outline resets in isolated components; explicit map/locate/tab centers; class-only WXSS gate covers every custom component, including the reported guide/palette warnings |
| R264 | DONE — optional native scroll callbacks/promises observed throughout the scroll entry points; overlapping map events share one bounded native viewport read while network sequence guards remain; image-derivative preparation has deadlines |
| R265 | DONE — narrow personal-avatar crop preserves its normalized crop/export across folding; short choice headers compact while the body remains internally scrollable |
| R266 | VERIFIED — 656 client tests; 34 WXML /38 WXSS compile;15 routes;5,416 light alignment cases,2,041 night fixed-header cases,3,681 icon/stack centers,1,264 action groups,327 real compiled-controller replay frames. Source projections are not native performance or phone acceptance |
| R267 | NEXT — full DevTools Compile and actual package analysis, warm-cache/tab-return/hold/share/bin/map-layer/date/centering checks on the phone, then keyboard/microphone/crop and fold continuity; compare a non-canary library if the whole simulator still freezes; continue capture-session ownership/cancellation and authenticated synchronization/service acceptance afterwards |

The supplied log establishes an authentication network failure, unsupported component selectors and a null promise rejection. It does not establish a server outage or a single cause of the whole-app freeze. The local canary setting is preserved. No real model, message, share, server deployment, CloudBase activation or experience upload was performed. The published team head `bff65939beef52103bb889dc85c2abe88fc6afd3` passes native-client CI `verify`; backend source did not change this round and its workflow was not triggered. [Published-commit evidence](design/visual-0.4.37/published-checks.json).

The PowerShell update block remains in the review document and the handoff; keep the local writing helper at `127.0.0.1:18200` in its own terminal. Existing captures and protected journals do not require a cache clear for this update.

## Historical checkpoints (preserved verbatim)

# Current: 0.4.36 — uniform carousel, idle previews and fixed controls

30 November2026 (Beijing). [Actual implementation, screenshots, motion and full Windows/DevTools update block](JOURNAL-CAROUSEL-0.4.36.md). Continue personal `feat/map-b-round-1` and [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36); team main and PR #35 remain unchanged. Package/startup0.4.36.

| ID | Current state / next action |
| --- | --- |
| R251 | Uniform3:4 carousel frame/pitch/perspective; disposable reflowed cover copies preserve the authored page/editor/share/export ratio |
| R252 | Loading cover remains until matching bitmap load; row failures do not stall idle neighbors; late old-path callbacks ignored; only three mounted cards |
| R253 | Decode readiness resets on remount and return from another view; cancelled operations resume idle work; pending layouts avoid original-photo decoding |
| R254 | Atomic carousel settlement and stale measurement guards; inner shade retains E perspective without a transform-host filter |
| R255 | Stronger upward shrink and a measured hard stop with the full rotated cover inside fog; hold, clouds/birds, hidden background, return and bin landing retained |
| R256 | Journal controls use a non-scrolling view; source inventory and light/dark fixed-control budgets reviewed across current route fixtures |
| R257 | 639 client tests, all templates,3336 carousel source cases,1947 header cases per theme and327 replay frames pass; native decoding/FPS/phone acceptance remain separate |
| R258 | Review this focused regression in DevTools/phone, then continue native/hosted acceptance and unified capture/sync engineering;90% remains an estimate, not a cap |

The current update commands stay here and in each final handoff. Keep the localhost writing helper running; no AppID replacement or storage clear is required.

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
    & npm.cmd run preflight
    if ($LASTEXITCODE -ne 0) { throw 'Inspect the preflight source/configuration errors.' }
    & node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0) { throw 'Version check stopped.' }
}
```

Expected **0.4.36 / 639 tests / 33 WXML / 37 WXSS**. Fully Compile the same project and check the actual native package before experience upload. No deployment, merge, real share/message/model request or experience upload was performed. Earlier source/service evidence, the original48 backlog IDs and all R checkpoints remain below unchanged.

---

# Current: 0.4.35 — DevTools update and integration follow-through

30 November 2026 (Beijing). **Approximately 90% is an estimate, not a stopping point.** Continue useful visual/compatibility improvements while completing native and hosted-service acceptance, then the capture-session and synchronization work. Runtime remains0.4.35 because this follow-up changes release tooling rather than app appearance.

[Current Windows/DevTools handoff](DEVTOOLS-UPDATE-0.4.35.md) · [Visual review](VISUAL-0.4.35.md) · [Team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). The team candidate is pushed but **not merged into team main**. Personal runtime stays on `feat/map-b-round-1`; personal main is English plans/evidence only.

The complete current update command stays here and in each handoff; older command blocks below are history. Keep the writing helper running. This block preserves private settings/data and stops for local changes or a non-fast-forward branch.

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
    & npm.cmd run preflight
    if ($LASTEXITCODE -ne 0) { throw 'Inspect the preflight source/configuration errors.' }
    & node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0) { throw 'Version check stopped.' }
}
```

Expected: **0.4.35 / 627 client tests / 33 WXML / 37 WXSS**. Fully Compile the existing DevTools project, check the actual native package size and run the targeted phone smoke before uploading an experience version. No upload is automated. Optional read-only service check: `npm.cmd run preflight -- --remote` (exit2 currently reports the known public capability gap; it is intentionally separate from the local update).

| ID | Current state / next work |
| --- | --- |
| R245 | Current full PowerShell/DevTools block restored to the top of the English plan and dedicated bilingual handoff; retain in future final responses |
| R246 | Read-only release preflight checks source/startup/lock agreement, selected local configuration and raw package inventory without rewriting or printing private identity |
| R247 | Optional three-GET public capability comparison distinguishes ready vision, older community contract, missing writing route, authentication and network uncertainty; 10 regression tests added |
| R248 | 627 client tests and all templates pass; native source unchanged, so existing visual/layout evidence remains baseline; DevTools upload size and phone acceptance stay pending |
| R249 | Team candidate is shared through draft PR36, not team main; current published service must be checked against that source, including check-in, group previews/avatars and writing/ASR |
| R250 | Proceed through native/hosted acceptance and fixes, then capture-session identity/cancellation, scheduling/evidence alignment and scoped sync; keep visual polish open rather than freezing at90% |

At10:58 Beijing, public GETs returned vision200/ready, community200 with an older capability set missing `dailyCheckIn`, `groupMessagePreview`, `groupAvatars`, and journal capabilities404. This is endpoint/revision evidence, not a whole-server outage or a rejected Qwen credential. No provider request, real message, deployment, merge, CloudBase activation or experience upload was made. The preflight records raw main2,252,869 and field568,281 bytes; **these are not final WeChat package sizes**.

All earlier backlog IDs and R checkpoints remain below unchanged.

---

# Current: 0.4.35 — final conversation pass, dictation and night colours

30 November2026 (Beijing). Continue personal `feat/map-b-round-1` and [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). Package/startup0.4.35. Personal main remains documentation/evidence only; team main and unmerged PR #35 are preserved.

[Actual screens and motion](VISUAL-0.4.35.md) · [Experience and integration checkpoint](RELEASE-CHECKPOINT-0.4.35.md).

| ID | Status / follow-up |
| --- | --- |
| R234 | Direct incoming/outgoing bubbles with tails/avatars; five-minute/day time separators replace per-message footers; copy/report stays on long press |
| R235 | Last-message spacer included in the bottom anchor; growing input follows only an already-followed bottom and preserves older-history reading |
| R236 | Chat microphone uses full-window hold overlay: central release inserts, left cancels, right transcribes then sends only the unchanged owned draft; supersedes the old separate Insert panel |
| R237 | Recorder ownership, cancellation/hide/stale guards, draft/attachment/length protection and draft-only failure retry tested; actual hosted ASR/native timing remain |
| R238 | Group square crop shows the darkened surrounding image; pinch, pan, rotation and unnumbered slider retain the existing explicit export contract |
| R239 | Compact Settings/Members/Invite sheet sections, content-fitting62%/short80% budgets, contained scroll and wide placement implemented |
| R240 | Calendar/check-in use restrained glass with readable opacity fallback; saved audio detail and utility presentation polished |
| R241 | System-following native/theme-variable dark mode added; original media/papers/camera colours retained; native theme/blur/map checks remain |
| R242 | Stable-ID message arrivals, elastic selection settle, breathing recording and sheet/crop entry motion added; reduced motion disables them |
| R243 | Source/compiler/gesture/window evidence recorded separately from real-device acceptance; accepted journal controllers and light layout rules retained |
| R244 | Next: accept this final visual round, package/test the experience candidate against the matching running backend, then implement full quick/wait capture and planned synchronization |

Visual coverage remains5/5 main tabs and14/14 route shells. Retain approximately90% as a visual estimate pending real phone feedback. Server messaging remains authoritative; CloudBase place backup is not activated and the old gateway is only a proxy. A working vision/community host can coexist with unavailable public writing routes; use the dated endpoint evidence and verify the active revision/proxy rather than describing the whole server as down.

**617 client tests**, WCC33/WCSC37, **28,356 source layout cases across417 windows**, **3,336 affected inbox rechecks**, **272 extra inset/keyboard-sized cases per theme**, **748 final-board cases per theme** and **456 additional main-page theme/media checks** pass. These are repeated source cases, not tested-phone counts.

The previous121 focused backend tests remain baseline evidence; this round does not change backend code. Final-head CI is read separately. All48 original backlog IDs and earlier R checkpoints remain below. No merge, deployment, CloudBase activation, provider call, real message or experience upload was performed.

---

# Current: 0.4.34 — whole rows, group photos and a photographic calendar

30 November 2026 (Beijing). Runtime review remains on personal `feat/map-b-round-1` and [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). Package/startup version is **0.4.34**. Personal main remains documentation/evidence only; team main baseline `4be4db2` and the unmerged profile prototype are preserved.

[Actual boards and API contracts](VISUAL-0.4.34.md) · [Progress and the next experience checkpoint](RELEASE-CHECKPOINT-0.4.34.md).

The group section now displays complete rows at rest: four on taller ordinary phones, three at intermediate heights, two on smaller ordinary phones, and as many complete rows as fit in a short cover section. Independent GC/DM scroll state, collapse and proportional wide layouts remain. Names and one-line previews use consistent weight, red counters carry unread emphasis, and white edge gradients preserve the dividers without intercepting taps.

The composer begins with one text line, grows to five and scrolls internally past that limit; short windows use tighter bounds. Mic, attachment and paper-plane Send occupy a reserved lower strip inside the frame. Speech review still requires explicit insertion and separate Send. Friend rows expose the existing account-owned local remark, preserving public names and drafts.

Group owners can select and square-crop a photo with zoom, pan, rotation, reset and a 512px export. Only explicit confirmation uploads/updates it. The real team-backend route checks owner/media ownership, square dimensions and expected current version; member/invitee photo access does not grant message history. Private previews are authenticated, visibility-scoped and released when hidden. The new avatar table is additive. **Matching backend rollout and native crop/photo acceptance remain open.**

The calendar now has a credited November photograph and stronger date contrast. Observation and check-in rules and count-only sharing remain. Other monthly photos still need curation. The final plain map-picker route now uses the shared header, full measured map, compact selection actions, retained zoom and stale-GPS guards, preserving its event contract.

Progress: **5/5 main tabs and 14/14 route shells** have the current treatment; overall visual polish is **about 90% (estimate)**. This is not a percentage of all product engineering. Source checks and CI are separate from the pending DevTools package, phone smoke and matching hosted API gates. This is a suitable point for the next experience-test candidate before adding broad new visual scope.

| ID | Status / follow-up |
| --- | --- |
| R224 | Whole GC row sizing after measured headers/insets, two/three/four ordinary-phone rows and short-window complete rows implemented |
| R225 | Uniform conversation weights, red unread emphasis, non-intercepting list fades and preserved collapse/scroll positions implemented |
| R226 | One-to-five-line native composer with internal overflow and reserved mic/attachment/Send strip implemented; native keyboard/IME acceptance remains |
| R227 | Direct friend-remark entry reuses account-owned local preferences and preserves public names/drafts; no cross-device-sync claim |
| R228 | Group-owner square crop, zoom/pan/rotation/reset, adaptive preview, explicit 512px export and stale-lifecycle guards implemented |
| R229 | Authenticated group-avatar backend, owner/media checks, version conflict/idempotency, invite/member visibility and disband/leave rules implemented; deployment remains |
| R230 | Credited November 2018 photograph, recognizable landscape header and stronger calendar contrast implemented; other months remain curated separately |
| R231 | Last plain location-picker route aligned; full measured map, scale/event contract and late-GPS cancellation preserved |
| R232 | Client/backend/compiler/window checks recorded; an old date-sensitive prefetch test now fixes its mid-month case while retaining boundary tests |
| R233 | Visual coverage/progress and six experience-readiness gates documented; next priority is native/service acceptance before further expansion |

The accepted E journal geometry, transparent rounded cover and hold/share/bin controller remain unchanged. All 48 original backlog IDs and every previous R checkpoint remain below. Full [quick/wait session engineering](CAPTURE-SESSION-PLAN-0.4.32.md), native font/Canvas/export, coordinated prototype PR #35 UID/moderation/experience contracts and hosted-service acceptance remain open. Awards and questionnaires remain undecided.

**609 client tests**, WCC32/WCSC36 and **121 focused backend tests** pass. The source sweep covers **26,688 cases across 417 windows**, followed by 5,838 chat, 417 wide-collapse, 56 extra stress and 704 final-board checks, all passing. No merge, running-service/database change, actual message, live model call or experience upload was performed. The Windows helper and server credentials are untouched. Final checks and file hashes are in [validation](design/visual-0.4.34/validation.json); exact final-head CI is read separately.

---

# Current: 0.4.33 — compact conversations, speech and daily activity

30 November 2026 (Beijing). Continue personal `feat/map-b-round-1` and [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). Package/startup version is **0.4.33**. Personal main receives English documentation/evidence only. Team main baseline `4be4db2` and unmerged prototype PR #35 are preserved.

[Actual conversation/profile boards, backend contracts, compatibility and Windows update](VISUAL-0.4.33.md). The generated messaging reference was selected for compact avatar/name/single-line previews, top-right times, red unread counters and stronger incoming/outgoing chat contrast. Requests and group invitations have separate spaced action rows; the group-creation form opens on demand. Friends/non-friends are filters over real relationship data, with existing permission rules retained.

Groups precede DMs with independent native scroll owners and preserved positions. Narrow short windows switch between sections. **760–999px wide with at least 380px content height uses half list/half thread**; windows at least 1000px wide use one third/two thirds. The standalone inbox also gives groups the first pane. These are available-window policies, not guessed physical hinges. Resize keeps draft text, filters and scroll state.

Private, non-friend and group threads now have explicit Qwen voice-to-text: local hold recording, explicit Transcribe, editable review, explicit Insert, then separate Send. Stale/hidden/account-switched responses cannot append; an oversized transcript stays available. The real team-backend route validates/authenticates/bounds audio, has separate speech quotas/concurrency/timeouts and stores no audio/transcript in its database. **A later backend update and real model-entitlement/native-microphone check are required for phone use.** No live model call or service change was made.

Observation calendar streaks use valid real dated local photo/audio/video records. Daily check-in is a separate explicit account-owned server-Beijing-day action, once per day. Both have count-only sharing with a static image. No prizes, quiz points, experience migration or invented observations are introduced. Settings use grouped rows and retain protected cache clearing; saved places are compact. Audio observation detail has local playback.

| ID | Status / follow-up |
| --- | --- |
| R212 | Stronger messaging reference selected; compact row anatomy, real times/previews, red unread counts and dark outgoing bubbles implemented |
| R213 | GC-first independent group/DM scroll owners, short-window selector and preserved filter/scroll state implemented |
| R214 | Dual-sized chat corrected to half/half; wider chat uses one-third/two-thirds; same measured policy for the standalone inbox |
| R215 | Current friends/non-friends filtering and clearer request/invitation rows implemented without changing message permissions |
| R216 | Private/group speech preview, explicit insert/send separation and recorder/job/session ownership implemented |
| R217 | Real bounded Qwen ASR backend and separate quota implemented; hosted deployment, entitlement and one explicitly authorized native-call acceptance remain open |
| R218 | Real dated observation calendar/streaks include audio/video; duplicate days/sample/unknown/future exclusions and local audio detail implemented |
| R219 | Account-owned daily check-in backend/UI and count-only sharing implemented; no awards or quiz/experience migration; real server rollout remains open |
| R220 | Compact grouped settings, microphone/configuration checks and saved-place rows implemented; original-file/cache protection retained |
| R221 | Backend group previews use actual last visible messages, join time and block scope; real sender/relationship/card provenance added to private inbox |
| R222 | Source/window, compiler, client/backend and final-head CI evidence recorded separately; real keyboard, microphone, long-thread and fold acceptance remains open |
| R223 | Next: review this checkpoint's actual boards/native behavior, then continue outstanding full quick/wait engineering, font/Canvas/export and coordinated prototype integration |

The accepted E journal geometry, transparent rounded cover and hold/share/bin controller are unchanged. All 48 original backlog IDs and every earlier R-series checkpoint remain below. [Capture-session plan](CAPTURE-SESSION-PLAN-0.4.32.md) still scopes the full quick/wait system; it is not finished by this visual pass. The existing Windows `127.0.0.1:18200` helper/key is untouched. Configuration is not proof of successful generation or transcription.

**600 client tests**, WCC30/WCSC34 and **120 focused backend tests** pass. The source sweep covered **39,198 cases** across 417 available windows, with one corrected error-banner issue followed by 417 affected rechecks and 616 final-board checks, all passing. Validation details and runtime file hashes are in [0.4.33 validation](design/visual-0.4.33/validation.json); final-head hosted CI is read separately. This checkpoint keeps both existing PRs as drafts. No merge, deployment, experience upload, actual message or model call is included.

---

# Current: 0.4.32 — profile, messages and reply tools

30 November 2026 (Beijing). Continue personal `feat/map-b-round-1` and [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). Package/startup version is **0.4.32**. Personal main receives documentation/evidence only. Team main baseline `4be4db2` is preserved.

[Actual boards, feature contracts, compatibility and Windows update](VISUAL-0.4.32.md). The accepted E carousel geometry and hold/share/bin controller remain unchanged. Composer full images stay square with transparent surrounds; small thumbnails are rounded. Media order controls now retain IDs, metadata, draft order and native swipe preview order. Save/Publish sizing stays as accepted.

The B-inspired personal page, profile studio, account forms/privacy, inbox/friends/groups, private/group threads, forwarding and settings are reworked. Wide windows give identity/index and content separate scroll owners; short windows use a compact column. Switching conversations saves the current account-owned draft, restores the target draft, and refuses storage failures or unsent card attachments. Resizing preserves current text/selection. Notes, backup and cloud-copy pages share header/spacing/card treatment. External community and existing growth views are polished; glossary treatment is retained and reviewed.

Replies use a white notched conversation outline and branch rail. Real backend likes and author pinning are implemented and tested; **phone controls require a later backend update**, gated by advertised detail capabilities. One approved pin per publication; author-only permissions and explicit PUT/DELETE semantics; old unpin requests cannot erase a newer pin. No service or database was deployed. Photo/audio review displays both files while retaining separate candidates, confirmation, notes and metadata.

Validation: **593 client tests**, WCC30/WCSC34, **63 focused backend tests**, targeted Ruff checks. **32,943 source cases** across 417 available windows, followed by 4,170 affected rechecks and 869 final-board cases. These are source checks and repeated profiles, not native device certification. Final-head hosted CI is read separately.

| ID | Status / follow-up |
| --- | --- |
| R199 | Rounded small composer previews; square full images; stable-ID reorder and synchronized native preview/metadata implemented |
| R200 | White conversation outline/notch, branch rail and existing real reply graph/collapse/expansion retained |
| R201 | Reply like/unlike and publication-author pin/unpin implemented in team backend/client; gated until later backend deployment |
| R202 | B-inspired personal cover, actual counts, quick actions, albums/calendar and grouped tool rows implemented |
| R203 | Login, registration, community profile editing/privacy and local avatar crop visually aligned; existing account contracts preserved |
| R204 | Homepage studio uses independent preview/control panes with reachable footer; current editing and visitor-preview paths retained |
| R205 | Inbox/activity, friends/requests, groups/invitations, forwarding and settings reworked |
| R206 | Wide private/group master/detail, account-owned drafts, storage-failure refusal, stale-request guards and message scroll ownership implemented |
| R207 | Simultaneous photo/audio review and independent result summaries implemented; no unsupported sound-to-visible-bird attribution |
| R208 | External gallery/timeline and existing badges polished; glossary reviewed; notes/file backup/private cloud copy aligned |
| R209 | 593 client + 63 focused backend checks; 32,943 source cases and scoped final rechecks; native keyboard, long-thread and fold acceptance remains |
| R210 | Quick/wait session/capture ownership, shutter priority, bounded scheduling, geometry and evidence-timing proposal recorded; full system engineering remains open |
| R211 | Team PR #35 remains unmerged; seven-digit UID, profile/avatar moderation, experience levels and quiz need coordinated contracts/migration after integration |

Next checkpoint: review the actual profile/account/messages/utility boards and native keyboard, long-thread scroll, safe-area/short/fold layouts, real card sharing and account changes. Deploying reply APIs, merging either PR, sending messages and uploading an experience build remain separate later actions. Preserve accepted journal behavior while completing native font measurement/Canvas/export and post-opening motion work. The configured Windows Qwen helper/key is untouched; hosted route readiness and successful phone generation still need a separate check.

[Capture-session plan](CAPTURE-SESSION-PLAN-0.4.32.md) makes the next engineering steps concrete. Current sparse buffering and candidate analysis do not establish original-quality precapture, whole-system accuracy, timing attribution, thermal or battery performance. No live model calls or deployment were made.

---

# Current: 0.4.31 — rounded cover transparency and media-review checkpoint

30 November 2026 (Beijing). Runtime stays on personal `feat/map-b-round-1` and the existing [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). Package/startup version is **0.4.31**. Personal main receives documentation/evidence only. Team main baseline `4be4db2` is preserved.

[Current boards, clips, page inventory and Windows update](VISUAL-0.4.31.md).

The neighboring-card perspective is accepted and unchanged. The cover bug was a higher-priority 2px outer radius over 12px content; a matching flat clipping layer now keeps composition and cached bitmap corners transparent. Diagnostic dark-background pixel checks cover both paths. Short cover windows place Open/Share/More vertically on the right and center the gallery in the remaining left area.

The full HSV/HEX/RGB palette supports photo borders and individual text/tape colors. Apply is one undoable change, cancel is nondestructive and stale targets are rejected. Picker drafts survive resize/keyboard-driven window changes; touch bounds are refreshed and leaving the page cancels uncommitted choices. Contrasting marching dashes sit outside the actual photo border and pause during adjustment/reduced motion. Existing photo appearance, metadata, text fonts, original media and histories remain.

Composer media stays square-cornered, published media rounded. Shared header metrics now cover publication/detail/guide/comparison. Share and Forward have one row with icons and gaps. Reply groups use a labeled gray rail with the existing real parent graph, three-level collapsed preview, bounded indentation, expansion, pending replies, account drafts and backend capability gate.

Identification import, photo/audio/video review, batch progress, candidates, unknown, notes/context, saved receipts and errors are reworked. Wide review uses half/half or two-thirds media/one-third tools, while short windows use one vertical flow. Results collapse import controls so candidates appear sooner. Audio has real local pause/resume/seek/time events and ownership guards, without a fabricated waveform. Candidate comparison retains its choice event and uses target/reference panes on wide windows.

Validation: **587 client tests**, WCC30/WCSC34, **29,607** source cases across 417 available-window profiles (14,595 journal + 15,012 forum/capture/review), plus a 1,251-case recheck of the three isolated-crop projection states. Phone and short-cover controller replays check 654 frames. Counts establish source checks, not the user's visual acceptance or native device certification. Read final-head hosted CI separately.

| ID | Status / follow-up |
| --- | --- |
| R187 | Cover host and content use 12px flat clipping; composition and opaque bitmap pass dark-corner pixel probes; accepted E geometry unchanged |
| R188 | Short-cover gallery uses a right action rail; paper centers in its remaining left lane; rail reachability and gesture hiding checked |
| R189 | Full HSV/HEX/RGB/grayscale palette, one-commit Apply, cancel/stale-target guards and resize-preserved drafts implemented |
| R190 | Dark/light green frames receive contrasting dashed selection, clockwise motion, drag/adjust pause and reduced-motion support |
| R191 | Composer images/tiles remain square; feed and public detail retain rounded media and transparent fronts |
| R192 | Publication/detail/guide/comparison share measured header chrome; Share and Forward use one icon row with explicit gaps |
| R193 | Reply group heading/count, gray branch rail and parent label added; real branches, collapse, drafts and feature gates retained |
| R194 | Identification import/review/photo/audio/video/batch/candidate/unknown/notes/saved/error views reworked; result controls collapse explicitly |
| R195 | Real local audio pause/resume/seek/progress and stale-owner cleanup implemented; native decoding/playback acceptance remains |
| R196 | Half/half and two-thirds media layouts plus target/reference comparison panes implemented; short windows return to vertical flow |
| R197 | 587 client tests, 29,607 source cases, 1,251 affected crop rechecks and 654 controller frames; final-head CI and native checks distinct |
| R198 | Next checkpoint: device visual/keyboard/gesture/media/Canvas review, then profile/social/GC; full quick/wait system engineering, font integration, post-opening and hosted writing remain open |

Next: assess the actual boards and phone/short-cover clips, then accept native keyboard/HEX entry, folding, media playback, share dismissal, bin cancellation and Canvas appearance with real files. Review the [page inventory](VISUAL-0.4.31.md#page-inventory-and-the-next-checkpoint) before starting profile, private/group messages and personal tools. The [recognition engineering baseline](RECOGNITION-MODES-0.4.29.md) remains current: bounded sparse replay exists, but a full session authority, prioritized/backpressured recognition, evidence timing, quality/latency/heat/battery work is not complete. Do not represent a visual pass as completion of those modes.

The configured Windows Qwen helper and key remain. A capability response does not prove successful generation; phone traffic still depends on its business gateway and hosted writing routes. No credential, deployment or model-call change is made here. Preserve the previous key and diagnose the route/runtime separately when resuming AI work.

---

## Earlier planning and delivery history

# Current: 0.4.30 — E carousel and restored journal gestures

30 November 2026 (Beijing). Runtime review remains on personal `feat/map-b-round-1` and the existing [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). Package/startup version is **0.4.30**. Personal main receives documentation/evidence only. Team main baseline `4be4db2` and teammate work remain; profile adaptation still coordinates with PR #35.

[Current comparison, real-controller clips and Windows update](VISUAL-0.4.30.md).

The user rejected the 0.4.29 joined-prism interpretation and hand-authored share/bin clips. The old driver incorrectly exposed the bin while sharing and is retired; the old review page now explicitly marks its evidence as superseded. The focused E crop is authoritative for this carousel correction. Current geometry uses a dominant cover, narrow neighbor strips, a 5%-of-cover inner gap and 90% near-edge height. It preserves actual journal ratios and only three mounted preview nodes.

The new motion replay executes production touch handlers/timers. Hold1s arms the outward glow; upward share has its hint below paper, clouds/fog/birds and no bin. Downward delete has its hint above paper and closed bin, then a measured lower-edge arrival, red/open lid and release into the mouth. All neighboring journals and normal captions stay hidden during an operation; sharing keeps the focused paper hidden until dismissal, then the deck fades/glides up. The original native confirmation, documents, originals and histories remain.

Photo editing now includes border width/color, shadows and integer corners 0–5 shared by editor, thumbnail and export. File metadata can be read locally, supplemented manually, selected and inserted into editable text. Per-box fonts remain. Inspector reads do not dirty the journal or invalidate export; insertion cannot silently overlap another photo/text or clip. Journal-only file date/Artist/GPS extraction is explicit, bounded and separate from shared camera metadata. Missing values stay unknown.

Composer media backplates are transparent, new post uses a pencil, publication controls retain explicit gaps, and related controls share the same corner family. Reply-to-reply presentation follows real branches, collapses deeper than three visible levels and expands without losing parent targets; indentation remains bounded. The field-guide index receives the same quieter grouping/control treatment.

Validation: **579 client tests**, WCC29/WCSC33, **23,769** source cases across 417 available-window profiles (13,344 journal + 10,425 forum/capture), all passing. Affected-case rechecks pass for 1,507 short-window journal states and 417 publication windows. Three controller replays check 327 frames for visibility/hint constraints. Source projections, simulated wx adapters and native acceptance remain distinct; test counts do not establish the user's visual acceptance.

| ID | State / next action |
| --- | --- |
| R175 | E crop comparison implemented: dominant front, narrow side strips, 5% gap and 90% near edge; native visual approval remains |
| R176 | Share/delete now reviewed through production touch handlers/timers; retired the inaccurate 0.4.29 driver |
| R177 | Operation hints separated; bin only on downward movement; neighbors/caption and shared focused paper remain hidden until return |
| R178 | Per-photo borders/colors/shadows and integer corners 0–5 implemented with preview/thumbnail/Canvas parity and undo |
| R179 | Bounded local metadata supports camera details plus journal-only date/Artist/GPS; missing values and unsupported formats remain usable |
| R180 | Selected metadata enters editable text; existing fonts remain, overlap/overflow is rejected atomically; inspector reads preserve export identity |
| R181 | Composer/shared photo front use transparent media stages; pencil new-post entry, draft tray and reaction behavior retained |
| R182 | Publication search/location/settings spacing fixed; isolated photo-editor projection corrected and all 417 publication windows rechecked |
| R183 | Real reply branches, three visible levels, explicit deeper expansion, bounded indentation, pending/drafts/feature gates preserved |
| R184 | Related corner/control family and field-guide index polished; remaining forum content/interaction feedback still welcome |
| R185 | 579 tests + 23,769 source cases and affected-case rechecks pass; final-head hosted CI must be read separately |
| R186 | Native touch/share/bin/keyboard/fold/Canvas acceptance next; custom fonts, native post-opening, recognition engineering and hosted writing remain separate open work |

Next: review the E comparison and controller clips first in the existing checkout. Accept native hold/swipe/cancel/share/return and bin entry on phone, then test resized/partially folded windows and keyboard/Canvas output. Evaluate photo appearance and metadata insertion with real files, including missing EXIF/HEIC and long labels. Continue forum subpage refinement from actual feedback. The earlier real-font study is still a direction awaiting native font-aware loading/measurement/export, and the post-opening study still awaits supported native route/container integration. Quick/wait remains a bounded sparse-frame prototype, with full recognition/session/backpressure/quality/latency/heat/battery engineering open.

The existing Windows Qwen helper and key remain in place. This pass makes no model call or routing/deployment change. The hosted writing route and native generation checks remain open; its operator must update the hosted business gateway if the missing route persists. Do not ask for the key again or represent a configured capability response as successful generation.

---

## Earlier planning and delivery history

# Current: 0.4.29 — connected paper faces, restored camera and forum refinement

30 November 2026 (Beijing). Runtime review continues on personal `feat/map-b-round-1`; the team submission remains [draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36), on the historically named fork branch `feat/journal-visual-0.4.27`. Package/startup version is **0.4.29**. Personal main is documentation/evidence only. Team main baseline `4be4db2` and teammate work remain; profile adaptation still coordinates with prototype PR #35.

[Implemented boards, motion studies and checked Windows update](VISUAL-0.4.29.md) · [Quick/wait source baseline and remaining engineering](RECOGNITION-MODES-0.4.29.md).

The journal faces now share an octagonal-prism pivot, with full-height inner seams and receding outer edges. The current paper and two neighbors remain the mounted deck. One-second arming, outward glow, cloud/bird sharing, hidden focused paper until dismissal, and upward fade return are preserved/refined. Resize while sharing keeps the paper hidden and can refit the gallery. Deletion now follows both axes to the measured bin mouth; measurement waits for the armed view to render, then reaching the mouth turns the bin red and opens the lid. Confirmation, files, document IDs and history remain.

The editor keeps its accepted layout and gains an elastic underline. Forum tabs use an elastic white pill; drafts use a tray icon/count/label; like/bookmark icons have short feedback while server-confirmed state and request locks remain. Composition is media-first with an uncropped bounded preview, compact attachments and accessible Next; detail/replies, publication settings, polls and draft shelf are included in the review. Identification restores compact top modes and translucent independent controls over the full narrow viewfinder; wide panes and post-layout measurement remain, and very short windows share one row for collapsed handles.

The post-opening study compares card reveal, lift and fade using actual source styling. Card reveal is the selected direction and fade the fallback, but the native route is unchanged. The font study uses four actual pinned upstream files and original OFL licenses: Ma Shan Zheng for short headings, WenKai for notes, Noto Serif CJK SC for the quieter/fallback role, and optional Cormorant Garamond for English. WenKai/Noto cover the test corpus; brush missing glyphs are recorded. Custom WeChat loading, font-aware measurement and thumbnail/export parity remain to implement/accept; the new fonts are not silently claimed embedded.

Checks: **571 client tests**, WCC29/WCSC33, and **21,267** source projection cases across 417 available-window profiles (12,510 journal + 8,757 forum/capture), zero failures. The audits now reject visible unresolved expressions and visible focused paper behind sharing. Three standalone opening modes pass open/back checks. Native camera/keyboard/gestures/fonts/fold/resource acceptance and final-head hosted CI remain distinct.

Quick/wait is still system engineering work. The current bounded sparse-frame prototype is not high-frame-rate pre-capture or synchronized continuous audio/vision. Next: explicit session/timestamp/geometry authority, original-vs-analysis separation, backpressure and cancellation, then native accuracy/latency/memory/heat/battery experiments. No new recognition performance claims are made from the visual pass.

The previous phone writing gateway issue remains separate. Keep the existing Windows helper and its key; its configured response is not provider-generation proof. The last hosted route evidence is still the 00:25 Beijing snapshot on 30 November. This pass changes no provider routing or deployment. Native local text/photo generation and the operator's hosted gateway update remain open.

| ID | State / next action |
| --- | --- |
| R163 | Shared octagonal-prism faces and continuous inner seams implemented; native swipe/entry continuity still needs review |
| R164 | Share hides the focused journal until dismissal, including resize; cloud flock varies per arming and return fades upward |
| R165 | Two-axis bin-mouth landing measured after render; red/lid readiness follows arrival, original confirmation/storage behavior retained |
| R166 | Elastic journal underline and forum white pill, reduced-motion support and cleaned transient state across page hiding |
| R167 | Draft tray/count/label and short like/bookmark motion implemented; request locks and confirmed state preserved |
| R168 | Media-first composer, at most three large previews, compact attachment shelf, persistent Next and preserved drafts/metadata |
| R169 | Detail/replies and publication tiles restyled; poll/draft/lower controls captured; native child ordering remains |
| R170 | Translucent camera restored, compact top modes, independent handles, tiny-window row and useful wide panes; native acceptance remains |
| R171 | Real-font board, pinned files/licenses and glyph audit complete; custom font loading/measurement/export still open |
| R172 | Three source-based opening prototypes checked; card reveal selected, native shared-container/Back integration pending |
| R173 | Quick/wait architecture and native experiments recorded from actual sparse-frame source; full recognition engineering remains open |
| R174 | 571 tests + 21,267 source cases pass; final-head CI must be read separately; no production/experience/model operation performed |

Next review: inspect the new prism and gesture clips, restored camera and expanded forum evidence in the existing checkout, then perform native touch/scroll/keyboard/fold/camera acceptance. Choose the typography direction from actual specimens and implement measured loading/export parity. Evaluate the post-opening route/container integration without losing feed scroll or reply drafts. Keep next steps here in English and preserve all earlier IDs/history.

---

## Earlier planning and delivery history

# Current: 0.4.28 — journal refinement, discussion feed and camera kit

30 November 2026 (Beijing). Continue on personal `feat/map-b-round-1`. The team submission stays in [draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36) on fork branch `feat/journal-visual-0.4.27`; its name is historical. Runtime/package/startup are **0.4.28**. Personal main remains documentation/evidence only. Team main baseline `4be4db2` and the existing teammate changes are retained; coordinate profile work with prototype PR #35.

[Implemented boards, corrected motion, pane/Back policy and checked Windows update](VISUAL-0.4.28.md) · [Editable AI journal design and gateway options](JOURNAL-AI-DESIGN-0.4.28.md).

Baguette's journal feedback is applied: outer neighboring edges recede; the editor surround is white; normal pages fit width and scroll; selection moderately focuses the element and grows the phone tools; whole-page returns remain. Portrait pages keep the wide inspector, while landscape can expand. Tool rows are tighter, setup labels cannot cover paper, sharing covers all ratios, and wide vertical sheets have square edges. Added paper art, original vector ornaments, font/color/alignment/bold/opacity choices and duplication, with shared preview/export rendering and undo. Original files, IDs, history and long-hold share/delete remain.

Selected and implemented A / Field feed for discussion and C / Camera field kit for identification. Discussion keeps one ordered stream and existing interactions/drafts/publication, with a navigation rail and side-by-side composition when wide. Capture separates viewfinder from scrolling tools and keeps shutter actions outside that scroll; wide defaults show clue detail while manual choices survive resize. Audio prioritizes its own controls. Actual viewfinder bounds are measured after a layout change.

Checks: 565 client tests, WCC29/WCSC32; 417 available-window profiles, 12,510 journal cases and 7,089 discussion/capture cases, zero failures. Source projections and hosted head checks remain distinct from native acceptance. There was no experience upload or production deployment.

Qwen: the local Windows helper reports configured=true with qwen-plus/qwen3-vl-plus; keep that running terminal and its key intact. The phone currently uses the team business service as a key-holding/authenticated gateway to Alibaba, not as the Qwen model host. At 00:25 on 30 November the default hosted journal routes were 404/404, while trip GET405 and vision readiness200 responded. A friend manages that server. The active gateway/proxy needs an operator update or a separately hosted writing gateway; a new local key does not fix a missing hosted route. The assistant now identifies/checks its selected connection without sending content or making a model call. Actual provider generation remains to be tested by Baguette in the working local flow.

Next: review the new boards in the existing Windows/DevTools checkout, then native selection/scroll/keyboard/export/fold and real camera acceptance. Verify one real text and selected-photo generation on the local helper. Coordinate hosted writing deployment or an independent gateway; do not claim it fixed from source tests. Finish further forum/identification detail polish from feedback, then coordinate profile adaptation with PR #35. Keep next steps here in English.

| ID | State / next action |
| --- | --- |
| R154 | Carousel outer-edge perspective corrected and motion recaptured; native gesture review remains |
| R155 | Width-fit/scrolling paper, modest element focus, larger phone tools and whole-page return implemented; portrait stays split, landscape expansion restores on ratio/fold |
| R156 | Compact element controls, six device font stacks, four more papers, nine more ornaments, colors/alignment/bold/opacity/duplication; preview/export/history consistency tested |
| R157 | Setup label separation, sharing in three ratios and square-edged vertical related sheets implemented; native touch/keyboard/dismissal checks remain |
| R158 | A / Field feed and responsive composer implemented; ordered feed, votes, likes, bookmarks, drafts and publication remain |
| R159 | C / Camera field kit implemented with pinned shutter, scrolling tools, audio prioritization, post-layout camera measurement and retained manual clue choices |
| R160 | Local-vs-hosted writing diagnosis now visible; local configuration ready, default hosted routes404; operator update or independent gateway still required |
| R161 | 565 tests and 19,599 current projection cases pass; final-head CI and native acceptance stay separate; earlier map evidence remains its own snapshot |
| R162 | Existing AI style application now selects curated paper/heading font too; richer editable composer and optional artwork-generation direction documented, no model training/live generation claimed |

---

## Earlier planning and delivery history

# Current: 0.4.27 — journal studio and map panel completion

29 November 2026 (Beijing). Baguette authorized autonomous style selection and implementation across the journal while away, including the editor and dual/trifold window behavior. Continue on personal `feat/map-b-round-1`; the team submission is `NoctisBaguette/bird-assistant:feat/journal-visual-0.4.27` in [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). Team PR #34 / 0.4.26 is already merged. Team main baseline for this candidate is `4be4db2`; its bird gallery, recognition, community and chat/push updates are retained.

[Implemented phone/wide boards, motion study, pane/Back policy and checked Windows update](JOURNAL-STUDIO-0.4.27.md). Package, startup and diagnostics agree on **0.4.27**. Personal main remains documentation/evidence only; runtime review stays on the named candidate branch. Preserve the frozen experience baseline.

Selected direction: Airy Studio for phone chrome, with a canvas-and-inspector workbench in wide windows. The central paper carousel now turns adjacent pages in perspective; title/actions sit below it. Material selection, live setup preview, editor tool grouping and related tool panes are implemented. Up-share/down-delete long-hold gestures, documents, original media, edit history and AI records remain. Wide editor windows use half/half or about two-thirds/one-third; Focus uses the whole window, and folding restores the inspector. Back closes overlays, then Focus, before successfully saving and leaving the editor. See the review for exact available-window thresholds and navigation levels.

Map follow-through: panels meet the tab bar; compact unfolded preview is centered; expansion moves search left and opens results right with matching top margins. Bird and observation details retain the treatment accepted for now. Native map size remains stable.

Verification: 555 client tests, WCC 29 WXML / WCSC 32 WXSS, 12,510 journal + 6,672 map available-window projection cases with zero failures. Local backend: 524 passed / 53 skipped; four Ruff-only changes verified by AST comparison. These are source/local checks, not physical device acceptance. Hosted CI must be checked against the final review head. No deployment, experience upload or live model call.

Next: review actual phone/wide screenshots and carousel motion; native touch/keyboard/fold continuity and long-session map check; then identification, discussion/chat and profile visual destinations. The selected-location server update and two-account visibility acceptance remain separate. Keep all future next steps here in English.

| ID | State / next action |
| --- | --- |
| R146 | Map panel gap, centered compact preview and aligned expanded split implemented; native long-session/touch acceptance remains |
| R147 | Journal perspective carousel and separate actions implemented; three cached bitmap nodes, density-aware idle previews and stale-result guards; native motion/clarity review remains |
| R148 | Material picker and actual-content setup preview implemented; independently scrolling panes and pinned Next/Start checked |
| R149 | Editor Page/Element/Decoration tools and related side overlays implemented; existing editing/export/history preserved; native keyboard/tool acceptance remains |
| R150 | Available-window half/half, two-thirds/one-third and whole-window Focus implemented; Back/fold continuity tested; physical hinges not claimed |
| R151 | 0.4.27 source and evidence mirrored to personal candidate and team draft PR #36, including current team changes; inspect final head CI before acceptance |
| R152 | Visual feedback and native acceptance next; remaining identification/discussion/profile rework follows; service deployment/experience upload still separate |
| R153 | Teammate profile prototype PR #35 is pending against the same team main; coordinate its account/badge/quick-note/quiz flows before runtime adaptation. Current PR #35 changes prototype/docs only. |

---

## Earlier planning and delivery history

# Current: 0.4.26 — map stabilization and reference-01 details

29 November 2026. Continue on `feat/map-b-round-1`. [Source changes, actual previews, service dependency and checked Windows update](MAP-0.4.26.md) · [team draft PR 34](https://github.com/bird-assistant/bird-assistant/pull/34).

The native map stays full-size, both panels follow a manual/automatic reopen preference, loading blocks/search arrow are removed, all locating uses the retained zoom and visible-map midpoint, short-window filters collapse, unfolded windows get proportional right overlays and a shared detail stack, and bird/observation pages use photos without colored backdrops. Client verification: 523 tests and template compilation. Community service: 28 tests and targeted Ruff checks.

Next: native long-session review of search/filter/detail/back and map dragging, especially the reported click lock-up, then visual approval before journal. The selected-point publication fix is prepared but requires a business-service update; an old service is stopped before silently publishing another kilometre-shifted point. Existing approximate records are not retroactively made precise. No deployment or experience upload was performed. Current source-layout evidence is linked from the review.

| ID | State / next action |
| --- | --- |
| R135 / R139 | Reference 01 now applied to planner plus species/observation pages; visual acceptance pending |
| R136 | Full map and half/third shared right detail slot implemented; native fold/Back continuity pending |
| R137 / R138 | Current available-window audit and collapsed short-window filters; physical device acceptance separate |
| R140 | Stable full native map under changing overlays; gray loading gates and search arrow removed |
| R141 | Manual/automatic panel reopen state and missing-end recovery tested; long-session native freeze remains open |
| R142 | Preserved zoom and overlay-aware native center offset implemented; verify target position on native maps |
| R143 | No image backdrops, photo-led details and planner hero edges implemented for review |
| R144 | Selected-location server contract + client capability gate tested; deployment/old-post correction pending |
| R145 | Choice-sheet caps, inner touch ownership and non-passive touch configuration; verify native inner scroll |

---

# Current: 0.4.25 — planner reference 01 implemented

29 November 2026. Baguette selected **01** for the planner, species information and observation detail. The **planner is implemented first** in `feat/map-b-round-1`, linked by [team draft PR #34](https://github.com/bird-assistant/bird-assistant/pull/34). [Actual renders and checked Windows update](MAP-0.4.25.md). Package, startup and diagnostics agree on **0.4.25**.

The photo header, grouped settings, compact origin chooser and single primary action now follow the selected reference. The submit action does not cover the note. Existing requests/history/result content remain. 511 tests and 4,170 planner layout cases pass. The earlier 9,591-case whole-map audit is a separate 0.4.24 snapshot; neither establishes native hardware acceptance.

Next: review the actual planner against 01, then implement bird/observation details from 01. Full-width unfolded map, one right auxiliary navigation slot and collapsed short-window filters are recorded in the [reference/navigation review](MAP-VISUAL-EXPLORATION.md), and remain unimplemented. Journal, messaging, identification, optional dark mode and server work are outside this focused pass.

| ID | Status |
| --- | --- |
| R135 | 01 selected for all three pages; planner implemented, detail pages next |
| R136 | Revised full-map/shared detail-slot requirements recorded; implementation pending |
| R137 | 417-window matrix and source register; baseline 9,591 and planner 4,170 checks kept separate |
| R138 | Short-window filter collapse/vertical controls proposed; implementation pending |
| R139 | Planner 0.4.25 implemented and checked; user visual feedback pending |

---

## Current Windows update — expected 0.4.25

Use the existing checkout; this stops on local changes and errors and preserves local configuration and data.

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

---

## Earlier planning and delivery history

# Current: 0.4.24 — map destinations and phone/foldable layouts

29 November 2026. Stay on `feat/map-b-round-1`; [team draft PR #34](https://github.com/bird-assistant/bird-assistant/pull/34) advances to 0.4.24. Baguette accepted the first map's detached search/card composition and confirmed its simulator match. This round adds preview locating/drag feedback, observation/species/planner visuals and phone/foldable window handling.

[New labelled previews, boundaries and checked Windows update block](MAP-0.4.24.md). 509 tests, 28 WXML / 31 WXSS and 874 source-layout cases pass. Hardware posture/host behavior remains separate. Review these map destinations next; journal remains deferred. Older sections below are history, including the retained 0.4.22 label.

| ID | Status | Work |
| --- | --- | --- |
| R124 | Main map accepted; broader visual review open | Detached search stays; new map destinations await feedback |
| R131 | Source checks pass; hardware pending | Phone/cover/unfolded/split windows, safe areas and continuity |
| R132 | First destination visual pass | Record/species/planner; further map destinations follow |
| R133 | Implemented and tested | Preview locate, preserved zoom, upward header drag and stale callbacks |
| R134 | Implemented and tested | Package, startup and diagnostics agree on 0.4.24 |

---

## Current Windows update — 0.4.24

Use the existing app checkout. This block stops on local changes and failed commands; it preserves local AppID/configuration and data. The version printed at the end must be **0.4.24**.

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

---

## Earlier planning and delivery history

# Current: focused Map B round 1 — review the map before journal

29 November 2026 (Beijing). The active visual review is `feat/map-b-round-1`, isolated on the team's merged 0.4.22 baseline (`ed907d9`). Package version deliberately stays 0.4.22. [Team draft PR #34](https://github.com/bird-assistant/bird-assistant/pull/34) contains only the map iteration; the earlier broad 0.4.23 candidate remains separate in draft PR #33/private PR #4. The frozen experience baseline stays intact.

[Before/after screenshots, panel previews and the checked Windows update block](MAP-B-ROUND-1.md). Keep using **`C:\Workspace\bird-assistant\bird-assistant-miniprogram`**, with `npm.cmd`, local-change guards and stop-on-error checks. Main receives documentation only; switch to the named review branch for runtime changes.

Implemented: floating search/filters, compact real-record photo preview, inline trip entry, map-only system typography, drawer/search/filter alignment, native-attribution space, short/wide window handling and upward preview-header swipe. Existing map ripple remains. Local `npm run verify` passes 502 tests and 28 WXML / 30 WXSS compilations; 456 source-layout cases pass. These do not establish native WeChat behavior or visual acceptance.

Next: review map proportions and text sizes, refine the map's remaining destinations, then move to journal. R124 stays open; all earlier 48 IDs and R-series records remain below. R125–R130 describe the separate broad candidate, not additional work in this branch. Native map/auth/passive warnings and two-account public-map visibility remain separate checks. No deployment, paid call, CloudBase activation or experience upload.

---

## Historical candidates and delivery records

# Correction: existing Windows folder and B visual status

29 November 2026 (Beijing). The app checkout is **`C:\Workspace\bird-assistant\bird-assistant-miniprogram`**. The previous top update block incorrectly stopped at its parent directory and omitted the checked PowerShell wrapper; that block has been replaced below using the earlier working form, including `npm.cmd` and stop-on-error checks. Keep using the existing app terminal and DevTools project. The helper terminal is separate.

**0.4.23 is an initial colour/typography and engineering pass, not an accepted implementation of B.** The map composition, journal paper presentation, library hierarchy and profile grouping remain to be aligned. [Direct comparison with B and the remaining visual requirements](VISUAL-ALIGNMENT-B.md). The previous automated checks establish only their stated functional/layout invariants; they do not establish design fidelity. [Team review PR #33](https://github.com/bird-assistant/bird-assistant/pull/33) remains a draft.

# Current candidate: 0.4.23 — green/white visual rework

29 November 2026 (Beijing). Continue on `feat/visual-system-0.4.23`. Team main `ed907d93e5096ab8774d0f3289ef10ecf4d24818` already merged PR #31 at 21:43 on 28 November and includes the teammate's profile, custom-cover and admin additions. This candidate is based on that main; the older delivery sections below are history. Keep the frozen 0.4.20 experience baseline intact.

[Changes, source projections and device checklist](VISUAL-SYSTEM-0.4.23.md).

- Applied an initial green/white colour and typography clean-up. The main-page composition does not yet match B; the B visual rework remains open. Optional E dark mode remains deferred. Existing map and journal animations stay.
- Reworked bounded chat/keyboard/composer, scroll-preserving polling, post action alignment, notes and identification review/publication. Chat is still polling; push, rich-media messages and full group administration are not claimed.
- Added a privacy-safe author map tab and backend query. The source change requires maintainer deployment; accepting friendship does not publish private observations. Check two accounts with the same AppID/service and map bounds.
- Vision readiness and community capabilities respond; journal writing capabilities return HTTP 404. Actual authenticated inference, Dongniao fallback and Qwen writing remain to be verified. No deployment, paid call or CloudBase activation was performed.
- Client: 501 tests and 28 WXML / 31 WXSS compilations; backend: 28 focused community tests; 684 source layout cases. These do not replace native WeChat/phone acceptance.

Update the existing Windows checkout without deleting configuration or data:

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
    Invoke-CheckedGit fetch origin feat/visual-system-0.4.23
    & git show-ref --verify --quiet refs/heads/feat/visual-system-0.4.23
    if ($LASTEXITCODE -eq 0) {
        Invoke-CheckedGit switch feat/visual-system-0.4.23
    } else {
        Invoke-CheckedGit switch --track -c feat/visual-system-0.4.23 origin/feat/visual-system-0.4.23
    }
    Invoke-CheckedGit merge --ff-only origin/feat/visual-system-0.4.23
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & node -p "require('./package.json').version"
}
~~~

For the team source checkout, run npm commands inside `miniprogram` and open that directory in WeChat DevTools. Keep AppID/private config and current local data; do not use `git clean` or clear WeChat storage. Full Compile, iPhone/Huawei keyboard checks, the identification-to-publication flow and two-account map privacy are the remaining release gates. R124–R130 track this revision; all earlier backlog items remain below.

---


## R124–R130 — 0.4.23 review queue

| ID | Status | Work and remaining acceptance |
| --- | --- | --- |
| R124 | Open; visual alignment incomplete | Green/white B visual system, system typography, spacing and contrast; E dark theme deferred |
| R125 | Implemented; phone review | Bounded conversation history/composer, keyboard geometry, scroll-preserving polling and long-press actions; push/rich-media remain future work |
| R126 | Implemented; native review | Identification review/import/publication hierarchy and privacy disclosure; validate authenticated end-to-end flow |
| R127 | Implemented; native review | Post reaction alignment, share gaps, reply fields and notes hierarchy |
| R128 | Source complete; deployment pending | Privacy-safe named public map records on member profiles; two-account approval/anonymity/withdrawal/block cases |
| R129 | Partly observed | Community capabilities and vision readiness200; journal capabilities404; real Dongniao/Qwen execution unverified |
| R130 | Source checks complete; devices pending | 684 geometry projections; native narrow-phone/tablet, keyboard and large-font acceptance remains |
# Team delivery: current 0.4.22 is available in team PR #31

28 November 2026. [Team PR #31](https://github.com/bird-assistant/bird-assistant/pull/31) contains the complete current source, comments, tests, previews and Chinese handoff for 0.4.19–0.4.22. It is ready for review, conflict-free, and accessible to teammates now. The team repository's CI passed, including 492 client tests, 25 WXML / 27 WXSS compilation and the offline CloudBase checks. A local verification also passed.

Current team PR head: `54f8df9ea928c83ff289047aba05fe147a0943ba`. It reconciles team PR #30's squash history without changing any source bytes from `9c7e69fe57ff78f650c1e913f2f06c491ef907b9`. Both share root tree `4d0a1464a728f41a516eb6f25ea6bc8d3e3a3556`. The real delta from team main is 128 files; the backend directory is unchanged. `54liujingcheng` merged the earlier 0.4.18 PR #30 at 10:03 Beijing time; that earlier merge did not deliver these later versions.

**Remaining team delivery step:** one approving review from a teammate with write access is required by the team's existing branch protection before PR #31 can merge into `main`. No approval was bypassed. Teammates can fetch `pull/31/head` directly from the team repository before approval; the PR has the exact setup commands. Continue physical-device review below. Business-server deployment stays paused; CloudBase remains disabled and undeployed.

---

# Current review candidate: 0.4.22 — capture windows and phone layouts

28 November 2026. Continue on **`feat/capture-and-layout-0.4.22`** in both owned repositories. It includes all 0.4.21 work. The frozen **`release/experience-0.4.20`** and team PR #30 are preserved; this is a review candidate, not a console upload. Follow this section; the earlier sections below are retained for traceability.

Team PR #30, containing the earlier 0.4.18 package, was merged by `54liujingcheng` on 28 November at 10:03 Beijing time (merge `17bc9412ddaa7b5cb1d0ff71808589514a24dcf5`). This 0.4.22 candidate remains separate for review.

[Implemented changes, limits and device checks](CAPTURE-AND-LAYOUT-0.4.22.md) · [CloudBase setup still pending](CLOUDBASE-VAULT-0.4.21.md).

- Fixed the editor's missing name-row allocation, bounded its independent controls scroll and made the last export/save actions reachable. Added actual left/right text lanes with Undo, fit checks and matching export geometry.
- Enabled native map tilt/rotation with a north-up reset that preserves zoom/center. Repaired external-sightings pills, filters and card/date alignment.
- Signed-in My shows the community profile, with account-ID diagnostics for two phones. Anonymous display stays private. The server still only supports preset avatars; an uploaded local portrait cannot be synchronised through that schema.
- Implemented one-listener local capture: fast mode pauses after 60 seconds; wait mode keeps a sparse five-second pre-tap ring and targets five post-tap seconds at higher frequency. Selected helper JPEGs remain bounded in RAM until review. At most two helpers are analysed only when online detection is enabled. Shutter originals stay separate, with actual returned pixel dimensions shown where available. No continuous screen replay or cross-frame fusion is claimed.
- Cleanup protects journal Undo/Redo photos and complete/recovery forum attachments. No business service, Doubao call, cloud activation or paid resource was changed.

**492 client tests pass; 25 WXML / 27 WXSS compile. 456 source-layout cases (38 windows × 12 states) pass**, including actual export-button reachability. Source projections and fixture photos are not physical-device acceptance. R34 native auth/passive warnings remain open.

## Update the existing Windows checkout for review

Keep the helper terminal, private AppID/config, `.venv`, `image/` and local originals. The block stops if tracked/local changes need preserving and never resets or cleans files.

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
    Invoke-CheckedGit fetch origin feat/capture-and-layout-0.4.22
    & git show-ref --verify --quiet refs/heads/feat/capture-and-layout-0.4.22
    if ($LASTEXITCODE -eq 0) {
        Invoke-CheckedGit switch feat/capture-and-layout-0.4.22
    } else {
        Invoke-CheckedGit switch --track -c feat/capture-and-layout-0.4.22 origin/feat/capture-and-layout-0.4.22
    }
    Invoke-CheckedGit merge --ff-only origin/feat/capture-and-layout-0.4.22
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & node -p "require('./package.json').version"
}
~~~

Expected: **0.4.22 / 492 passed / 25 WXML / 27 WXSS**. Fully Compile the current DevTools project after switching. Leave `cloud-vault-config.ts` disabled/empty until a legitimate team environment is selected and validated.

## Next checks and follow-ups

1. Pura phone: editor bottom buttons and keyboard in all three ratios; external-sightings card and filter metrics. Try left/right text placement and Undo, then compare the export.
2. Map on a phone: two-finger rotate/tilt, reset north-up, focus a row without a zoom change, drag/zoom while ripple stays alive. Keep actual auth/passive warning evidence; do not clear user data to diagnose it.
3. Identification: fast untouched timeout/fallback/resume; wait cold start, five-second history, post-tap burst, replacement tap, pause/hide and long press/video. Measure real frame rates, photo dimensions, heat, battery and memory on iOS/Huawei/another Android. The sparse replay is a capability-limited review candidate, not an accepted hardware benchmark.
4. Same WeChat account on two phones: copy account diagnostics and compare community IDs. Verify another account is isolated and anonymous posts remain anonymous. Custom avatar upload/moderation/migration requires the teammate's backend contract; no account is merged by nickname.
5. Doubao: service-side provider design is ready. Confirm provider access, moderation/retention and a bounded draft schema before wiring any actual model. No provider key belongs in the client. Keep system-camera/original-import as a first-class photo-quality route.
6. CloudBase is independent of the business server. Next activation needs the legitimate team's environment ID/type, AppID binding, deploy access and two-user permission test. Private journal-original cloud archives remain separate from the prepared bookmark snapshot.

## Added tracking rows

| ID | State | Review / remaining acceptance |
|---|---|---|
| R117 | Client fixed; native pending | Journal editor chrome/scroll/safe-bottom and keyboard reachability |
| R118 | Client fixed; native pending | Map rotation/tilt and north-up reset without center/zoom changes |
| R119 | Client display fixed; service check pending | Shared community identity, diagnostic comparison, custom-avatar contract |
| R120 | Source layout verified; native pending | External-sightings pills, filters, equal cards and bottom dates |
| R121 | Client tested; hardware/online pending | Fast 60-second policy, wait pre/post windows, bounded helper selection and cleanup |
| R122 | Layout implemented; provider design only | Side text, matching export/Undo, Doubao media-understanding boundary |
| R123 | Fixed and regression tested | Protect Undo-only and complete/recovery draft photos from helper cleanup |

All original 48 items and R01–R116 remain below. Existing map authentication/passive warnings, multi-frame fusion, custom avatar media and live cloud permissions are not marked complete by client-only checks.

---

# Stable0.4.20 and reviewer/development candidate0.4.21

28 November2026, Beijing time. **Keep0.4.20 as the upload checkpoint.** The user said they intend to upload; the console upload itself was not verified here. Frozen copies are `release/experience-0.4.20`. The existing `fix/recognition-acceptance-0.4.7` runtime stays0.4.20. New work is separate on **`feat/engineering-review-0.4.21`** in both owned repositories; this is the morning review candidate, not an automatic experience replacement. Team PR#30 and earlier0.4.18 remain intact.

[Engineering review / console triage](ENGINEERING-REVIEW-0.4.21.md) · [Window and Back design](WORKSPACE-NAVIGATION-0.4.21.md) · [Independent CloudBase deployment](CLOUDBASE-VAULT-0.4.21.md).

What changed: integer ripple widths; deferred/batched launch migration; note-list summaries instead of full bodies; a real list/editor workspace for wider windows, preserved draft/list scroll and failure-safe selection; header rotation/zero-status/no-capsule handling; improved functional caption contrast. Native unsaved-note protection is enabled while dirty where supported.

CloudBase is **not intrinsically blocked by the business server**. New `birdPrivateVault` reads/writes a private, revision-checked bookmark snapshot directly in CloudBase. The old gateway remains only a proxy. Cloud activation still needs the team's environment ID/type, real AppID binding, private permissions and legitimate owner deployment access; configuration stays disabled/empty until staging checks. No resources, paid plan, cloud deployment or business-server changes happened. Free usage has real quotas/expiry; inspect the actual team environment rather than assuming an unlimited entitlement. Journal photos continue using the complete portable backup.

**475 client tests pass;25 WXML/27 WXSS compile.4 offline SDK checks and clean-install dependency audit pass (0 advisories).684 source cases across38 window sizes and152 focused note-pane cases are reviewed.** Native Compile, ripple/auth/passive-listener reproduction, keyboard/rotation/fold behavior and live CloudBase IAM/two-user access remain pending. R34 remains open; runtime/tool messages were not silenced.

## Review this separate branch in the existing Windows checkout

Preserve the helper terminal, AppID/private config, `.venv`, `image/` and all local originals. Stop for local edits. To keep preparing the current0.4.20 experience, stay on its existing/frozen branch instead of switching to this review build.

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
    if ($birdChanges) { throw 'Keep local changes before upgrading; nothing was reset.' }
    Invoke-CheckedGit fetch origin feat/engineering-review-0.4.21
    Invoke-CheckedGit switch feat/engineering-review-0.4.21
    Invoke-CheckedGit merge --ff-only origin/feat/engineering-review-0.4.21
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & node -p "require('./package.json').version"
}
~~~

Expected0.4.21 /475 passed /25 WXML /27 WXSS. Fully Compile the existing DevTools project. Optional `npm run verify:cloud` installs only the function's pinned dependencies, runs offline checks and audits; it does not deploy or require cloud credentials.

## Morning feedback / next work

1. Notes: create/open, scroll the list, edit and resize/fold. Wide windows should retain the list next to the editor. Back closes the inner link picker, then the note, then the page. Test failed-save preservation with independent test data; actual keyboard/native unload protection remains to be confirmed.
2. Repeat map focus while dragging/zooming and check the circle-width warning. Re-measure real startup; compare the installed stable SDK with the reported canary when isolating native auth/passive warnings. Keep the actual failed request/stack instead of clearing data or rotating credentials speculatively.
3. Inspect **My → 本机备份与恢复 → 云端收藏副本**. It correctly says not open in the unconfigured build. The prepared CloudBase path does not need the teammates' server. When available, provide/select the team environment ID and PG/traditional type through a legitimate owner session; no password/provider key is requested in chat.
4. After this visual feedback: library/detail and forum list/thread workspaces; per-note private sync/conflict handling; private original-photo cloud archives with explicit retention. Keep social/moderation/account authority on the existing business backend. Identification/deeper journal expansion remains coordinated with the teammate.

## Added follow-ups

| ID | Work | State |
| --- | --- | --- |
| R109 | Integer native map ripple widths | Payload regression passed; native renderer retest pending |
| R110 | Defer/batch startup original protection | Launch callback/one-pass migration tested; native total latency pending |
| R111 | Bounded note-list view model and readable captions |300-note bridge test and source review passed |
| R112 | Adaptive notes workspace, Back/scroll/draft ownership | Window/failure/unload-guard tests passed; real keyboard/fold acceptance pending |
| R113 | Resize-aware header, valid zero status bar and absent capsule | Pure/header lifecycle regressions passed |
| R114 | Independent private CloudBase bookmark snapshots | Client/function source tested; environment/IAM activation pending |
| R115 | Cloud SDK dependency hardening and offline verification |4 SDK checks and clean-install0-advisory audit passed |
| R116 | Engineering findings, console triage and wider-screen roadmap | Review published; native auth/passive/idle defects remain open |

All48 original IDs and R01–R108 remain. Earlier plans below are historical; the blanket CloudBase pause is superseded only for this independent private-vault preparation. Business-server restoration/deployment remains with the teammates.

---

# Current candidate — 0.4.20 dates and original-data backup

28 November2026, Beijing time. The user chose **keep server work paused; add backup/restore now**. This patch extends0.4.19 on the same candidate branch.0.4.18 remains the user-reported uploaded experience version, frozen in `release/experience-0.4.18`; team PR#30 is unchanged. No server deployment, CloudBase activation or new experience upload happened.

New-journal/home/filter date buttons now share a horizontal layout; solid green map bookmarks have a white border. Saved places and journal records have verified alternating user-file snapshots, independent of disposable preview/reference caches. **My → 本机备份与恢复** exports all saved places plus selected journals with original photos, including retained Undo/Redo-only photos. Restore verifies/stages everything, preserves current records and creates conflict copies.

**A full WeChat data clear can still remove all local files. Download/save the generated backup outside WeChat first.** Generating it in the mini-program or returning from file sharing alone is insufficient. Previously erased content without a prior copy cannot be reconstructed. [Backup steps and boundaries](CACHE-SAFETY-0.4.20.md).

**458 client tests pass;24 WXML/26 WXSS compile.240 focused source layout cases across30 sizes pass.** Native file permissions/share/picker, real-device restore and full DevTools Compile remain pending. This is a candidate for review, not an upload instruction.

## Update the existing Windows client

Keep the helper terminal, `.venv`, `image/`, AppID/private config and all local data. Stop for local edits; do not reset or clear storage. Candidate runtime remains on `fix/recognition-acceptance-0.4.7`; `main` receives working-plan documentation only.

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
    if ($birdChanges) { throw 'Keep local changes before upgrading; nothing was reset.' }
    Invoke-CheckedGit fetch origin fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit switch fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit merge --ff-only origin/fix/recognition-acceptance-0.4.7
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Client dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & node -p "require('./package.json').version"
}
~~~

Expected version **0.4.20**,458 passed,24 WXML/26 WXSS. Fully Compile the existing DevTools project, then:

1. New journal: compare start/end controls with the shelf; check both placeholders and selected dates. Map: confirm opaque green with a white outline.
2. Open **My → 本机备份与恢复**. Generate a small backup with actual photos. Download/save it outside WeChat, then select it back to verify counts and restore into independent test data. Check exact photos, editing/Undo and conflict copies.
3. Check both in-app cleanup controls preserve bookmarks, journals and original photos. Do not test a full wipe on the sole original; verify an outside copy first and use isolated test data. Try cancelling/native sharing/back/background return without a stuck page.
4. Continue the0.4.19 local notes/library/social visual review. Dual-account service acceptance remains separate when the existing service is available.

## Deferred work

Server restoration, credentials/deployment and CloudBase remain paused by explicit choice. Do not silently substitute a cloud service for local backup. Existing social prototype feedback, production contracts, image replies, advanced group administration and identification/journal expansion remain in the older plan below. Original48 IDs and R01–R104 remain.

## Follow-up IDs

| ID | Work | State |
| --- | --- | --- |
| R105 | Shared horizontal journal date controls | Source/30-size geometry passed; native acceptance pending |
| R106 | Solid green bookmark with white outline | SVG/PNG updated; native map acceptance pending |
| R107 | Protected originals separated from disposable caches | Behavioral tests passed; native filesystem acceptance pending |
| R108 | Portable original-photo backup and merge restore |12 recovery/failure tests passed; native file handoff pending |


---

# Current candidate — 0.4.19 community and personal notes

28 November 2026, Beijing time. **0.4.18 remains the user-reported uploaded experience version.** Its runtime and accepted comments are frozen in `release/experience-0.4.18`; [team PR #30](https://github.com/bird-assistant/bird-assistant/pull/30) is ready for review, with passing checks, and still needs the repository's required teammate approval before merge.

The new candidate uses the existing private candidate branch `fix/recognition-acceptance-0.4.7`; the full source is separate on `feat/community-workbench-0.4.19`. [What to review](COMMUNITY-WORKBENCH-0.4.19.md) · [social/media decisions](SOCIAL-CLIENT-0.4.19.md) · [offline interaction design](design/social-controls-0419.html).

New work: title-preserving cloud-scroll/bird scene and outward-only armed wave; real local field memos with autosave/search/pin/recoverable trash; per-account DM/reply drafts and safe late acknowledgements; friend-handle entry, local conversation controls and group member drawer; explicit public-post forwarding into an existing friend/group; folded reply groups; full served catalogue pagination, personal guide shelf, external gallery/date views; bounded public-photo cache and clearer growth display.

**446 client tests pass, zero failed/skipped;23 WXML/25 WXSS compile.** Native touch/FPS/permissions and two-account service checks remain to be accepted. The source-layout evidence is in the revision document. The standalone advanced-group/image-reply prototype is clearly demo-only and makes no network requests.

## Update the existing Windows client

Keep the helper terminal, its `.venv`/`image` files, AppID/private config and local storage. This stops for local edits instead of discarding them. This is a candidate review, not an automatic replacement upload.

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
    if ($birdChanges) { throw 'Keep local changes before upgrading; nothing was reset.' }
    Invoke-CheckedGit fetch origin fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit switch fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit merge --ff-only origin/fix/recognition-acceptance-0.4.7
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Client dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & node -p "require('./package.json').version"
}
~~~

Expected: version **0.4.19**,446 passed,23 WXML/25 WXSS. Fully Compile the existing DevTools project. Review local notes and journal/cloud first; then library/bookmarks/external filters. Use staging accounts when the existing business service is reachable to check friendship, blocked DM, retry, invitation acceptance, public forwarding and drawer scroll isolation. No native upload was performed here. To inspect the uploaded version instead, use the frozen release branch, preserving any local changes first.

## Decisions for the next session

1. Give visual feedback on clouds/glow, the new library/sightings hierarchy and local field memos.
2. Try the offline advanced-group/image-reply design; decide roles/announcement rules, image-only reply behavior and the proposed four-image cap before contract work.
3. **Server restoration and all server-dependent implementation remain outside this revision**, per the latest instruction. No credentials, deployment, CloudBase activation or provider calls changed. Revisit the existing inactive preparation only in the later restoration pass.
4. Keep identification/fusion and deeper journal/editor expansion in the original backlog until the teammate returns. All original48 IDs and R01–R90 remain; newR91–R104 follow. Older “current candidate” and server-next instructions below are historical and are superseded by this section.

---

## Revision0.4.19 follow-up IDs

| ID | Work | State |
| --- | --- | --- |
| R91 | Freeze uploaded0.4.18 and prepare team handoff | Frozen; PR30 ready; required teammate review pending |
| R92 | Cloud scene below the journal title | Client implemented; native motion acceptance pending |
| R93 | Outward armed wave without constant green ring | Client implemented; native motion acceptance pending |
| R94 | Local personal field memos | Client tested; device acceptance pending |
| R95 | Account-scoped DM drafts and conversation controls | Client tested; service integration pending |
| R96 | Friend handle entry and group member drawer | Existing contract wired; two-account acceptance pending |
| R97 | Explicit public-post forwarding to friend/group | Client tested; service integration pending |
| R98 | Folded reply chains and durable reply drafts | Client tested; threaded service acceptance pending |
| R99 | Library hierarchy, full served pagination and local shelf | Client tested; native/service acceptance pending |
| R100 | External gallery/date view and page-scoped filters | Client tested; native/service acceptance pending |
| R101 | Bounded anonymous guide-photo cache | Client tested; device filesystem acceptance pending |
| R102 | Truthful profile growth presentation | Existing contract wired; service acceptance pending |
| R103 | Advanced group roles, image replies and media lifecycle | Offline prototype/design; backend contracts deferred |
| R104 | Server restoration and CloudBase activation | Explicitly deferred this pass; earlier inactive preparation retained |

---

# Current candidate — 0.4.18 quick popup/visual patch

[Changes and quick native acceptance](POPUP-POLISH-0.4.18.md). Solid green/gold map bookmarks; green→white waves; fog fully covers dates before card contact; narrower height-derived journal cards; all15 custom sheet headers drag/flick to close, with X/backdrop retained and background scroll locked independently of content.

**421 client tests;22 WXML/24 WXSS compile;900 browser source layout cases/30 sizes pass.** Full native Compile and short gesture/scroll smoke still precede experience upload. Keep existing helper terminal/AppID/private config/local data. Server/cloud scope is unchanged; next pass covers CloudBase, profile/personal notes and the six More modules. Identification/journal expansion waits for the teammate's return. All48 IDs and R01–R86 remain; newR87–R90 are in the revision. Earlier counts/behavior below are historical.

---

## Current Windows update —0.4.18

Use **fix/recognition-acceptance-0.4.7** in the existing app checkout. Main carries the English plan and an older stable runtime. Keep the separate Windows helper terminal running, its .venv/image/local configuration, your existing AppID/private config and local storage. This stops for local changes rather than discarding them.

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
    if ($birdChanges) { throw 'Keep local changes before upgrading; nothing was reset.' }
    Invoke-CheckedGit fetch origin fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit switch fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit merge --ff-only origin/fix/recognition-acceptance-0.4.7
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Client dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & node -p "require('./package.json').version"
}
~~~

Expected: **version0.4.18;421 passed, zero failed/skipped;22 WXML/24 WXSS compiled**. Full Compile in the existing DevTools project, then quick smoke: solid bookmark, green washing ripple, fog full before date contact, narrower card, and X/backdrop/header-drag close with isolated content/background scrolling. Check a short non-scrolling popup and a long popup at its scroll limits. Proceed with your normal experience upload after native acceptance; no upload was made here.

Next pass: existing CloudBase/server preparation, profile/personal notes and the six More modules. Identification/journal expansion waits for the teammate's return. Hosted404/405 rollout is separate from this patch.

## Historical records — older counts/commands below are superseded

---

# Current candidate — 0.4.17 interaction stability

28 November2026, Beijing time. [Revision and native acceptance](INTERACTION-0.4.17.md) · [CloudBase preparation](CLOUDBASE-0.4.17.md) · [friends/DM/group design](SOCIAL-0.4.17.md).

Map:9-second geographic ripple without a focus pin, preserved zoom/row anchor, separate own/public counts and saved-place symbols. Calendar endpoint adjustment/cancellation and single-day cycle; shorter time sheet and richer trip history. Journal: stable viewport/edge fades/outward glow, cloud-entry threshold, **removed45-second timeout**, and share menu retained after success/cancel/native return. Shared forum interactions and legacy-list hydration; labelled voting; vertical draft deck; friend-request tabs.

**416 client tests;22 WXML/24 WXSS compile; backend510 passed/53 skipped,86.76% coverage.**30 profiles×30 browser states=900source projections; native Compile, phone permissions/gestures/FPS and long-idle recovery still require acceptance. The user's accepted WeChat/forum share and right-neighbour deletion remain intact.

CloudBase function source/instructions are prepared **inactive**, retaining existing business identity/permissions. No deployment/environment or client transport switch happened. Read-only probe04:47:05: writing404/404, audio404, vision200ready. Hosted withdrawal405 needs current business deployment; the original vote is preserved on failure. Full waiting/pre-capture/fusion and deferred forward-success redesign remain visible in the backlog. All48 original IDs and R01–R74 below remain; R75–R86 are in this revision. Historical0.4.16's45-second auto-release is superseded.

Follow the canonical English Windows commands below. Keep the helper terminal running and retain AppID/private config, `.venv`, untracked`image/` and local data. Update the existing candidate checkout, npm ci/setup/verify, then full Compile; do not switch to the older main runtime or clear storage.


---

## Update the existing Windows client — current0.4.17

Run this in the mini-program app terminal. Keep the separate bird-assistant-ai-test helper terminal running; preserve its .venv, untracked image/ and local configuration. Keep the candidate branch and existing DevTools AppID/local storage. The command stops for local changes instead of discarding them.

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
    if ($birdChanges) { throw 'Keep local changes before upgrading; nothing was reset.' }
    Invoke-CheckedGit fetch origin fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit switch fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit merge --ff-only origin/fix/recognition-acceptance-0.4.7
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Client dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & node -p "require('./package.json').version"
}
~~~

Expected: **version0.4.17;416 tests passed, zero failed/skipped;22 WXML/24 WXSS compiled**. Then full Compile/编译 in the existing WeChat DevTools project. Test the9-second map ripple/zoom/row anchor, calendar cancellation, partial journal hold≥60seconds, share success/cancel/return and forum state across tabs. Full native acceptance is in the current revision link above. No experience upload has been performed.

## Historical working records — superseded, retained for traceability

Older version numbers, expected test counts, commands and45-second auto-release descriptions below are historical. Use the current0.4.17 instructions above.

---

# Next steps — 0.4.16 interaction follow-up

Updated 28 November 2026, Beijing time. This is the canonical English working page. Team/public handoffs use Chinese. **PR27 is merged; PR30 remains a draft.** Team main is still a6a3f88; teammate integrations remain. This candidate changes the client and the business poll/feed contracts, so backend deployment is now explicitly part of the handoff.

[Chinese team Draft PR30](https://github.com/bird-assistant/bird-assistant/pull/30) · [English revision and acceptance](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/fix/recognition-acceptance-0.4.7/docs/en/INTERACTION-0.4.16.md) · [Preserved backlog](en/BACKLOG.md)

## Update the existing Windows client

Continue on **fix/recognition-acceptance-0.4.7**. Private main keeps this English plan while its runtime remains the older stable checkpoint. Preserve local work, AppID, journals, Undo/Redo, drafts and originals. Run this in the app terminal. Leave the separate bird-assistant-ai-test helper terminal, .venv, untracked image/ and its local key intact; no restart or new key is needed for this client revision.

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
    if ($birdChanges) { throw 'Keep local changes before upgrading; nothing was reset.' }
    Invoke-CheckedGit fetch origin fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit switch fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit merge --ff-only origin/fix/recognition-acceptance-0.4.7
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Client dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & node -p "require('./package.json').version"
}
~~~

Expected: **391 passed, zero failed/skipped;22 WXML/24 WXSS compile; version0.4.16**. Then full Compile/编译 in the existing DevTools project. The bundled compiler gate is older official WCC/WCSC, not a replacement for current full DevTools Compile. Setup preserves the existing AppID. Do not clear storage. Complete the focused checks before the next experience upload; no upload was made by the assistant.

## What changed and what to test

| Area | Focused native acceptance |
| --- | --- |
| R65 — selectors/calendar | Map scope/date/source and journal sort/ratio use app sheets; compact journal chips. Date range calendar: tap start/end, or select a start then drag from it; cross-month by taps. Cancel retains filters. Trip conditions also use custom controls. Check native map layer/keyboard/tiny screens |
| R66 — map/location | Sighting button uses drawn ripple rings. Home map → 收藏地点 → select and confirm a real place; My → 收藏地点 reopens/removes it. This is a local bookmark, not a check-in. Cache cleanup is separate and preserves original work |
| R67 — trip | More balanced condition cards, inline arrows, distinct origin/question/output hierarchy; test long generated text, collapse/expand and large text |
| R68/R69 — journal gesture | Same-card one-second hold; thick green→white fade glow, no hold vibration. Short drag returns, sideways or blank tap exits. Closed bin opens/red at threshold. Up shrinks/fades into the cloud before share slides in; hidden card stays hidden until close/success/native cancel, then fades back without glow. Down enters bin, then confirms. Deletion selects right neighbour, otherwise left |
| R70 — share/layout | All3 canvas ratios and3 destinations; normal phone choices fit, genuinely tiny screens may scroll. Up hint below reduced card, delete hint above. Album denial/cancel, close while preparing, forum draft and actual WeChat sharing preserve original |
| R71 — recovery | Background/return, resize, interrupted hold and idle/retry. Hard native deadlines release missing login/request callbacks; map fallback2500ms instead of240ms and stops on hide. These fixes do not prove every physical idle freeze resolved: R34 remains open |
| R72 — forum | Latest/mine/bookmarks share one feed; spring-like white indicator, independent scroll positions. My/profile links select same tabs. Toggle like/bookmark on long counts: symbol anchor stays fixed, label changes to the right. Test old request finishing after tab switch |
| R73 — identification polls | Upper-right badge opens separate panel. Choose candidate, explicitly confirm/change/withdraw; replies with bird references must not vote. Test author adoption and two accounts. Updated business DELETE route and enriched mine/bookmarks are required; old404/405 preserves ballot with a deployment message |
| R74 — devices/services | All28 supplied simulator sizes plus320×568 and375×600 are documented. Still test actual Pura70Pro+ and friend's phone; exact physical CSS viewport was not inferred from Pura80Pro. Hosted writing remains404 until deployment |

The existing ordinary Share/Delete buttons remain. No gesture publishes a post automatically, and deletion still confirms. Only3 shelf cards are mounted; editable content is opened for explicit open/share, with deferred bitmap previews during swipes. First migration and cold preview creation still cost work.

## Verification and honest limits

- Client: **391/391 tests**, including23 new follow-up regressions; strict parser plus actual bundled WCC/WCSC compile22 WXML/24 WXSS. The previous identify zoom compile regression remains guarded.
- Backend: **509 passed,53 skipped,86.78% coverage**; Ruff check/format across src/tests/scripts pass. Optional model/dependency/device skips do not establish live model success.
- Source layout review: **660 cases/30 profiles/22 states**, zero horizontal overflow, off-screen panels or blocked armed cards. Browser projections, not WeChat emulation or native FPS. The synthetic one-hour idle test uses fake time, not physical heat/battery measurements.
- Full current DevTools Compile, actual two-phone touch/permissions/performance, live Qwen and experience upload remain **NOT RUN here**.

## Hosted writing and poll deployment

Read-only GETs at **02:31:36 Beijing,28 November**: writing suggestions/capabilities404/404; audio404; tripGET405; vision200 ready/all3 CUDA entries ready; species places200/current ordering; private map anonymous401. No login, model call, upload or publication was performed. Vision health is not a claim of real identification success.

The Aliyun compatible-mode URL is the provider. The phone first calls the team HTTPS business service; it needs the active writing route and server-held provider configuration. The current source includes these routes; the localhost helper or working trip endpoint does not deploy them. Restarting the Windows helper cannot enable phone writing.

Maintainer with access: follow full-source **backend/deploy/course/JOURNAL-WRITING.md**. Update the actual running business checkout/proxy while preserving its data and secure configuration. First require unauthenticated suggestions405/capabilities401, then ordinary-session capabilities200/configured=true, then one explicit user-selected generation. No provider/admin/SSH secrets belong in client/Git/chat.

Also deploy **DELETE /api/v1/community/publications/{record}/identification/vote** plus enriched mine/bookmarks summaries. No database migration is required. Verify each member can retract only their own ballot, repeating withdrawal is harmless while open, blocked/hidden posts stay hidden and author closure rejects changes. The client does not fake a successful withdrawal against old hosting.

Admin web login and SSH are separate. This revision changed no password or credential helper and performed no server deployment. Earlier retrieved work records showed no rotation; they cannot establish the active server's complete history. Inspect the actual failed login/server log with the teammate instead of resetting credentials as a client fix.

## Remaining ownership and queue

We continue source implementation, review and recovery; native acceptance and physical resource measurements remain necessary. The active hosted writing/audio/poll deployment needs a maintainer with server access. R34 stays open for complete native auth/network/null/idle-freeze evidence. Full waiting-mode pre-capture/audio-vision alignment, heat/battery/FPS work, broader adaptation/accessibility, cross-device journals and unimplemented cloud modules remain queued. Existing REST-backed social/private-cloud work is reused.

All original48 IDs and R01–R64 remain; R65–R74 extend them. No team PR was merged and no experience build was uploaded by the assistant.

---

## Previous working records

# Next steps — 0.4.15 interaction and profile candidate

Updated 28 November 2026, Beijing time. This is our canonical English working page; team/public handoffs use Chinese. **PR27 is merged.** This candidate builds on the latest team main a6a3f88 and retains the teammate's polls/voting/adoption, bird selector, original-photo gateway, Dongniao fallback, frame recovery and tab motion.

[Chinese team Draft PR30](https://github.com/bird-assistant/bird-assistant/pull/30) · [English changes and native acceptance](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/fix/recognition-acceptance-0.4.7/docs/en/INTERACTION-0.4.15.md) · [Preserved backlog](en/BACKLOG.md)

## Compilation correction — keep version0.4.15

The earlier bulk press-feedback edit corrupted the identify zoom-in button's quoted `>=` binding. DevTools correctly rejected it; the earlier360-test green result missed it. The binding is repaired. Verification now strictly parses all WXML attributes/expressions and invokes bundled WeChat WCC/WCSC: **20 WXML +22 WXSS compile;368 tests pass**. Both new gates reject the reported corrupted fixture. Run `npm ci` to install the pinned compiler development dependency, then setup/verify/Compile below. Keep the existing Qwen-helper terminal running.

The bundled compiler is older official WCC/WCSC, not the current full DevTools project compiler. Full Compile and phone acceptance still apply. R64 tracks the regression and required compiler gates.

## Update the existing Windows client

Continue on **fix/recognition-acceptance-0.4.7**. Private main keeps the English plan while its runtime stays at the older stable checkpoint; do not switch to main for this client. Preserve local changes, AppID, journals, Undo/Redo, drafts and originals.

Run this in the app terminal. Leave the separate bird-assistant-ai-test writing-helper terminal running; it needs no fetch, reinstall, restart or new key for this client revision.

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
    if ($birdChanges) { throw 'Keep local changes before upgrading; nothing was reset.' }
    Invoke-CheckedGit fetch origin fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit switch fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit merge --ff-only origin/fix/recognition-acceptance-0.4.7
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Client dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & node -p "require('./package.json').version"
}
~~~

Expected: **368 passed, 0 failed/skipped; version0.4.15**. Then full Compile/编译 in the existing DevTools project. Setup preserves its AppID. Do not clear storage. No new experience upload was made by the assistant; compile and complete the focused native checks below before uploading.

## What to check next

| Area | Focused native check |
| --- | --- |
| Map buttons | Locate icon becomes a centered spinner in the same slot; cancellation/permission failure recovers. The lower redundant circular refresh is gone; normal viewport reload/error retry remain |
| Journal deck | Tap opens; left/right settles. Less than1s or moving before1s does not arm. Hold still for1s: fog border on that same card, no popup. Short vertical drag returns; side drag cancels; long upward release opens sharing, downward release asks deletion confirmation. Two-finger/background/rotation cancels |
| Sharing | Actual page miniature and three styled choices. All reachable on short screens; tab bar is hidden until close. Album cancellation/denial, close during preparation, local forum draft and actual WeChat sharing preserve the editable original |
| My places/cache | Save/cancel/reopen/remove a real location. Saving does not create a check-in. Clear preview cache, then confirm journal/history/originals/drafts remain and thumbnails rebuild |
| Social/discovery | Centered close, visible plus buttons, each discovery entry, conversations/unread/groups/composer; type a new draft during a pending send. Test the teammate's polls/voting/adoption and notifications with two accounts |
| Devices | Narrow and tall simulator profiles, Pura70Pro+, friend's phone and wide/tablet. Record model, OS, WeChat/base-library, build and actual touch/keyboard/safe-area failures |
| Hosted Qwen | My → Settings → check online writing. This only checks capabilities, sends no photos/text and makes no model call. Expect a deployment message until the maintainer fixes the live404 |

The original ordinary Share/Delete buttons remain available. Gestures never publish or delete during a drag; deletion still confirms. The three-card deck uses cached page bitmaps and loads editable content only for explicit open/share. First migration, cold preview work and actual native frame rate remain separate from the warm proxy.

## Verified source and team integration

Local verification: **368/368 client tests**.66 browser source-layout state/size projections fit at320×568,412×931 and768×1024. The earlier [PR30 CI run](https://github.com/bird-assistant/bird-assistant/actions/runs/46034238942) passed360 tests but missed the compile error; it is superseded by the correction and new mandatory template compiler gate. Those checks do not prove native Compile, gesture feel, native permissions, camera quality or hosted model success.

The source commit is **72100a20017702397c1e79f00be933b60cfc60a4** on the full-source fork's fix/interaction-review-0.4.15 branch. Its root tree matches the tested local tree. All changed paths are inside miniprogram/; backend and the other root entries are preserved. The private candidate imports the complete current client/runtime/tests/scripts, including the teammate's changes since0.4.14, rather than overwriting them with an old package.

In a warm18-journal/100-index-change proxy, no full document/history collection is read. Serialized updates total77,340 bytes versus4,743,817 for the fixed0.4.13 baseline. This is not a native FPS result or a comparison against0.4.14.

## Phone Qwen: deployment remains the blocker
Admin web login and SSH are separate. The credential helper came from the original24 November backend commit and is unchanged by this client revision. It preserves an existing admin password unless `--rotate` is requested or the password file is absent. Retrieved earlier Bird Assistant work records show no credential rotation; they cannot establish the active server's full history. Confirm the exact failed login with the teammate and inspect server logs; do not reset credentials or share secrets in chat to fix client compilation.


Read-only GETs at **00:45:03 Beijing on28 November**: vision200 ready/all3 CUDA model entries ready; species places200/current distance contract; audio404; journal suggestions/capabilities404/404; tripGET405; private map anonymous401. No login, media upload, paid generation or publication was performed.

The current source already registers writing routes and the course proxy includes /api/v1/journal/*. The active hosting/routing path still returns404. A maintainer must update the actual service/proxy checkout and existing secure configuration using the full-source backend/deploy/course/JOURNAL-WRITING.md handoff. First expect unauthenticated suggestions405/capabilities401, then ordinary user-session capabilities200/configured=true, then one explicit user-selected generation. Do not put provider keys in the client, Git or chat.

The Aliyun compatible-mode URL is the Qwen model provider. Phones first call the team HTTPS business server, which needs its own active writing deployment and server-held provider configuration. The running Windows helper is for DevTools only; restarting it does not enable phone writing. Keep its existing .venv and image/ folder intact. Vision readyz200 establishes service health, not successful real identification; test the phone against the teammate's recovery/fallback after native compilation.

## Continued work and ownership

- Us: native regression/visual review, gestures, private/group/poll integration, profile modules, cache behavior, whole-app spacing/accessibility and purposeful motion.
- Maintainer with server access: active hosted writing deployment/routing and audio readiness. Existing REST-backed community/private-cloud features are reused; no unconfigured second cloud platform was introduced.
- R34 stays open: native authentication/network and rejected-null errors need the first complete stack and matching URL/status/device/build evidence. Settings' redacted fault summary is available; do not suppress the errors.
- Full waiting-mode pre-capture, continuous audio/vision alignment, tracking/heat/battery experiments, bundled-media optimization, cross-device journal sync and deeper AI intent/layout/evaluation remain queued.
- Motion now covers press feedback, sheet glide/fade, card resistance/return, mist/bin and the teammate's tab pulse. Continue with native measurements; reduced-motion rules disable decorative movement.

R57–R64 extend all original48 IDs and R01–R56; their acceptance boundaries are in the preserved backlog. No team merge, production deployment or experience upload was performed by the assistant.

---

## Previous working records

# Next steps — 0.4.14 phone-review candidate

Updated 27 November 2026, Beijing time. This is our canonical English working page. Team/public handoffs use Chinese. **PR26 was merged into team main at15:24 Beijing time.** The uploaded0.4.13 stays available for the teammate's reproduction;0.4.14 is a new candidate, not an already-uploaded experience build.

[Candidate changes and native acceptance](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/fix/recognition-acceptance-0.4.7/docs/en/PHONE-REVIEW-0.4.14.md) · [Chinese team Draft PR27](https://github.com/bird-assistant/bird-assistant/pull/27) · [Preserved backlog](en/BACKLOG.md)

## Update the existing Windows project

The candidate branch remains `fix/recognition-acceptance-0.4.7`, so an existing checkout can fast-forward. Main's runtime remains the older stable checkpoint; do not switch to main for this candidate. Keep existing data and the writing-helper terminal. Setup preserves the local AppID.

Run in the app's terminal, not the helper terminal:

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location 'C:\Workspace\bird-assistant\bird-assistant-miniprogram'
    function Invoke-CheckedGit {
        & git @args
        if ($LASTEXITCODE -ne 0) { throw 'Git stopped; inspect the error before continuing.' }
    }
    $changes = & git status --porcelain
    if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect the working tree.' }
    if ($changes) { throw 'Keep and inspect local changes before upgrading; nothing was reset.' }
    Invoke-CheckedGit fetch origin fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit switch fix/recognition-acceptance-0.4.7
    Invoke-CheckedGit merge --ff-only origin/fix/recognition-acceptance-0.4.7
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & node -p "require('./package.json').version"
}
```

Expected: **329 passed, version0.4.14**. Then Compile/编译 in the existing DevTools project with its valid AppID. Do not clear storage. No helper reinstall/key entry/restart is needed while it is already running; its separate `bird-assistant-ai-test` checkout, `.venv` and untracked `image/` stay intact.


GitHub PR27 checks also passed: [client verify](https://github.com/bird-assistant/bird-assistant/actions/runs/45971521297) and [backend plus real CPU dependency compatibility](https://github.com/bird-assistant/bird-assistant/actions/runs/45971521261). These checks do not compile the native WeChat project or call the deployed models.

## Test in small batches

1. Primary original-photo import and cancellation; separate video/audio import. Then native Shanghai Disney selection, stable date/distance choices, per-sighting center/highlight and compact one-result drawer.
2. Heavy journal swiping, actual-page bitmap previews, old dates/name/history recovery, restart and missing-image retry. Existing accepted Undo/Redo and deletion stay regression requirements.
3. Empty/long AI sheets and histories with keyboard/safe area; narrow and tall simulator profiles, then Pura70Pro+ and the friend's phone. Check trip disclosures and dedicated bookmarks. Source/browser projections do not replace native checks.
4. Shutter photo stays in the viewfinder and saves one private observation; rapid shots/background/failed persistence cannot replace a newer card. Reopen from My Observations and retain independent per-target human/model evidence. Record actual1× output dimensions.
5. Ordinary journal Share, optional long-press/up/down gesture, horizontal/cancel paths and denied permissions. Downward action always asks confirmation. Forum export creates a local draft only.
6. Hosted writing after maintainer deployment: normal session capabilities200/configured=true, then one explicit user-chosen photo/text request, preview/apply/Undo. Keep real-service tests separate from local-helper success.

Do not upload another experience version until Compile and the first native smoke batch pass. Keep 0.4.13 fixed for the teammate until their reproduction is recorded.

## Service ownership and blockers

Read-only public probes at16:55:40 Beijing: vision502, audio404, journal suggestions/capabilities404/404, trip GET405, private-map anonymous401 and old distance-order contract. No model request, login, upload, publication or deployment was made by these probes.

- Teammate: active vision process/proxy/model diagnosis for502.
- Maintainer with deployment access: active business writing/router/config and current global map sorting. Trip working does not establish writing deployment. Review the selective team-based backend port and `backend/deploy/course/JOURNAL-WRITING.md`; preserve unrelated backend work.
- Us: client regressions, native adaptation, cache/gesture/capture review, clearer product behavior and bounded AI planning/evaluation.
- R34: native authentication/network and rejected-null render errors remain unresolved. Settings →复制故障摘要 adds categories/code locations if App handlers receive the fault; capture first full stack plus request path/status and device/build context. Do not suppress or conflate with502.

## Design work still open

Waiting mode now has adaptive sampling and at most two useful returned analysis copies. Full pre-capture recording, continuous bird-sound analysis, timestamped audio/vision association, native resource/heat/battery measurements and track stability still need engineering. Original-quality WeChat capture cannot promise Huawei's OEM25MP postprocessing; preserve actual originals and offer system-camera photo import.

AI uses bounded destination/content/layout context and deterministic fit validation. Continue evaluating goal completion, facts, fit/readability and intervention count across the cases in the candidate notes. No paid evaluation was initiated. Private/group chat, multipage PDF/PSD, broader popover/whitespace work and bundled-media optimization remain queued.

Team source commit: `067b08018ab0256a4c06fff59e4031a0dc305970`; private runtime commit: `602becc61c5998eaba6ed5cd49ca6fd5e066384b`. Runtime, tests and scripts match by Git blob hashes. Benchmark reproduction uses the full team-source checkout because its baseline is the team0.4.13 commit.

## New phone-feedback traceability

| ID | Phone-feedback work and current boundary |
| --- | --- |
| R47 / X01 | Remove character-based filter/navigation symbols; existing icons/CSS used. Native visual consistency remains open. |
| R48 / Q05/X02 | Lazy metadata shelf and cached composed-page bitmaps; warm bridge proxy improves. First migration, cache quota and native swipe FPS require phone review. |
| R49 / M01 | Distance/date selection stays selected; loaded-batch ordering and honest old-server warning. Global ordering/pagination requires deployment. |
| R50 / M01 | Native location selection survives hide/show; selected sighting centers and highlights its displayed public region. Native timing/privacy acceptance remains. |
| R51 / Q03 | Hosted writing readiness and writing/config/caption port. Live404 persists; maintainer deployment plus real user generation required. |
| R52 / X01 | Keyboard/safe-area-aware sheets and compact one-result drawer; empty/long projection checks pass. Wider popup/whitespace audit and native profiles remain. |
| R53 / I02 | Original-photo import directly; original-quality shutter request and durable capture. Actual Pura output dimensions and OEM limitations remain. |
| R54 / X01/F01 | Trip disclosures and bookmark cards implemented; test native spacing, long text, open/remove actions. |
| R55 / I01/I02 | Adaptive quick/wait sampling, bounded returned-frame recovery, per-target durable observation review. Full pre-capture ring, live audio/fusion and heat/battery experiments remain. |
| R56 / R34/R46 | Local redacted fault summary, package-only services moved, regression/layout/proxy tools added. Native auth/null root cause and bundled media-size optimization remain open. |

All original48 IDs and R01–R46 remain below/in the backlog. Source implementation, native acceptance and deployed-service acceptance are distinct states.

---

## Previous working records

# Next steps

Updated 27 November 2026, Beijing time. This remains our canonical English working page. Team/public handoffs use Chinese.

**0.4.13 has successfully packaged and uploaded in DevTools.** The user supplied the Upload Successfully screenshot, with a generated source map. Next: test the same experience build on the user's and friend's phones, check simulator layouts, and prepare the next independent client batch while the teammate investigates recognition502. Keep the uploaded0.4.13 code fixed for debugging; this update changes documentation only.

[Team draft PR26 — complete mini-program package](https://github.com/bird-assistant/bird-assistant/pull/26) · [Revision and evidence](en/EXPERIENCE-0.4.13.md) · [Full backlog](en/BACKLOG.md).

## What we do next

| Work | Owner / evidence needed |
| --- | --- |
| Two-phone smoke on the same0.4.13 build | User and friend: record model, OS, WeChat and build. Check journal deck/editor, keyboard with title/body inputs, empty/long AI sheets, forum draft reopening and an explicit journal export/save. No paid generation is required for these checks |
| Simulator layout pass | Narrow320px class, tall/notched phone, another Android profile and tablet/wide window. Check safe areas, bottom tabs, long names, reachable actions and overflow. Retain screenshots only for actual defects |
| Packaging follow-up (R46) | Assistant's source audit found the four flagged modules have their runtime consumers under field/. Plan relocation beneath that subpackage after checking all imports; preserve original media and existing cache keys. Review bundled resource costs separately |
| Recognition502 recovery | Teammate handles service/proxy/upstream diagnosis. Repeat a real selected-photo identification from the same experience build after the repaired endpoint is ready |
| Persistent native logs (R34) | Capture the first complete stack and matching failed URL/status when available. Cause remains open; no automatic equation with recognition502 |
| Deeper AI intent/layout work (R44) | Next design batch maps intent → source/target → content/layout plan → fit/factuality validation → Undoable application, with fewer user interventions. Keep the uploaded build stable |

Start phone checks with one existing journal and one expendable draft. Preserve accepted desktop results. The export/save case still needs native acceptance; permissions/cancellation should keep the editable journal and original photos intact.

### New upload screenshot findings — R46

The code-quality panel shows two Not Pass items: main-package JS used only by subpackages (media-save, trip-advice, trip-history, trip-plan) and the image/audio200K resource warning. The main-package size check shows Pass. These findings did not block this upload and are now tracked for optimization; they are not marked resolved.

The read-only source audit confirms:
- media-save is imported by field/hub; trip-advice, trip-history and trip-plan are consumed by field/trip, with internal/type relationships.
- There are58 source media files totaling523,588 bytes; the largest is assets/map-preview.png at70,208 bytes. This is source-file accounting, not a measurement of the compiled WeChat package or proof of the exact quality-rule threshold.
- No asset, path, runtime behavior, upload or backend was changed by this audit. Bundle optimization needs its own verified change and must not modify user originals.

## Experience upload and remaining console errors

27 November2026, Beijing time: screenshots around15:12–15:13 show version **0.4.13**, **Upload Successfully**, and a generated source map. Native packaging/upload has therefore been demonstrated on the user's Windows DevTools. The user reports that the short checks looked fine; phone compatibility and complete live-service workflows are still unaccepted. The composed journal thumbnail is visibly rendered in the simulator. No runtime version changes in this documentation update.

Chinese description used for this upload:

> 优化手帐AI写作、建议记录、整页预览及弹层自适应，完善草稿与编辑恢复。用于团队联调和真机适配测试，识别服务502待修复。

The teammate will focus on the recognition-service **502**. Continue client/AI/device development and testing alongside that work; verify recognition against the repaired service once available.

**R34 remains open in0.4.13 after multiple revisions.** The user still sees both exact messages, with no observed user-facing effect so far:

~~~
[Render layer error] 鉴权失败：网络请求失败。(env: Windows,mp,2.02.2609250; lib: 3.17.1)
[Render layer error] Uncaught (in promise) null(env: Windows,mp,2.02.2609250; lib: 3.17.1)
~~~

Cause is unconfirmed. Do not mark them fixed or harmless, and do not assume they share the recognition502 root cause. Keep the first full native stack plus the failing request URL/status when available; use that evidence to identify the caller without hiding the errors or clearing user storage.

## Accepted from the latest retest

- Draft creation/modification dates and ordering are good.
- Journal Undo/Redo survives mini-program reload. A new C edit after Undo abandons B; Undo returns to A.
- Journal deletion works, with confirmation. Forum association labels are readable beneath images.
- Journal/forum Qwen generation is working in the user's existing local setup. These results do not establish hosted phone services or every generated statement's factual accuracy.
- Opening journal AI is blank and idle. The empty-prompt Generate screenshot was a local request guard, not a provider generation failure. The new default below addresses that UX.
- The forum history shown is empty for that selected draft. History is scoped to a document/draft and records successful generations after the feature existed; older unstored results cannot be recovered.

## What changes now

1. **Optional journal writing request.** With selected photos, leave it empty and explicitly click Generate to use a short, natural description of visible details. Your own words take priority. Existing selected text can use a conservative polishing default. No generation starts merely by opening a sheet or choosing a destination.
2. **Clear destinations.** New text box adds independent body text; selected text box rewrites that box; page overview rewrites the opening overview. The saved name stays independent. You can switch destination after generation, then inspect the application summary.
3. **Findable records.** The editor has a direct AI建议记录 entry below its action buttons; the AI sheet also keeps its header entry. Loading a record restores a preview without another call or automatic editing.
4. **Content-sized sheets.** Nine existing shared bottom sheets measure their actual content, shrink when short and cap long content with internal scrolling. This includes empty journal/forum records. The wider audit of every popup and page's whitespace stays queued.
5. **Composed journal thumbnails.** The deck shows text, photos, paper and decorations in their actual arrangement, rather than only the first uploaded image. Only the current and nearby pages are projected. Lower deck padding is reduced.
6. **Photo limits explained.** Posts already support nine visuals, including up to three journal snapshots. One AI call still references at most four to match the working gateway. This revision makes those two limits explicit.

## Reference: app-update commands — already completed for this upload

The uploaded0.4.13 already passed this step. Keep these commands for a checkout that still needs updating; no repeat update, helper restart or re-upload is requested now.

Use this in the app terminal. The helper terminal showing Uvicorn on127.0.0.1:18200 continues running its existing command; there is no helper fetch/restart, dependency reinstall, key-entry or preflight repeat for this client-only revision. Setup preserves an existing AppID. Keep journals, drafts and media; do not clear storage.

~~~powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location 'C:\Workspace\bird-assistant\bird-assistant-miniprogram'
    function Run-BirdStep {
        $program = $args[0]
        $arguments = $args[1..($args.Count - 1)]
        & $program @arguments
        if ($LASTEXITCODE -ne 0) { throw "Stopped: $program $arguments" }
    }
    $birdChanges = @(git status --porcelain)
    if ($LASTEXITCODE -ne 0) { throw 'Could not check the repository.' }
    if ($birdChanges.Count) { $birdChanges; throw 'Local changes found; preserve them and share this output.' }
    Run-BirdStep git fetch origin
    Run-BirdStep git switch fix/recognition-acceptance-0.4.7
    Run-BirdStep git pull --ff-only origin fix/recognition-acceptance-0.4.7
    Run-BirdStep npm.cmd run setup
    Run-BirdStep npm.cmd run verify
    Run-BirdStep node -p "require('./package.json').version"
}
~~~

Expected output: **307 passed, 0 failed, version0.4.13**. That means this command has finished; the app terminal can return to PowerShell. Next, click **Compile/编译** in the existing DevTools project. There is no re-import step for your existing project.

The mini-program candidate stays on the branch above. Private main continues to hold this documentation while its runtime remains0.4.6; pulling main is not the app update.

## Reference: pre-upload smoke checklist

The user reports these short checks looked fine, and the native upload succeeded. Retain the checklist as reference; the next round below targets phones and differing viewport/keyboard conditions.

| Check | Action | Expected |
| --- | --- | --- |
| Native compilation | Compile the existing project with its valid local AppID | No WXML/WXSS/TS compile errors; startup says0.4.13 |
| Journal deck | Look at two different works, swipe, open one and return | Preview shows each journal's actual composition; names/content remain intact |
| Records and space | Open AI建议记录 directly from the journal editor; also open the empty forum history | Short content produces a compact sheet; long records scroll beneath the header; closing returns to editing |
| Other shared sheets | Open a short layer/template list, then a longer one where available | Height follows content up to a viewport cap; controls remain reachable |
| Optional one useful AI call | Select one original photo, leave request empty, explicitly Generate | No request before Generate; a returned preview can target a new body box or opening overview. Your request overrides the default when supplied |
| Apply | Inspect the target summary before applying an already available preview | Only the intended destination changes; journal name stays; Undo remains available |

The optional generation uses the user's model allowance. No need to repeat the accepted dates/deletion/restart tests or pay to repeat successful older flows.

## Team handoff

[Chinese setup and debugging handoff appended to PR26](https://github.com/bird-assistant/bird-assistant/pull/26#issuecomment-7212347876) includes the fetch/review-branch commands, correct outer project folder, AppID preservation, current service responsibilities and known console/packaging findings.

The complete client package is published as **Draft PR26**, based on team main31617dbd after the teammate merged PR24. Its123 changed paths are all inside miniprogram/; the other10 root entries, including backend, are preserved. The package tree matches the tested source. No team merge or production deployment was made. The user has now successfully uploaded0.4.13.

The teammate can open PR26 and fetch the branch directly for debugging. In a team checkout, this preserves their main branch and local AppID:

~~~powershell
git fetch https://github.com/NoctisBaguette/bird-assistant.git fix/experience-0.4.13
git switch -c review/experience-0.4.13 FETCH_HEAD
Set-Location miniprogram
npm.cmd ci
npm.cmd run setup
npm.cmd run verify
~~~

Run it from a clean team checkout; preserve any existing local work first. Import the outer miniprogram directory containing package.json and project.config.json. A new clone starts with the tourist AppID template until its developer sets the real project AppID; an existing setup keeps its current AppID.

## Verification and remaining limits

**307 client tests pass**, zero failed/skipped. Structure/routes/config/assets/handlers, WXML tag balance, TypeScript and runtime syntax pass. Eleven new behavior tests cover request defaults, content-sized/async/resized/unloaded sheets, composed thumbnails and the direct records entry. Offline syntax parsing passed20 WXML files,1765 expressions and22 WXSS files, with no duplicate attributes.

CI is green for [team PR26 client](https://github.com/bird-assistant/bird-assistant/actions/runs/45953448353), [exact source client](https://github.com/NoctisBaguette/bird-assistant/actions/runs/45953116995) and [exact source backend](https://github.com/NoctisBaguette/bird-assistant/actions/runs/45953116997). No paid provider calls were made by the assistant.

The automated checks alone did not prove native DevTools compilation. The user's new Upload Successfully/source-map screenshots now demonstrate that the0.4.13 native packaging/upload path completed. The earlier isolated miniprogram-ci metadata failure remains historical evidence about that assistant-side attempt. Phone behavior and live-service functionality still need their own acceptance.

The generic native authentication/null-promise errors remain open under R34. The latest screenshot's application stack identifies the expected empty-request guard, not the cause of the separate native authentication error. Keep the first complete remaining stack and request URL/status with secrets removed. Do not clear journals/drafts to diagnose it.

## Next acceptance stage — device compatibility (X01–X03)

With0.4.13 now uploaded, use available simulator profiles alongside the two-phone checks: narrow/small phone, notched/tall iPhone, Huawei/another Android, tablet/wider window and folding/split-screen sizes where available. Check keyboard/safe areas, tabs and center Identify control, long Chinese/English text, AI sheets/photo labels, journal deck/editor, draft shelf and post preview.

Then test the same experience build on **your phone and your friend's phone**. Record actual model, OS, WeChat and build version; keep screenshots and steps for layout failures. Confirm native permissions/media/camera/microphone, background/reopen persistence and touch behavior on the phones. Simulator layout evidence does not establish those native behaviors.

Phone AI requires the hosted HTTPS service. The running Windows localhost helper supports DevTools only. Recognition, domestic ASR, publication and hosted writing each retain their own service/readiness acceptance; this client handoff does not deploy them.

## Preserved next design work

All original48 backlog IDs and R01–R45 remain. R46 adds the new packaging findings in the [backlog](en/BACKLOG.md).

- **Paper gestures:** upward press/drag opens share choices; downward previews a bin and asks confirmation. Keep ordinary buttons, horizontal deck navigation, cancellation and reduced motion usable. Do not publish or delete during the drag. Prefer PNG for a finished single page, PDF for later multipage export; retain the editable original. Destination availability needs native capability checks.
- **Sharing and messaging:** record post forwarding and journal share destinations; a WeChat post link can be developed independently of private/group chat. Do not claim these channels already work.
- **AI engineering:** infer purpose, scope, target, tone/length and layout constraints; form a bounded plan, validate factual boundaries and actual text/photo fit, then present one Undoable application. Ask only when an ambiguity materially changes the result. Evaluate goal completion and how often the user must intervene, not only prompt style.
- **Space and visual polish:** continue the whole-app audit of minimum/maximum popup heights, whitespace distribution and device layouts beyond the shared sheets changed here.

Multipage books/combined export, optional Doubao artwork, all six More modules, forum audio/video publication/export, outside-community retrieval and cross-device sync remain queued. E1/V1, PNG/album/share and actual hosted/phone-service tests retain their unaccepted status; preserve earlier accepted0.4.9 results.






# Delivery record: 0.4.23 review candidate

29 November 2026 (Beijing). [Team PR #33](https://github.com/bird-assistant/bird-assistant/pull/33) is open as a draft visual review; [private client PR #4](https://github.com/NoctisBaguette/bird-assistant-miniprogram/pull/4) contains the matching client. Team head `d78d8db82880a85c05311a5a2140f4f8c4f5ae28`; private head `0de7e13c03065029b66aabcdd7fe266c6f305579`. Both share runtime tree `80251aede80dfd91dd74a66584ae5b6e37dd0e6d`, scripts tree `0f7abda77cae7bc4613a7fb17b19b798ba4fc039` and tests tree `8a35eaf95c71e8d5b0c7a96e61991688773d08b4`.

The team native-client and vision-backend jobs passed on that exact team head. The private native-client and offline cloud-vault workflows passed on that exact private head. Local verification:501 client tests,28 WXML/31 WXSS,28 focused community tests, full backend Ruff checks,4 offline vault tests,zero audit vulnerabilities and684 source geometry cases. Native WeChat/phone acceptance and the backend author-map deployment remain pending. No experience upload, server deployment, paid inference or CloudBase activation was performed. This main update changes documentation only; the runtime stays on the candidate branch.
