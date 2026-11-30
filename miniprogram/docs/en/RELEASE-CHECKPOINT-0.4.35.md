# 0.4.35 — progress and the next experience candidate

**30 November follow-up:** The [current Windows/DevTools update block and release preflight](DEVTOOLS-UPDATE-0.4.35.md) are now prominent in the plan. Release-tooling verification is **627 tests / 33 WXML / 37 WXSS**; app source and previous visual evidence are unchanged.90% remains an estimate, not a cap.

30 November 2026 (Beijing). This records source readiness, not a claim that a new experience version is already online.

| Progress measure | Current meaning |
| --- | --- |
| Main-tab visual coverage | **5/5**: Home, Journal, Identify, Discussion, Profile |
| Routed page shells | **14/14** now use the current treatment, including the formerly plain map picker |
| Overall visual polish | **Approximately 90%**, an engineering estimate; remaining native/font/Canvas/export and edge-state refinements prevent calling it finished |
| Full product engineering | No honest single percentage: full quick/wait identification, hosted-service acceptance and coordinated prototype integration are still open |
| Next action | Prepare the 0.4.35 DevTools/phone checkpoint from the existing feature branch; keep both review PRs as drafts until that evidence is accepted |

## Current acceptance focus

First accept the final messaging/crop/glass/night pass. Check real microphone hold/release/left/right cancellation, native text insertion and unchanged-draft send protection, last-message spacing while the keyboard/input grows, compact sheet scroll isolation and resize. Check system theme changes, icon/text contrast, readable glass without blur, original journal/export colours and motion reduction. Then complete the existing six gates below before experience upload.

At09:21 Beijing on30November, a read-only public check returned vision readiness200 with GPU models ready and community capabilities200, while the two journal writing paths returned404. This establishes responding services and unavailable public writing paths at that time, not a whole-server outage or bad Qwen key. Locate the active business revision/proxy using the existing [maintainer handoff](https://github.com/NoctisBaguette/bird-assistant/blob/feat/journal-visual-0.4.27/backend/deploy/course/JOURNAL-WRITING.md). No inference was requested.

Current messages/groups/forum/forwarding and phone Qwen requests use the HTTPS business service. CloudBase saved-place backup remains disabled with an empty client environment ID; it is independent but not full media/journal synchronization. The older cloud gateway is a server-dependent proxy. Selecting a future CloudBase scope does not require changing the current messaging authority in this visual checkpoint.

## Route inventory

| Route | Current visual scope |
| --- | --- |
| `pages/home` | Full map, search/filter, observation/bird inspectors and trip entry |
| `pages/journal` | Accepted E deck/gestures, material/style flow, editor, tools and sharing |
| `pages/identify` | Transparent capture controls, import, photo/audio/combined review, candidates and saved results |
| `pages/community` | Feed filters/cards, draft entry and writing assistance |
| `pages/profile` | Photo profile, albums, calendar/check-in, settings and saved places |
| `field/hub` | Publication, post/reply, bird glossary, external discovery and existing growth views |
| `field/picker` | Measured map window, selected point, locate and confirm/recovery controls |
| `field/social` | Account/privacy, friends/remarks, requests, groups, conversations, forwarding and settings |
| `field/studio` | Homepage layout, cover focus, tags, works, preview and save/cancel |
| `field/compare` | Candidate/reference comparison and choice |
| `field/trip` | Trip setup, advice, date/place controls and history |
| `field/notes` | Notes, editor and trash |
| `field/backup` | Local originals export/import with protected data rules |
| `field/cloud-vault` | Current account's private collection-copy states |

Route coverage does not imply that every state has user approval, every API is deployed or every native interaction has been exercised. Actual boards and compatibility evidence are in [the visual checkpoint](VISUAL-0.4.35.md).

## Six release gates

| Gate | Evidence / remaining action |
| --- | --- |
| 1. Client source checks | TypeScript, bundled WCC/WCSC, structure/assets and behavioral tests; final counts in [validation](../design/visual-0.4.35/validation.json) |
| 2. Backend checks | Owner/media/version and membership tests, check-in/speech/community/session regressions and targeted Ruff checks |
| 3. Hosted CI | Read the jobs on the exact final head of [team PR #36](https://github.com/bird-assistant/bird-assistant/pull/36/checks); source publication is not a deployment |
| 4. Native DevTools package | Still pending for this candidate: full Compile, AppID preservation, current native package-size check and startup showing0.4.35 |
| 5. Phone smoke | Still pending: target phones and available fold/resize scenarios; keyboard, microphone/album permissions, scrolling, crop/export, share dismissal, foreground/background and persistent drafts |
| 6. Matching hosted APIs | Still pending: the running business revision, normal authenticated capabilities and one explicitly chosen real transcription/check-in/avatar flow |

Gates1–3 are source/CI evidence. Gates4–6 are separate acceptance work. Do not convert a window-profile count into a tested-phone count or treat a health/configuration response as a completed model call.

For a short phone smoke, check the GC/DM scroll/collapse first, grow a draft through the five-line limit, cancel a group crop, then verify one intended save on the matching backend. Try a calendar day and a count-only share. Retain one journal share/bin cancellation check because those accepted interactions must survive the new build. Verify the Identify camera/microphone/import entry and a resize/background-return with unsent text. This is a targeted checkpoint, not a request to repeat all historical acceptance work.

## Backend handoff for the teammate

Use the business-service changes in the existing team review branch, including the earlier reply likes/pins, Qwen writing/ASR, check-ins and current group-avatar additions. The existing database gains additive tables; no UID/experience migration from unmerged PR #35 is included. Provider credentials remain server-side. No new key is required in the mini-program.

Start with non-inference configuration checks through the normal authenticated gateway. The community capabilities should include `dailyCheckIn`, `groupMessagePreview`, `groupAvatars`; journal capabilities should accurately report `asrEnabled`. Then test an explicitly chosen clip through the app's Transcribe action. That establishes actual model entitlement and network behavior; a configured flag alone does not. The Windows localhost helper is unchanged and remains a different runtime from the phone's hosted business gateway.

Native group-photo crop/Canvas output, invitation/leave privacy, version conflict, daily duplicate check-in and reply controls should be accepted on that same deployed revision. Existing account IDs, journals, media and drafts must remain. Deployment, merge and experience upload are later user/team actions; none was performed by this checkpoint.

## After that checkpoint

Fix failures found on the actual phones before adding more visual scope. Then prioritize the full [quick/wait capture-session plan](CAPTURE-SESSION-PLAN-0.4.32.md), native font/Canvas/export validation, coordinated profile-prototype contracts and the remaining monthly photo selections. Awards and questionnaires remain undecided rather than being silently added.
