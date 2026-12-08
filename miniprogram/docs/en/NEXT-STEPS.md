# Continue here — 0.4.93 writing goals and offline layout comparison

Functional source: optional polish/concise/story/bilingual writing goals with checked paragraph limits and typography preservation; explicit send review and source-linked proposals remain. The assistant also compares current-page photo compositions and optional text lanes entirely on the device, with no HTTP, login or provider dependency. Preview and Apply remain separate, with one Undo/Redo batch. Current journal styling and existing media/originals are retained.

[Delivery R915–R928](../DELIVERY-0.4.93.md) · [Design/contract](../JOURNAL-GOALS-0.4.93-DESIGN.md) · [Source review](../VISUAL-INTERACTION-REVIEW-0.4.93.md) · [Actual-source gallery](../design/journal-goals-0.4.93/README.md) · [Verification](../VERIFICATION-0.4.93.json) · [Exact source/current CI](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.93.json) · [Machine state](../WORK-STATE.json) · [Previous plan](../history/NEXT-STEPS-0.4.92.md) · [Original48](../en/BACKLOG.md).

## Checks and delivery boundaries

Final measured results are recorded in VERIFICATION-0.4.93.json, with exact published commits/current-head CI in the live receipt. New focused coverage:27 client regressions and27 backend goal cases. Real loopback HTTP exercises12 scenarios per variant (12 capability GETs/10 proposal POSTs), plus the retained .92 eight-scenario contract. Synthetic books/provider responses are explicit; the client allows only the two loopback journal routes and refuses redirects, and the real provider opener is blocked. The offline comparison also passes with failed online authentication and makes zero requests.

Private candidate `fix/render-quality-investigation`; frozen target `release/experience-0.4.93-20261208`. Team alias `fix/client-delivery-0.4.93-20261208`; PR58 uses the existing `fix/client-delivery-0.4.89-20261207` carrier. Source parents at intake: private6180837fc8f74f19c81cf022b55474b20b91c78b / team3f29b44f75620b401e7935a839bd94186bda5acf. Upstream main was28fb090aba866d04436de598fde311c7f6f3be43 at intake. Inspect live refs before further updates and never rewrite a merged review or older frozen release.

Main remains README/root-docs only, preserving223 private/67 owned-team non-document blobs. Preserve both font/editor variants, original Windows AppID/config/data, independent portable originals and existing package limits. Source inventories are not actual native upload sizes. Source commits cannot name their own enclosing SHA; use the live main receipt.

Native gestures/keyboard/renderer/FPS, real model quality, hosting, team merge and Upload are separate open evidence. Local testing has not been requested.

## Completion queue — every row remains in scope

