# 0.4.35 — conversation bubbles, direct dictation, glass and night colours

30 November 2026 (Beijing). Existing review branches and draft PRs continue. This is an implemented source review, with fictional records and credited photographs; native phone behaviour remains a separate acceptance step.

## Review the actual screens

| Board | What it is |
| --- | --- |
| [Messaging](../design/visual-0.4.35/messaging-board.png) | GC/DM rows, bubble tails and grouped times, final-message spacing, growing input |
| [Voice](../design/visual-0.4.35/voice-board.png) | Hold recording, right-swipe intent, automatic draft insertion and connection recovery |
| [Crop and settings](../design/visual-0.4.35/crop-and-settings-board.png) | Compact settings, member and invitation sections; darkened image outside the crop |
| [Calendar and records](../design/visual-0.4.35/calendar-and-records-board.png) | Glass calendar/check-in, a saved local audio observation and settings |
| [Utilities](../design/visual-0.4.35/utility-board.png) | Existing friends, collapsed inbox, public-post forwarding and map-point selection routes |
| [Night messaging](../design/visual-0.4.35/night-messaging-board.png) | Real dark CSS for inbox, chat, settings and crop controls |
| [Other main pages](../design/visual-0.4.35/night-main-board.png) | Night map controls, original journal paper, identification review and discussion |
| [Night profile](../design/visual-0.4.35/night-profile-board.png) | Dark profile, calendar, local audio record and settings |
| [Short windows](../design/visual-0.4.35/short-window-board.png) | Limited cover-window space, separate list sections, full recording overlay and scrolling settings |
| [Recovery](../design/visual-0.4.35/recovery-board.png) | Deliberate error/empty fixtures, not additional product modules |

![Messaging](../design/visual-0.4.35/messaging-board.png)
![Night messaging](../design/visual-0.4.35/night-messaging-board.png)

The audio page is an existing saved audio item opened from the personal album. Its bars are a decorative audio motif, not a measured waveform. The check-in failure fixture shows an unavailable service, not an analytics page. Map-picker boards illustrate layout; they do not reproduce the native map SDK. Fixture photo permissions remain in [the original credits](../design/journal-0.4.27/fixtures/credits.json); November's photograph retains [its existing attribution](../design/visual-0.4.34/photo-credit.json).

## Conversation and input

Each received/sent message has a small tail and the sender's avatar. Bubbles sit directly on the continuous chat background, with no per-message white row wrapper or footer. Time separators appear for the first visible message, a five-minute gap or a Beijing-date change. They are computed from the original creation timestamps, not screenshots. Long press exposes Copy and, for received messages, Report; reporting keeps its existing server operation.

The bottom anchor includes a 20px spacer (14px on short windows). Growing the composer remeasures the message viewport and follows the bottom only when the user was already following it. Reading older history does not jump to the latest message. The one-to-five-line input and reserved lower action strip remain, with tighter short-window limits. Half/half and one-third/two-thirds layout policies remain based on the actual available window; physical hinge detection is not implied.

## Hold dictation

The chat microphone now owns a full-window dark recording overlay, outside the composer's stacking context. There is no separate transcript editor or Insert panel in the chat. The journal AI speech component retains its existing explicit workflow.

| Gesture | Result |
| --- | --- |
| Hold the microphone | Local recording, at most30 seconds; overlay explains that release submits it to Qwen transcription |
| Release centrally | Automatically transcribe once, then insert text into the existing draft |
| Move at least65px left and release | Cancel; no transcription or message |
| Move at least65px right and release | Transcribe, then send only if the same account/conversation and original draft are still current |
| Cancel, hide or switch ownership | Cancel work and ignore late responses |
| Retry after a failed right-swipe request | Retry into the draft only; a failed request cannot later send unexpectedly |

A changed draft, pending attachment, failed draft save or oversized combined text prevents automatic sending. Existing words and attachments stay available. Oversized transcription can be copied before closing to reorganize the draft; retrying while the overlay is open does not discard it. No speculative message is created while transcription is pending. A model or network failure is shown with explicit recovery. Native touch targeting, IME and actual microphone timing still need phone testing. All source tests use a fake recorder/transport; no model call or real message was sent.

