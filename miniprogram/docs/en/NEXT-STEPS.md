# Continue here — 0.4.94 clearer creative/media/recovery flows

The first three flows of the wider aesthetic pass are implemented: journal assistant, media workbench and grouped original backup/recovery. They retain the existing botanical palette while adding restrained gradients, translucent surfaces, subtle depth and clearer hierarchy. Supporting details expand explicitly. The assistant shows a bounded local paper preview, keeps text consent visible, and presents the proposed page before item review. Original-file backup now separates backup/restore/saved copies; a generated copy can be byte-verified and previewed directly, without restoring or asserting external delivery. The media workbench retains separate preparation/consent/send and exposes each original's controls/copy on request.

[Delivery R929–R944](../DELIVERY-0.4.94.md) · [Design and boundaries](../MATERIAL-FLOWS-0.4.94-DESIGN.md) · [Source review](../VISUAL-INTERACTION-REVIEW-0.4.94.md) · [Concept and actual-source gallery](../design/material-flows-0.4.94/README.md) · [Verification](../VERIFICATION-0.4.94.json) · [Exact source/current CI](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/PUBLICATION-0.4.94.json) · [Machine state](../WORK-STATE.json) · [Previous plan](../history/NEXT-STEPS-0.4.93.md) · [Original48](../en/BACKLOG.md).

## Checks and delivery boundaries

Final measured results are in VERIFICATION-0.4.94.json; the live receipt identifies the exact source and current-head CI. New client regressions cover presentation-only changes without implicit sending, bounded thumbnails, unchanged Undo, stable media details, local-copy hash/metadata failures, account rechecks/redaction, active send holds, cancellation and late completions. A local readback is not external backup verification, an import or a guarantee that a file can never change later. Restoration and sharing retain their own checks. No backup-format change or backend migration is introduced.

Haptics request only light feedback on accepted selections or explicit completed actions, with a450ms rate limit and silent unsupported-hardware handling. No stronger fallback, continuous vibration, automatic model request, native blur or per-frame bridge work is added. CSS reduced motion is tested separately from native touch/keyboard/haptic feel/FPS.

Private candidate `fix/render-quality-investigation`; frozen target `release/experience-0.4.94-20261208`. Team alias `fix/client-delivery-0.4.94-20261208`; PR58 retains carrier `fix/client-delivery-0.4.89-20261207`. Source parents: private db8fc8db79b792a62d6309199bc8170e674df3d7 / team bf9e86153fcc920c3c6917ab3592a808b718772f. Upstream main at intake:28fb090aba866d04436de598fde311c7f6f3be43. Inspect live heads before another revision; preserve real ancestry and older frozen versions.

Main remains README/root-docs only, preserving223 private/67 owned-team non-document blobs. Preserve font/editor variants, AppID/config/data, independent portable originals and package gates. Raw source inventories are not native upload sizes. Real models, hosting, native acceptance, team merge and Upload remain separate. Local testing has not been requested. This is an initial three-flow material/density pass, not completion of whole-app polish or the remaining functional queue.

## Completion queue — every row remains in scope

