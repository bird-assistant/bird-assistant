# 0.4.47 — private departure precision and actionable trip timing

2 December 2026 (Beijing). Based on team main `e85726dee8db68bc5146a36195a7ae181a0d3cdc`, including the team's selected-bird, multi-target and stale-answer repair.

## What changes

The map handed the adviser a one-decimal coordinate, the adviser's GPS/manual setter rounded again, and the backend used a rounded origin for radius and distance calculations. That could shift a Beijing-area starting point by about seven kilometres. The private origin now survives map handoff, GPS/manual selection, API submission and saved history. Distance/radius calculations use that point. Public bird locations retain their existing coarse precision, and the model's `areaGCJ02` remains rounded to one decimal. Weather-provider coordinates retain the existing coarse treatment.

The page reports native location accuracy when supplied. Selecting a manual/map point clears old GPS-accuracy metadata; legacy saved records remain readable without inventing accuracy they never recorded. Existing historical coordinates cannot regain precision automatically: reselect the departure point to refresh them.

Trip diagnostics now emit request-linked start/finish events for `collect`, `initial_evidence`, tools-enabled `lookup` rounds, `tool` execution, `final`, `repair` and a depleted `deadline`. Model-round events contain the call number, requested budget, elapsed wall time, outcome and mapped error code. Prompts, tool arguments, tool-call IDs, exact departure coordinates, credentials and exception text are excluded. Tool names are allowlisted.

This makes the next failure attributable to a logical stage. It does not yet split DNS/connect/read latency, extend timeouts or establish that the hosted Qwen latency problem is resolved. The existing model-call budgets and grounded-output validation remain in force.

## Validation

- 724 client tests passed; TypeScript and structural checks passed.
- Native WCC compiled 34 WXML files and WCSC compiled 43 WXSS files.
- 4 cloud tests passed; production dependency audit reported zero vulnerabilities.
- Full local backend suite: 566 passed, 53 skipped; coverage 88.03%, above the 80% gate. Local Python is 3.12; team CI separately exercises its pinned Python 3.14 environment.
- Ruff lint and format checks passed. Source release preflight passed; local generated AppID is tourist mode, so device/upload acceptance remains pending.
- Seven added backend cases cover request correlation, lookup/final/repair/deadline attribution, sanitization, radius boundaries and coarse model/public data. Three added client cases cover map handoff, GPS/manual/history precision and legacy history.

No live model request or server deployment was performed during these local checks. The results-layout redesign and unresolved console defects remain separate work.

## Roll out the backend first

The backend owner should deploy the reviewed source as one release, including the team's current trip interface/evidence/harness plus the new `trip_diagnostics.py`. Preserve current credentials, database and Caddy/GPU/audio routes. The existing full community installer replaces proxy configuration; do not rerun it unreviewed merely to install this patch.

The authenticated `GET /api/v1/map/trip-capabilities` must then return both:

```json
{"diagnosticsVersion":1,"privateOriginPrecision":1}
```

Existing `version`, `configured`, `budgetedLookups` and `ranges` remain compatible. These markers establish the deployed diagnostic/precision contract, not a successful model generation. Successful model traces use `trip-cloud-v5`.

After one chosen simulator request, correlate its response `request_id`/`X-Request-ID` with the business journal. For example, the owner can use this read-only command with the actual ID:

```bash
sudo journalctl -u bird-business --since '10 minutes ago' --no-pager -o cat --grep 'req_REPLACE_WITH_THE_ACTUAL_ID'
```

A final-generation timeout stays HTTP 504; the logs will identify `final` and its budget. A successful finalization after an optional lookup timeout records both events. Evidence gathering that exhausts the budget is distinguishable from a model call that timed out.

## Controlled hosted test

Use the WeChat DevTools simulator. Keep the chosen departure point/time/radius fixed and use a fresh consultation. For an actual Qwen-path check, clear selected bird targets and submit:

> 想在附近观鸟两小时，给我简短建议。

Confirm `engine=dashscope` and `trace.calls>0`, or collect the single failed request's response ID and matching stage events. Do not keep toggling VPN as an unchanged retry strategy.

The explicit 黑尾蜡嘴雀 no-records case is a separate target/evidence check. The team's repair can correctly answer it using `engine=public-records` with zero model calls. Such a response does not validate Qwen connectivity. Real text/photo writing and phone recognition/quick/wait compatibility follow after trip diagnosis.

## Windows client update

Use this only after the backend is ready for the precision check. The private runtime branch remains `feat/map-b-round-1`; private main stays documentation only. Preserve user storage and use full Compile in DevTools after updating.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location 'C:\Workspace\bird-assistant\bird-assistant-miniprogram'

    function Invoke-CheckedGit {
        & git @args
        if ($LASTEXITCODE -ne 0) { throw 'Git stopped; inspect the error.' }
    }

    $birdChanges = & git status --porcelain
    if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect the working tree.' }
    if ($birdChanges) { throw 'Preserve local changes first; nothing was reset.' }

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
    if ($LASTEXITCODE -ne 0) { throw 'Inspect the preflight errors.' }
    & node -p "require('./package.json').version"
}
```

Expected version: **0.4.47**. This command prepares a client; it does not deploy the backend or complete phone acceptance.