## Crop and compact sheets

The avatar crop exposes the source image beyond the square through a dark mask. The square alone is exported. Pinch zoom and drag work alongside an unnumbered slider; rotate/reset and the normalized resize framing remain. Export uses the original crop geometry, a clear512px Canvas and explicit Save. The source image is unchanged.

Group settings separates Settings, Members and Invite into internal sections. Ordinary windows cap the sheet at62% of height; short windows allow80% so their controls can be scrolled. The sheet hugs shorter content and uses a bounded native scroller. The backdrop catches touches; the page and background thread are isolated. A dual-sized thread uses a compact side-positioned sheet with a top drag handle, while preserving the accepted pane proportions. [Dual chat](../design/visual-0.4.35/chat-dual-half.png) · [Wider group](../design/visual-0.4.35/group-trifold-thirds.png) · [Dual settings](../design/visual-0.4.35/settings-dual.png) · [Dual crop](../design/visual-0.4.35/crop-dual.png).

## Glass, motion and dark mode

Calendar, check-in and count surfaces use restrained transparency and background blur. Their opaque colour contribution remains strong enough for a readable fallback when a native WebView does not support blur. Dates, active days and check-in text have dedicated night colours. Blur rendering and scroll performance are native acceptance items.

New message nodes fade/glide in, recording uses a slow breathing ring, selected controls have a small elastic settle, and sheets/crop views fade/glide into place. Stable message IDs avoid replaying old arrivals on each refresh. Reduced-motion rules disable these effects. [Chat motion](../design/visual-0.4.35/chat-motion.mp4) · [Dictation motion](../design/visual-0.4.35/dictation-motion.mp4). These clips exercise source CSS and fictional local DOM fixtures, not actual phone delivery or recognized speech.

Dark mode follows the system/WeChat theme. `app.json` enables native theme variables through `theme.json`; interface WXSS uses dark-only variables with the exact existing light colours as fallbacks. No per-photo inversion is applied. Authored journal papers, exported images, original media and the camera view keep their colours. The native map SDK remains a separate surface; this does not claim a night basemap. Primary configuration pattern: [WeChat's maintained mini-program demo](https://github.com/wechat-miniprogram/miniprogram-demo/blob/master/miniprogram/app.json).

The accepted journal geometry and hold/share/bin controllers are unchanged. Removing theme-variable wrappers reproduces the previous Journal, Identify, Community and Hub stylesheets byte-for-byte, so their light layout rules have not been rewritten for this pass. Media, Canvas and physical native components still require their real-device checks.

## Verification and next checkpoint

**617 client tests**, WCC33/WCSC37, **28,356 source layout cases across417 windows**, **3,336 affected inbox rechecks**, **272 extra inset/keyboard-sized cases per theme**, **748 final-board cases per theme** and **456 additional main-page theme/media checks** pass. These are repeated source cases, not tested-phone counts.

[Validation and file hashes](../design/visual-0.4.35/validation.json) distinguish source projections from native behaviour. The wider sweep includes keyboard-sized windows, safe insets, folds and short covers; it is not a count of tested devices. The backend implementation is unchanged from0.4.34; the previous121 focused checks are baseline evidence, while hosted CI is read on the exact new head.

Visual coverage remains5/5 main tabs and14/14 routed page shells; retain approximately90% as a visual estimate until actual phone feedback. Next: [experience/integration checkpoint](RELEASE-CHECKPOINT-0.4.35.md), then the still-open [quick/wait capture system](CAPTURE-SESSION-PLAN-0.4.32.md). Full synchronization and coordinated PR #35 integration remain open.

No merge, service deployment, CloudBase activation, account-data change, model call or experience upload was performed. Existing Windows AppID/private configuration and localhost helpers remain. Update the existing feature branch, run `npm ci`, `npm run setup`, `npm run verify`, then confirm0.4.35 in DevTools.
