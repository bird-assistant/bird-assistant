# 0.4.33 — denser conversations, speech input and daily activity

30 November 2026 (Beijing). Review code remains on personal `feat/map-b-round-1` and [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). Personal main holds English plans and review evidence. This follows the accepted profile direction from 0.4.32.

## Actual screens

The selected [messaging concept](../design/visual-0.4.33/messaging-concept.png) uses compact rows, darker forest ink, red unread counts and clearer incoming/outgoing contrast. It is generated reference artwork with fictional content; its navigation and invented values are not runtime contracts. The following boards render the real compiled controllers, WXML and WXSS with explicitly fictional review data. They are source projections, not real accounts or native-device screenshots. Existing [fixture photo credits](../design/journal-0.4.27/fixtures/credits.json) remain.

| Source preview | What changed |
| --- | --- |
| [Conversations, requests and groups](../design/visual-0.4.33/messaging-board.png) | Groups first, consistent avatar/name/preview anatomy, top-right time, red unread counts, compact invitations and stronger chat bubbles |
| [Filters and voice input](../design/visual-0.4.33/voice-and-filters-board.png) | Friends/non-friends, explicit relationship label, editable speech preview and separate message input |
| [Calendar, check-in, settings and places](../design/visual-0.4.33/profile-tools-board.png) | Real observation days, separate account check-ins, grouped settings rows, compact saved-place rows |
| [Empty and recovery states](../design/visual-0.4.33/recovery-board.png) | Retained lists after refresh failure, empty conversations, unavailable check-in service and an audio observation |
| [Short windows](../design/visual-0.4.33/short-window-board.png) | GC/DM switcher, reachable speech text/insert action and scrolling group settings at 327 × 327 |

![Implemented conversation screens](../design/visual-0.4.33/messaging-board.png)

![Calendar and personal tools](../design/visual-0.4.33/profile-tools-board.png)

## Conversation behavior

Rows use a 42px avatar, one name row and one ellipsized preview row, with a compact trailing timestamp. Unread conversations strengthen the name/preview and use red counters. Read or muted rows do not invent unread activity. Times are derived from actual message timestamps in Beijing time: today, yesterday, a date/time in the current year, or a full date in another year. Old servers without last-message fields show a neutral group description and omit unknown times.

Groups come before DMs. In an ordinary tall phone window each section has its own native `scroll-view`. The group section can collapse; the two scroll positions and the DM filter remain independent. A short narrow window uses a GC/DM selector so one list has the available height. The wide conversation sidebar also has separate group and DM scroll owners. Long-pressing a DM retains local hide/restore options without adding another action row under every conversation.

The DM filters are All / Friends / Non-friends, based on current relationship data. Unknown relationship data on an older server is not guessed to be non-friend. These filters do not change who may message whom. Friend requests and group invitations use identity information above a separate, spaced action row. Creating a group opens an explicit compact form; it is no longer a permanent input above the list.

The team backend now supplies actual last group messages and member counts. Preview visibility uses the same block rules as history and the viewer's join time; an invited account receives no group-message preview. Private inbox rows include the real sender, card metadata and relationship. Existing hide, quiet, pin, draft, card, permission, account-change and late-response guards remain.

## Available-window layout

The policy uses measured app-window dimensions after shared header chrome. It does not identify a physical hinge or infer a phone model.

| Available content window | Inbox and active conversation |
| --- | --- |
| Under 760px wide, or under 380px tall | One column; chat messages scroll above their input/tool dock |
| Narrow and under 460px tall | Inbox GC/DM selector with independent preserved scroll positions |
| 760–999px wide and at least 380px tall | **Half/half** list and thread; the standalone inbox places groups on the left and DMs on the right in equal panes |
| At least 1000px wide and 380px tall | **One-third/two-thirds** list and thread; standalone inbox gives groups the left third and DMs the right two-thirds |
| Bottom safe-area inset | Measured inset pads the input dock and inbox lists; it is included in the source stress cases |

[Equal chat panes](../design/visual-0.4.33/chat-dual-half.png) · [Wide group thread](../design/visual-0.4.33/group-trifold-thirds.png) · [Equal inbox panes](../design/visual-0.4.33/inbox-dual-half.png) · [Wide inbox](../design/visual-0.4.33/inbox-trifold-thirds.png) · [Group speech input](../design/visual-0.4.33/group-voice-dual.png) · [Wide calendar](../design/visual-0.4.33/calendar-trifold.png).

