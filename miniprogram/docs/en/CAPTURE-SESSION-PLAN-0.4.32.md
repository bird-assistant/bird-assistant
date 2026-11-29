# Quick/wait capture — next engineering checkpoint

30 November 2026. **Design proposal, not a completed recognition pipeline.** The [0.4.29 baseline](RECOGNITION-MODES-0.4.29.md) remains authoritative for implemented sampling rates, resource bounds and current limitations. This release changes neither those limits nor the inference engine.

## Session ownership

The next implementation should give one capture session responsibility for the frame broker, local ring, live transport, shutter original and evidence timeline. A window resize updates measured geometry within that session. Mode changes, camera restarts and leaving the page invalidate it. Every queued job and result carries a session ID; an explicit shutter also has its own capture ID. A late result must not attach to another capture or account.

| State | Accepted inputs | Resource and evidence rule |
| --- | --- | --- |
| Preview/paused | Resume, import, exit | No new encoding or inference while paused; existing original files remain |
| Quick sampling | Shutter, timeout, pause, mode change | Existing sparse fallback budget; an explicit original receives priority over disposable analysis copies |
| Wait sampling | Shutter, pause, mode change | Bounded history rather than an unbounded recording; record timestamps and selection reasons |
| Post-shutter window | Finish, another shutter, pause/exit | Each original has a capture ID; overlapping windows may refer to shared immutable analysis copies |
| Review | Confirm, retry, save, resume | Failed inference never removes originals or user notes; all model suggestions remain evidence requiring review |
| Exit/restart | New session only | Release listeners, encoders and transports; reject obsolete completions |

This is a proposed responsibility map. The current page/buffer/scheduler already implement parts of these transitions, but they are not yet a single verified authority.

## Scheduling and geometry

Use one bounded live inference slot plus a bounded pending slot, coalescing ordinary preview work to the latest useful frame. Explicit shutter analysis takes priority; do not queue every preview frame while the service is slow. Preserve capture and acquisition timestamps separately from request/completion timestamps. Retry must identify the original evidence rather than duplicate it. Select budgets from measurements; this proposal does not introduce a new production FPS or queue limit.

A result needs its input dimensions, crop/zoom transform, camera direction and geometry revision. Render a box only against the transform that produced it. A fold or resize can update the viewport without changing the original input; it must clear an overlay whose transform cannot be reconstructed. Physical hinge occlusion requires native information or an explicit safe pane, not an assumption based on a device name.

## Audio and visual evidence

The combined review now displays one selected photo beside one selected recording, preserving each file's candidates, notes, metadata and manual confirmation. It does not infer that the audible bird is the visible bird. Later synchronization needs capture-clock timestamps, estimated alignment uncertainty and a way to represent several visible or audible targets. Video remains preview/private-save material in the current import flow; it is not presented as supported frame-by-frame identification.

## Experiments before changing defaults

| Experiment | Required observations |
| --- | --- |
| Stationary/fast birds, foliage, multiple targets | Useful originals and selected copies; misses, blur and track switches; why each copy was retained |
| Quick timeout and repeated wait shutters | Exact before/after ranges, retained originals, overlapping capture identity and resource release |
| Slow/offline/recovered service | Pending work remains bounded, shutter priority, retry ownership and local capture availability |
| Fold, split window, keyboard and background | Session continuity, stale result rejection, current pane geometry and native overlay alignment |
| Sustained capture on representative low/mid/high devices | Latency distribution, queue/drops, memory, heat and battery change; distinguish native from JS memory |
| Several birds plus sound | Timing uncertainty and independent confirmations; no unsupported automatic attribution |

Implementation order: session/capture identity and cancellation first; scheduling/backpressure next; geometry and evidence timing next; then measured quality and device budgets. Keep the current usable capture path available while building this behind a separately testable controller. No model calls, service deployment or native performance claims were made for this plan.
