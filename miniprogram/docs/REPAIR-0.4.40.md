# 0.4.40 — restore the requested map and journal behavior

The count-only map dock had replaced the accepted photo preview. A flow-positioned drag grip also occupied a column beside the observation heading. This revision restores the earlier photo/information dock and observation rows, keeps the working close buttons, and corrects the specific journal, catalogue, form and notification issues reported after 0.4.39.

This is a focused source checkpoint. Recognition, editor composition, publishing rules, camera modes, model settings, AppID, domain settings and the base-library selection were not redesigned.

| Requested correction | Result |
| --- | --- |
| Map bird-news / observation popups | Restore the photograph, name, full observation date, location/source, locate action, legend and trip entry. The centred grab strip occupies its own area above the heading. Locate keeps the current native zoom and pulses at the row; repeated taps restart it. Date sorting, public/private precision and map ripples remain. |
| Journal fog / caption | A small cloud core and 28 px lower blend replace the oversized bank. Holding without upward travel reveals no fog. Opacity grows with upward travel. The green caption uses the pinned Ma Shan Zheng brush face as a 6 KB transparent image; no runtime font download. The upper fade remains narrow. Existing upright clouds, independent six-bird flock and glow remain. |
| Sharing / deleting motion | Stronger shrink and perspective tilt, with the upper paper edge receding during sharing. The terminal paper fits inside the opaque fog core. Direction cues use the same font size, weight and line height. |
| Two share entries | Button sharing leaves the deck visible behind the sheet. A completed upward swipe keeps it hidden until dismissal. The mounted cover nodes remain available for warm return and resize measurements. |
| Bird catalogue | A scoped layout with one balanced search field, three equal tabs, separated taxonomy groups, consistent family/record spacing and a bounded index rail. Rail jumps leave the heading below the fixed app header; stale earlier selections cannot scroll a later one. Taxonomy/data and species-detail behavior remain. |
| Placeholder / entered-text offset | Normalize 60 native fields across 14 templates. Inputs no longer combine vertical padding with a full-height line. Placeholder font/line metrics inherit the field, and textareas disable native default padding. Surrounding page layouts are retained. Actual phone IME/caret acceptance remains below. |
| Share glyph / ticket | A single original, high-density share glyph replaces the layered CSS arrows. Ticket punches sit at exactly half height; two mask halves avoid the previous left-edge composite seam and keep the background transparent. |
| Messages / notification entry | Elastic indicator for 会话 / 回复与动态. A direct Messages button in the discussion toolbar. A red dot on 我的 combines pending check-in, unread conversations, replies, friend requests and group invitations. Reads coalesce across tab bars, refresh at most once a minute while visible, respect muted/quiet/hidden conversations, and reject late account results. Reading activity acknowledges its local receipt; requests remain pending until handled. |
| Future calendar months | All twelve months have an explicit local background selection and an image-error fallback. They reuse the three bundled scenes; this is not twelve newly sourced photographs. Reused photography keeps its actual capture month and existing attribution. |

## Review evidence

These are current WXML/WXSS projected in Chromium with fictional records and licensed repository fixtures. They do not emulate WeChat's native map, fonts, keyboard, camera or physical fold posture. User screenshots are not published.

- [Restored map dock, observation rows and catalogue](design/visual-0.4.40/map-and-library.jpg)
- [Held / early sharing / terminal sharing / deletion](design/visual-0.4.40/journal-gestures.jpg)
- [Button sharing versus completed swipe sharing](design/visual-0.4.40/share-entry.jpg)
- [Discussion entry, elastic inbox tabs and field placement](design/visual-0.4.40/forms-and-messages.jpg)
- [Ticket punches and December calendar](design/visual-0.4.40/ticket-and-calendar.jpg), [ticket close-up](design/visual-0.4.40/ticket.png), [share glyph in its actual row](design/visual-0.4.40/share-buttons.png)
- Compiled Page-controller replays: [carousel](design/visual-0.4.40/carousel-controller.mp4), [share/cancel](design/visual-0.4.40/share-controller.mp4), [delete/cancel](design/visual-0.4.40/delete-controller.mp4). [Normal replay checks](design/visual-0.4.40/controller-replay.json), [small square checks](design/visual-0.4.40/controller-replay-tiny.json).
- [Light geometry](design/visual-0.4.40/alignment-light.json), [dark geometry](design/visual-0.4.40/alignment-dark.json), [targeted visual checks](design/visual-0.4.40/visual-checks.json).

The share glyph is original vector artwork. The caption uses the already documented, hash-verified [Ma Shan Zheng OFL font](design/visual-0.4.29/fonts/mashan-OFL.txt); [reproduction metadata](design/visual-0.4.40/artwork/caption.json). Cover-photo attribution remains in the existing journal fixture credits and calendar metadata. No font binary is added to the application.

## Validation and limits

