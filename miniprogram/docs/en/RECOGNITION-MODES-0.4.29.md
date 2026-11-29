# Quick and wait recognition — source baseline and remaining system work

30 November 2026. The camera visual revision does not complete the recognition system. This page records what actually exists and the next engineering work. It supplements the earlier [capture baseline](CAPTURE-AND-LAYOUT-0.4.22.md).

## What exists

| Layer | Current source behavior | Evidence boundary |
| --- | --- | --- |
| Native frame ownership | `CameraBuffer` owns one `onCameraFrame` listener and shares frames with optional online recognition. | Source and lifecycle tests; native device behavior still needs acceptance. |
| Quick local sampling | Nominal one sample/second, 60-second session, up to two selected fallback copies if no manual capture occurred. | This is sparse sampling, not a continuous recording. |
| Wait local sampling | Nominal two samples/second while waiting; a shutter triggers the previous five seconds plus nominal five samples/second for the following five seconds. | Selects one before and two after; these are compressed analysis copies. |
| Local bounds | 4 MiB compressed-frame budget, 160 KiB per copy, at most 640 pixels on the long edge; slow encoding temporarily reduces work. | These limits do not measure total native/GPU memory or heat. |
| Online sampling | `LiveSampling` responds to motion/stability and server interval limits, independently of the local ring. | Network backpressure and candidate/tracking code exist; whole-system accuracy and latency are not established. |
| Shutter original | The original WeChat photo follows its own save/review path; replay copies do not replace it. | Returned original dimensions and OEM camera quality require device checks. |
| Audio | Private recording and separate recognition/review exist. | Continuous synchronized audio/vision interpretation is not implemented. |

Relevant source: `camera-buffer.ts`, `capture-window.ts`, `live-sampling.ts`, `vision-live.ts` and `pages/identify/index.ts`. This pass changes layout and keeps the existing buffering, recognition, cancellation and original-media paths.

## The remaining design

The system needs a single session authority across preview, quick/wait sampling, shutter, the post-shutter window, review, pause and exit. Each asynchronous result should retain session/capture identity, capture time, zoom and viewport geometry. Leaving the page, changing modes or restarting the camera must reject obsolete results and release listeners, encoders, transports and pending jobs.

Keep four responsibilities separate:

1. A native frame broker owns the listener and makes bounded copies available.
2. A local replay ring selects useful evidence without requiring connectivity. It must distinguish texture/exposure ranking from actual bird presence and identity.
3. An online recognition scheduler applies backpressure, prioritizes explicit shutter evidence and discards obsolete analysis work. It must preserve the original even if inference fails.
4. An evidence timeline records before/at/after relationships and user confirmation. Audio must have explicit timing uncertainty; a simultaneous sound is not automatically attributed to a visible bird.

The current sparse ring is a useful fallback. High-frame-rate or original-quality pre-capture would be a separate native capability investigation; it is not supplied by the current five-second compressed ring. Do not describe those copies as high-resolution video.

Fold/resize work must use the measured camera pane and its crop/zoom transform. Clear stale overlays, preserve the active session when supported, and associate each returned box with the geometry that produced it. Layout tests alone cannot establish this alignment on a real camera.

## Next experiments and acceptance

| Experiment | Record |
| --- | --- |
| Static bird, foliage, several birds and fast movement | Detection misses, track switches, useful evidence, blur and the reasons for selecting each frame. |
| Quick session with/without a shutter | Timeout, retained copies, original preservation, explicit resume and resource release. |
| Extended wait with repeated captures | Before/after timestamps, queue growth, dropped work, original quality, memory, heat and battery change. |
| Slow/offline service and recovery | Input backpressure, cancellation, stale-result rejection and continued local capture. |
| Fold, split window, background and resume | Session continuity, measured pane changes, box alignment, released/restarted resources and media preservation. |
| Birdsong with several visible targets | Time alignment and uncertainty; keep separate evidence until attribution has support. |

Use measured latency distributions, memory/resource counts and quality outcomes to set device-appropriate budgets. These are experiments to run, not completed performance claims or newly fixed product thresholds. The hosted vision/writing service readiness remains separate from native capture acceptance.
