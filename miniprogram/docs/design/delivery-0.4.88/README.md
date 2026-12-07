# 0.4.88 实际源码联合复查

![成组原件与联合流程](source-review.jpg)

45状态×双主题×9窗口＝810例，最终标记0。真实主题弹窗／原生图片默认几何／精确源码路由与绑定入口，覆盖原件、五Tab、资料库、同步、媒体、相遇、阅读权限及小鸟日历。[完整检查](review-results.json) · [独立真实媒体提取](originals-roundtrip.json)：5份原件字节一致、8损坏在提取前拒绝。源码投影不是真机、真实腾讯底图或提供方输出；原生选择器／跨分包API／解码／配额／重启、实际上传包及设备性能另验。npm test后设置BIRD_PLAYWRIGHT_MODULE与BIRD_CHROMIUM_MODULE，再运行node scripts/review-delivery-0488.mjs；与node scripts/check-originals-roundtrip.mjs分开运行，两者使用.test-build。原始截图／包为中间输出，此处保留版本化图集和指标。