| Workstream | Implemented source and next complete deliverable | Evidence still open |
| --- | --- | --- |
| Help and newcomer guide | **0.4.88:** 30 searchable task articles (including editable sync, media studio and encounter review), real entry points and four optional/replayable measured walkthroughs (10 steps). Source/controller coverage complete within this scope. | Native target measurement, map/camera stacking, text scaling, replay/skip, rotation, keyboard and reduced motion. R558–R559; R711–R715. |
| Notes AI and companions | **0.4.82:** selected-text questions, exact excerpt preview/consent, checked source quotations, cancellation and save-as-new-note; matching authenticated business endpoint. **0.4.87:** three companion illustrations, explicit preview/apply, quiet/finite motion and safe position recovery implemented. | Updated hosted business service, real Qwen quality/cost, two-account/device privacy and companion gestures/FPS. No external retrieval or persistent chat history is claimed. R501/R504; R716–R720. |
| Original files and recovery | **0.4.82:** safe journal management-directory repair from validated committed/pending metadata or verified prior repair receipts; byte-preserved metadata archives and interrupted-repair continuation. **0.4.88:** grouped studio/encounter originals, standalone external verification/extraction, durable native-send holds and idempotent empty-only restore. **0.4.94:** backup/restore/saved-copy tasks and direct byte-verified local-copy preview; no restore or external-delivery claim from readback. Missing originals cannot be recreated. R831–R851. | Native quota, interrupted rename/relaunch, readers/native send holds, external backups and broader non-journal repair. R645–R661/R691–R700; R721–R725. |
| Interactive books / H5 | **0.4.83 source complete:** external all-page H5 with real images/drawings/audio/video, contents/search/zoom/plain-text access, scoped reader pairing and separately reviewed anonymous web opt-in. **Next: activate and verify the real HTTPS deployment.** | Controlled real HTTP/browser/media/access/revocation checks passed; actual domain/hosting and two-device/native sharing still need receipts. R407–R411/R470; R731–R749. |
| Editable original sync | **0.4.84 source complete within manual per-journal scope:** editable pages/history/original media; independent private revisions, conflicts/forks, account isolation, durable retry/lost-response recovery, copy/guarded update and retained versions. | Update real business service; actual two devices, native file quota/relaunch, media playback, AppID/domains and independent backups. Automatic all-data sync is not claimed. R104/R114; R751–R770. |
| Forum and messages | **0.4.94:** clearer original/copy/send stages, stable per-original detail disclosure and a discoverable grouped-backup entry. **0.4.85 source complete within bounded media scope:** three-item studio; multi-clip posts; moderated clip replies; DM/group attachments; live access, sender withdrawal and lost-response receipts. Existing quote/reaction/group/push paths are reused and guarded. Advanced group roles remain separate. | Real service activation/codecs/domains; two real accounts/devices, moderation, native pick/play/background/permissions, actual subscription entitlement/delivery and advanced group product choices. P03–P04/R103/R370–R371/R434; R771–R790. |
| Finder and public geography | **0.4.91:** claim-specific citations and missing per-bird coverage, recent30 webpage mode, retrieval/publication separation, conservative duplicate grouping and focused reading are implemented. Coarse candidate areas, weather, geocoding/manual adoption and account caching are retained. **Next: real-provider evidence quality and locality evaluation.** | Provider receipts, sparse/conflicting/outdated data, actual weather/location and dark Tencent tiles with legitimate style entitlement. R466–R468/R491/R557. |
| Identification | **0.4.86 source-complete bounded encounter review:** four photos/one audio, explicit per-frame targets/association, native-scale corroboration, duplicate/taxonomy guards, bound transports and protected local reports. **Next: independently labelled real-provider/device evaluation.** | Controlled contracts do not prove accuracy, caller identity, calibration or independent evidence. Real accuracy, latency, EXIF direction/box alignment, native quota/pickers/relaunch, thermal/battery and low-end capture remain open. Local reports require an online account scope and separate external backup. S04–S06/R34/R480; R791–R812. |
| Richer journal AI | **0.4.94:** scoped layered materials, collapsed scope/goal/context, bounded local thumbnail and preview-first review. **0.4.93:** optional polish/concise/story/bilingual goals, checked paragraph budgets/typography, send receipts and offline current-page composition comparison with optional text lanes. Retains .92 chosen context and explained proposals. **Bounded source deliverable implemented.** | Real Qwen meaning/translation/factuality, free-form goal interpretation, context conflicts, fit on real fonts, native keyboard/Undo/save and quota. Q01–Q04/R44/R480; R915–R928. |
| Journal media | Book soundtrack/concurrent playback and bounded real MP4 compositor/jobs/recovery exist. **Finish hosted/native use and broaden only after measurement.** | Real activation, import/mix/trim-loop/album/background/relaunch, transfer, long/device performance. R409–R410/R681–R690. |
| Fonts, calendar/admin and ticket | **0.4.87:** free fonts and automatic/bundled-only/pinned calendar preferences exist. **Resolve licensed font choice, selected admin scope and useful ticket destination, then build them.** | Font embedding/redistribution rights, actual files, admin decision and ticket destination. No purchase or entitlement is invented. R459/R478/R479. |
| Whole-app polish and acceptance | **0.4.94:** first three flows in the wider aesthetic pass: journal assistant, media workbench and grouped originals. Updated help, reference-versus-source comparison and reduced-motion/press checks. Other pages still require work. **0.4.93:** assistant goal/layout/help article source review, portrait/square/landscape preview containment and explicit local-state cleanup.  **0.4.91:** Finder reading/filter/source review and24 reproducibly compacted styles with token preservation checks. **0.4.90:** focused interaction/geometry fixes in three screens,28 regressions and3104 source observations. Retains **0.4.89:** all35 visible screen routes/33 components;654 states per theme/variant,10 controlled windows, scroll/pressed/drag/keyboard/source comparisons and coupled layout/consent fixes. This is source verification. | Native rendering/hit testing/FPS, real map/camera/canvas/keyboard/OS pickers and unusual user documents remain open. R852–R873. |

## Next work order

1. Continue the wider aesthetic/density review in the remaining weaker routes, using the journal deck, map, calendar and this reference/source comparison as style anchors. Keep testing actual source, interaction state, long text, narrow windows and both themes. Finish functional gaps alongside this; do not turn the remaining queue into a polish-only project.
2. Continue original/media recovery beyond the existing bounded journal/studio/encounter scopes. Keep raw bytes, interrupted writes, actual quotas, reader/send holds and independent external verification central; local-copy preview does not close broader repair work.
3. Record actual authorized business/H5/provider operations. Journal goals need editorGoalVersion=1 and selected references also need editorContextVersion=1. Evaluate factuality, translation, context conflicts, goal completion and intervention count with real consented samples. Capability/CPU/source checks do not prove model quality.
4. Keep a chosen original-project native checkpoint ready: goals/disclosures/send/review, local compositions and square/wide paper; media originals/copies/send; backup tasks/readback/corruption/cancel/holds/restore; both themes, keyboard, haptic feel, reduced motion and external backup. Font rights, administrator scope and ticket destination still need real decisions. NextR945; original48/allR remain.

The48-hour window and the user's roughly24-hour estimate on7 December are historical; no precise current remaining-time claim is supported.

## Prepared original-project update — chosen native checkpoint only

Before changing DevTools projects, independently export and verify the render-check journals/originals. Preserve the original AppID/config/data. Command preparation does not imply Compile or Upload.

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
    $birdRelease = 'release/experience-0.4.94-20261208'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.94') { throw 'Expected 0.4.94; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.94 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

Success: version0.4.94, setup/verify/preflight pass and the original real AppID remains. Then full Compile and actual upload-package analysis in the ORIGINAL Windows project. Next native batch: the three updated flows, privacy/byte-preservation/Undo and narrow keyboard/gestures/haptics, then five tabs, backups and real two-account/device/provider/hosting receipts. These actions have not happened merely because commands are prepared.
