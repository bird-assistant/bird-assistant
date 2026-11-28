# Phone/window source-layout audit — 29 November 2026

The current **0.4.24** map and its destinations completed **9,591 source-layout cases across 417 window scenarios and 23 states**, with **zero detected geometry violations in the implemented checks**. All expected profile/state pairs were measured exactly once; no batch was omitted or duplicated. [Machine-readable result](../design/map-exploration-2026-11-29/phone-audit-result.json).

This is layout evidence for the existing implementation. It is not approval of the [new generated reference boards](MAP-VISUAL-EXPLORATION.md), exhaustive phone certification or a native WeChat run.

| Evidence category | Scenarios | Meaning |
| --- | --- | --- |
| Retained review windows | 38 | Earlier user DevTools and explicitly synthetic cases |
| Playwright browser descriptors | 102 | Portrait/landscape sizes for 51 named phones/screens, not measured WeChat windows |
| Published Huawei logical sizes | 13 | Official HarmonyOS vp dimensions, not a claim that WeChat has identical usable bounds |
| Synthetic size envelope | 252 | Widths 280–1200, heights 326–932, including both sides of content breakpoints |
| Additional bottom-inset stress | 12 | Explicit 24/34px scenarios, not universal device measurements |

iPads are excluded. The named descriptor selection includes 2020+ iPhones, recent Pixel families, Galaxy S24/A55 and Fold/Flip 6/7. The source register also covers official examples from other manufacturers and records unmeasured windows as unknown. Equivalent window shapes provide useful layout coverage; they do not establish that every model, scaling setting or host feature was tested.

## Checks performed

Horizontal page overflow; modal bounds; close-control shape; search margins; content/footer separation; native attribution reservation; preview/locate separation; minimum preview/planner type size; photo action bounds; planner and species columns; and reachability of long-page content. A pass means those assertions found no violation. It does not detect every possible visual problem, and the new art direction has not been implemented or pixel-compared yet.

The first very long single-browser attempt crashed in the review harness before producing a complete report. That result was discarded. The final run used four independent batches and recycled each browser every 100 cases. The exact profile/state coverage was checked when collecting the final results. App runtime behavior is not implicated by the harness crash.

## Design findings remain open

| Finding | Current code | Proposed next change |
| --- | --- | --- |
| Expanded map home | Fixed left controls/records rail from 0.4.24 | Full-width map with centred floating toolbar and optional right auxiliary overlay |
| Short-window map | Persistent filter row; compact controls can be horizontal | Pull/tap to reveal filters; vertical locate/bookmark pair |
| Planner home | Equal-weight condition controls still dominate | 01 selected; implement and compare the planner first |
| Species and observation | Current source layouts fit the audited windows | 01 selected; implement after the planner review, preserving data/navigation |

These findings are requirements/design decisions, not hidden geometry test failures. Native map layering/3D, physical folds, actual WeChat cover-screen operation, keyboard transitions, scaling/font settings and unmeasured model windows remain separate checks.

## Reproduction and provenance

[Committed matrix](../testing/phone-2020-2026-matrix.json) · [Official-source register and gaps](../testing/phone-hardware-sources-2026-11-29.json) · [Reference decisions and commands](MAP-VISUAL-EXPLORATION.md).

The projection input was the unchanged 0.4.24 runtime from source commit `2abba2c`. Tooling now accepts an alternate profile matrix and optional `--shard 1/4` through `--shard 4/4`. The default unsharded command remains supported and also recycles browsers. Runtime/package version remains **0.4.24** because this revision publishes references and review tooling, not new product UI. Existing update instructions remain in [MAP-0.4.24.md](MAP-0.4.24.md).
