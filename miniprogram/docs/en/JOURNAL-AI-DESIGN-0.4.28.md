# Editable AI journals and the writing gateway

30 November 2026. This separates the current implementation, the observed connection problem and possible next work.

## Current route

| Client | Route | Where the Qwen key lives |
| --- | --- | --- |
| Explicit local DevTools mode | DevTools → Windows helper 18200 → Alibaba Qwen | Existing helper process |
| Phone/default hosted mode | Mini Program → configured team business gateway → Alibaba Qwen | Business service configuration |

The team server forwards authenticated requests; it does not run Qwen. This gateway placement is an application choice. A separate CPU service or serverless function can perform the same task. The provider key is not part of the downloadable Mini Program.

The local helper reports configured text/vision models. A configuration result does not exercise the provider. The default hosted journal routes still returned 404 during this review, while vision readiness and the trip route responded. Check the active proxy and business process independently. Changing the user's local key does not add a hosted route.

To use the already-running helper in DevTools, set the existing local-mode flag in the DevTools console:

```javascript
wx.setStorageSync('bird-assistant.writing.devtools-local.v1', true)
```

Open the writing assistant and use its connection check. That check sends no journal content and makes no model call. Then explicitly try one text suggestion and one selected-photo suggestion. The phone ignores this desktop-only flag; it continues using the hosted gateway. Keep the existing helper terminal and its key intact.

## Current editable composer

1. The user selects photos and writing instructions. Only selected bounded copies are sent.
2. Qwen returns validated title/body, selected-photo captions and a curated style/variant ID.
3. The client computes the composition from real photo shapes, page ratio and text budget. It checks text fit and overlap before application.
4. The user previews/edits the suggestion. Applying it preserves original photo files and journal identity, and creates one reversible edit.
5. The same editable document drives the canvas, thumbnails, sharing and export.

Version 0.4.28 gives the existing design choice a richer visual mapping: botanical paper and a writing-style heading for nature, editorial paper for magazine, and plain paper/system typography for minimal. Manual paper/font/color/decorative choices remain available. The model cannot supply executable code, arbitrary image URLs, font URLs or element geometry.

This is a useful way to build our own journal composer around existing models. It keeps text and photos editable and lets layout validation enforce consistency. A stronger version can score several candidate recipes against photo count/aspect, text length, whitespace and overlap, then show alternatives. That ranking loop and a broader layout schema are proposed work, not claimed implemented here.

## Optional generated artwork

Qwen3-VL-Plus is a visual-understanding model with text output and structured-output support. Alibaba also offers a separate Qwen-Image family for image generation/editing. Generated paper/decoration assets can be an optional part of the composer; normal text, captions and original observation photos should remain editable elements. The current original SVG/PNG decoration library already works offline.

Training or fine-tuning a model would be a separate project requiring a suitable dataset and quality evaluation. We can first evaluate the existing-model composer on the three ratios, one-to-six-photo layouts, long titles, captions and explicit uncertainty. No training or image-provider integration was performed in this pass.

Official references checked during this review: [Qwen3-VL-Plus modalities](https://help.aliyun.com/zh/model-studio/qwen3-vl-plus), [structured output](https://help.aliyun.com/zh/model-studio/qwen-structured-output), [image generation/editing models](https://help.aliyun.com/zh/model-studio/image-model).

## Independent gateway options

| Option | Concrete requirement |
| --- | --- |
| Existing team business service | Operator updates the active writing router/proxy, preserves current authentication and secret configuration, then verifies authenticated capabilities and an explicit generation. |
| Dedicated CPU writing service | Host only the writing API, normal Mini Program identity verification, quotas, provider key and output validation. A separate writing origin/authentication bootstrap would need wiring in the client; it is not configured yet. |
| Serverless writing gateway | Deploy the same bounded request/output contract behind normal user authentication, with the provider key in service secrets. Provider account, HTTPS domain and operational ownership must be chosen first. |

The running Windows localhost helper is a DevTools aid. A phone's localhost refers to that phone. Publishing its URL in a phone build would not connect to the desktop helper.
