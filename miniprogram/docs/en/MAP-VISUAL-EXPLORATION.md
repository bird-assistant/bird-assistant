> Follow-up: 01 is selected and the planner is implemented in [0.4.25](MAP-0.4.25.md). Bird/observation details and the foldable/short-window revisions remain next.

# Map visual exploration — references before implementation

29 November 2026 (Beijing). The concepts were reviewed against **0.4.24** on `feat/map-b-round-1`. These are new generated design references, not screenshots of implemented pages. Baguette selected 01 for the planner and both detail pages. Implement and compare the planner first, then move to the details. The accepted detached map search block stays.

## Three directions with different composition

| Reference | Planner composition | Bird and record composition | Decision |
| --- | --- | --- | --- |
| 01 — Photo-led / 林间微光 | A landscape header gives the page a focal point; one grouped settings surface replaces the button grid | Photo first, clear species title/facts and a compact observation context | Recommended starting point for the planner |
| 02 — Map-led / 轻量地图册 | The chosen area is the main visual; trip settings read as editable sentences | Title first, more editorial spacing, fewer containers | Alternative for users who want geographic context first |
| 03 — Optional dark / 夜色观鸟 | Dark companion to 01 with mint actions and readable elevated surfaces | Same information hierarchy in a night palette | Optional later; white remains the default |

![01 — photo-led](../design/map-exploration-2026-11-29/01-photo-led.png)

![02 — map-led, corrected sans-serif headings](../design/map-exploration-2026-11-29/02-map-led.png)

![03 — optional dark](../design/map-exploration-2026-11-29/03-optional-dark.png)

The first 02 draft used serif display headings; the committed reference corrects them to modern sans-serif. Latin names may be italic, and numeric values need tabular figures. Do not reintroduce a national-style typeface across the app. A small journal-share cloud treatment remains a separate future animation decision.

All four boards were generated with the built-in image generator; [the prompt set](../design/map-exploration-2026-11-29/prompts.json) records the original requests and typography correction. Photographs, maps, names, credits and content within the boards are synthetic examples. Their map branding, geographic labels, native capsules and small bird descriptions are not production assets or verified scientific references. Keep the actual Tencent attribution, real photo attribution and existing data contracts in implementation. The audio row in 01 is an optional design exploration, not a claim that the current species service supplies audio.

## What changes after selection

The planner needs a focal point and an ordered decision sequence, not another set of equally prominent pills. Keep origin, date/time, duration, radius, optional question and one primary generation action. A landscape header would be an app-owned mood image, not a promise that the currently selected area has that scenery. A map-led header uses the selected approximate origin; it must not invent a route or destination before advice generation.

Grouped rows and inline values are alternative presentations of existing inputs. They must retain proper tap targets, empty/error states, original values and date/time handling. Generating advice, using history and network behavior remain separate from the visual choice. The existing advice result is not the main problem and does not need a wholesale rewrite.

For species and observation pages, keep the distinction between a species reference and a specific person's observation. Neither needs repeated full-width buttons. Preserve useful context, photo ratios, public location precision, source/attribution and actions that actually exist.

## Revised foldable home: full map first

![04 — full map and one auxiliary detail slot](../design/map-exploration-2026-11-29/04-foldable-map.png)

**This replaces the permanent left-controls/right-map direction in the 0.4.24 wide-window proposal.** It is a design revision; the new layout is not implemented yet.

- On home, the map occupies the full content width. Search/filters float over it, centred with a useful maximum width. No permanent empty sidebar.
- When available width permits, date, visibility and source become individually visible filters. The toolbar uses its own available width; a detail pane can reduce that space.
- The default one-observation preview sits at bottom right on unfolded windows. It remains a compact preview with separate details, locate and all-records actions.
- Expanding records opens one right-hand auxiliary drawer. Location and bookmark controls sit vertically at the left on unfolded windows and stay stable while that drawer opens. Ordinary phones retain their right-hand vertical controls.
- Opening a bird or an observation uses the same right-hand detail slot. A later destination replaces the slot's contents; it does not add a third column. On a trifold the remaining approximately two thirds continue to show the map.
- A narrow folded/split window uses the phone layout. Physical panel count is not the breakpoint: WeChat's usable app window is the input. Do not assume the API exposes physical hinge geometry.

A candidate detail slot is 320–400 logical pixels wide from about 680px usable width, provided the visible map can still retain at least 320px. The exact threshold and toolbar width need source-render review after selection. These are content-fit targets, not measurements of every foldable.

## Page ownership and Back rules

The observation list belongs to the map. Bird information and observation detail are peer destinations inside one auxiliary navigation slot. A visit can have history without creating more columns.

| Current state | Action | Next visible state | Preserved context |
| --- | --- | --- | --- |
| Full map | Open an observation preview/list | Map + observation overlay | Camera, zoom, filters, selected observation |
| Map + overlay | Open bird information | Map + one detail slot showing bird information | Underlying map and selected record |
| Bird information | Open an observation | Same slot shows observation detail | Bird tab and scroll in slot history |
| Observation detail | Back | Same slot shows the previous bird page | Previous tab, scroll and selection |
| First bird page | Back | Full map with its preview state | Map state; no jump to another tab |
| Any auxiliary detail | Close X | Full map; auxiliary history closes | Map state and preview selection |
| Fold/unfold or resize | Window changes | Same logical destination becomes a phone page or a pane | History, draft/input, selection and scroll where possible |

