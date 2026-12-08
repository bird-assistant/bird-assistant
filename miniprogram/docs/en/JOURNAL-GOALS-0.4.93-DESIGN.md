# Journal goals and local compositions — 0.4.93

Requirement: continue Q01–Q04/R44/R480 from .92, reduce repeated prompting for common writing tasks and offer useful layout assistance that works without a hosted model. Keep the existing journal style, explicit scope, original preservation, preview and one Undo boundary.

## Writing goals

Custom instructions remain the default and keep version1/2. Optional presets are polish, concise, story and bilingual. A preset supplies a bounded starter instruction only when the extra-instructions field is empty; typed instructions are retained and shown in send review. No goal silently enables text sharing, reference pages or whole-page AI layout. Users must select text and explicitly allow sending it.

Each goal selects a maximum of120/240/400/600 Unicode code points per changed body, including English/Chinese, punctuation and newlines. Titles retain the existing40 limit. Keep typography defaults on; client and server compare font/fontSize against each affected title/body baseline, including mixed parts. Alignment/emphasis remain possible. Explicitly allowing typography suggestions does not bypass normal range/font-loading/fit validation.

Version3 requests carry goal:{task,maxBodyChars,keepTypography}; context is optional and still consented. Versions1/2 reject goal fields;3 requires a goal, selected text consent and a text target. Authenticated capabilities add editorGoalVersion=1 without changing editorAssistanceVersion=1/editorContextVersion=1. A missing flag stops before the POST; no silent downgrade. Goal+reference requests need both flags.

Version3 uses the explained-proposal schema from .92, with one checked explanation per change and an additional known source `goal`. The send list and reference viewer show captured goal constraints. Length counters are exact codepoint counts. Bilingual character presence, numeric additions and uncertainty checks are review hints, not semantic/translation verification. Word count and font rules do not prove a goal was meaningfully completed. Deterministic overflow/occlusion checks still gate application.

## Local layout comparison

Explicit whole-page local comparison is separate from AI layout consent. It clears unapplied suggestions, reads the active working book, and never calls a network, provider, login flow or file mutation. It compares up to three existing photo compositions in the current style; variant3 is unavailable for more than two photos. Selecting an independent body optionally adds below-photo, left-text/right-photo and left-photo/right-text candidates. Headings/top headers and photo-bound captions are not silently chosen as story targets.

The existing model/reflow and applyAssist validators check candidates. Unavailable candidates retain an explanation. Identical thumbnail projections are labelled as the same preview and do not create a gratuitous Undo entry. The original remains a view-only baseline even if it already contains overflow. A chosen changed candidate is previewed before a separate Apply. Preview containment accounts for narrow inspectors and portrait/square/landscape paper.

Text, typefaces/sizes, page paper/colour, media paths/original bytes and other pages remain. Frame changes can alter visible photo cropping even when crop parameters remain; the UI asks users to review framing and drawings. Axis-aligned text/media and frame checks are not a proof of all rotated/ink overlaps. At most24 current-page editable targets are supported; larger pages retain manual editing. Full-book/page/session/generation guards reject stale choose/apply; hide/close cancels local preparation. Application uses one normal Undo/Redo boundary and original save codec. Assistant state, including notes/previews, is cleared when the local batch closes.

## Service/operator boundary

No new endpoint, database migration, provider key or client credential is added. The existing text-model route, quotas, concurrency and timeouts remain; version3 uses the bounded4000-token JSON budget. The route never writes a document. Operator deployment is separate: verify authenticated capabilities and then an explicitly selected non-sensitive real goal request. Local comparison needs no service activation.

## Verification

See ../VERIFICATION-0.4.93.json and the live publication receipt. Complete client/back-end checks and controlled real HTTP are distinct from native rendering, actual providers, hosting, review merge and Upload. The help article is updated with goals, context consent, offline comparison and Undo. Source projections cover every changed route and important goal/layout/keyboard/pressed/error state in both themes and variants.
