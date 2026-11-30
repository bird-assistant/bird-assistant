# 0.4.34 — whole conversation rows, group photos and a photographic calendar

30 November 2026 (Beijing). Continue personal `feat/map-b-round-1` and [team draft PR #36](https://github.com/bird-assistant/bird-assistant/pull/36). This is the next source review candidate; the running backend and experience build have not been changed.

## Actual screens

All boards below render the implemented controllers, WXML and WXSS with fictional review records and [credited fixture photos](../design/journal-0.4.27/fixtures/credits.json). They are source projections rather than native device/account screenshots.

| Board | Review focus |
| --- | --- |
| [Conversation screens](../design/visual-0.4.34/messaging-board.png) | Four whole group rows on the tall phone, consistent bold names/previews, edge fades and the new composer |
| [Group photo and text input](../design/visual-0.4.34/editor-and-avatar-board.png) | Owner settings, square crop with zoom/drag/rotation, three-line draft and five-line internal scrolling |
| [Calendar and tools](../design/visual-0.4.34/profile-tools-board.png) | Credited November photograph, readable calendar, separate observation/check-in activity, compact settings and saved places |
| [Remaining routes](../design/visual-0.4.34/remaining-routes-board.png) | Friend remarks, collapsed groups, selected map location and location-permission recovery |
| [Filters and speech](../design/visual-0.4.34/voice-and-filters-board.png) | Friend/non-friend filtering, editable transcription and explicit insertion before Send |
| [Recovery](../design/visual-0.4.34/recovery-board.png) | Refresh failure retaining rows, empty inbox, unavailable check-in and local audio observation |
| [Short windows](../design/visual-0.4.34/short-window-board.png) | Two whole groups, section switching, reachable speech/composer actions and scrolling group settings |

![Implemented messaging](../design/visual-0.4.34/messaging-board.png)

![Square group photo and growing composer](../design/visual-0.4.34/editor-and-avatar-board.png)

## Groups and private messages

Group scroll viewports now end on complete row boundaries at rest. Tall ordinary phone windows can show four groups, intermediate windows three and smaller ordinary phones two, while reserving usable private-message space. The decision uses measured list height after headers, safe area and visible banners; it is not tied to a phone name. Very short covers use as many complete rows as fit in their active section. Wider standalone inbox panes use complete rows across the available column height.

Names use the same bold weight for read and unread conversations. One-line previews also share their weight; timestamps remain quieter and unread counts remain red. White gradients soften the last edge of each list without intercepting taps. The divider is retained. Collapsing groups gives the released height to DMs and keeps both scroll positions; the conversation sidebar can collapse its group section too. The expanded wide inbox retains its two independent columns; collapsing groups makes the DM list span the width beneath a compact group header.

The accepted layout policy remains: at least 760px wide and 380px of available content height uses half list/half thread below 1000px, then one-third/two-thirds on wider windows. Short windows retain one-column navigation. [Dual chat](../design/visual-0.4.34/chat-dual-half.png) · [Wide group chat](../design/visual-0.4.34/group-trifold-thirds.png) · [Dual inbox](../design/visual-0.4.34/inbox-dual-half.png) · [Wider inbox](../design/visual-0.4.34/inbox-trifold-thirds.png). These are app-window policies, not physical-hinge detection.

Friend rows now expose **备注** directly. It edits the existing account-owned local remark, preserves the public nickname and unsent draft, and is reflected in the friend list and inbox. It does not rename the other person's account or promise synchronization to another phone. Existing chat/group settings still expose local alias, pin and quiet options.

## Composer

The textarea starts with one 22px line. Native line-change events grow it to at most five lines; excess text scrolls inside the textarea. Short windows cap it at three lines, or one while speech/attachment tools are open, preserving a message viewport. Existing text and account-owned drafts survive these layout changes.

Microphone, attachment and paper-plane Send controls sit in a reserved lower strip inside the frame. That strip is outside the text viewport, so a final line cannot cover the buttons. Transcription remains local recording → explicit cloud transcription → editable review → explicit insertion → separate Send. Its original recording, cancellation, session and stale-response guards remain.

Native keyboard/IME, cursor movement within an overflowing draft and actual line-change behavior still require phone acceptance. Browser projections verify the fixed height, internal scrolling and separated action strip; they do not establish native keyboard behavior.

## Group photographs

A group owner can choose a photo in group settings, crop it to 1:1, drag, zoom, rotate by 90° or reset. The crop preview adapts to short and wide windows, with a fixed reachable confirmation footer. Resizing retains the normalized framing. The Canvas export is 512 × 512 and uses the same crop geometry; it adds no solid fill behind the image. Cancelling before Save retains the old group avatar. Closing an in-progress save stays available; a save already received by the server may finish, and group settings show its result. Upload waiting is bounded, and a late upload cannot start a new avatar update after closing.

Only an explicit **使用这个头像** exports/uploads the crop and changes the shared avatar. The source album image is unchanged and its camera/location metadata is not sent with the Canvas crop. The UI tells the owner that members and invited people may see the selected group identity. Members cannot edit it. An older backend without `canEditAvatar` does not expose a pretend edit action.

The group avatar component fetches authenticated JPEG previews only while visible, falls back to initials, ignores obsolete/account-changed downloads and releases private temporary files when hidden, scrolled away or detached. An old version URL cannot fetch a replacement avatar. Group images do not use public publication URLs.

| Team backend addition | Contract |
| --- | --- |
| Community capability | Adds `groupAvatars: 1` |
| Group list/detail | Adds `avatarVersion`; joined detail adds owner-specific `canEditAvatar` |
| `PUT /api/v1/community/groups/{room}/avatar` | Joined owner only; body `{media, expectedVersion}`; the media must belong to that owner and be square |
| Avatar processing | Re-encodes an at-most-512px square JPEG without EXIF; stores it in a new `group_avatars` table, leaving the old group schema intact |
| Concurrency | A different current version rejects an obsolete update with `AVATAR_CHANGED`; retrying the already-applied image is idempotent |
| `GET .../{room}/avatar/{version}` | Current joined/invited membership and exact current version required; `private, no-store`; no group-message history is returned |
| Leave/disband | A former member loses avatar access; disband removes the group avatar record |

No message, publication or observation is created by changing an avatar. The existing authenticated media upload is reused for the explicitly exported crop. The backend changes are in the team branch; the private repository is the client mirror.

## Calendar photograph

November now uses Garry Knight's **Hyde Park Autumn 2018 – 09**, photographed on **9 November 2018** and licensed **CC BY 2.0**. The landscape header preserves a recognizable scene; a separate photographic layer and dark overlay sit behind the calendar and check-in surfaces. Dates have stronger contrast. Credit and capture month are visible, with an explicit source/permission action. [Original source](https://commons.wikimedia.org/wiki/File:Hyde_Park_Autumn_2018_-_09_(32220701448).jpg) · [License](https://creativecommons.org/licenses/by/2.0/) · [Asset provenance and transformations](../design/visual-0.4.34/photo-credit.json).

The bundled derivative is 720px wide and 138,816 bytes. It has been resized and re-encoded without EXIF; runtime aspect filling and overlays are separate. It is not a photo from the user's association or a recent user observation. November can use this November image across years as requested. Other months use the existing neutral landscape without a fabricated monthly-photo date; selecting the remaining months is future curation work.

Observation and check-in streaks retain their independent real-data rules. Share cards continue to contain only the count and a static bundled image, rather than a private calendar screenshot or location history. The accepted compact saved places/settings are retained.

## Last legacy route and release progress

The map location picker now has the shared header, a full available-height map, a compact locate action and a bottom selection panel with separated Cancel/Use buttons. It retains the current zoom and exact `point` event contract used by trip planning, publication and chat attachments. Failed or obsolete GPS results cannot replace a manually chosen point after leaving the page. The map illustration in a source board is not the native SDK.

The visual pass now covers all **5 main tabs and 14 route shells**. My estimate is **about 90% of the visual polish**, with remaining font/Canvas/export, final edge-state and device-specific refinements. This percentage is an estimate, not a measured percentage of all product engineering. Full quick/wait capture-session engineering and the unmerged profile/UID/moderation/quiz prototype remain separate open work.

[Release checkpoint and six readiness gates](RELEASE-CHECKPOINT-0.4.34.md) distinguish source completion from DevTools packaging, phone acceptance and hosted APIs. This is the point to validate a fresh experience candidate before starting another broad visual expansion.

## Verification

**609 client tests**, WCC32/WCSC36, **121 focused backend tests** and targeted Ruff checks pass. The source sweep covers **26,688 cases across 417 windows**. After focused fixes, 5,838 chat and 417 wide-collapse cases, 56 extra inset/keyboard-sized cases and 704 final-board checks pass. Counts are repeated source cases, not phone counts.

Final counts and runtime hashes are recorded in [validation](../design/visual-0.4.34/validation.json). The checks include complete-row measurements, uniform font weights, separate scroll owners, half/third ratios, reserved composer actions, crop/footer reachability, picker bounds, stale image/location results and owner/version/media authorization. A pre-existing session-prefetch test was made independent of the current calendar date: it now explicitly uses a mid-month date, while its separate adjacent-month boundary test remains. No production capture/session behavior changed for that correction.

The E carousel, rounded transparent journal covers and hold/share/bin controller are unchanged. No running service, account data, actual messages, provider calls, merge or experience upload is included. Windows setup remains the same: preserve local changes/AppID, update the existing feature branch, then run `npm ci`, `npm run setup`, `npm run verify`, and confirm **0.4.34** in DevTools.
