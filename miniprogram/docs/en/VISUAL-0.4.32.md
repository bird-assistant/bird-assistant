# 0.4.32 — profile, conversations and reply tools

30 November 2026 (Beijing). Runtime review remains on personal `feat/map-b-round-1` and [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). Personal main holds documentation and review evidence. No merge, deployment, experience upload or live model call is included.

## What to review

The selected direction follows B's lighter photographic profile: a landscape cover, compact overlapping identity, actual observation counts, quiet tool rows and a photo album. The [generated direction study](../design/visual-0.4.32/profile-concept.png) is a concept with fictional content. The boards below come from implemented controllers/templates/styles with explicitly fictional review fixtures, not a signed-in account or native device screenshot. Existing licensed fixture photo credits remain in [the fixture record](../design/journal-0.4.27/fixtures/credits.json).

| Actual source board | Included views |
| --- | --- |
| [Profile](../design/visual-0.4.32/profile-board.png) | Personal home, observation calendar, saved places, preferences |
| [Personal tools](../design/visual-0.4.32/profile-tools-board.png) | Local identity, avatar crop, observation history, original record |
| [Account](../design/visual-0.4.32/account-board.png) | Login, registration, editing, privacy choices |
| [Social](../design/visual-0.4.32/social-board.png) | Inbox, friend requests, groups, private thread |
| [Messaging](../design/visual-0.4.32/messaging-board.png) | Group thread, group settings, card tools, public-post forwarding |
| [Discovery](../design/visual-0.4.32/discovery-board.png) | External community gallery/timeline, bird glossary, existing growth badges |
| [Utilities](../design/visual-0.4.32/personal-utilities-board.png) | Notes, note editor, original-file backup, private cloud copy |
| [Forum and combined review](../design/visual-0.4.32/forum-pair-board.png) | Composer image/thumbnail treatment, collapsed/expanded replies, photo plus audio |
| [Short available window](../design/visual-0.4.32/short-window-board.png) | Profile, chat tools, profile studio and group settings at 327 × 327 |

![Profile and tools](../design/visual-0.4.32/profile-board.png)

![Conversations](../design/visual-0.4.32/social-board.png)

## Composer and reply behavior

The full composer image keeps its natural fitted viewport, transparent surroundings and square corners. Its small square previews now have 12px corners. Horizontal swiping updates the selected attachment and its metadata; tapping the full image opens the native multi-image preview in the current order. Each thumbnail has earlier/later arrows. Reordering keeps stable attachment IDs, original paths, camera metadata and selected writing-photo IDs, and follows the moved item. Existing draft and publication paths retain that order. Save Draft and Publish sizing is unchanged as requested.

Reply groups use a white conversation outline with a small top notch, a subtle branch rail and explicit parent labels. They retain the real parent graph, bounded indentation, three-level collapsed preview, expansion, pending replies and account-owned drafts. A publication can show one author-pinned approved comment above the discussion, even when it is outside the currently loaded reply page.

Reply likes and author pinning have real backend implementations in this team branch. They require the new detail capability flags. An older server does not show pretend controls or invented counts.

| API addition | Contract |
| --- | --- |
| `PUT/DELETE /api/v1/community/publications/{post}/replies/{reply}/like` | Logged-in registered member; approved reply belonging to an approved visible publication; explicit idempotent like/unlike; returns `id`, `liked`, `likes` |
| `PUT/DELETE .../{reply}/pin` | Publication author only; one approved reply from that publication; returns `pinnedReply`; a late unpin of an old choice cannot erase a newer pin |
| Publication detail | Advertises `replyLikes`, `replyPinning`; returns viewer-specific `liked`, counts, `canPinReplies` and independently fetched `pinnedReply` |
| SQLite startup schema | Adds `reply_likes`/`reply_pins` and indexes with `IF NOT EXISTS`; no destructive changes to existing records |

**The server must receive this backend update before those controls work on a phone.** No running database or service was changed here. Permissions, idempotency, cross-post access, moderation, withdrawal, pagination and stale account responses are tested. The private frontend mirror does not contain the team backend; use the backend changes from PR #36 when preparing a later deployment.

## Profile, messages and compatibility

The personal page uses existing account/showcase records and local observation statistics. Account editing and homepage layout editing are separate actions. The studio retains cover selection/focus, colors, tags, status, representative works, reorder, visitor preview and save/cancel. Notes, backup and cloud-copy pages now share the quieter white surfaces, 12px card/control corners and measured header treatment. Backup/merge/privacy behavior is preserved.