Resizing keeps the current text, filter, draft and section scroll values. Switching a wide thread still saves its account-owned draft and refuses a failed save, unsent card or open speech preview. Physical fold posture, hinge exclusion and native keyboard/IME behavior require real WeChat acceptance.

## Speech input

Private, non-friend and group conversations share the existing recording component. Hold to record; slide left/cancel/interruption discards that attempt. A retained local clip is sent only after **转成文字**. The user can edit the transcript, then explicitly choose **加入输入框**. This appends once to the current draft, keeps existing text and never sends the message. **发送** is a separate action. Overlong text remains in the preview; hidden, switched-account or obsolete results cannot enter a new thread. The recorder/job is stopped or cancelled on close, hide and unload.

The compact preview scrolls to the editable text and insert action after transcription. On short windows those controls share a row; the recording controls remain reachable by scrolling upward. The default journal/forum speech component retains its existing layout and confirmation labels.

Cloud Qwen ASR was selected because messaging already needs connectivity and the project has a domestic server-side Qwen gateway. This adds no model key to the mini-program and does not create a second credential workflow. Offline transcription is not implemented. Bird-sound identification remains a separate service and purpose.

## Observation calendar and check-in

Observation activity uses valid, non-sample local observation dates across photos, audio and video. Multiple records on one day increase the day's count but only contribute one streak day. Unknown dates, samples, impossible dates and future dates do not count. Calendar dots open the corresponding real records; audio originals now have a local playback action in record detail. Current streak can continue from yesterday until today is recorded; a skipped day resets it. Best streak and total observation days remain separate values.

Daily **签到** is separate from observations: an explicit tap records the current account's server-side Beijing day once. Repeating a tap is idempotent; changing an account cannot reuse another account's result. The UI distinguishes signed-in, not yet checked-in, guest and unavailable-service states. This implements the user's optional activity idea without inventing points, prizes, paid rewards or questionnaire answers. Experience/quiz work in the still-unmerged [team prototype PR #35](https://github.com/bird-assistant/bird-assistant/pull/35) remains a separate coordinated integration.

Both streaks have an explicit native share action. The share contains only the displayed count and a static bundled landscape image, with a generic profile landing path. It does not attach private observation images, location, account IDs or date-by-date history, and is not a public verification of the recipient's activity.

Settings now use grouped rows for account/privacy, microphone authorization, original-file backup, regenerable preview/public-guide caches, writing/speech configuration checks and diagnostics. Cache sizes are labeled accurately; clearing still uses existing protected-original rules. Saved places use compact icon/name/address rows with a separate More action for opening or removing the place.

## Backend handoff

The team branch contains the backend. The private client mirror contains the frontend and these review docs. **No running service, database, credential, proxy or experience build was changed.** New capabilities require a later backend update before phone acceptance.

| Route / capability | Contract |
| --- | --- |
| `GET /api/v1/community/capabilities` | Adds `dailyCheckIn: 1` and `groupMessagePreview: 1`; old clients may ignore the additive fields |
| `GET/POST /api/v1/community/checkins` | Authenticated account; POST `{version:1}`; server chooses the Beijing day; first insert 201, repeat 200; returns `today`, `checkedIn`, current/best/total and up to 31 recent days; no-store |
| `GET /api/v1/journal/capabilities` | `asrEnabled` reflects an available configured Qwen key and ASR model; configuration is not proof of upstream entitlement or successful recognition |
| `POST /api/v1/journal/transcriptions` | Authenticated session; `{version:1, requestId, wav}` with local WAV bytes in Base64; returns matching request ID and plain text only |
| Group list | Adds viewer-visible `lastMessage`, `memberCount`, creation/join time for joined groups; no message body for pending invitations |

Speech validation rejects non-WAV data, external URLs, wrong sample format, malformed Base64, truncated samples and oversized bodies before quota/provider work. Audio must be mono, signed 16-bit PCM at 16kHz, 1–30 seconds; an existing native-stop tolerance up to 30.5 seconds is retained. Decoded file cap is 3MiB; request-body cap is 4MiB + 1KiB. WAV is reconstructed from samples, dropping unrelated metadata. Output must be non-empty plain text of at most 2000 characters. No audio or transcript body is stored in the application database; usage rows contain only account/day/count.

