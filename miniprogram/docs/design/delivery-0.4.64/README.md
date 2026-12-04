# 0.4.64 actual-source review

These are production WXML/WXSS projections with controlled sample content in Chromium 158. The reserved WeChat capsule is an explicit layout fixture; map backgrounds are labelled schematic artwork, not Tencent screenshots. The images do not establish native WeChat/iPhone compatibility, camera/model accuracy, native FPS or a completed file transfer.

Final private matrix: **700** projections, **0 implemented-audit failures**, across light/dark and seven profiles: 320×568, 375×667, 390×844, 430×932, 412×915, 900×780 and 780×360. The team version adds **70** passing projections of received readers, font fallback, journal sharing and My tools, preserving its newer journal/font renderer. A final **42**-case primary-artwork pass checks the send/ready/list states after their theme-aware icon adjustment; those replace the corresponding states in the 700-case final matrix.

Audits check expected page identity, horizontal overflow, missing visible image assets, rendered icon dimensions/containment, reserved-capsule collisions, floating-note bounds, finder overlaps/mode wrapping, rounded library indicators and complete received-page containment. Manual visual review covers every new reader/list/send/error/recycle state, light/dark My tools and Home, plus 320 px and landscape readers. Passing these checks does not prove all possible alignment or interaction behavior.

![Library placement](library-placement.png)

The primary library entry is My → 观鸟工具. Home has no library chip. The Discussion shortcut and five-tab navigation remain.

![Complete books](readonly-books.png)

Two-page book content is a controlled fixture. Import/export correctness and fault handling are exercised separately by the real file-service tests. The reader keeps the printed page's colors in both app themes.

![Narrow and landscape readers](reader-compatibility.png)

Review caught and fixed clipping in landscape and the tablet font-fallback state. The actual Page resize method supplies these fixture dimensions. Next/previous artwork is contained by its control; the primary icon uses the existing accent-ink artwork tone in both themes.

![Production marker palettes](marker-palettes.png)

The marker board executes `drawClusterIcon` from compiled production source. Minimum count contrast is **4.51:1** across the two themes and public/private fills; callouts also exceed 4.5:1. Background blocks are controlled palette checks. Real dark Tencent tiles require configured personalized-map access and style IDs; they are not enabled here.

Reports: [private matrix](browser-audit.json), [team reader/share matrix](team-reader-audit.json), [primary-artwork pass](accent-audit.json), [marker colors and contrast](marker-contrast.json), [verification and raw inventories](verification.json).

Reproduce after `npm run setup` and `npm run verify`:

```bash
BIRD_PLAYWRIGHT_MODULE=/path/to/playwright \
BIRD_CHROMIUM_MODULE=/path/to/@sparticuz/chromium/build/index.js \
node scripts/review-delivery-0464.mjs

BIRD_PLAYWRIGHT_MODULE=/path/to/playwright \
BIRD_CHROMIUM_MODULE=/path/to/@sparticuz/chromium/build/index.js \
node scripts/review-map-palettes-0464.mjs
```

The runner uses `scripts/delivery-0464-profiles.json`; `BIRD_DELIVERY_STATES` selects a focused subset and `BIRD_DELIVERY_AUDIT` names its report. Intermediate failed audits are not release evidence. The prior [jelly-motion replay](../delivery-0.4.63/README.md) remains relevant; no new native smoothness/FPS claim is made by this revision.