| Workstream | Implemented source and next complete deliverable | Evidence still open |
| --- | --- | --- |
| Help and newcomer guide | **0.4.88:** 30 searchable task articles (including editable sync, media studio and encounter review), real entry points and four optional/replayable measured walkthroughs (10 steps). Source/controller coverage complete within this scope. | Native target measurement, map/camera stacking, text scaling, replay/skip, rotation, keyboard and reduced motion. R558–R559; R711–R715. |
| Notes AI and companions | **0.4.82:** selected-text questions, exact excerpt preview/consent, checked source quotations, cancellation and save-as-new-note; matching authenticated business endpoint. **0.4.87:** three companion illustrations, explicit preview/apply, quiet/finite motion and safe position recovery implemented. | Updated hosted business service, real Qwen quality/cost, two-account/device privacy and companion gestures/FPS. No external retrieval or persistent chat history is claimed. R501/R504; R716–R720. |
| Original files and recovery | **0.4.82:** safe journal management-directory repair from validated committed/pending metadata or verified prior repair receipts; byte-preserved metadata archives and interrupted-repair continuation. **0.4.88:** grouped studio/encounter originals, standalone external verification/extraction, durable native-send holds and idempotent empty-only restore. Missing originals cannot be recreated. R831–R851. | Native quota, interrupted rename/relaunch, readers/native send holds, external backups and broader non-journal repair. R645–R661/R691–R700; R721–R725. |
| Interactive books / H5 | **0.4.83 source complete:** external all-page H5 with real images/drawings/audio/video, contents/search/zoom/plain-text access, scoped reader pairing and separately reviewed anonymous web opt-in. **Next: activate and verify the real HTTPS deployment.** | Controlled real HTTP/browser/media/access/revocation checks passed; actual domain/hosting and two-device/native sharing still need receipts. R407–R411/R470; R731–R749. |
| Editable original sync | **0.4.84 source complete within manual per-journal scope:** editable pages/history/original media; independent private revisions, conflicts/forks, account isolation, durable retry/lost-response recovery, copy/guarded update and retained versions. | Update real business service; actual two devices, native file quota/relaunch, media playback, AppID/domains and independent backups. Automatic all-data sync is not claimed. R104/R114; R751–R770. |
| Forum and messages | **0.4.85 source complete within bounded media scope:** three-item studio; multi-clip posts; moderated clip replies; DM/group attachments; live access, sender withdrawal and lost-response receipts. Existing quote/reaction/group/push paths are reused and guarded. Advanced group roles remain separate. | Real service activation/codecs/domains; two real accounts/devices, moderation, native pick/play/background/permissions, actual subscription entitlement/delivery and advanced group product choices. P03–P04/R103/R370–R371/R434; R771–R790. |
| Finder and public geography | **0.4.91:** claim-specific citations and missing per-bird coverage, recent30 webpage mode, retrieval/publication separation, conservative duplicate grouping and focused reading are implemented. Coarse candidate areas, weather, geocoding/manual adoption and account caching are retained. **Next: real-provider evidence quality and locality evaluation.** | Provider receipts, sparse/conflicting/outdated data, actual weather/location and dark Tencent tiles with legitimate style entitlement. R466–R468/R491/R557. |
| Identification | **0.4.86 source-complete bounded encounter review:** four photos/one audio, explicit per-frame targets/association, native-scale corroboration, duplicate/taxonomy guards, bound transports and protected local reports. **Next: independently labelled real-provider/device evaluation.** | Controlled contracts do not prove accuracy, caller identity, calibration or independent evidence. Real accuracy, latency, EXIF direction/box alignment, native quota/pickers/relaunch, thermal/battery and low-end capture remain open. Local reports require an online account scope and separate external backup. S04–S06/R34/R480; R791–R812. |
| Richer journal AI | **0.4.93:** optional polish/concise/story/bilingual goals, checked paragraph budgets/typography, send receipts and offline current-page composition comparison with optional text lanes. Retains .92 chosen context and explained proposals. **Bounded source deliverable implemented.** | Real Qwen meaning/translation/factuality, free-form goal interpretation, context conflicts, fit on real fonts, native keyboard/Undo/save and quota. Q01–Q04/R44/R480; R915–R928. |
| Journal media | Book soundtrack/concurrent playback and bounded real MP4 compositor/jobs/recovery exist. **Finish hosted/native use and broaden only after measurement.** | Real activation, import/mix/trim-loop/album/background/relaunch, transfer, long/device performance. R409–R410/R681–R690. |
| Fonts, calendar/admin and ticket | **0.4.87:** free fonts and automatic/bundled-only/pinned calendar preferences exist. **Resolve licensed font choice, selected admin scope and useful ticket destination, then build them.** | Font embedding/redistribution rights, actual files, admin decision and ticket destination. No purchase or entitlement is invented. R459/R478/R479. |
| Whole-app polish and acceptance | **0.4.93:** assistant goal/layout/help article source review, portrait/square/landscape preview containment and explicit local-state cleanup.  **0.4.91:** Finder reading/filter/source review and24 reproducibly compacted styles with token preservation checks. **0.4.90:** focused interaction/geometry fixes in three screens,28 regressions and3104 source observations. Retains **0.4.89:** all35 visible screen routes/33 components;654 states per theme/variant,10 controlled windows, scroll/pressed/drag/keyboard/source comparisons and coupled layout/consent fixes. This is source verification. | Native rendering/hit testing/FPS, real map/camera/canvas/keyboard/OS pickers and unusual user documents remain open. R852–R873. |

## Next work order

1. Continue the retained media/recovery work and review gaps beyond the already implemented journal/studio/encounter scopes. Keep original bytes and interrupted-write recovery central. Do not relabel earlier source-complete bounded deliverables as unimplemented.
2. Record actual business/H5/provider use when authorized deployment access is available. Retain eight-contract readiness checks; journal goals require editorGoalVersion=1, and explicit references also require editorContextVersion=1. Capability compatibility is not generation quality. Evaluate goal completion/intervention count, factuality, context conflicts and translation with real consented samples; broader free-form intent interpretation remains open.
3. Keep a chosen original-project native checkpoint ready: goals/send/text review, local compositions/body lanes/cancel/Undo/save, square/landscape previews and the updated help article; five tabs/both themes, media/originals/backup, Finder/notes and two-account/device operations. Prepared commands do not imply Compile or Upload.
4. Resolve licensed font rights, administrator scope and ticket destination without inventing purchases, permissions or product choices. Original48/allR history remains. NextR929.

The original48-hour window and the user's roughly24-hour estimate on7 December are historical; no precise revised deadline/current remaining-time claim is supported.

## Prepared original-project update — chosen native checkpoint only

Use at a chosen checkpoint. Before changing DevTools projects, independently export/verify render-check journals and originals. Preserve existing AppID/config/data.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location 'C:\Workspace\bird-assistant\bird-assistant-miniprogram'
    function Bird-Git {
        & git @args
        if ($LASTEXITCODE -ne 0) { throw 'Git failed; keep this checkout and inspect the error.' }
    }
    if (@(Bird-Git status --porcelain).Count -gt 0) { throw 'Local edits exist. Keep them; do not reset or clean.' }
    Bird-Git fetch origin
    $birdRelease = 'release/experience-0.4.93-20261208'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.93') { throw 'Expected 0.4.93; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.93 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

Success: version0.4.93, setup/verify/preflight pass and the original real AppID remains. Then full Compile and native upload-package analysis in the ORIGINAL project. Next native batch: goals/consent/receipts, local comparisons/body lanes/cancel/Undo/save and square/landscape/short-keyboard layouts, followed by original-media/backup and two-account/device/hosting/provider receipts. These actions have not happened merely because commands are prepared.
