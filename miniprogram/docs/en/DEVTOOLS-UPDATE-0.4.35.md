# 0.4.35 — update DevTools and verify the experience candidate

30 November 2026 (Beijing). Continue using the existing Windows checkout and personal `feat/map-b-round-1`. The runtime remains **0.4.35**; this follow-up adds release tooling and clearer instructions. Approximately 90% remains a visual estimate, not a stopping rule. Useful visual fixes continue alongside native/service integration.

The team changes are pushed through [draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36); they are **not merged into team main**. Personal runtime review remains in [draft PR #5](https://github.com/NoctisBaguette/bird-assistant-miniprogram/pull/5). Personal main holds English plans/evidence.

## Update the existing Windows checkout

Paste the complete block into a second PowerShell window. Keep the localhost writing helper running. Existing AppID, DevTools preferences, journals, drafts, original files and local services are preserved. The block stops when local work or a non-fast-forward branch needs attention.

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

Expected: **0.4.35**, **627 client tests**, **33 WXML / 37 WXSS**. These source checks do not upload an experience version. If the checkout is elsewhere, change only `Set-Location` to the existing project directory.

In WeChat DevTools, use the same project and run a full **Compile**. Check startup version 0.4.35, the registered AppID and legal request/upload/socket domains. Use DevTools' code/package analysis to check the actual upload size. Then preview on the intended phone and upload the experience version through the usual DevTools flow when ready. No AppID replacement, storage clear, helper restart or automatic upload is part of the command.

## Read-only release preflight

`npm run preflight` checks package/lockfile/startup version agreement, the local project root/type, whether an AppID is configured, effective local domain-check settings, route count and source inventory. It reads selected settings without printing their values or rewriting files. It does not replace `npm run verify`.

```powershell
npm.cmd run preflight -- --remote
```

The optional remote check makes exactly three unauthenticated public GET requests: vision readiness, community capabilities and journal capabilities. It does not log in, read account data, call a model, transcribe, send messages, upload media or change the server. A 401/403 is reported as requiring authenticated acceptance; a 404 is reported as an unavailable route. Network failures remain unverified from that machine rather than proving a server outage. The JSON form is `node scripts/release-preflight.mjs --remote --json`.

Exit **0** means no source errors or detected public blockers; native/authenticated gates remain pending. Exit **1** means local source/configuration errors. Exit **2** means an optional public capability check is blocked. The remote check is deliberately outside the Windows update block so a service mismatch does not prevent compiling the client.

## Current evidence and next work

| Check | Observed result / meaning |
| --- | --- |
| Full client verification | 627 tests pass; all 33 WXML / 37 WXSS compile |
| Runtime / visual source | Unchanged from the accepted 0.4.35 review; previous window evidence remains a baseline, not a new phone test |
| Raw main / field source | 2,252,869 / 568,281 bytes; directory bytes before native compilation, minification and packOptions; **not final upload size** |
| Vision readiness, 10:58 Beijing | HTTP 200, ready |
| Community capabilities, same check | HTTP 200, older contract: missing `dailyCheckIn`, `groupMessagePreview`, `groupAvatars` |
| Journal capabilities, same check | HTTP 404 at the public entry |
| Native upload/package, phone and authenticated operation | Pending; require the running service revision that contains the current contracts |

The checked-in client and business-service changes are available in the team draft PR. The public responses establish a contract mismatch at the checked entrance; they do not identify whether the active service revision, routing or another layer is responsible. An authenticated check of the running revision/proxy is the next server-side step. The existing [writing maintainer handoff](https://github.com/NoctisBaguette/bird-assistant/blob/feat/journal-visual-0.4.27/backend/deploy/course/JOURNAL-WRITING.md) records the expected routes. No provider key needs to be placed in the client or pasted into chat.

For the phone checkpoint, prioritize growing input/keyboard spacing, hold/left/right microphone actions, contained settings scroll, square crop/export, night contrast and a retained draft after background/resize. Dual screens use half/half where appropriate; trifolds use the existing third/two-thirds or three-pane hierarchy. Retain one journal share/delete cancellation check. Fix any failure found there while beginning the [capture-session ownership/cancellation work](CAPTURE-SESSION-PLAN-0.4.32.md). Full quick/wait behavior, scheduling, evidence alignment and cross-device synchronization remain engineering work rather than visual completion claims.

Messages, groups, forum and in-app forwarding currently use the HTTPS business service. Phone Qwen writing/transcription also pass through that service; the localhost helper is a separate DevTools-only runtime. CloudBase saved-place backup stays disabled and is not an automatic messaging fallback. Its later activation and full journal/media synchronization require their own account/ownership contract and validation.

Local preflight and dated public results are recorded in [the validation file](../design/visual-0.4.35/release-preflight-validation.json). That file describes this workspace's placeholder AppID, not the user's local AppID. No deployment, merge, real message/model request or experience upload was performed.