The ASR path has two provider slots, an independent per-account Beijing-day budget (default 60 requests), a 20-second upstream timeout and a 22-second waiter limit. A cancelled/timed-out waiter does not prematurely free a still-running provider slot. Redirects are refused and provider failures return sanitized codes. Admitted attempts count against the speech budget, including provider failures. The reverse proxy and provider have their own operational retention/time/body policies; this code does not establish those policies.

Configuration uses the existing `BIRD_BUSINESS_QWEN_API_KEY` or the existing shared planning credential and `BIRD_BUSINESS_QWEN_BASE_URL`. New non-secret options in `backend/.env.example` are `BIRD_BUSINESS_QWEN_ASR_MODEL=qwen3-asr-flash` (empty disables it) and `BIRD_BUSINESS_QWEN_ASR_DAILY_REQUESTS=60`. The default China-compatible gateway is retained. Mixed Chinese/English speech omits a forced language and enables inverse text normalization. The SQLite startup adds `member_checkins` without changing old tables; `speech_usage` is separate from writing usage. No new points or identity migration is performed.

After a future backend update, first inspect the capability responses without making a model call. Then use a real authenticated account and one explicitly chosen clip to check entitlement, language mix, permission cancellation, editable preview, hide/account switching and explicit Send. A `404` for the app route identifies a gateway/running-backend mismatch; an ASR model `404` is translated to `MODEL_UNAVAILABLE`. The existing Windows `127.0.0.1:18200` helper and its credential were not touched.

## Validation and remaining work

Verification: **600 client tests**, WCC30/WCSC34, **120 focused backend tests** and targeted Ruff lint/format checks pass. The source sweep covered **39,198 cases across 417 available windows** (23,352 personal and 15,846 studio regression cases). One360×298 error-banner reachability failure was corrected; all 417 affected error-state rechecks and 616 final-board checks pass. These counts are repeated source cases, not native devices.

See [machine-readable validation](../design/visual-0.4.33/validation.json) for final counts, runtime hashes and source-case results. Client checks include draft preservation, independent scrolling state, exact half/third policies, time/card provenance, relationship filters, explicit/stale speech application, dated activity and account-safe check-in sharing. Backend checks exercise audio validation, auth, separate quota, provider payload/error boundaries, timeout-slot retention, check-in ownership/day/idempotency and block/join-limited previews. Fixtures make no live model calls and send no messages.

Native microphone/WAV output, network availability and model entitlement, keyboard/IME, safe areas/fold posture, long-thread scrolling and actual message delivery still need device acceptance. The accepted E journal geometry and hold/share/bin code is unchanged. Full quick/wait capture engineering, font/Canvas/export acceptance and the coordinated prototype integration remain in the [English plan](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md).

Reproduce after `npm run verify` using `BIRD_LAYOUT_PROFILES=docs/testing/phone-2020-2026-matrix.json BIRD_LAYOUT_OUT=/tmp/bird-personal-0433 node scripts/review-phone-layouts.mjs --personal-review`, then `python scripts/review-personal-layouts.py /tmp/bird-personal-0433 --browser /path/to/chromium`. Boards use `scripts/capture-review-0433.py DIRECTORY OUTPUT --browser /path/to/chromium`. The smaller board profiles are recorded in validation evidence. The separate studio regression uses `--studio-review` and `scripts/review-studio-layouts.py`.

Primary design/implementation references inspected this round: [Material lists](https://m3.material.io/components/lists/overview), [Android list/detail](https://developer.android.com/develop/adaptive-apps/guides/list-detail), [Apple unknown-sender filtering](https://support.apple.com/en-sg/125068) and [Qwen ASR API](https://www.alibabacloud.com/help/en/model-studio/qwen-asr-api-reference). They informed hierarchy and API integration; their visual patterns do not override the app's existing permission contracts.

For Windows, preserve local changes and AppID, then fetch `feat/map-b-round-1` and `main`, update the existing feature branch with `git pull --ff-only`, and run `npm ci`, `npm run setup`, `npm run verify`. Open the outer client project in DevTools and confirm **0.4.33** after compilation.