```mermaid
stateDiagram-v2
    state "Map and preview" as Map
    state "Bird information in shared slot" as Bird
    state "Observation in same slot" as Record
    Map --> Bird: Open bird
    Bird --> Record: Open observation
    Record --> Bird: Back
    Bird --> Map: Back
    Record --> Map: Close
```

This diagram describes one visit sequence; it does not make observation detail a permanent child category of a bird. Direct map-to-observation entry is also valid and returns directly to the map.

Bottom sheets retain close, backdrop dismissal and downward handle drag. Side drawers use a close control and a rightward header/edge gesture. Tapping unused map space can dismiss the observation drawer; map panning remains usable. Gestures inside a pane's scroll body must never move the page or map underneath, even when that body has nothing to scroll. An in-pane Back control acts on that slot first, consistently with system Back.

## Short-window proposal

At 320×568 and on square cover windows, collapse the filter row into the search block by default. A downward pull on its grip expands it; a visible chevron/tap gives the same action. Show a small active-filter indicator while collapsed, preserve selected values, and provide a way to collapse again. A search input gesture must still support text editing.

Keep location and bookmark as a vertical pair at the right on ordinary narrow screens. Expand filters over the map instead of permanently reserving their height; dismissing them restores map space. Search suggestions, filter contents and record bodies each own their scrolling. The minimum readable list can still use the available content height on an exceptionally short screen.

This is a proposed interaction, not a claim that the 0.4.24 implementation already collapses the filter row.

## Apply the same ownership rule to future modules

| Root/workspace | Auxiliary destination | What replaces the same slot | Back must restore |
| --- | --- | --- | --- |
| Journal shelf or editor | Selected journal / editor tools | Properties, layers or export tools within the active editor | Selection, canvas view, unsaved content |
| Identification camera | Capture/result review | Species details or publishing step within the result flow | Session, selected captures, pending work |
| Forum feed | Selected post | Reply context, observation or bird information | Feed position and post/reply context |
| Conversation list | Selected chat | Chat/group information | Chat scroll, draft and unread context |

This is a shared design constraint for subsequent work, not an authorization to rebuild those modules in this round. Full-screen camera/editor/media operations can temporarily own the workspace when that task needs it; do not create three automatic navigation columns just because a device has three physical sections.

## Device evidence and coverage

The earlier 38-window set is retained. A broader [417-window matrix](../testing/phone-2020-2026-matrix.json) includes 102 portrait/landscape browser descriptors for 51 named phones/screens, 13 published Huawei logical sizes, 252 synthetic windows spanning 280–1200px widths and 326–932px heights, and 12 additional bottom-inset scenarios. iPads remain excluded. The current 23 map/destination states produce **9,591 cases**; the [completed audit](PHONE-REVIEW-2026-11-29.md) found no violations in its geometry checks.

Model names do not define a universal WeChat viewport. Hardware pixel counts, HarmonyOS vp, mobile-browser viewports and actual WeChat windows are distinct. Display scaling, system bars, orientation, keyboard and split-window mode affect the usable area. The matrix tests source projections of the current 0.4.24 code; it does not test these generated concepts or certify native gestures, hinges, maps or cover-screen app support.

The web review covers official Apple model identification/current 2026 releases, Samsung 2020–2026 families and foldables, Huawei small/dual/trifolds, and OPPO, vivo, Xiaomi, HONOR, OnePlus and Motorola examples. It is **not an exhaustive worldwide SKU inventory**. Exact WeChat window measurements for unmeasured models remain unknown rather than inferred from their marketing resolution. Physical specifications and explicit gaps are tracked in [the source register](../testing/phone-hardware-sources-2026-11-29.json).

Useful primary sources: [Apple model identification](https://support.apple.com/en-us/108044), [Samsung S-series history](https://www.samsung.com/levant/mobile-phone-buying-guide/best-samsung-s-series-phone/), [Samsung Fold/Flip displays](https://www.samsung.com/sa_en/support/mobile-devices/what-is-the-display-size-resolution-of-galaxy-flip-7-galaxy-fold-7/), [Huawei logical screen table](https://developer.huawei.com/consumer/en/doc/doccenter-ux-design/design-layout-basics-0000001795579413/), [Pura X specifications](https://consumer.huawei.com/cn/phones/pura-x/specs/), [Playwright device emulation](https://playwright.dev/python/docs/emulation#devices).

## Reproduce the source review

From the app package, with dependencies/test build and optional Python Playwright available:

```bash
python3 scripts/build-phone-review-matrix.py --output docs/testing/phone-2020-2026-matrix.json
BIRD_LAYOUT_PROFILES=docs/testing/phone-2020-2026-matrix.json BIRD_LAYOUT_OUT=/tmp/phone-review node scripts/review-phone-layouts.mjs --map-destinations
python3 scripts/review-map-destinations.py /tmp/phone-review --browser /path/to/chromium
```

The frozen matrix is committed so the audit is reproducible; a newer Playwright catalogue can change a regenerated matrix. Keep the original profile provenance and audit version. Current app update instructions remain in [0.4.24](MAP-0.4.24.md). No package bump or runtime promotion occurs for concept-only work.

R135 tracks reference selection; R136 tracks the revised foldable hierarchy; R137 tracks broader device evidence and findings; R138 tracks short-window filter collapse. Earlier IDs and all delivery history remain.