| Available window | Content ownership |
| --- | --- |
| Narrow or short, including a wide window below 380px of available content height | One reading column; a chat has a scrollable message viewport and compact input/tool dock; profile covers become shorter |
| At least 760px wide and 380px available content height | Personal identity/tools beside the album; conversation list beside the active private/group thread |
| At least 1000px wide with sufficient height | Profile tools and conversation list use roughly one third; album/thread uses two thirds. In the layout studio, the preview receives two thirds and controls one third |
| Profile studio at intermediate wide sizes | Half preview, half controls, with separate scroll owners and an always reachable footer |
| Combined photo/audio review | Existing half/half or two-thirds media/one-third review layout; each file keeps its own result, confirmation, notes and metadata |

[Trifold-sized profile](../design/visual-0.4.32/profile-trifold.png) · [Dual-sized studio](../design/visual-0.4.32/profile-studio-dual.png) · [Dual-sized chat](../design/visual-0.4.32/chat-dual.png) · [Trifold-sized group](../design/visual-0.4.32/group-trifold.png) · [Photo/audio split](../design/visual-0.4.32/photo-audio-dual.png) · [Audio with companion photo](../design/visual-0.4.32/audio-photo-phone.png).

The wide conversation index reads existing private/group lists. Switching saves the current account-owned draft and restores the target's draft; it refuses a storage failure or unsent card attachment. Requests from an obsolete conversation/account cannot replace the current thread. Messages have their own scroll owner, compact time labels, date separators and original card navigation. New messages follow the bottom while it is being followed; reviewing older history keeps that position and offers a return-to-latest action. Resizing preserves current text, session and attachment selection. Opening these layouts does not send a message.

The team [profile prototype PR #35](https://github.com/bird-assistant/bird-assistant/pull/35) is still open. Its seven-digit UID, profile/avatar moderation, experience levels and daily quiz need coordinated contracts and migration after integration. This runtime keeps current handles, avatar presets, private records and existing growth points/badges. The local avatar crop does not pretend to upload a community avatar outside the current backend contract.

## Remaining work

Native keyboard/IME and text-area growth, real account changes, long conversations, chat-card playback, reminder authorization, photo metadata and physical fold/hinge behavior still need device acceptance. The 417 profiles include published browser descriptors, available-window envelopes and safe-area stress cases; they are not 417 certified phones. A wide pane layout does not claim to detect a physical hinge.

The accepted journal carousel perspective and hold/share/bin controller are unchanged in this release. Native fonts/Canvas/export, post-opening transition exploration and hosted writing readiness remain open. The [capture-session plan](CAPTURE-SESSION-PLAN-0.4.32.md) makes quick/wait ownership, backpressure, geometry and evidence-timing work concrete without claiming that the full system is finished. Current video import remains preview/private-save only, not frame-by-frame recognition. Photo/audio evidence is displayed together without automatically attributing a sound to the visible bird.

## Validation and reproduction

593 client tests, strict source/type checks and WCC30/WCSC34 pass. Backend community/business/session/admin checks pass 63 tests; targeted Ruff lint/format checks pass. The source matrix covers **32,943 cases across 417 available windows**: 17,097 profile/social/tools cases and 15,846 forum/capture/review cases. Final thumbnail, utility and paired-review changes receive 4,170 focused rechecks; the final 11-profile boards also receive 869 cases. These are rechecks of existing profiles, not additional devices. [Machine-readable scope and results](../design/visual-0.4.32/validation.json).

Run `npm run verify` before source projection. Set `BIRD_LAYOUT_PROFILES=docs/testing/phone-2020-2026-matrix.json` and distinct `BIRD_LAYOUT_OUT` directories for `node scripts/review-phone-layouts.mjs --personal-review` and `--studio-review`. Run `review-personal-layouts.py` / `review-studio-layouts.py` on those directories. `BIRD_LAYOUT_STATES` can restrict an affected recheck. `capture-review-0432.py PERSONAL_DIR STUDIO_DIR OUTPUT_DIR` creates the boards; optional `--tools-directory`, `--composer-directory`, `--pair-directory` select final affected projections. Supply `--browser` for a nondefault Chromium path.

## Existing Windows checkout

Keep uncommitted work. From the personal repository, inspect `git status --short`; with a clean checkout:

```powershell
git fetch origin feat/map-b-round-1 main
git switch feat/map-b-round-1
git pull --ff-only origin feat/map-b-round-1
npm ci
npm run setup
npm run verify
```

Open that root in WeChat DevTools, compile and confirm **0.4.32**. Personal main is for the English plan and evidence. Backend deployment and native preview/experience upload remain separate later actions.
