# 0.4.87 实际源码视觉复查

![小鸟与日历源码投影](source-review.jpg)

实际控制器／模板、共享弹窗尺寸及原生图片默认几何；30状态×双主题×9窗口＝540例，本版本最终标记0。包括28px展开小鸟与缩放间距、实际日历详情。这些是受控源码投影，不能替代微信真机截图。[完整检查结果](review-results.json) · [插画来源与复现说明](../appearance-0.4.87/artwork.json) · [既有PNG像素不变核对](../appearance-0.4.87/lossless-png.json)。原生跨分包加载／拖动／文件配额／重启、硬件减少动态与性能仍待验收。

npm test后，设置本机Playwright／Chromium的BIRD_PLAYWRIGHT_MODULE与BIRD_CHROMIUM_MODULE，再运行node scripts/review-delivery-0487.mjs；使用后台锁定Pillow环境执行python scripts/verify_appearance_art.py。原始浏览器截图为本地中间输出，版本库保留检查JSON及复查图集。