- `npm run verify`: **698 passed**, including TypeScript, native template compilation and regression cases for preview scheduling, repeated locate taps, progressive fog, both share entries, inbox motion, rail offsets/late callbacks, all-month assets, coalesced notification reads, mute preferences, partial endpoint failure and account changes.
- Source geometry: **338 light + 338 dark cases**, thirteen representative windows, including 216 × 215, 327 × 327, narrow phones, landscape, unfolded and trifold widths. No outstanding geometry failures in these cases.
- Compiled Page-controller replay: **327 normal + 327 small-square frames**. Native confirmation is simulated and cancelled; no file deletion, share destination, message or paid model call is performed.
- Source/configuration preflight passes. Raw source inventory is not the actual native upload-package size; main remains close to its limit, so the real DevTools package analysis is an explicit next gate.
- Backend source was not changed in this follow-up. The 0.4.39 reply-photo/group-event deployment remains pending. Current exact-head GitHub checks must be read from [team draft PR #39](https://github.com/bird-assistant/bird-assistant/pull/39).

The Windows canary render-layer null rejection, Tencent authentication/network failure and reported whole-app freeze remain open native acceptance items. This visual follow-up does not prove their cause or claim they disappeared. Preserve the existing AppID, base-library choice, configuration, drafts and originals.

## What remains, in order

The current English [NEXT-STEPS](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md) retains the complete previous history. The remaining work is not another visual rewrite:

| Priority / area | Existing implementation | Remaining evidence or work |
| --- | --- | --- |
| P0 — native compatibility | Native template/compiler gates, adaptive layouts and operation diagnostics exist. | Exact-version Windows Compile, actual package size, the two render errors, real-phone keyboard/caret, camera/audio, export/share, background return and fold/resize. A browser layout pass cannot close these. |
| P0 — hosted parity | Reply photos/group events and account check-in exist in source; local check-in fallback is usable. | Maintainer deployment and authenticated end-to-end checks. Confirm hosted writing capabilities separately; localhost writing is not phone deployment. |
| P1 — capture/session engineering | Bounded capture buffers, live sampling, recovery frames, cancellation and deadlines exist. | Exercise session ownership across quick/wait, photo/audio/video, tab changes, interrupted native callbacks and late socket results. Finish remaining legacy readiness/native adapters, using operation traces rather than hiding global errors. |
| P1 — cache/sync/performance | Durable journal covers, protected originals, bounded avatar/cover cache and identity coalescing exist. | Measure cold/warm requests, decoding, memory and bridge work on the phone; low-storage recovery, account changes, remote invalidation, sync conflict/retry and actual package headroom. |
| P1 — recognition acceptance | Live candidates, confidence/unknown states, batch review and captured originals exist. | Real media/model/service acceptance for quick/wait and photo/audio/video, uncertain candidates, retries and saved-result continuity. UI polish does not establish recognition quality. |
| P2 — Qwen content engineering | Plain-language/no-invention rules, structured results, selected-photo scope, preview and user adoption already exist. | A versioned bilingual evaluation set for factual grounding, natural style, titles/captions, prompt leakage, mixed speech, retries and content preservation. Tune prompts against that set after hosted readiness is established. |
| Later — ticket / monthly curation | Ticket geometry and all-month background coverage are corrected. | Consider tap-through statistics and restrained paper motion; curate twelve distinct licensed monthly photos within package/cache limits. Neither is silently added in this pass. |

## Windows / WeChat update

Keep the writing helper on `127.0.0.1:18200` running in its other terminal. Run in PowerShell; this stops on local changes and only fast-forwards.

```powershell
& {
 $ErrorActionPreference='Stop'
 Set-Location 'C:\Workspace\bird-assistant\bird-assistant-miniprogram'
 function Invoke-CheckedGit {
  & git @args
  if($LASTEXITCODE -ne 0){throw 'Git stopped; inspect the error before continuing.'}
 }
 $birdChanges=& git status --porcelain
 if($LASTEXITCODE -ne 0){throw 'Cannot inspect the working tree.'}
 if($birdChanges){throw 'Preserve local changes before upgrading; nothing was reset.'}
 Invoke-CheckedGit fetch origin feat/map-b-round-1
 & git show-ref --verify --quiet refs/heads/feat/map-b-round-1
 if($LASTEXITCODE -eq 0){Invoke-CheckedGit switch feat/map-b-round-1}
 else{Invoke-CheckedGit switch --track -c feat/map-b-round-1 origin/feat/map-b-round-1}
 Invoke-CheckedGit merge --ff-only origin/feat/map-b-round-1
 & npm.cmd ci
 if($LASTEXITCODE -ne 0){throw 'Dependency installation stopped.'}
 & npm.cmd run setup
 if($LASTEXITCODE -ne 0){throw 'Setup stopped.'}
 & npm.cmd run verify
 if($LASTEXITCODE -ne 0){throw 'Verification stopped.'}
 & npm.cmd run preflight
 if($LASTEXITCODE -ne 0){throw 'Inspect the preflight errors.'}
 & node -p "require('./package.json').version"
}
```

Expected version **0.4.40**, then a full DevTools Compile. This update does not require clearing user storage or replacing original photos.
