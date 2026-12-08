# Journal AI context — 0.4.92

Requirement: extend the existing current-page proposal assistant (Q01–Q04/R44/R480) with useful book context while retaining explicit scope, preview, deterministic fit validation and one reversible application. This batch does not authorize changes to other pages or upload their media.

## User flow

1. Open the journal assistant → Adjust page. Choose current-page targets and separately allow selected-text rewriting or whole-page layout.
2. Optionally select up to three reference pages. Each shows the exact text excerpt, at most1200 Unicode code points, with truncation labelled. Current working-page text is synchronized from the editor; hidden source notes, media titles/metadata, paths and unselected pages are not collected. A chosen text excerpt can itself contain user-written dates/locations; the UI says so.
3. Optionally type up to1000 code points of fact notes/uncertainties. These notes are ephemeral assistant state and explicitly marked as sent when filled. They are not stored as an observation or fact database.
4. Review the send list: instructions, page settings, selected element settings/consented text, selected excerpts and notes. This stage makes no request. Confirm Send and generate; edits to scope or notes invalidate the pending review.
5. Review each proposed change, its reason and input references. The reference viewer shows captured input, not a provider-invented quotation. Uncertainty/numeric checks and the text fact-review gate remain. Select a subset, inspect before/after and apply once; use Undo/Redo normally.

## Additive protocol

The authenticated journal capabilities retain editorAssistanceVersion=1 and add editorContextVersion=1. Metadata-only requests without references remain version1 and retain the old output shape. A nonempty context uses version2 with context:{notes,pages:[{id:'page-2',number:2,text:'chosen excerpt'}]}; empty/duplicate/oversized/unknown fields fail closed. No implicit downgrade sends context to an older service.

Version2 responses add explanations:[{index,reason,sources}]. Exactly one explanation per change, unique indices, reason≤240 code points and1–6 unique known sources are required on server and client. References are instructions, element:<selected-id>, notes only when nonempty, or an explicitly sent page-N. Source labels are resolved locally. A structurally valid source is not proof that its meaning supports a claim.

Only chosen current-page elements can be modified. Read-only references do not enable text rewriting, whole-page layout, other-page targets, file access, arbitrary coordinates, new/deleted elements or name changes. Existing12-change/24-target/text/media limits, deterministic overlap/overflow checks and one Undo boundary remain. Full-book fingerprint, page identity, request generation and session revision fence send, receive, preview and apply. Cancel/hide/scope/account changes reject late work; stopping local waiting does not promise to cancel an already-running provider job or refund quota.

## Service behavior

The existing text-model credential/session/quotas/concurrency and no-redirect provider transport are reused. Version2 has a bounded4000-token JSON output budget (version1 stays2400). Reference data is explicitly subordinate to system policy; it is not trusted instruction authority. Conflicting/missing dates/species/experiences must not be merged into a fabricated event. Responses are private/no-store and no document write is performed by the endpoint. Do not log payloads or provider replies in operator reports.

## Evidence and remaining acceptance

See [verification](../VERIFICATION-0.4.92.json) and the live publication receipt. The loopback test blocks the real provider opener and refuses non-loopback client routes; generated fixtures are labelled. Real Qwen reasoning/factuality, long/mixed-language text, homophones/ASR, context conflict handling and native save/Undo/keyboard/gestures require independent evidence. No model-quality, hosted activation or native upload acceptance is claimed.
