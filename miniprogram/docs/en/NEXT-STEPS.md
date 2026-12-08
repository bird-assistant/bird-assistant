# Continue here — 0.4.92 journal AI with chosen context

Functional batch: the page assistant can now use up to three explicitly selected page excerpts and optional fact notes. A send-review step shows the chosen text and settings before networking. Every contextual proposal includes a checked reason and references back to captured input; edits remain limited to selected elements on the current page and one Undo boundary. The existing journal style is retained. Native rendering/touches/FPS, real model quality, hosted activation, merge and Upload remain separate. Local testing has not been requested.

[Delivery R901–R914](../DELIVERY-0.4.92.md) · [Design/contract](../JOURNAL-AI-CONTEXT-0.4.92-DESIGN.md) · [Source review](../VISUAL-INTERACTION-REVIEW-0.4.92.md) · [Actual-source gallery](../design/journal-ai-0.4.92/README.md) · [Verification](../VERIFICATION-0.4.92.json) · [Exact source/current CI](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.92.json) · [Machine state](../WORK-STATE.json) · [Previous plan](../history/NEXT-STEPS-0.4.91.md) · [Original48](../en/BACKLOG.md).

## Checks and source boundaries

Final measured checks are in VERIFICATION-0.4.92.json; exact published source and current-head CI belong in the live main receipt. Local full backend: 952 passed/57 skipped, 88.05% coverage, with 32 new context cases. The context HTTP harness passes eight scenarios per variant (8 capability GETs/6 proposal POSTs; two controlled identities). Provider output is synthetic: the client allows only two loopback journal routes, redirects are refused, and the provider HTTP opener is blocked. No real provider quality or account-device acceptance is inferred.

Private candidate `fix/render-quality-investigation`; frozen target `release/experience-0.4.92-20261208`. Team alias `fix/client-delivery-0.4.92-20261208`; the existing PR58 is carried by `fix/client-delivery-0.4.89-20261207`. Source parents at intake: private d222a3059cff1288e2adf378bcd7e19fe9a4ebfa / team 354b9a043f0966d271c53a81caa6a8caa526fded. Upstream main remains 28fb090aba866d04436de598fde311c7f6f3be43 at intake. Inspect live refs before further updates; preserve old frozen/alias branches and never rewrite a merged review.

Main remains README/root-docs only, with 223 private/67 owned-team non-document blobs retained. Preserve the two editor/font variants, original AppID/config/data, independent portable backups and existing package limits. Most new runtime code stays in the journal subpackage; actual native upload size is still unmeasured. The source-enclosing commit cannot name its own SHA; use the live receipt.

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
| Richer journal AI | **0.4.92:** optional selected-page text references and fact notes, explicit send review, checked per-change reasons/references and current-page-only one-Undo application are implemented. **Continue richer goal/layout assistance and real-provider/native acceptance.** | Real text/vision/ASR quality, mixed English/Chinese, context conflict handling, goal completion/intervention count, native keyboard/Undo/save and quota. Q01–Q04/R44/R480; R901–R914. |
| Journal media | Book soundtrack/concurrent playback and bounded real MP4 compositor/jobs/recovery exist. **Finish hosted/native use and broaden only after measurement.** | Real activation, import/mix/trim-loop/album/background/relaunch, transfer, long/device performance. R409–R410/R681–R690. |
| Fonts, calendar/admin and ticket | **0.4.87:** free fonts and automatic/bundled-only/pinned calendar preferences exist. **Resolve licensed font choice, selected admin scope and useful ticket destination, then build them.** | Font embedding/redistribution rights, actual files, admin decision and ticket destination. No purchase or entitlement is invented. R459/R478/R479. |
| Whole-app polish and acceptance | **0.4.91:** Finder reading/filter/source review and24 reproducibly compacted styles with token preservation checks. **0.4.90:** focused interaction/geometry fixes in three screens,28 regressions and3104 source observations. Retains **0.4.89:** all35 visible screen routes/33 components;654 states per theme/variant,10 controlled windows, scroll/pressed/drag/keyboard/source comparisons and coupled layout/consent fixes. This is source verification. | Native rendering/hit testing/FPS, real map/camera/canvas/keyboard/OS pickers and unusual user documents remain open. R852–R873. |

## Next work order

1. Continue richer journal goal/layout guidance within Q01–Q04/R44, and review the retained media/recovery paths. Evaluate factuality, fit, context conflicts and how much intervention a goal needs; structural citations alone do not verify meaning. The bounded .92 context deliverable is implemented, not all richer AI work.
2. Activate and verify reviewed business/H5 routes when authorized deployment access is available. Use the retained eight-contract readiness report, then record real H5/sync/media/Finder/journal operations and provider receipts. Context support requires editorContextVersion=1 in addition to editorAssistanceVersion=1; old services receive no context POST and are not silently downgraded.
3. Retain the chosen original-project native checkpoint: five tabs/both themes, context selection/send review/references/text fact review/Undo/save/short-window keyboard, Finder return/source flow, notes gestures/autosave, media/export/backup and two-account/device access. Do not infer Compile/Upload from prepared commands.
4. Resolve licensed font rights, administrator scope and useful ticket destination without inventing a purchase, entitlement or product decision. Preserve original48/all R histories and unrelated work. NextR915.

The original48-hour window and the user's roughly24-hour estimate on7 December are historical; no precise revised deadline/current remaining-time claim is supported.

## Prepared original-project update — chosen native checkpoint only

Run only at a chosen local checkpoint. Preserve render-check journals/originals in an independently readable portable backup before switching DevTools projects. Keep the existing AppID/config and data.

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
    $birdRelease = 'release/experience-0.4.92-20261208'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.92') { throw 'Expected 0.4.92; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.92 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

Success: version0.4.92, setup/verify/preflight pass and the existing real AppID remains. Then full Compile and actual upload-package analysis in the ORIGINAL project. The next native batch is the focused context/send/review/Undo/keyboard flow, media decode/export/backup, two-account/device access and actual hosting/provider receipts. Prepared commands are not evidence that these actions occurred.
